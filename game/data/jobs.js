/*
 * data/jobs.js — заказы на ДЗ, 5 кейсов ремонта ПК соседей (с моральной развилкой),
 * реплики торга, 9 перков (3 ветки × 3 тира) и таблица POST-сигналов.
 * Строго соответствует GDD v0.2 §6.4, §7.3, §8.2.
 */
(function (root) {
  'use strict';

  // Заказы от одноклассников на ДЗ (открываются со 2-го дня — Среда)
  const HOMEWORK_POOL = [
    {
      id: 'hw_artem',
      student: 'Артём (10-Б)',
      classGroup: '10B',
      topic: 'Схема фон Неймана и шины',
      desc: '«Бро, горю! Надо сдать схему шин и ответы по параграфу 1.1 до завтра.»'
    },
    {
      id: 'hw_lena',
      student: 'Лена (10-Б)',
      classGroup: '10B',
      topic: 'Таблица сокетов и типов ОЗУ',
      desc: '«Привет! Поможешь с таблицей LGA/AM4 и DDR3/DDR4? Оплачу сразу.»'
    },
    {
      id: 'hw_max',
      student: 'Макс (10-А)',
      classGroup: '10A',
      topic: 'Расчёт мощности БП и TDP',
      desc: '«Нужно расписать расчёт TDP для 3 сборок. С меня кэш!»'
    },
    {
      id: 'hw_dima',
      student: 'Дима (10-Б)',
      classGroup: '10B',
      topic: 'Конспект: ПЗУ, ОЗУ, кэш L1–L3',
      desc: '«Если не сдам завтра конспект — предки комп отберут. Выручай!»'
    },
    {
      id: 'hw_katya',
      student: 'Катя (10-А)',
      classGroup: '10A',
      topic: 'Коды POST и поиск неисправностей',
      desc: '«Сделаешь памятку по POST-пискам и BIOS? Очень надо к пятнице.»'
    }
  ];

  // 5 реальных кейсов ремонта ПК соседей (открываются с 3-го дня — Четверг)
  // Каждый кейс открывается на Верстаке в режиме ремонта и проверяется реально!
  const REPAIR_CASES = [
    {
      id: 'rep_overheat',
      client: 'Сосед сверху (дядя Игорь)',
      title: '«Выключается через 5 минут»',
      symptom: 'Компьютер включается, гудит как пылесос и вырубается через 5 минут. Внутри слой пыли, термопаста превратилась в камень.',
      reward: 950,
      minWhiteRep: 0,
      requiredFix: 'clean_and_paste', // нужны Воздух + Термопаста
      hint: 'Продуй кулер баллоном сжатого воздуха и нанеси свежую термопасту, затем нажми POWER ON для проверки.',
      initialRig: {
        dusty: true,
        pasteApplied: false,
        ramLoose: false,
        sataLoose: false,
        bootPriority: 'drive',
        pwrSwLoose: false,
        psuDead: false,
        cpu4Loose: false,
        wrongRam: false
      },
      leakEvent: {
        title: 'Найден скрытый файл: bio_shift_passwords.txt',
        desc: 'На рабочем столе соседа (охранник склада BioSynth) лежит график обходов и накладные на груз против Arasaka. Слить файл перекупщикам в теневой чат?',
        reward: 700
      }
    },
    {
      id: 'rep_beeps',
      client: 'Тётя Света (кв. 42)',
      title: '«Пищит 3 раза, экран чёрный»',
      symptom: 'После уборки в комнате системник перестал показывать картинку и при включении пищит 3 коротких раза.',
      reward: 900,
      minWhiteRep: 0,
      requiredFix: 'reseat_ram',
      hint: '3 коротких писка POST = проблема с ОЗУ. Проверь и переустанови планку RAM отвёрткой, затем нажми POWER ON.',
      initialRig: {
        dusty: false,
        pasteApplied: true,
        ramLoose: true,
        sataLoose: false,
        bootPriority: 'drive',
        pwrSwLoose: false,
        psuDead: false,
        cpu4Loose: false,
        wrongRam: false
      },
      leakEvent: null
    },
    {
      id: 'rep_noboot',
      client: 'Студент-первокурсник Влад',
      title: '«Не находит Windows»',
      symptom: 'После перевозки ПК в общагу на чёрном экране пишет NO BOOTABLE DEVICE FOUND.',
      reward: 950,
      minWhiteRep: 0,
      requiredFix: 'fix_boot',
      hint: 'Проверь кабель SATA в режиме кабелей (Wiring Mode) и убедись, что диск подключён, затем нажми POWER ON.',
      initialRig: {
        dusty: false,
        pasteApplied: true,
        ramLoose: false,
        sataLoose: true,
        bootPriority: 'drive',
        pwrSwLoose: false,
        psuDead: false,
        cpu4Loose: false,
        wrongRam: false
      },
      leakEvent: {
        title: 'Найден архив: exam_answers_leak.zip',
        desc: 'На диске Влада лежит архив с маршрутными листами Evo (Yamatetsu) и Wuxing Incorporated. Можно скопировать и продать в андеграунд за +700 ₽.',
        reward: 700
      }
    },
    {
      id: 'rep_dead',
      client: 'Бухгалтер Ирина (подъезд 2)',
      title: '«Вообще не реагирует на кнопку»',
      symptom: 'После скачка напряжения системник не подаёт признаков жизни. Кнопка питания молчит.',
      reward: 1150,
      minWhiteRep: 0,
      requiredFix: 'fix_power',
      hint: 'Прозвони БП мультиметром (или проверь кабель PWR_SW). Почини питание и запусти тест POWER ON.',
      initialRig: {
        dusty: false,
        pasteApplied: true,
        ramLoose: false,
        sataLoose: false,
        bootPriority: 'drive',
        pwrSwLoose: true,
        psuDead: false,
        cpu4Loose: false,
        wrongRam: false
      },
      leakEvent: {
        title: 'Найден реестр: biosynth_contractors.xlsx',
        desc: 'Список подрядчиков BioSynth, Ares Macrotechnology и Saeder-Krupp по городским объектам. Теневой чат готов заплатить +700 ₽ за копию.',
        reward: 700
      }
    },
    {
      id: 'rep_diy',
      client: 'Школьник-геймер Егор (элитный заказ)',
      title: '«Собрали сами, кулеры крутятся, экран чёрный»',
      symptom: 'Купили железо, собрали с другом — кулеры крутятся, писков нет, монитор чёрный.',
      reward: 1200,
      eliteReward: 1600,
      minWhiteRep: 20,
      requiredFix: 'fix_cpu4',
      hint: 'Кулеры крутятся, но POST молчит — забыт кабель 4/8-pin CPU! Подключи его в Wiring Mode и нажми POWER ON.',
      initialRig: {
        dusty: false,
        pasteApplied: true,
        ramLoose: false,
        sataLoose: false,
        bootPriority: 'drive',
        pwrSwLoose: false,
        psuDead: false,
        cpu4Loose: true,
        wrongRam: false
      },
      leakEvent: null
    }
  ];

  // 4 ветки перков × 4 узла (Т1 → развилка Т2-А / Т2-Б → Т3 Капстоун с жёстким порогом Мастерства R3)
  const PERK_BRANCHES = [
    { id: 'hardware', title: '1. Железячник', track: 'hw', icon: '🔧' },
    { id: 'code', title: '2. Архитектор кода', track: 'code', icon: '💻' },
    { id: 'ghost', title: '3. Призрак', track: 'opsec', icon: '👤' },
    { id: 'broker', title: '4. Брокер', track: 'social', icon: '₽' }
  ];

  const PERKS = [
    // Ветка 1: Железячник (hw)
    {
      id: 'hw_eye',
      branch: 'hardware',
      branchTitle: 'Железячник',
      track: 'hw',
      tier: 1,
      requires: null,
      name: 'Намётанный глаз',
      desc: 'На Барахолке сразу подсвечивается шанс брака без мультиметра; осмотр лупой в 2× точнее.'
    },
    {
      id: 'hw_steady',
      branch: 'hardware',
      branchTitle: 'Железячник',
      track: 'hw',
      tier: 2,
      fork: 'A',
      requires: 'hw_eye',
      minMasteryAlt: 2,
      name: 'Твёрдая рука',
      desc: 'Убирает шанс погнуть ножки CPU / сломать деталь при Стрессе ≥85; 50% шанс не тратить пасту/воздух при ремонте.'
    },
    {
      id: 'hw_solder',
      branch: 'hardware',
      branchTitle: 'Железячник',
      track: 'hw',
      tier: 2,
      fork: 'B',
      requires: 'hw_eye',
      minMasteryAlt: 2,
      name: 'Паяльник и BIOS',
      desc: 'Открывает починку бракованных б/у деталей в инвентаре (1 ч, Стресс +8); +10% к стабильности разгона OC.'
    },
    {
      id: 'hw_opt',
      branch: 'hardware',
      branchTitle: 'Железячник',
      track: 'hw',
      tier: 3,
      capstone: true,
      requiresAny: ['hw_steady', 'hw_solder'],
      minBranchOwned: 2,
      minMastery: 3,
      name: 'Оптимизатор ядра',
      desc: 'Капстоун: ядро ОС ест 0.95 ГБ вместо 1.2 ГБ RAM, +150 шагов CPU в py-mini.js, авто-защита от 1 утечки памяти.'
    },

    // Ветка 2: Архитектор кода (code)
    {
      id: 'cd_sandbox',
      branch: 'code',
      branchTitle: 'Архитектор кода',
      track: 'code',
      tier: 1,
      requires: null,
      name: 'Сухая сборка',
      desc: '+1 прощённая ошибка на уроках и КР; тестовый прогон скрипта в Uplink не ускоряет Trace.'
    },
    {
      id: 'cd_lowlevel',
      branch: 'code',
      branchTitle: 'Архитектор кода',
      track: 'code',
      tier: 2,
      fork: 'A',
      requires: 'cd_sandbox',
      minMasteryAlt: 2,
      name: 'Низкий уровень',
      desc: '+20% времени на школьных уроках и пятничной КР; −20% нагрузки CPU при работе терминала и IDE.'
    },
    {
      id: 'cd_snippets',
      branch: 'code',
      branchTitle: 'Архитектор кода',
      track: 'code',
      tier: 2,
      fork: 'B',
      requires: 'cd_sandbox',
      minMasteryAlt: 2,
      name: 'Библиотека сниппетов',
      desc: '+100 базовых шагов CPU в py-mini.js; +15% к оплате и XP за уникальные ДЗ.'
    },
    {
      id: 'cd_runtime',
      branch: 'code',
      branchTitle: 'Архитектор кода',
      track: 'code',
      tier: 3,
      capstone: true,
      requiresAny: ['cd_lowlevel', 'cd_snippets'],
      minBranchOwned: 2,
      minMastery: 3,
      name: 'Самописный рантайм',
      desc: 'Капстоун: terminal + py-mini ест 0.2 ГБ вместо 0.6 ГБ RAM, ×1.5 к лимиту шагов CPU, +40% кредитов в Uplink за свой код.'
    },

    // Ветка 3: Призрак (opsec)
    {
      id: 'gh_clean',
      branch: 'ghost',
      branchTitle: 'Призрак',
      track: 'opsec',
      tier: 1,
      requires: null,
      name: 'Чистый почерк',
      desc: 'Продажа ДЗ даёт в 2 раза меньше ALERT и снимает штраф за «повторный стиль» антиплагиата.'
    },
    {
      id: 'gh_silent',
      branch: 'ghost',
      branchTitle: 'Призрак',
      track: 'opsec',
      tier: 2,
      fork: 'A',
      requires: 'gh_clean',
      minMasteryAlt: 2,
      name: 'Бесшумный режим',
      desc: '−35 к ночному шуму (NOISE), окно реакции на шаги родителей увеличивается с 2.5 до 4.5 сек.'
    },
    {
      id: 'gh_sand',
      branch: 'ghost',
      branchTitle: 'Призрак',
      track: 'opsec',
      tier: 2,
      fork: 'B',
      requires: 'gh_clean',
      minMasteryAlt: 2,
      name: 'Следы в песке',
      desc: '−20% к скорости Trace в Uplink и вдвое больше времени до пассивного расследования логов (48 ч).'
    },
    {
      id: 'gh_decoy',
      branch: 'ghost',
      branchTitle: 'Призрак',
      track: 'opsec',
      tier: 3,
      capstone: true,
      requiresAny: ['gh_silent', 'gh_sand'],
      minBranchOwned: 2,
      minMastery: 3,
      name: 'Ложный след',
      desc: 'Капстоун: ночная поимка даёт +10% ALERT вместо +20%; в Uplink −25% к росту CYBER HEAT и −15% к скорости Trace.'
    },

    // Ветка 4: Брокер (social)
    {
      id: 'br_discount',
      branch: 'broker',
      branchTitle: 'Брокер',
      track: 'social',
      tier: 1,
      requires: null,
      name: 'Скидка постоянному',
      desc: '−15% на все товары в «ТехноБайте» и на расходники (паста, воздух, мультиметр).'
    },
    {
      id: 'br_haggle',
      branch: 'broker',
      branchTitle: 'Брокер',
      track: 'social',
      tier: 2,
      fork: 'A',
      requires: 'br_discount',
      minMasteryAlt: 2,
      name: 'Хладнокровный торг',
      desc: 'На Барахолке стартовая скидка торга +15%, продавец никогда не кидает в ЧС с первой попытки.'
    },
    {
      id: 'br_word',
      branch: 'broker',
      branchTitle: 'Брокер',
      track: 'social',
      tier: 2,
      fork: 'B',
      requires: 'br_discount',
      minMasteryAlt: 2,
      name: 'Сарафанное радио',
      desc: '+25% к оплате всех подработок и +1 дополнительный заказ ДЗ в мессенджере каждый день.'
    },
    {
      id: 'br_gray',
      branch: 'broker',
      branchTitle: 'Брокер',
      track: 'social',
      tier: 3,
      capstone: true,
      requiresAny: ['br_haggle', 'br_word'],
      minBranchOwned: 2,
      minMastery: 3,
      name: 'Серая схема',
      desc: 'Капстоун: перепродажа деталей не тратит время (0 ч), битые детали продаются за 65% цены вместо 35%.'
    }
  ];

  // 4 шкалы Мастерства (качаются от реальной практики, дух Cyberpunk 2077 2.0 / Persona 5)
  const MASTERY_THRESHOLDS = [0, 60, 160, 320, 560, 900]; // Ранги 0..5

  const MASTERY_TRACKS = [
    {
      id: 'hw',
      name: 'Железо',
      short: 'HW',
      milestones: {
        1: 'Подсказка совместимости на верстаке',
        3: '−5°C к температуре CPU · Открыт Тир 3 Железячника',
        5: '+10% стабильности разгона без штрафа'
      }
    },
    {
      id: 'code',
      name: 'Код',
      short: 'CODE',
      milestones: {
        1: '+50 шагов CPU в py-mini.js',
        3: '+100 шагов CPU · Открыт Тир 3 Архитектора',
        5: '+150 шагов CPU и +15% XP за код'
      }
    },
    {
      id: 'opsec',
      name: 'Стелс',
      short: 'OPSEC',
      milestones: {
        1: '+0.5 сек к окну реакции ночью',
        3: '−10% к росту ALERT · Открыт Тир 3 Призрака',
        5: '−15% к росту CYBER HEAT'
      }
    },
    {
      id: 'social',
      name: 'Социум',
      short: 'SOC',
      milestones: {
        1: '+5% к шансу успешного торга',
        3: '+10% к цене перепродажи · Открыт Тир 3 Брокера',
        5: 'Ставка кредита Дяди Славы 15% вместо 30%'
      }
    }
  ];

  // 5 стартовых Черт характера (Fallout: New Vegas — честный компромисс + / −)
  const TRAITS = [
    {
      id: 'clean_slate',
      name: 'Чистый лист',
      plus: 'Без штрафов, сбалансированный старт (500 ₽).',
      minus: 'Нет стартового профильного бонуса.'
    },
    {
      id: 'night_owl',
      name: 'Сова',
      plus: 'Ночью (23:00–04:00) расход Сна −40% и +15% XP.',
      minus: 'Утром в будни старт дня с −10 Сна.'
    },
    {
      id: 'perfectionist',
      name: 'Перфекционист',
      plus: '+25% XP и +150 ₽ за «5» и успешный ремонт.',
      minus: 'Провал торга, ошибка ремонта или «2–3» дают +12 Стресса.'
    },
    {
      id: 'tinkerer',
      name: 'Технарь с детства',
      plus: 'Старт с мультиметром DT-830 и Мастерством Железа R1.',
      minus: 'Стартовый бюджет 250 ₽ (−250 ₽), шанс торга −5%.'
    },
    {
      id: 'street_dealer',
      name: 'Уличный делец',
      plus: 'Старт 800 ₽ (+300 ₽) и Чёрная репутация +15.',
      minus: 'Белая репутация растёт на −25% медленнее, старт ALERT 10%.'
    }
  ];

  const HAGGLE_REPLIES = {
    success: [
      '«Ладно, студент, забирай со скидкой, только не тяни.»',
      '«Хорошо торгуешься! Скину цену, раз берёшь прямо сейчас.»',
      '«Уболтал, вот новая цена — по рукам!»'
    ],
    multimeterBonus: '«Ого, ты с мультиметром пришёл? Ладно, скину ещё, только без претензий.»',
    reject: '«Не, за копейки не отдам. Бери по этой цене или проходи мимо.»',
    blacklist: '«Хватит цену сбивать! Всё, лот снят, ты в ЧС.»'
  };

  const POST_REFERENCE = [
    { signal: 'Тишина, кулеры стоят', cause: 'Нет БП, брак БП, не подключён 24-pin ATX или PWR_SW.' },
    { signal: 'Искра + отключение', cause: 'Перегрузка БП (TDP > макс. мощности). На Noname-БП риск сжечь блок!' },
    { signal: 'Кулеры крутятся, писков нет', cause: 'Не подключён 4/8-pin CPU или неисправен процессор / материнка.' },
    { signal: '3 коротких писка (440 Гц)', cause: 'Отсутствует или неисправна планка оперативной памяти (RAM).' },
    { signal: '1 короткий писк (880 Гц)', cause: 'POST пройден успешно! Вход в BIOS Setup.' },
    { signal: 'NO BOOTABLE DEVICE', cause: 'Не установлен накопитель, не подключён SATA или в BIOS не выбран Boot Priority: Drive.' },
    { signal: 'Thermal Shutdown (>105°C)', cause: 'Нет термопасты или не установлен/слабый кулер! Повторный пуск сожжёт CPU.' }
  ];

  function getPerkById(id) {
    return PERKS.find(p => p.id === id) || null;
  }

  function getTraitById(id) {
    return TRAITS.find(t => t.id === id) || TRAITS[0];
  }

  function getMasteryTrack(id) {
    return MASTERY_TRACKS.find(m => m.id === id) || null;
  }

  root.UplinkJobs = {
    HOMEWORK_POOL,
    REPAIR_CASES,
    PERK_BRANCHES,
    PERKS,
    MASTERY_THRESHOLDS,
    MASTERY_TRACKS,
    TRAITS,
    HAGGLE_REPLIES,
    POST_REFERENCE,
    getPerkById,
    getTraitById,
    getMasteryTrack
  };
})(typeof window !== 'undefined' ? window : globalThis);
