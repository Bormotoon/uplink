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
        desc: 'На рабочем столе соседа (охранник склада BioSynth) лежит файл с графиком обходов и старым паролем. Слить его перекупщикам в теневой чат?',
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
        desc: 'На диске Влада лежит архив с базами данных корпоративной сети. Можно скопировать и продать в андеграунд за +700 ₽.',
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
        desc: 'Список подрядчиков BioSynth Corp. Теневой чат готов заплатить +700 ₽ за копию.',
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

  // 3 ветки перков × 3 тира (GDD v0.2 §8.2)
  const PERKS = [
    // Ветка 1: Железячник
    {
      id: 'hw_eye',
      branch: 'hardware',
      branchTitle: 'Железячник',
      tier: 1,
      requires: null,
      name: 'Намётанный глаз',
      desc: 'На Барахолке сразу подсвечивается шанс брака без мультиметра; осмотр лупой в 2× точнее.'
    },
    {
      id: 'hw_steady',
      branch: 'hardware',
      branchTitle: 'Железячник',
      tier: 2,
      requires: 'hw_eye',
      name: 'Твёрдая рука',
      desc: 'Убирает шанс погнуть ножки CPU / сломать деталь при высоком Стрессе (≥85); +10% к стабильности разгона.'
    },
    {
      id: 'hw_opt',
      branch: 'hardware',
      branchTitle: 'Железячник',
      tier: 3,
      requires: 'hw_steady',
      name: 'Оптимизатор ядра',
      desc: 'Снижает потребление RAM ядром ОС (−15%: 1.2 → 1.0 ГБ) и даёт +150 шагов лимита CPU в py-mini.js.'
    },

    // Ветка 2: Призрак
    {
      id: 'gh_clean',
      branch: 'ghost',
      branchTitle: 'Призрак',
      tier: 1,
      requires: null,
      name: 'Чистый почерк',
      desc: 'Продажа ДЗ даёт в 2 раза меньше ALERT и снимает штраф за «повторный стиль» антиплагиата.'
    },
    {
      id: 'gh_silent',
      branch: 'ghost',
      branchTitle: 'Призрак',
      tier: 2,
      requires: 'gh_clean',
      name: 'Бесшумный режим',
      desc: '−35 к ночному шуму (NOISE), окно реакции на шаги родителей увеличивается с 2.5 до 4.5 сек.'
    },
    {
      id: 'gh_sand',
      branch: 'ghost',
      branchTitle: 'Призрак',
      tier: 3,
      requires: 'gh_silent',
      name: 'Следы в песке',
      desc: '−20% к скорости Trace в Uplink и вдвое больше времени до пассивного расследования логов.'
    },

    // Ветка 3: Брокер
    {
      id: 'br_discount',
      branch: 'broker',
      branchTitle: 'Брокер',
      tier: 1,
      requires: null,
      name: 'Скидка постоянному',
      desc: '−15% на все товары в «ТехноБайте» и на расходники (паста, воздух, мультиметр).'
    },
    {
      id: 'br_haggle',
      branch: 'broker',
      branchTitle: 'Брокер',
      tier: 2,
      requires: 'br_discount',
      name: 'Хладнокровный торг',
      desc: 'На Барахолке стартовая скидка торга +15%, продавец никогда не кидает в ЧС с первой попытки.'
    },
    {
      id: 'br_word',
      branch: 'broker',
      branchTitle: 'Брокер',
      tier: 3,
      requires: 'br_haggle',
      name: 'Сарафанное радио',
      desc: '+25% к оплате всех подработок и +1 дополнительный заказ в мессенджере каждый день.'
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

  root.UplinkJobs = {
    HOMEWORK_POOL,
    REPAIR_CASES,
    PERKS,
    HAGGLE_REPLIES,
    POST_REFERENCE,
    getPerkById
  };
})(typeof window !== 'undefined' ? window : globalThis);
