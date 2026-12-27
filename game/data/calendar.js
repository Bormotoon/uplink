/*
 * data/calendar.js — календарь Первой недели (1–6 сентября 2026) и 4 интерактивных урока ФРП 1.1
 * Строго соответствует GDD v0.2 §4.2 и §1.1.
 */
(function (root) {
  'use strict';

  const WEEK_DAYS = [
    {
      day: 1,
      dow: 'Вт',
      dateLabel: 'Вт, 1 сен',
      isWeekend: false,
      wakeMin: 450, // 07:30
      schoolStart: 510, // 08:30
      schoolEnd: 840,   // 14:00
      title: 'Урок 1: ТБ, гигиена и архитектура фон Неймана',
      shortTitle: 'Фон Нейман и шины',
      unlocks: 'Пустой корпус mATX на верстаке + магазин «ТехноБайт»',
      lessonType: 'buses'
    },
    {
      day: 2,
      dow: 'Ср',
      dateLabel: 'Ср, 2 сен',
      isWeekend: false,
      wakeMin: 450,
      schoolStart: 510,
      schoolEnd: 840,
      title: 'Урок 2: CPU, сокеты, тактовая частота и шины',
      shortTitle: 'Рентген системника',
      unlocks: 'Заказы на ДЗ одноклассникам в мессенджере',
      lessonType: 'xray'
    },
    {
      day: 3,
      dow: 'Чт',
      dateLabel: 'Чт, 3 сен',
      isWeekend: false,
      wakeMin: 450,
      schoolStart: 510,
      schoolEnd: 840,
      title: 'Урок 3: Практикум — ОЗУ, ПЗУ, SSD/HDD и узкие места',
      shortTitle: 'Балансировка ресурсов',
      unlocks: '«Барахолка» (б/у + торг) и заказы на ремонт ПК соседей',
      lessonType: 'memory'
    },
    {
      day: 4,
      dow: 'Пт',
      dateLabel: 'Пт, 4 сен',
      isWeekend: false,
      wakeMin: 450,
      schoolStart: 510,
      schoolEnd: 840,
      title: 'Контрольная работа по теме 1.1',
      shortTitle: 'Контрольная (КР)',
      unlocks: 'Итоговая оценка недели → премия от родителей (+1000 ₽ за «5»)',
      lessonType: 'exam',
      isExam: true
    },
    {
      day: 5,
      dow: 'Сб',
      dateLabel: 'Сб, 5 сен',
      isWeekend: true,
      wakeMin: 600, // 10:00
      radioMarketStart: 660, // 11:00
      radioMarketEnd: 1020,  // 17:00
      title: 'Выходной · Радиорынок (11:00–17:00)',
      shortTitle: 'Радиорынок',
      unlocks: 'Уникальные лоты, «Коробка с разборки — 800 ₽», знакомство с Дядей Славой',
      lessonType: null
    },
    {
      day: 6,
      dow: 'Вс',
      dateLabel: 'Вс, 6 сен',
      isWeekend: true,
      wakeMin: 600,
      deadlineMin: 1439, // 23:59
      title: 'Выходной · Дедлайн сборки до 23:59',
      shortTitle: 'Финал сборки',
      unlocks: 'Перехват сигнала «Призрака» → переход в сеть Uplink',
      lessonType: null
    }
  ];

  // Урок 1: Архитектура фон Неймана — соединение шин + пролог BioSynth PROTOCOL_0
  const LESSON_1_BUSES = {
    id: 'lesson_1',
    day: 1,
    title: 'Урок 1: Архитектура фон Неймана и шины ПК',
    brief: 'Марья Ивановна: «На макете компьютера укажите правильное назначение каждой шины и базового узла. После практики — разбор корпуса».',
    cheatHint: 'Шпаргалка: Адресная шина → указывает ячейку RAM; Шина данных → переносит байты; Шина управления → сигналы R/W и такт; АЛУ → арифметика и логика.',
    prologuePacket: {
      header: 'BIOSYNTH // PROTOCOL_0 [INCOMING ANOMALY]',
      body: '>> ПЕРЕХВАТ НА ШКОЛЬНОМ ШЛЮЗЕ: ...биочип-прошивка v0.9... 10-Б под наблюдением... ДОСТУП ЗАПРЕЩЁН (USER: SCHOOL_GUEST).',
      note: 'Сигнал оборвался! На школьном ПК нет прав, а дома компьютера пока нет. Цель: собрать рабочий ПК к воскресенью 23:59 и расшифровать сигнал.'
    },
    pairs: [
      {
        id: 'bus_addr',
        prompt: 'Передаёт номер ячейки оперативной памяти (однонаправленная от CPU)',
        options: ['Шина адресов', 'Шина данных', 'Шина управления', 'Шина питания'],
        correct: 'Шина адресов'
      },
      {
        id: 'bus_data',
        prompt: 'Переносит сами команды и обрабатываемые байты между CPU, RAM и I/O (двунаправленная)',
        options: ['Шина адресов', 'Шина данных', 'Шина управления', 'BIOS ROM'],
        correct: 'Шина данных'
      },
      {
        id: 'bus_ctrl',
        prompt: 'Передаёт управляющие сигналы чтения/записи (R/W), прерывания и тактовую синхронизацию',
        options: ['Шина адресов', 'Шина данных', 'Шина управления', 'SATA-контроллер'],
        correct: 'Шина управления'
      },
      {
        id: 'unit_alu',
        prompt: 'Узел процессора, выполняющий арифметические и логические операции над регистрами',
        options: ['АЛУ (ALU)', 'ПЗУ (ROM)', 'Южный мост', 'Кэш L3'],
        correct: 'АЛУ (ALU)'
      }
    ]
  };

  // Урок 2: «Рентген системника» — найти 3 несовместимости в сборках за 60 сек
  const LESSON_2_XRAY = {
    id: 'lesson_2',
    day: 2,
    title: 'Урок 2: «Рентген системника» (CPU, сокеты, память)',
    brief: 'Найдите по 1 критической несовместимости в каждой из 3 тестовых сборок за отведённое время.',
    baseTimeSec: 60,
    cheatHint: 'Шпаргалка: 1) Ryzen (AM4) ≠ H410M (LGA1200); 2) DDR3 ≠ плата DDR4; 3) NVMe M.2 не встанет в старую Office H61M без M.2.',
    builds: [
      {
        id: 'xray_1',
        title: 'Сборка #1 (Офисный апгрейд)',
        items: [
          { key: 'mb', label: 'Материнка: ByteStar H410M (LGA1200, DDR4)', faulty: false },
          { key: 'cpu', label: 'Процессор: Ryzen 3 3200G (Socket AM4)', faulty: true, reason: 'Несовместимый сокет: AM4 не встанет в LGA1200!' },
          { key: 'ram', label: 'Память: HyperByte DDR4 8 ГБ', faulty: false },
          { key: 'psu', label: 'БП: AeroVolt 450W 80+', faulty: false }
        ]
      },
      {
        id: 'xray_2',
        title: 'Сборка #2 (Бюджетный ПК)',
        items: [
          { key: 'mb', label: 'Материнка: CyberBoard B450M (AM4, DDR4)', faulty: false },
          { key: 'cpu', label: 'Процессор: Athlon 3000G (AM4, 35W)', faulty: false },
          { key: 'ram', label: 'Память: ValueRAM DDR3 4 ГБ (б/у)', faulty: true, reason: 'Неверный ключ и напряжение: DDR3 несовместима со слотом DDR4!' },
          { key: 'ssd', label: 'Диск: SwiftSSD 240 ГБ (SATA)', faulty: false }
        ]
      },
      {
        id: 'xray_3',
        title: 'Сборка #3 (Ускорение старого ПК)',
        items: [
          { key: 'mb', label: 'Материнка: Office H61M (LGA1155, только SATA)', faulty: false },
          { key: 'cpu', label: 'Процессор: Core i3-2100 (LGA1155)', faulty: false },
          { key: 'ram', label: 'Память: ValueRAM DDR3 4 ГБ', faulty: false },
          { key: 'ssd', label: 'Диск: CyberNVMe 512 ГБ (интерфейс M.2)', faulty: true, reason: 'На плате Office H61M нет слота M.2 — нужен SATA-диск!' }
        ]
      }
    ]
  };

  // Урок 3: Балансировка монитора ресурсов (устранить своп и лаги)
  const LESSON_3_MEMORY = {
    id: 'lesson_3',
    day: 3,
    title: 'Урок 3: Практикум — ОЗУ, своп и узкие места',
    brief: 'Школьный ПК (4.0 ГБ RAM, HDD) ушёл в жёсткий своп (98% RAM) и тормозит. Закрой лишние фоновые процессы, чтобы освободить RAM ниже 70%, НЕ закрывая Ядро ОС и Среду Python!',
    cheatHint: 'Шпаргалка: убей «Браузер (28 вкладок)», «Автообновление ОС» и «Антивирус-сканер», но оставь kernel и python_ide.',
    ramTotalGb: 4.0,
    targetMaxGb: 2.7,
    processes: [
      { id: 'kernel', name: 'kernel (Ядро Школа-ОС)', ramGb: 1.2, essential: true },
      { id: 'python_ide', name: 'python_ide (Среда урока)', ramGb: 0.6, essential: true },
      { id: 'browser_28', name: 'browser.exe (28 вкладок)', ramGb: 1.1, essential: false },
      { id: 'auto_upd', name: 'win_update_svc (Утечка)', ramGb: 0.6, essential: false },
      { id: 'av_scan', name: 'disk_scan_hdd (100% HDD)', ramGb: 0.4, essential: false }
    ],
    quizQuestion: {
      prompt: 'Почему при нехватке ОЗУ компьютер на HDD начинает «фризить» сильнее, чем на SSD?',
      options: [
        'Сброс страниц в файл подкачки (swap) на медленном HDD в десятки раз дольше случайного чтения на SSD',
        'Процессор отключает все ядра кроме одного при использовании HDD',
        'HDD не поддерживает адресацию выше 2 ГБ памяти'
      ],
      correct: 'Сброс страниц в файл подкачки (swap) на медленном HDD в десятки раз дольше случайного чтения на SSD'
    }
  };

  // Урок 4 (Пятница): Контрольная работа по теме 1.1 (6 задач на время)
  const LESSON_4_EXAM = {
    id: 'lesson_4',
    day: 4,
    title: 'Контрольная работа по теме 1.1 (6 задач)',
    brief: 'Итоговая КР недели! 6 вопросов по архитектуре, совместимости, POST-кодам и расчётам. Оценка «5» принесёт +1 000 ₽ премии от родителей.',
    baseTimeSec: 120,
    cheatHint: 'Шпаргалка: 1) 3 коротких писка = RAM; 2) 65+30+5+5 = 105W (нужен запас → 450W); 3) Без термопасты перегрев → Thermal Shutdown; 4) ПЗУ хранит BIOS/UEFI; 5) AM4 → Ryzen/Athlon; 6) 4 ГБ = 4096 МБ.',
    questions: [
      {
        id: 'q1',
        prompt: '1/6 [POST] При включении ПК кулеры крутятся, экран чёрный, спикер выдаёт 3 коротких писка. Что проверять в первую очередь?',
        options: ['Оперативную память (RAM)', 'Кабель SATA накопителя', 'Термопасту под кулером', 'Кнопку питания PWR_SW'],
        correct: 'Оперативную память (RAM)'
      },
      {
        id: 'q2',
        prompt: '2/6 [Расчёт TDP] CPU (65W) + плата (30W) + RAM (5W) + SSD (5W) = 105W, а при разгоне +60%. Какой БП безопасен с запасом?',
        options: ['AeroVolt 450W (реально 400W)', 'Noname 150W б/у', 'Любой без линии 12V', 'БП не влияет на разгон'],
        correct: 'AeroVolt 450W (реально 400W)'
      },
      {
        id: 'q3',
        prompt: '3/6 [Охлаждение] Вы поставили кулер на CPU без термопасты. Что произойдёт в BIOS через 10–15 секунд?',
        options: ['Температура взлетит выше 100°C и сработает Thermal Shutdown', 'Компьютер выдаст 3 писка POST', 'Не определится SSD-диск', 'Уменьшится объём ОЗУ вдвое'],
        correct: 'Температура взлетит выше 100°C и сработает Thermal Shutdown'
      },
      {
        id: 'q4',
        prompt: '4/6 [Память] Где хранится базовая программа самотестирования POST и начальной загрузки BIOS/UEFI?',
        options: ['В энергонезависимом ПЗУ (ROM / Flash) на материнской плате', 'В регистрах АЛУ процессора', 'В оперативной памяти ОЗУ', 'В кэше L1'],
        correct: 'В энергонезависимом ПЗУ (ROM / Flash) на материнской плате'
      },
      {
        id: 'q5',
        prompt: '5/6 [Совместимость] Какая пара «Материнка + CPU» совместима по сокету?',
        options: ['CyberBoard B450M (AM4) + Ryzen 3 3200G (AM4)', 'ByteStar H410M (LGA1200) + Core i3-2100 (LGA1155)', 'Office H61M (LGA1155) + Athlon 3000G (AM4)', 'Budget A320M (AM4) + Core i3-10100 (LGA1200)'],
        correct: 'CyberBoard B450M (AM4) + Ryzen 3 3200G (AM4)'
      },
      {
        id: 'q6',
        prompt: '6/6 [Расчёт объёма] На ПК установлено 4 ГБ ОЗУ (4096 МБ). Ядро ОС занимает 1.2 ГБ, браузер 1.0 ГБ, редактор 0.6 ГБ, Uplink 0.8 ГБ. Сколько ГБ свободно?',
        options: ['0.4 ГБ (зона свопа 90%!)', '1.4 ГБ', '2.0 ГБ', '0 ГБ (OOM уже наступил)'],
        correct: '0.4 ГБ (зона свопа 90%!)'
      }
    ]
  };

  function getDayInfo(day) {
    return WEEK_DAYS.find(d => d.day === day) || WEEK_DAYS[WEEK_DAYS.length - 1];
  }

  root.UplinkCalendar = {
    WEEK_DAYS,
    LESSON_1_BUSES,
    LESSON_2_XRAY,
    LESSON_3_MEMORY,
    LESSON_4_EXAM,
    getDayInfo
  };
})(typeof window !== 'undefined' ? window : globalThis);
