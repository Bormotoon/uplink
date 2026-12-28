/*
 * engine/procgen.js — детерминированный роглайт-генератор учебных заданий (без DOM!)
 * Генерирует уникальные для каждого прохождения (по runSeed):
 * - 4 школьных урока ФРП 1.1 (Шины, Рентген из реального каталога, Память/своп, КР 8 задач)
 * - 6 заказов на ДЗ с процедурными мини-задачами для режима «Уникально»
 * - 7 уникальных кейсов ремонта ПК (включая wrongRam и bootPriority)
 * - 6 ежедневных микрособытий в каноне мира (без спойлеров)
 * - 4 процедурных Python-контракта UPLINK с шаблонами # TODO
 * - Учебный справочник «Конспект 10 кл. · Тема 1.1» (5 разделов)
 */
(function (root) {
  'use strict';

  function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function pick(arr, rng) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function pickN(arr, n, rng) {
    return shuffle(arr, rng).slice(0, Math.min(n, arr.length));
  }

  // ==================== УЧЕБНЫЙ СПРАВОЧНИК (5 РАЗДЕЛОВ) ====================
  const STUDY_GUIDE = [
    {
      id: 'von_neumann',
      title: '1. Архитектура фон Неймана и шины',
      items: [
        'Принцип хранимой программы: команды и данные лежат в одной оперативной памяти (ОЗУ) и кодируются двоично.',
        'Процессор (CPU) = АЛУ (арифметика и логика) + УУ (устройство управления) + регистры (сверхбыстрая память внутри ядра).',
        'Шина адресов (однонаправленная от CPU): передаёт номер ячейки ОЗУ, к которой идёт обращение.',
        'Шина данных (двунаправленная): переносит сами команды и байты между CPU, ОЗУ и контроллерами I/O.',
        'Шина управления: передаёт сигналы чтения/записи (R/W), прерывания и тактовую синхронизацию.'
      ]
    },
    {
      id: 'cpu_compat',
      title: '2. Сокеты, совместимость и TDP',
      items: [
        'Сокет CPU и материнской платы должен совпадать строго: AM4 (Ryzen/Athlon), LGA1200 (Core i3-10100), LGA1155 (Core i3-2100).',
        'Поколение ОЗУ несовместимо физически и по напряжению: DDR3 не встанет в слот DDR4 (и наоборот).',
        'Накопители M.2 NVMe требуют слот M.2 на плате; старые платы (например, Office H61M) поддерживают только SATA.',
        'Расчёт блока питания (БП): суммируй TDP CPU (с учётом разгона +25..60%) + плата (~25–30 Вт) + RAM (~5 Вт) + диск (~5 Вт) и бери БП с запасом.'
      ]
    },
    {
      id: 'memory_swap',
      title: '3. Иерархия памяти и файл подкачки (Swap)',
      items: [
        'От самой быстрой к самой медленной: Регистры CPU → Кэш L1/L2/L3 → ОЗУ (RAM) → SSD (NVMe/SATA) → HDD.',
        'ПЗУ (ROM / Flash) энергонезависимо и хранит прошивку BIOS/UEFI и тест POST.',
        'ОЗУ (RAM) энергозависимо: при выключении питания данные стираются.',
        'Если занято ≥ 85% ОЗУ, ОС сбрасывает страницы в файл подкачки (swap) на диск. На HDD случайное чтение в десятки раз медленнее SSD, поэтому ПК «фризит». При 100% ОЗУ наступает OOM / BSOD.'
      ]
    },
    {
      id: 'cooling_bios',
      title: '4. Охлаждение, BIOS/UEFI и разгон (OC)',
      items: [
        'Термопаста заполняет микрозазоры между крышкой CPU и радиатором кулера. Без неё температура за 10–15 с взлетает выше 105 °C → Thermal Shutdown.',
        'Мощность рассеивания кулера (Вт) должна быть не ниже TDP процессора (с запасом под разгон).',
        'В BIOS Setup нужно выставить Boot Priority: Drive (SSD/HDD), иначе при загрузке появится NO BOOTABLE DEVICE FOUND.',
        'Разгон (OC) доступен только на связке платы и CPU с поддержкой OC (например, B450M + Ryzen 3200G) и сильно повышает нагрев и потребление.'
      ]
    },
    {
      id: 'post_codes',
      title: '5. Диагностика по сигналам POST',
      items: [
        'Тишина, кулеры не крутятся: нет БП, брак БП, не подключён 24-pin ATX или кнопка PWR_SW.',
        'Искра и отключение: перегрузка БП (суммарный TDP выше безопасной мощности БП).',
        'Кулеры крутятся, экран чёрный, писков нет: забыт кабель 4/8-pin CPU или неисправен процессор / плата.',
        '3 коротких писка (440 Гц): отсутствует, отошла или неисправна планка ОЗУ (RAM).',
        '1 короткий писк (880 Гц): базовое железо исправно, POST пройден, вход в BIOS.'
      ]
    }
  ];

  // ==================== УРОК 1: ПУЛ ВОПРОСОВ ПО ФОН НЕЙМАНУ ====================
  const LESSON_1_POOL = [
    {
      id: 'bus_addr',
      node: 'bus_addr',
      prompt: 'Передаёт номер ячейки оперативной памяти (однонаправленная от CPU)',
      options: ['Шина адресов', 'Шина данных', 'Шина управления', 'Шина питания'],
      correct: 'Шина адресов',
      explain: 'Адресная шина задаёт номер ячейки памяти, к которой обращается процессор.'
    },
    {
      id: 'bus_data',
      node: 'bus_data',
      prompt: 'Переносит сами команды и обрабатываемые байты между CPU, RAM и I/O (двунаправленная)',
      options: ['Шина адресов', 'Шина данных', 'Шина управления', 'BIOS ROM'],
      correct: 'Шина данных',
      explain: 'Шина данных двунаправленная: по ней байты идут и из памяти в CPU, и обратно.'
    },
    {
      id: 'bus_ctrl',
      node: 'bus_ctrl',
      prompt: 'Передаёт управляющие сигналы чтения/записи (R/W), прерывания и тактовую синхронизацию',
      options: ['Шина адресов', 'Шина данных', 'Шина управления', 'SATA-контроллер'],
      correct: 'Шина управления',
      explain: 'Шина управления координирует обмен: чтение, запись, прерывания и такт.'
    },
    {
      id: 'unit_alu',
      node: 'cpu',
      prompt: 'Узел процессора, выполняющий арифметические и логические операции над регистрами',
      options: ['АЛУ (ALU)', 'ПЗУ (ROM)', 'Южный мост', 'Кэш L3'],
      correct: 'АЛУ (ALU)',
      explain: 'Арифметико-логическое устройство (АЛУ) выполняет вычисления и побитовые операции.'
    },
    {
      id: 'unit_cu',
      node: 'cpu',
      prompt: 'Узел процессора, который декодирует очередную команду и координирует работу остальных блоков',
      options: ['Устройство управления (УУ)', 'АЛУ (ALU)', 'Оперативная память (ОЗУ)', 'Шина питания'],
      correct: 'Устройство управления (УУ)',
      explain: 'УУ извлекает команду из памяти, расшифровывает её и подаёт управляющие сигналы.'
    },
    {
      id: 'unit_reg',
      node: 'cpu',
      prompt: 'Самые быстрые ячейки памяти внутри самого процессора для текущих операндов',
      options: ['Регистры процессора', 'Жёсткий диск (HDD)', 'ПЗУ (BIOS ROM)', 'Файл подкачки (Swap)'],
      correct: 'Регистры процессора',
      explain: 'Регистры работают на тактовой частоте ядра — быстрее кэша и ОЗУ.'
    },
    {
      id: 'unit_rom',
      node: 'mem',
      prompt: 'Энергонезависимая память на плате, где хранится программа начальной загрузки BIOS/UEFI',
      options: ['ПЗУ (ROM / Flash)', 'ОЗУ (RAM)', 'Регистр флагов', 'Шина адресов'],
      correct: 'ПЗУ (ROM / Flash)',
      explain: 'ПЗУ сохраняет прошивку BIOS и тест POST даже при выключенном питании.'
    },
    {
      id: 'unit_ram',
      node: 'mem',
      prompt: 'Энергозависимая память, в которой одновременно хранятся выполняемые программы и их данные',
      options: ['ОЗУ (RAM)', 'ПЗУ (ROM)', 'АЛУ (ALU)', 'Контроллер SATA'],
      correct: 'ОЗУ (RAM)',
      explain: 'По принципу хранимой программы фон Неймана код и данные активных задач лежат в ОЗУ.'
    },
    {
      id: 'unit_io',
      node: 'io',
      prompt: 'Обеспечивает обмен между системной шиной и внешними устройствами (диск, сеть, клавиатура)',
      options: ['Контроллеры ввода-вывода (I/O)', 'Регистр команд', 'АЛУ (ALU)', 'Термопаста'],
      correct: 'Контроллеры ввода-вывода (I/O)',
      explain: 'Контроллеры I/O согласуют скорость и протоколы периферии с системной шиной.'
    },
    {
      id: 'principle_stored',
      node: 'mem',
      prompt: 'Что означает принцип хранимой программы в архитектуре фон Неймана?',
      options: [
        'Команды и данные хранятся в одной памяти и имеют одинаковое двоичное представление',
        'Программы хранятся только на съёмных дисках и не загружаются в ОЗУ',
        'Процессор может выполнять только арифметику без условных переходов',
        'Память адресов и память данных физически изолированы навсегда'
      ],
      correct: 'Команды и данные хранятся в одной памяти и имеют одинаковое двоичное представление',
      explain: 'Единая память для команд и данных позволяет компьютеру гибко менять выполняемые программы.'
    }
  ];

  function generateLesson1(seed, baseLesson) {
    const rng = makeRng((seed ^ 0x1111) >>> 0);
    // Всегда включаем 3 шины (адресов/данных/управления) + 2 случайных узла/принципа из пула
    const core = LESSON_1_POOL.slice(0, 3);
    const extra = pickN(LESSON_1_POOL.slice(3), 2, rng);
    const pairs = shuffle([...core, ...extra], rng).map(q => ({
      id: q.id,
      node: q.node,
      prompt: q.prompt,
      options: shuffle(q.options, rng),
      correct: q.correct,
      explain: q.explain
    }));
    const cheatHint = 'Шпаргалка: ' + pairs.map((p, i) => `${i + 1}) ${p.correct}`).join('; ') + '.';
    return Object.assign({}, baseLesson, { pairs, cheatHint });
  }

  // ==================== УРОК 2: ПРОЦЕДУРНЫЙ «РЕНТГЕН СИСТЕМНИКА» ====================
  function generateLesson2(seed, baseLesson, partsCatalog) {
    const rng = makeRng((seed ^ 0x2222) >>> 0);
    const all = partsCatalog ? partsCatalog.ALL_PARTS : [];
    const byCat = (cat) => all.filter(p => p.category === cat);
    const mbs = byCat('mb');
    const cpus = byCat('cpu');
    const rams = byCat('ram');
    const psus = byCat('psu');
    const storages = byCat('storage');

    if (!mbs.length || !cpus.length || !rams.length) return baseLesson;

    // 1. Конфликт сокета (случайная плата + CPU другого сокета)
    const mb1 = pick(mbs, rng);
    const badCpu1 = pick(cpus.filter(c => c.socket !== mb1.socket), rng);
    const goodRam1 = pick(rams.filter(r => r.ramType === mb1.ramType), rng);
    const goodPsu1 = pick(psus.filter(p => p.maxWatts >= 400), rng);
    const bSocket = {
      id: 'xray_socket',
      title: 'Сборка (Конфигурация офиса)',
      items: shuffle([
        { key: 'mb', label: `Материнка: ${mb1.name} (${mb1.socket}, ${mb1.ramType})`, faulty: false },
        {
          key: 'cpu',
          label: `Процессор: ${badCpu1.name} (${badCpu1.socket})`,
          faulty: true,
          reason: `Несовместимый сокет: CPU ${badCpu1.socket} физически не встанет в плату ${mb1.socket}!`
        },
        { key: 'ram', label: `Память: ${goodRam1.name} (${goodRam1.ramType})`, faulty: false },
        { key: 'psu', label: `БП: ${goodPsu1.name} (до ${goodPsu1.maxWatts}W)`, faulty: false }
      ], rng)
    };

    // 2. Конфликт поколения ОЗУ (DDR3 vs DDR4)
    const mb2 = pick(mbs, rng);
    const goodCpu2 = pick(cpus.filter(c => c.socket === mb2.socket), rng);
    const badRam2 = pick(rams.filter(r => r.ramType !== mb2.ramType), rng);
    const goodSt2 = pick(storages.filter(s => s.iface === 'SATA'), rng);
    const bRam = {
      id: 'xray_ram',
      title: 'Сборка (Домашний бюджетный ПК)',
      items: shuffle([
        { key: 'mb', label: `Материнка: ${mb2.name} (${mb2.socket}, ${mb2.ramType})`, faulty: false },
        { key: 'cpu', label: `Процессор: ${goodCpu2.name} (${goodCpu2.socket}, ${goodCpu2.tdp}W)`, faulty: false },
        {
          key: 'ram',
          label: `Память: ${badRam2.name} (${badRam2.ramType})`,
          faulty: true,
          reason: `Конфликт поколений ОЗУ: ${badRam2.ramType} несовместима со слотом ${mb2.ramType}!`
        },
        { key: 'ssd', label: `Диск: ${goodSt2.name} (${goodSt2.iface})`, faulty: false }
      ], rng)
    };

    // 3. Конфликт интерфейса накопителя (M.2 на плате без M.2)
    const mbNoM2 = pick(mbs.filter(m => !m.hasM2), rng) || mbs[0];
    const goodCpu3 = pick(cpus.filter(c => c.socket === mbNoM2.socket), rng);
    const goodRam3 = pick(rams.filter(r => r.ramType === mbNoM2.ramType), rng);
    const badNvme3 = pick(storages.filter(s => s.iface === 'M.2'), rng);
    const bStorage = {
      id: 'xray_iface',
      title: 'Сборка (Апгрейд старого ПК)',
      items: shuffle([
        { key: 'mb', label: `Материнка: ${mbNoM2.name} (${mbNoM2.socket}, ${mbNoM2.ramType}, только SATA)`, faulty: false },
        { key: 'cpu', label: `Процессор: ${goodCpu3.name} (${goodCpu3.socket})`, faulty: false },
        { key: 'ram', label: `Память: ${goodRam3.name} (${goodRam3.ramType})`, faulty: false },
        {
          key: 'ssd',
          label: `Диск: ${badNvme3.name} (интерфейс ${badNvme3.iface})`,
          faulty: true,
          reason: `На плате ${mbNoM2.name} нет слота M.2 — нужен накопитель SATA!`
        }
      ], rng)
    };

    // 4. Конфликт мощности БП (суммарный TDP с разгоном > мощности старого БП)
    const mb4 = pick(mbs.filter(m => m.supportsOc), rng) || mbs[0];
    const cpu4 = pick(cpus.filter(c => c.socket === mb4.socket), rng);
    const ram4 = pick(rams.filter(r => r.ramType === mb4.ramType), rng);
    const totalW = (mb4.tdp || 30) + Math.round((cpu4.tdp || 65) * 1.4) + (ram4.tdp || 5) + 35; // с запасом под нагрузку/видео
    const weakMax = Math.max(90, totalW - 35);
    const bPsu = {
      id: 'xray_psu',
      title: 'Сборка (Стенд под разгон)',
      items: shuffle([
        { key: 'mb', label: `Материнка: ${mb4.name} (${mb4.socket}, ${mb4.ramType}, ${mb4.tdp}W)`, faulty: false },
        { key: 'cpu', label: `Процессор: ${cpu4.name} (${cpu4.socket}, под разгоном ~${Math.round(cpu4.tdp * 1.4)}W)`, faulty: false },
        { key: 'ram', label: `Память: ${ram4.name} (${ram4.ramType})`, faulty: false },
        {
          key: 'psu',
          label: `БП: Старый Noname ${weakMax}W (макс. нагрузка ${weakMax}W)`,
          faulty: true,
          reason: `Перегрузка БП: суммарное потребление (~${totalW}W) превышает лимит блока питания (${weakMax}W)!`
        }
      ], rng)
    };

    const builds = shuffle([bSocket, bRam, bStorage, bPsu], rng).map((b, idx) => ({
      id: b.id,
      title: `Сборка #${idx + 1} — ${b.title.replace(/^Сборка\s*/, '')}`,
      items: b.items
    }));

    const cheatHint = 'Шпаргалка: ' + builds.map((b, i) => {
      const f = b.items.find(it => it.faulty);
      return `${i + 1}) ${f ? f.label.split(':')[0] + ' — ' + f.reason : ''}`;
    }).join(' ');

    return Object.assign({}, baseLesson, {
      brief: `Найдите по 1 критической несовместимости в каждой из ${builds.length} тестовых сборок за отведённое время.`,
      baseTimeSec: 75,
      builds,
      cheatHint
    });
  }

  // ==================== УРОК 3: ПРОЦЕДУРНАЯ БАЛАНСИРОВКА ОЗУ ====================
  const BG_PROCESS_POOL = [
    { id: 'browser_tabs', name: 'browser.exe (32 вкладки)', ramGb: 1.1 },
    { id: 'os_updater', name: 'chmos_update_svc (Утечка)', ramGb: 0.7 },
    { id: 'disk_indexer', name: 'hdd_indexer (100% диск)', ramGb: 0.5 },
    { id: 'telemetry_daemon', name: 'biosynth_telemetry_d', ramGb: 0.6 },
    { id: 'media_cache', name: 'video_preload_cache', ramGb: 0.8 },
    { id: 'print_spool', name: 'net_print_spooler (Завис)', ramGb: 0.4 }
  ];

  const MEM_CONCEPT_POOL = [
    {
      prompt: 'Почему при нехватке ОЗУ компьютер на HDD начинает «фризить» сильнее, чем на SSD?',
      options: [
        'Сброс страниц в файл подкачки (swap) на медленном HDD в десятки раз дольше случайного чтения на SSD',
        'Процессор отключает все ядра кроме одного при использовании HDD',
        'HDD не поддерживает адресацию выше 2 ГБ памяти'
      ],
      correct: 'Сброс страниц в файл подкачки (swap) на медленном HDD в десятки раз дольше случайного чтения на SSD',
      explain: 'Swap переносит страницы ОЗУ на диск; у HDD большое время поиска дорожки, поэтому система тормозит.'
    },
    {
      prompt: 'Что произойдёт, если завершить (kill -9) процесс ядра ОС (kernel) ради освобождения ОЗУ?',
      options: [
        'Система аварийно остановится (Kernel Panic / BSOD), так как ядро управляет памятью и процессами',
        'Компьютер ускорится на 30% без потери данных',
        'Процессор автоматически перенесёт ядро в кэш L1'
      ],
      correct: 'Система аварийно остановится (Kernel Panic / BSOD), так как ядро управляет памятью и процессами',
      explain: 'Ядро ОС — критический процесс: без него невозможна работа ни одной программы.'
    },
    {
      prompt: 'Какая память в иерархии ПК быстрее всего отвечает процессору, но имеет наименьший объём?',
      options: [
        'Регистры CPU и кэш L1',
        'Оперативная память DDR4',
        'Твердотельный накопитель M.2 NVMe'
      ],
      correct: 'Регистры CPU и кэш L1',
      explain: 'Регистры и кэш L1 находятся на кристалле процессора и работают с минимальной задержкой.'
    }
  ];

  function generateLesson3(seed, baseLesson) {
    const rng = makeRng((seed ^ 0x3333) >>> 0);
    const configs = [
      { total: 4.0, kernel: 1.2, ide: 0.6, target: 2.7, scale: 1.0 },
      { total: 6.0, kernel: 1.4, ide: 0.8, target: 4.0, scale: 1.4 },
      { total: 8.0, kernel: 1.6, ide: 1.0, target: 5.4, scale: 1.8 }
    ];
    const cfg = pick(configs, rng);
    const chosenBg = pickN(BG_PROCESS_POOL, 3, rng).map(p => ({
      id: p.id,
      name: p.name,
      ramGb: Math.round(p.ramGb * cfg.scale * 10) / 10,
      essential: false
    }));
    // Калибруем первый фоновый процесс так, чтобы суммарная RAM была в зоне свопа (~95-99%)
    const sumNow = cfg.kernel + cfg.ide + chosenBg.reduce((s, p) => s + p.ramGb, 0);
    const want = Math.round(cfg.total * 0.96 * 10) / 10;
    const diff = Math.round((want - sumNow) * 10) / 10;
    chosenBg[0].ramGb = Math.max(0.5, Math.round((chosenBg[0].ramGb + diff) * 10) / 10);

    const processes = [
      { id: 'kernel', name: 'kernel (Ядро чМ.ОСь)', ramGb: cfg.kernel, essential: true },
      { id: 'python_ide', name: 'python_ide (Среда урока)', ramGb: cfg.ide, essential: true },
      ...chosenBg
    ];

    const conceptQ = pick(MEM_CONCEPT_POOL, rng);
    const quizQuestion = {
      prompt: conceptQ.prompt,
      options: shuffle(conceptQ.options, rng),
      correct: conceptQ.correct,
      explain: conceptQ.explain
    };

    // Второй вопрос — процедурная арифметика ОЗУ
    const qTotal = pick([4, 8], rng);
    const qKernel = 1.2;
    const qBrowser = pick([0.8, 1.0, 1.2], rng);
    const qIde = 0.6;
    const qUplink = qTotal === 8 ? pick([1.4, 1.8, 2.2], rng) : pick([0.6, 0.8, 1.0], rng);
    const qUsed = Math.round((qKernel + qBrowser + qIde + qUplink) * 10) / 10;
    const qFree = Math.round((qTotal - qUsed) * 10) / 10;
    const qPct = Math.round((qUsed / qTotal) * 100);
    const swapTag = qPct >= 85 ? ' (зона свопа!)' : ' (норма)';
    const correctCalc = `${qFree.toFixed(1)} ГБ${swapTag}`;
    const d1 = `${Math.max(0.2, qFree + 0.6).toFixed(1)} ГБ (норма)`;
    const d2 = `${Math.max(0.1, qFree - 0.3).toFixed(1)} ГБ (OOM)`;
    const d3 = `${(qTotal - qKernel).toFixed(1)} ГБ (норма)`;

    const calcQuestion = {
      id: 'mem_calc',
      prompt: `На ПК установлено ${qTotal} ГБ ОЗУ. Запущены: ядро (${qKernel} ГБ), браузер (${qBrowser} ГБ), IDE (${qIde} ГБ) и сканер (${qUplink} ГБ). Сколько ОЗУ свободно?`,
      options: shuffle([correctCalc, d1, d2, d3], rng),
      correct: correctCalc,
      explain: `Занято ${qKernel} + ${qBrowser} + ${qIde} + ${qUplink} = ${qUsed.toFixed(1)} ГБ (${qPct}%). Свободно ${qTotal} − ${qUsed.toFixed(1)} = ${qFree.toFixed(1)} ГБ.`
    };

    const cheatHint = `Шпаргалка: убей фоновые процессы (${chosenBg.map(p => p.name.split(' ')[0]).join(', ')}), оставь kernel и python_ide. Ответ 1: «${quizQuestion.correct.slice(0, 42)}…»; Ответ 2: ${correctCalc}.`;

    return Object.assign({}, baseLesson, {
      brief: `Школьный ПК (${cfg.total.toFixed(1)} ГБ RAM, HDD) ушёл в жёсткий своп и тормозит. Закрой лишние фоновые процессы, чтобы освободить RAM до ${cfg.target.toFixed(1)} ГБ и ниже, НЕ закрывая Ядро ОС и Среду Python!`,
      ramTotalGb: cfg.total,
      targetMaxGb: cfg.target,
      processes,
      quizQuestion,
      calcQuestion,
      cheatHint
    });
  }

  // ==================== УРОК 4 (ПЯТНИЦА): ПРОЦЕДУРНАЯ КР (8 ЗАДАЧ) ====================
  function generateLesson4(seed, baseLesson, partsCatalog) {
    const rng = makeRng((seed ^ 0x4444) >>> 0);
    const all = partsCatalog ? partsCatalog.ALL_PARTS : [];
    const mbs = all.filter(p => p.category === 'mb');
    const cpus = all.filter(p => p.category === 'cpu');

    // Q1: POST-диагностика (случайная из 4)
    const postPool = [
      {
        prompt: '[POST] При включении ПК кулеры крутятся, экран чёрный, спикер выдаёт 3 коротких писка. Что проверять в первую очередь?',
        options: ['Оперативную память (RAM)', 'Кабель SATA накопителя', 'Термопасту под кулером', 'Кнопку питания PWR_SW'],
        correct: 'Оперативную память (RAM)',
        explain: '3 коротких писка POST (440 Гц) — классический код ошибки или отсутствия ОЗУ.'
      },
      {
        prompt: '[POST] После нажатия POWER ON кулеры крутятся, но экран чёрный и спикер вообще молчит. Кабель 24-pin подключён. Что забыли?',
        options: ['Кабель 4/8-pin питания процессора (CPU)', 'Выставить Boot Priority в BIOS', 'Подключить кабель SATA к диску', 'Очистить файл подкачки (swap)'],
        correct: 'Кабель 4/8-pin питания процессора (CPU)',
        explain: 'Без дополнительного питания 4/8-pin CPU процессор не инициализируется и POST не запускается.'
      },
      {
        prompt: '[POST] После нажатия кнопки питания полная тишина: вентиляторы даже не дёргаются. Что проверяем первым делом?',
        options: ['Блок питания, кабель 24-pin ATX и разъём PWR_SW', 'Порядок загрузки в BIOS', 'Частоту оперативной памяти DDR4', 'Наличие слота M.2 NVMe'],
        correct: 'Блок питания, кабель 24-pin ATX и разъём PWR_SW',
        explain: 'Отсутствие старта кулеров означает обрыв цепи питания или неподключённую кнопку запуска.'
      }
    ];
    const q1Raw = pick(postPool, rng);

    // Q2: Процедурный расчёт TDP + разгон
    const cpuTdp = pick([65, 95, 105], rng);
    const ocPct = pick([25, 40, 60], rng);
    const mbTdp = 30;
    const otherTdp = 15;
    const peakTdp = Math.round(cpuTdp * (1 + ocPct / 100)) + mbTdp + otherTdp;
    const safePsu = peakTdp <= 220 ? 'AeroVolt 450W (реально 400W)' : 'TitanPower 600W (реально 550W)';
    const weakPsu = `Noname ${Math.max(120, peakTdp - 45)}W б/у`;
    const q2Raw = {
      prompt: `[Расчёт TDP] CPU (${cpuTdp}W, при разгоне +${ocPct}%) + плата (${mbTdp}W) + RAM/SSD (${otherTdp}W) ≈ ${peakTdp}W. Какой БП безопасен с запасом?`,
      options: [safePsu, weakPsu, 'Любой без линии 12V', 'БП не влияет на разгон'],
      correct: safePsu,
      explain: `Пиковое потребление ~${peakTdp}W — нужен исправный БП с реальной мощностью выше нагрузки с запасом.`
    };

    // Q3: Охлаждение / термопаста
    const coolPool = [
      {
        prompt: '[Охлаждение] Вы поставили кулер на CPU без термопасты. Что произойдёт в BIOS через 10–15 секунд?',
        options: ['Температура взлетит выше 100 °C и сработает Thermal Shutdown', 'Компьютер выдаст 3 писка POST', 'Не определится SSD-диск', 'Уменьшится объём ОЗУ вдвое'],
        correct: 'Температура взлетит выше 100 °C и сработает Thermal Shutdown',
        explain: 'Без термопасты тепло не отводится от крышки CPU к радиатору — срабатывает тепловая защита.'
      },
      {
        prompt: '[Охлаждение] На процессор с TDP 95W поставили слабый кулер на 65W и забили радиатор пылью. Что будет под нагрузкой?',
        options: ['Троттлинг и перегрев вплоть до аварийного выключения', 'Увеличится скорость чтения с SSD', 'Появится ошибка NO BOOTABLE DEVICE', 'Материнская плата сменит сокет'],
        correct: 'Троттлинг и перегрев вплоть до аварийного выключения',
        explain: 'Кулер должен рассеивать мощность не ниже TDP процессора; пыль дополнительно ухудшает теплоотвод.'
      }
    ];
    const q3Raw = pick(coolPool, rng);

    // Q4: Память (ПЗУ / ОЗУ / Кэш)
    const memPool = [
      {
        prompt: '[Память] Где хранится базовая программа самотестирования POST и начальной загрузки BIOS/UEFI?',
        options: ['В энергонезависимом ПЗУ (ROM / Flash) на материнской плате', 'В регистрах АЛУ процессора', 'В оперативной памяти ОЗУ', 'В кэше L1'],
        correct: 'В энергонезависимом ПЗУ (ROM / Flash) на материнской плате',
        explain: 'Прошивка BIOS/UEFI хранится в микросхеме ПЗУ (Flash ROM) на материнской плате.'
      },
      {
        prompt: '[Память] Какая память очищается сразу после отключения питания компьютера?',
        options: ['Оперативная память (ОЗУ / RAM)', 'Твердотельный диск SSD', 'Микросхема BIOS (Flash ROM)', 'Жёсткий диск HDD'],
        correct: 'Оперативная память (ОЗУ / RAM)',
        explain: 'ОЗУ энергозависимо — для сохранения данных используется постоянная память (SSD/HDD).'
      }
    ];
    const q4Raw = pick(memPool, rng);

    // Q5: Процедурная пара совместимости из реального каталога ALL_PARTS
    let q5Raw;
    if (mbs.length && cpus.length) {
      const okMb = pick(mbs, rng);
      const okCpu = pick(cpus.filter(c => c.socket === okMb.socket), rng);
      const okStr = `${okMb.name} (${okMb.socket}) + ${okCpu.name} (${okCpu.socket})`;
      const badPairs = [];
      for (const m of shuffle(mbs, rng)) {
        for (const c of shuffle(cpus, rng)) {
          if (m.socket !== c.socket && badPairs.length < 3) {
            const label = `${m.name} (${m.socket}) + ${c.name} (${c.socket})`;
            if (!badPairs.includes(label)) badPairs.push(label);
          }
        }
      }
      q5Raw = {
        prompt: '[Совместимость] Какая пара «Материнка + CPU» совместима по сокету?',
        options: [okStr, ...badPairs],
        correct: okStr,
        explain: `Оба компонента используют одинаковый сокет ${okMb.socket}.`
      };
    } else {
      q5Raw = baseLesson.questions[4];
    }

    // Q6: Процедурный расчёт ОЗУ и свопа
    const totalGb = pick([4, 8], rng);
    const kGb = 1.2;
    const bGb = pick([1.0, 1.2], rng);
    const tGb = 0.6;
    const uGb = totalGb === 4 ? 0.8 : pick([2.4, 3.0], rng);
    const usedGb = Math.round((kGb + bGb + tGb + uGb) * 10) / 10;
    const freeGb = Math.round((totalGb - usedGb) * 10) / 10;
    const pct = Math.round((usedGb / totalGb) * 100);
    const ans6 = `${freeGb.toFixed(1)} ГБ (${pct >= 85 ? `зона свопа ${pct}%!` : `занято ${pct}%`})`;
    const q6Raw = {
      prompt: `[Расчёт объёма] На ПК ${totalGb} ГБ ОЗУ. Ядро занимает ${kGb} ГБ, браузер ${bGb} ГБ, редактор ${tGb} ГБ, сканер ${uGb} ГБ. Сколько ГБ свободно?`,
      options: [
        ans6,
        `${(freeGb + 1.0).toFixed(1)} ГБ`,
        `${Math.max(0.1, freeGb + 0.5).toFixed(1)} ГБ`,
        '0 ГБ (OOM уже наступил)'
      ],
      correct: ans6,
      explain: `Сумма процессов: ${usedGb.toFixed(1)} ГБ из ${totalGb} ГБ (${pct}%). Остаток: ${freeGb.toFixed(1)} ГБ.`
    };

    // Q7: Архитектура фон Неймана
    const vnQ = pick(LESSON_1_POOL.slice(0, 6), rng);
    const q7Raw = {
      prompt: `[Архитектура] ${vnQ.prompt}:`,
      options: vnQ.options.slice(),
      correct: vnQ.correct,
      explain: vnQ.explain
    };

    // Q8: BIOS / Накопитель
    const biosPool = [
      {
        prompt: '[BIOS] ПК прошёл POST (1 короткий писк), но выдал «NO BOOTABLE DEVICE FOUND». Кабель SATA подключён. Что проверить в BIOS?',
        options: ['Параметр Boot Priority (выставить загрузку с Drive)', 'Увеличить разгон CPU до +30%', 'Отключить вентилятор кулера', 'Удалить микросхему ПЗУ'],
        correct: 'Параметр Boot Priority (выставить загрузку с Drive)',
        explain: 'Если первым устройством загрузки стоит USB/PXE вместо накопителя, ОС с диска не стартует.'
      },
      {
        prompt: '[Интерфейсы] Чем отличается накопитель M.2 NVMe от классического SATA SSD?',
        options: ['Подключается в слот M.2 напрямую к шине PCIe и работает значительно быстрее SATA', 'Работает только с памятью DDR3', 'Не требует установки операционной системы', 'Подключается кабелем 4-pin CPU'],
        correct: 'Подключается в слот M.2 напрямую к шине PCIe и работает значительно быстрее SATA',
        explain: 'NVMe использует высокоскоростную шину PCIe через разъём M.2, но требует наличия этого слота на плате.'
      }
    ];
    const q8Raw = pick(biosPool, rng);

    const rawList = [q1Raw, q2Raw, q3Raw, q4Raw, q5Raw, q6Raw, q7Raw, q8Raw];
    const questions = rawList.map((q, idx) => ({
      id: `q${idx + 1}`,
      prompt: `${idx + 1}/${rawList.length} ${q.prompt}`,
      options: shuffle(q.options, rng),
      correct: q.correct,
      explain: q.explain
    }));

    const cheatHint = 'Шпаргалка: ' + questions.map((q, i) => `${i + 1}) ${q.correct}`).join('; ') + '.';
    return Object.assign({}, baseLesson, {
      title: `Контрольная работа по теме 1.1 (${questions.length} задач)`,
      brief: `Итоговая КР недели! ${questions.length} вопросов по архитектуре, совместимости, POST-кодам, BIOS и расчётам. Оценка «5» принесёт +1 000 ₽ премии от родителей.`,
      baseTimeSec: 150,
      questions,
      cheatHint
    });
  }

  // ==================== ПРОЦЕДУРНЫЕ ЗАКАЗЫ НА ДЗ (С МИНИ-ЗАДАЧАМИ) ====================
  function generateHomeworkPool(seed, partsCatalog) {
    const rng = makeRng((seed ^ 0x5555) >>> 0);
    const all = partsCatalog ? partsCatalog.ALL_PARTS : [];
    const mbs = all.filter(p => p.category === 'mb');
    const cpus = all.filter(p => p.category === 'cpu');

    function makeTdpMini() {
      const c = pick([35, 65, 95], rng);
      const m = pick([25, 30], rng);
      const r = 5;
      const d = pick([3, 5, 8], rng);
      const sum = c + m + r + d;
      const ans = `${sum} Вт`;
      return {
        prompt: `Посчитай суммарный TDP: CPU ${c} Вт + плата ${m} Вт + RAM ${r} Вт + диск ${d} Вт.`,
        options: shuffle([ans, `${sum + 15} Вт`, `${sum - 10} Вт`, `${c + m} Вт`], rng),
        correct: ans,
        explain: `${c} + ${m} + ${r} + ${d} = ${sum} Вт.`
      };
    }

    function makeRamMini() {
      const total = pick([4, 8], rng);
      const u1 = 1.2;
      const u2 = pick([0.8, 1.0, 1.4], rng);
      const u3 = pick([0.6, 0.8], rng);
      const free = Math.round((total - u1 - u2 - u3) * 10) / 10;
      const ans = `${free.toFixed(1)} ГБ`;
      return {
        prompt: `Из ${total} ГБ ОЗУ занято ${u1} ГБ + ${u2} ГБ + ${u3} ГБ. Сколько ОЗУ свободно?`,
        options: shuffle([ans, `${(free + 0.6).toFixed(1)} ГБ`, `${Math.max(0.2, free - 0.4).toFixed(1)} ГБ`, `${total - 1}.0 ГБ`], rng),
        correct: ans,
        explain: `${total} − (${u1} + ${u2} + ${u3}) = ${free.toFixed(1)} ГБ.`
      };
    }

    function makeCompatMini() {
      if (!mbs.length || !cpus.length) return makeTdpMini();
      const mb = pick(mbs, rng);
      const good = pick(cpus.filter(c => c.socket === mb.socket), rng);
      const bads = pickN(cpus.filter(c => c.socket !== mb.socket), 2, rng);
      const opts = [good.name + ` (${good.socket})`, ...bads.map(b => b.name + ` (${b.socket})`)];
      while (opts.length < 3) opts.push('Core i9-9900 (LGA1151)');
      return {
        prompt: `Какой процессор подойдёт к материнской плате ${mb.name} (${mb.socket})?`,
        options: shuffle(opts, rng),
        correct: `${good.name} (${good.socket})`,
        explain: `Плата имеет сокет ${mb.socket}, поэтому нужен процессор с тем же сокетом.`
      };
    }

    function makeBusMini() {
      const q = pick(LESSON_1_POOL.slice(0, 7), rng);
      return {
        prompt: q.prompt + ':',
        options: shuffle(q.options, rng),
        correct: q.correct,
        explain: q.explain
      };
    }

    function makePostMini() {
      const items = [
        { p: '3 коротких писка при включении ПК означают:', a: 'Проблему с ОЗУ (RAM)', d: ['Отключённый SATA', 'Перегрев CPU'] },
        { p: '1 короткий писк при включении ПК означает:', a: 'POST пройден успешно', d: ['Сгорел блок питания', 'Битая планка RAM'] },
        { p: 'Сообщение NO BOOTABLE DEVICE FOUND означает:', a: 'Не найден загрузочный диск или сбит Boot Priority', d: ['Нет термопасты на CPU', 'Несовместимый сокет'] }
      ];
      const it = pick(items, rng);
      return {
        prompt: it.p,
        options: shuffle([it.a, ...it.d], rng),
        correct: it.a,
        explain: it.a + '.'
      };
    }

    const templates = [
      {
        id: 'hw_artem',
        student: 'Артём (10-Б)',
        classGroup: '10B',
        topic: 'Схема фон Неймана и шины',
        desc: '«Бро, горю! Надо сдать схему шин и ответы по параграфу 1.1 до завтра.»',
        makeQuiz: () => [makeBusMini(), makeBusMini()]
      },
      {
        id: 'hw_lena',
        student: 'Лена (10-Б)',
        classGroup: '10B',
        topic: 'Таблица сокетов и типов ОЗУ',
        desc: '«Привет! Поможешь с таблицей LGA/AM4 и DDR3/DDR4? Оплачу сразу.»',
        makeQuiz: () => [makeCompatMini(), makeBusMini()]
      },
      {
        id: 'hw_max',
        student: 'Макс (10-А)',
        classGroup: '10A',
        topic: 'Расчёт мощности БП и TDP',
        desc: '«Нужно расписать расчёт TDP для 3 сборок. С меня кэш!»',
        makeQuiz: () => [makeTdpMini(), makeCompatMini()]
      },
      {
        id: 'hw_dima',
        student: 'Дима (10-Б)',
        classGroup: '10B',
        topic: 'Конспект: ПЗУ, ОЗУ и файл подкачки',
        desc: '«Если не сдам завтра конспект — предки комп отберут. Выручай!»',
        makeQuiz: () => [makeRamMini(), makeBusMini()]
      },
      {
        id: 'hw_katya',
        student: 'Катя (10-А)',
        classGroup: '10A',
        topic: 'Коды POST и поиск неисправностей',
        desc: '«Сделаешь памятку по POST-пискам и BIOS? Очень надо к пятнице.»',
        makeQuiz: () => [makePostMini(), makeTdpMini()]
      },
      {
        id: 'hw_oleg',
        student: 'Олег (10-А)',
        classGroup: '10A',
        topic: 'Расчёт памяти и диагностика',
        desc: '«Запутался с гигабайтами и свопом. Поможешь решить пару задач?»',
        makeQuiz: () => [makeRamMini(), makePostMini()]
      }
    ];

    return templates.map(t => ({
      id: t.id,
      student: t.student,
      classGroup: t.classGroup,
      topic: t.topic,
      desc: t.desc,
      quiz: t.makeQuiz()
    }));
  }

  // ==================== ПРОЦЕДУРНЫЕ РЕМОНТЫ ПК (7 УНИКАЛЬНЫХ КЕЙСОВ) ====================
  function generateRepairCases(seed) {
    const rng = makeRng((seed ^ 0x6666) >>> 0);
    const clients = shuffle([
      'Сосед сверху (дядя Игорь)',
      'Тётя Света (кв. 42)',
      'Студент-первокурсник Влад',
      'Бухгалтер Ирина (подъезд 2)',
      'Школьник-геймер Егор',
      'Сосед-дизайнер Павел (кв. 19)',
      'Библиотекарь Ольга Петровна'
    ], rng);

    const baseRig = () => ({
      dusty: false,
      pasteApplied: true,
      ramLoose: false,
      sataLoose: false,
      bootPriority: 'drive',
      pwrSwLoose: false,
      psuDead: false,
      cpu4Loose: false,
      wrongRam: false
    });

    const cases = [
      {
        id: 'rep_overheat',
        client: clients[0],
        title: '«Выключается через 5 минут»',
        symptom: 'Компьютер включается, гудит как пылесос и вырубается через 5 минут работы.',
        reward: 950,
        minWhiteRep: 0,
        unlockDay: 3,
        requiredFix: 'clean_and_paste',
        hint: 'Осмотри кулер лупой: если забит пылью и паста высохла — продуй сжатым воздухом и нанеси свежую термопасту, затем проверь POWER ON.',
        initialRig: Object.assign(baseRig(), { dusty: true, pasteApplied: false }),
        leakEvent: {
          title: 'Найден скрытый файл: bio_shift_passwords.txt',
          desc: 'На диске соседа (охранник склада BioSynth) лежит график обходов и накладные на груз против Arasaka. Слить файл в теневой чат?',
          reward: 700
        }
      },
      {
        id: 'rep_beeps',
        client: clients[1],
        title: '«Пищит 3 раза, экран чёрный»',
        symptom: 'После уборки и переноса системника пропала картинка, а динамик издаёт повторяющийся сигнал.',
        reward: 900,
        minWhiteRep: 0,
        unlockDay: 3,
        requiredFix: 'reseat_ram',
        hint: 'Нажми POWER ON — услышишь 3 коротких писка (ошибка RAM). Осмотри слот лупой и переустанови планку ОЗУ.',
        initialRig: Object.assign(baseRig(), { ramLoose: true }),
        leakEvent: null
      },
      {
        id: 'rep_noboot',
        client: clients[2],
        title: '«Не находит систему»',
        symptom: 'После перевозки ПК на чёрном экране появляется сообщение, что загрузочное устройство не найдено.',
        reward: 950,
        minWhiteRep: 0,
        unlockDay: 3,
        requiredFix: 'fix_boot',
        hint: 'Нажми POWER ON, осмотри провода лупой: отошёл кабель SATA. Подключи его и повтори тест.',
        initialRig: Object.assign(baseRig(), { sataLoose: true }),
        leakEvent: {
          title: 'Найден архив: city_transit_roster.zip',
          desc: 'На диске лежит служебный архив транспортного отдела со стыковками Evo и Wuxing Incorporated. Теневой чат готов заплатить +700 ₽ за копию.',
          reward: 700
        }
      },
      {
        id: 'rep_dead',
        client: clients[3],
        title: '«Вообще не реагирует на кнопку»',
        symptom: 'После скачка напряжения системник перестал подавать признаки жизни — тишина полная.',
        reward: 1150,
        minWhiteRep: 0,
        unlockDay: 4,
        requiredFix: 'fix_power',
        hint: 'Тишина при POWER ON = питание. Прозвони БП и разъём PWR_SW мультиметром (или проверь подключение кнопки питания).',
        initialRig: Object.assign(baseRig(), { pwrSwLoose: true }),
        leakEvent: {
          title: 'Найден реестр: biosynth_contractors.xlsx',
          desc: 'Список подрядчиков BioSynth, Ares Macrotechnology и Saeder-Krupp. Теневой чат готов заплатить +700 ₽ за копию.',
          reward: 700
        }
      },
      {
        id: 'rep_wrong_ram',
        client: clients[4],
        title: '«Докупили память — перестал включаться»',
        symptom: 'Хозяин сам купил планку памяти с рук и вставил её. Теперь монитор чёрный и системник пищит.',
        reward: 1100,
        minWhiteRep: 0,
        unlockDay: 4,
        requiredFix: 'fix_wrong_ram',
        hint: 'Нажми POWER ON (3 писка) и осмотри слот ОЗУ лупой: установлена несовместимая планка! Переустанови штатную RAM.',
        initialRig: Object.assign(baseRig(), { wrongRam: true }),
        leakEvent: null
      },
      {
        id: 'rep_bios_boot',
        client: clients[5],
        title: '«После сброса настроек не грузит ОС»',
        symptom: 'Меняли батарейку на материнской плате — теперь кабели на месте, но система не запускается.',
        reward: 1150,
        minWhiteRep: 0,
        unlockDay: 5,
        requiredFix: 'fix_bios_boot',
        hint: 'Кабели исправны, но сбился порядок загрузки (Boot Priority: USB). Переключи загрузку на Drive и проверь POWER ON.',
        initialRig: Object.assign(baseRig(), { bootPriority: 'usb' }),
        leakEvent: null
      },
      {
        id: 'rep_diy',
        client: clients[6] + ' (элитный заказ)',
        title: '«Собрали сами, кулеры крутятся, экран чёрный»',
        symptom: 'Купили новое железо и собрали сами — вентиляторы крутятся, писков нет, картинки нет.',
        reward: 1200,
        eliteReward: 1600,
        minWhiteRep: 20,
        unlockDay: 5,
        requiredFix: 'fix_cpu4',
        hint: 'Кулеры крутятся, но POST молчит — забыт кабель 4/8-pin CPU! Осмотри плату лупой и подключи 4-pin CPU.',
        initialRig: Object.assign(baseRig(), { cpu4Loose: true }),
        leakEvent: null
      }
    ];

    return cases;
  }

  // ==================== ЕЖЕДНЕВНЫЕ МИКРОСОБЫТИЯ (КАНОН VISUAL.MD) ====================
  const DAILY_EVENTS_POOL = [
    {
      id: 'ev_corridor_note',
      minDay: 1,
      title: 'Списанная паста в лаборантской',
      text: 'На перемене лаборант попросил донести коробку со старыми кабелями до 407-го. На дне лежит непочатый шприц термопасты.',
      choices: [
        { label: 'Помочь донести (+1 паста, Белая +4, Сон −5)', effect: { paste: 1, white: 4, sleep: -5 } },
        { label: 'Поблагодарить и пойти на перемену (Стресс −5)', effect: { stress: -5 } }
      ]
    },
    {
      id: 'ev_mom_ticket',
      minDay: 2,
      title: 'Сообщение от мамы про талоны',
      text: '«Сегодня в буфете выдают горячий обед по школьной карте. Возьми, если успеешь, чтобы не тратить наличные.»',
      choices: [
        { label: 'Сходить в столовую (Сытость +25, Стресс −4)', effect: { hunger: 25, stress: -4 } },
        { label: 'Отдать талон однокласснику (Белая +5, Социум +15)', effect: { white: 5, mastery: { social: 15 } } }
      ]
    },
    {
      id: 'ev_metro_delay',
      minDay: 2,
      title: 'Проверка билетов у станции',
      text: 'На выходе из метро сотрудники частной охраны Arasaka проверяют рюкзаки, пока на экранах Horizon идёт спокойный репортаж о транспорте. У тебя с собой блокнот со схемами шин.',
      choices: [
        { label: 'Спокойно показать тетрадь по информатике (ALERT −5%, Белая +3)', effect: { alert: -5, white: 3 } },
        { label: 'Пройти обходным двором (Сон −8, Стелс +20)', effect: { sleep: -8, mastery: { opsec: 20 } } }
      ]
    },
    {
      id: 'ev_classmate_tip',
      minDay: 3,
      title: 'Спор на перемене о Барахолке',
      text: 'Одноклассник хвастается, что купил дешёвый блок питания без проверки, и зовёт посмотреть объявление на «Барахолке».',
      choices: [
        { label: 'Объяснить ему про просадку линии 12V (Белая +5, Железо +20)', effect: { white: 5, mastery: { hw: 20 } } },
        { label: 'Узнать контакт продавца (Чёрная +5, Социум +20)', effect: { black: 5, mastery: { social: 20 } } }
      ]
    },
    {
      id: 'ev_blackout_schedule',
      minDay: 3,
      title: 'График отключения света в подъезде',
      text: 'На доске у лифта повесили листок: сегодня вечером на 20 минут выключат свет в соседнем крыле дома.',
      choices: [
        { label: 'Проверить удлинитель и сделать заметку (Стресс −6, Железо +15)', effect: { stress: -6, mastery: { hw: 15 } } },
        { label: 'Подготовить конспект заранее при дневном свете (+25 XP, Код +15)', effect: { xp: 25, mastery: { code: 15 } } }
      ]
    },
    {
      id: 'ev_teacher_question',
      minDay: 4,
      title: 'Разговор после звонка',
      text: 'Марья Ивановна заметила, что ты быстро разбираешься в архитектуре, и спросила, не хочешь ли помочь настроить проектор перед контрольной.',
      choices: [
        { label: 'Настроить проектор (+150 ₽, Белая +6, ALERT −6%)', effect: { money: 150, white: 6, alert: -6 } },
        { label: 'Сослаться на подготовку к КР (+30 XP, Стресс −5)', effect: { xp: 30, stress: -5 } }
      ]
    },
    {
      id: 'ev_radio_rumor',
      minDay: 5,
      title: 'Объявление у входа на Радиорынок',
      text: 'У павильона № 14 скупают серверные платы Renraku Computer Systems и Mitsuhama Computer Technologies, а брокеры Spinrad Global меняют старые блоки питания на талоны.',
      choices: [
        { label: 'Послушать разговоры мастеров (Социум +25, Стресс −4)', effect: { mastery: { social: 25 }, stress: -4 } },
        { label: 'Присмотреть тихий уголок и просканировать Wi-Fi (Чёрная +5, Стелс +25)', effect: { black: 5, mastery: { opsec: 25 } } }
      ]
    },
    {
      id: 'ev_sunday_quiet',
      minDay: 6,
      title: 'Тихое воскресное утро',
      text: 'За окном по Северной линии снова пошли составы — без остановок, прямо к служебному терминалу. До полуночи нужно успеть выйти в сеть.',
      choices: [
        { label: 'Выпить чаю и спокойно проверить план сборки (Стресс −12, Сон +8)', effect: { stress: -12, sleep: 8 } },
        { label: 'Сразу перебрать заметки по Python (+35 XP, Код +25)', effect: { xp: 35, mastery: { code: 25 } } }
      ]
    }
  ];

  function generateDailyEvents(seed) {
    const rng = makeRng((seed ^ 0x7777) >>> 0);
    const byDay = {};
    const used = new Set();
    for (let day = 1; day <= 6; day++) {
      const candidates = DAILY_EVENTS_POOL.filter(e => e.minDay <= day && !used.has(e.id));
      const prefer = candidates.filter(e => e.minDay === day);
      const chosen = prefer.length ? pick(prefer, rng) : (candidates.length ? pick(candidates, rng) : null);
      if (chosen) {
        used.add(chosen.id);
        byDay[day] = chosen;
      }
    }
    return byDay;
  }

  // ==================== ПРОЦЕДУРНЫЕ PYTHON-КОНТРАКТЫ UPLINK ====================
  function generateUplinkContracts(seed) {
    const rng = makeRng((seed ^ 0x8888) >>> 0);

    // Контракт 00 (Кульминация Недели 1): Расшифровка расписания Северной линии (PROTOCOL_0)
    const corpTag = pick(['BIO', 'CORP', 'SEC'], rng);
    const trains = [
      `PASS:07:30:N1`,
      `${corpTag}:21:00:N4`,
      `PASS:09:00:N2`,
      `${corpTag}:21:15:N7`,
      `MAINT:22:00:N9`,
      `${corpTag}:21:40:N11`
    ];
    const expectedTrains = trains.filter(t => t.startsWith(corpTag));

    // Контракт 01: Перехват токена BioSynth (случайный символ-обёртка и ключ)
    const padChar = pick(['#', '*', '~', '='], rng);
    const keyBody = pick(['NO_BIOROBOT_99', 'NORTH_LINE_407', 'PROTOCOL_ZERO_1', 'BIOSYNTH_LEAK_7'], rng);
    const reversed = keyBody.split('').reverse().join('');
    const packet = padChar.repeat(3) + reversed + padChar.repeat(3);

    // Контракт 02: Пробой файрвола (случайный префикс враждебных портов)
    const badPrefix = pick(['bio', 'sec', 'syn', 'ara'], rng);
    const ports = shuffle([
      'ok:80',
      `${badPrefix}:443`,
      'ok:22',
      `${badPrefix}:8080`,
      'ok:53',
      `${badPrefix}:9001`,
      'ok:123'
    ], rng);

    // Контракт 03: Декодер HEX/XOR прошивки (случайный байт и маска)
    const rawNum = pick([0x3F, 0x4A, 0x2D, 0x71, 0x5C], rng);
    const xorMask = pick([0x5A, 0x3C, 0x6F, 0x2B], rng);
    const rawHex = '0x' + rawNum.toString(16).toUpperCase().padStart(2, '0');
    const maskHex = '0x' + xorMask.toString(16).toUpperCase().padStart(2, '0');
    const expectedHex = '0x' + (rawNum ^ xorMask).toString(16).toLowerCase();

    return [
      {
        id: 'c0',
        targetNode: 'target_c1',
        title: 'Контракт 00: Расшифровка PROTOCOL_0',
        topic: 'Списки, цикл for, .startswith()',
        reward: 400,
        tracePerSec: 2.4,
        minProxies: 1,
        sender: 'ПРИЗРАК // СОПРОТИВЛЕНИЕ',
        brief: `Проверь перехваченный график Северной линии: вызови rows = read_schedule(), циклом for отбери строки, начинающиеся с "${corpTag}", и отправь каждую в report_train(r).`,
        starter:
          '# Контракт 00: Расшифровка PROTOCOL_0 (Северная линия)\n' +
          'rows = read_schedule()\n' +
          'print("Записи:", rows)\n' +
          '# TODO: пройди циклом for по rows и вызови report_train(r)\n' +
          `# только для строк, начинающихся с "${corpTag}"\n`,
        hint: `Напиши: for r in rows:\\n    if "${corpTag}" in r:\\n        report_train(r)`,
        schedule: trains,
        expectedTrains
      },
      {
        id: 'c1',
        targetNode: 'target_c1',
        title: 'Контракт 01: Перехват токена BioSynth',
        topic: 'Строки, .strip(), срез [::-1]',
        reward: 500,
        tracePerSec: 3.0,
        minProxies: 1,
        sender: 'ПРИЗРАК // СОПРОТИВЛЕНИЕ',
        brief: `Вызови packet = read_packet() → очисти символы «${padChar}» через .strip("${padChar}"), разверни строку срезом [::-1] и отправь в submit_key(key).`,
        starter:
          '# Подключись через InterNIC к ШЛЮЗ-01\n' +
          'packet = read_packet()\n' +
          'print("Перехвачено:", packet)\n' +
          `# TODO: очисти "${padChar}" методом .strip("${padChar}") и разверни срезом [::-1]\n` +
          'key = ""\n' +
          'submit_key(key)\n',
        hint: `key = packet.strip("${padChar}")[::-1] → получится "${keyBody}".`,
        packet,
        expectedKey: keyBody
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
        brief: `Вызови ports = scan_ports(). Циклом for найди все порты с "${badPrefix}" и передай их в block_port(p). Обычные "ok:..." не трогай!`,
        starter:
          '# Подключись к ФАЙРВОЛУ через 2+ прокси\n' +
          'ports = scan_ports()\n' +
          'print("Порты:", ports)\n' +
          `# TODO: циклом for найди порты с "${badPrefix}" и передай в block_port(p)\n`,
        hint: `Используй: for p in ports:\\n    if "${badPrefix}" in p:\\n        block_port(p)`,
        ports,
        badPrefix
      },
      {
        id: 'c3',
        targetNode: 'target_c3',
        title: 'Контракт 03: Декодер HEX/XOR прошивки',
        topic: 'hex(), int(s, 16), XOR (^)',
        reward: 1800,
        tracePerSec: 5.2,
        minProxies: 2,
        sender: 'ПРИЗРАК // СОПРОТИВЛЕНИЕ',
        brief: `Прошивка BioSynth защищена XOR-маской ${maskHex}! Вызови raw = read_hex() (вернёт "${rawHex}"), переведи в число через int(raw, 16), примени ^ ${maskHex} и отправь hex(...) в submit_patch(code).`,
        starter:
          '# Системы счисления и побитовый XOR\n' +
          'raw = read_hex()\n' +
          'print("Вход:", raw)\n' +
          `# TODO: val = int(raw, 16) ^ ${maskHex}, затем code = hex(val)\n` +
          'code = "0x00"\n' +
          'submit_patch(code)\n',
        hint: `val = int(raw, 16) ^ ${maskHex}; submit_patch(hex(val)) → "${expectedHex}".`,
        rawHex,
        xorMask,
        expectedHex
      }
    ];
  }

  root.UplinkProcGen = {
    makeRng,
    STUDY_GUIDE,
    generateLesson1,
    generateLesson2,
    generateLesson3,
    generateLesson4,
    generateHomeworkPool,
    generateRepairCases,
    generateDailyEvents,
    generateUplinkContracts
  };
})(typeof window !== 'undefined' ? window : globalThis);
