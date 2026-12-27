/*
 * main.js — роутер 5 POV-экранов и UI-контроллер «НОЧНОЙ КОД // UPLINK v0.2»
 * Связывает: Смартфон, Школа-ОС 98 (4 урока + шпора), Верстак (свой ПК + 5 ремонтов),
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

  const $ = (id) => document.getElementById(id);

  let state = St.loadState();
  let activePhoneApp = 'diary';
  let activeMarketTab = 'technobyte';
  let activeBenchTool = 'screwdriver';
  let activePcTab = 'uplink';
  let activeUplinkSubTab = 'contracts';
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
  let schoolPrologueShown = false;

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
    bar.textContent = msg;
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
  function switchScreen(screen) {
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
    document.body.dataset.screen = screen;

    const views = ['phone', 'school', 'bench', 'bios', 'pc'];
    for (const v of views) {
      const el = $('view-' + v);
      if (el) el.hidden = (v !== screen);
      const nav = $('nav-' + v);
      if (nav) nav.classList.toggle('active', v === screen);
    }

    if (screen === 'school') initSchoolSession();
    if (screen === 'bios') startBiosLoop();
    if (screen === 'pc') startPcLoop();

    St.saveState(state);
    renderAll();
  }

  // ==================== GLOBAL HUD ====================
  function renderHud() {
    const dayInfo = Cal.getDayInfo(state.day);
    const mods = St.getActiveModifiers(state);
    document.body.classList.toggle('sleep-blur', mods.sleepDeprived);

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
    hunEl.textContent = `Сыт ${state.stats.hunger}`;
    hunEl.className = 'hud-pill' + (mods.hungry ? ' pill-bad' : mods.wellFed ? ' pill-good' : '');

    const strEl = $('hud-stress');
    strEl.textContent = `Стр ${state.stats.stress}`;
    strEl.className = 'hud-pill' + (mods.onEdge ? ' pill-bad' : mods.coldHead ? ' pill-good' : '');

    const gpaEl = $('hud-gpa');
    gpaEl.textContent = `Балл ${state.stats.gpa.toFixed(1)}`;
    gpaEl.className = 'hud-pill' + (mods.onWatch ? ' pill-bad' : mods.honors ? ' pill-good' : '');

    $('hud-alert').textContent = `ALERT ${state.heat.alert}%`;
    $('hud-cyber').textContent = `HEAT ${state.heat.cyber}%`;

    $('nav-school').disabled = dayInfo.isWeekend || state.schoolDoneToday;
    $('nav-bench').disabled = !state.benchUnlocked && !state.activeRepair;
    $('nav-bios').hidden = !state.pc.postPassed;
    $('nav-pc').hidden = !state.pc.bootReady;

    // Mode modal & Game Over modal
    $('modal-mode').hidden = !!state.modeSelected;
    renderGameOverModal();
  }

  function renderGameOverModal() {
    const modal = $('modal-gameover');
    if (!state.gameOver) {
      modal.hidden = true;
      return;
    }
    modal.hidden = false;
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
      return `<div class="day-chip ${cls}"><div>${d.dateLabel}</div><div class="muted">${gr ? 'Оценка: ' + gr.grade : d.shortTitle}</div></div>`;
    }).join('');

    const modBadges = [];
    if (mods.wellRested) modBadges.push('<span class="pill pill-good">Бодрая голова (+20% XP/время)</span>');
    if (mods.sleepDeprived) modBadges.push('<span class="pill pill-bad">Недосып (−20% время, размытие)</span>');
    if (mods.wellFed) modBadges.push('<span class="pill pill-good">Сытый (−25% расход сна, 1 прощ. ошибка)</span>');
    if (mods.hungry) modBadges.push('<span class="pill pill-bad">Голод (нет ремонта, +10 стр/ч)</span>');
    if (mods.coldHead) modBadges.push('<span class="pill pill-good">Хладнокровие (+15% оплата)</span>');
    if (mods.onEdge) modBadges.push('<span class="pill pill-bad">На грани (15% брак рук на верстаке)</span>');
    if (mods.honors) modBadges.push('<span class="pill pill-good">Отличник (+25% карманных)</span>');
    if (mods.onWatch) modBadges.push('<span class="pill pill-bad">На карандаше (отбой 22:30, нет премий)</span>');
    if (curfew) modBadges.push('<span class="pill pill-bad">🌙 КОМЕНДАНТСКИЙ ЧАС (Стелс!)</span>');

    const el = $('app-diary');
    el.innerHTML = `
      <div class="day-strip">${strip}</div>
      <div class="card">
        <h3>${dayInfo.title}</h3>
        <div class="muted">Разблокировка дня: ${dayInfo.unlocks}</div>
        <div class="row-gap" style="margin-top:8px;">${modBadges.join('') || '<span class="muted">Нет особых эффектов</span>'}</div>
      </div>
      <div class="card">
        <h3>Основные действия</h3>
        <div class="row-gap">
          ${canSchool ? `<button class="btn btn-primary" data-act="go-school">🖥️ Идти в школу (08:30–14:00)</button>` : ''}
          ${canRetake ? `<button class="btn btn-warn" data-act="retake-school">📝 Бесплатная пересдача (Белая ≥60)</button>` : ''}
          ${canLabHelp ? `<button class="btn btn-ok" data-act="lab-help">🧹 Помочь в кабинете инф. (1.5ч, +350₽, ALERT −12%)</button>` : ''}
          ${state.benchUnlocked ? `<button class="btn btn-primary" data-act="go-bench">🔧 К верстаку (сборка ПК)</button>` : ''}
          ${state.pc.bootReady ? `<button class="btn btn-ok" data-act="go-pc">💻 Включить домашний ПК (CYBER-OS)</button>` : ''}
          <button class="btn" data-act="sleep">🛏️ Лечь спать до утра</button>
        </div>
      </div>
      <div class="card">
        <h3>Питание и восстановление</h3>
        <div class="row-gap">
          <button class="btn btn-sm ${canDinner ? 'btn-ok' : ''}" data-eat="home_dinner" ${canDinner ? '' : 'disabled'}>🍲 Домашний ужин (0₽, 18:00–20:30)</button>
          <button class="btn btn-sm" data-eat="buffet">🥐 Перекус (150₽, Сыт +35)</button>
          <button class="btn btn-sm" data-eat="shawarma">🌯 Шаурма (280₽, Сыт +65, Стр −8)</button>
          <button class="btn btn-sm btn-warn" data-eat="energy">⚡ Энергетик (180₽, Сон +30 → откат!)</button>
        </div>
      </div>
    `;
  }

  function renderPhoneWallet() {
    const canLoan = state.rep.black >= 55 || state.day >= 5 || (state.money < 200 && state.inventory.some(i => i.broken));
    const txHtml = state.transactions.slice(0, 14).map(t =>
      `<div class="row-between" style="padding:4px 0;border-bottom:1px solid #1c2938;">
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
          ${canLoan ? `<button class="btn btn-warn btn-sm" data-act="slava-loan">🤝 Кредит Дяди Славы (+1 500 ₽ под +30%)</button>` : '<span class="muted">Кредит Дяди Славы откроется в Субботу, при Чёрной ≥ 55 или в «Последнем шансе».</span>'}
        </div>
      </div>
      <div class="card">
        <h3>История операций</h3>
        <div style="font-size:12px;">${txHtml || '<span class="muted">Пока нет операций</span>'}</div>
      </div>
    `;
  }

  function renderPhoneMessenger() {
    const hwHtml = !state.hwUnlocked
      ? '<div class="muted">Заказы на ДЗ от одноклассников откроются после урока в Среду (День 2).</div>'
      : Jobs.HOMEWORK_POOL.map(h => `
        <div class="card" style="background:var(--surface-2);">
          <div class="row-between">
            <strong>${h.student} — ${h.topic}</strong>
            <span class="muted">Класс ${h.classGroup}</span>
          </div>
          <div class="muted" style="margin:4px 0 8px;">${h.desc}</div>
          <div class="row-gap">
            <button class="btn btn-sm btn-warn" data-hw="${h.id}" data-style="fast">Быстро (1ч · +500₽ · ALERT +14%)</button>
            <button class="btn btn-sm btn-primary" data-hw="${h.id}" data-style="unique">Уникально (2ч · +650₽ · ALERT +5%)</button>
          </div>
        </div>
      `).join('');

    const repHtml = !state.repairUnlocked
      ? '<div class="muted">Заказы на ремонт ПК соседей откроются в Четверг (День 3).</div>'
      : Jobs.REPAIR_CASES.map(c => {
        const done = state.repairCompletedIds.includes(c.id);
        const pay = (c.eliteReward && state.rep.white >= 80) ? c.eliteReward : c.reward;
        const locked = state.rep.white < c.minWhiteRep;
        return `
          <div class="card" style="background:var(--surface-2);">
            <div class="row-between">
              <strong>${c.client}: ${c.title}</strong>
              <span class="pill ${done ? 'pill-good' : ''}">${done ? 'Выполнен' : '+' + pay + ' ₽'}</span>
            </div>
            <div class="muted" style="margin:4px 0 8px;">${c.symptom}</div>
            <button class="btn btn-sm btn-ok" data-repair="${c.id}" ${locked ? 'disabled' : ''}>
              ${locked ? `Нужна Белая реп. ≥ ${c.minWhiteRep}` : '🔧 Взять ПК на верстак (2ч)'}
            </button>
          </div>
        `;
      }).join('');

    const msgsHtml = state.messages.slice(0, 12).map(m =>
      `<div style="padding:6px 0;border-bottom:1px solid #1b2838;">
        <div class="row-between"><strong>${m.from}</strong><span class="muted">Д${m.day} · ${m.time}</span></div>
        <div style="font-size:12px;">${m.text}</div>
      </div>`
    ).join('');

    $('app-messenger').innerHTML = `
      <div class="card"><h3>📚 Заказы на ДЗ (Антиплагиат: ≥2 быстрых в 1 классе = облава!)</h3>${hwHtml}</div>
      <div class="card"><h3>🔧 Ремонт ПК соседей (5 реальных кейсов)</h3>${repHtml}</div>
      <div class="card"><h3>💬 Входящие сообщения</h3>${msgsHtml}</div>
    `;
  }

  function renderPhoneMarket() {
    const isRadioOpen = state.day === 5 && state.timeMin >= 660 && state.timeMin <= 1020;
    let body = '';

    if (activeMarketTab === 'technobyte') {
      if (!state.technoUnlocked) {
        body = '<div class="muted">Магазин «ТехноБайт» откроется после Урока 1 во Вторник!</div>';
      } else {
        const items = [...Parts.TECHNOBYTE_PARTS, ...Parts.CONSUMABLES.filter(c => c.shop === 'technobyte')];
        body = items.map(p => {
          const price = St.getShopPrice(state, p);
          const ownedMeter = p.id === 'item_multimeter' && state.consumables.multimeter;
          return `
            <div class="card" style="background:var(--surface-2);">
              <div class="row-between">
                <strong>[${Parts.CATEGORY_LABELS[p.category]}] ${p.name}</strong>
                <span class="pill pill-good">${price} ₽</span>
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
          const status = lot.inspected
            ? (lot.broken ? '<span class="pill pill-bad">БРАК!</span>' : '<span class="pill pill-good">ИСПРАВЕН</span>')
            : hasEye
              ? `<span class="pill">Риск брака: ${Math.round(def.defectChance * 100)}%</span>`
              : '<span class="pill">Не проверен</span>';
          return `
            <div class="card" style="background:var(--surface-2);">
              <div class="row-between">
                <strong>${lot.isClosedDeal ? '🔒 ' : ''}${def.name}</strong>
                <div class="row-gap">${status}<span class="pill">${lot.price} ₽</span></div>
              </div>
              <div class="muted" style="margin:3px 0 7px;">${def.specs}</div>
              <div class="row-gap">
                <button class="btn btn-sm" data-flea-inspect="${lot.lotId}" ${lot.inspected || lot.blacklisted ? 'disabled' : ''}>📟 Проверить</button>
                <button class="btn btn-sm btn-warn" data-flea-haggle="${lot.lotId}" ${lot.blacklisted ? 'disabled' : ''}>💬 Торг (−15..25%)</button>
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
      body = `
        <div class="card" style="background:var(--surface-2);">
          <h3>📻 Субботний Радиорынок (11:00–17:00)</h3>
          <div class="muted" style="margin-bottom:8px;">
            ${isRadioOpen ? 'Радиорынок ОТКРЫТ! Уникальные лоты и Дядя Слава на месте.' : 'Сейчас закрыто. Приходи в Субботу (День 5) с 11:00 до 17:00.'}
          </div>
          <div class="row-gap">
            <button class="btn btn-warn" data-act="buy-mystery" ${isRadioOpen && state.money >= 800 ? '' : 'disabled'}>📦 «Коробка с разборки» — 800 ₽ (2–3 б/у детали)</button>
            <button class="btn btn-primary" data-buy-tb="cool_silent" ${isRadioOpen && state.money >= silentPrice ? '' : 'disabled'}>❄️ SilentWing 130W — ${silentPrice} ₽ (14 дБ)</button>
            <button class="btn" data-act="slava-loan" ${state.day >= 5 ? '' : 'disabled'}>🤝 Встретиться с Дядей Славой (Кредит)</button>
          </div>
        </div>
      `;
    }

    $('app-market').innerHTML = `
      <div class="row-gap" style="margin-bottom:10px;">
        <button class="btn btn-sm ${activeMarketTab === 'technobyte' ? 'btn-primary' : ''}" data-mtab="technobyte">🏪 ТехноБайт (Новое)</button>
        <button class="btn btn-sm ${activeMarketTab === 'flea' ? 'btn-primary' : ''}" data-mtab="flea">♻️ Барахолка (б/у)</button>
        <button class="btn btn-sm ${activeMarketTab === 'radio' ? 'btn-primary' : ''}" data-mtab="radio">📻 Радиорынок (Сб)</button>
      </div>
      ${body}
    `;
  }

  function renderPhoneProfile() {
    const nextXp = St.xpForLevel(state.level + 1);
    const branches = [
      { id: 'hardware', title: '1. Железячник' },
      { id: 'ghost', title: '2. Призрак' },
      { id: 'broker', title: '3. Брокер' }
    ];

    const perkCols = branches.map(b => {
      const items = Jobs.PERKS.filter(p => p.branch === b.id).map(p => {
        const owned = St.hasPerk(state, p.id);
        const canBuy = !owned && state.sp > 0 && (!p.requires || St.hasPerk(state, p.requires));
        return `
          <div class="perk-card ${owned ? 'owned' : ''}">
            <div class="row-between"><strong>T${p.tier}: ${p.name}</strong>${owned ? '<span class="pill pill-good">✓</span>' : ''}</div>
            <div class="muted" style="margin:3px 0 6px;">${p.desc}</div>
            ${!owned ? `<button class="btn btn-sm btn-primary" data-buy-perk="${p.id}" ${canBuy ? '' : 'disabled'}>Изучить (1 SP)</button>` : ''}
          </div>
        `;
      }).join('');
      return `<div class="perk-col"><h4>${b.title}</h4>${items}</div>`;
    }).join('');

    const invHtml = state.inventory.map(item => {
      const def = Parts.getPartById(item.partId);
      const badge = item.inspected
        ? (item.broken ? '<span class="pill pill-bad">БРАК</span>' : '<span class="pill pill-good">OK</span>')
        : '<span class="pill">б/у</span>';
      return `
        <div class="row-between" style="padding:5px 0;border-bottom:1px solid #1b2838;">
          <span>${def ? def.name : item.partId} ${badge}</span>
          <button class="btn btn-sm" data-resell="${item.uid}">Продать (1ч)</button>
        </div>
      `;
    }).join('') || '<div class="muted">Инвентарь деталей пуст.</div>';

    const postRows = Jobs.POST_REFERENCE.map(r =>
      `<div style="padding:4px 0;border-bottom:1px solid #1b2838;font-size:12px;"><strong>${r.signal}</strong> — ${r.cause}</div>`
    ).join('');

    $('app-profile').innerHTML = `
      <div class="card">
        <div class="row-between">
          <strong>Уровень ${state.level} · XP: ${state.xp} / ${nextXp}</strong>
          <span class="pill pill-good">Очки навыков (SP): ${state.sp}</span>
        </div>
        <div class="row-gap" style="margin-top:8px;">
          <span class="pill">Белая реп: ${state.rep.white}/100</span>
          <span class="pill">Чёрная реп: ${state.rep.black}/100</span>
          <span class="pill">Паста: ${state.consumables.paste}</span>
          <span class="pill">Воздух: ${state.consumables.air}</span>
          <span class="pill">Мультиметр: ${state.consumables.multimeter ? 'Есть' : 'Нет'}</span>
        </div>
      </div>
      <div class="card">
        <h3>Дерево перков (3 ветки × 3 тира)</h3>
        <div class="perk-grid">${perkCols}</div>
      </div>
      <div class="card">
        <h3>Инвентарь комплектующих (можно перепродать б/у с маржой!)</h3>
        ${invHtml}
      </div>
      <div class="card">
        <h3>📟 Справочник POST-сигналов</h3>
        ${postRows}
      </div>
    `;
  }

  // NetTerm Lite on Phone (§1.1)
  function runNetTermCmd(raw) {
    const out = $('netterm-out');
    const cmd = (raw || '').trim().toLowerCase();
    if (!cmd) return;
    const print = (line) => {
      out.textContent += line + '\n';
      out.scrollTop = out.scrollHeight;
    };
    print('$ ' + cmd);
    if (cmd === 'help') {
      print('Команды NetTerm Lite: help, ping, decode, chats, status, clear');
    } else if (cmd === 'ping') {
      print('PING biosynth-gw.local (10.77.0.1): 64 bytes ttl=54 time=18.4ms [FILTERED]');
    } else if (cmd === 'decode') {
      print('Запуск декодера BIOSYNTH // PROTOCOL_0...');
      print('[ERROR] OOM: NetTerm Lite (512 МБ RAM) задыхается! Не хватает памяти и CPU.');
      print('>> Собери полноценный ПК на верстаке к воскресенью 23:59!');
      Audio.error();
    } else if (cmd === 'chats') {
      if (state.rep.black >= 30) {
        print('[ЗАКРЫТЫЙ ЧАТ БАРАХОЛКИ] Открыты скрытые лоты со скидкой −15%! Проверь вкладку Барахолка.');
      } else {
        print('[БАРАХОЛКА] Открытый канал: «В четверг завоз б/у LGA1155/AM4. Набери Чёрную репутацию ≥ 30 для закрытого чата.»');
      }
    } else if (cmd === 'status') {
      print(`ДЕНЬ ${state.day} · ${St.formatTime(state.timeMin)} · RAM ПК: ${state.pc.ramTotalGb} ГБ · POST: ${state.pc.postPassed ? 'OK' : 'НЕТ'}`);
    } else if (cmd === 'clear') {
      out.textContent = '';
    } else {
      print(`Неизвестная команда «${cmd}». Введи help.`);
    }
  }

  // ==================== 2. SCHOOL-OS 98 (4 INTERACTIVE LESSONS + STEALTH CHEAT) ====================
  function stopSchoolTimers() {
    if (schoolTimer) { clearInterval(schoolTimer); schoolTimer = null; }
    if (schoolGazeTimer) { clearInterval(schoolGazeTimer); schoolGazeTimer = null; }
  }

  function initSchoolSession() {
    stopSchoolTimers();
    const dayInfo = Cal.getDayInfo(state.day);
    const mods = St.getActiveModifiers(state);
    teacherWatching = true;
    schoolMistakes = 0;
    schoolForgivenUsed = false;
    schoolAnswers = {};
    schoolXrayFound = new Set();
    schoolMemKilled = new Set();
    schoolCheatUsed = false;
    schoolPrologueShown = false;

    const timeMult = mods.wellRested ? 1.2 : mods.sleepDeprived ? 0.8 : 1.0;
    if (dayInfo.lessonType === 'xray') schoolSecondsLeft = Math.round(Cal.LESSON_2_XRAY.baseTimeSec * timeMult);
    else if (dayInfo.lessonType === 'exam') schoolSecondsLeft = Math.round(Cal.LESSON_4_EXAM.baseTimeSec * timeMult);
    else schoolSecondsLeft = 0;

    $('school-win-title').textContent = `Школа-ОС 98 — ${dayInfo.title}`;

    // Марья Ивановна периодически отворачивается (стелс шпаргалки!)
    schoolGazeTimer = setInterval(() => {
      teacherWatching = !teacherWatching;
      const g = $('teacher-gaze');
      if (g) {
        g.textContent = teacherWatching ? '👁️ Марья Ивановна смотрит' : '↩️ Марья Ивановна отвернулась!';
        g.classList.toggle('safe', !teacherWatching);
      }
    }, 3200);

    if (schoolSecondsLeft > 0) {
      schoolTimer = setInterval(() => {
        schoolSecondsLeft = Math.max(0, schoolSecondsLeft - 1);
        const tb = $('school-timer-badge');
        if (tb) tb.textContent = `⏱ Осталось: ${schoolSecondsLeft} сек`;
        if (schoolSecondsLeft <= 0) {
          stopSchoolTimers();
          submitSchoolLesson(true);
        }
      }, 1000);
    } else {
      $('school-timer-badge').textContent = 'Без таймера';
    }

    renderSchoolLesson();
  }

  function renderSchoolLesson() {
    const dayInfo = Cal.getDayInfo(state.day);
    const box = $('school-content');
    if (!box) return;

    if (dayInfo.isWeekend) {
      box.innerHTML = '<div class="win98-card">Сегодня выходной — школа закрыта. Вернись в Смартфон.</div>';
      return;
    }

    const cheatBar = `
      <div class="row-between" style="margin-bottom:8px;">
        <button class="win98-btn" id="btn-cheat-sheet" type="button">📄 Подсмотреть шпаргалку под партой</button>
        <span style="font-size:12px;">${schoolCheatUsed ? 'Шпаргалка открыта (осторожно!)' : 'Жди, пока учительница отвернётся'}</span>
      </div>
      <div id="school-cheat-box" class="win98-card" style="background:#fff9c4;display:${schoolCheatUsed ? 'block' : 'none'};"></div>
    `;

    let html = '';
    if (dayInfo.lessonType === 'buses') {
      const L = Cal.LESSON_1_BUSES;
      html = `
        <div class="win98-card">
          <h3>${L.title}</h3>
          <p style="margin:0 0 8px;">${L.brief}</p>
          ${cheatBar}
          ${L.pairs.map(p => `
            <div style="margin-bottom:8px;padding:6px;background:#efefef;border:1px solid #999;">
              <div><strong>${p.prompt}</strong></div>
              <select data-q="${p.id}" style="margin-top:4px;width:100%;padding:4px;">
                <option value="">-- Выбери узел / шину --</option>
                ${p.options.map(o => `<option value="${o}" ${schoolAnswers[p.id] === o ? 'selected' : ''}>${o}</option>`).join('')}
              </select>
            </div>
          `).join('')}
          <button class="win98-btn win98-btn--primary" id="btn-school-submit" type="button">✔ Сдать практикум</button>
        </div>
      `;
      if (schoolPrologueShown) {
        html += `
          <div class="anomaly-box">
            <strong>⚡ ${L.prologuePacket.header}</strong><br>
            ${L.prologuePacket.body}<br><br>
            <span style="color:#fcee0a;">${L.prologuePacket.note}</span><br><br>
            <button class="btn btn-ok btn-sm" id="btn-finish-prologue" type="button">Вернуться домой · 14:00 →</button>
          </div>
        `;
      }
    } else if (dayInfo.lessonType === 'xray') {
      const L = Cal.LESSON_2_XRAY;
      html = `
        <div class="win98-card">
          <h3>${L.title}</h3>
          <p style="margin:0 0 8px;">${L.brief} Найдено: <strong>${schoolXrayFound.size} / 3</strong></p>
          ${cheatBar}
          ${L.builds.map(b => `
            <div style="margin-bottom:8px;padding:6px;background:#efefef;border:1px solid #999;">
              <strong>${b.title}</strong> ${schoolXrayFound.has(b.id) ? '<span style="color:green;">[✓ НАЙДЕНО]</span>' : ''}
              <div class="row-gap" style="margin-top:5px;">
                ${b.items.map(it => `
                  <button class="win98-btn" data-xray-build="${b.id}" data-xray-key="${it.key}" type="button">${it.label}</button>
                `).join('')}
              </div>
            </div>
          `).join('')}
          <button class="win98-btn win98-btn--primary" id="btn-school-submit" type="button">✔ Завершить «Рентген»</button>
        </div>
      `;
    } else if (dayInfo.lessonType === 'memory') {
      const L = Cal.LESSON_3_MEMORY;
      const usedGb = L.processes.reduce((s, p) => s + (schoolMemKilled.has(p.id) ? 0 : p.ramGb), 0);
      const pct = Math.round((usedGb / L.ramTotalGb) * 100);
      html = `
        <div class="win98-card">
          <h3>${L.title}</h3>
          <p style="margin:0 0 8px;">${L.brief}</p>
          ${cheatBar}
          <div style="margin-bottom:8px;padding:6px;background:#111;color:#0f0;font-family:monospace;">
            RAM: ${usedGb.toFixed(1)} / ${L.ramTotalGb.toFixed(1)} ГБ (${pct}%) ${pct >= 85 ? '— СВОП/ЛАГИ!' : '— НОРМА!'}
          </div>
          ${L.processes.map(p => {
            const killed = schoolMemKilled.has(p.id);
            return `
              <div class="row-between" style="padding:5px;border-bottom:1px solid #bbb;">
                <span>${p.name} (${p.ramGb} ГБ)</span>
                <button class="win98-btn" data-kill-school="${p.id}" type="button">${killed ? 'Восстановить' : 'kill -9'}</button>
              </div>
            `;
          }).join('')}
          <div style="margin-top:10px;padding:6px;background:#efefef;border:1px solid #999;">
            <strong>${L.quizQuestion.prompt}</strong>
            <select data-q="mem_quiz" style="margin-top:4px;width:100%;padding:4px;">
              <option value="">-- Выбери ответ --</option>
              ${L.quizQuestion.options.map(o => `<option value="${o}" ${schoolAnswers.mem_quiz === o ? 'selected' : ''}>${o}</option>`).join('')}
            </select>
          </div>
          <button class="win98-btn win98-btn--primary" id="btn-school-submit" style="margin-top:8px;" type="button">✔ Сдать практикум</button>
        </div>
      `;
    } else if (dayInfo.lessonType === 'exam') {
      const L = Cal.LESSON_4_EXAM;
      html = `
        <div class="win98-card">
          <h3>${L.title}</h3>
          <p style="margin:0 0 8px;">${L.brief}</p>
          ${cheatBar}
          ${L.questions.map(q => `
            <div style="margin-bottom:7px;padding:6px;background:#efefef;border:1px solid #999;">
              <div><strong>${q.prompt}</strong></div>
              <select data-q="${q.id}" style="margin-top:4px;width:100%;padding:4px;">
                <option value="">-- Выбери ответ --</option>
                ${q.options.map(o => `<option value="${o}" ${schoolAnswers[q.id] === o ? 'selected' : ''}>${o}</option>`).join('')}
              </select>
            </div>
          `).join('')}
          <button class="win98-btn win98-btn--primary" id="btn-school-submit" type="button">✔ Сдать Контрольную работу</button>
        </div>
      `;
    }

    box.innerHTML = html;
    if (schoolCheatUsed) {
      const cbox = $('school-cheat-box');
      const hint = dayInfo.lessonType === 'buses' ? Cal.LESSON_1_BUSES.cheatHint
        : dayInfo.lessonType === 'xray' ? Cal.LESSON_2_XRAY.cheatHint
        : dayInfo.lessonType === 'memory' ? Cal.LESSON_3_MEMORY.cheatHint
        : Cal.LESSON_4_EXAM.cheatHint;
      if (cbox) cbox.textContent = hint;
    }
  }

  function submitSchoolLesson(timedOut) {
    const dayInfo = Cal.getDayInfo(state.day);
    const mods = St.getActiveModifiers(state);
    let score = 0;
    let total = 1;

    if (dayInfo.lessonType === 'buses') {
      const L = Cal.LESSON_1_BUSES;
      total = L.pairs.length;
      for (const p of L.pairs) if (schoolAnswers[p.id] === p.correct) score++;
    } else if (dayInfo.lessonType === 'xray') {
      total = 3;
      score = schoolXrayFound.size;
    } else if (dayInfo.lessonType === 'memory') {
      const L = Cal.LESSON_3_MEMORY;
      total = 2;
      const essentialKilled = L.processes.some(p => p.essential && schoolMemKilled.has(p.id));
      const usedGb = L.processes.reduce((s, p) => s + (schoolMemKilled.has(p.id) ? 0 : p.ramGb), 0);
      if (!essentialKilled && usedGb <= L.targetMaxGb) score++;
      if (schoolAnswers.mem_quiz === L.quizQuestion.correct) score++;
    } else if (dayInfo.lessonType === 'exam') {
      const L = Cal.LESSON_4_EXAM;
      total = L.questions.length;
      for (const q of L.questions) if (schoolAnswers[q.id] === q.correct) score++;
    }

    // Павер-ап «Сытый»: 1 прощённая ошибка в уроке
    if (mods.wellFed && score < total && !schoolForgivenUsed) {
      score += 1;
      schoolForgivenUsed = true;
    }

    const ratio = Math.max(0, (score - schoolMistakes * 0.25) / total);
    let grade = ratio >= 0.9 ? 5 : ratio >= 0.7 ? 4 : ratio >= 0.45 ? 3 : 2;
    if (timedOut && grade > 3) grade -= 1;

    stopSchoolTimers();
    Audio.schoolBell();

    // День 1: показать пролог BioSynth PROTOCOL_0 перед выходом!
    if (state.day === 1 && !schoolPrologueShown) {
      schoolPrologueShown = true;
      const res = St.completeSchoolLesson(state, grade, { isRetake: state.schoolDoneToday });
      St.saveState(state);
      renderHud();
      renderSchoolLesson();
      showToast(`Урок сдан на «${res.grade}»! (+${res.pay} ₽, +${res.xp.gained} XP). Обнаружена аномалия BioSynth!`);
      return;
    }

    const res = St.completeSchoolLesson(state, grade, { isRetake: state.schoolDoneToday });
    switchScreen('phone');
    commit(`Урок сдан на «${res.grade}»! (+${res.pay} ₽, +${res.xp.gained} XP)`);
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
        <div class="pc-slot ${item ? 'filled' : ''} ${isBroken ? 'broken' : ''}">
          <div class="row-between">
            <strong>${label}</strong>
            ${item ? `<button class="btn btn-sm" data-slot-act="${slotKey}">Действие</button>` : '<span class="muted">Пусто</span>'}
          </div>
          <div style="font-size:12px;margin-top:4px;">
            ${def ? def.name : 'Выбери деталь справа (Отвёртка)'}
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
      : 'Пусто (выбери RAM справа)';

    $('bench-case').innerHTML = `
      <div class="slot-grid">
        ${renderSlot('psu', '⚡ Блок питания (PSU)', pc.installed.psu)}
        ${renderSlot('mb', '🧩 Материнская плата', pc.installed.mb)}
        ${renderSlot('cpu', '🧠 Процессор (CPU)', pc.installed.cpu)}
        ${renderSlot('cooler', `❄️ Кулер (Паста: ${pc.pasteApplied ? '✓ ДА' : '✗ НЕТ'})`, pc.installed.cooler)}
        <div class="pc-slot ${pc.installed.ram.length ? 'filled' : ''}">
          <div class="row-between"><strong>💾 ОЗУ (${Sim.computeRamTotalGb(pc)} ГБ)</strong></div>
          <div style="font-size:12px;margin-top:4px;">${ramText}</div>
        </div>
        ${renderSlot('storage', '💿 Накопитель (SSD/HDD)', pc.installed.storage)}
      </div>
      <h4 style="margin:12px 0 4px;">🔌 Кабели (Wiring Mode)</h4>
      <div class="cable-grid">
        <button class="cable-btn ${pc.cables.atx24 ? 'plugged' : ''}" data-cable="atx24">24-pin ATX: ${pc.cables.atx24 ? 'ВКЛ' : 'НЕТ'}</button>
        <button class="cable-btn ${pc.cables.cpu4 ? 'plugged' : ''}" data-cable="cpu4">4/8-pin CPU: ${pc.cables.cpu4 ? 'ВКЛ' : 'НЕТ'}</button>
        <button class="cable-btn ${pc.cables.sata ? 'plugged' : ''}" data-cable="sata">SATA Data/Pwr: ${pc.cables.sata ? 'ВКЛ' : 'НЕТ'}</button>
        <button class="cable-btn ${pc.cables.pwrSw ? 'plugged' : ''}" data-cable="pwrSw">PWR_SW (Кнопка): ${pc.cables.pwrSw ? 'ВКЛ' : 'НЕТ'}</button>
      </div>
    `;

    const invItems = state.inventory.map(item => {
      const def = Parts.getPartById(item.partId);
      const badge = item.inspected ? (item.broken ? '⚠ БРАК' : '✓ OK') : 'б/у';
      return `
        <div class="card" style="background:var(--surface-2);margin-bottom:6px;padding:8px;">
          <div class="row-between">
            <strong>${def ? def.name : item.partId}</strong>
            <span class="pill ${item.inspected && item.broken ? 'pill-bad' : ''}">${badge}</span>
          </div>
          <div class="muted">${def ? def.specs : ''}</div>
          <div class="row-gap" style="margin-top:5px;">
            <button class="btn btn-sm btn-primary" data-install-uid="${item.uid}">Установить / Проверить</button>
          </div>
        </div>
      `;
    }).join('') || '<div class="muted">Нет деталей в инвентаре. Купи комплектующие в Маркете (Смартфон).</div>';

    $('bench-side').innerHTML = `
      <h3 style="margin:0 0 8px;">Инвентарь деталей</h3>
      <div class="muted" style="margin-bottom:8px;">Активный инструмент: <strong>${activeBenchTool}</strong></div>
      ${invItems}
    `;
  }

  function renderRepairBench() {
    const rep = state.activeRepair;
    const c = Jobs.REPAIR_CASES.find(r => r.id === rep.caseId);
    const rig = rep.rig;
    $('bench-title').textContent = `Ремонт ПК клиента: ${c.client}`;
    $('bench-subtitle').textContent = `Жалоба: ${c.symptom}`;
    $('bench-tdp-badge').textContent = 'РЕЖИМ РЕМОНТА';
    $('bench-noise-badge').textContent = `Оплата: +${c.reward} ₽`;

    $('bench-case').innerHTML = `
      <div class="card" style="background:var(--surface-2);">
        <strong>Состояние системного блока клиента:</strong>
        <ul style="margin:6px 0;padding-left:18px;font-size:12px;">
          <li>Пыль на кулере: ${rig.dusty ? '<strong style="color:var(--danger);">ЗАБИТ ПЫЛЬЮ</strong>' : 'Чисто ✓'}</li>
          <li>Термопаста: ${rig.pasteApplied ? 'Свежая ✓' : '<strong style="color:var(--danger);">ВЫСОХЛА</strong>'}</li>
          <li>ОЗУ (RAM): ${rig.ramLoose ? '<strong style="color:var(--danger);">ОТОШЛА / ОКИСЛЕНА</strong>' : 'В слоте ✓'}</li>
          <li>Кабель SATA: ${rig.sataLoose ? '<strong style="color:var(--danger);">ОТОШЁЛ</strong>' : 'Подключён ✓'}</li>
          <li>Кабель 4-pin CPU: ${rig.cpu4Loose ? '<strong style="color:var(--danger);">НЕ ПОДКЛЮЧЁН</strong>' : 'Подключён ✓'}</li>
          <li>Кнопка PWR_SW / БП: ${rig.pwrSwLoose ? '<strong style="color:var(--danger);">НЕ ПОДКЛЮЧЕНА</strong>' : 'OK ✓'}</li>
        </ul>
        <div class="row-gap">
          <button class="btn btn-sm" data-rep-act="air">💨 Продуть воздухом (${state.consumables.air})</button>
          <button class="btn btn-sm" data-rep-act="paste">🧴 Нанести термопасту (${state.consumables.paste})</button>
          <button class="btn btn-sm" data-rep-act="ram">🪛 Переустановить RAM</button>
          <button class="btn btn-sm" data-rep-act="sata">🔌 Подключить SATA</button>
          <button class="btn btn-sm" data-rep-act="cpu4">🔌 Подключить 4-pin CPU</button>
          <button class="btn btn-sm" data-rep-act="pwr">📟 Прозвонить БП / PWR_SW</button>
        </div>
      </div>
      <div class="muted">Подсказка мастера: ${c.hint}</div>
    `;

    $('bench-side').innerHTML = `
      <h3>Управление заказом</h3>
      <p class="muted">Устрани неисправность и нажми <strong>⏻ POWER ON</strong> для проверки POST.</p>
      ${c.leakEvent ? `
        <div class="card" style="border-color:var(--warn);background:rgba(255,159,28,0.08);">
          <strong>🕵️ ${c.leakEvent.title}</strong>
          <p class="muted">${c.leakEvent.desc}</p>
          <label style="font-size:12px;display:flex;gap:6px;align-items:center;cursor:pointer;">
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
      const c = Jobs.REPAIR_CASES.find(r => r.id === state.activeRepair.caseId);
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
        St.addXp(state, 80);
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
    const temps = Sim.computeTemps(state.pc, 0.25);
    biosTempC = temps.idleC;
    renderBios();

    biosTimer = setInterval(() => {
      const t = Sim.computeTemps(state.pc, 0.35);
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
      renderBios();
    }, 1000);
  }

  function renderBios() {
    const pc = state.pc;
    const mb = pc.installed.mb ? Parts.getPartById(pc.installed.mb.partId) : null;
    const cpu = pc.installed.cpu ? Parts.getPartById(pc.installed.cpu.partId) : null;
    const stDef = pc.installed.storage ? Parts.getPartById(pc.installed.storage.partId) : null;
    const canOc = Sim.supportsOverclock(pc);
    const temps = Sim.computeTemps(pc, 0.85);
    const tempCls = biosTempC >= 90 ? 'bios-temp-crit' : biosTempC >= 70 ? 'bios-temp-hot' : '';

    $('bios-body').innerHTML = `
      <div class="bios-row"><span>Motherboard</span><span>${mb ? mb.name : 'N/A'}</span></div>
      <div class="bios-row"><span>Processor (CPU)</span><span>${cpu ? cpu.name : 'N/A'} (${Sim.getPythonStepLimit(pc, state.perks)} Python steps)</span></div>
      <div class="bios-row"><span>Installed Memory (RAM)</span><span>${Sim.computeRamTotalGb(pc)} GB</span></div>
      <div class="bios-row"><span>Storage Device</span><span>${stDef ? stDef.name : 'NONE'} ${stDef && stDef.iface === 'SATA' && !pc.cables.sata ? '(SATA НЕ ПОДКЛЮЧЁН!)' : ''}</span></div>
      <div class="bios-row"><span>CPU Temperature (Live)</span><span class="${tempCls}">${biosTempC}°C ${!pc.pasteApplied ? '[НЕТ ТЕРМОПАСТЫ!]' : `(Под нагрузкой ~${temps.loadC}°C)`}</span></div>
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
    const tm = Sim.computeTaskManager(state.pc, state.pcProcesses, state.perks);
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
          <span class="muted">${(p.id === 'kernel' && St.hasPerk(state, 'hw_opt') ? 1.0 : p.ramGb).toFixed(1)} ГБ · CPU ${p.cpuPct}%</span>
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
    $('uplink-steps-limit').textContent = `Лимит CPU: ${Sim.getPythonStepLimit(state.pc, state.perks)} шагов`;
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

    $('uplink-contracts-list').innerHTML = Net.UPLINK_CONTRACTS.map(ct => {
      const done = state.uplink.completed.includes(ct.id);
      const act = ct.id === state.uplink.activeContract;
      return `
        <div class="card" style="padding:7px;margin-bottom:6px;border-color:${act ? 'var(--accent)' : 'var(--border)'};">
          <div class="row-between">
            <strong>${ct.title}</strong>
            <span class="pill ${done ? 'pill-good' : ''}">${done ? '✓ Сдан' : ct.reward + ' ¢'}</span>
          </div>
          <div class="muted">${ct.topic}</div>
          <button class="btn btn-sm" style="margin-top:4px;" data-select-contract="${ct.id}">Выбрать</button>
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

    $('pc-browser-docs').innerHTML = Jobs.POST_REFERENCE.map(r =>
      `<div style="padding:5px 0;border-bottom:1px solid #1b2838;"><strong>${r.signal}:</strong> ${r.cause}</div>`
    ).join('');

    uplinkCtrl.drawMap();
  }

  // ==================== NIGHT STEALTH (BOSS KEY) ====================
  function triggerNightStealthCheck(isPostTest) {
    if (stealthActive) return;
    const roll = St.rollNightStealth(state, isPostTest);
    if (!roll.triggered) return;

    stealthActive = true;
    const modal = $('modal-stealth');
    modal.hidden = false;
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
    if (state.screen === 'phone') renderPhone();
    else if (state.screen === 'bench') renderBench();
    else if (state.screen === 'bios') renderBios();
    else if (state.screen === 'pc') renderPc();
    exportGA();
  }

  // ==================== MATRIX BACKGROUND ====================
  function startMatrixRain() {
    const canvas = $('matrix-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const chars = '01UPLINKBIOSYNTH<>[]#';
    let drops = [];
    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const cols = Math.floor(canvas.width / 18);
      drops = Array.from({ length: cols }, () => Math.random() * 40);
    }
    resize();
    window.addEventListener('resize', resize);
    setInterval(() => {
      ctx.fillStyle = 'rgba(7, 11, 16, 0.14)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#00e676';
      ctx.font = '13px monospace';
      for (let i = 0; i < drops.length; i++) {
        const ch = chars[Math.floor(Math.random() * chars.length)];
        ctx.fillText(ch, i * 18, drops[i] * 18);
        if (drops[i] * 18 > canvas.height && Math.random() > 0.975) drops[i] = 0;
        drops[i] += 0.65;
      }
    }, 65);
  }

  // ==================== EVENT DELEGATION ====================
  function wireEvents() {
    // Mode selector
    $('btn-mode-standard').addEventListener('click', () => {
      state = St.resetState('standard');
      Audio.click();
      switchScreen('phone');
      commit('Режим «Стандарт»: автосейв каждое утро в 07:30.');
    });
    $('btn-mode-hardcore').addEventListener('click', () => {
      state = St.resetState('hardcore');
      Audio.click();
      switchScreen('phone');
      commit('Режим «Хардкор (Ironman)»: 1 жизнь, рейтинг ×1.5!');
    });

    // Global nav
    $('nav-phone').addEventListener('click', () => switchScreen('phone'));
    $('nav-school').addEventListener('click', () => switchScreen('school'));
    $('nav-bench').addEventListener('click', () => switchScreen('bench'));
    $('nav-bios').addEventListener('click', () => switchScreen('bios'));
    $('nav-pc').addEventListener('click', () => switchScreen('pc'));
    $('btn-mute').addEventListener('click', () => {
      Audio.setMuted(!Audio.isMuted());
      $('btn-mute').textContent = Audio.isMuted() ? '🔇' : '🔊';
    });
    $('btn-reset').addEventListener('click', () => {
      stopSchoolTimers();
      stopBiosTimer();
      stopPcLeakTimer();
      uplinkCtrl.disconnect(true);
      state = St.resetState(null);
      switchScreen('phone');
    });

    // Game Over modal
    $('btn-go-rollback').addEventListener('click', () => {
      const res = St.rollbackToMorning(state);
      commit(res.msg);
    });
    $('btn-go-restart').addEventListener('click', () => {
      state = St.resetState(null);
      switchScreen('phone');
    });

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

    // NetTerm Lite
    $('netterm-send').addEventListener('click', () => {
      const inp = $('netterm-in');
      runNetTermCmd(inp.value);
      inp.value = '';
    });
    $('netterm-in').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        runNetTermCmd(e.target.value);
        e.target.value = '';
      }
    });

    // Phone delegated clicks
    $('view-phone').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;

      if (btn.dataset.act === 'go-school' || btn.dataset.act === 'retake-school') {
        switchScreen('school');
      } else if (btn.dataset.act === 'go-bench') {
        switchScreen('bench');
      } else if (btn.dataset.act === 'go-pc') {
        switchScreen('pc');
      } else if (btn.dataset.act === 'lab-help') {
        const res = St.doLabHelp(state);
        if (res.ok) Audio.success(); else Audio.error();
        commit(res.msg);
      } else if (btn.dataset.act === 'sleep') {
        const res = St.sleepUntilMorning(state);
        Audio.click();
        commit(res.ok ? `Доброе утро! Сон: ${res.sleepHours} ч (+${res.sleepGain}).${res.overslept ? ' Проспал урок (-1ч)!' : ''}${res.plagiarismCaught ? ' ⚠ Антиплагиат выявил списывание!' : ''}` : 'Game Over!');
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
        const res = St.doHomeworkJob(state, btn.dataset.hw, btn.dataset.style);
        if (res.ok) Audio.success(); else Audio.error();
        triggerNightStealthCheck(false);
        commit(res.msg);
      } else if (btn.dataset.repair) {
        const res = St.startRepairJob(state, btn.dataset.repair);
        if (res.ok) { switchScreen('bench'); showToast(`Взят ремонт: ${res.repairCase.title}`); }
        else { Audio.error(); showToast(res.msg); }
      } else if (btn.dataset.mtab) {
        activeMarketTab = btn.dataset.mtab;
        Audio.click();
        renderPhoneMarket();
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
          showToast('⚠ ПОЙМАН СО ШПАРГАЛКОЙ! Марья Ивановна заметила: ALERT +20%!');
          St.checkGameOver(state);
          renderHud();
        } else {
          schoolCheatUsed = true;
          Audio.click();
          renderSchoolLesson();
        }
      } else if (btn.dataset.xrayBuild) {
        const b = Cal.LESSON_2_XRAY.builds.find(x => x.id === btn.dataset.xrayBuild);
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
      } else if (btn.id === 'btn-finish-prologue') {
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

      // Neighbor repair actions
      if (btn.id === 'btn-cancel-repair') {
        const fin = St.finishRepairJob(state, false, false);
        switchScreen('phone');
        commit(fin.msg);
        return;
      }
      if (btn.dataset.repAct && state.activeRepair) {
        const rig = state.activeRepair.rig;
        const act = btn.dataset.repAct;
        if (act === 'air') {
          if (state.consumables.air <= 0) { showToast('Нет баллона сжатого воздуха! Купи в ТехноБайте.'); return; }
          state.consumables.air -= 1;
          rig.dusty = false;
          logBench('Кулер продут сжатым воздухом (−15°C).');
        } else if (act === 'paste') {
          if (state.consumables.paste <= 0) { showToast('Нет термопасты! Купи в ТехноБайте.'); return; }
          state.consumables.paste -= 1;
          rig.pasteApplied = true;
          logBench('Нанесена свежая термопаста КТП-8.');
        } else if (act === 'ram') {
          rig.ramLoose = false;
          logBench('Планка RAM зачищена и плотно переустановлена в слот.');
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
        commit('CYBER-OS загружена! Добро пожаловать в UPLINK!');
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
    $('net-canvas').addEventListener('click', (e) => uplinkCtrl.handleCanvasClick(e));
    $('btn-uplink-connect').addEventListener('click', () => {
      if (uplinkCtrl.getStatus().connected) uplinkCtrl.disconnect(false);
      else uplinkCtrl.connect();
    });
    $('btn-wipe-v1').addEventListener('click', () => uplinkCtrl.wipeInternicLogs('deleter'));
    $('btn-wipe-v2').addEventListener('click', () => uplinkCtrl.wipeInternicLogs('modifier'));
    $('btn-uplink-run').addEventListener('click', () => uplinkCtrl.runExploit($('uplink-code').value, false));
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
    startMatrixRain();
    $('netterm-out').textContent = 'NetTerm Lite v0.4 (512 МБ RAM)\nВведи "help" или "decode" для проверки сигнала.\n';
    switchScreen(state.screen || 'phone');
  }

  init();
})();
