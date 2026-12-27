'use strict';

const assert = require('assert');
const path = require('path');

const gameDir = path.join(__dirname, '..', 'game');
require(path.join(gameDir, 'data', 'parts.js'));
require(path.join(gameDir, 'data', 'calendar.js'));
require(path.join(gameDir, 'data', 'jobs.js'));
require(path.join(gameDir, 'engine', 'py-mini.js'));
require(path.join(gameDir, 'engine', 'pc_sim.js'));
require(path.join(gameDir, 'engine', 'state.js'));

const Parts = globalThis.UplinkParts;
const Cal = globalThis.UplinkCalendar;
const Jobs = globalThis.UplinkJobs;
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

// 2. Calendar & 9 perks & 5 repair cases
test('Calendar, perks and repair cases integrity', () => {
  assert.strictEqual(Cal.WEEK_DAYS.length, 6);
  assert.strictEqual(Jobs.PERKS.length, 9);
  assert.strictEqual(Jobs.REPAIR_CASES.length, 5);
  assert.strictEqual(Cal.LESSON_4_EXAM.questions.length, 6);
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
  assert.ok('sleep' in snap.stats && 'hunger' in snap.stats && 'stress' in snap.stats && 'gpa' in snap.stats);
  assert.ok('white' in snap.rep && 'black' in snap.rep);
  assert.ok('alert' in snap.heat && 'cyber' in snap.heat);
  assert.ok('installed' in snap.pc && 'cables' in snap.pc);
});

console.log(`PASS: apps/games/uplink/tests/test_week1.js (${passed}/${passed})`);
