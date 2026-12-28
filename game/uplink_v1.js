/*
 * uplink_v1.js — интегрированный модуль Uplink (Bounce Map + контракты BioSynth + InterNIC логи)
 * Работает поверх реально собранного игроком ПК (лимит CPU шагов, RAM Task Manager, перки).
 * Поддерживает двухфазное затирание логов (InterNIC: Log Deleter v1 / Log Modifier v2)
 * и конкуренцию между покупным софтом (1.4 ГБ RAM) и самописным Python-скриптом (0.3 ГБ RAM).
 */
(function (root) {
  'use strict';

  const UPLINK_NODES = [
    { id: 'home', label: 'ДОМ [127.0.0.1]', short: 'Дом', x: 0.10, y: 0.72, type: 'home' },
    { id: 'internic', label: 'InterNIC [ПЕРВЫЙ УЗЕЛ]', short: 'InterNIC', x: 0.25, y: 0.30, type: 'proxy', slow: 0.15, isInternic: true },
    { id: 'lib_srv', label: 'Сервер Библиотеки', short: 'Библиотека', x: 0.34, y: 0.78, type: 'proxy', slow: 0.16 },
    { id: 'tverskaya', label: 'Узел «Тверская»', short: 'Тверская', x: 0.50, y: 0.26, type: 'proxy', slow: 0.18 },
    { id: 'orbital', label: 'Орбит-ретранслятор', short: 'Орбита', x: 0.59, y: 0.74, type: 'proxy', slow: 0.20 },
    { id: 'target_c1', label: 'БИОСИНТ // ШЛЮЗ-01', short: 'Шлюз-01', x: 0.84, y: 0.25, type: 'target', contractId: 'c1' },
    { id: 'target_c2', label: 'БИОСИНТ // ФАЙРВОЛ', short: 'Файрвол', x: 0.85, y: 0.54, type: 'target', contractId: 'c2' },
    { id: 'target_c3', label: 'БИОСИНТ // ПРОШИВКА', short: 'Прошивка', x: 0.83, y: 0.82, type: 'target', contractId: 'c3' }
  ];

  const UPLINK_CONTRACTS = [
    {
      id: 'c1',
      targetNode: 'target_c1',
      title: 'Контракт 01: Перехват токена BioSynth',
      topic: 'Строки, .strip(), срез [::-1]',
      reward: 500,
      tracePerSec: 3.0,
      minProxies: 1,
      sender: 'ПРИЗРАК // СОПРОТИВЛЕНИЕ',
      brief: 'Вызови packet = read_packet() → очисти «#» через .strip("#"), разверни срезом [::-1] и отправь в submit_key(key).',
      starter:
        '# Подключись через InterNIC к ШЛЮЗ-01\n' +
        'packet = read_packet()\n' +
        'print("Перехвачено:", packet)\n' +
        'key = packet.strip("#")[::-1]\n' +
        'submit_key(key)\n',
      hint: 'Строка "###99_TOBOROIB_ON###" после .strip("#")[::-1] станет "NO_BIOROBOT_99".',
      packet: '###99_TOBOROIB_ON###',
      expectedKey: 'NO_BIOROBOT_99'
    },
    {
      id: 'c2',
      targetNode: 'target_c2',
      title: 'Контракт 02: Пробой файрвола «Био-Реестр»',
      topic: 'Цикл for, списки, условие if ... in ...',
      reward: 1200,
      tracePerSec: 4.5,
      minProxies: 2,
      sender: 'ПРИЗРАК // СОПРОТИВЛЕНИЕ',
      brief: 'Вызови ports = scan_ports(). Циклом for найди все порты с "bio" и передай их в block_port(p). Обычные "ok:..." не трогай!',
      starter:
        '# Подключись к ФАЙРВОЛУ через 2+ прокси\n' +
        'ports = scan_ports()\n' +
        'print("Порты:", ports)\n' +
        'for p in ports:\n' +
        '    if "bio" in p:\n' +
        '        block_port(p)\n',
      hint: 'Используй for p in ports: -> if "bio" in p: -> block_port(p).',
      ports: ['ok:80', 'bio:443', 'ok:22', 'bio:8080', 'ok:53', 'bio:9001']
    },
    {
      id: 'c3',
      targetNode: 'target_c3',
      title: 'Контракт 03 (Неделя 2): Декодер HEX/XOR прошивки',
      topic: 'hex(), int(s, 16), XOR (^)',
      reward: 1800,
      tracePerSec: 5.2,
      minProxies: 2,
      sender: 'ПРИЗРАК // СОПРОТИВЛЕНИЕ',
      brief: 'Прошивка BioSynth защищена XOR-маской 0x5A! Вызови raw = read_hex() (вернёт "0x3F"), преобразуй в int(raw, 16), примени ^ 0x5A и отправь hex(...) в submit_patch(code).',
      starter:
        '# Неделя 2: Системы счисления и побитовый XOR\n' +
        'raw = read_hex()\n' +
        'val = int(raw, 16) ^ 0x5A\n' +
        'code = hex(val)\n' +
        'print("Патч:", code)\n' +
        'submit_patch(code)\n',
      hint: 'int("0x3F", 16) = 63; 63 ^ 0x5A = 101 = "0x65". Передай hex(val) в submit_patch(code).',
      rawHex: '0x3F',
      expectedHex: '0x65'
    }
  ];

  const BLACK_MARKET_SOFTWARE = [
    {
      id: 'log_mod_v2',
      title: 'Log Modifier v2 (InterNIC)',
      cost: 350,
      desc: 'Подменяет твой IP на чужой в логах InterNIC — полностью обнуляет пассивную трассировку и снижает CYBER HEAT.'
    },
    {
      id: 'proxy_v2',
      title: 'Proxy Relay v2',
      cost: 300,
      desc: 'Расширяет цепочку до 4 прокси и даёт −35% к скорости обратной трассировки.'
    },
    {
      id: 'bruteforcer_pro',
      title: 'BioBrute v3 (Покупной, 1.4 ГБ RAM)',
      cost: 400,
      desc: 'Автоматически решает контракт без кода, НО жрёт 1.4 ГБ RAM и 30% CPU (на 4 ГБ ПК легко поймать OOM/BSOD!).'
    }
  ];

  function createUplinkController(opts) {
    const getState = opts.getState;
    const onStateChange = opts.onStateChange || (() => {});
    const onLog = opts.onLog || (() => {});
    const getCanvas = opts.getCanvas;
    const audio = root.UplinkAudio;
    const pyMini = root.PyMini;
    const pcSim = root.UplinkPcSim;
    const stMod = root.UplinkState;

    let connected = false;
    let trace = 0;
    let traceTimer = null;
    let pulsePhase = 0;

    function getContractsList(st) {
      if (st && stMod && typeof stMod.getRunContent === 'function') {
        const rc = stMod.getRunContent(st);
        if (rc && Array.isArray(rc.uplinkContracts) && rc.uplinkContracts.length) {
          return rc.uplinkContracts;
        }
      }
      return UPLINK_CONTRACTS;
    }

    function getContract(id) {
      const list = getContractsList(getState ? getState() : null);
      return list.find(c => c.id === id) || list[0];
    }

    function maxProxies(st) {
      return st.uplink.upgrades.includes('proxy_v2') ? 4 : 2;
    }

    function traceSlowFactor(st) {
      let slow = 1;
      for (const id of st.uplink.route) {
        const node = UPLINK_NODES.find(n => n.id === id);
        if (node && node.slow) slow *= (1 - node.slow);
      }
      if (st.uplink.upgrades.includes('proxy_v2')) slow *= 0.65;
      if (stMod.hasPerk(st, 'gh_sand')) slow *= 0.80; // −20% к скорости Trace
      if (stMod.hasPerk(st, 'gh_decoy')) slow *= 0.85; // −15% к скорости Trace (Капстоун)
      return Math.max(0.18, slow);
    }

    function disconnect(silent) {
      if (traceTimer) {
        clearInterval(traceTimer);
        traceTimer = null;
      }
      connected = false;
      trace = 0;
      if (!silent) onLog('[СЕТЬ] Соединение разорвано.', 'log-sys');
      onStateChange();
    }

    function connect() {
      const st = getState();
      const uplinkProc = st.pcProcesses.find(p => p.id === 'uplink_app');
      if (uplinkProc && !uplinkProc.running) {
        uplinkProc.running = true;
      }
      const tm = pcSim.computeTaskManager(st.pc, st.pcProcesses, st.perks, st.mastery);
      if (tm.oom) {
        onLog('[BSOD/OOM] Нехватка RAM для запуска Uplink Bounce Map! Закрой лишние процессы в Диспетчере задач.', 'log-err');
        if (audio) audio.error();
        onStateChange();
        return;
      }
      if (!st.uplink.route.length) {
        onLog('[СЕТЬ] Выбери хотя бы 1 прокси-узел (рекомендуется InterNIC первым!).', 'log-err');
        if (audio) audio.error();
        return;
      }
      connected = true;
      trace = 0;
      if (audio) audio.connect();
      const c = getContract(st.uplink.activeContract);
      onLog(`[СЕТЬ] Туннель открыт: ДОМ → ${st.uplink.route.join(' → ')} → ${c.targetNode}`, 'log-ok');

      if (traceTimer) clearInterval(traceTimer);
      traceTimer = setInterval(() => {
        const cur = getState();
        const tmNow = pcSim.computeTaskManager(cur.pc, cur.pcProcesses, cur.perks, cur.mastery);
        // При свопе скорость работы падает, а трассировка кажется быстрее
        const swapPenaltyMult = tmNow.swap ? (1 + tmNow.speedPenalty) : 1;
        const step = (c.tracePerSec * traceSlowFactor(cur) * swapPenaltyMult) / 5;
        trace = Math.min(100, trace + step);
        if (trace >= 100) {
          disconnect(true);
          stMod.adjustStats(cur, { cyber: +25, stress: +12 });
          stMod.checkGameOver(cur);
          if (audio) audio.error();
          onLog('[ТРЕВОГА] TRACE 100%! Аварийный обрыв соединения. CYBER HEAT +25%!', 'log-err');
          onStateChange();
          return;
        }
        onStateChange();
      }, 200);
      onStateChange();
    }

    function dryRun(code) {
      const st = getState();
      const c = getContract(st.uplink.activeContract);
      const stepLimit = pcSim.getPythonStepLimit(st.pc, st.perks, st.mastery);
      const reportedTrains = [];
      let submittedKey = null;
      const blockedPorts = [];
      let submittedHex = null;
      const api = {
        read_schedule: () => (c.schedule ? c.schedule.slice() : []),
        report_train: (r) => { reportedTrains.push(String(r)); },
        read_packet: () => c.packet || '',
        submit_key: (k) => { submittedKey = String(k); },
        scan_ports: () => (c.ports ? c.ports.slice() : []),
        block_port: (p) => { blockedPorts.push(String(p)); },
        read_hex: () => c.rawHex || '0x00',
        submit_patch: (h) => { submittedHex = String(h).toLowerCase(); }
      };
      if (connected && !stMod.hasPerk(st, 'cd_sandbox')) {
        trace = Math.min(99, trace + 4);
      }
      const res = pyMini.runPython(code, { maxSteps: stepLimit, api });
      onLog(`[ТЕСТ ЛОКАЛЬНО] ${res.ok ? `OK (${res.steps}/${stepLimit} шагов)` : 'ОШИБКА'}`, res.ok ? 'log-sys' : 'log-err');
      for (const line of res.output) onLog('>>> ' + line, 'log-sys');
      if (!res.ok) {
        if (audio) audio.error();
        onLog('[ОШИБКА PYTHON] ' + res.error, 'log-err');
      } else {
        if (c.id === 'c0') onLog(`[ТЕСТ] report_train вызван для: [${reportedTrains.join(', ')}]`, 'log-sys');
        else if (c.id === 'c1') onLog(`[ТЕСТ] submit_key получил: «${submittedKey}»`, 'log-sys');
        else if (c.id === 'c2') onLog(`[ТЕСТ] block_port вызван для: [${blockedPorts.join(', ')}]`, 'log-sys');
        else if (c.id === 'c3') onLog(`[ТЕСТ] submit_patch получил: «${submittedHex}»`, 'log-sys');
        if (audio) audio.click();
      }
      onStateChange();
    }

    function runExploit(code, useBruteforcer) {
      const st = getState();
      if (!connected) {
        onLog('[СЕТЬ] Сначала проложи прокси и нажми «ПОДКЛЮЧИТЬСЯ»!', 'log-err');
        if (audio) audio.error();
        return;
      }
      const c = getContract(st.uplink.activeContract);
      const stepLimit = pcSim.getPythonStepLimit(st.pc, st.perks, st.mastery);

      // Проверка RAM: если запущен покупной брутфорсер (1.4 ГБ)
      if (useBruteforcer) {
        if (!st.uplink.upgrades.includes('bruteforcer_pro')) {
          onLog('[СОФТ] Сначала купи BioBrute v3 на Чёрном рынке.', 'log-err');
          return;
        }
        const bfProc = st.pcProcesses.find(p => p.id === 'bruteforcer');
        if (bfProc) bfProc.running = true;
        const tm = pcSim.computeTaskManager(st.pc, st.pcProcesses, st.perks, st.mastery);
        if (tm.oom) {
          disconnect(true);
          stMod.adjustStats(st, { cyber: +15, stress: +15 });
          stMod.checkGameOver(st);
          if (audio) audio.spark();
          onLog('[BSOD / OOM] Покупной BioBrute (1.4 ГБ) переполнил RAM! Обрыв рейда, CYBER HEAT +15%. Пиши лёгкий Python-скрипт!', 'log-err');
          onStateChange();
          return;
        }
        completeContract(st, c, 12, 'BioBrute v3 (1.4 ГБ RAM)');
        return;
      }

      // Проверка OOM и стабильности разгона перед запуском Python
      const tm = pcSim.computeTaskManager(st.pc, st.pcProcesses, st.perks, st.mastery);
      if (tm.oom) {
        disconnect(true);
        stMod.adjustStats(st, { cyber: +15 });
        stMod.checkGameOver(st);
        if (audio) audio.error();
        onLog('[OOM / BSOD] Память переполнена! Закрой лишние процессы в Диспетчере задач.', 'log-err');
        onStateChange();
        return;
      }
      if (tm.ocUnstable && Math.random() < 0.25) {
        disconnect(true);
        stMod.adjustStats(st, { cyber: +10, stress: +10 });
        stMod.checkGameOver(st);
        if (audio) audio.spark();
        onLog('[BSOD // OC UNSTABLE] Перегрев при разгоне CPU! Снизь разгон в BIOS или поставь мощный кулер.', 'log-err');
        onStateChange();
        return;
      }

      let passed = false;
      const reportedTrains = [];
      let submittedKey = null;
      const blockedPorts = [];
      let submittedHex = null;

      const api = {
        read_schedule: () => (c.schedule ? c.schedule.slice() : []),
        report_train: (r) => { reportedTrains.push(String(r)); },
        read_packet: () => c.packet || '',
        submit_key: (k) => { submittedKey = String(k); },
        scan_ports: () => (c.ports ? c.ports.slice() : []),
        block_port: (p) => { blockedPorts.push(String(p)); },
        read_hex: () => c.rawHex || '0x00',
        submit_patch: (h) => { submittedHex = String(h).toLowerCase(); }
      };

      const res = pyMini.runPython(code, { maxSteps: stepLimit, api });
      for (const line of res.output) onLog('>>> ' + line, 'log-sys');

      if (!res.ok) {
        if (audio) audio.error();
        onLog('[ОШИБКА PYTHON] ' + res.error, 'log-err');
        onStateChange();
        return;
      }

      if (c.id === 'c0') {
        const expected = c.expectedTrains || [];
        passed = reportedTrains.length === expected.length && expected.every(t => reportedTrains.includes(t));
        if (!passed) onLog(`[ОТКАЗ] Отправлены: [${reportedTrains.join(', ')}]. Нужно отобрать только корпоративные спецсоставы из расписания!`, 'log-err');
      } else if (c.id === 'c1') {
        passed = submittedKey === c.expectedKey;
        if (!passed) onLog(`[ОТКАЗ] Отправлено «${submittedKey}», ожидался ключ «${c.expectedKey}».`, 'log-err');
      } else if (c.id === 'c2') {
        const pref = c.badPrefix || 'bio';
        const expected = c.ports.filter(p => p.includes(pref));
        const okMatch = blockedPorts.length === expected.length && expected.every(p => blockedPorts.includes(p));
        passed = okMatch;
        if (!passed) onLog(`[ОТКАЗ] Заблокированы: [${blockedPorts.join(', ')}]. Нужно только порты с "${pref}"!`, 'log-err');
      } else if (c.id === 'c3') {
        passed = submittedHex === c.expectedHex;
        if (!passed) onLog(`[ОТКАЗ] Отправлено «${submittedHex}», ожидался патч «${c.expectedHex}».`, 'log-err');
      }

      if (passed) {
        completeContract(st, c, res.steps, `Python-скрипт (${res.steps}/${stepLimit} шагов)`);
      } else {
        if (audio) audio.error();
        onStateChange();
      }
    }

    function completeContract(st, c, steps, methodLabel) {
      disconnect(true);
      const firstTime = !st.uplink.completed.includes(c.id);
      const isPython = methodLabel && methodLabel.startsWith('Python');
      if (firstTime) {
        st.uplink.completed.push(c.id);
        const rewardCreds = (isPython && stMod.hasPerk(st, 'cd_runtime')) ? Math.round(c.reward * 1.4) : c.reward;
        st.uplink.credits += rewardCreds;
        stMod.addMoney(st, Math.round(rewardCreds * 0.5), `Uplink: ${c.title}`);
        stMod.adjustStats(st, { black: +10 });
        stMod.addXp(st, isPython ? 95 : 60, {
          track: isPython ? 'code' : 'opsec',
          masteryXp: isPython ? 75 : 40
        });
      }
      st.uplink.logsDirty = true;
      st.uplink.internicDirty = true;
      st.uplink.passiveTraceHoursLeft = stMod.hasPerk(st, 'gh_sand') ? 48 : 24;
      if (audio) audio.success();
      onLog(`[УСПЕХ] ${c.title} взломан (${methodLabel})! ${firstTime ? `+${c.reward} ¢` : '(повтор)'}`, 'log-ok');
      onLog(`[INTERNIC] Внимание: на узле первого прыжка осталась запись ROUTED 127.0.0.1 → ${c.targetNode}! Затри логи на InterNIC за ${st.uplink.passiveTraceHoursLeft} ч!`, 'log-warn');
      onStateChange();
    }

    function wipeInternicLogs(mode) {
      const st = getState();
      if (!st.uplink.logsDirty && !st.uplink.internicDirty) {
        onLog('[INTERNIC] Логи уже чисты.', 'log-sys');
        return;
      }
      if (mode === 'modifier' && !st.uplink.upgrades.includes('log_mod_v2')) {
        onLog('[INTERNIC] Нужен Log Modifier v2 (Чёрный рынок). Используй Log Deleter v1 или купи v2.', 'log-err');
        return;
      }
      st.uplink.logsDirty = false;
      st.uplink.internicDirty = false;
      st.uplink.passiveTraceHoursLeft = 0;

      if (mode === 'modifier') {
        st.uplink.credits += 100;
        stMod.adjustStats(st, { cyber: -15 });
        onLog('[INTERNIC // Log Modifier v2] Запись ROUTED 127.0.0.1 подменена на чужой IP! (+100 ¢, CYBER HEAT −15%)', 'log-ok');
      } else {
        st.uplink.credits += 50;
        stMod.adjustStats(st, { cyber: +5 });
        onLog('[INTERNIC // Log Deleter v1] Запись удалена (+50 ¢), но пустая дыра в логах заметна (+5% CYBER HEAT). Купи Log Modifier v2 для чистой работы.', 'log-warn');
      }
      if (audio) audio.success();
      onStateChange();
    }

    function buySoftware(id) {
      const st = getState();
      const sw = BLACK_MARKET_SOFTWARE.find(s => s.id === id);
      if (!sw) return;
      if (st.uplink.upgrades.includes(id)) return;
      const discount = st.rep.black >= 75 ? 0.8 : 1.0; // Чёрная >= 75 даёт скидку 20%
      const cost = Math.round(sw.cost * discount);
      if (st.uplink.credits < cost) {
        onLog(`[РЫНОК] Недостаточно кредитов (нужно ${cost} ¢).`, 'log-err');
        if (audio) audio.error();
        return;
      }
      st.uplink.credits -= cost;
      st.uplink.upgrades.push(id);
      if (audio) audio.success();
      onLog(`[РЫНОК] Установлен софт: ${sw.title} (−${cost} ¢).`, 'log-ok');
      onStateChange();
    }

    function selectNode(id) {
      const n = UPLINK_NODES.find(node => node.id === id);
      if (!n || connected || n.type === 'home') return;
      const st = getState();
      if (n.type === 'proxy') {
        const idx = st.uplink.route.indexOf(n.id);
        if (idx >= 0) {
          st.uplink.route.splice(idx, 1);
        } else if (st.uplink.route.length < maxProxies(st)) {
          st.uplink.route.push(n.id);
        } else {
          onLog(`[СЕТЬ] Лимит прокси: ${maxProxies(st)}. Купи Proxy Relay v2 для 4 узлов.`, 'log-warn');
        }
      } else if (n.type === 'target') {
        st.uplink.activeContract = n.contractId;
      }
      if (audio) audio.click();
      onStateChange();
    }

    function drawMap(animate = true) {
      const canvas = getCanvas ? getCanvas() : null;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const st = getState();
      if (animate) pulsePhase += 0.08;

      ctx.fillStyle = '#081823';
      ctx.fillRect(0, 0, w, h);

      // Subtle grid
      ctx.strokeStyle = 'rgba(148, 220, 255, 0.10)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 36) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 36) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      }

      // Route path
      const c = getContract(st.uplink.activeContract);
      const chain = ['home', ...st.uplink.route, c.targetNode];
      ctx.save();
      ctx.strokeStyle = connected ? '#6ef3c0' : '#87c6eb';
      ctx.lineWidth = connected ? 2.5 : 1.8;
      if (connected) ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -pulsePhase * 12;
      ctx.beginPath();
      chain.forEach((id, idx) => {
        const node = UPLINK_NODES.find(n => n.id === id);
        if (!node) return;
        const px = node.x * w;
        const py = node.y * h;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    return {
      getStatus: () => ({ connected, trace: Math.round(trace) }),
      getContractsList,
      getContract,
      maxProxies,
      connect,
      disconnect,
      dryRun,
      runExploit,
      wipeInternicLogs,
      buySoftware,
      selectNode,
      drawMap
    };
  }

  root.UplinkNet = {
    UPLINK_NODES,
    UPLINK_CONTRACTS,
    BLACK_MARKET_SOFTWARE,
    createUplinkController
  };
})(typeof window !== 'undefined' ? window : globalThis);
