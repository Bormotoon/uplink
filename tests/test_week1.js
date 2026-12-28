'use strict';

const assert = require('assert');
const path = require('path');

const gameDir = path.join(__dirname, '..', 'game');
require(path.join(gameDir, 'data', 'parts.js'));
require(path.join(gameDir, 'data', 'calendar.js'));
require(path.join(gameDir, 'data', 'jobs.js'));
require(path.join(gameDir, 'engine', 'procgen.js'));
require(path.join(gameDir, 'engine', 'py-mini.js'));
require(path.join(gameDir, 'engine', 'pc_sim.js'));
require(path.join(gameDir, 'engine', 'state.js'));
require(path.join(gameDir, 'engine', 'shell.js'));
require(path.join(gameDir, 'uplink_v1.js'));

const Parts = globalThis.UplinkParts;
const Cal = globalThis.UplinkCalendar;
const Jobs = globalThis.UplinkJobs;
const ProcGen = globalThis.UplinkProcGen;
const Py = globalThis.PyMini;
const Sim = globalThis.UplinkPcSim;
const St = globalThis.UplinkState;

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
}

// 1. Catalog integrity (22 hardware parts + 4 consumables)
test('Catalog has 22 hardware parts and 4 consumables', () => {
  assert.strictEqual(Parts.TECHNOBYTE_PARTS.length, 12);
  assert.strictEqual(Parts.FLEA_PARTS.length, 10);
  assert.strictEqual(Parts.ALL_PARTS.length, 22);
  assert.strictEqual(Parts.CONSUMABLES.length, 4);
  assert.strictEqual(Parts.getPartById('mb_b450').supportsOc, true);
  assert.strictEqual(Parts.getPartById('mb_h61').hasM2, false);
});

// 2. Calendar, 16 perks (4 branches), 5 traits, 4 mastery tracks & 5 repair cases
test('Calendar, perks, traits, mastery and repair cases integrity', () => {
  assert.strictEqual(Cal.WEEK_DAYS.length, 6);
  assert.strictEqual(Jobs.PERK_BRANCHES.length, 4);
  assert.strictEqual(Jobs.PERKS.length, 16);
  assert.strictEqual(Jobs.TRAITS.length, 5);
  assert.strictEqual(Jobs.MASTERY_TRACKS.length, 4);
  assert.strictEqual(Jobs.REPAIR_CASES.length, 5);
  assert.strictEqual(Cal.LESSON_4_EXAM.questions.length, 6);
});

test('The public bulletin changes each morning and the first intercepted order stays available', () => {
  const st = St.createInitialState('standard');
  assert.strictEqual(st.prologueSeen, false);
  const bulletin = Cal.getDayInfo(st.day).bulletin;
  assert.match(bulletin, /Северная линия/);
  assert.doesNotMatch(bulletin, /корпоративной войны|Arasaka/);
  St.completeSchoolLesson(st, 5);
  assert.ok(st.prologueSeen);
  assert.match(Cal.LESSON_1_BUSES.prologuePacket.body, /корпоративной войны против Arasaka/);
  St.sleepUntilMorning(st);
  assert.notStrictEqual(Cal.getDayInfo(st.day).bulletin, bulletin);
  assert.strictEqual(st.prologueSeen, true);
  assert.ok(Cal.WEEK_DAYS.every(day => day.bulletin.trim()));
  // Корпоративный лор: BioSynth + Arasaka + 10 AAA корпораций из Shadowrun
  assert.strictEqual(Cal.CORPORATIONS.length, 12);
  const corpNames = Cal.CORPORATIONS.map(c => c.name);
  for (const expected of [
    'BioSynth', 'Arasaka', 'Ares Macrotechnology', 'Aztechnology', 'Evo',
    'Horizon', 'Mitsuhama Computer Technologies', 'Spinrad Global',
    'Renraku Computer Systems', 'Saeder-Krupp', 'Shiawase Corporation',
    'Wuxing Incorporated'
  ]) {
    assert.ok(corpNames.includes(expected), `Missing corporation: ${expected}`);
  }
});

test('Map controls toggle a relay, select a destination and ignore non-interactive nodes', () => {
  const st = St.createInitialState('standard');
  const route = [...st.uplink.route];
  const map = globalThis.UplinkNet.createUplinkController({ getState: () => st });
  map.selectNode('tverskaya');
  assert.deepStrictEqual(st.uplink.route, [...route, 'tverskaya']);
  map.selectNode('tverskaya');
  map.selectNode('home');
  map.selectNode('target_c2');
  assert.deepStrictEqual(st.uplink.route, route);
  assert.strictEqual(st.uplink.activeContract, 'c2');
});

// 3. Enhanced py-mini.js (§10.4): bin, hex, oct, int(s, base), bitwise, def/return, dict, set
test('py-mini.js §10.4 extensions', () => {
  const code = [
    'a = int("0x3F", 16)',
    'b = a ^ 0x5A',
    'print(hex(b), bin(10), oct(16))',
    'print((1 << 4) | 3, ~0, 15 & 6, 32 >> 2)',
    'def double_sum(x, y):',
    '    res = (x + y) * 2',
    '    return res',
    'print(double_sum(3, 4))',
    'd = {"host": "internic", "port": 80}',
    'd["port"] = 443',
    'print(d["host"], d.get("port"), "host" in d, len(d))',
    's = set([1, 2, 2, 3])',
    's.add(4)',
    'print(len(s), 3 in s)'
  ].join('\n');
  const res = Py.runPython(code);
  assert.strictEqual(res.ok, true, res.error);
  assert.strictEqual(res.output[0], '0x65 0b1010 0o20');
  assert.strictEqual(res.output[1], '19 -1 6 8');
  assert.strictEqual(res.output[2], '14');
  assert.strictEqual(res.output[3], 'internic 443 True 2');
  assert.strictEqual(res.output[4], '4 True');
});

// 4. PC compatibility & POST sequence (GDD §5.3)
test('pc_sim compatibility & POST checks', () => {
  const pc = Sim.createEmptyPc();
  // Missing PSU -> silence
  assert.strictEqual(Sim.runPost(pc).code, 'NO_POWER');

  // Install PSU + MB
  pc.installed.psu = { uid: 'p1', partId: 'psu_aero450', broken: false, inspected: true };
  pc.installed.mb = { uid: 'm1', partId: 'mb_b450', broken: false, inspected: true };

  // Incompatible LGA1200 CPU in AM4 board
  const badCpu = Sim.checkCompatibility(pc, { uid: 'c0', partId: 'cpu_i3_10100', broken: false });
  assert.strictEqual(badCpu.ok, false);
  assert.strictEqual(badCpu.fatalMismatch, true);

  // Incompatible DDR3 RAM in DDR4 board
  const badRam = Sim.checkCompatibility(pc, { uid: 'r0', partId: 'ram_ddr3_4', broken: false });
  assert.strictEqual(badRam.ok, false);

  // Valid Ryzen + Cooler + RAM + NVMe
  pc.installed.cpu = { uid: 'c1', partId: 'cpu_r3_3200g', broken: false, inspected: true };
  pc.installed.cooler = { uid: 'cl1', partId: 'cool_frost95', broken: false, inspected: true };
  pc.installed.storage = { uid: 's1', partId: 'ssd_nvme512', broken: false, inspected: true };

  // Cables missing
  assert.strictEqual(Sim.runPost(pc).code, 'NO_ATX24');
  pc.cables.atx24 = true;
  assert.strictEqual(Sim.runPost(pc).code, 'NO_PWRSW');
  pc.cables.pwrSw = true;
  assert.strictEqual(Sim.runPost(pc).code, 'NO_CPU4');
  pc.cables.cpu4 = true;

  // Missing RAM -> 3 short beeps
  const noRam = Sim.runPost(pc);
  assert.strictEqual(noRam.code, 'RAM_ERROR');
  assert.strictEqual(noRam.beep, '3_short');

  // Add valid RAM -> 1 short beep POST OK
  pc.installed.ram.push({ uid: 'r1', partId: 'ram_ddr4_8', broken: false, inspected: true });
  const okPost = Sim.runPost(pc);
  assert.strictEqual(okPost.ok, true);
  assert.strictEqual(okPost.beep, '1_short');
  assert.strictEqual(pc.ramTotalGb, 8);

  // Boot check fails without Boot Priority = drive
  assert.strictEqual(Sim.checkBoot(pc).ok, false);
  pc.bootPriority = 'drive';
  // Boot check fails without paste (thermal)
  assert.strictEqual(Sim.checkBoot(pc).thermal, true);
  pc.pasteApplied = true;
  assert.strictEqual(Sim.checkBoot(pc).ok, true);
});

// 5. PC thermal, OC, and Task Manager OOM/Swap formulas
test('pc_sim temps, OC, noise and Task Manager', () => {
  const pc = Sim.createEmptyPc();
  pc.installed.psu = { uid: 'p1', partId: 'psu_old350', broken: false };
  pc.installed.mb = { uid: 'm1', partId: 'mb_b450', broken: false };
  pc.installed.cpu = { uid: 'c1', partId: 'cpu_r3_3200g', broken: false };
  pc.installed.cooler = { uid: 'cl1', partId: 'cool_box', broken: false };
  pc.installed.ram = [{ uid: 'r1', partId: 'ram_ddr4_4', broken: false }];
  pc.installed.storage = { uid: 's1', partId: 'hdd_250', broken: false };
  pc.pasteApplied = true;

  assert.strictEqual(Sim.supportsOverclock(pc), true);
  pc.ocPercent = 20;
  assert.strictEqual(Sim.getPythonStepLimit(pc, []), 900);
  assert.strictEqual(Sim.getPythonStepLimit(pc, ['hw_opt']), 1050);

  // Noise: 38 + 36 + 32 = 106 -> clamped 100; with gh_silent: 106 - 35 = 71
  assert.strictEqual(Sim.computeNoise(pc, [], false), 100);
  assert.strictEqual(Sim.computeNoise(pc, ['gh_silent'], false), 71);

  // Task manager: 4 GB RAM, 3.6 GB used = 90% (swap on HDD = -40%)
  const procs = [
    { id: 'kernel', ramGb: 1.2, cpuPct: 10, running: true },
    { id: 'browser', ramGb: 1.0, cpuPct: 15, running: true },
    { id: 'terminal', ramGb: 0.6, cpuPct: 10, running: true },
    { id: 'uplink_app', ramGb: 0.8, cpuPct: 15, running: true }
  ];
  const tmSwap = Sim.computeTaskManager(pc, procs, []);
  assert.strictEqual(tmSwap.swap, true);
  assert.strictEqual(tmSwap.oom, false);
  assert.strictEqual(tmSwap.speedPenalty, 0.40);

  // Adding 1.4 GB bruteforcer triggers OOM/BSOD
  procs.push({ id: 'bruteforcer', ramGb: 1.4, cpuPct: 30, running: true });
  const tmOom = Sim.computeTaskManager(pc, procs, []);
  assert.strictEqual(tmOom.oom, true);
});

// 6. All 5 neighbor repair cases
test('All 5 neighbor PC repair cases pass after exact fix', () => {
  for (const c of Jobs.REPAIR_CASES) {
    const rig = JSON.parse(JSON.stringify(c.initialRig));
    assert.strictEqual(Sim.checkRepairRig(rig, c).ok, false, `Case ${c.id} must initially fail`);
    rig.dusty = false;
    rig.pasteApplied = true;
    rig.ramLoose = false;
    rig.sataLoose = false;
    rig.pwrSwLoose = false;
    rig.psuDead = false;
    rig.cpu4Loose = false;
    rig.wrongRam = false;
    assert.strictEqual(Sim.checkRepairRig(rig, c).ok, true, `Case ${c.id} should pass after fix`);
  }
});

// 7. Economy, XP/Levels/Perks, Anti-Plagiarism, Flea Market bargaining, Slava loan
test('State economy, anti-plagiarism, perks and bargaining', () => {
  const st = St.createInitialState('standard');
  assert.strictEqual(st.money, 500);

  // Complete Day 1 lesson with grade 5
  const r1 = St.completeSchoolLesson(st, 5);
  assert.strictEqual(r1.grade, 5);
  assert.ok(r1.pay >= 400);
  assert.strictEqual(st.benchUnlocked, true);
  assert.strictEqual(st.technoUnlocked, true);

  // XP & Leveling: reach Level 2 (100 XP) and buy Tier 1 perk
  St.addXp(st, 100);
  assert.ok(st.level >= 2 && st.sp >= 1);
  // Cannot buy Tier 2 before Tier 1
  assert.strictEqual(St.buyPerk(st, 'br_haggle').ok, false);
  assert.strictEqual(St.buyPerk(st, 'br_discount').ok, true);
  // Discount applies (-15%)
  const psuDef = Parts.getPartById('psu_aero450');
  assert.strictEqual(St.getShopPrice(st, psuDef), Math.round(1900 * 0.85));

  // Anti-plagiarism: 2 fast HWs in 10B -> caught next morning
  st.hwUnlocked = true;
  St.doHomeworkJob(st, 'hw_artem', 'fast');
  St.doHomeworkJob(st, 'hw_lena', 'fast');
  const alertBefore = st.heat.alert;
  const sleepRes = St.sleepUntilMorning(st);
  assert.strictEqual(sleepRes.plagiarismCaught, true);
  assert.ok(st.heat.alert >= alertBefore + 30);

  // Energy drink crash after 3 hours
  st.money = 500;
  const sleepBefore = st.stats.sleep;
  St.eatMeal(st, 'energy');
  assert.strictEqual(st.stats.sleep, Math.min(100, sleepBefore + 30));
  const adv = St.advanceTime(st, 180);
  assert.strictEqual(adv.crashed, true);

  // Uncle Slava loan (+30%) & repayment
  const loanRes = St.takeSlavaLoan(st, 1000, true);
  assert.strictEqual(loanRes.ok, true);
  assert.strictEqual(st.debt, 1300);
  St.repayDebt(st, 500);
  assert.strictEqual(st.debt, 800);
});

// 8. Night stealth & Curfew (22:30 on watch vs 23:00 normal)
test('Night stealth and curfew rules', () => {
  const st = St.createInitialState('standard');
  st.timeMin = 1360; // 22:40
  assert.strictEqual(St.isCurfewActive(st), false);
  st.stats.gpa = 2.5; // On watch -> curfew 22:30
  assert.strictEqual(St.isCurfewActive(st), true);

  const rollNormal = St.rollNightStealth(st, true, () => 0.01);
  assert.strictEqual(rollNormal.triggered, true);
  assert.strictEqual(rollNormal.windowMs, 2500);

  st.perks.push('gh_silent');
  const rollSilent = St.rollNightStealth(st, true, () => 0.01);
  assert.strictEqual(rollSilent.windowMs, 4500);
});

// 9. All 5 Game Over conditions + Standard Rollback vs Hardcore Permadeath
test('All 5 Game Over conditions and rollback rules', () => {
  // 1) Academic arrest (3 twos)
  const s1 = St.createInitialState('standard');
  s1.grades = [{ day: 1, grade: 2 }, { day: 2, grade: 2 }, { day: 3, grade: 2 }];
  assert.strictEqual(St.checkGameOver(s1).code, 'ACADEMIC_ARREST');
  assert.strictEqual(s1.gameOver.canRollback, true);
  assert.strictEqual(St.rollbackToMorning(s1).ok, true);
  assert.strictEqual(s1.gameOver, null);

  // 2) School bust (ALERT = 100%) in Hardcore -> no rollback
  const s2 = St.createInitialState('hardcore');
  s2.heat.alert = 100;
  assert.strictEqual(St.checkGameOver(s2).code, 'SCHOOL_BUST');
  assert.strictEqual(s2.gameOver.canRollback, false);
  assert.strictEqual(St.rollbackToMorning(s2).ok, false);

  // 3) Exhaustion (sleep = 0)
  const s3 = St.createInitialState('standard');
  s3.stats.sleep = 0;
  assert.strictEqual(St.checkGameOver(s3).code, 'EXHAUSTION');

  // 4) Sunday 23:59 deadline missed
  const s4 = St.createInitialState('standard');
  s4.day = 6;
  s4.timeMin = 1439;
  assert.strictEqual(St.checkGameOver(s4).code, 'DEADLINE_MISSED');

  // 5) Cyber arrest (CYBER HEAT = 100%)
  const s5 = St.createInitialState('standard');
  s5.heat.cyber = 100;
  assert.strictEqual(St.checkGameOver(s5).code, 'CYBER_ARREST');
});

// 10. Game-Anything exportGameState contract (§11.2)
test('exportGameState matches GDD §11.2 schema', () => {
  const st = St.createInitialState('standard');
  const snap = St.exportGameState(st);
  assert.strictEqual(snap.version, '0.2.0');
  assert.strictEqual(snap.mode, 'standard');
  assert.strictEqual(snap.screen, 'phone');
  assert.strictEqual(snap.day, 1);
  assert.strictEqual(snap.money, 500);
  assert.strictEqual(snap.trait, 'clean_slate');
  assert.ok('hw' in snap.mastery && 'code' in snap.mastery && 'opsec' in snap.mastery && 'social' in snap.mastery);
  assert.ok('sleep' in snap.stats && 'hunger' in snap.stats && 'stress' in snap.stats && 'gpa' in snap.stats);
  assert.ok('white' in snap.rep && 'black' in snap.rep);
  assert.ok('alert' in snap.heat && 'cyber' in snap.heat);
  assert.ok('installed' in snap.pc && 'cables' in snap.pc);
});

// 11. Stage A Progression: XP curve, diminishing returns, Mastery R3 Capstone gate, Traits, Solder, Free Respec
test('Stage A progression: XP curve, diminishing returns, strict Capstone gate, Traits and Free Respec', () => {
  // Progressive XP curve: L1=0, L2=100, L3=240, L4=430, L5=680
  assert.strictEqual(St.xpForLevel(1), 0);
  assert.strictEqual(St.xpForLevel(2), 100);
  assert.strictEqual(St.xpForLevel(3), 240);
  assert.strictEqual(St.xpForLevel(4), 430);
  assert.strictEqual(St.xpForLevel(5), 680);

  // Starting traits
  const stTink = St.createInitialState('standard', 'tinkerer');
  assert.strictEqual(stTink.money, 250);
  assert.strictEqual(stTink.consumables.multimeter, true);
  assert.strictEqual(St.getMasteryRank(stTink, 'hw'), 1);

  const stDeal = St.createInitialState('standard', 'street_dealer');
  assert.strictEqual(stDeal.money, 800);
  assert.strictEqual(stDeal.rep.black, 15);
  assert.strictEqual(stDeal.heat.alert, 10);

  // Strict T3 Capstone gate: requires 2 perks in branch (incl. T2) AND Mastery R3
  const st = St.createInitialState('standard', 'clean_slate');
  st.sp = 5;
  assert.strictEqual(St.buyPerk(st, 'hw_eye').ok, true);
  assert.strictEqual(St.buyPerk(st, 'hw_solder').ok, true);
  // Still R0 -> Capstone hw_opt MUST be locked!
  assert.strictEqual(St.buyPerk(st, 'hw_opt').ok, false);
  St.addMasteryXp(st, 'hw', 320); // R3
  assert.strictEqual(St.getMasteryRank(st, 'hw'), 3);
  assert.strictEqual(St.buyPerk(st, 'hw_opt').ok, true);

  // hw_solder repairs broken inventory part
  st.inventory.push({ uid: 'brk1', partId: 'ram_ddr4_8', broken: true, inspected: true, buyPrice: 900, isUsed: true });
  const fixRes = St.repairBrokenPart(st, 'brk1');
  assert.strictEqual(fixRes.ok, true);
  assert.strictEqual(st.inventory[0].broken, false);

  // Free Respec refunds all SP
  const spBefore = st.sp;
  const perkCount = st.perks.length;
  const respecRes = St.respecPerks(st);
  assert.strictEqual(respecRes.ok, true);
  assert.strictEqual(respecRes.refunded, perkCount);
  assert.strictEqual(st.sp, spBefore + perkCount);
  assert.strictEqual(st.perks.length, 0);

  // Diminishing returns on repeated actionKey
  const stDim = St.createInitialState('standard');
  stDim.stats.sleep = 60; // neutral (no wellRested)
  const r1 = St.addXp(stDim, 100, { actionKey: 'hw_fast' });
  const r2 = St.addXp(stDim, 100, { actionKey: 'hw_fast' });
  const r3 = St.addXp(stDim, 100, { actionKey: 'hw_fast' });
  const r4 = St.addXp(stDim, 100, { actionKey: 'hw_fast' });
  const r5 = St.addXp(stDim, 100, { actionKey: 'hw_fast' });
  assert.strictEqual(r1.gained, 100);
  assert.strictEqual(r2.gained, 100);
  assert.strictEqual(r3.gained, 65);
  assert.strictEqual(r4.gained, 65);
  assert.strictEqual(r5.gained, 35);
});

// 12. Roguelite procedural generation (different seeds produce different content; same seed is deterministic)
test('Roguelite procgen produces deterministic varied lessons, homework, 7 repairs and 4 Uplink contracts', () => {
  const sA = St.createInitialState('standard', 'clean_slate', 10101);
  const sB = St.createInitialState('standard', 'clean_slate', 20202);
  const cA = St.getRunContent(sA);
  const cB = St.getRunContent(sB);

  // Lesson 1: 5 pairs, every correct option exists verbatim in options
  assert.strictEqual(cA.lessons[1].pairs.length, 5);
  for (const p of cA.lessons[1].pairs) {
    assert.ok(p.options.includes(p.correct), 'Lesson 1 correct answer must be in options');
  }
  // Lesson 2: 4 procedural builds, each with exactly 1 faulty item
  assert.strictEqual(cA.lessons[2].builds.length, 4);
  for (const b of cA.lessons[2].builds) {
    assert.strictEqual(b.items.filter(i => i.faulty).length, 1);
  }
  // Lesson 3: procedural memory & 2 questions
  assert.ok(cA.lessons[3].calcQuestion.options.includes(cA.lessons[3].calcQuestion.correct));
  // Lesson 4: 8 procedural exam questions
  assert.strictEqual(cA.lessons[4].questions.length, 8);
  for (const q of cA.lessons[4].questions) {
    assert.ok(q.options.includes(q.correct), 'Exam correct answer must be in options');
  }
  // Different seeds produce different exam or contract parameters
  assert.notStrictEqual(
    JSON.stringify(cA.uplinkContracts) + JSON.stringify(cA.lessons[4].questions),
    JSON.stringify(cB.uplinkContracts) + JSON.stringify(cB.lessons[4].questions)
  );
  // 7 unique repair cases including wrongRam and bootPriority
  assert.strictEqual(cA.repairCases.length, 7);
  for (const rc of cA.repairCases) {
    const rig = JSON.parse(JSON.stringify(rc.initialRig));
    assert.strictEqual(Sim.checkRepairRig(rig, rc).ok, false, `Procedural repair ${rc.id} must fail initially`);
    rig.dusty = false; rig.pasteApplied = true; rig.ramLoose = false; rig.wrongRam = false;
    rig.sataLoose = false; rig.pwrSwLoose = false; rig.psuDead = false; rig.cpu4Loose = false; rig.bootPriority = 'drive';
    assert.strictEqual(Sim.checkRepairRig(rig, rc).ok, true, `Procedural repair ${rc.id} must pass after fix`);
  }
  // 4 Uplink contracts (c0..c3) with # TODO starter (not pre-solved)
  assert.strictEqual(cA.uplinkContracts.length, 4);
  assert.strictEqual(cA.uplinkContracts[0].id, 'c0');
  assert.match(cA.uplinkContracts[0].starter, /TODO/);
  assert.match(cA.uplinkContracts[1].starter, /TODO/);
});

// 13. Evening activities, daily events, Mastery hw R3 cooling, hw_solder OC, and Sunday beta cutoff
test('Evening activities, daily events, thermal/OC fixes, and clean Sunday beta cutoff', () => {
  const st = St.createInitialState('standard', 'clean_slate', 424242);
  // Rest reduces stress
  st.stats.stress = 50;
  St.doRestActivity(st);
  assert.strictEqual(st.stats.stress, 32);

  // Study prep after school grants studyBuffReady
  St.completeSchoolLesson(st, 5);
  const studyRes = St.doStudyPrep(st);
  assert.strictEqual(studyRes.ok, true);
  assert.strictEqual(st.studyBuffReady, true);

  // House chores grants white rep
  const whiteBefore = st.rep.white;
  assert.strictEqual(St.doHouseChores(st).ok, true);
  assert.ok(st.rep.white > whiteBefore);

  // Daily event resolves once per day
  assert.strictEqual(St.resolveDailyEvent(st, 0).ok, true);
  assert.strictEqual(St.resolveDailyEvent(st, 0).ok, false);

  // Thermal mastery R3 (-5C) and hw_solder OC limit (+8C)
  const pc = Sim.createEmptyPc();
  pc.installed.mb = { uid: 'm1', partId: 'mb_b450', broken: false };
  pc.installed.cpu = { uid: 'c1', partId: 'cpu_r3_3200g', broken: false };
  pc.installed.cooler = { uid: 'cl1', partId: 'cool_frost95', broken: false };
  pc.pasteApplied = true;
  pc.ocPercent = 20;
  const tBase = Sim.computeTemps(pc, 0.8);
  const tR3 = Sim.computeTemps(pc, 0.8, { perks: ['hw_solder'], mastery: { hw: { rank: 3, xp: 320 } } });
  assert.ok(tR3.idleC < tBase.idleC);
  assert.strictEqual(tR3.ocLimit, 96);

  // Sunday beta cutoff when PC is ready
  st.day = 6;
  st.pc.postPassed = true;
  st.pc.bootReady = true;
  const endRes = St.sleepUntilMorning(st);
  assert.strictEqual(endRes.ok, true);
  assert.strictEqual(endRes.betaEnded, true);
  assert.strictEqual(st.betaEnded, true);
});

// 16. POSIX shell (engine/shell.js): man-compliant ping, networking, VFS, pipes & PC process control
test('POSIX shell commands match man behavior and respect spoiler boundary', () => {
  const Shell = globalThis.UplinkShell;
  const st = St.createInitialState('standard');
  const phoneSh = Shell.createShell({ device: 'phone' });
  const pcSh = Shell.createShell({ device: 'pc' });

  // ping: usage error without destination
  const pingEmpty = phoneSh.execute('ping', { state: st });
  assert.strictEqual(pingEmpty.exitCode, 2);
  assert.match(pingEmpty.out, /Destination address required/);

  // ping: unknown host
  const pingBad = phoneSh.execute('ping nonexistent.invalid', { state: st });
  assert.strictEqual(pingBad.exitCode, 2);
  assert.match(pingBad.out, /Name or service not known/);

  // ping: -c 2 -s 128 arasaka.corp
  const pingOk = phoneSh.execute('ping -c 2 -s 128 arasaka.corp', { state: st });
  assert.strictEqual(pingOk.exitCode, 0);
  assert.match(pingOk.out, /128\(156\) bytes of data/);
  assert.match(pingOk.out, /136 bytes from arasaka\.corp \(10\.88\.0\.1\): icmp_seq=2/);
  assert.match(pingOk.out, /2 packets transmitted, 2 received, 0% packet loss/);

  // ping: -t 1 triggers Time to live exceeded on multi-hop host
  const pingTtl = phoneSh.execute('ping -c 2 -t 1 saeder-krupp', { state: st });
  assert.strictEqual(pingTtl.exitCode, 1);
  assert.match(pingTtl.out, /Time to live exceeded/);
  assert.match(pingTtl.out, /100% packet loss/);

  // ping: -q quiet suppresses per-packet lines
  const pingQuiet = phoneSh.execute('ping -q -c 3 evo', { state: st });
  assert.strictEqual(pingQuiet.exitCode, 0);
  assert.doesNotMatch(pingQuiet.out, /icmp_seq=1/);
  assert.match(pingQuiet.out, /3 packets transmitted, 3 received/);

  // traceroute, dig, nslookup, nmap, curl, ip, ss, man
  assert.match(phoneSh.execute('traceroute -n -m 3 arasaka', { state: st }).out, /traceroute to arasaka\.corp/);
  assert.strictEqual(phoneSh.execute('dig arasaka.corp A +short', { state: st }).out, '10.88.0.1');
  assert.match(phoneSh.execute('dig saeder-krupp.corp TXT', { state: st }).out, /chair=lofwyr/);
  assert.match(phoneSh.execute('nslookup evo.corp', { state: st }).out, /10\.93\.0\.1/);
  assert.match(phoneSh.execute('nmap -sV -O -p 80,443 biosynth', { state: st }).out, /BioSynth CoreOS/);
  assert.match(phoneSh.execute('nmap -sn 10.77.0.0/24', { state: st }).out, /biosynth\.corp/);
  assert.match(phoneSh.execute('curl -I https://arasaka.corp', { state: st }).out, /HTTP\/1\.1 403 Forbidden/);
  assert.match(phoneSh.execute('ip route', { state: st }).out, /default via/);
  assert.match(phoneSh.execute('ss -tulpn', { state: st }).out, /127\.0\.0\.1:4070/);
  assert.match(phoneSh.execute('man ping', { state: st }).out, /SYNOPSIS/);
  assert.match(phoneSh.execute('man -k network', { state: st }).out, /ping \(8\)/);

  // Spoiler boundary: before prologueSeen, whois biosynth & VFS do not leak corporate war or protocol_0.txt
  assert.doesNotMatch(phoneSh.execute('whois biosynth', { state: st }).out, /корпоративную войну|Arasaka/);
  assert.strictEqual(phoneSh.execute('cat /home/user/notes/protocol_0.txt', { state: st }).exitCode, 1);

  // VFS + pipes (|)
  const pipeRes = phoneSh.execute('cat /etc/hosts | grep -i renraku | wc -l', { state: st });
  assert.strictEqual(pipeRes.exitCode, 0);
  assert.strictEqual(pipeRes.out.trim(), '1');
  phoneSh.execute('cd /etc', { state: st });
  assert.strictEqual(phoneSh.execute('pwd', { state: st }).out, '/etc');

  // After prologueSeen: protocol_0.txt appears; decode OOMs on phone but succeeds on PC
  St.completeSchoolLesson(st, 5);
  assert.match(phoneSh.execute('cat /home/user/notes/protocol_0.txt', { state: st }).out, /BIOSYNTH \/\/ PROTOCOL_0/);
  assert.strictEqual(phoneSh.execute('decode', { state: st }).exitCode, 137);
  assert.strictEqual(pcSh.execute('decode', { state: st }).exitCode, 0);

  // PC shell ps + kill -9 actually stops a non-essential process
  const browserProc = st.pcProcesses.find(p => p.id === 'browser');
  browserProc.running = true;
  const psOut = pcSh.execute('ps aux', { state: st }).out;
  const browserLine = psOut.split('\n').find(l => l.toLowerCase().includes('browser'));
  assert.ok(browserLine, 'browser should be listed in ps aux');
  const pid = browserLine.trim().split(/\s+/)[1];
  const killRes = pcSh.execute(`kill -9 ${pid}`, { state: st });
  assert.strictEqual(killRes.exitCode, 0);
  assert.strictEqual(killRes.stateChanged, true);
  assert.strictEqual(browserProc.running, false);
});

console.log(`PASS: apps/games/uplink/tests/test_week1.js (${passed}/${passed})`);
