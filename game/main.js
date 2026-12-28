/*
 * main.js — роутер 5 POV-экранов и UI-контроллер «НОЧНОЙ КОД // UPLINK v0.2»
 * Связывает: Смартфон, чМ.ОСь (4 урока + шпора), Верстак (свой ПК + 5 ремонтов),
 * BIOS Setup (живая температура + Boot Priority + разгон OC), CYBER-OS (Task Manager + Uplink),
 * Ночной стелс (BOSS KEY), Game Over и контракт window.__GA__ / window.gameState.
 */
(function () {
  'use strict';

  const Parts = window.UplinkParts;
  const Cal = window.UplinkCalendar;
  const Jobs = window.UplinkJobs;
  const Sim = window.UplinkPcSim;
  const St = window.UplinkState;
  const Audio = window.UplinkAudio;
  const Net = window.UplinkNet;
  const ProcGen = window.UplinkProcGen;
  const Shell = window.UplinkShell;

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  let state = St.loadState();
  let selectedTrait = state.trait || 'clean_slate';
  let activePhoneApp = 'diary';
  let activeMarketTab = 'technobyte';
  let activeMarketCat = 'all';
  let activeBenchTool = 'screwdriver';
  let activePcTab = 'uplink';
  let activeUplinkSubTab = 'contracts';
  let activeHwQuiz = null; // { hwId, answers: {} }
  let pendingLessonReview = null;
  let toastTimer = null;

  // School interactive state
  let schoolTimer = null;
  let schoolGazeTimer = null;
  let teacherWatching = true;
  let schoolSecondsLeft = 0;
  let schoolMistakes = 0;
  let schoolForgivenUsed = false;
  let schoolAnswers = {};
  let schoolXrayFound = new Set();
  let schoolMemKilled = new Set();
  let schoolCheatUsed = false;

  // BIOS live thermal timer
  let biosTimer = null;
  let biosTempC = 35;

  // CYBER-OS memory leak timer
  let pcLeakTimer = null;

  // Night stealth Boss Key state
  let stealthActive = false;
  let stealthDeadline = 0;
  let stealthAnimId = null;

  // Uplink network controller
  const uplinkCtrl = Net.createUplinkController({
    getState: () => state,
    onStateChange: () => {
      St.saveState(state);
      renderAll();
    },
    onLog: (text, cls) => {
      const box = $('uplink-console');
      if (!box) return;
      const div = document.createElement('div');
      if (cls) div.className = cls;
      div.textContent = text;
      box.appendChild(div);
      box.scrollTop = box.scrollHeight;
    },
    getCanvas: () => $('net-canvas')
  });

  function showToast(msg) {
    const bar = $('toast-bar');
    if (!bar) return;
    bar.firstElementChild.textContent = msg;
    bar.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { bar.hidden = true; }, 3400);
  }

  function exportGA() {
    const snap = St.exportGameState(state);
    window.gameState = snap;
    window.__GA__ = {
      state: () => St.exportGameState(state),
      setScreen: (scr) => { switchScreen(scr); }
    };
  }

  function commit(toastMsg) {
    St.checkGameOver(state);
    St.saveState(state);
    renderAll();
    if (toastMsg) showToast(toastMsg);
  }

  // ==================== SCREEN ROUTER ====================
  function switchScreen(screen, retake = false) {
    if (screen === 'bios' && !state.pc.postPassed) {
      showToast('Сначала пройди POST на верстаке (кнопка POWER ON).');
      return;
    }
    if (screen === 'pc' && !state.pc.bootReady) {
      showToast('Сначала настрой Boot Priority: Drive в BIOS и загрузи CYBER-OS.');
      return;
    }
    stopSchoolTimers();
    stopBiosTimer();
    stopPcLeakTimer();

    state.screen = screen;
    $('toast-bar').hidden = true;
    window.scrollTo(0, 0);
    document.body.dataset.screen = screen;

    const views = ['phone', 'school', 'bench', 'bios', 'pc'];
    for (const v of views) {
      const el = $('view-' + v);
      if (el) el.hidden = (v !== screen);
      const nav = $('nav-' + v);
      if (nav) {
        nav.classList.toggle('active', v === screen);
        nav.setAttribute('aria-pressed', v === screen);
      }
    }

    if (screen === 'school') {
      if (state.day === 1 && state.schoolDoneToday && !retake) renderPacket();
      else initSchoolSession();
    }
    if (screen === 'bios') startBiosLoop();
    if (screen === 'pc') startPcLoop();

    St.saveState(state);
    renderAll();
  }

  // ==================== GLOBAL HUD ====================
  function renderHud() {
    const dayInfo = Cal.getDayInfo(state.day);
    const mods = St.getActiveModifiers(state);
    document.body.classList.toggle('night', state.timeMin >= 1200 || state.timeMin < 360);

    $('hud-day').textContent = dayInfo.dateLabel;
    $('hud-time').textContent = St.formatTime(state.timeMin);
    $('hud-money').textContent = `${state.money} ₽`;
    const debtEl = $('hud-debt');
    debtEl.hidden = state.debt <= 0;
    debtEl.textContent = `Долг: ${state.debt} ₽`;

    const sleepEl = $('hud-sleep');
    sleepEl.textContent = `Сон ${state.stats.sleep}`;
    sleepEl.className = 'hud-pill' + (mods.sleepDeprived ? ' pill-bad' : mods.wellRested ? ' pill-good' : '');

    const hunEl = $('hud-hunger');
    hunEl.textContent = `Сытость ${state.stats.hunger}`;
    hunEl.className = 'hud-pill' + (mods.hungry ? ' pill-bad' : mods.wellFed ? ' pill-good' : '');

    const strEl = $('hud-stress');
    strEl.textContent = `Стресс ${state.stats.stress}`;
    strEl.className = 'hud-pill' + (mods.onEdge ? ' pill-bad' : mods.coldHead ? ' pill-good' : '');

    const gpaEl = $('hud-gpa');
    gpaEl.textContent = `Балл ${state.stats.gpa.toFixed(1)}`;
    gpaEl.className = 'hud-pill' + (mods.onWatch ? ' pill-bad' : mods.honors ? ' pill-good' : '');

    $('hud-alert').textContent = `ALERT ${state.heat.alert}%`;
    $('hud-alert').classList.toggle('pill-bad', state.heat.alert >= 70);
    $('hud-cyber').classList.toggle('pill-bad', state.heat.cyber >= 70);
    $('hud-cyber').textContent = `HEAT ${state.heat.cyber}%`;

    $('nav-school').disabled = dayInfo.isWeekend || state.schoolDoneToday || state.screen === 'school';
    $('nav-bench').disabled = !state.benchUnlocked && !state.activeRepair;
    $('nav-bench').title = $('nav-bench').disabled ? 'Откроется после первого урока' : 'Сборка и ремонт';
    $('nav-bios').hidden = !state.pc.postPassed;
    $('nav-pc').hidden = !state.pc.bootReady;

    // Mode modal & Game Over modal
    const entry = !state.modeSelected;
    $('modal-mode').hidden = !entry;
    document.body.classList.toggle('entering', entry);
    const tools = entry ? document.querySelector('.entrance-head') : $('hud-tools');
    if ($('settings').parentNode !== tools) tools.append($('settings'));
    $('global-hud').inert = $('pov-stage').inert = entry || !!state.gameOver || !!state.betaEnded || stealthActive;
    renderGameOverModal();
    renderBetaEndModal();
  }

  function renderBetaEndModal() {
    const modal = $('modal-beta-end');
    if (!modal) return;
    if (!state.betaEnded || state.gameOver) {
      modal.hidden = true;
      return;
    }
    if (modal.hidden) {
      modal.hidden = false;
      $('btn-beta-sandbox').focus();
    }
    const cpu = state.pc.installed.cpu ? Parts.getPartById(state.pc.installed.cpu.partId) : null;
    const mb = state.pc.installed.mb ? Parts.getPartById(state.pc.installed.mb.partId) : null;
    const ramGb = Sim.computeRamTotalGb(state.pc);
    const contractsDone = (state.uplink && state.uplink.completed) ? state.uplink.completed.length : 0;
    const ratingMult = state.mode === 'hardcore' ? 1.5 : 1.0;
    const score = Math.round((state.xp * 2 + state.money / 10 + state.rep.white * 5 + contractsDone * 250) * ratingMult);
    $('beta-stats').innerHTML =
      `Seed забега: <strong>#${state.runSeed}</strong> · Режим: <strong>${state.mode === 'hardcore' ? 'ХАРДКОР (×1,5)' : 'СТАНДАРТ'}</strong><br>` +
      `Собранный ПК: <strong>${esc(mb ? mb.name : '—')} + ${esc(cpu ? cpu.name : '—')} · ${ramGb} ГБ RAM</strong><br>` +
      `Средний балл: <strong>${state.stats.gpa.toFixed(2)}</strong> · Уровень: <strong>${state.level} (${state.xp} XP)</strong><br>` +
      `Баланс: <strong>${state.money} ₽</strong> · Долг: ${state.debt} ₽ · Ремонтов: ${state.repairCompletedIds.length}<br>` +
      `Контрактов UPLINK сдано: <strong>${contractsDone}</strong> · Итоговый рейтинг: <strong>${score}</strong>`;
  }

  function renderGameOverModal() {
    const modal = $('modal-gameover');
    if (!state.gameOver) {
      modal.hidden = true;
      return;
    }
    if (modal.hidden) {
      modal.hidden = false;
      $('btn-go-restart').focus();
    }
    $('go-title').textContent = state.gameOver.title;
    $('go-reason').textContent = state.gameOver.reason;
    const ratingMult = state.mode === 'hardcore' ? 1.5 : 1.0;
    const score = Math.round((state.xp * 2 + state.money / 10 + state.rep.white * 5) * ratingMult);
    $('go-stats').innerHTML =
      `Режим: <strong>${state.mode === 'hardcore' ? 'ХАРДКОР (×1.5)' : 'СТАНДАРТ'}</strong><br>` +
      `День: ${Cal.getDayInfo(state.day).dateLabel} · Уровень: ${state.level} (${state.xp} XP)<br>` +
      `Баланс: ${state.money} ₽ · Долг: ${state.debt} ₽ · Ср. балл: ${state.stats.gpa.toFixed(2)}<br>` +
      `Итоговый рейтинг: <strong>${score}</strong>`;
    $('btn-go-rollback').hidden = !state.gameOver.canRollback;
  }

  // ==================== 1. SMARTPHONE APPS ====================
  function renderPhone() {
    const modeBadge = $('phone-mode-badge');
    modeBadge.textContent = state.mode === 'hardcore' ? 'ХАРДКОР ×1.5' : 'СТАНДАРТ';
    modeBadge.className = 'mode-badge' + (state.mode === 'hardcore' ? ' hardcore' : '');
    $('phone-level-badge').textContent = `LVL ${state.level} (${state.sp} SP)`;

    const apps = ['diary', 'wallet', 'messenger', 'market', 'profile', 'netterm'];
    for (const a of apps) {
      const el = $('app-' + a);
      if (el) el.hidden = (a !== activePhoneApp);
    }
    document.querySelectorAll('.app-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.app === activePhoneApp);
      btn.setAttribute('aria-pressed', btn.dataset.app === activePhoneApp);
    });

    if (activePhoneApp === 'diary') renderPhoneDiary();
    else if (activePhoneApp === 'wallet') renderPhoneWallet();
    else if (activePhoneApp === 'messenger') renderPhoneMessenger();
    else if (activePhoneApp === 'market') renderPhoneMarket();
    else if (activePhoneApp === 'profile') renderPhoneProfile();
  }

  function renderPhoneDiary() {
    const dayInfo = Cal.getDayInfo(state.day);
    const mods = St.getActiveModifiers(state);
    const canSchool = !dayInfo.isWeekend && !state.schoolDoneToday;
    const canRetake = !dayInfo.isWeekend && state.schoolDoneToday && !state.schoolRetakeUsed && state.rep.white >= 60;
    const canLabHelp = !dayInfo.isWeekend && state.schoolDoneToday && !state.labHelpDoneToday && state.timeMin >= 840 && state.timeMin <= 1080;
    const canDinner = !state.dinnerEatenToday && state.timeMin >= 1080 && state.timeMin <= 1230 && state.rep.white >= 20;
    const curfew = St.isCurfewActive(state);

    const strip = Cal.WEEK_DAYS.map(d => {
      const cls = d.day === state.day ? 'current' : d.day < state.day ? 'past' : '';
      const gr = state.grades.find(g => g.day === d.day);
      return `<li class="day-chip ${cls}" ${cls === 'current' ? 'aria-current="date"' : ''}>
        <b>${d.dateLabel}</b><span>${gr ? 'Оценка ' + gr.grade : d.shortTitle}</span>
      </li>`;
    }).join('');

    const modBadges = [];
    if (mods.wellRested) modBadges.push('<span class="pill pill-good">Бодрая голова (+20% XP/время)</span>');
    if (mods.sleepDeprived) modBadges.push('<span class="pill pill-bad">Недосып (−20% времени)</span>');
    if (mods.wellFed) modBadges.push('<span class="pill pill-good">Сытость · расход сна −25%, одна ошибка без штрафа</span>');
    if (mods.hungry) modBadges.push('<span class="pill pill-bad">Голод (нет ремонта, +10 стр/ч)</span>');
    if (mods.coldHead) modBadges.push('<span class="pill pill-good">Хладнокровие (+15% оплата)</span>');
    if (mods.onEdge) modBadges.push('<span class="pill pill-bad">На грани (15% брак рук на верстаке)</span>');
    if (mods.honors) modBadges.push('<span class="pill pill-good">Отличник (+25% карманных)</span>');
    if (mods.onWatch) modBadges.push('<span class="pill pill-bad">На карандаше (отбой 22:30, нет премий)</span>');
    if (state.studyBuffReady) modBadges.push('<span class="pill pill-good">Подготовлен к уроку (+15% времени, +1 прощённая ошибка)</span>');
    if (curfew) modBadges.push('<span class="pill pill-bad">Отбой. Постарайся не шуметь</span>');

    const runContent = St.getRunContent(state);
    const dailyEv = runContent.dailyEvents && runContent.dailyEvents[state.day];
    const showDailyEv = dailyEv && !(state.dailyEventsResolved && state.dailyEventsResolved[state.day]);
    const evHtml = showDailyEv ? `
      <div class="card daily-event-card">
        <div class="row-between"><strong>Событие дня: ${esc(dailyEv.title)}</strong><span class="pill">Выбор</span></div>
        <p class="muted" style="margin:6px 0 8px;">${esc(dailyEv.text)}</p>
        <div class="row-gap">
          ${dailyEv.choices.map((ch, idx) => `<button class="btn btn-sm" data-ev-choice="${idx}">${esc(ch.label)}</button>`).join('')}
        </div>
      </div>
    ` : '';

    const canStudy = !dayInfo.isWeekend && state.schoolDoneToday && !state.studyDoneToday;
    const canChores = !state.choresDoneToday;
    const canFinishBeta = state.day >= 6 && state.pc.postPassed && state.pc.bootReady;

    const packet = Cal.LESSON_1_BUSES.prologuePacket;
    $('app-diary').innerHTML = `
      <ol class="day-strip" aria-label="Расписание на сентябрь">${strip}</ol>
      <div class="day-plan ${canSchool ? 'school-plan' : ''}">
        <div class="plan-copy">
          <span class="plan-meta">${canSchool ? `${St.formatTime(dayInfo.schoolStart)} — ${St.formatTime(dayInfo.schoolEnd)}  /  Кабинет 407` : dayInfo.isWeekend ? 'Выходной' : 'После уроков'}</span>
          <h2>${canSchool || dayInfo.isWeekend ? dayInfo.title : state.pc.bootReady ? 'Домашний ПК готов' : 'Собери домашний ПК'}</h2>
          <p>${canSchool ? 'После урока · ' + dayInfo.unlocks : state.pc.bootReady ? 'Открой CYBER-OS, чтобы проверить сигнал.' : dayInfo.unlocks}</p>
        </div>
        <div class="row-gap">
          ${canSchool ? `<button class="btn btn-primary" data-act="go-school">Идти в школу ${icon('arrow-right')}</button>` : ''}
          ${canRetake ? `<button class="btn" data-act="retake-school">Пересдать бесплатно</button>` : ''}
          ${state.pc.bootReady ? `<button class="btn btn-primary" data-act="go-pc">Включить ПК ${icon('arrow-right')}</button>` : ''}
          ${state.benchUnlocked ? `<button class="btn ${canSchool || state.pc.bootReady ? '' : 'btn-primary'}" data-act="go-bench">К верстаку ${icon('cpu')}</button>` : ''}
          ${canLabHelp ? `<button class="btn" data-act="lab-help">Помочь в 407 · 1,5 ч · +350 ₽ · ALERT −12%</button>` : ''}
          ${canFinishBeta ? `<button class="btn btn-ok" data-act="finish-beta">Завершить неделю (итоги беты)</button>` : ''}
        </div>
      </div>
      ${evHtml}
      <div class="bulletin">
        ${icon('broadcast')}<div><strong>Городской эфир</strong><p>${dayInfo.bulletin}</p></div>
      </div>
      ${state.prologueSeen ? `<details class="packet-copy">
        <summary>Перехват в кабинете 407 · PROTOCOL_0</summary>
        ${state.day > 1 ? `<p>Эфир 1 сентября · ${Cal.WEEK_DAYS[0].bulletin}</p>` : ''}
        <p>${packet.from}</p>
        <p>${packet.body}</p>
        <p>${packet.deadline}</p>
        ${state.pc.bootReady ? '' : `<p>${packet.note}</p>`}
      </details>` : ''}
      <div class="recovery">
        <div class="row-between"><h3>Еда, отдых и дела</h3>
          <button class="btn btn-sm" data-act="sleep">${icon('moon')} ${state.day >= 6 ? 'Завершить воскресенье' : 'Спать до утра'}</button>
        </div>
        <div class="meals">
          <button class="btn" data-eat="home_dinner" ${canDinner ? '' : 'disabled'}>
            <strong>Ужин · 0 ₽</strong><span>${state.dinnerEatenToday ? 'Уже поел' : state.rep.white < 20 ? 'Нужно 20 репутации' : '18:00–20:30'}</span>
          </button>
          <button class="btn" data-eat="buffet"><strong>Перекус · 150 ₽</strong><span>Сытость +35</span></button>
          <button class="btn" data-eat="shawarma"><strong>Шаурма · 280 ₽</strong><span>Сытость +65, стресс −8</span></button>
          <button class="btn" data-eat="energy"><strong>Энергетик · 180 ₽</strong><span>Сон +30, затем спад</span></button>
        </div>
        <div class="row-gap" style="margin-top:8px;">
          <button class="btn btn-sm" data-act="rest">Отдохнуть · 1 ч · Стресс −18</button>
          ${canStudy ? '<button class="btn btn-sm" data-act="study">Повторить конспект · 1 ч · +25 XP и бафф урока</button>' : ''}
          ${canChores ? '<button class="btn btn-sm" data-act="chores">Помочь дома · 1 ч · Белая +6, Стресс −6</button>' : ''}
        </div>
      </div>
      <div class="modifiers">${modBadges.join('')}</div>
    `;
  }

  function renderPhoneWallet() {
    const canLoan = state.rep.black >= 55 || state.day >= 5 || (state.money < 200 && state.inventory.some(i => i.broken));
    const txHtml = state.transactions.slice(0, 14).map(t =>
      `<div class="row-between" style="padding:4px 0;border-bottom:1px solid var(--border);">
        <span>День ${t.day} ${t.time} · ${t.label}</span>
        <strong style="color:${t.delta >= 0 ? 'var(--green)' : 'var(--danger)'}">${t.delta >= 0 ? '+' : ''}${t.delta} ₽</strong>
      </div>`
    ).join('');

    $('app-wallet').innerHTML = `
      <div class="card">
        <div class="row-between">
          <div>
            <div class="muted">Баланс кошелька</div>
            <div style="font-size:24px;font-weight:800;color:var(--green);">${state.money} ₽</div>
          </div>
          <div>
            <div class="muted">Долг Дяде Славе (+15 стр/день)</div>
            <div style="font-size:20px;font-weight:700;color:${state.debt > 0 ? 'var(--danger)' : 'var(--muted)'};">${state.debt} ₽</div>
          </div>
        </div>
        <div class="row-gap" style="margin-top:10px;">
          ${state.debt > 0 ? `<button class="btn btn-ok btn-sm" data-act="repay-debt">Погасить долг</button>` : ''}
          ${canLoan ? `<button class="btn btn-warn btn-sm" data-act="slava-loan">Кредит Дяди Славы (+1 500 ₽ под +30%)</button>` : '<span class="muted">Кредит Дяди Славы откроется в Субботу, при Чёрной ≥ 55 или в «Последнем шансе».</span>'}
        </div>
      </div>
      <div class="card">
        <h3>История операций</h3>
        <div style="font-size:13px;">${txHtml || '<span class="muted">Пока нет операций</span>'}</div>
      </div>
    `;
  }

  function renderPhoneMessenger() {
    const runContent = St.getRunContent(state);
    const hwPool = runContent.homeworkPool || Jobs.HOMEWORK_POOL;
    const repCases = runContent.repairCases || Jobs.REPAIR_CASES;

    const hwHtml = !state.hwUnlocked
      ? '<div class="muted">Заказы на ДЗ от одноклассников откроются после урока в Среду (День 2).</div>'
      : hwPool.map(h => {
        const isQuizzing = activeHwQuiz && activeHwQuiz.hwId === h.id && Array.isArray(h.quiz);
        const quizBlock = isQuizzing ? `
          <div class="hw-quiz-box">
            <strong>Мини-задача для уникального ДЗ (реши 2 вопроса):</strong>
            ${h.quiz.map((q, qi) => `
              <fieldset class="choices" style="margin:6px 0;">
                <legend>${qi + 1}. ${esc(q.prompt)}</legend>
                <div>${q.options.map(opt => `
                  <label><input type="radio" name="hwq_${qi}" data-hw-q="${qi}" value="${esc(opt)}" ${activeHwQuiz.answers[qi] === opt ? 'checked' : ''}> ${esc(opt)}</label>
                `).join('')}</div>
              </fieldset>
            `).join('')}
            <div class="row-gap">
              <button class="btn btn-sm btn-primary" data-hw-submit="${h.id}">Сдать уникальное ДЗ</button>
              <button class="btn btn-sm" data-hw-cancel="1">Отмена</button>
            </div>
          </div>
        ` : '';
        return `
        <div class="card" style="background:var(--surface-2);">
          <div class="row-between">
            <strong>${esc(h.student)} — ${esc(h.topic)}</strong>
            <span class="muted">Класс ${esc(h.classGroup)}</span>
          </div>
          <div class="muted" style="margin:4px 0 8px;">${esc(h.desc)}</div>
          <div class="row-gap">
            <button class="btn btn-sm btn-warn" data-hw="${h.id}" data-style="fast">Быстро (1ч · +500₽ · ALERT +14%)</button>
            <button class="btn btn-sm btn-primary" data-hw="${h.id}" data-style="unique">Уникально · задача (2ч · +650₽ · ALERT +5%)</button>
          </div>
          ${quizBlock}
        </div>
      `;
      }).join('');

    const visibleRepairs = repCases.filter(c => !c.unlockDay || c.unlockDay <= state.day);
    const repHtml = !state.repairUnlocked
      ? '<div class="muted">Заказы на ремонт ПК соседей откроются в Четверг (День 3).</div>'
      : visibleRepairs.map(c => {
        const done = state.repairCompletedIds.includes(c.id);
        const pay = (c.eliteReward && state.rep.white >= 80) ? c.eliteReward : c.reward;
        const locked = state.rep.white < c.minWhiteRep;
        return `
          <div class="card" style="background:var(--surface-2);">
            <div class="row-between">
              <strong>${esc(c.client)}: ${esc(c.title)}</strong>
              <span class="pill ${done ? 'pill-good' : ''}">${done ? 'Выполнен ✓' : '+' + pay + ' ₽'}</span>
            </div>
            <div class="muted" style="margin:4px 0 8px;">${esc(c.symptom)}</div>
            <button class="btn btn-sm btn-ok" data-repair="${c.id}" ${locked || done ? 'disabled' : ''}>
              ${done ? 'Заказ сдан' : locked ? `Нужна Белая реп. ≥ ${c.minWhiteRep}` : 'Взять ПК на верстак (2ч)'}
            </button>
          </div>
        `;
      }).join('');

    const msgsHtml = state.messages.slice(0, 12).map(m =>
      `<div style="padding:6px 0;border-bottom:1px solid var(--border);">
        <div class="row-between"><strong>${esc(m.from)}</strong><span class="muted">Д${m.day} · ${esc(m.time)}</span></div>
        <div style="font-size:13px;">${esc(m.text)}</div>
      </div>`
    ).join('');

    $('app-messenger').innerHTML = `
      <div class="card"><h3>Входящие</h3>${msgsHtml}</div>
      <div class="card"><h3>Заказы на ДЗ</h3><p class="muted">Антиплагиат заметит две быстрые работы в одном классе. «Уникально» требует решить 2 учебные мини-задачи.</p>${hwHtml}</div>
      <div class="card"><h3>Ремонт ПК соседей (${state.repairCompletedIds.length}/${repCases.length})</h3>${repHtml}</div>
    `;
  }

  function getCompatBadgeForPart(def) {
    const mbItem = state.pc.installed.mb || state.inventory.find(i => {
      const d = Parts.getPartById(i.partId);
      return d && d.category === 'mb';
    });
    if (!mbItem || !def) return '';
    const mb = Parts.getPartById(mbItem.partId);
    if (!mb) return '';
    if (def.category === 'cpu') {
      return def.socket === mb.socket
        ? '<span class="pill pill-good">✓ Подходит к плате</span>'
        : `<span class="pill pill-bad">✗ Нужен ${mb.socket}</span>`;
    }
    if (def.category === 'ram') {
      return def.ramType === mb.ramType
        ? '<span class="pill pill-good">✓ Подходит к плате</span>'
        : `<span class="pill pill-bad">✗ Нужна ${mb.ramType}</span>`;
    }
    if (def.category === 'storage' && def.iface === 'M.2') {
      return mb.hasM2
        ? '<span class="pill pill-good">✓ Есть M.2</span>'
        : '<span class="pill pill-bad">✗ Нет M.2 на плате</span>';
    }
    return '';
  }

  function renderPhoneMarket() {
    const isRadioOpen = state.day === 5 && state.timeMin >= 660 && state.timeMin <= 1020;
    let body = '';

    if (activeMarketTab === 'technobyte') {
      if (!state.technoUnlocked) {
        body = '<div class="muted">Магазин «ТехноБайт» откроется после Урока 1 во Вторник!</div>';
      } else {
        const cats = [
          ['all', 'Все'], ['mb', 'Плата'], ['cpu', 'CPU'], ['ram', 'ОЗУ'],
          ['psu', 'БП'], ['cooler', 'Кулер'], ['storage', 'Диск'], ['consumable', 'Расходники']
        ];
        const filterBar = `<div class="row-gap" style="margin-bottom:8px;">${cats.map(([id, lbl]) =>
          `<button class="btn btn-sm ${activeMarketCat === id ? 'btn-primary' : ''}" data-mcat="${id}">${lbl}</button>`
        ).join('')}</div>`;
        const allItems = [...Parts.TECHNOBYTE_PARTS, ...Parts.CONSUMABLES.filter(c => c.shop === 'technobyte')];
        const items = activeMarketCat === 'all'
          ? allItems
          : allItems.filter(p => activeMarketCat === 'consumable' ? (p.category === 'consumable' || p.category === 'tool') : p.category === activeMarketCat);
        body = filterBar + items.map(p => {
          const price = St.getShopPrice(state, p);
          const ownedMeter = p.id === 'item_multimeter' && state.consumables.multimeter;
          const compatBadge = getCompatBadgeForPart(p);
          return `
            <div class="card" style="background:var(--surface-2);">
              <div class="row-between">
                <strong>[${Parts.CATEGORY_LABELS[p.category]}] ${p.name}</strong>
                <div class="row-gap">${compatBadge}<span class="pill pill-good">${price} ₽</span></div>
              </div>
              <div class="muted" style="margin:3px 0 7px;">${p.specs}</div>
              <button class="btn btn-sm btn-primary" data-buy-tb="${p.id}" ${ownedMeter || state.money < price ? 'disabled' : ''}>
                ${ownedMeter ? 'Уже куплен' : `Купить за ${price} ₽`}
              </button>
            </div>
          `;
        }).join('');
      }
    } else if (activeMarketTab === 'flea') {
      if (!state.fleaUnlocked) {
        body = '<div class="muted">«Барахолка» (б/у железо + торг) откроется после Урока 3 в Четверг!</div>';
      } else {
        const hasEye = St.hasPerk(state, 'hw_eye');
        body = state.fleaLots.map(lot => {
          const def = Parts.getPartById(lot.partId);
          if (!def) return '';
          const compatBadge = getCompatBadgeForPart(def);
          const status = lot.inspected
            ? (lot.broken ? '<span class="pill pill-bad">БРАК!</span>' : '<span class="pill pill-good">ИСПРАВЕН</span>')
            : hasEye
              ? `<span class="pill">Риск брака: ${Math.round(def.defectChance * 100)}%</span>`
              : '<span class="pill">Не проверен</span>';
          return `
            <div class="card" style="background:var(--surface-2);">
              <div class="row-between">
                <strong>${lot.isClosedDeal ? '🔒 ' : ''}${def.name}</strong>
                <div class="row-gap">${compatBadge}${status}<span class="pill">${lot.price} ₽</span></div>
              </div>
              <div class="muted" style="margin:3px 0 7px;">${def.specs}</div>
              <div class="row-gap">
                <button class="btn btn-sm" data-flea-inspect="${lot.lotId}" ${lot.inspected || lot.blacklisted ? 'disabled' : ''}>Проверить</button>
                <button class="btn btn-sm btn-warn" data-flea-haggle="${lot.lotId}" ${lot.blacklisted ? 'disabled' : ''}>Торг (−15..25%)</button>
                <button class="btn btn-sm btn-ok" data-flea-buy="${lot.lotId}" ${lot.blacklisted || state.money < lot.price ? 'disabled' : ''}>
                  ${lot.blacklisted ? 'В ЧС' : `Купить ${lot.price} ₽`}
                </button>
              </div>
            </div>
          `;
        }).join('') || '<div class="muted">Сегодня все лоты разобрали — новые появятся завтра утром.</div>';
      }
    } else if (activeMarketTab === 'radio') {
      const silentDef = Parts.getPartById('cool_silent');
      const silentPrice = St.getShopPrice(state, silentDef);
      const radioLotsHtml = (state.radioLots || []).map(lot => {
        const def = Parts.getPartById(lot.partId);
        if (!def) return '';
        return `
          <div class="row-between" style="padding:6px 0;border-bottom:1px solid var(--border);">
            <div><strong>${def.name}</strong> <span class="pill pill-good">Проверен · −22%</span><div class="muted">${def.specs}</div></div>
            <button class="btn btn-sm btn-ok" data-buy-radio="${lot.lotId}" ${isRadioOpen && state.money >= lot.price ? '' : 'disabled'}>Купить ${lot.price} ₽</button>
          </div>
        `;
      }).join('') || '<div class="muted">Все субботние спецлоты уже выкуплены.</div>';
      body = `
        <div class="card" style="background:var(--surface-2);">
          <h3>Субботний Радиорынок (11:00–17:00)</h3>
          <div class="muted" style="margin-bottom:8px;">
            ${isRadioOpen ? 'Радиорынок ОТКРЫТ! Уникальные проверенные лоты, коробка с разборки и Дядя Слава на месте.' : 'Сейчас закрыто. Приходи в Субботу (День 5) с 11:00 до 17:00.'}
          </div>
          <div class="row-gap" style="margin-bottom:10px;">
            <button class="btn btn-warn" data-act="buy-mystery" ${isRadioOpen && state.money >= 800 ? '' : 'disabled'}>«Коробка с разборки» — 800 ₽ (2–3 б/у детали)</button>
            <button class="btn btn-primary" data-buy-tb="cool_silent" ${isRadioOpen && state.money >= silentPrice ? '' : 'disabled'}>SilentWing 130W — ${silentPrice} ₽ (14 дБ)</button>
            <button class="btn" data-act="slava-loan" ${state.day >= 5 ? '' : 'disabled'}>Встретиться с Дядей Славой (Кредит)</button>
          </div>
          <h4>Проверенные субботние спецлоты</h4>
          ${radioLotsHtml}
        </div>
      `;
    }

    $('app-market').innerHTML = `
      <div class="row-gap" style="margin-bottom:10px;">
        <button class="btn btn-sm ${activeMarketTab === 'technobyte' ? 'btn-primary' : ''}" data-mtab="technobyte">ТехноБайт (Новое)</button>
        <button class="btn btn-sm ${activeMarketTab === 'flea' ? 'btn-primary' : ''}" data-mtab="flea">Барахолка (б/у)</button>
        <button class="btn btn-sm ${activeMarketTab === 'radio' ? 'btn-primary' : ''}" data-mtab="radio">Радиорынок (Сб)</button>
      </div>
      ${body}
    `;
  }

  function renderPhoneProfile() {
    St.ensureProgressionFields(state);
    const curFloor = St.xpForLevel(state.level);
    const nextXp = St.xpForLevel(state.level + 1);
    const xpPct = Math.min(100, Math.max(0, Math.round(((state.xp - curFloor) / Math.max(1, nextXp - curFloor)) * 100)));
    const traitDef = Jobs.getTraitById(state.trait);

    // 4 шкалы Мастерства (R0..R5)
    const masteryHtml = Jobs.MASTERY_TRACKS.map(tr => {
      const m = state.mastery[tr.id] || { xp: 0, rank: 0 };
      const nextR = Math.min(5, m.rank + 1);
      const prevTh = Jobs.MASTERY_THRESHOLDS[m.rank] || 0;
      const nextTh = Jobs.MASTERY_THRESHOLDS[nextR] || 900;
      const pct = m.rank >= 5 ? 100 : Math.min(100, Math.round(((m.xp - prevTh) / Math.max(1, nextTh - prevTh)) * 100));
      const activeMile = m.rank >= 5 ? tr.milestones[5] : m.rank >= 3 ? tr.milestones[3] : m.rank >= 1 ? tr.milestones[1] : `R1 (${Jobs.MASTERY_THRESHOLDS[1]} XP): ${tr.milestones[1]}`;
      return `
        <div class="mastery-card">
          <div class="row-between">
            <strong>${tr.name}</strong>
            <span class="pill ${m.rank >= 3 ? 'pill-good' : ''}">R${m.rank}/5 (${m.xp} XP)</span>
          </div>
          <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
          <div class="mastery-mile">${activeMile}</div>
        </div>
      `;
    }).join('');

    const renderPerkCard = (p) => {
      const owned = St.hasPerk(state, p.id);
      const check = St.canBuyPerk(state, p.id);
      const tierBadge = p.capstone ? 'T3 КАПСТОУН' : p.fork ? `T2-${p.fork}` : `T${p.tier}`;
      return `
        <div class="perk-card ${owned ? 'owned' : ''} ${p.capstone ? 'capstone' : ''}">
          <div class="row-between"><strong>${tierBadge}: ${p.name}</strong>${owned ? '<span class="pill pill-good">✓</span>' : ''}</div>
          <div class="muted" style="margin:3px 0 6px;">${p.desc}</div>
          ${!owned ? `<button class="btn btn-sm btn-primary" data-buy-perk="${p.id}" ${check.ok ? '' : 'disabled'}>Изучить (1 SP)</button>` : ''}
          ${!owned && !check.ok && state.sp > 0 ? `<div class="perk-lock-hint">${check.reason}</div>` : ''}
        </div>
      `;
    };

    const perkCols = Jobs.PERK_BRANCHES.map(b => {
      const branchPerks = Jobs.PERKS.filter(p => p.branch === b.id);
      const t1 = branchPerks.filter(p => p.tier === 1).map(renderPerkCard).join('');
      const t2 = branchPerks.filter(p => p.tier === 2).map(renderPerkCard).join('');
      const t3 = branchPerks.filter(p => p.tier === 3).map(renderPerkCard).join('');
      const rank = St.getMasteryRank(state, b.track);
      return `
        <div class="perk-col">
          <div class="row-between"><h4>${b.icon} ${b.title}</h4><span class="pill">R${rank}</span></div>
          ${t1}
          <div class="perk-fork">${t2}</div>
          ${t3}
        </div>
      `;
    }).join('');

    const hasSolder = St.hasPerk(state, 'hw_solder');
    const invHtml = state.inventory.map(item => {
      const def = Parts.getPartById(item.partId);
      const badge = item.inspected
        ? (item.broken ? '<span class="pill pill-bad">БРАК</span>' : '<span class="pill pill-good">OK</span>')
        : '<span class="pill">б/у</span>';
      const fixBtn = (item.broken && hasSolder)
        ? `<button class="btn btn-sm btn-warn" data-repair-part="${item.uid}">Починить (1ч)</button>`
        : '';
      return `
        <div class="row-between" style="padding:5px 0;border-bottom:1px solid var(--border);">
          <span>${def ? def.name : item.partId} ${badge}</span>
          <div class="row-gap">${fixBtn}<button class="btn btn-sm" data-resell="${item.uid}">Продать${St.hasPerk(state, 'br_gray') ? ' (0ч)' : ' (1ч)'}</button></div>
        </div>
      `;
    }).join('') || '<div class="muted">Инвентарь деталей пуст.</div>';

    const postRows = Jobs.POST_REFERENCE.map(r =>
      `<div style="padding:4px 0;border-bottom:1px solid var(--border);font-size:12px;"><strong>${r.signal}</strong> — ${r.cause}</div>`
    ).join('');

    const studyHtml = (ProcGen ? ProcGen.STUDY_GUIDE : []).map(sec => `
      <details class="study-sec">
        <summary>${esc(sec.title)}</summary>
        <ul>${sec.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul>
      </details>
    `).join('');

    $('app-profile').innerHTML = `
      <div class="card">
        <div class="row-between">
          <strong>Уровень ${state.level} · XP: ${state.xp} / ${nextXp}</strong>
          <div class="row-gap">
            <span class="pill">Seed #${state.runSeed}</span>
            <span class="pill pill-good">SP: ${state.sp}</span>
            <button class="btn btn-sm" data-act="respec-perks" ${state.perks.length > 0 ? '' : 'disabled'}>↺ Сброс перков (0 ₽)</button>
          </div>
        </div>
        <div class="bar" style="margin:6px 0;"><div class="bar-fill" style="width:${xpPct}%"></div></div>
        <div class="row-gap" style="margin-top:6px;">
          <span class="pill">Черта: ${traitDef.name}</span>
          <span class="pill">Белая реп: ${state.rep.white}/100</span>
          <span class="pill">Чёрная реп: ${state.rep.black}/100</span>
          <span class="pill">Паста: ${state.consumables.paste}</span>
          <span class="pill">Воздух: ${state.consumables.air}</span>
          <span class="pill">Мультиметр: ${state.consumables.multimeter ? 'Есть' : 'Нет'}</span>
        </div>
      </div>
      <div class="card">
        <h3>Конспект 10 кл. · Тема 1.1 (Учебный справочник)</h3>
        ${studyHtml || postRows}
      </div>
      <div class="card">
        <h3>Мастерство навыков (качается от практики · R3 открывает Капстоун)</h3>
        <div class="mastery-grid">${masteryHtml}</div>
      </div>
      <div class="card">
        <h3>Дерево перков (4 ветки · развилка Т2 · Капстоун Т3)</h3>
        <div class="perk-grid">${perkCols}</div>
      </div>
      <div class="card">
        <h3>Инвентарь комплектующих (можно перепродать б/у с маржой!)</h3>
        ${invHtml}
      </div>
    `;
  }

  // NetTerm Lite (Phone) & CYBER-OS Terminal (PC) powered by engine/shell.js
  const phoneShell = Shell.createShell({ device: 'phone' });
  const pcShell = Shell.createShell({ device: 'pc' });

  function runShellCmd(shell, outEl, raw) {
    const line = (raw || '').trim();
    if (!line || !outEl) return;
    const prompt = shell.getPrompt();
    const res = shell.execute(line, { state });
    if (res.clear) {
      outEl.textContent = '';
      return;
    }
    outEl.textContent += `${prompt} ${line}\n`;
    if (res.out) outEl.textContent += res.out + '\n';
    outEl.scrollTop = outEl.scrollHeight;
    if (res.sound && Audio && typeof Audio[res.sound] === 'function') Audio[res.sound]();
    if (res.stateChanged) commit();
  }

  function bindTerminal(shell, outId, inId, sendId) {
    const outEl = $(outId);
    const inEl = $(inId);
    const sendEl = $(sendId);
    if (!outEl || !inEl || !sendEl) return;
    let histIdx = -1;

    const submit = () => {
      runShellCmd(shell, outEl, inEl.value);
      inEl.value = '';
      histIdx = -1;
    };

    sendEl.addEventListener('click', submit);
    inEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      } else if (e.key === 'ArrowUp') {
        const hist = shell.getHistory();
        if (!hist.length) return;
        e.preventDefault();
        histIdx = histIdx < 0 ? hist.length - 1 : Math.max(0, histIdx - 1);
        inEl.value = hist[histIdx];
      } else if (e.key === 'ArrowDown') {
        const hist = shell.getHistory();
        if (histIdx < 0) return;
        e.preventDefault();
        histIdx++;
        if (histIdx >= hist.length) { histIdx = -1; inEl.value = ''; }
        else inEl.value = hist[histIdx];
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const val = inEl.value;
        const parts = val.split(/\s+/);
        const last = parts[parts.length - 1] || '';
        if (!last) return;
        const pool = parts.length === 1
          ? shell.getCommands()
          : [...shell.getHosts(), ...(Cal.CORPORATIONS || []).map(c => c.cli)];
        const match = pool.find(item => item.startsWith(last.toLowerCase()));
        if (match) {
          parts[parts.length - 1] = match;
          inEl.value = parts.join(' ');
        }
      }
    });
  }

  // ==================== 2. КАБИНЕТ 407 ====================
  function stopSchoolTimers() {
    $('lesson-clock').hidden = true;
    if (schoolTimer) { clearInterval(schoolTimer); schoolTimer = null; }
    if (schoolGazeTimer) { clearInterval(schoolGazeTimer); schoolGazeTimer = null; }
  }

  function getCurrentLesson() {
    const rc = St.getRunContent(state);
    if (rc && rc.lessons && rc.lessons[state.day]) return rc.lessons[state.day];
    if (state.day === 1) return Cal.LESSON_1_BUSES;
    if (state.day === 2) return Cal.LESSON_2_XRAY;
    if (state.day === 3) return Cal.LESSON_3_MEMORY;
    return Cal.LESSON_4_EXAM;
  }

  function initSchoolSession() {
    stopSchoolTimers();
    const dayInfo = Cal.getDayInfo(state.day);
    const L = getCurrentLesson();
    if (state.timeMin < dayInfo.schoolStart) state.timeMin = dayInfo.schoolStart;
    const mods = St.getActiveModifiers(state);
    teacherWatching = true;
    schoolMistakes = 0;
    schoolForgivenUsed = false;
    schoolAnswers = {};
    schoolXrayFound = new Set();
    schoolMemKilled = new Set();
    schoolCheatUsed = false;
    pendingLessonReview = null;

    const baseMult = mods.wellRested ? 1.2 : mods.sleepDeprived ? 0.8 : 1.0;
    const prepMult = state.studyBuffReady ? 1.15 : 1.0;
    const timeMult = baseMult * prepMult * (St.hasPerk(state, 'cd_lowlevel') ? 1.2 : 1.0);
    if (dayInfo.lessonType === 'xray') schoolSecondsLeft = Math.round((L.baseTimeSec || 75) * timeMult);
    else if (dayInfo.lessonType === 'exam') schoolSecondsLeft = Math.round((L.baseTimeSec || 150) * timeMult);
    else schoolSecondsLeft = 0;

    schoolGazeTimer = setInterval(() => {
      teacherWatching = !teacherWatching;
      renderGaze();
    }, 3200);

    const clock = $('lesson-clock');
    const badge = $('school-timer-badge');
    badge.textContent = schoolSecondsLeft ? `${schoolSecondsLeft} с` : 'Без таймера';
    if (schoolSecondsLeft > 0) {
      clock.hidden = false;
      clock.textContent = badge.textContent;
      schoolTimer = setInterval(() => {
        schoolSecondsLeft = Math.max(0, schoolSecondsLeft - 1);
        clock.textContent = badge.textContent = `${schoolSecondsLeft} с`;
        if (schoolSecondsLeft <= 0) {
          stopSchoolTimers();
          submitSchoolLesson(true);
        }
      }, 1000);
    }

    renderSchoolLesson();
  }

  function renderGaze() {
    const gaze = $('teacher-gaze');
    if (!gaze) return;
    gaze.classList.toggle('safe', !teacherWatching);
    gaze.innerHTML = teacherWatching
      ? icon('eye') + ' Марья Ивановна смотрит'
      : icon('eye-off') + ' Марья Ивановна отвернулась';
  }

  function renderPacket() {
    const packet = Cal.LESSON_1_BUSES.prologuePacket;
    $('school-timer-badge').textContent = 'Урок завершён';
    $('school-content').innerHTML = `
      <article class="intercept" tabindex="-1">
        <h2>Северная линия</h2>
        <div class="bulletin">${icon('broadcast')}
          <div><strong>Городской эфир · 07:30</strong><p>${Cal.WEEK_DAYS[0].bulletin}</p></div>
        </div>
        <div class="packet">
          <div class="code-rain" aria-hidden="true">01 100 1011 0010 407 100 001 10 1110 010 0 1011 0 101 01 010</div>
          <b>${packet.header}</b>
          <div>${packet.from}</div>
          <p>${packet.body}</p>
          <div>${packet.deadline}</div>
        </div>
        <p>${packet.note}</p>
        <button class="btn btn-primary" id="btn-finish-prologue" type="button">Вернуться домой ${icon('arrow-right')}</button>
      </article>
    `;
    document.querySelector('.intercept').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function renderSchoolLesson() {
    const dayInfo = Cal.getDayInfo(state.day);
    const box = $('school-content');
    if (!box) return;

    if (dayInfo.isWeekend) {
      box.innerHTML = '<div class="lesson-sheet">Сегодня выходной — школа закрыта. Вернись в Смартфон.</div>';
      return;
    }

    const cheatBar = `
      <div class="cheat-bar">
        <span id="teacher-gaze"></span>
        <button class="lesson-btn" id="btn-cheat-sheet" type="button" ${schoolCheatUsed ? 'disabled' : ''}>
          ${icon('file-text')} ${schoolCheatUsed ? 'Шпаргалка открыта' : 'Подсмотреть шпаргалку'}
        </button>
      </div>
      <div id="school-cheat-box" ${schoolCheatUsed ? '' : 'hidden'}></div>
    `;
    const question = q => `
      <label class="question">
        <span>${q.prompt}</span>
        <select data-q="${q.id}" required>
          <option value="">Выбери ответ</option>
          ${q.options.map(o => `<option ${schoolAnswers[q.id] === o ? 'selected' : ''}>${o}</option>`).join('')}
        </select>
      </label>`;

    // Длинные варианты должны читаться целиком и после выбора.
    const choices = (q, id = q.id) => `
      <fieldset class="choices">
        <legend>${q.prompt}</legend>
        <div>${q.options.map(o => `
          <label><input type="radio" name="${id}" data-q="${id}" value="${o}" ${schoolAnswers[id] === o ? 'checked' : ''}> ${o}</label>
        `).join('')}</div>
      </fieldset>`;

    let html = '';
    const L = getCurrentLesson();
    if (dayInfo.lessonType === 'buses') {
      html = `
        <div class="lesson-sheet">
          <h3>${esc(L.title)}</h3>
          <p style="margin:0 0 8px;">${esc(L.brief)}</p>
          <div class="vn-diagram" aria-label="Схема архитектуры фон Неймана">
            <div class="vn-box"><strong>CPU</strong><span>АЛУ · УУ · Регистры</span></div>
            <div class="vn-buses">
              <span>Шина адресов →</span>
              <span>↔ Шина данных ↔</span>
              <span>↔ Шина управления ↔</span>
            </div>
            <div class="vn-box"><strong>Память и I/O</strong><span>ОЗУ · ПЗУ (BIOS) · Ввод/вывод</span></div>
          </div>
          ${cheatBar}
          ${L.pairs.map(question).join('')}
          <button class="lesson-btn lesson-btn--primary" id="btn-school-submit" type="button">Сдать практикум</button>
        </div>
      `;
    } else if (dayInfo.lessonType === 'xray') {
      html = `
        <div class="lesson-sheet">
          <h3>${esc(L.title)}</h3>
          <p style="margin:0 0 8px;">${esc(L.brief)} Найдено: <strong>${schoolXrayFound.size} / ${L.builds.length}</strong></p>
          ${cheatBar}
          ${L.builds.map(b => `
            <div class="build-row">
              <strong>${esc(b.title)}</strong> ${schoolXrayFound.has(b.id) ? '<span style="color:green;">[✓ НАЙДЕНО]</span>' : ''}
              <div class="row-gap" style="margin-top:5px;">
                ${b.items.map(it => `
                  <button class="lesson-btn" data-xray-build="${b.id}" data-xray-key="${it.key}" type="button">${esc(it.label)}</button>
                `).join('')}
              </div>
            </div>
          `).join('')}
          <button class="lesson-btn lesson-btn--primary" id="btn-school-submit" type="button">Завершить «Рентген»</button>
        </div>
      `;
    } else if (dayInfo.lessonType === 'memory') {
      const usedGb = L.processes.reduce((s, p) => s + (schoolMemKilled.has(p.id) ? 0 : p.ramGb), 0);
      const pct = Math.round((usedGb / L.ramTotalGb) * 100);
      html = `
        <div class="lesson-sheet">
          <h3>${esc(L.title)}</h3>
          <p style="margin:0 0 8px;">${esc(L.brief)}</p>
          ${cheatBar}
          <div class="ram-readout">
            RAM: ${usedGb.toFixed(1)} / ${L.ramTotalGb.toFixed(1)} ГБ (${pct}%) ${pct >= 85 ? '— СВОП/ЛАГИ!' : '— НОРМА!'}
          </div>
          ${L.processes.map(p => {
            const killed = schoolMemKilled.has(p.id);
            return `
              <div class="row-between" style="padding:5px;border-bottom:1px solid #bbb;">
                <span>${esc(p.name)} (${p.ramGb} ГБ)</span>
                <button class="lesson-btn" data-kill-school="${p.id}" type="button">${killed ? 'Восстановить' : 'kill -9'}</button>
              </div>
            `;
          }).join('')}
          ${choices(L.quizQuestion, 'mem_quiz')}
          ${L.calcQuestion ? choices(L.calcQuestion, 'mem_calc') : ''}
          <button class="lesson-btn lesson-btn--primary" id="btn-school-submit" style="margin-top:8px;" type="button">Сдать практикум</button>
        </div>
      `;
    } else if (dayInfo.lessonType === 'exam') {
      html = `
        <div class="lesson-sheet">
          <h3>${esc(L.title)}</h3>
          <p style="margin:0 0 8px;">${esc(L.brief)}</p>
          ${cheatBar}
          ${L.questions.map(q => choices(q)).join('')}
          <button class="lesson-btn lesson-btn--primary" id="btn-school-submit" type="button">Сдать контрольную</button>
        </div>
      `;
    }

    box.innerHTML = html;
    renderGaze();
    if (schoolCheatUsed) {
      const cbox = $('school-cheat-box');
      if (cbox) cbox.textContent = L.cheatHint || '';
    }
  }

  function renderLessonReview(review) {
    $('school-timer-badge').textContent = `Оценка «${review.res.grade}»`;
    const rowsHtml = review.rows.map(r => `
      <div class="review-row ${r.ok ? 'ok' : 'bad'}">
        <div><strong>${r.ok ? '✓' : '✗'} ${esc(r.prompt)}</strong></div>
        <div class="muted">Твой ответ: ${esc(r.yours || '—')}${!r.ok ? ` · Верно: <strong>${esc(r.correct)}</strong>` : ''}</div>
        ${r.explain ? `<div class="review-explain">${esc(r.explain)}</div>` : ''}
      </div>
    `).join('');
    $('school-content').innerHTML = `
      <div class="lesson-sheet">
        <h3>Разбор работы · Оценка «${review.res.grade}»</h3>
        <p style="margin:0 0 8px;">Начислено: <strong>+${review.res.pay} ₽</strong>, <strong>+${review.res.xp.gained} XP</strong>. ${review.bonusNote ? esc(review.bonusNote) : ''}</p>
        <div class="review-list">${rowsHtml}</div>
        <button class="lesson-btn lesson-btn--primary" id="btn-review-continue" type="button" style="margin-top:10px;">
          ${review.goPacket ? 'Проверить входящий сигнал →' : 'Вернуться в Дневник →'}
        </button>
      </div>
    `;
    window.scrollTo(0, 0);
  }

  function submitSchoolLesson(timedOut) {
    const dayInfo = Cal.getDayInfo(state.day);
    const L = getCurrentLesson();
    const mods = St.getActiveModifiers(state);
    let score = 0;
    let total = 1;
    const reviewRows = [];

    if (dayInfo.lessonType === 'buses') {
      total = L.pairs.length;
      for (const p of L.pairs) {
        const ok = schoolAnswers[p.id] === p.correct;
        if (ok) score++;
        reviewRows.push({ prompt: p.prompt, yours: schoolAnswers[p.id], correct: p.correct, ok, explain: p.explain });
      }
    } else if (dayInfo.lessonType === 'xray') {
      total = L.builds.length;
      score = schoolXrayFound.size;
      for (const b of L.builds) {
        const f = b.items.find(it => it.faulty);
        const ok = schoolXrayFound.has(b.id);
        reviewRows.push({
          prompt: b.title,
          yours: ok ? 'Конфликт найден' : 'Не найден',
          correct: f ? f.label : '—',
          ok,
          explain: f ? f.reason : ''
        });
      }
    } else if (dayInfo.lessonType === 'memory') {
      total = L.calcQuestion ? 3 : 2;
      const essentialKilled = L.processes.some(p => p.essential && schoolMemKilled.has(p.id));
      const usedGb = L.processes.reduce((s, p) => s + (schoolMemKilled.has(p.id) ? 0 : p.ramGb), 0);
      const okMem = !essentialKilled && usedGb <= L.targetMaxGb;
      if (okMem) score++;
      reviewRows.push({
        prompt: `Очистка ОЗУ до ≤ ${L.targetMaxGb.toFixed(1)} ГБ без закрытия ядра и IDE`,
        yours: `${usedGb.toFixed(1)} ГБ${essentialKilled ? ' (закрыт системный процесс!)' : ''}`,
        correct: `≤ ${L.targetMaxGb.toFixed(1)} ГБ, ядро и IDE активны`,
        ok: okMem,
        explain: 'Нужно закрывать тяжёлые фоновые процессы, но не трогать kernel и python_ide.'
      });
      const okQ1 = schoolAnswers.mem_quiz === L.quizQuestion.correct;
      if (okQ1) score++;
      reviewRows.push({
        prompt: L.quizQuestion.prompt,
        yours: schoolAnswers.mem_quiz,
        correct: L.quizQuestion.correct,
        ok: okQ1,
        explain: L.quizQuestion.explain
      });
      if (L.calcQuestion) {
        const okQ2 = schoolAnswers.mem_calc === L.calcQuestion.correct;
        if (okQ2) score++;
        reviewRows.push({
          prompt: L.calcQuestion.prompt,
          yours: schoolAnswers.mem_calc,
          correct: L.calcQuestion.correct,
          ok: okQ2,
          explain: L.calcQuestion.explain
        });
      }
    } else if (dayInfo.lessonType === 'exam') {
      total = L.questions.length;
      for (const q of L.questions) {
        const ok = schoolAnswers[q.id] === q.correct;
        if (ok) score++;
        reviewRows.push({ prompt: q.prompt, yours: schoolAnswers[q.id], correct: q.correct, ok, explain: q.explain });
      }
    }

    const bonusNotes = [];
    // Павер-ап «Сытый», подготовка конспекта и перк «Сухая сборка» (cd_sandbox): прощённые ошибки
    if (mods.wellFed && score < total && !schoolForgivenUsed) {
      score += 1;
      schoolForgivenUsed = true;
      bonusNotes.push('Сытость: +1 прощённая ошибка');
    }
    if (state.studyBuffReady && score < total) {
      score += 1;
      bonusNotes.push('Подготовка конспекта: +1 прощённая ошибка');
    }
    state.studyBuffReady = false;
    if (St.hasPerk(state, 'cd_sandbox') && score < total) {
      score += 1;
      bonusNotes.push('Перк «Сухая сборка»: +1 прощённая ошибка');
    }

    const ratio = Math.max(0, (score - schoolMistakes * 0.25) / total);
    let grade = ratio >= 0.88 ? 5 : ratio >= 0.68 ? 4 : ratio >= 0.45 ? 3 : 2;
    if (timedOut && grade > 3) grade -= 1;

    stopSchoolTimers();
    Audio.schoolBell();

    const isFirstDayPrologue = state.day === 1 && !state.schoolDoneToday;
    const res = St.completeSchoolLesson(state, grade, { isRetake: !isFirstDayPrologue && state.schoolDoneToday, usedCheat: schoolCheatUsed });
    pendingLessonReview = {
      res,
      rows: reviewRows,
      bonusNote: bonusNotes.join(' · '),
      goPacket: isFirstDayPrologue
    };
    commit(`Оценка ${res.grade} · +${res.pay} ₽ · +${res.xp.gained} XP`);
    renderLessonReview(pendingLessonReview);
  }

  // ==================== 3. WORKBENCH (OWN PC & 5 NEIGHBOR REPAIRS) ====================
  function logBench(msg) {
    const el = $('bench-log');
    if (el) el.textContent = msg;
  }

  function renderBench() {
    $('tool-paste-cnt').textContent = state.consumables.paste;
    $('tool-air-cnt').textContent = state.consumables.air;
    document.querySelectorAll('.tool-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tool === activeBenchTool);
    });

    if (state.activeRepair) {
      renderRepairBench();
      return;
    }

    $('bench-title').textContent = 'Верстак: Корпус mATX (Свой ПК)';
    $('bench-subtitle').textContent = 'Установи совместимые комплектующие, нанеси термопасту, подключи кабели и нажми POWER ON.';
    $('bench-tdp-badge').textContent = `TDP: ${Sim.computeTotalTdp(state.pc)}W`;
    $('bench-noise-badge').textContent = `Шум: ${Sim.computeNoise(state.pc, state.perks, false)} дБ`;

    const pc = state.pc;
    const renderSlot = (slotKey, label, item) => {
      const def = item ? Parts.getPartById(item.partId) : null;
      const isBroken = item && item.inspected && item.broken;
      return `
        <div class="pc-slot slot-${slotKey} ${item ? 'filled' : ''} ${isBroken ? 'broken' : ''}">
          <div class="row-between">
            <strong>${label}</strong>
            ${item ? `<button class="btn btn-sm" data-slot-act="${slotKey}">Действие</button>` : '<span class="muted">Пусто</span>'}
          </div>
          <div style="font-size:13px;margin-top:4px;">
            ${def ? def.name : ''}
            ${isBroken ? '<div style="color:var(--danger);">⚠ БРАК! Сними и замени.</div>' : ''}
          </div>
        </div>
      `;
    };

    const ramText = pc.installed.ram.length
      ? pc.installed.ram.map((r, i) => {
        const d = Parts.getPartById(r.partId);
        return `${d ? d.name : r.partId}${r.inspected && r.broken ? ' [БРАК]' : ''} <button class="btn btn-sm" data-ram-idx="${i}">×</button>`;
      }).join('<br>')
      : 'Пусто';

    const readySteps = [
      ['БП', !!pc.installed.psu],
      ['Плата', !!pc.installed.mb],
      ['CPU', !!pc.installed.cpu],
      ['Паста', !!pc.pasteApplied],
      ['Кулер', !!pc.installed.cooler],
      ['ОЗУ', pc.installed.ram.length > 0],
      ['Диск', !!pc.installed.storage],
      ['Кабели', pc.cables.atx24 && pc.cables.cpu4 && pc.cables.pwrSw]
    ];
    const checklistHtml = `<div class="bench-checklist">${readySteps.map(([lbl, ok]) =>
      `<span class="pill ${ok ? 'pill-good' : ''}">${ok ? '✓' : '○'} ${lbl}</span>`
    ).join('')}</div>`;

    $('bench-case').innerHTML = `
      ${checklistHtml}
      <div class="slot-grid">
        ${renderSlot('psu', 'Блок питания (PSU)', pc.installed.psu)}
        ${renderSlot('mb', 'Материнская плата', pc.installed.mb)}
        ${renderSlot('cpu', 'Процессор (CPU)', pc.installed.cpu)}
        ${renderSlot('cooler', `Кулер (Паста: ${pc.pasteApplied ? '✓ ДА' : '✗ НЕТ'})`, pc.installed.cooler)}
        <div class="pc-slot slot-ram ${pc.installed.ram.length ? 'filled' : ''}">
          <div class="row-between"><strong>ОЗУ (${Sim.computeRamTotalGb(pc)} ГБ)</strong></div>
          <div style="font-size:13px;margin-top:4px;">${ramText}</div>
        </div>
        ${renderSlot('storage', 'Накопитель (SSD/HDD)', pc.installed.storage)}
      </div>
      <h4 style="margin:12px 0 4px;">Кабели (Wiring Mode)</h4>
      <div class="cable-grid">
        <button class="cable-btn ${pc.cables.atx24 ? 'plugged' : ''}" data-cable="atx24">24-pin ATX: ${pc.cables.atx24 ? 'ВКЛ' : 'НЕТ'}</button>
        <button class="cable-btn ${pc.cables.cpu4 ? 'plugged' : ''}" data-cable="cpu4">4/8-pin CPU: ${pc.cables.cpu4 ? 'ВКЛ' : 'НЕТ'}</button>
        <button class="cable-btn ${pc.cables.sata ? 'plugged' : ''}" data-cable="sata">SATA Data/Pwr: ${pc.cables.sata ? 'ВКЛ' : 'НЕТ'}</button>
        <button class="cable-btn ${pc.cables.pwrSw ? 'plugged' : ''}" data-cable="pwrSw">PWR_SW (Кнопка): ${pc.cables.pwrSw ? 'ВКЛ' : 'НЕТ'}</button>
      </div>
    `;

    const showCompat = St.getMasteryRank(state, 'hw') >= 1 || !!pc.installed.mb;
    const invItems = state.inventory.map(item => {
      const def = Parts.getPartById(item.partId);
      const badge = item.inspected ? (item.broken ? '⚠ БРАК' : '✓ OK') : 'б/у';
      const compatBadge = showCompat ? getCompatBadgeForPart(def) : '';
      return `
        <div class="card" style="background:var(--surface-2);margin-bottom:6px;padding:8px;">
          <div class="row-between">
            <strong>${def ? def.name : item.partId}</strong>
            <div class="row-gap">${compatBadge}<span class="pill ${item.inspected && item.broken ? 'pill-bad' : ''}">${badge}</span></div>
          </div>
          <div class="muted">${def ? def.specs : ''}</div>
          <div class="row-gap" style="margin-top:5px;">
            <button class="btn btn-sm btn-primary" data-install-uid="${item.uid}">Установить / Проверить</button>
          </div>
        </div>
      `;
    }).join('') || `<p class="muted">Пока нет деталей. Начни с материнской платы и подбери совместимый процессор.</p>
      <button class="btn btn-sm" id="open-market">Открыть маркет ${icon('arrow-right')}</button>`;

    $('bench-side').innerHTML = `
      <h3 style="margin:0 0 8px;">Инвентарь деталей</h3>
      <div class="muted" style="margin-bottom:8px;">Инструмент · <strong>${document.querySelector('.tool-btn.active').textContent}</strong></div>
      ${invItems}
    `;
  }

  function renderRepairBench() {
    const rep = state.activeRepair;
    const rc = St.getRunContent(state);
    const cases = rc.repairCases || Jobs.REPAIR_CASES;
    const c = cases.find(r => r.id === rep.caseId) || Jobs.REPAIR_CASES.find(r => r.id === rep.caseId);
    const rig = rep.rig;
    const diag = rep.diagnosed || (rep.diagnosed = { visual: false, power: false, post: false });
    $('bench-title').textContent = `Ремонт ПК клиента: ${c.client}`;
    $('bench-subtitle').textContent = `Жалоба: ${c.symptom}`;
    $('bench-tdp-badge').textContent = 'РЕЖИМ РЕМОНТА';
    $('bench-noise-badge').textContent = `Оплата: +${c.reward} ₽`;

    const visRow = (okText, badText, isBad) => diag.visual
      ? (isBad ? `<strong style="color:var(--danger);">${badText}</strong>` : okText)
      : '<span class="muted">Не осмотрено (нажми «Осмотр лупой»)</span>';
    const pwrRow = (okText, badText, isBad) => diag.power
      ? (isBad ? `<strong style="color:var(--danger);">${badText}</strong>` : okText)
      : '<span class="muted">Не проверено (прозвони питание)</span>';
    const biosRow = () => diag.post
      ? (rig.bootPriority === 'drive' ? 'Boot Priority: Drive ✓' : '<strong style="color:var(--danger);">Boot Priority: USB (сбит!)</strong>')
      : '<span class="muted">Проверь через POWER ON</span>';

    $('bench-case').innerHTML = `
      <div class="card" style="background:var(--surface-2);">
        <div class="row-between" style="margin-bottom:6px;">
          <strong>Диагностика системного блока клиента:</strong>
          <div class="row-gap">
            <button class="btn btn-sm btn-primary" data-rep-diag="visual">🔍 Осмотр лупой</button>
            <button class="btn btn-sm" data-rep-diag="power">⚡ Прозвонить БП/PWR</button>
          </div>
        </div>
        <ul style="margin:6px 0;padding-left:18px;font-size:12px;">
          <li>Пыль на кулере: ${visRow('Чисто ✓', 'ЗАБИТ ПЫЛЬЮ', rig.dusty)}</li>
          <li>Термопаста: ${visRow('Свежая ✓', 'ВЫСОХЛА', !rig.pasteApplied)}</li>
          <li>ОЗУ (RAM): ${visRow('В слоте ✓', rig.wrongRam ? 'НЕСОВМЕСТИМАЯ ПЛАНКА' : 'ОТОШЛА / ОКИСЛЕНА', rig.ramLoose || rig.wrongRam)}</li>
          <li>Кабель SATA: ${visRow('Подключён ✓', 'ОТОШЁЛ', rig.sataLoose)}</li>
          <li>Кабель 4-pin CPU: ${visRow('Подключён ✓', 'НЕ ПОДКЛЮЧЁН', rig.cpu4Loose)}</li>
          <li>Питание / PWR_SW: ${pwrRow('OK ✓', 'ОБРЫВ / НЕ ПОДКЛЮЧЕНО', rig.pwrSwLoose || rig.psuDead)}</li>
          <li>BIOS Boot Priority: ${biosRow()}</li>
        </ul>
        <div class="row-gap">
          <button class="btn btn-sm" data-rep-act="air">💨 Продуть воздухом (${state.consumables.air})</button>
          <button class="btn btn-sm" data-rep-act="paste">🧴 Нанести термопасту (${state.consumables.paste})</button>
          <button class="btn btn-sm" data-rep-act="ram">🪛 Переустановить / заменить RAM</button>
          <button class="btn btn-sm" data-rep-act="sata">Подключить SATA</button>
          <button class="btn btn-sm" data-rep-act="cpu4">Подключить 4-pin CPU</button>
          <button class="btn btn-sm" data-rep-act="pwr">Починить БП / PWR_SW</button>
          <button class="btn btn-sm" data-rep-act="bios">BIOS: Boot Priority → Drive</button>
        </div>
      </div>
      <details class="muted" style="margin-top:8px;">
        <summary style="cursor:pointer;">Подсказка мастера (открыть, если застрял)</summary>
        <div style="margin-top:4px;">${esc(c.hint)}</div>
      </details>
    `;

    $('bench-side').innerHTML = `
      <h3>Управление заказом</h3>
      <p class="muted">1) Нажми <strong>⏻ POWER ON</strong> или <strong>Осмотр лупой</strong> для диагностики.<br>2) Устрани найденную неисправность.<br>3) Повтори <strong>⏻ POWER ON</strong> для сдачи заказа.</p>
      ${c.leakEvent ? `
        <div class="card" style="border-color:var(--warn);background:rgba(255,159,28,0.08);">
          <strong>🕵️ ${esc(c.leakEvent.title)}</strong>
          <p class="muted">${esc(c.leakEvent.desc)}</p>
          <label style="font-size:13px;display:flex;gap:6px;align-items:center;cursor:pointer;">
            <input type="checkbox" id="chk-leak-file" ${rep.leaked ? 'checked' : ''} />
            Слить файл в андеграунд (+700 ₽, Белая −10, Чёрная +12, HEAT +10%)
          </label>
        </div>
      ` : ''}
      <button class="btn btn-danger btn-sm" id="btn-cancel-repair" type="button">Отказаться от ремонта (неустойка −600 ₽)</button>
    `;
  }

  function handleBenchPower() {
    // Ночной стелс при громком тесте POST!
    triggerNightStealthCheck(true);

    if (state.activeRepair) {
      const rc = St.getRunContent(state);
      const cases = rc.repairCases || Jobs.REPAIR_CASES;
      const c = cases.find(r => r.id === state.activeRepair.caseId) || Jobs.REPAIR_CASES.find(r => r.id === state.activeRepair.caseId);
      if (state.activeRepair.diagnosed) state.activeRepair.diagnosed.post = true;
      const res = Sim.checkRepairRig(state.activeRepair.rig, c);
      if (res.beep === '1_short') Audio.postOk();
      else if (res.beep === '3_short') Audio.postRamError();
      else Audio.error();

      logBench(res.msg);
      if (res.ok) {
        const leaked = !!state.activeRepair.leaked;
        const fin = St.finishRepairJob(state, true, leaked);
        switchScreen('phone');
        commit(fin.msg);
      } else {
        renderRepairBench();
      }
      return;
    }

    const res = Sim.runPost(state.pc);
    if (res.beep === '1_short') Audio.postOk();
    else if (res.beep === '3_short') Audio.postRamError();
    else if (res.beep === 'spark') Audio.spark();
    else Audio.error();

    logBench(res.msg);
    if (res.ok) {
      if (!state.pc._firstPostXp) {
        state.pc._firstPostXp = true;
        St.addXp(state, 80, { track: 'hw', masteryXp: 80, firstTimeKey: 'first_post' });
      }
      St.saveState(state);
      switchScreen('bios');
      showToast('POST пройден (1 писк)! Добро пожаловать в BIOS Setup.');
    } else {
      // Механика «Последнего шанса» от Дяди Славы при сгоревшей детали и пустом кошельке
      if (res.burnedPsu && state.money < 650) {
        St.pushMessage(state, 'Дядя Слава (ПОСЛЕДНИЙ ШАНС)', 'Слышал, у тебя сгорел БП, а на нуле? Зайди в Кошелёк — выдам кредит +1 500 ₽ под +30%!');
        showToast('БП сгорел! Дядя Слава написал в Мессенджер («Последний шанс»).');
      }
      commit();
    }
  }

  // ==================== 4. BIOS SETUP ====================
  function stopBiosTimer() {
    if (biosTimer) { clearInterval(biosTimer); biosTimer = null; }
  }

  function startBiosLoop() {
    stopBiosTimer();
    const temps = Sim.computeTemps(state.pc, 0.25, { perks: state.perks, mastery: state.mastery });
    biosTempC = temps.idleC;
    renderBios();

    biosTimer = setInterval(() => {
      const t = Sim.computeTemps(state.pc, 0.35, { perks: state.perks, mastery: state.mastery });
      if (t.noCoolerOrPaste) {
        // Без термопасты температура летит до 105°C за ~12 сек!
        biosTempC = Math.min(108, biosTempC + 6);
      } else {
        biosTempC = t.idleC + Math.round((Math.random() - 0.5) * 2);
      }
      state.pc.cpuTempC = biosTempC;

      if (biosTempC >= 105) {
        stopBiosTimer();
        state.pc.thermalShutdownCount += 1;
        Audio.spark();
        if (state.pc.thermalShutdownCount >= 2 && state.pc.installed.cpu) {
          state.pc.installed.cpu.broken = true;
          state.pc.installed.cpu.inspected = true;
          state.pc.postPassed = false;
          switchScreen('bench');
          commit('🔥 ПОВТОРНЫЙ ПЕРЕГРЕВ! Процессор СГОРЕЛ без термопасты!');
          return;
        }
        switchScreen('bench');
        commit('⚠ THERMAL SHUTDOWN (>105°C)! Нет термопасты или кулера! Повторный запуск сожжёт CPU!');
        return;
      }
      const temp = $('bios-temp');
      temp.textContent = biosTempC + '°C';
      temp.className = biosTempClass();
    }, 1000);
  }

  function biosTempClass() {
    return biosTempC >= 90 ? 'bios-temp-crit' : biosTempC >= 70 ? 'bios-temp-hot' : '';
  }

  function renderBios() {
    const pc = state.pc;
    const mb = pc.installed.mb ? Parts.getPartById(pc.installed.mb.partId) : null;
    const cpu = pc.installed.cpu ? Parts.getPartById(pc.installed.cpu.partId) : null;
    const stDef = pc.installed.storage ? Parts.getPartById(pc.installed.storage.partId) : null;
    const canOc = Sim.supportsOverclock(pc);
    const temps = Sim.computeTemps(pc, 0.85, { perks: state.perks, mastery: state.mastery });

    $('bios-body').innerHTML = `
      <div class="bios-row"><span>Motherboard</span><span>${mb ? mb.name : 'N/A'}</span></div>
      <div class="bios-row"><span>Processor (CPU)</span><span>${cpu ? cpu.name : 'N/A'} (${Sim.getPythonStepLimit(pc, state.perks, state.mastery)} Python steps)</span></div>
      <div class="bios-row"><span>Installed Memory (RAM)</span><span>${Sim.computeRamTotalGb(pc)} GB</span></div>
      <div class="bios-row"><span>Storage Device</span><span>${stDef ? stDef.name : 'NONE'} ${stDef && stDef.iface === 'SATA' && !pc.cables.sata ? '(SATA НЕ ПОДКЛЮЧЁН!)' : ''}</span></div>
      <div class="bios-row"><span>CPU Temperature (Live)</span><span><b id="bios-temp" class="${biosTempClass()}">${biosTempC}°C</b> ${!pc.pasteApplied ? '[НЕТ ТЕРМОПАСТЫ!]' : `(Под нагрузкой ~${temps.loadC}°C)`}</span></div>
      <div class="bios-row">
        <span>Boot Priority</span>
        <div class="row-gap">
          <button class="btn btn-sm ${pc.bootPriority === 'usb' ? 'btn-warn' : ''}" data-bios-boot="usb">USB / PXE</button>
          <button class="btn btn-sm ${pc.bootPriority === 'drive' ? 'btn-ok' : ''}" data-bios-boot="drive">Drive (SSD/HDD)</button>
        </div>
      </div>
      <div class="bios-row">
        <span>CPU Overclock (OC ${canOc ? 'ДОСТУПЕН' : 'нужны B450M + Ryzen'})</span>
        <div class="row-gap">
          ${[0, 10, 20, 30].map(v => `
            <button class="btn btn-sm ${pc.ocPercent === v ? 'btn-primary' : ''}" data-bios-oc="${v}" ${canOc || v === 0 ? '' : 'disabled'}>+${v}%</button>
          `).join('')}
        </div>
      </div>
      <div class="row-gap" style="margin-top:16px;justify-content:space-between;">
        <button class="btn btn-warn" id="btn-bios-exit" type="button">ESC · Выключить (Верстак)</button>
        <button class="btn btn-ok" id="btn-bios-boot" type="button">F10 · Save &amp; Boot CYBER-OS →</button>
      </div>
    `;
  }

  // ==================== 5. CYBER-OS + TASK MANAGER + UPLINK ====================
  function stopPcLeakTimer() {
    if (pcLeakTimer) { clearInterval(pcLeakTimer); pcLeakTimer = null; }
  }

  function startPcLoop() {
    stopPcLeakTimer();
    const uplinkProc = state.pcProcesses.find(p => p.id === 'uplink_app');
    if (uplinkProc) uplinkProc.running = true;

    // При первом запуске CYBER-OS: победа Недели 1 + контакт «Призрака»
    if (!state.ghostContacted) {
      state.ghostContacted = true;
      state.victoryWeek1 = true;
      St.pushMessage(state, 'ПРИЗРАК // СОПРОТИВЛЕНИЕ', 'Связь установлена! Твой ПК прошёл POST и вышел в сеть. Добро пожаловать в UPLINK — контракты BioSynth ждут.');
      const box = $('uplink-console');
      if (box && !box.textContent.trim()) {
        box.innerHTML = '<div class="log-ok">[CYBER-OS] Первый запуск успешен! Сигнал «Призрака» перехвачен.</div>' +
          '<div class="log-warn">[ПРИЗРАК] Проложи прокси через InterNIC на карте, нажми ПОДКЛЮЧИТЬСЯ и взломай ШЛЮЗ-01!</div>';
      }
    }

    // Периодическая проверка утечек памяти (GDD §5.4: +0.2 ГБ / 3 сек до kill -9!)
    pcLeakTimer = setInterval(() => {
      if (state.screen !== 'pc') return;
      let leak = state.pcProcesses.find(p => p.id === 'mem_leak');
      if (leak && leak.running) {
        leak.ramGb = Math.round((leak.ramGb + 0.2) * 10) / 10;
      } else if (Math.random() < 0.08) {
        // Перк hw_opt: авто-защита от 1 утечки памяти
        if (St.hasPerk(state, 'hw_opt') && !state.hwOptLeakShieldUsed) {
          state.hwOptLeakShieldUsed = true;
          showToast('🛡 Оптимизатор ядра перехватил и погасил утечку памяти!');
          St.saveState(state);
          return;
        }
        if (!leak) {
          state.pcProcesses.push({
            id: 'mem_leak',
            name: '⚠ auto_update_leak (Утечка RAM!)',
            ramGb: 0.4,
            cpuPct: 35,
            running: true,
            essential: false,
            isLeak: true
          });
        } else {
          leak.ramGb = 0.4;
          leak.running = true;
        }
        showToast('⚠ Утечка памяти в Диспетчере задач! Убей процесс кнопкой kill -9!');
      }
      renderPc();
    }, 3000);

    renderPc();
  }

  function renderPc() {
    const tm = Sim.computeTaskManager(state.pc, state.pcProcesses, state.perks, state.mastery);
    state.pc.ramTotalGb = tm.ramTotalGb;
    state.pc.ramUsedGb = tm.ramUsedGb;
    state.pc.cpuTempC = tm.cpuTempC;

    const cpu = state.pc.installed.cpu ? Parts.getPartById(state.pc.installed.cpu.partId) : null;
    $('pc-hw-summary').textContent = `${cpu ? cpu.name : 'CPU'} · ${tm.ramTotalGb} ГБ RAM · ${tm.isSsd ? 'SSD' : 'HDD'} · OC +${state.pc.ocPercent}%`;

    // Task Manager UI
    $('tm-ram-text').textContent = `${tm.ramUsedGb.toFixed(1)} / ${tm.ramTotalGb.toFixed(1)} ГБ (${tm.ramPct}%)`;
    const ramFill = $('tm-ram-fill');
    ramFill.style.width = Math.min(100, tm.ramPct) + '%';
    ramFill.className = 'bar-fill ' + (tm.oom ? 'bar-danger' : tm.swap ? 'bar-warn' : 'bar-ok');

    $('tm-cpu-text').textContent = `${tm.cpuPct}%`;
    const cpuFill = $('tm-cpu-fill');
    cpuFill.style.width = Math.min(100, tm.cpuPct) + '%';
    cpuFill.className = 'bar-fill ' + (tm.cpuPct > 85 ? 'bar-danger' : '');

    $('tm-temp-text').textContent = `${tm.cpuTempC}°C${tm.ocUnstable ? ' (OC РИСК!)' : ''}`;
    const badge = $('tm-status-badge');
    badge.textContent = tm.oom ? 'BSOD / OOM!' : tm.swap ? `СВОП (−${Math.round(tm.speedPenalty * 100)}%)` : 'OK';
    badge.className = 'pill ' + (tm.oom ? 'pill-bad' : tm.swap ? '' : 'pill-good');

    $('tm-proc-list').innerHTML = state.pcProcesses.map(p => `
      <div class="proc-item ${p.isLeak && p.running ? 'leak' : ''}">
        <div>
          <strong>${p.name}</strong><br>
          <span class="muted">${(p.id === 'kernel' && St.hasPerk(state, 'hw_opt') ? 0.95 : p.ramGb).toFixed(2).replace(/\.00$/, '.0')} ГБ · CPU ${p.cpuPct}%</span>
        </div>
        ${p.essential
          ? '<span class="muted">SYS</span>'
          : p.running
            ? `<button class="btn btn-sm btn-danger" data-kill-proc="${p.id}">kill -9</button>`
            : `<button class="btn btn-sm" data-start-proc="${p.id}">Запуск</button>`}
      </div>
    `).join('');

    // Tabs
    $('pc-tab-uplink').hidden = activePcTab !== 'uplink';
    $('pc-tab-term').hidden = activePcTab !== 'term';
    $('pc-tab-browser').hidden = activePcTab !== 'browser';
    document.querySelectorAll('.pc-tab').forEach(b => b.classList.toggle('active', b.dataset.pctab === activePcTab));

    // Uplink status & contracts
    const netSt = uplinkCtrl.getStatus();
    $('uplink-trace-badge').textContent = `TRACE: ${netSt.trace}%`;
    $('uplink-trace-badge').className = 'pill ' + (netSt.trace >= 70 ? 'pill-bad' : '');
    $('btn-uplink-connect').textContent = netSt.connected ? 'ОТКЛЮЧИТЬСЯ' : 'ПОДКЛЮЧИТЬСЯ';
    $('btn-wipe-v1').hidden = !state.uplink.logsDirty;
    $('btn-wipe-v2').hidden = !state.uplink.logsDirty;
    $('uplink-credits-pill').textContent = `${state.uplink.credits} ¢`;

    const c = uplinkCtrl.getContract(state.uplink.activeContract);
    $('uplink-mission-title').textContent = `${c.title} [${c.topic}]`;
    $('uplink-steps-limit').textContent = `Лимит CPU: ${Sim.getPythonStepLimit(state.pc, state.perks, state.mastery)} шагов`;
    $('uplink-mission-brief').textContent = c.brief;
    const codeArea = $('uplink-code');
    if (codeArea.dataset.cid !== c.id) {
      codeArea.value = c.starter;
      codeArea.dataset.cid = c.id;
    }

    $('uplink-contracts-list').hidden = activeUplinkSubTab !== 'contracts';
    $('uplink-soft-list').hidden = activeUplinkSubTab !== 'soft';
    $('utab-contracts').classList.toggle('active', activeUplinkSubTab === 'contracts');
    $('utab-soft').classList.toggle('active', activeUplinkSubTab === 'soft');

    const contractsList = uplinkCtrl.getContractsList ? uplinkCtrl.getContractsList(state) : Net.UPLINK_CONTRACTS;
    $('uplink-contracts-list').innerHTML = contractsList.map(ct => {
      const done = state.uplink.completed.includes(ct.id);
      const act = ct.id === state.uplink.activeContract;
      return `
        <div class="card" style="padding:7px;margin-bottom:6px;border-color:${act ? 'var(--accent)' : 'var(--border)'};">
          <div class="row-between">
            <strong>${esc(ct.title)}</strong>
            <span class="pill ${done ? 'pill-good' : ''}">${done ? '✓ Сдан' : ct.reward + ' ¢'}</span>
          </div>
          <div class="muted">${esc(ct.topic)}</div>
          <button class="btn btn-sm" style="margin-top:4px;" data-select-contract="${ct.id}" ${act ? 'disabled' : ''}>${act ? 'Выбран' : 'Выбрать'}</button>
        </div>
      `;
    }).join('');

    $('uplink-soft-list').innerHTML = Net.BLACK_MARKET_SOFTWARE.map(sw => {
      const owned = state.uplink.upgrades.includes(sw.id);
      const cost = state.rep.black >= 75 ? Math.round(sw.cost * 0.8) : sw.cost;
      return `
        <div class="card" style="padding:7px;margin-bottom:6px;">
          <div class="row-between"><strong>${sw.title}</strong><span class="pill">${owned ? '✓ Куплено' : cost + ' ¢'}</span></div>
          <div class="muted" style="margin:3px 0 5px;">${sw.desc}</div>
          ${!owned ? `<button class="btn btn-sm btn-primary" data-buy-soft="${sw.id}" ${state.uplink.credits < cost ? 'disabled' : ''}>Купить ${cost} ¢</button>` : ''}
        </div>
      `;
    }).join('');

    $('pc-browser-docs').innerHTML = (ProcGen ? ProcGen.STUDY_GUIDE : []).map(sec => `
      <div class="card" style="margin-bottom:8px;">
        <h4 style="margin:0 0 6px;">${esc(sec.title)}</h4>
        <ul style="margin:0;padding-left:18px;font-size:13px;">${sec.items.map(it => `<li style="margin-bottom:3px;">${esc(it)}</li>`).join('')}</ul>
      </div>
    `).join('');

    for (const node of Net.UPLINK_NODES) {
      if (node.type === 'home') continue;
      const button = $('node-' + node.id);
      button.disabled = netSt.connected;
      button.setAttribute('aria-pressed', node.contractId
        ? node.contractId === c.id : state.uplink.route.includes(node.id));
      button.classList.toggle('done', state.uplink.completed.includes(node.contractId));
    }
    uplinkCtrl.drawMap(!document.body.classList.contains('still'));
  }

  // ==================== NIGHT STEALTH (BOSS KEY) ====================
  function triggerNightStealthCheck(isPostTest) {
    if (stealthActive) return;
    const roll = St.rollNightStealth(state, isPostTest);
    if (!roll.triggered) return;

    stealthActive = true;
    const modal = $('modal-stealth');
    modal.hidden = false;
    $('global-hud').inert = $('pov-stage').inert = true;
    $('btn-boss-key').focus();
    Audio.footsteps();

    const start = performance.now();
    stealthDeadline = start + roll.windowMs;

    function frame(now) {
      if (!stealthActive) return;
      const left = Math.max(0, stealthDeadline - now);
      const pct = (left / roll.windowMs) * 100;
      const fill = $('stealth-timer-fill');
      if (fill) fill.style.width = pct + '%';
      if (left <= 0) {
        resolveStealth(true);
        return;
      }
      stealthAnimId = requestAnimationFrame(frame);
    }
    stealthAnimId = requestAnimationFrame(frame);
  }

  function resolveStealth(caught) {
    if (!stealthActive) return;
    stealthActive = false;
    if (stealthAnimId) cancelAnimationFrame(stealthAnimId);
    $('modal-stealth').hidden = true;
    const res = St.resolveNightStealth(state, caught);
    if (caught) Audio.error();
    else Audio.success();
    commit(res.msg);
  }

  // ==================== RENDER ALL ====================
  function renderAll() {
    renderHud();
    if (state.screen === 'phone' && state.modeSelected) renderPhone();
    else if (state.screen === 'bench') renderBench();
    else if (state.screen === 'bios') renderBios();
    else if (state.screen === 'pc') renderPc();
    exportGA();
  }

  function setMotion(enabled) {
    document.body.classList.toggle('still', !enabled);
    $('btn-motion').setAttribute('aria-pressed', enabled);
    $('btn-motion').title = enabled ? 'Отключить анимацию' : 'Включить анимацию';
  }

  function renderTraitPicker() {
    const box = $('trait-picker');
    $('trait-name').textContent = Jobs.getTraitById(selectedTrait).name;
    box.innerHTML = Jobs.TRAITS.map(t => `
      <button type="button" class="trait-card ${selectedTrait === t.id ? 'active' : ''}" data-trait="${t.id}" aria-pressed="${selectedTrait === t.id}">
        <strong>${t.name}</strong>
        <span class="trait-plus">+ ${t.plus}</span>
        <span class="trait-minus">− ${t.minus}</span>
      </button>
    `).join('');
  }

  // ==================== EVENT DELEGATION ====================
  function wireEvents() {
    renderTraitPicker();
    $('btn-traits').addEventListener('click', () => {
      $('trait-dialog').showModal();
      document.querySelector('.trait-card.active').focus();
    });
    $('trait-picker').addEventListener('click', e => {
      const card = e.target.closest('[data-trait]');
      if (!card) return;
      selectedTrait = card.dataset.trait;
      Audio.click();
      $('trait-dialog').close();
      renderTraitPicker();
    });

    // Mode selector
    $('btn-mode-standard').addEventListener('click', () => {
      state = St.resetState('standard', selectedTrait);
      Audio.click();
      switchScreen('phone');
    });
    $('btn-mode-hardcore').addEventListener('click', () => {
      state = St.resetState('hardcore', selectedTrait);
      Audio.click();
      switchScreen('phone');
    });

    // Global nav
    $('toast-bar').querySelector('button').addEventListener('click', () => { $('toast-bar').hidden = true; });
    $('nav-phone').addEventListener('click', () => {
      activePhoneApp = 'diary';
      switchScreen('phone');
    });
    $('nav-school').addEventListener('click', () => switchScreen('school'));
    $('nav-bench').addEventListener('click', () => switchScreen('bench'));
    $('nav-bios').addEventListener('click', () => switchScreen('bios'));
    $('nav-pc').addEventListener('click', () => switchScreen('pc'));
    $('btn-mute').addEventListener('click', () => {
      Audio.setMuted(!Audio.isMuted());
      $('btn-mute').setAttribute('aria-pressed', !Audio.isMuted());
      $('btn-mute').title = Audio.isMuted() ? 'Включить звук' : 'Отключить звук';
    });
    $('btn-reset').addEventListener('click', () => {
      if (!window.confirm('Начать новую игру? Текущее прохождение будет удалено.')) return;
      newGame();
    });

    function newGame() {
      uplinkCtrl.disconnect(true);
      activePhoneApp = 'diary';
      activePcTab = 'uplink';
      activeMarketTab = 'technobyte';
      activeBenchTool = 'screwdriver';
      activeUplinkSubTab = 'contracts';
      $('netterm-out').textContent = 'NetTerm Lite · Введи help для списка команд.\n';
      $('uplink-console').textContent = '';
      delete $('uplink-code').dataset.cid;
      state = St.resetState(null);
      switchScreen('phone');
    }

    // Game Over modal
    $('btn-go-rollback').addEventListener('click', () => {
      const res = St.rollbackToMorning(state);
      if (res.ok) {
        activePhoneApp = 'diary';
        switchScreen(state.screen);
      }
      commit(res.msg);
    });
    $('btn-go-restart').addEventListener('click', newGame);
    $('btn-beta-sandbox').addEventListener('click', () => {
      state.betaEnded = false;
      Audio.click();
      commit('Режим песочницы в Воскресенье: можно доделать ремонты и контракты UPLINK.');
    });
    $('btn-beta-restart').addEventListener('click', newGame);

    // Stealth Boss Key
    $('btn-boss-key').addEventListener('click', () => resolveStealth(false));
    window.addEventListener('keydown', (e) => {
      if (stealthActive && (e.code === 'Space' || e.key === ' ')) {
        e.preventDefault();
        resolveStealth(false);
      }
    });

    // Phone app tabs
    document.querySelectorAll('.app-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        activePhoneApp = btn.dataset.app;
        Audio.click();
        renderPhone();
      });
    });

    // NetTerm Lite (Phone) & CYBER-OS Terminal (PC)
    bindTerminal(phoneShell, 'netterm-out', 'netterm-in', 'netterm-send');
    bindTerminal(pcShell, 'pcterm-out', 'pcterm-in', 'pcterm-send');

    // Phone delegated radio changes (for Homework unique mini-quiz)
    $('view-phone').addEventListener('change', (e) => {
      if (e.target.dataset.hwQ !== undefined && activeHwQuiz) {
        activeHwQuiz.answers[e.target.dataset.hwQ] = e.target.value;
      }
    });

    // Phone delegated clicks
    $('view-phone').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;

      if (btn.dataset.act === 'go-school' || btn.dataset.act === 'retake-school') {
        switchScreen('school', btn.dataset.act === 'retake-school');
      } else if (btn.dataset.act === 'go-bench') {
        switchScreen('bench');
      } else if (btn.dataset.act === 'go-pc') {
        switchScreen('pc');
      } else if (btn.dataset.act === 'lab-help') {
        const res = St.doLabHelp(state);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.act === 'rest') {
        const res = St.doRestActivity(state);
        Audio.click();
        commit(res.msg);
      } else if (btn.dataset.act === 'study') {
        const res = St.doStudyPrep(state);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.act === 'chores') {
        const res = St.doHouseChores(state);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.act === 'finish-beta') {
        const res = St.finishBetaWeek(state);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.evChoice !== undefined) {
        const res = St.resolveDailyEvent(state, Number(btn.dataset.evChoice));
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.act === 'sleep') {
        const res = St.sleepUntilMorning(state);
        Audio.click();
        if (res.betaEnded) {
          commit('Первая неделя завершена!');
        } else {
          commit(res.ok ? `Доброе утро! Сон: ${res.sleepHours} ч (+${res.sleepGain}).${res.overslept ? ' Проспал урок (-1ч)!' : ''}${res.plagiarismCaught ? ' ⚠ Антиплагиат выявил списывание!' : ''}` : 'Game Over!');
        }
      } else if (btn.dataset.eat) {
        const res = St.eatMeal(state, btn.dataset.eat);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.act === 'repay-debt') {
        const res = St.repayDebt(state);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.act === 'slava-loan') {
        const res = St.takeSlavaLoan(state, 1500, state.money < 200);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.hw) {
        if (btn.dataset.style === 'unique') {
          activeHwQuiz = { hwId: btn.dataset.hw, answers: {} };
          Audio.click();
          renderPhoneMessenger();
        } else {
          const res = St.doHomeworkJob(state, btn.dataset.hw, btn.dataset.style);
          if (res.ok) Audio.success(); else Audio.error();
          triggerNightStealthCheck(false);
          commit(res.msg);
        }
      } else if (btn.dataset.hwCancel) {
        activeHwQuiz = null;
        renderPhoneMessenger();
      } else if (btn.dataset.hwSubmit) {
        const hwId = btn.dataset.hwSubmit;
        const pool = St.getRunContent(state).homeworkPool || Jobs.HOMEWORK_POOL;
        const hw = pool.find(h => h.id === hwId);
        let qScore = 2;
        if (hw && Array.isArray(hw.quiz) && activeHwQuiz) {
          qScore = hw.quiz.reduce((acc, q, i) => acc + (activeHwQuiz.answers[i] === q.correct ? 1 : 0), 0);
        }
        activeHwQuiz = null;
        const res = St.doHomeworkJob(state, hwId, 'unique', qScore);
        if (res.ok) Audio.success(); else Audio.error();
        triggerNightStealthCheck(false);
        commit(`${res.msg} (Мини-задача: ${qScore}/2)`);
      } else if (btn.dataset.repair) {
        const res = St.startRepairJob(state, btn.dataset.repair);
        if (res.ok) { switchScreen('bench'); showToast(`Взят ремонт: ${res.repairCase.title}`); }
        else { Audio.error(); showToast(res.msg); }
      } else if (btn.dataset.mtab) {
        activeMarketTab = btn.dataset.mtab;
        Audio.click();
        renderPhoneMarket();
      } else if (btn.dataset.mcat) {
        activeMarketCat = btn.dataset.mcat;
        Audio.click();
        renderPhoneMarket();
      } else if (btn.dataset.buyRadio) {
        const res = St.buyRadioLot(state, btn.dataset.buyRadio);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.buyTb) {
        const res = St.buyTechnoItem(state, btn.dataset.buyTb);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.fleaInspect) {
        const res = St.inspectFleaLot(state, btn.dataset.fleaInspect);
        if (res.ok) Audio.click(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.fleaHaggle) {
        const res = St.haggleFleaLot(state, btn.dataset.fleaHaggle);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.fleaBuy) {
        const res = St.buyFleaLot(state, btn.dataset.fleaBuy);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.act === 'buy-mystery') {
        const res = St.buyMysteryBox(state);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.buyPerk) {
        const res = St.buyPerk(state, btn.dataset.buyPerk);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.act === 'respec-perks') {
        const res = St.respecPerks(state);
        if (res.ok) Audio.click(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.repairPart) {
        const res = St.repairBrokenPart(state, btn.dataset.repairPart);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.resell) {
        const res = St.resellInventoryItem(state, btn.dataset.resell);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      }
    });

    // School delegated events
    $('view-school').addEventListener('change', (e) => {
      if (e.target.dataset.q) {
        schoolAnswers[e.target.dataset.q] = e.target.value;
      }
    });
    $('view-school').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.id === 'btn-cheat-sheet') {
        if (teacherWatching) {
          St.adjustStats(state, { alert: +20, stress: +12 });
          schoolMistakes += 1;
          Audio.error();
          showToast('Марья Ивановна заметила шпаргалку. ALERT +20%. Дождись, пока она отвернётся.');
          St.checkGameOver(state);
          renderHud();
        } else {
          schoolCheatUsed = true;
          Audio.click();
          renderSchoolLesson();
        }
      } else if (btn.dataset.xrayBuild) {
        const L = getCurrentLesson();
        const b = L.builds.find(x => x.id === btn.dataset.xrayBuild);
        const it = b && b.items.find(x => x.key === btn.dataset.xrayKey);
        if (it && it.faulty) {
          schoolXrayFound.add(b.id);
          Audio.success();
          showToast('✓ Верно! ' + it.reason);
        } else {
          schoolMistakes += 1;
          Audio.error();
          showToast('✗ Этот узел совместим. Ищи реальный конфликт!');
        }
        renderSchoolLesson();
      } else if (btn.dataset.killSchool) {
        const id = btn.dataset.killSchool;
        if (schoolMemKilled.has(id)) schoolMemKilled.delete(id);
        else schoolMemKilled.add(id);
        Audio.click();
        renderSchoolLesson();
      } else if (btn.id === 'btn-school-submit') {
        submitSchoolLesson(false);
      } else if (btn.id === 'btn-review-continue') {
        const goPacket = pendingLessonReview && pendingLessonReview.goPacket;
        pendingLessonReview = null;
        if (goPacket) renderPacket();
        else {
          activePhoneApp = 'diary';
          switchScreen('phone');
        }
      } else if (btn.id === 'btn-finish-prologue') {
        activePhoneApp = 'diary';
        switchScreen('phone');
      }
    });

    // Workbench tools & actions
    document.querySelectorAll('.tool-btn').forEach(b => {
      b.addEventListener('click', () => {
        activeBenchTool = b.dataset.tool;
        Audio.click();
        renderBench();
      });
    });
    $('btn-bench-power').addEventListener('click', handleBenchPower);

    $('view-bench').addEventListener('change', (e) => {
      if (e.target.id === 'chk-leak-file' && state.activeRepair) {
        state.activeRepair.leaked = !!e.target.checked;
      }
    });

    $('view-bench').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;

      if (btn.id === 'open-market') {
        activePhoneApp = 'market';
        switchScreen('phone');
        return;
      }

      // Neighbor repair actions
      if (btn.id === 'btn-cancel-repair') {
        const fin = St.finishRepairJob(state, false, false);
        switchScreen('phone');
        commit(fin.msg);
        return;
      }
      if (btn.dataset.repDiag && state.activeRepair) {
        const diag = state.activeRepair.diagnosed || (state.activeRepair.diagnosed = { visual: false, power: false, post: false });
        if (btn.dataset.repDiag === 'visual') {
          diag.visual = true;
          logBench('Осмотр лупой завершён: состояние кулера, пасты, RAM и кабелей раскрыто.');
        } else if (btn.dataset.repDiag === 'power') {
          diag.power = true;
          logBench('Цепь питания и кнопка PWR_SW проверены.');
        }
        Audio.click();
        commit();
        return;
      }
      if (btn.dataset.repAct && state.activeRepair) {
        const rig = state.activeRepair.rig;
        const act = btn.dataset.repAct;
        const hasSteady = St.hasPerk(state, 'hw_steady');
        if (act === 'air') {
          if (state.consumables.air <= 0) { showToast('Нет баллона сжатого воздуха! Купи в ТехноБайте.'); return; }
          const saved = hasSteady && Math.random() < 0.5;
          if (!saved) state.consumables.air -= 1;
          rig.dusty = false;
          logBench('Кулер продут сжатым воздухом (−15°C).' + (saved ? ' [Твёрдая рука: заряд сохранён!]' : ''));
        } else if (act === 'paste') {
          if (state.consumables.paste <= 0) { showToast('Нет термопасты! Купи в ТехноБайте.'); return; }
          const saved = hasSteady && Math.random() < 0.5;
          if (!saved) state.consumables.paste -= 1;
          rig.pasteApplied = true;
          logBench('Нанесена свежая термопаста КТП-8.' + (saved ? ' [Твёрдая рука: заряд сохранён!]' : ''));
        } else if (act === 'ram') {
          rig.ramLoose = false;
          rig.wrongRam = false;
          logBench('Планка RAM проверена и заменена/переустановлена в слот.');
        } else if (act === 'sata') {
          rig.sataLoose = false;
          logBench('Кабель SATA переподключён к диску и плате.');
        } else if (act === 'cpu4') {
          rig.cpu4Loose = false;
          logBench('Кабель 4/8-pin CPU подключён к материнской плате.');
        } else if (act === 'pwr') {
          rig.pwrSwLoose = false;
          rig.psuDead = false;
          logBench('БП прозвонён, разъём PWR_SW подключён правильно.');
        } else if (act === 'bios') {
          rig.bootPriority = 'drive';
          logBench('В BIOS клиента выставлен Boot Priority: Drive.');
        }
        Audio.click();
        commit();
        return;
      }

      // Own PC cables
      if (btn.dataset.cable) {
        const k = btn.dataset.cable;
        state.pc.cables[k] = !state.pc.cables[k];
        state.pc.postPassed = false;
        Audio.click();
        logBench(`Кабель ${k}: ${state.pc.cables[k] ? 'ПОДКЛЮЧЁН' : 'ОТКЛЮЧЁН'}.`);
        commit();
        return;
      }

      // Own PC RAM remove
      if (btn.dataset.ramIdx !== undefined) {
        const idx = Number(btn.dataset.ramIdx);
        const removed = state.pc.installed.ram.splice(idx, 1)[0];
        if (removed) state.inventory.push(removed);
        state.pc.postPassed = false;
        Audio.click();
        logBench('Планка RAM снята в инвентарь.');
        commit();
        return;
      }

      // Own PC slot action (remove / paste / inspect)
      if (btn.dataset.slotAct) {
        const slot = btn.dataset.slotAct;
        const item = state.pc.installed[slot];
        if (!item) return;

        if (activeBenchTool === 'paste' && (slot === 'cpu' || slot === 'cooler')) {
          if (state.consumables.paste <= 0) {
            showToast('Нет термопасты! Купи КТП-8 (250 ₽) в ТехноБайте.');
            return;
          }
          state.consumables.paste -= 1;
          state.pc.pasteApplied = true;
          Audio.success();
          logBench('Термопаста КТП-8 нанесена на крышку CPU!');
          commit();
          return;
        }
        if (activeBenchTool === 'loupe' || activeBenchTool === 'multimeter') {
          if (activeBenchTool === 'multimeter' && !state.consumables.multimeter) {
            showToast('Сначала купи Мультиметр DT-830 (600 ₽) в ТехноБайте!');
            return;
          }
          item.inspected = true;
          Audio.click();
          logBench(item.broken ? '⚠ ДИАГНОСТИКА: деталь НЕИСПРАВНА! Сними её отвёрткой.' : '✓ ДИАГНОСТИКА: деталь полностью исправна.');
          commit();
          return;
        }
        // Screwdriver: remove to inventory
        state.pc.installed[slot] = null;
        if (slot === 'cpu') state.pc.pasteApplied = false;
        state.inventory.push(item);
        state.pc.postPassed = false;
        Audio.click();
        logBench(`Деталь из слота ${slot} снята в инвентарь.`);
        commit();
        return;
      }

      // Install or inspect item from inventory
      if (btn.dataset.installUid) {
        const idx = state.inventory.findIndex(i => i.uid === btn.dataset.installUid);
        if (idx === -1) return;
        const item = state.inventory[idx];
        const def = Parts.getPartById(item.partId);

        if (activeBenchTool === 'loupe' || activeBenchTool === 'multimeter') {
          if (activeBenchTool === 'multimeter' && !state.consumables.multimeter) {
            showToast('Купи Мультиметр DT-830 (600 ₽) в ТехноБайте!');
            return;
          }
          item.inspected = true;
          Audio.click();
          logBench(`${def.name}: ${item.broken ? '⚠ ОБНАРУЖЕН БРАК (' + (def.defectDesc || 'дефект') + ')' : '✓ Деталь исправна!'}`);
          commit();
          return;
        }

        const compat = Sim.checkCompatibility(state.pc, item);
        if (!compat.ok) {
          Audio.error();
          logBench('⛔ ' + compat.reason);
          showToast(compat.reason);
          return;
        }

        // Риск погнуть ножки при стрессе >= 85 (без перка «Твёрдая рука» и без «Хладнокровия»)
        const mods = St.getActiveModifiers(state);
        if (mods.onEdge && !St.hasPerk(state, 'hw_steady') && def.category === 'cpu' && Math.random() < 0.15) {
          item.broken = true;
          item.inspected = true;
          Audio.error();
          logBench('⚠ РУКИ ДРОГНУЛИ (Стресс ≥ 85)! Погнута ножка процессора — деталь повреждена!');
          commit('Стресс ≥ 85: погнута ножка CPU!');
          return;
        }

        if (def.category === 'ram') {
          state.pc.installed.ram.push(item);
        } else {
          if (state.pc.installed[def.category]) {
            state.inventory.push(state.pc.installed[def.category]);
          }
          state.pc.installed[def.category] = item;
        }
        state.inventory.splice(idx, 1);
        state.pc.postPassed = false;
        state.pc.ramTotalGb = Sim.computeRamTotalGb(state.pc);
        Audio.click();
        logBench(`Установлено: ${def.name}.`);
        commit();
      }
    });

    // BIOS events
    window.addEventListener('keydown', e => {
      if (state.screen !== 'bios' || stealthActive || state.gameOver || !state.modeSelected) return;
      if (e.key === 'F10' || e.key === 'Escape') {
        e.preventDefault();
        $(e.key === 'F10' ? 'btn-bios-boot' : 'btn-bios-exit').click();
      }
    });
    $('view-bios').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      if (btn.dataset.biosBoot) {
        state.pc.bootPriority = btn.dataset.biosBoot;
        Audio.click();
        renderBios();
      } else if (btn.dataset.biosOc !== undefined) {
        state.pc.ocPercent = Number(btn.dataset.biosOc);
        Audio.click();
        renderBios();
      } else if (btn.id === 'btn-bios-exit') {
        switchScreen('bench');
      } else if (btn.id === 'btn-bios-boot') {
        const res = Sim.checkBoot(state.pc);
        if (!res.ok) {
          Audio.error();
          showToast(res.msg);
          return;
        }
        Audio.success();
        switchScreen('pc');
        commit();
      }
    });

    // CYBER-OS & Uplink events
    document.querySelectorAll('.pc-tab').forEach(b => {
      b.addEventListener('click', () => {
        activePcTab = b.dataset.pctab;
        const brProc = state.pcProcesses.find(p => p.id === 'browser');
        if (brProc && activePcTab === 'browser') brProc.running = true;
        Audio.click();
        renderPc();
      });
    });
    $('btn-pc-shutdown').addEventListener('click', () => {
      uplinkCtrl.disconnect(true);
      switchScreen('phone');
    });
    // Подписи узлов остаются читаемыми на узком экране и доступны с клавиатуры.
    for (const node of Net.UPLINK_NODES) {
      const home = node.type === 'home';
      const label = document.createElement(home ? 'span' : 'button');
      label.id = 'node-' + node.id;
      label.className = 'map-node ' + node.type;
      label.style.left = node.x * 100 + '%';
      label.style.top = node.y * 100 + '%';
      label.textContent = node.short;
      label.title = node.label;
      if (!home) label.addEventListener('click', () => uplinkCtrl.selectNode(node.id));
      $('map-nodes').append(label);
    }
    $('btn-uplink-connect').addEventListener('click', () => {
      if (uplinkCtrl.getStatus().connected) uplinkCtrl.disconnect(false);
      else uplinkCtrl.connect();
    });
    $('btn-wipe-v1').addEventListener('click', () => uplinkCtrl.wipeInternicLogs('deleter'));
    $('btn-wipe-v2').addEventListener('click', () => uplinkCtrl.wipeInternicLogs('modifier'));
    $('btn-uplink-run').addEventListener('click', () => uplinkCtrl.runExploit($('uplink-code').value, false));
    $('btn-uplink-dry').addEventListener('click', () => uplinkCtrl.dryRun($('uplink-code').value));
    $('btn-uplink-brute').addEventListener('click', () => uplinkCtrl.runExploit($('uplink-code').value, true));
    $('btn-uplink-hint').addEventListener('click', () => {
      const c = uplinkCtrl.getContract(state.uplink.activeContract);
      showToast('Подсказка: ' + c.hint);
    });
    $('btn-uplink-tpl').addEventListener('click', () => {
      const c = uplinkCtrl.getContract(state.uplink.activeContract);
      $('uplink-code').value = c.starter;
    });
    $('utab-contracts').addEventListener('click', () => { activeUplinkSubTab = 'contracts'; renderPc(); });
    $('utab-soft').addEventListener('click', () => { activeUplinkSubTab = 'soft'; renderPc(); });

    $('view-pc').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      if (btn.dataset.killProc) {
        const p = state.pcProcesses.find(x => x.id === btn.dataset.killProc);
        if (p && !p.essential) {
          p.running = false;
          if (p.id === 'uplink_app') uplinkCtrl.disconnect(true);
          Audio.click();
          commit(`Процесс ${p.name} завершён (kill -9).`);
        }
      } else if (btn.dataset.startProc) {
        const p = state.pcProcesses.find(x => x.id === btn.dataset.startProc);
        if (p) {
          p.running = true;
          Audio.click();
          commit();
        }
      } else if (btn.dataset.selectContract) {
        state.uplink.activeContract = btn.dataset.selectContract;
        Audio.click();
        renderPc();
      } else if (btn.dataset.buySoft) {
        uplinkCtrl.buySoftware(btn.dataset.buySoft);
      }
    });
  }

  // ==================== INIT ====================
  function init() {
    wireEvents();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    setMotion(!motion.matches);
    motion.addEventListener('change', () => setMotion(!motion.matches));
    $('btn-motion').addEventListener('click', () => setMotion(document.body.classList.contains('still')));
    $('netterm-out').textContent = 'NetTerm Lite v0.5 (512 МБ RAM) · POSIX Shell\nВведи "help", "man ping" или "corps". Поддерживаются флаги, пайпы (|), Tab и история (↑/↓).\n';
    if ($('pcterm-out')) {
      $('pcterm-out').textContent = 'CYBER-OS Bash · Полный доступ к процессам и сетевым утилитам\nВведи "help", "man nmap" или "ps aux". Поддерживаются пайпы (|), Tab и история (↑/↓).\n';
    }
    switchScreen(state.screen || 'phone');
  }

  init();
})();
