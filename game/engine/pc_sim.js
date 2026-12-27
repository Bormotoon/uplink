/*
 * engine/pc_sim.js — чистая симуляция ПК (без DOM!):
 * совместимость сокетов/RAM/интерфейсов, TDP, POST-сигналы, температура CPU,
 * разгон (OC), шум (NOISE), BIOS Boot Priority, Task Manager (RAM/CPU/своп/BSOD/утечки),
 * а также проверка 5 кейсов ремонта ПК соседей.
 * Строго соответствует GDD v0.2 §5.3, §5.4, §6.4, §7.2.
 */
(function (root) {
  'use strict';

  function getPartsCatalog() {
    if (root.UplinkParts) return root.UplinkParts;
    if (typeof require === 'function') return require('../data/parts.js') || root.UplinkParts;
    return { getPartById: () => null };
  }

  function createEmptyPc() {
    return {
      installed: {
        psu: null,     // item instance { uid, partId, broken, inspected, ... }
        mb: null,
        cpu: null,
        cooler: null,
        ram: [],       // array of RAM instances
        storage: null
      },
      pasteApplied: false,
      cables: {
        atx24: false,
        cpu4: false,
        sata: false,
        pwrSw: false
      },
      bootPriority: 'usb', // 'usb' | 'drive' | 'disabled' (игрок должен выставить 'drive' в BIOS)
      ocPercent: 0,        // 0 | 10 | 20 | 30
      postPassed: false,
      bootReady: false,
      thermalShutdownCount: 0,
      ramTotalGb: 0,
      ramUsedGb: 0,
      cpuTempC: 25
    };
  }

  function partDef(item) {
    if (!item) return null;
    const cat = getPartsCatalog();
    return cat.getPartById(item.partId || item.id);
  }

  function checkCompatibility(pc, item) {
    const def = partDef(item);
    if (!def) return { ok: false, reason: 'Неизвестная деталь' };
    if (item.broken && item.inspected) {
      return { ok: true, warning: `Внимание: деталь неисправна (${def.defectDesc || 'брак'})` };
    }

    const mb = pc.installed.mb ? partDef(pc.installed.mb) : null;

    if (def.category === 'cpu') {
      if (!mb) return { ok: false, reason: 'Сначала установи материнскую плату!' };
      if (def.socket !== mb.socket) {
        return {
          ok: false,
          fatalMismatch: true,
          reason: `Несовместимый сокет: CPU ${def.socket} не подходит к плате ${mb.socket}!`
        };
      }
    }

    if (def.category === 'cooler') {
      if (!pc.installed.cpu) return { ok: false, reason: 'Сначала установи процессор (CPU)!' };
    }

    if (def.category === 'ram') {
      if (!mb) return { ok: false, reason: 'Сначала установи материнскую плату!' };
      if (def.ramType !== mb.ramType) {
        return {
          ok: false,
          fatalMismatch: true,
          reason: `Несовместимая память: ${def.ramType} не подходит к слоту ${mb.ramType}!`
        };
      }
      if (pc.installed.ram.length >= (mb.ramSlots || 2)) {
        return { ok: false, reason: `Все слоты ОЗУ (${mb.ramSlots}) уже заняты!` };
      }
    }

    if (def.category === 'storage') {
      if (!mb) return { ok: false, reason: 'Сначала установи материнскую плату!' };
      if (def.iface === 'M.2' && !mb.hasM2) {
        return { ok: false, reason: `На плате ${mb.name} нет слота M.2! Нужен SATA-диск.` };
      }
    }

    return { ok: true };
  }

  function computeTotalTdp(pc) {
    let tdp = 0;
    const mb = partDef(pc.installed.mb);
    const cpu = partDef(pc.installed.cpu);
    const st = partDef(pc.installed.storage);
    if (mb) tdp += mb.tdp || 25;
    if (cpu) {
      const ocTdpMult = pc.ocPercent === 30 ? 1.6 : pc.ocPercent === 20 ? 1.4 : pc.ocPercent === 10 ? 1.25 : 1.0;
      tdp += Math.round((cpu.tdp || 65) * ocTdpMult);
    }
    for (const r of pc.installed.ram) {
      const rd = partDef(r);
      if (rd) tdp += rd.tdp || 5;
    }
    if (st) tdp += st.tdp || 5;
    return tdp;
  }

  function computeRamTotalGb(pc) {
    let total = 0;
    for (const r of pc.installed.ram) {
      if (r.broken) continue;
      const rd = partDef(r);
      if (rd) total += rd.ramGb || 0;
    }
    return total;
  }

  function computeTemps(pc, load) {
    const cpu = partDef(pc.installed.cpu);
    const cooler = partDef(pc.installed.cooler);
    if (!cpu) return { idleC: 25, loadC: 25, critical: false, ocUnstable: false };

    const cpuTdp = cpu.tdp || 65;
    const coolerW = (cooler && !pc.installed.cooler.broken) ? (cooler.coolingW || 65) : 18;
    const pasteFactor = pc.pasteApplied ? 1.0 : 2.3;
    const ocMult = pc.ocPercent === 30 ? 1.6 : pc.ocPercent === 20 ? 1.4 : pc.ocPercent === 10 ? 1.25 : 1.0;
    const clampedLoad = Math.max(0, Math.min(1, load === undefined ? 0.2 : load));

    // Формулы из GDD v0.2 §5.3:
    // T_idle = 34 + (CPU_TDP * 0.35) - (Cooler_W * 0.15)
    const idleC = Math.round(34 + (cpuTdp * 0.35) - (coolerW * 0.15));
    // T_load = T_idle + (CPU_TDP * ocMult * load * 0.65) * pasteFactor * (65 / Cooler_W)
    const rawLoad = idleC + (cpuTdp * ocMult * clampedLoad * 0.65) * pasteFactor * (65 / coolerW);
    const loadC = Math.round(rawLoad);

    const noCoolerOrPaste = !cooler || pc.installed.cooler.broken || !pc.pasteApplied;
    const critical = noCoolerOrPaste || loadC >= 105;
    const ocUnstable = pc.ocPercent > 0 && loadC > 88;

    return { idleC, loadC, critical, ocUnstable, noCoolerOrPaste };
  }

  function supportsOverclock(pc) {
    const mb = partDef(pc.installed.mb);
    const cpu = partDef(pc.installed.cpu);
    return !!(mb && mb.supportsOc && cpu && cpu.supportsOc);
  }

  function getPythonStepLimit(pc, perks) {
    const cpu = partDef(pc.installed.cpu);
    const base = cpu ? (cpu.pythonSteps || 350) : 350;
    const ocStepMult = 1 + (pc.ocPercent || 0) / 100;
    const optBonus = (perks && perks.includes('hw_opt')) ? 150 : 0;
    return Math.round(base * ocStepMult) + optBonus;
  }

  // Порядок проверок POST при нажатии POWER ON (GDD v0.2 §5.3)
  function runPost(pc, rng) {
    const rand = rng || Math.random;
    const psu = pc.installed.psu;
    const psuDef = partDef(psu);
    const mb = pc.installed.mb;
    const cpu = pc.installed.cpu;

    // 1. Нет БП / БП бракованный / не подключён 24-pin ATX или PWR_SW → Тишина
    if (!psu || !psuDef) {
      return { ok: false, code: 'NO_POWER', beep: 'none', msg: 'Тишина: не установлен блок питания (БП).' };
    }
    if (psu.broken) {
      return { ok: false, code: 'PSU_BROKEN', beep: 'none', msg: 'Тишина: блок питания неисправен (проверь мультиметром).' };
    }
    if (!pc.cables.atx24) {
      return { ok: false, code: 'NO_ATX24', beep: 'none', msg: 'Тишина: не подключён основной кабель 24-pin ATX.' };
    }
    if (!pc.cables.pwrSw) {
      return { ok: false, code: 'NO_PWRSW', beep: 'none', msg: 'Тишина: кнопка питания корпуса (PWR_SW) не подключена к плате.' };
    }

    // 2. Перегрузка БП → Искра + отключение (+50% сжечь Noname БП!)
    const totalTdp = computeTotalTdp(pc);
    if (totalTdp > (psuDef.maxWatts || 240)) {
      let burnedPsu = false;
      if (psuDef.isNoname && rand() < 0.5) {
        psu.broken = true;
        psu.inspected = true;
        burnedPsu = true;
      }
      return {
        ok: false,
        code: 'PSU_OVERLOAD',
        beep: 'spark',
        burnedPsu,
        msg: burnedPsu
          ? `ИСКРА! Перегрузка БП (${totalTdp}W > ${psuDef.maxWatts}W) — дешёвый Noname БП СГОРЕЛ окончательно!`
          : `ИСКРА и отключение! Перегрузка БП (${totalTdp}W > ${psuDef.maxWatts}W). Нужен более мощный БП.`
      };
    }

    // 3. Нет платы / битая плата / нет 4-pin CPU / нет или битый CPU → кулеры крутятся, экран чёрный
    if (!mb || mb.broken) {
      return {
        ok: false,
        code: 'MB_FAULT',
        beep: 'none',
        msg: !mb ? 'Кулеры не стартуют: не установлена материнская плата.' : 'Чёрный экран, POST молчит: неисправная материнская плата (осмотри лупой).'
      };
    }
    if (!pc.cables.cpu4) {
      return { ok: false, code: 'NO_CPU4', beep: 'none', msg: 'Кулеры крутятся, но экран чёрный и POST молчит: забыт кабель 4/8-pin CPU!' };
    }
    if (!cpu || cpu.broken) {
      return {
        ok: false,
        code: 'CPU_FAULT',
        beep: 'none',
        msg: !cpu ? 'Кулеры крутятся, экран чёрный: не установлен процессор (CPU).' : 'Кулеры крутятся, POST молчит: процессор неисправен (погнута ножка / сгорел).'
      };
    }

    // 4. Нет RAM или бракованная планка → POST: 3 коротких писка (440 Гц × 3)
    const workingRam = pc.installed.ram.filter(r => !r.broken);
    const brokenRam = pc.installed.ram.find(r => r.broken);
    if (pc.installed.ram.length === 0 || brokenRam) {
      return {
        ok: false,
        code: 'RAM_ERROR',
        beep: '3_short',
        msg: pc.installed.ram.length === 0
          ? 'POST: 3 коротких писка (440 Гц × 3) — не установлена оперативная память (RAM)!'
          : 'POST: 3 коротких писка (440 Гц × 3) — обнаружена битая планка RAM (проверь мультиметром и замени)!'
      };
    }
    if (workingRam.length === 0) {
      return { ok: false, code: 'RAM_ERROR', beep: '3_short', msg: 'POST: 3 коротких писка — нет рабочей RAM.' };
    }

    // 5. Все базовые узлы ОК → POST: 1 короткий писк (880 Гц), вход в BIOS
    pc.postPassed = true;
    pc.ramTotalGb = computeRamTotalGb(pc);
    const temps = computeTemps(pc, 0.2);
    pc.cpuTempC = temps.idleC;

    return {
      ok: true,
      code: 'POST_OK',
      beep: '1_short',
      temps,
      msg: `POST: 1 короткий писк (880 Гц) — железо прошло проверку! RAM: ${pc.ramTotalGb} ГБ. Вход в BIOS Setup...`
    };
  }

  function checkBoot(pc) {
    const storage = pc.installed.storage;
    const stDef = partDef(storage);
    if (!storage || !stDef) {
      return { ok: false, msg: 'NO BOOTABLE DEVICE FOUND — не установлен накопитель (SSD/HDD).' };
    }
    if (storage.broken) {
      return { ok: false, msg: 'NO BOOTABLE DEVICE FOUND — накопитель неисправен (битые сектора).' };
    }
    if (stDef.iface === 'SATA' && !pc.cables.sata) {
      return { ok: false, msg: 'NO BOOTABLE DEVICE FOUND — не подключён кабель SATA!' };
    }
    if (pc.bootPriority !== 'drive') {
      return { ok: false, msg: 'NO BOOTABLE DEVICE FOUND — в BIOS не выставлен Boot Priority: Drive!' };
    }
    const temps = computeTemps(pc, 0.35);
    if (temps.noCoolerOrPaste) {
      return {
        ok: false,
        thermal: true,
        msg: 'THERMAL SHUTDOWN! Температура CPU превысила 105°C — проверь кулер и термопасту!'
      };
    }
    pc.bootReady = true;
    return { ok: true, msg: 'CYBER-OS загружена успешно!' };
  }

  // Ночной шум (GDD v0.2 §7.2)
  function computeNoise(pc, perks, isPostTest) {
    const psu = partDef(pc.installed.psu);
    const cooler = partDef(pc.installed.cooler);
    const st = partDef(pc.installed.storage);
    let noise = 0;
    if (psu) noise += psu.noise || 0;
    if (cooler) noise += cooler.noise || 0;
    if (st && !st.isSsd) noise += st.noise || 0;
    if (isPostTest) noise += 20;
    if (perks && perks.includes('gh_silent')) noise -= 35;
    return Math.max(0, Math.min(100, noise));
  }

  // Task Manager CYBER-OS (GDD v0.2 §5.4)
  function computeTaskManager(pc, processes, perks) {
    const ramTotalGb = Math.max(0.5, computeRamTotalGb(pc) || pc.ramTotalGb || 0);
    const hasOpt = !!(perks && perks.includes('hw_opt'));
    let ramUsedGb = 0;
    let cpuPct = 0;

    for (const proc of processes) {
      if (!proc.running) continue;
      let r = proc.ramGb;
      if (proc.id === 'kernel' && hasOpt) r = 1.0;
      ramUsedGb += r;
      cpuPct += proc.cpuPct;
    }

    ramUsedGb = Math.round(ramUsedGb * 100) / 100;
    cpuPct = Math.min(100, Math.round(cpuPct));
    const ramPct = ramTotalGb > 0 ? Math.round((ramUsedGb / ramTotalGb) * 100) : 100;

    const st = partDef(pc.installed.storage);
    const isSsd = !!(st && st.isSsd);

    const oom = ramPct >= 100;
    const swap = !oom && ramPct >= 85;
    const speedPenalty = oom ? 0 : swap ? (isSsd ? 0.15 : 0.40) : 0;

    const temps = computeTemps(pc, cpuPct / 100);
    const thermalShutdown = temps.loadC >= 105;

    return {
      ramTotalGb,
      ramUsedGb,
      ramPct,
      cpuPct,
      swap,
      oom,
      speedPenalty,
      isSsd,
      cpuTempC: temps.loadC,
      thermalShutdown,
      ocUnstable: temps.ocUnstable
    };
  }

  // Проверка 5 кейсов ремонта ПК соседей (GDD v0.2 §6.4)
  function checkRepairRig(rig, caseDef) {
    if (!rig || !caseDef) return { ok: false, beep: 'none', msg: 'Нет активного заказа на ремонт.' };
    if (rig.pwrSwLoose || rig.psuDead) {
      return { ok: false, beep: 'none', msg: 'Тишина: кнопка питания (PWR_SW) не подключена или БП не прозвонён!' };
    }
    if (rig.cpu4Loose) {
      return { ok: false, beep: 'none', msg: 'Кулеры крутятся, POST молчит: кабель 4/8-pin CPU не подключён!' };
    }
    if (rig.ramLoose || rig.wrongRam) {
      return { ok: false, beep: '3_short', msg: 'POST: 3 коротких писка — планка RAM не переустановлена!' };
    }
    if (rig.dusty) {
      return { ok: false, beep: '1_short', msg: 'ПК стартовал, но кулер забит пылью (+15°C перегрев)! Продуй сжатым воздухом.' };
    }
    if (!rig.pasteApplied) {
      return { ok: false, beep: '1_short', msg: 'Перегрев в BIOS (>100°C)! Нанеси свежую термопасту.' };
    }
    if (rig.sataLoose || rig.bootPriority !== 'drive') {
      return { ok: false, beep: '1_short', msg: 'NO BOOTABLE DEVICE FOUND — подключи кабель SATA и проверь Boot Priority!' };
    }
    return {
      ok: true,
      beep: '1_short',
      msg: `POST: 1 короткий писк — ПК клиента (${caseDef.client}) полностью исправен и загрузил ОС!`
    };
  }

  root.UplinkPcSim = {
    createEmptyPc,
    checkCompatibility,
    computeTotalTdp,
    computeRamTotalGb,
    computeTemps,
    supportsOverclock,
    getPythonStepLimit,
    runPost,
    checkBoot,
    computeNoise,
    computeTaskManager,
    checkRepairRig
  };
})(typeof window !== 'undefined' ? window : globalThis);
