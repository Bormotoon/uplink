/*
 * missions.js — данные кампании «НОЧНОЙ КОД // UPLINK» (вертикальный срез):
 * Акт I (Школа-ОС 98: 1 вводная задача) + Акт II (Ночь: карта прокси, 2 контракта, апгрейды).
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'pb_uplink_python_v1';

  const NETWORK_NODES = [
    { id: 'home', label: 'ДОМ [127.0.0.1]', x: 0.11, y: 0.72, type: 'home' },
    { id: 'school_gw', label: 'Школьный роутер', x: 0.27, y: 0.34, type: 'proxy', slow: 0.14 },
    { id: 'lib_srv', label: 'Сервер Библиотеки', x: 0.36, y: 0.78, type: 'proxy', slow: 0.16 },
    { id: 'tverskaya', label: 'Узел «Тверская»', x: 0.52, y: 0.28, type: 'proxy', slow: 0.18 },
    { id: 'orbital', label: 'Орбит-ретранслятор', x: 0.62, y: 0.74, type: 'proxy', slow: 0.20 },
    { id: 'target_c1', label: 'БИОСИНТ // ШЛЮЗ-01', x: 0.85, y: 0.34, type: 'target', contractId: 'c1' },
    { id: 'target_c2', label: 'БИОСИНТ // ФАЙРВОЛ', x: 0.87, y: 0.70, type: 'target', contractId: 'c2' }
  ];

  const UPGRADES = [
    {
      id: 'proxy_v2',
      title: 'Proxy Relay v2',
      cost: 300,
      badge: 'СЕТЬ',
      desc: 'До 4 прокси-узлов в цепочке (вместо 2) и −35% к скорости трассировки корпорации.'
    },
    {
      id: 'cpu_4ghz',
      title: 'CPU Overclock 4.2 GHz',
      cost: 250,
      badge: 'ЖЕЛЕЗО',
      desc: 'Удваивает бюджет инструкций Python (до 800 шагов) и даёт +150 ¢ к награде контрактов.'
    }
  ];

  const SCHOOL_MISSION = {
    id: 'school_1',
    title: 'Практическая работа №1: Переменные и print()',
    topic: 'Переменные, сложение, print()',
    brief: [
      'Марья Ивановна: «Открываем Python на школьных компьютерах. Не отвлекаемся!»',
      'Задача: объяви две переменные a = 15 и b = 27, а затем выведи их сумму функцией print().'
    ],
    starter: '# Урок информатики, кабинет 304\na = 15\nb = 27\n# Выведи сумму a + b с помощью print(...)\n',
    hint: 'Используй переменные a = 15, b = 27 и команду print(a + b). Должно вывестись 42.',
    check(res) {
      const joined = res.output.map(s => s.trim());
      if (joined.includes('42')) {
        return { pass: true, msg: 'Верно! Выведено 42. Оценка «5» — и как раз звенит звонок с урока!' };
      }
      return { pass: false, msg: 'Ожидается вывод числа 42. Проверь команду print(a + b).' };
    }
  };

  const NIGHT_CONTRACTS = [
    {
      id: 'c1',
      targetNode: 'target_c1',
      title: 'Контракт 01: Перехват токена BioSynth',
      topic: 'Строки, .strip(), срез [::-1]',
      reward: 500,
      tracePerSec: 3.1,
      minProxies: 1,
      sender: 'ПРИЗРАК // СОПРОТИВЛЕНИЕ',
      brief: [
        'BioSynth Corp рассылает прошивку для «биороботизации» через ШЛЮЗ-01.',
        'Вызови packet = read_packet() — вернётся зашумлённый перевёрнутый токен «###99_TOBOROIB_ON###».',
        'Очисти решётки через .strip("#"), разверни строку срезом [::-1] и отправь в submit_key(key).'
      ],
      starter:
        '# 1. Проложи прокси на карте и нажми «ПОДКЛЮЧИТЬСЯ»\n' +
        'packet = read_packet()\n' +
        'print("Перехвачено:", packet)\n' +
        '# Очисти "#" через .strip("#") и разверни срезом [::-1]\n' +
        'key = packet\n' +
        'submit_key(key)\n',
      hint: 'Строка приходит как "###99_TOBOROIB_ON###". После .strip("#") и [::-1] получится "NO_BIOROBOT_99". Передай её в submit_key(key).',
      packet: '###99_TOBOROIB_ON###',
      expectedKey: 'NO_BIOROBOT_99'
    },
    {
      id: 'c2',
      targetNode: 'target_c2',
      title: 'Контракт 02: Пробой файрвола «Био-Реестр»',
      topic: 'Цикл for, списки и условие if',
      reward: 1200,
      tracePerSec: 4.8,
      minProxies: 2,
      sender: 'ПРИЗРАК // СОПРОТИВЛЕНИЕ',
      brief: [
        'Мы внутри периметра! Файрвол BioSynth трассирует быстрее — советую купить апгрейд на Чёрном рынке и проложить 2–4 прокси.',
        'Вызови ports = scan_ports() — получишь список активных каналов.',
        'Пройди циклом for по списку и вызови block_port(p) только для портов, где есть "bio" (например, if "bio" in p:).'
      ],
      starter:
        '# 1. Подключись к узлу «БИОСИНТ // ФАЙРВОЛ» через прокси\n' +
        'ports = scan_ports()\n' +
        'print("Сканирование:", ports)\n' +
        '# Напиши цикл for p in ports: и if "bio" in p: block_port(p)\n',
      hint: 'Используй цикл: for p in ports: с отступом 4 пробела напиши if "bio" in p: и ещё +4 пробела block_port(p). Обычные порты ("ok:...") трогать нельзя!',
      ports: ['ok:80', 'bio:443', 'ok:22', 'bio:8080', 'ok:53', 'bio:9001']
    }
  ];

  function defaultState() {
    return {
      act: 'school',        // 'school' | 'night'
      schoolDone: false,
      credits: 0,
      completed: [],        // ['c1', 'c2']
      upgrades: [],         // ['proxy_v2', 'cpu_4ghz']
      activeContract: 'c1',
      route: ['school_gw'], // selected proxy node ids
      logsDirty: false
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(defaultState(), parsed);
    } catch (_) {
      return defaultState();
    }
  }

  function saveState(st) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        act: st.act,
        schoolDone: st.schoolDone,
        credits: st.credits,
        completed: st.completed,
        upgrades: st.upgrades,
        activeContract: st.activeContract,
        route: st.route,
        logsDirty: st.logsDirty
      }));
    } catch (_) { /* private mode / sandbox fallback */ }

    // Мягкая интеграция с Паспортом ПедОбраза, если игра запущена на app.педобраз.рф
    if (root.pbPassport && typeof root.pbPassport.recordSolve === 'function') {
      try {
        if (st.completed.length > 0) {
          root.pbPassport.recordSolve('uplink-python', st.completed[st.completed.length - 1]);
        }
      } catch (_) {}
    }
  }

  root.UplinkData = {
    NETWORK_NODES,
    UPGRADES,
    SCHOOL_MISSION,
    NIGHT_CONTRACTS,
    defaultState,
    loadState,
    saveState
  };
})(typeof window !== 'undefined' ? window : globalThis);
