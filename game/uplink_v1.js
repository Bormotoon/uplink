/*
 * uplink_v1.js — интегрированный модуль Uplink (Bounce Map + контракты BioSynth + InterNIC логи)
 * Работает поверх реально собранного игроком ПК (лимит CPU шагов, RAM Task Manager, перки).
 * Поддерживает двухфазное затирание логов (InterNIC: Log Deleter v1 / Log Modifier v2)
 * и конкуренцию между покупным софтом (1.4 ГБ RAM) и самописным Python-скриптом (0.3 ГБ RAM).
 */
(function (root) {
  'use strict';

  const UPLINK_NODES = [
    { id: 'home', label: 'ДОМ [127.0.0.1]', x: 0.10, y: 0.72, type: 'home' },
    { id: 'internic', label: 'InterNIC [ПЕРВЫЙ УЗЕЛ]', x: 0.25, y: 0.30, type: 'proxy', slow: 0.15, isInternic: true },
    { id: 'lib_srv', label: 'Сервер Библиотеки', x: 0.34, y: 0.78, type: 'proxy', slow: 0.16 },
    { id: 'tverskaya', label: 'Узел «Тверская»', x: 0.50, y: 0.26, type: 'proxy', slow: 0.18 },
    { id: 'orbital', label: 'Орбит-ретранслятор', x: 0.59, y: 0.74, type: 'proxy', slow: 0.20 },
    { id: 'target_c1', label: 'БИОСИНТ // ШЛЮЗ-01', x: 0.84, y: 0.25, type: 'target', contractId: 'c1' },
    { id: 'target_c2', label: 'БИОСИНТ // ФАЙРВОЛ', x: 0.85, y: 0.54, type: 'target', contractId: 'c2' },
    { id: 'target_c3', label: 'БИОСИНТ // ПРОШИВКА', x: 0.83, y: 0.82, type: 'target', contractId: 'c3' }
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

    function getContract(id) {
      return UPLINK_CONTRACTS.find(c => c.id === id) || UPLINK_CONTRACTS[0];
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
      const tm = pcSim.computeTaskManager(st.pc, st.pcProcesses, st.perks);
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
        const tmNow = pcSim.computeTaskManager(cur.pc, cur.pcProcesses, cur.perks);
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

    function runExploit(code, useBruteforcer) {
      const st = getState();
      if (!connected) {
        onLog('[СЕТЬ] Сначала проложи прокси и нажми «ПОДКЛЮЧИТЬСЯ»!', 'log-err');
        if (audio) audio.error();
        return;
      }
      const c = getContract(st.uplink.activeContract);
      const stepLimit = pcSim.getPythonStepLimit(st.pc, st.perks);

      // Проверка RAM: если запущен покупной брутфорсер (1.4 ГБ)
      if (useBruteforcer) {
        if (!st.uplink.upgrades.includes('bruteforcer_pro')) {
          onLog('[СОФТ] Сначала купи BioBrute v3 на Чёрном рынке.', 'log-err');
          return;
        }
        const bfProc = st.pcProcesses.find(p => p.id === 'bruteforcer');
        if (bfProc) bfProc.running = true;
        const tm = pcSim.computeTaskManager(st.pc, st.pcProcesses, st.perks);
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

      // Проверка OOM перед запуском Python (скрипт весит всего 0.3 ГБ)
      const tm = pcSim.computeTaskManager(st.pc, st.pcProcesses, st.perks);
      if (tm.oom) {
        disconnect(true);
        stMod.adjustStats(st, { cyber: +15 });
        stMod.checkGameOver(st);
        if (audio) audio.error();
        onLog('[OOM / BSOD] Память переполнена! Закрой лишние процессы в Диспетчере задач.', 'log-err');
        onStateChange();
        return;
      }

      let passed = false;
      let submittedKey = null;
      const blockedPorts = [];
      let submittedHex = null;

      const api = {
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

      if (c.id === 'c1') {
        passed = submittedKey === c.expectedKey;
        if (!passed) onLog(`[ОТКАЗ] Отправлено «${submittedKey}», ожидался ключ «${c.expectedKey}».`, 'log-err');
      } else if (c.id === 'c2') {
        const expected = c.ports.filter(p => p.includes('bio'));
        const okMatch = blockedPorts.length === expected.length && expected.every(p => blockedPorts.includes(p));
        passed = okMatch;
        if (!passed) onLog(`[ОТКАЗ] Заблокированы: [${blockedPorts.join(', ')}]. Нужно только порты с "bio"!`, 'log-err');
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
      if (firstTime) {
        st.uplink.completed.push(c.id);
        st.uplink.credits += c.reward;
        stMod.addMoney(st, Math.round(c.reward * 0.5), `Uplink: ${c.title}`);
        stMod.adjustStats(st, { black: +10 });
        stMod.addXp(st, 60);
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

    function handleCanvasClick(ev) {
      const canvas = getCanvas ? getCanvas() : null;
      if (!canvas || connected) return;
      const rect = canvas.getBoundingClientRect();
      const x = (ev.clientX - rect.left) / rect.width;
      const y = (ev.clientY - rect.top) / rect.height;
      const st = getState();

      for (const n of UPLINK_NODES) {
        const dx = x - n.x;
        const dy = y - n.y;
        if (Math.hypot(dx, dy) < 0.085) {
          if (n.type === 'proxy') {
            const idx = st.uplink.route.indexOf(n.id);
            if (idx >= 0) {
              st.uplink.route.splice(idx, 1);
            } else if (st.uplink.route.length < maxProxies(st)) {
              st.uplink.route.push(n.id);
            } else {
              onLog(`[СЕТЬ] Лимит прокси: ${maxProxies(st)}. Купи Proxy Relay v2 для 4 узлов.`, 'log-warn');
            }
            if (audio) audio.click();
            onStateChange();
          } else if (n.type === 'target' && n.contractId) {
            st.uplink.activeContract = n.contractId;
            if (audio) audio.click();
            onStateChange();
          }
          break;
        }
      }
    }

    function drawMap() {
      const canvas = getCanvas ? getCanvas() : null;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const st = getState();
      pulsePhase += 0.08;

      ctx.fillStyle = '#050b10';
      ctx.fillRect(0, 0, w, h);

      // Subtle grid
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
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
      ctx.strokeStyle = connected ? '#00ff66' : 'rgba(0, 240, 255, 0.65)';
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

      // Draw nodes
      for (const n of UPLINK_NODES) {
        const px = n.x * w;
        const py = n.y * h;
        const isSelected = st.uplink.route.includes(n.id);
        const isTarget = n.contractId === st.uplink.activeContract;
        const isDone = n.contractId && st.uplink.completed.includes(n.contractId);

        let color = '#00f0ff';
        if (n.type === 'home') color = '#00ff66';
        else if (n.type === 'target') color = isDone ? '#00ff66' : isTarget ? '#ff2a6d' : '#ff8a00';
        else if (isSelected) color = '#fcee0a';

        ctx.beginPath();
        ctx.arc(px, py, isSelected || isTarget ? 8 : 6, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#041016';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = '10px monospace';
        ctx.fillStyle = '#d7f7ff';
        ctx.textAlign = 'center';
        ctx.fillText(n.label, px, py - 11);
      }
    }

    return {
      getStatus: () => ({ connected, trace: Math.round(trace) }),
      getContract,
      maxProxies,
      connect,
      disconnect,
      runExploit,
      wipeInternicLogs,
      buySoftware,
      handleCanvasClick,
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
