/*
 * engine/state.js — чистый игровой стор «НОЧНОЙ КОД // UPLINK» v0.2 (без DOM!)
 * Управляет: режимом (standard/hardcore), календарём 1–6 сен, временем, статами тела,
 * баффами/дебаффами, экономикой, ДЗ + антиплагиатом, Барахолкой + торгом,
 * Радиорынком, долгом Дяди Славы, двойной репутацией, двухконтурным розыском,
 * XP/уровнями/перками, Ночным стелсом, 5 условиями Game Over, автосейвом и window.gameState.
 * Строго соответствует GDD v0.2 §4–§9 и §11.2.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'pb_uplink_v02_state';
  const MASTERY_THRESHOLDS = [0, 60, 160, 320, 560, 900]; // Ранги 0..5

  function createEmptyMastery() {
    return {
      hw: { xp: 0, rank: 0 },
      code: { xp: 0, rank: 0 },
      opsec: { xp: 0, rank: 0 },
      social: { xp: 0, rank: 0 }
    };
  }

  function ensureProgressionFields(st) {
    if (!st.runSeed) st.runSeed = ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 1337;
    if (!st.trait) st.trait = 'clean_slate';
    if (!st.mastery) st.mastery = createEmptyMastery();
    for (const k of ['hw', 'code', 'opsec', 'social']) {
      if (!st.mastery[k]) st.mastery[k] = { xp: 0, rank: 0 };
    }
    if (!st.weeklyActionCounts) st.weeklyActionCounts = {};
    if (!st.firstMilestones) st.firstMilestones = {};
    if (st.betaEnded === undefined) st.betaEnded = false;
    if (st.studyBuffReady === undefined) st.studyBuffReady = false;
    if (st.studyDoneToday === undefined) st.studyDoneToday = false;
    if (st.choresDoneToday === undefined) st.choresDoneToday = false;
    if (!st.dailyEventsResolved) st.dailyEventsResolved = {};
    if (!Array.isArray(st.radioLots)) st.radioLots = [];
    if (st.hwOptLeakShieldUsed === undefined) st.hwOptLeakShieldUsed = false;
    return st;
  }

  function deps() {
    const parts = root.UplinkParts || (typeof require === 'function' ? (require('../data/parts.js'), root.UplinkParts) : null);
    const cal = root.UplinkCalendar || (typeof require === 'function' ? (require('../data/calendar.js'), root.UplinkCalendar) : null);
    const jobs = root.UplinkJobs || (typeof require === 'function' ? (require('../data/jobs.js'), root.UplinkJobs) : null);
    const sim = root.UplinkPcSim || (typeof require === 'function' ? (require('./pc_sim.js'), root.UplinkPcSim) : null);
    const procgen = root.UplinkProcGen || (typeof require === 'function' ? (require('./procgen.js'), root.UplinkProcGen) : null);
    return { parts, cal, jobs, sim, procgen };
  }

  // Кэш процедурного контента на текущий runSeed (детерминированный роглайт)
  let _cachedSeed = null;
  let _cachedRunContent = null;

  function getRunContent(st) {
    ensureProgressionFields(st);
    const { parts, cal, jobs, procgen } = deps();
    if (_cachedSeed === st.runSeed && _cachedRunContent) return _cachedRunContent;
    if (!procgen) {
      return {
        lessons: { 1: cal.LESSON_1_BUSES, 2: cal.LESSON_2_XRAY, 3: cal.LESSON_3_MEMORY, 4: cal.LESSON_4_EXAM },
        homeworkPool: jobs.HOMEWORK_POOL,
        repairCases: jobs.REPAIR_CASES,
        dailyEvents: {},
        uplinkContracts: null
      };
    }
    _cachedSeed = st.runSeed;
    _cachedRunContent = {
      lessons: {
        1: procgen.generateLesson1(st.runSeed, cal.LESSON_1_BUSES),
        2: procgen.generateLesson2(st.runSeed, cal.LESSON_2_XRAY, parts),
        3: procgen.generateLesson3(st.runSeed, cal.LESSON_3_MEMORY),
        4: procgen.generateLesson4(st.runSeed, cal.LESSON_4_EXAM, parts)
      },
      homeworkPool: procgen.generateHomeworkPool(st.runSeed, parts),
      repairCases: procgen.generateRepairCases(st.runSeed),
      dailyEvents: procgen.generateDailyEvents(st.runSeed),
      uplinkContracts: procgen.generateUplinkContracts(st.runSeed)
    };
    return _cachedRunContent;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function formatTime(min) {
    const m = ((Math.floor(min) % 1440) + 1440) % 1440;
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function nextUid(st) {
    st._uidSeq = (st._uidSeq || 1) + 1;
    return 'item_' + st._uidSeq;
  }

  function createInitialState(mode, traitId, customSeed) {
    const { sim } = deps();
    const chosenTrait = traitId || 'clean_slate';
    const seed = (customSeed !== undefined && customSeed !== null)
      ? ((customSeed >>> 0) || 1)
      : (((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 1337);
    const st = {
      version: '0.2.0',
      runSeed: seed,
      mode: mode === 'hardcore' ? 'hardcore' : 'standard',
      modeSelected: !!mode,
      trait: chosenTrait,
      screen: 'phone', // 'phone' | 'school' | 'bench' | 'bios' | 'pc'
      day: 1,          // 1..6 (Вт 1 сен .. Вс 6 сен)
      timeMin: 450,    // 07:30
      money: 500,
      debt: 0,
      slavaLoanActive: false,
      slavaGrayContractDue: false,
      stats: {
        sleep: 85,
        hunger: 80,
        stress: 10,
        gpa: 5.0
      },
      grades: [], // [{ day, grade, label }]
      consecutiveZeroHungerDays: 0,
      consecutiveMaxStressDays: 0,
      energyDrinkCrashAtMin: null, // timeMin when energy drink crashes
      rep: {
        white: 20,
        black: 0
      },
      heat: {
        alert: 0,
        cyber: 0
      },
      xp: 0,
      level: 1,
      sp: 0,
      perks: [],
      mastery: createEmptyMastery(),
      weeklyActionCounts: {},
      firstMilestones: {},
      inventory: [], // [{ uid, partId, broken, inspected, buyPrice, isUsed }]
      consumables: {
        paste: 0,
        air: 0,
        multimeter: false
      },
      pc: sim.createEmptyPc(),
      // Daily flags & unlocks
      prologueSeen: false,
      schoolDoneToday: false,
      schoolRetakeUsed: false,
      labHelpDoneToday: false,
      dinnerEatenToday: false,
      studyDoneToday: false,
      studyBuffReady: false,
      choresDoneToday: false,
      dailyEventsResolved: {},
      hwOptLeakShieldUsed: false,
      benchUnlocked: false,
      technoUnlocked: false,
      hwUnlocked: false,
      fleaUnlocked: false,
      repairUnlocked: false,
      radioMarketVisited: false,
      radioLots: [],
      ghostContacted: false,
      // Jobs & anti-plagiarism
      hwDoneToday: 0,
      hwFastByClass: {}, // { '10B': 2 }
      hwCompletedIds: [],
      repairCompletedIds: [],
      activeRepair: null, // { caseId, rig, leaked }
      // Flea market daily lots
      fleaLots: [], // [{ lotId, partId, basePrice, price, broken, inspected, haggleTries, blacklisted }]
      // Messages / transactions log
      messages: [
        {
          id: 'msg_init_mom',
          from: 'Мама',
          day: 1,
          time: '07:30',
          text: 'С первым сентября! За пятёрку дам 400 ₽, за контрольную в пятницу ещё 1 000 ₽. На нас двоих сегодня один талон. Поужинай дома с 18:00 до 20:30, я на смене поем.'
        },
        {
          id: 'msg_init_self',
          from: 'Заметки',
          day: 1,
          time: '07:30',
          text: 'В 08:30 первый урок информатики. На смартфоне установлен NetTerm Lite — можно проверить в меню.'
        }
      ],
      transactions: [
        { day: 1, time: '07:30', delta: 500, label: 'Стартовый капитал' }
      ],
      // Uplink v1/v2 bridge state
      uplink: {
        credits: 0,
        completed: [],
        upgrades: [],
        activeContract: 'c0',
        route: ['internic'],
        logsDirty: false,
        internicDirty: false,
        passiveTraceHoursLeft: 0,
        commercialTools: {
          bruteforcer: false,
          proxyBypass: false
        }
      },
      // Task manager processes on Home PC
      pcProcesses: [
        { id: 'kernel', name: 'kernel (Ядро CYBER-OS)', ramGb: 1.2, cpuPct: 10, running: true, essential: true },
        { id: 'terminal', name: 'terminal + py-mini IDE', ramGb: 0.6, cpuPct: 10, running: true, essential: false },
        { id: 'uplink_app', name: 'Uplink Bounce Map + Trace', ramGb: 0.8, cpuPct: 15, running: false, essential: false },
        { id: 'browser', name: 'Browser / Справочник', ramGb: 1.0, cpuPct: 15, running: false, essential: false },
        { id: 'bruteforcer', name: 'Покупной Брутфорсер/Сниффер', ramGb: 1.4, cpuPct: 30, running: false, essential: false }
      ],
      gameOver: null, // { code, title, reason, canRollback }
      victoryWeek1: false,
      betaEnded: false,
      morningSnapshot: null,
      _uidSeq: 1
    };

    // Применение стартовых Черт (Traits)
    if (chosenTrait === 'tinkerer') {
      st.money = 250;
      st.consumables.multimeter = true;
      st.mastery.hw = { xp: 60, rank: 1 };
      st.transactions[0] = { day: 1, time: '07:30', delta: 250, label: 'Стартовый капитал (Технарь)' };
    } else if (chosenTrait === 'street_dealer') {
      st.money = 800;
      st.rep.black = 15;
      st.heat.alert = 10;
      st.transactions[0] = { day: 1, time: '07:30', delta: 800, label: 'Стартовый капитал (Уличный делец)' };
    }

    generateFleaLots(st);
    generateRadioMarketLots(st);
    saveMorningSnapshot(st);
    return st;
  }

  function hasPerk(st, perkId) {
    return st.perks.includes(perkId);
  }

  function getActiveModifiers(st) {
    const mods = {
      wellRested: st.stats.sleep >= 80,     // +20% XP, +20% time
      sleepDeprived: st.stats.sleep < 25,   // blur, -20% time
      wellFed: st.stats.hunger >= 80,       // -25% sleep cost on jobs, 1 forgiven mistake
      hungry: st.stats.hunger < 20,         // blocks repairs, +10 stress/h
      coldHead: st.stats.stress <= 15,      // +15% job pay, 0% bend chance
      onEdge: st.stats.stress >= 85,        // 15% bend/cable mistake chance
      honors: st.stats.gpa >= 4.5,          // +25% parent allowance
      onWatch: st.stats.gpa < 3.0           // curfew 22:30 instead of 23:00, no bonus
    };
    return mods;
  }

  function getCurfewStartMin(st) {
    return st.stats.gpa < 3.0 ? 1350 : 1380; // 22:30 or 23:00
  }

  function isCurfewActive(st) {
    return st.timeMin >= getCurfewStartMin(st) || st.timeMin < 240; // 23:00(22:30)..04:00
  }

  function logTx(st, delta, label) {
    st.transactions.unshift({
      day: st.day,
      time: formatTime(st.timeMin),
      delta,
      label
    });
    if (st.transactions.length > 40) st.transactions.length = 40;
  }

  function pushMessage(st, from, text) {
    st.messages.unshift({
      id: nextUid(st),
      from,
      day: st.day,
      time: formatTime(st.timeMin),
      text
    });
    if (st.messages.length > 35) st.messages.length = 35;
  }

  function addMoney(st, amount, label) {
    const rounded = Math.round(amount);
    st.money += rounded;
    logTx(st, rounded, label || (rounded >= 0 ? 'Доход' : 'Расход'));
    return rounded;
  }

  // Прогрессивная кривая XP: Δ(L→L+1) = 100 + 35*(L-1) + 5*(L-1)^2 (L1=0, L2=100, L3=240, L4=430...)
  function xpForLevel(lvl) {
    if (lvl <= 1) return 0;
    let total = 0;
    for (let l = 1; l < lvl; l++) {
      total += 100 + 35 * (l - 1) + 5 * (l - 1) * (l - 1);
    }
    return total;
  }

  function getMasteryRank(st, track) {
    ensureProgressionFields(st);
    return st.mastery[track] ? st.mastery[track].rank : 0;
  }

  function addMasteryXp(st, track, amount) {
    ensureProgressionFields(st);
    if (!track || !st.mastery[track] || !amount || amount <= 0) return { xp: 0, rank: 0, rankedUp: false };
    const m = st.mastery[track];
    const prevRank = m.rank;
    m.xp += Math.round(amount);
    let newRank = 0;
    for (let r = MASTERY_THRESHOLDS.length - 1; r >= 0; r--) {
      if (m.xp >= MASTERY_THRESHOLDS[r]) { newRank = r; break; }
    }
    m.rank = newRank;
    return { xp: m.xp, rank: m.rank, rankedUp: m.rank > prevRank };
  }

  function getDiminishingFactor(st, actionKey) {
    ensureProgressionFields(st);
    if (!actionKey) return 1.0;
    const count = (st.weeklyActionCounts[actionKey] || 0) + 1;
    st.weeklyActionCounts[actionKey] = count;
    if (count <= 2) return 1.0;
    if (count <= 4) return 0.65;
    return 0.35;
  }

  function addXp(st, baseXp, opts) {
    ensureProgressionFields(st);
    const o = opts || {};
    const mods = getActiveModifiers(st);
    let bonus = 0;
    if (mods.wellRested) bonus += 0.20;
    if (st.trait === 'night_owl' && isCurfewActive(st)) bonus += 0.15;
    if (o.cleanBonus) bonus += 0.25;
    if (o.perfectionistEligible && st.trait === 'perfectionist') bonus += 0.25;
    if (o.firstTimeKey && !st.firstMilestones[o.firstTimeKey]) {
      st.firstMilestones[o.firstTimeKey] = true;
      bonus += 0.50;
    }
    if (o.track === 'code' && getMasteryRank(st, 'code') >= 5) bonus += 0.15;

    const posMult = Math.min(1.6, 1.0 + bonus);
    const dimMult = getDiminishingFactor(st, o.actionKey);
    const gained = Math.max(1, Math.round(baseXp * posMult * dimMult));
    st.xp += gained;
    let leveledUp = false;
    while (st.xp >= xpForLevel(st.level + 1)) {
      st.level += 1;
      st.sp += 1;
      leveledUp = true;
    }
    let masteryRes = null;
    if (o.track) {
      const mAmount = Math.round((o.masteryXp != null ? o.masteryXp : baseXp) * dimMult);
      masteryRes = addMasteryXp(st, o.track, mAmount);
    }
    return { gained, leveledUp, level: st.level, sp: st.sp, dimMult, mastery: masteryRes };
  }

  function canBuyPerk(st, perkId) {
    ensureProgressionFields(st);
    const { jobs } = deps();
    const perk = jobs.getPerkById(perkId);
    if (!perk) return { ok: false, reason: 'Перк не найден.' };
    if (hasPerk(st, perkId)) return { ok: false, reason: 'Перк уже изучен.' };
    if (st.sp < 1) return { ok: false, reason: 'Недостаточно очков навыков (SP).' };

    const trackRank = getMasteryRank(st, perk.track);
    const trackDef = jobs.getMasteryTrack ? jobs.getMasteryTrack(perk.track) : null;
    const trackName = trackDef ? trackDef.name : perk.track;

    if (perk.tier === 2) {
      const hasParent = perk.requires ? hasPerk(st, perk.requires) : true;
      const hasAltMastery = perk.minMasteryAlt && trackRank >= perk.minMasteryAlt;
      if (!hasParent && !hasAltMastery) {
        const req = jobs.getPerkById(perk.requires);
        return {
          ok: false,
          reason: `Нужен «${req ? req.name : perk.requires}» или Мастерство ${trackName} R${perk.minMasteryAlt || 2}.`
        };
      }
    } else if (perk.tier === 3) {
      // Жёсткий порог Капстоуна: 2 перка в ветке + один из T2 + Мастерство R3
      const branchOwned = jobs.PERKS.filter(p => p.branch === perk.branch && hasPerk(st, p.id)).length;
      const minOwned = perk.minBranchOwned || 2;
      const minMast = perk.minMastery || 3;
      const hasT2 = !perk.requiresAny || perk.requiresAny.some(id => hasPerk(st, id));
      if (branchOwned < minOwned || !hasT2 || trackRank < minMast) {
        return {
          ok: false,
          reason: `Капстоун: нужно ${minOwned} перка в ветке (включая Т2) и Мастерство «${trackName}» R${minMast} (сейчас R${trackRank}).`
        };
      }
    } else if (perk.requires && !hasPerk(st, perk.requires)) {
      const req = jobs.getPerkById(perk.requires);
      return { ok: false, reason: `Сначала изучи «${req ? req.name : perk.requires}».` };
    }
    return { ok: true, reason: '' };
  }

  function buyPerk(st, perkId) {
    const { jobs } = deps();
    const check = canBuyPerk(st, perkId);
    if (!check.ok) return { ok: false, msg: check.reason };
    const perk = jobs.getPerkById(perkId);
    st.sp -= 1;
    st.perks.push(perkId);
    return { ok: true, msg: `Изучен перк «${perk.name}»!` };
  }

  // Свободный Respec (как в Cyberpunk 2077 2.0): бесплатно возвращает все SP
  function respecPerks(st) {
    ensureProgressionFields(st);
    const refunded = st.perks.length;
    if (refunded === 0) return { ok: false, refunded: 0, msg: 'Нет изученных перков для сброса.' };
    st.sp += refunded;
    st.perks = [];
    return { ok: true, refunded, msg: `Перки сброшены! Возвращено ${refunded} SP.` };
  }

  // Починка бракованной б/у детали (открывается перком hw_solder «Паяльник и BIOS»)
  function repairBrokenPart(st, uid) {
    ensureProgressionFields(st);
    const { parts } = deps();
    if (!hasPerk(st, 'hw_solder')) {
      return { ok: false, msg: 'Для починки деталей нужен перк «Паяльник и BIOS» (Железячник Т2-Б).' };
    }
    const item = st.inventory.find(i => i.uid === uid);
    if (!item) return { ok: false, msg: 'Деталь не найдена в инвентаре.' };
    if (!item.broken) return { ok: false, msg: 'Эта деталь уже исправна.' };
    const def = parts.getPartById(item.partId);
    item.broken = false;
    item.inspected = true;
    const sleepDelta = (st.trait === 'night_owl' && isCurfewActive(st)) ? -6 : -10;
    adjustStats(st, { sleep: sleepDelta, stress: +8 });
    const xpRes = addXp(st, 25, { track: 'hw', masteryXp: 35, actionKey: 'solder_fix', firstTimeKey: 'first_solder' });
    advanceTime(st, 60);
    return {
      ok: true,
      msg: `Перепаяно «${def ? def.name : item.partId}» — деталь исправна! (1 ч, +${xpRes.gained} XP, Железо +35).`
    };
  }

  function recalcGpa(st) {
    if (!st.grades.length) {
      st.stats.gpa = 5.0;
      return;
    }
    const sum = st.grades.reduce((acc, g) => acc + g.grade, 0);
    st.stats.gpa = Math.round((sum / st.grades.length) * 100) / 100;
  }

  function adjustStats(st, delta) {
    ensureProgressionFields(st);
    if (delta.sleep) {
      let sDelta = delta.sleep;
      if (sDelta < 0 && st.trait === 'night_owl' && isCurfewActive(st)) {
        sDelta = Math.round(sDelta * 0.6);
      }
      st.stats.sleep = clamp(Math.round(st.stats.sleep + sDelta), 0, 100);
    }
    if (delta.hunger) st.stats.hunger = clamp(Math.round(st.stats.hunger + delta.hunger), 0, 100);
    if (delta.stress) st.stats.stress = clamp(Math.round(st.stats.stress + delta.stress), 0, 100);
    if (delta.white) {
      let wDelta = delta.white;
      if (wDelta > 0 && st.trait === 'street_dealer') wDelta = Math.max(1, Math.round(wDelta * 0.75));
      st.rep.white = clamp(Math.round(st.rep.white + wDelta), 0, 100);
    }
    if (delta.black) st.rep.black = clamp(Math.round(st.rep.black + delta.black), 0, 100);
    if (delta.alert) {
      let aDelta = delta.alert;
      if (aDelta > 0 && getMasteryRank(st, 'opsec') >= 3) aDelta = Math.max(1, Math.round(aDelta * 0.9));
      st.heat.alert = clamp(Math.round(st.heat.alert + aDelta), 0, 100);
    }
    if (delta.cyber) {
      let cDelta = delta.cyber;
      if (cDelta > 0) {
        if (hasPerk(st, 'gh_decoy')) cDelta = Math.max(1, Math.round(cDelta * 0.75));
        if (getMasteryRank(st, 'opsec') >= 5) cDelta = Math.max(1, Math.round(cDelta * 0.85));
      }
      st.heat.cyber = clamp(Math.round(st.heat.cyber + cDelta), 0, 100);
    }
  }

  function advanceTime(st, minutes) {
    if (minutes <= 0) return { crashed: false };
    const modsBefore = getActiveModifiers(st);
    const hours = minutes / 60;
    st.timeMin += minutes;

    // Голод добавляет +10 стресса в час
    if (modsBefore.hungry) {
      adjustStats(st, { stress: Math.round(10 * hours) });
    }

    // Проверка отката энергетика (через 3 часа)
    let crashed = false;
    if (st.energyDrinkCrashAtMin !== null && st.timeMin >= st.energyDrinkCrashAtMin) {
      st.energyDrinkCrashAtMin = null;
      adjustStats(st, { sleep: -25, stress: +18 });
      crashed = true;
    }

    // Проверка пассивной трассировки Uplink (если логи не затёрты)
    if (st.uplink && st.uplink.internicDirty) {
      st.uplink.passiveTraceHoursLeft = Math.max(0, st.uplink.passiveTraceHoursLeft - hours);
      if (st.uplink.passiveTraceHoursLeft <= 0) {
        st.uplink.internicDirty = false;
        adjustStats(st, { cyber: +35 });
        pushMessage(st, 'ТРЕВОГА // INTERNIC', 'Пассивная трассировка дошла до твоего IP! CYBER HEAT +35%.');
      }
    }

    checkGameOver(st);
    return { crashed };
  }

  function generateFleaLots(st, rng) {
    const { parts } = deps();
    const rand = rng || Math.random;
    const pool = parts.FLEA_PARTS.slice();
    const count = st.rep.black >= 30 ? 8 : 6; // Чёрная >= 30 открывает закрытые лоты
    const lots = [];
    for (let i = 0; i < count && pool.length > 0; i++) {
      const idx = Math.floor(rand() * pool.length);
      const p = pool.splice(idx, 1)[0];
      const isClosedDeal = st.rep.black >= 30 && i >= 6;
      const basePrice = isClosedDeal ? Math.round(p.price * 0.85) : p.price;
      lots.push({
        lotId: nextUid(st),
        partId: p.id,
        basePrice,
        price: basePrice,
        broken: rand() < p.defectChance,
        inspected: false,
        haggleTries: 0,
        blacklisted: false,
        isClosedDeal
      });
    }
    st.fleaLots = lots;
  }

  function generateRadioMarketLots(st, rng) {
    const { parts, procgen } = deps();
    const rand = rng || (procgen ? procgen.makeRng((st.runSeed ^ 0x9999) >>> 0) : Math.random);
    const specials = ['mb_a320', 'cpu_ath3000', 'ram_ddr4_8', 'ssd_sata240', 'psu_aero450', 'cool_frost95'];
    const pool = specials.map(id => parts.getPartById(id)).filter(Boolean);
    const lots = [];
    for (let i = 0; i < 3 && pool.length > 0; i++) {
      const idx = Math.floor(rand() * pool.length);
      const p = pool.splice(idx, 1)[0];
      const discPrice = Math.round(p.price * 0.78);
      lots.push({
        lotId: nextUid(st),
        partId: p.id,
        price: discPrice,
        broken: false,
        inspected: true,
        isRadioSpecial: true
      });
    }
    st.radioLots = lots;
  }

  function buyRadioLot(st, lotId) {
    const { parts } = deps();
    if (st.day !== 5 || st.timeMin < 660 || st.timeMin > 1020) {
      return { ok: false, msg: 'Радиорынок открыт только в Субботу с 11:00 до 17:00!' };
    }
    const idx = (st.radioLots || []).findIndex(l => l.lotId === lotId);
    if (idx === -1) return { ok: false, msg: 'Лот уже разобрали.' };
    const lot = st.radioLots[idx];
    if (st.money < lot.price) return { ok: false, msg: `Недостаточно средств (нужно ${lot.price} ₽).` };
    const def = parts.getPartById(lot.partId);
    addMoney(st, -lot.price, `Радиорынок: ${def ? def.name : lot.partId}`);
    st.inventory.push({
      uid: nextUid(st),
      partId: lot.partId,
      broken: false,
      inspected: true,
      buyPrice: lot.price,
      isUsed: true
    });
    st.radioLots.splice(idx, 1);
    st.radioMarketVisited = true;
    advanceTime(st, 20);
    return { ok: true, msg: `Куплено на Радиорынке: ${def ? def.name : lot.partId} за ${lot.price} ₽!` };
  }

  // --- Вечерние и выходные активности + ежедневные микрособытия ---
  function doRestActivity(st) {
    adjustStats(st, { stress: -18, sleep: -4 });
    advanceTime(st, 60);
    return { ok: true, msg: 'Прогулка и музыка (1 ч): Стресс −18, Сон −4.' };
  }

  function doStudyPrep(st) {
    const { cal } = deps();
    const dayInfo = cal.getDayInfo(st.day);
    if (dayInfo.isWeekend) return { ok: false, msg: 'В выходные уроков нет — лучше займись сборкой или ремонтом.' };
    if (st.studyDoneToday) return { ok: false, msg: 'Сегодня ты уже повторял конспект.' };
    if (!st.schoolDoneToday) return { ok: false, msg: 'Сначала сходи на сегодняшний урок в Кабинет 407.' };
    st.studyDoneToday = true;
    st.studyBuffReady = true;
    adjustStats(st, { sleep: -10, stress: +4 });
    const xpRes = addXp(st, 25, { track: 'code', masteryXp: 20, actionKey: 'study_prep' });
    addMasteryXp(st, 'hw', 15);
    advanceTime(st, 60);
    return { ok: true, msg: `Повторил тему 1.1 (1 ч): +${xpRes.gained} XP, бафф «Подготовлен» на следующий урок (+15% времени, +1 прощённая ошибка)!` };
  }

  function doHouseChores(st) {
    if (st.choresDoneToday) return { ok: false, msg: 'Сегодня ты уже помог дома.' };
    st.choresDoneToday = true;
    adjustStats(st, { white: +6, stress: -6, sleep: -10, hunger: -5 });
    const xpRes = addXp(st, 15, { track: 'social', masteryXp: 15, actionKey: 'chores' });
    advanceTime(st, 60);
    return { ok: true, msg: `Помощь по дому (1 ч): Белая реп. +6, Стресс −6, +${xpRes.gained} XP.` };
  }

  function resolveDailyEvent(st, choiceIdx) {
    ensureProgressionFields(st);
    const content = getRunContent(st);
    const ev = content.dailyEvents && content.dailyEvents[st.day];
    if (!ev) return { ok: false, msg: 'Сегодня событий нет.' };
    if (st.dailyEventsResolved[st.day]) return { ok: false, msg: 'Событие дня уже завершено.' };
    const ch = ev.choices[choiceIdx];
    if (!ch) return { ok: false, msg: 'Некорректный выбор.' };

    st.dailyEventsResolved[st.day] = true;
    const ef = ch.effect || {};
    if (ef.money) addMoney(st, ef.money, ev.title);
    if (ef.paste) st.consumables.paste += ef.paste;
    adjustStats(st, {
      sleep: ef.sleep || 0,
      hunger: ef.hunger || 0,
      stress: ef.stress || 0,
      white: ef.white || 0,
      black: ef.black || 0,
      alert: ef.alert || 0
    });
    if (ef.xp) addXp(st, ef.xp, { actionKey: 'daily_event' });
    if (ef.mastery) {
      for (const k of Object.keys(ef.mastery)) {
        addMasteryXp(st, k, ef.mastery[k]);
      }
    }
    checkGameOver(st);
    return { ok: true, msg: `${ev.title}: ${ch.label}` };
  }

  function finishBetaWeek(st) {
    if (st.day < 6 || !st.pc.postPassed || !st.pc.bootReady) {
      return { ok: false, msg: 'Завершить Первую неделю можно в Воскресенье после сборки и запуска ПК.' };
    }
    st.betaEnded = true;
    st.victoryWeek1 = true;
    return { ok: true, betaEnded: true, msg: 'Первая неделя завершена!' };
  }

  function saveMorningSnapshot(st) {
    const clone = JSON.parse(JSON.stringify(st));
    clone.morningSnapshot = null;
    st.morningSnapshot = clone;
  }

  function rollbackToMorning(st) {
    if (st.mode === 'hardcore' || !st.morningSnapshot) {
      return { ok: false, msg: 'В режиме Хардкор (Ironman) откат невозможен.' };
    }
    const snap = JSON.parse(JSON.stringify(st.morningSnapshot));
    Object.keys(st).forEach(k => delete st[k]);
    Object.assign(st, snap);
    saveMorningSnapshot(st);
    st.gameOver = null;
    return { ok: true, msg: `Откат к утру дня ${st.day} выполнен.` };
  }

  // Проверка всех 5 условий Game Over (GDD v0.2 §9)
  function checkGameOver(st) {
    if (st.gameOver) return st.gameOver;
    const canRollback = st.mode === 'standard' && !!st.morningSnapshot;

    // 1. Вылет / Домашний арест: 3 двойки за неделю ИЛИ провал пятничной КР при среднем балле < 2.8
    const twosCount = st.grades.filter(g => g.grade <= 2).length;
    const failedExam = st.grades.some(g => g.isExam && g.grade <= 2);
    if (twosCount >= 3 || (failedExam && st.stats.gpa < 2.8)) {
      st.gameOver = {
        code: 'ACADEMIC_ARREST',
        title: 'ВЫЛЕТ / ДОМАШНИЙ АРЕСТ',
        reason: twosCount >= 3
          ? 'Получено 3 двойки за неделю — родители посадили под домашний арест и запретили компьютер.'
          : 'Провал пятничной контрольной при среднем балле ниже 2.8 — доступ к технике закрыт.',
        canRollback
      };
      return st.gameOver;
    }

    // 2. Школьная облава: ALERT = 100%
    if (st.heat.alert >= 100) {
      st.gameOver = {
        code: 'SCHOOL_BUST',
        title: 'ШКОЛЬНАЯ ОБЛАВА (ALERT 100%)',
        reason: 'Вызов родителей к директору: вскрылись нарушения режима и школьного устава. ПК запрещён.',
        canRollback
      };
      return st.gameOver;
    }

    // 3. Истощение: Сон = 0 ИЛИ (Сытость = 0 / Стресс = 100 держатся 2 дня подряд)
    if (st.stats.sleep <= 0) {
      st.gameOver = {
        code: 'EXHAUSTION',
        title: 'ИСТОЩЕНИЕ (ОБМОРОК)',
        reason: 'Сон упал до 0 — ты потерял сознание от переутомления. Врач строго запретил компьютер.',
        canRollback
      };
      return st.gameOver;
    }
    if (st.consecutiveZeroHungerDays >= 2 || st.consecutiveMaxStressDays >= 2) {
      st.gameOver = {
        code: 'EXHAUSTION',
        title: 'ИСТОЩЕНИЕ ОРГАНИЗМА',
        reason: 'Критический голод или предельный стресс держались 2 дня подряд. Врач запретил нагрузки.',
        canRollback
      };
      return st.gameOver;
    }

    // 4. Провал дедлайна: Вс 23:59 (day === 6 && timeMin >= 1439) а ПК не прошёл POST/BIOS
    if (st.day >= 6 && st.timeMin >= 1439 && (!st.pc.postPassed || !st.pc.bootReady)) {
      st.gameOver = {
        code: 'DEADLINE_MISSED',
        title: 'ДЕДЛАЙН ПРОСРОЧЕН (ВС 23:59)',
        reason: 'К концу воскресенья рабочий ПК не прошёл POST/BIOS. Сигнал «Призрака» потерян навсегда.',
        canRollback
      };
      return st.gameOver;
    }

    // 5. Кибер-арест: CYBER HEAT = 100%
    if (st.heat.cyber >= 100) {
      st.gameOver = {
        code: 'CYBER_ARREST',
        title: 'КИБЕР-АРЕСТ (CYBER HEAT 100%)',
        reason: 'Служба безопасности BioSynth вычислила твой адрес по незатёртым следам.',
        canRollback
      };
      return st.gameOver;
    }

    return null;
  }

  // --- Еда и Энергетик (GDD v0.2 §6.2) ---
  function eatMeal(st, type) {
    if (type === 'home_dinner') {
      if (st.dinnerEatenToday) return { ok: false, msg: 'Домашний ужин сегодня уже съеден.' };
      if (st.timeMin < 1080 || st.timeMin > 1230) {
        return { ok: false, msg: 'Домашний ужин доступен с 18:00 до 20:30.' };
      }
      if (st.rep.white < 20) {
        return { ok: false, msg: 'Белая репутация ниже 20 — родители не оставили ужин.' };
      }
      st.dinnerEatenToday = true;
      adjustStats(st, { hunger: +55, stress: -5 });
      advanceTime(st, 30);
      return { ok: true, msg: 'Домашний ужин (0 ₽): Сытость +55, Стресс −5.' };
    }
    if (type === 'buffet') {
      if (st.money < 150) return { ok: false, msg: 'Недостаточно средств (нужно 150 ₽).' };
      addMoney(st, -150, 'Перекус / Буфет');
      adjustStats(st, { hunger: +35 });
      advanceTime(st, 20);
      return { ok: true, msg: 'Перекус (−150 ₽): Сытость +35.' };
    }
    if (type === 'shawarma') {
      if (st.money < 280) return { ok: false, msg: 'Недостаточно средств (нужно 280 ₽).' };
      addMoney(st, -280, 'Шаурма / Ночная лапша');
      adjustStats(st, { hunger: +65, stress: -8 });
      advanceTime(st, 30);
      return { ok: true, msg: 'Шаурма (−280 ₽): Сытость +65, Стресс −8.' };
    }
    if (type === 'energy') {
      if (st.money < 180) return { ok: false, msg: 'Недостаточно средств (нужно 180 ₽).' };
      addMoney(st, -180, 'Энергетик');
      adjustStats(st, { sleep: +30 });
      st.energyDrinkCrashAtMin = st.timeMin + 180; // через 3 часа откат −25 сна, +18 стресса
      return { ok: true, msg: 'Энергетик (−180 ₽): Сон +30 на 3 часа (затем жёсткий откат!).' };
    }
    return { ok: false, msg: 'Неизвестный тип еды.' };
  }

    // --- Сон и переход к следующему дню (GDD v0.2 §4.1) ---
  function sleepUntilMorning(st) {
    const { cal } = deps();
    if (st.day >= 6) {
      // В воскресенье завершаем неделю: если ПК готов — экран конца беты, иначе провал дедлайна
      st.timeMin = 1439;
      checkGameOver(st);
      if (st.gameOver) return { ok: false, msg: st.gameOver.reason };
      st.betaEnded = true;
      st.victoryWeek1 = true;
      return { ok: true, betaEnded: true, msg: 'Воскресенье завершено! Конец Первой недели.' };
    }

    // Проверка антиплагиата и критических состояний перед новым днём
    if (st.stats.hunger <= 0) st.consecutiveZeroHungerDays += 1;
    else st.consecutiveZeroHungerDays = 0;
    if (st.stats.stress >= 100) st.consecutiveMaxStressDays += 1;
    else st.consecutiveMaxStressDays = 0;

    // Если не был в школе в будний день (1..4) — прогул = «2» и ALERT +25%
    const curDayInfo = cal.getDayInfo(st.day);
    let skippedSchool = false;
    if (!curDayInfo.isWeekend && !st.schoolDoneToday) {
      skippedSchool = true;
      st.grades.push({ day: st.day, grade: 2, label: `Прогул (${curDayInfo.shortTitle})`, isExam: !!curDayInfo.isExam });
      recalcGpa(st);
      adjustStats(st, { alert: +25, white: -8 });
      pushMessage(st, 'Классный руководитель', `Прогул ${curDayInfo.dateLabel}! Поставлена «2», ALERT +25%.`);
    }

    // Долг добавляет +15 стресса каждый день
    if (st.debt > 0) {
      adjustStats(st, { stress: +15 });
    }

    const nextDay = st.day + 1;
    const nextDayInfo = cal.getDayInfo(nextDay);
    const wakeMin = nextDayInfo.wakeMin;

    // Расчёт часов сна (если лёг после 00:00, timeMin может быть >= 1440 или < 240)
    const bedMin = st.timeMin;
    let sleepMinutes;
    if (bedMin < 240) {
      sleepMinutes = Math.max(60, wakeMin - bedMin);
    } else {
      sleepMinutes = Math.max(60, (1440 - bedMin) + wakeMin);
    }
    const sleepHours = sleepMinutes / 60;
    const sleepGain = Math.round(sleepHours * 12);
    const stressDrop = sleepHours >= 7 ? -15 : 0;

    // Риск проспать если лёг позже 02:00 (bedMin >= 1560 или bedMin < 240 && bedMin >= 120)
    const wentLate = bedMin >= 1560 || (bedMin >= 120 && bedMin < 240);
    let overslept = false;
    if (wentLate && !nextDayInfo.isWeekend) {
      overslept = true;
    }

    st.day = nextDay;
    st.timeMin = overslept ? wakeMin + 60 : wakeMin;
    st.energyDrinkCrashAtMin = null;
    st.schoolDoneToday = false;
    st.labHelpDoneToday = false;
    st.dinnerEatenToday = false;
    st.studyDoneToday = false;
    st.choresDoneToday = false;
    st.hwDoneToday = 0;
    st.screen = 'phone';

    const sleepDelta = (st.trait === 'night_owl' && !nextDayInfo.isWeekend) ? sleepGain - 10 : sleepGain;
    adjustStats(st, { sleep: sleepDelta, stress: stressDrop, hunger: -15 });

    // Проверка антиплагиата на следующее утро (≥2 быстрых ДЗ в одном классе без перка gh_clean)
    let plagiarismCaught = false;
    if (!hasPerk(st, 'gh_clean')) {
      for (const cls of Object.keys(st.hwFastByClass)) {
        if (st.hwFastByClass[cls] >= 2) {
          plagiarismCaught = true;
          st.hwFastByClass[cls] = 0;
          adjustStats(st, { alert: +30, white: -12 });
          pushMessage(st, 'Марья Ивановна', `В классе ${cls} сданы одинаковые работы! Подозрение на списывание: ALERT +30%, Белая −12.`);
        }
      }
    }

    // Ежедневное обновление Барахолки
    generateFleaLots(st);

    // Сообщения-напоминания по календарю
    if (nextDay === 5) {
      pushMessage(st, 'Радиорынок', 'Сегодня Суббота! Радиорынок открыт с 11:00 до 17:00: «Коробка с разборки — 800 ₽», SilentWing 130W и Дядя Слава.');
    } else if (nextDay === 6) {
      pushMessage(st, 'Заметки', 'Воскресенье — дедлайн до 23:59! Собери ПК на верстаке, пройди POST/BIOS и запусти CYBER-OS.');
    }

    checkGameOver(st);
    if (!st.gameOver) {
      saveMorningSnapshot(st);
    }

    return {
      ok: !st.gameOver,
      sleepHours: Math.round(sleepHours * 10) / 10,
      sleepGain,
      overslept,
      skippedSchool,
      plagiarismCaught
    };
  }

  // --- Завершение школьного урока (GDD v0.2 §4.2, §6.1, §8.1) ---
  function completeSchoolLesson(st, grade, opts) {
    const { cal } = deps();
    const dayInfo = cal.getDayInfo(st.day);
    const isExam = !!dayInfo.isExam;
    const isRetake = !!(opts && opts.isRetake);
    const clampedGrade = clamp(Math.round(grade), 2, 5);

    if (isRetake) {
      st.schoolRetakeUsed = true;
      if (st.grades.length > 0) {
        st.grades[st.grades.length - 1].grade = Math.max(st.grades[st.grades.length - 1].grade, clampedGrade);
      }
    } else {
      st.grades.push({ day: st.day, grade: clampedGrade, label: dayInfo.shortTitle, isExam });
    }
    recalcGpa(st);
    st.schoolDoneToday = true;
    st.timeMin = Math.max(st.timeMin, 840); // 14:00 после школы

    // Разблокировки по дням
    if (st.day >= 1) {
      st.prologueSeen = true;
      st.benchUnlocked = true;
      st.technoUnlocked = true;
    }
    if (st.day >= 2) st.hwUnlocked = true;
    if (st.day >= 3) {
      st.fleaUnlocked = true;
      st.repairUnlocked = true;
    }

    // Статы за школьный день
    adjustStats(st, {
      sleep: isExam ? -25 : -20,
      hunger: -25,
      stress: isExam ? +18 : +8
    });

    // Доход, репутация, ALERT и XP
    const mods = getActiveModifiers(st);
    let basePay = 0;
    let xpGain = 10;
    if (isExam) {
      if (clampedGrade === 5) { basePay = 1000; xpGain = 100; adjustStats(st, { white: +10, alert: -5 }); }
      else if (clampedGrade === 4) { basePay = 400; xpGain = 60; adjustStats(st, { white: +4, alert: -5 }); }
      else if (clampedGrade === 3) { basePay = 0; xpGain = 25; }
      else { basePay = 0; xpGain = 10; adjustStats(st, { alert: +20, white: -8 }); }
    } else {
      if (clampedGrade === 5) { basePay = 400; xpGain = 40; adjustStats(st, { white: +4, alert: -5 }); }
      else if (clampedGrade === 4) { basePay = 200; xpGain = 25; adjustStats(st, { alert: -5 }); }
      else if (clampedGrade === 3) { basePay = 0; xpGain = 10; }
      else { basePay = 0; xpGain = 5; adjustStats(st, { alert: +15, white: -6 }); }
    }

    // Бонусы Белой репутации >= 35 (+100 ₽ за «5»), Отличник (+25%), Перфекционист (+150 ₽ за «5»)
    if (mods.onWatch) {
      basePay = 0;
    } else if (basePay > 0) {
      if (mods.honors) basePay = Math.round(basePay * 1.25);
      if (clampedGrade === 5 && st.rep.white >= 35) basePay += 100;
      if (clampedGrade === 5 && st.trait === 'perfectionist') basePay += 150;
    }

    // Перфекционист: «2» или «3» дают +12 Стресса
    if (st.trait === 'perfectionist' && clampedGrade <= 3) {
      adjustStats(st, { stress: +12 });
    }

    if (basePay > 0) {
      addMoney(st, basePay, `${isExam ? 'Премия за КР' : 'Карманные за урок'} («${clampedGrade}»)`);
    }
    const usedCheat = !!(opts && opts.usedCheat);
    const cleanBonus = !usedCheat && clampedGrade === 5;
    const masteryBase = usedCheat ? Math.round(xpGain * 0.5) : xpGain;
    const xpRes = addXp(st, xpGain, {
      track: 'code',
      masteryXp: Math.round(masteryBase * 0.6),
      cleanBonus,
      perfectionistEligible: clampedGrade === 5
    });
    // Уроки ФРП 1.1 также качают Мастерство Железа
    addMasteryXp(st, 'hw', Math.round(masteryBase * 0.5));
    checkGameOver(st);

    return { grade: clampedGrade, pay: basePay, xp: xpRes };
  }

  // --- Помощь в кабинете информатики (1/день, 1.5ч, +350₽, Белая +8, ALERT −12%) ---
  function doLabHelp(st) {
    if (st.labHelpDoneToday) return { ok: false, msg: 'Сегодня ты уже помогал в кабинете информатики.' };
    if (st.day >= 5) return { ok: false, msg: 'В выходные школа закрыта.' };
    if (st.timeMin < 840 || st.timeMin > 1080) return { ok: false, msg: 'Помощь в кабинете доступна после уроков (14:00–18:00).' };

    const mods = getActiveModifiers(st);
    const sleepCost = mods.wellFed ? -9 : -12;
    let pay = 350;
    if (mods.coldHead) pay = Math.round(pay * 1.15);
    if (hasPerk(st, 'br_word')) pay = Math.round(pay * 1.25);

    st.labHelpDoneToday = true;
    addMoney(st, pay, 'Помощь в кабинете инф.');
    adjustStats(st, { sleep: sleepCost, hunger: -10, stress: -5, white: +8, alert: -12 });
    const xpRes = addXp(st, 30, { track: 'social', masteryXp: 25, actionKey: 'lab_help' });
    addMasteryXp(st, 'hw', 15);
    advanceTime(st, 90);

    // При Белой >= 60 Марья Ивановна может выдать списанный расходник
    let bonusMsg = '';
    if (st.rep.white >= 60) {
      st.consumables.paste += 1;
      bonusMsg = ' +1 заряд термопасты из лаборантской!';
    }
    return { ok: true, msg: `Помощь в кабинете: +${pay} ₽, Белая +8, ALERT −12%, +${xpRes.gained} XP.${bonusMsg}` };
  }

    // --- Заказ на ДЗ однокласснику (быстро vs уникально с мини-задачей + антиплагиат) ---
  function doHomeworkJob(st, hwId, style, quizScore) {
    const content = getRunContent(st);
    const pool = content.homeworkPool || deps().jobs.HOMEWORK_POOL;
    if (!st.hwUnlocked) return { ok: false, msg: 'Заказы на ДЗ откроются после урока в Среду.' };
    const maxPerDay = hasPerk(st, 'br_word') ? 3 : 2;
    if (st.hwDoneToday >= maxPerDay) {
      return { ok: false, msg: `Лимит заказов на ДЗ на сегодня исчерпан (${maxPerDay}/день).` };
    }
    const hw = pool.find(h => h.id === hwId);
    if (!hw) return { ok: false, msg: 'Заказ не найден.' };

    const isFast = style === 'fast';
    const mods = getActiveModifiers(st);
    let pay = isFast ? 500 : 650;
    if (!isFast && typeof quizScore === 'number') {
      if (quizScore === 1) pay = Math.round(pay * 0.8);
      else if (quizScore <= 0) pay = Math.round(pay * 0.55);
    }
    if (!isFast && hasPerk(st, 'cd_snippets')) pay = Math.round(pay * 1.15);
    if (mods.coldHead) pay = Math.round(pay * 1.15);
    if (hasPerk(st, 'br_word')) pay = Math.round(pay * 1.25);

    const baseAlert = isFast ? 14 : 5;
    const alertGain = hasPerk(st, 'gh_clean') ? Math.round(baseAlert / 2) : baseAlert;
    const baseSleep = isFast ? -12 : -20;
    const sleepCost = mods.wellFed ? Math.round(baseSleep * 0.75) : baseSleep;

    st.hwDoneToday += 1;
    if (!st.hwCompletedIds.includes(hwId)) st.hwCompletedIds.push(hwId);
    if (isFast) {
      st.hwFastByClass[hw.classGroup] = (st.hwFastByClass[hw.classGroup] || 0) + 1;
    }

    addMoney(st, pay, `ДЗ (${isFast ? 'быстро' : 'уникально'}): ${hw.student}`);
    adjustStats(st, {
      sleep: sleepCost,
      hunger: isFast ? -10 : -15,
      stress: isFast ? +8 : +12,
      black: isFast ? +6 : +5,
      alert: alertGain
    });
    let baseHwXp = isFast ? 25 : (hasPerk(st, 'cd_snippets') ? 46 : 40);
    if (!isFast && typeof quizScore === 'number' && quizScore >= 2) baseHwXp += 15;
    const xpRes = addXp(st, baseHwXp, {
      track: isFast ? 'social' : 'code',
      masteryXp: isFast ? 20 : 35,
      actionKey: isFast ? 'hw_fast' : 'hw_unique'
    });
    advanceTime(st, isFast ? 60 : 120);

    return {
      ok: true,
      pay,
      alertGain,
      msg: `ДЗ для ${hw.student} сдано (${isFast ? 'быстро' : 'уникально'}): +${pay} ₽, ALERT +${alertGain}%, +${xpRes.gained} XP.`
    };
  }

  // --- Покупка в ТехноБайте / Радиорынке ---
  function getShopPrice(st, itemDef) {
    let price = itemDef.price;
    if (itemDef.shop === 'technobyte' && hasPerk(st, 'br_discount')) {
      price = Math.round(price * 0.85);
    }
    if (itemDef.id === 'cool_silent' && st.day === 5 && st.timeMin >= 660 && st.timeMin <= 1020) {
      price = Math.round(price * 0.85);
    }
    return price;
  }

  function buyTechnoItem(st, partId) {
    const { parts } = deps();
    const def = parts.getPartById(partId);
    if (!def) return { ok: false, msg: 'Товар не найден.' };
    if (def.id === 'item_multimeter' && st.consumables.multimeter) {
      return { ok: false, msg: 'Мультиметр DT-830 уже есть в инвентаре.' };
    }
    const price = getShopPrice(st, def);
    if (st.money < price) return { ok: false, msg: `Недостаточно средств (нужно ${price} ₽).` };

    addMoney(st, -price, `Покупка: ${def.name}`);
    if (def.id === 'item_paste') {
      st.consumables.paste += def.charges || 3;
    } else if (def.id === 'item_air') {
      st.consumables.air += def.charges || 3;
    } else if (def.id === 'item_multimeter') {
      st.consumables.multimeter = true;
    } else {
      st.inventory.push({
        uid: nextUid(st),
        partId: def.id,
        broken: false,
        inspected: true,
        buyPrice: price,
        isUsed: false
      });
    }
    return { ok: true, price, msg: `Куплено: ${def.name} за ${price} ₽.` };
  }

  // --- Барахолка: проверка, торг, покупка, перепродажа ---
  function inspectFleaLot(st, lotId) {
    const lot = st.fleaLots.find(l => l.lotId === lotId);
    if (!lot) return { ok: false, msg: 'Лот не найден.' };
    if (!st.consumables.multimeter && !hasPerk(st, 'hw_eye')) {
      return { ok: false, msg: 'Нужен мультиметр DT-830 (или перк «Намётанный глаз»).' };
    }
    lot.inspected = true;
    return {
      ok: true,
      broken: lot.broken,
      msg: lot.broken
        ? 'ПРОВЕРКА: обнаружен скрытый брак! Покупать рискованно (можно сбить цену или пропустить).'
        : 'ПРОВЕРКА: деталь полностью исправна!'
    };
  }

  function haggleFleaLot(st, lotId, rng) {
    const { jobs } = deps();
    const rand = rng || Math.random;
    const lot = st.fleaLots.find(l => l.lotId === lotId);
    if (!lot || lot.blacklisted) return { ok: false, msg: 'Продавец уже закрыл сделку.' };

    lot.haggleTries += 1;
    const hasHagglePerk = hasPerk(st, 'br_haggle');
    const hasMeter = st.consumables.multimeter && lot.inspected;

    // Первая попытка с перком br_haggle: гарантированная скидка >= 15%, никогда ЧС
    if (lot.haggleTries === 1 && hasHagglePerk) {
      const disc = hasMeter ? 0.25 : 0.18;
      lot.price = Math.round(lot.basePrice * (1 - disc));
      addXp(st, 18, { track: 'social', masteryXp: 25, actionKey: 'haggle' });
      return { ok: true, price: lot.price, msg: hasMeter ? jobs.HAGGLE_REPLIES.multimeterBonus : jobs.HAGGLE_REPLIES.success[0] };
    }

    const roll = rand();
    const traitMod = st.trait === 'tinkerer' ? -0.05 : 0;
    const socialMod = getMasteryRank(st, 'social') >= 1 ? 0.05 : 0;
    const successChance = (hasMeter ? 0.72 : 0.55) + traitMod + socialMod - (lot.haggleTries - 1) * 0.22;
    if (roll < successChance) {
      const disc = Math.min(0.25, 0.15 + (hasMeter ? 0.07 : 0) + (lot.haggleTries - 1) * 0.05);
      lot.price = Math.round(lot.basePrice * (1 - disc));
      addXp(st, 18, { track: 'social', masteryXp: 25, actionKey: 'haggle' });
      return {
        ok: true,
        price: lot.price,
        msg: hasMeter ? jobs.HAGGLE_REPLIES.multimeterBonus : jobs.HAGGLE_REPLIES.success[lot.haggleTries % jobs.HAGGLE_REPLIES.success.length]
      };
    }

    if (st.trait === 'perfectionist') adjustStats(st, { stress: +12 });

    // Провал торга — риск ЧС (если не первая попытка с перком)
    if (lot.haggleTries >= 2 || (!hasHagglePerk && roll > 0.82)) {
      lot.blacklisted = true;
      return { ok: false, blacklisted: true, msg: jobs.HAGGLE_REPLIES.blacklist };
    }
    return { ok: false, blacklisted: false, msg: jobs.HAGGLE_REPLIES.reject };
  }

  function buyFleaLot(st, lotId) {
    const { parts } = deps();
    const idx = st.fleaLots.findIndex(l => l.lotId === lotId);
    if (idx === -1) return { ok: false, msg: 'Лот не найден.' };
    const lot = st.fleaLots[idx];
    if (lot.blacklisted) return { ok: false, msg: 'Продавец добавил тебя в ЧС.' };
    if (st.money < lot.price) return { ok: false, msg: `Недостаточно средств (нужно ${lot.price} ₽).` };

    const def = parts.getPartById(lot.partId);
    addMoney(st, -lot.price, `Барахолка: ${def ? def.name : lot.partId}`);
    st.inventory.push({
      uid: nextUid(st),
      partId: lot.partId,
      broken: lot.broken,
      inspected: lot.inspected,
      buyPrice: lot.price,
      isUsed: true
    });
    st.fleaLots.splice(idx, 1);
    return { ok: true, msg: `Куплен б/у лот: ${def ? def.name : lot.partId} за ${lot.price} ₽.` };
  }

  // Перепродажа проверенного б/у (+350..800 ₽ маржи, 1 ч, Чёрная +4)
  function resellInventoryItem(st, uid) {
    const { parts } = deps();
    const idx = st.inventory.findIndex(i => i.uid === uid);
    if (idx === -1) return { ok: false, msg: 'Деталь не найдена в инвентаре.' };
    const item = st.inventory[idx];
    const def = parts.getPartById(item.partId);
    if (!def) return { ok: false, msg: 'Неизвестная деталь.' };

    let sellPrice;
    if (item.broken) {
      const brokenMult = hasPerk(st, 'br_gray') ? 0.65 : 0.35;
      sellPrice = Math.max(150, Math.round((item.buyPrice || def.price) * brokenMult));
    } else if (item.isUsed && item.inspected) {
      const margin = Math.min(800, Math.max(350, Math.round(def.price * 0.35)));
      sellPrice = (item.buyPrice || def.price) + margin;
    } else {
      sellPrice = Math.round((item.buyPrice || def.price) * 0.75);
    }
    if (getMasteryRank(st, 'social') >= 3) sellPrice = Math.round(sellPrice * 1.1);

    const instant = hasPerk(st, 'br_gray');
    st.inventory.splice(idx, 1);
    addMoney(st, sellPrice, `Перепродажа: ${def.name}`);
    adjustStats(st, { sleep: instant ? 0 : -10, stress: +5, black: +4 });
    const xpRes = addXp(st, 20, { track: 'social', masteryXp: 25, actionKey: 'resell' });
    if (!instant) advanceTime(st, 60);
    return {
      ok: true,
      sellPrice,
      msg: `Продано «${def.name}» за ${sellPrice} ₽ (${instant ? '0 ч · Серая схема' : '1 ч'}, Чёрная +4, +${xpRes.gained} XP).`
    };
  }

  // Субботний Радиорынок: «Коробка с разборки — 800 ₽» (2–3 случайные б/у детали)
  function buyMysteryBox(st, rng) {
    const { parts } = deps();
    const rand = rng || Math.random;
    if (st.day !== 5 || st.timeMin < 660 || st.timeMin > 1020) {
      return { ok: false, msg: 'Радиорынок открыт только в Субботу с 11:00 до 17:00!' };
    }
    if (st.money < 800) return { ok: false, msg: 'Недостаточно средств (нужно 800 ₽).' };

    addMoney(st, -800, 'Радиорынок: Коробка с разборки');
    st.radioMarketVisited = true;
    const count = rand() < 0.5 ? 2 : 3;
    const pool = [...parts.FLEA_PARTS, parts.getPartById('ram_ddr4_8')];
    const dropped = [];
    for (let i = 0; i < count; i++) {
      const p = pool[Math.floor(rand() * pool.length)];
      const broken = rand() < (p.defectChance || 0.15);
      st.inventory.push({
        uid: nextUid(st),
        partId: p.id,
        broken,
        inspected: false,
        buyPrice: 300,
        isUsed: true
      });
      dropped.push(p.name);
    }
    advanceTime(st, 30);
    return { ok: true, dropped, msg: `Из «Коробки с разборки» выпало: ${dropped.join(', ')}!` };
  }

  // --- Долг Дяди Славы («Последний шанс» или кредит при Чёрной >= 55) ---
  function takeSlavaLoan(st, amount, isLastChance) {
    const loan = Math.min(2500, Math.max(500, amount || 1500));
    if (!isLastChance && st.rep.black < 55 && st.day < 5) {
      return { ok: false, msg: 'Дядя Слава даёт кредит при Чёрной репутации ≥ 55 или на Радиорынке в Субботу.' };
    }
    const rate = getMasteryRank(st, 'social') >= 5 ? 1.15 : 1.3;
    const debtAdded = Math.round(loan * rate); // +30% (или +15% при Социум R5)
    st.debt += debtAdded;
    st.slavaLoanActive = true;
    st.slavaGrayContractDue = true;
    addMoney(st, loan, 'Кредит Дяди Славы (+30% долг)');
    pushMessage(st, 'Дядя Слава', `Выдал ${loan} ₽. Вернуть нужно ${debtAdded} ₽, плюс с тебя «серый» заказ на 2-й неделе.`);
    return { ok: true, loan, debtAdded, msg: `Получено ${loan} ₽ в долг от Дяди Славы (к возврату ${debtAdded} ₽).` };
  }

  function repayDebt(st, amount) {
    if (st.debt <= 0) return { ok: false, msg: 'Долгов нет.' };
    const pay = Math.min(st.debt, Math.min(st.money, amount || st.debt));
    if (pay <= 0) return { ok: false, msg: 'Нет денег для погашения долга.' };
    addMoney(st, -pay, 'Погашение долга Дяде Славе');
    st.debt -= pay;
    if (st.debt <= 0) {
      st.debt = 0;
      st.slavaLoanActive = false;
    }
    return { ok: true, paid: pay, remaining: st.debt, msg: `Погашено ${pay} ₽ долга. Остаток: ${st.debt} ₽.` };
  }

  // --- Ремонт ПК соседей (начало и завершение) ---
  function startRepairJob(st, caseId) {
    const content = getRunContent(st);
    const cases = content.repairCases || deps().jobs.REPAIR_CASES;
    if (!st.repairUnlocked) return { ok: false, msg: 'Заказы на ремонт откроются в Четверг.' };
    if (st.repairCompletedIds.includes(caseId)) {
      return { ok: false, msg: 'Этот заказ на ремонт уже выполнен!' };
    }
    const mods = getActiveModifiers(st);
    if (mods.hungry) return { ok: false, msg: 'Ты слишком голоден (<20) — тяжёлый ремонт заблокирован!' };
    const c = cases.find(r => r.id === caseId);
    if (!c) return { ok: false, msg: 'Заказ не найден.' };
    if (st.rep.white < c.minWhiteRep) {
      return { ok: false, msg: `Нужна Белая репутация ≥ ${c.minWhiteRep}.` };
    }
    st.activeRepair = {
      caseId: c.id,
      rig: JSON.parse(JSON.stringify(c.initialRig)),
      diagnosed: { visual: false, power: false, post: false },
      leaked: false
    };
    st.screen = 'bench';
    return { ok: true, repairCase: c };
  }

  function finishRepairJob(st, success, leakedFile) {
    const content = getRunContent(st);
    const cases = content.repairCases || deps().jobs.REPAIR_CASES;
    if (!st.activeRepair) return { ok: false, msg: 'Нет активного ремонта.' };
    const c = cases.find(r => r.id === st.activeRepair.caseId);
    const mods = getActiveModifiers(st);
    const sleepCost = mods.wellFed ? -16 : -22;

    st.activeRepair = null;
    if (success && c) {
      let pay = (c.eliteReward && st.rep.white >= 80) ? c.eliteReward : c.reward;
      if (mods.coldHead) pay = Math.round(pay * 1.15);
      if (hasPerk(st, 'br_word')) pay = Math.round(pay * 1.25);
      if (st.trait === 'perfectionist') pay += 150;
      addMoney(st, pay, `Ремонт ПК: ${c.client}`);
      adjustStats(st, { sleep: sleepCost, hunger: -15, stress: +10, white: +7 });
      if (!st.repairCompletedIds.includes(c.id)) st.repairCompletedIds.push(c.id);
      const xpRes = addXp(st, 50, {
        track: 'hw',
        masteryXp: 55,
        actionKey: 'repair',
        perfectionistEligible: true
      });
      let extra = '';
      if (leakedFile && c.leakEvent) {
        addMoney(st, c.leakEvent.reward, 'Слив найденного файла');
        adjustStats(st, { white: -10, black: +12, cyber: +10, stress: +10 });
        addMasteryXp(st, 'opsec', 20);
        extra = ` + Слив файла (+${c.leakEvent.reward} ₽, CYBER HEAT +10%)!`;
      }
      advanceTime(st, 120);
      return { ok: true, pay, msg: `Ремонт завершён: +${pay} ₽, Белая +7, +${xpRes.gained} XP.${extra}` };
    } else {
      // Поломка / провал ремонта → неустойка −600 ₽
      addMoney(st, -600, 'Неустойка за неудачный ремонт');
      if (st.money < 0) {
        st.debt += Math.abs(st.money);
        st.money = 0;
      }
      const failStress = st.trait === 'perfectionist' ? +30 : +18;
      adjustStats(st, { sleep: sleepCost, hunger: -15, stress: failStress, white: -8 });
      advanceTime(st, 120);
      return { ok: false, msg: 'Ремонт провален! Неустойка −600 ₽ (при нехватке ушло в долг).' };
    }
  }

  // --- Ночной стелс (GDD v0.2 §7.2) ---
  function rollNightStealth(st, isPostTest, rng) {
    const { sim } = deps();
    if (!isCurfewActive(st)) return { triggered: false, noise: 0, prob: 0, windowMs: 2500 };
    const rand = rng || Math.random;
    const noise = sim.computeNoise(st.pc, st.perks, !!isPostTest);
    const prob = clamp(noise / 140, 0.05, 0.75);
    const opsecBonusMs = getMasteryRank(st, 'opsec') >= 1 ? 500 : 0;
    const windowMs = (hasPerk(st, 'gh_silent') ? 4500 : 2500) + opsecBonusMs;
    return {
      triggered: rand() < prob,
      noise,
      prob,
      windowMs
    };
  }

  function resolveNightStealth(st, caught) {
    if (!caught) {
      adjustStats(st, { stress: +5 });
      const xpRes = addXp(st, 15, { track: 'opsec', masteryXp: 30, actionKey: 'night_stealth' });
      return { ok: true, msg: `Успел притвориться спящим! Родители закрыли дверь (Стресс +5, +${xpRes.gained} XP, Стелс +30).` };
    }
    const alertHit = hasPerk(st, 'gh_decoy') ? +10 : +20;
    adjustStats(st, { alert: alertHit, stress: +15 });
    checkGameOver(st);
    return {
      ok: false,
      msg: `ПОЙМАН НОЧЬЮ! Принудительный отбой, ALERT +${alertHit}%, Стресс +15.`
    };
  }

  // --- Снимок состояния для Game-Anything (GDD v0.2 §11.2) ---
  function exportGameState(st) {
    return {
      version: st.version,
      mode: st.mode,
      screen: st.screen,
      day: st.day,
      timeMin: st.timeMin,
      money: st.money,
      debt: st.debt,
      stats: {
        sleep: st.stats.sleep,
        hunger: st.stats.hunger,
        stress: st.stats.stress,
        gpa: st.stats.gpa
      },
      rep: { white: st.rep.white, black: st.rep.black },
      heat: { alert: st.heat.alert, cyber: st.heat.cyber },
      xp: st.xp,
      level: st.level,
      sp: st.sp,
      trait: st.trait || 'clean_slate',
      mastery: {
        hw: getMasteryRank(st, 'hw'),
        code: getMasteryRank(st, 'code'),
        opsec: getMasteryRank(st, 'opsec'),
        social: getMasteryRank(st, 'social')
      },
      perks: st.perks.slice(),
      inventory: st.inventory.map(i => i.partId),
      pc: {
        installed: {
          psu: st.pc.installed.psu ? st.pc.installed.psu.partId : null,
          mb: st.pc.installed.mb ? st.pc.installed.mb.partId : null,
          cpu: st.pc.installed.cpu ? st.pc.installed.cpu.partId : null,
          cooler: st.pc.installed.cooler ? st.pc.installed.cooler.partId : null,
          ram: st.pc.installed.ram.map(r => r.partId),
          storage: st.pc.installed.storage ? st.pc.installed.storage.partId : null
        },
        pasteApplied: st.pc.pasteApplied,
        cables: Object.assign({}, st.pc.cables),
        postPassed: st.pc.postPassed,
        bootReady: st.pc.bootReady,
        ramTotalGb: st.pc.ramTotalGb,
        ramUsedGb: st.pc.ramUsedGb,
        cpuTempC: st.pc.cpuTempC
      },
      gameOver: st.gameOver ? st.gameOver.code : null
    };
  }

  function saveState(st) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
      }
    } catch (_) {}

    if (root.pbPassport && typeof root.pbPassport.recordSolve === 'function') {
      try {
        if (st.victoryWeek1) {
          root.pbPassport.recordSolve('uplink-week1', st.mode === 'hardcore' ? 'ironman' : 'standard');
        }
        if (st.uplink && st.uplink.completed.length > 0) {
          root.pbPassport.recordSolve('uplink-python', st.uplink.completed[st.uplink.completed.length - 1]);
        }
      } catch (_) {}
    }
  }

  function loadState() {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.version === '0.2.0') return ensureProgressionFields(parsed);
        }
      }
    } catch (_) {}
    return createInitialState(null);
  }

  function resetState(mode, traitId) {
    const fresh = createInitialState(mode, traitId);
    saveState(fresh);
    return fresh;
  }

  root.UplinkState = {
    STORAGE_KEY,
    MASTERY_THRESHOLDS,
    createInitialState,
    ensureProgressionFields,
    formatTime,
    nextUid,
    hasPerk,
    getActiveModifiers,
    getCurfewStartMin,
    isCurfewActive,
    addMoney,
    pushMessage,
    getMasteryRank,
    addMasteryXp,
    addXp,
    xpForLevel,
    canBuyPerk,
    buyPerk,
    respecPerks,
    repairBrokenPart,
    recalcGpa,
    adjustStats,
    advanceTime,
    generateFleaLots,
    saveMorningSnapshot,
    rollbackToMorning,
    checkGameOver,
    eatMeal,
    sleepUntilMorning,
    completeSchoolLesson,
    doLabHelp,
    doHomeworkJob,
    getShopPrice,
    buyTechnoItem,
    inspectFleaLot,
    haggleFleaLot,
    buyFleaLot,
    resellInventoryItem,
    buyMysteryBox,
    takeSlavaLoan,
    repayDebt,
    startRepairJob,
    finishRepairJob,
    rollNightStealth,
    resolveNightStealth,
    exportGameState,
    getRunContent,
    generateRadioMarketLots,
    buyRadioLot,
    doRestActivity,
    doStudyPrep,
    doHouseChores,
    resolveDailyEvent,
    finishBetaWeek,
    saveState,
    loadState,
    resetState
  };
})(typeof window !== 'undefined' ? window : globalThis);
