/*
 * data/parts.js — полный каталог комплектующих, б/у лотов Барахолки и расходников (22 + 4 позиции)
 * Строго соответствует GDD v0.2 §5.1.
 */
(function (root) {
  'use strict';

  // А. Магазин нового железа «ТехноБайт» (0% брака, гарантия)
  const TECHNOBYTE_PARTS = [
    {
      id: 'psu_aero450',
      category: 'psu',
      name: 'AeroVolt 450W 80+',
      shop: 'technobyte',
      price: 1900,
      maxWatts: 400,
      tdp: 0,
      noise: 24,
      defectChance: 0,
      specs: 'Макс. нагрузка 400W, 80+ Bronze'
    },
    {
      id: 'psu_titan600',
      category: 'psu',
      name: 'TitanPower 600W Gold',
      shop: 'technobyte',
      price: 3200,
      maxWatts: 550,
      shortProtection: true,
      tdp: 0,
      noise: 18,
      defectChance: 0,
      specs: 'Макс. нагрузка 550W, защита от КЗ'
    },
    {
      id: 'mb_h410',
      category: 'mb',
      name: 'ByteStar H410M',
      shop: 'technobyte',
      price: 3200,
      socket: 'LGA1200',
      ramType: 'DDR4',
      ramSlots: 2,
      formFactor: 'mATX',
      hasSata: true,
      hasM2: true,
      supportsOc: false,
      tdp: 25,
      noise: 0,
      defectChance: 0,
      specs: 'LGA1200, DDR4 (2 слота), mATX, SATA+M.2'
    },
    {
      id: 'mb_b450',
      category: 'mb',
      name: 'CyberBoard B450M',
      shop: 'technobyte',
      price: 4100,
      socket: 'AM4',
      ramType: 'DDR4',
      ramSlots: 4,
      formFactor: 'mATX',
      hasSata: true,
      hasM2: true,
      supportsOc: true,
      tdp: 30,
      noise: 0,
      defectChance: 0,
      specs: 'AM4, DDR4 (4 слота), mATX, SATA+M.2, OC'
    },
    {
      id: 'cpu_i3_10100',
      category: 'cpu',
      name: 'Core i3-10100 (iGPU)',
      shop: 'technobyte',
      price: 2900,
      socket: 'LGA1200',
      cores: 4,
      pythonSteps: 650,
      supportsOc: false,
      tdp: 65,
      noise: 0,
      defectChance: 0,
      specs: 'LGA1200, 4 ядра, 650 шагов Python, 65W'
    },
    {
      id: 'cpu_r3_3200g',
      category: 'cpu',
      name: 'Ryzen 3 3200G (Vega)',
      shop: 'technobyte',
      price: 3100,
      socket: 'AM4',
      cores: 4,
      pythonSteps: 750,
      supportsOc: true,
      tdp: 65,
      noise: 0,
      defectChance: 0,
      specs: 'AM4, 4 ядра, 750 шагов Python, OC, 65W'
    },
    {
      id: 'cool_frost95',
      category: 'cooler',
      name: 'FrostTower 95W',
      shop: 'technobyte',
      price: 950,
      coolingW: 95,
      tdp: 0,
      noise: 22,
      defectChance: 0,
      specs: 'Рассеивает до 95W, тихий 22 дБ'
    },
    {
      id: 'cool_silent',
      category: 'cooler',
      name: 'SilentWing 130W',
      shop: 'technobyte',
      radioMarketExclusive: false,
      radioMarketDiscount: true,
      price: 1600,
      coolingW: 130,
      tdp: 0,
      noise: 14,
      defectChance: 0,
      specs: 'Рассеивает до 130W, 14 дБ (снижает ночной шум)'
    },
    {
      id: 'ram_ddr4_8',
      category: 'ram',
      name: 'HyperByte DDR4 8 ГБ',
      shop: 'technobyte',
      price: 2200,
      ramType: 'DDR4',
      ramGb: 8,
      tdp: 5,
      noise: 0,
      defectChance: 0,
      specs: 'DDR4, 8.0 ГБ (комфортная многозадачность)'
    },
    {
      id: 'ram_ddr4_16',
      category: 'ram',
      name: 'HyperByte DDR4 16 ГБ',
      shop: 'technobyte',
      price: 3900,
      ramType: 'DDR4',
      ramGb: 16,
      tdp: 6,
      noise: 0,
      defectChance: 0,
      specs: 'DDR4, 16.0 ГБ (запас под 2–4 неделю)'
    },
    {
      id: 'ssd_sata240',
      category: 'storage',
      name: 'SwiftSSD 240 ГБ',
      shop: 'technobyte',
      price: 1400,
      iface: 'SATA',
      capacityGb: 240,
      speedMult: 2.0,
      isSsd: true,
      tdp: 3,
      noise: 0,
      defectChance: 0,
      specs: 'SATA SSD, скорость загрузки ×2.0'
    },
    {
      id: 'ssd_nvme512',
      category: 'storage',
      name: 'CyberNVMe 512 ГБ',
      shop: 'technobyte',
      price: 2400,
      iface: 'M.2',
      capacityGb: 512,
      speedMult: 3.5,
      isSsd: true,
      tdp: 5,
      noise: 0,
      defectChance: 0,
      specs: 'M.2 NVMe (нужен слот M.2), скорость ×3.5'
    }
  ];

  // Б. «Барахолка» (б/у лоты, обновляются ежедневно, можно торговаться -15%..-25%)
  const FLEA_PARTS = [
    {
      id: 'psu_old350',
      category: 'psu',
      name: 'Noname 350W (б/у)',
      shop: 'flea',
      price: 650,
      maxWatts: 240,
      isNoname: true,
      tdp: 0,
      noise: 38,
      defectChance: 0.25,
      defectTool: 'multimeter',
      defectDesc: 'Просадка линии 12V (видно мультиметром)',
      specs: 'Реально держит 240W, шумный 38 дБ'
    },
    {
      id: 'mb_h61',
      category: 'mb',
      name: 'Office H61M (б/у)',
      shop: 'flea',
      price: 1200,
      socket: 'LGA1155',
      ramType: 'DDR3',
      ramSlots: 2,
      formFactor: 'mATX',
      hasSata: true,
      hasM2: false,
      supportsOc: false,
      tdp: 25,
      noise: 0,
      defectChance: 0.20,
      defectTool: 'loupe',
      defectDesc: 'Вздутые конденсаторы VRM (видно лупой)',
      specs: 'LGA1155, DDR3 (2 слота), mATX, только SATA'
    },
    {
      id: 'mb_a320',
      category: 'mb',
      name: 'Budget A320M (б/у)',
      shop: 'flea',
      price: 1900,
      socket: 'AM4',
      ramType: 'DDR4',
      ramSlots: 2,
      formFactor: 'mATX',
      hasSata: true,
      hasM2: true,
      supportsOc: false,
      tdp: 25,
      noise: 0,
      defectChance: 0.18,
      defectTool: 'loupe',
      defectDesc: 'Микротрещина дорожки питания (видно лупой/мультиметром)',
      specs: 'AM4, DDR4 (2 слота), SATA+M.2, без OC'
    },
    {
      id: 'cpu_i3_2100',
      category: 'cpu',
      name: 'Core i3-2100 (б/у)',
      shop: 'flea',
      price: 900,
      socket: 'LGA1155',
      cores: 2,
      pythonSteps: 350,
      supportsOc: false,
      tdp: 65,
      noise: 0,
      defectChance: 0.15,
      defectTool: 'loupe',
      defectDesc: 'Погнутая контактная ножка (видно лупой)',
      specs: 'LGA1155, 2 ядра, 350 шагов Python, 65W'
    },
    {
      id: 'cpu_ath3000',
      category: 'cpu',
      name: 'Athlon 3000G (б/у)',
      shop: 'flea',
      price: 1300,
      socket: 'AM4',
      cores: 2,
      pythonSteps: 450,
      supportsOc: false,
      tdp: 35,
      noise: 0,
      defectChance: 0.12,
      defectTool: 'loupe',
      defectDesc: 'Погнутые ножки AM4 (видно лупой)',
      specs: 'AM4, 2 ядра, 450 шагов, 35W (очень холодный)'
    },
    {
      id: 'cool_box',
      category: 'cooler',
      name: 'Box-кулер алюм. (б/у)',
      shop: 'flea',
      price: 350,
      coolingW: 65,
      tdp: 0,
      noise: 36,
      defectChance: 0.10,
      defectTool: 'loupe',
      defectDesc: 'Заклинивший подшипник вентилятора',
      specs: 'Рассеивает 65W, 36 дБ (шумный ночью!)'
    },
    {
      id: 'ram_ddr3_2',
      category: 'ram',
      name: 'NoName DDR3 2 ГБ (б/у)',
      shop: 'flea',
      price: 450,
      ramType: 'DDR3',
      ramGb: 2,
      tdp: 4,
      noise: 0,
      defectChance: 0.25,
      defectTool: 'multimeter',
      defectDesc: 'Битый чип памяти (проверка мультиметром)',
      specs: 'DDR3, 2.0 ГБ (ловушка — жёсткий OOM!)'
    },
    {
      id: 'ram_ddr3_4',
      category: 'ram',
      name: 'ValueRAM DDR3 4 ГБ (б/у)',
      shop: 'flea',
      price: 850,
      ramType: 'DDR3',
      ramGb: 4,
      tdp: 5,
      noise: 0,
      defectChance: 0.20,
      defectTool: 'multimeter',
      defectDesc: 'Окисленные контакты / КЗ по питанию',
      specs: 'DDR3, 4.0 ГБ (минимум для комфортной работы)'
    },
    {
      id: 'ram_ddr4_4',
      category: 'ram',
      name: 'ValueRAM DDR4 4 ГБ (б/у)',
      shop: 'flea',
      price: 1050,
      ramType: 'DDR4',
      ramGb: 4,
      tdp: 5,
      noise: 0,
      defectChance: 0.15,
      defectTool: 'multimeter',
      defectDesc: 'Обрыв линии SPD (видно мультиметром)',
      specs: 'DDR4, 4.0 ГБ (можно докупить 2-ю планку)'
    },
    {
      id: 'hdd_250',
      category: 'storage',
      name: 'OldSpin HDD 250 ГБ (б/у)',
      shop: 'flea',
      price: 550,
      iface: 'SATA',
      capacityGb: 250,
      speedMult: 0.7,
      isSsd: false,
      tdp: 8,
      noise: 32,
      defectChance: 0.20,
      defectTool: 'multimeter',
      defectDesc: 'Битые сектора / стучит головка',
      specs: 'SATA HDD, скорость ×0.7, 32 дБ (трещит)'
    }
  ];

  // В. Расходники и инструменты
  const CONSUMABLES = [
    {
      id: 'item_paste',
      category: 'consumable',
      name: 'Термопаста КТП-8 (3 заряда)',
      shop: 'technobyte',
      price: 250,
      charges: 3,
      specs: 'Обязательна при установке кулера и для ремонтов соседям.'
    },
    {
      id: 'item_multimeter',
      category: 'tool',
      name: 'Мультиметр DT-830',
      shop: 'technobyte',
      price: 600,
      unique: true,
      specs: 'Проверяет б/у БП, RAM и материнки до покупки/установки (+аргумент для торга).'
    },
    {
      id: 'item_air',
      category: 'consumable',
      name: 'Баллон сжатого воздуха (3 заряда)',
      shop: 'technobyte',
      price: 200,
      charges: 3,
      specs: 'Чистка пыльных ПК соседей на заказах (снижает температуру на 15°C).'
    },
    {
      id: 'item_mystery',
      category: 'mystery',
      name: '«Коробка с разборки»',
      shop: 'radiomarket',
      price: 800,
      specs: 'Случайные 2–3 б/у детали (может выпасть 8 ГБ DDR4 или лом на запчасти).'
    }
  ];

  const ALL_PARTS = [...TECHNOBYTE_PARTS, ...FLEA_PARTS];
  const PARTS_BY_ID = Object.create(null);
  for (const p of ALL_PARTS) PARTS_BY_ID[p.id] = p;
  for (const c of CONSUMABLES) PARTS_BY_ID[c.id] = c;

  const CATEGORY_LABELS = {
    psu: 'Блок питания',
    mb: 'Материнская плата',
    cpu: 'Процессор (CPU)',
    cooler: 'Кулер CPU',
    ram: 'Оперативная память',
    storage: 'Накопитель (SSD/HDD)',
    consumable: 'Расходник',
    tool: 'Инструмент',
    mystery: 'Спецлот'
  };

  function getPartById(id) {
    return PARTS_BY_ID[id] || null;
  }

  root.UplinkParts = {
    TECHNOBYTE_PARTS,
    FLEA_PARTS,
    CONSUMABLES,
    ALL_PARTS,
    PARTS_BY_ID,
    CATEGORY_LABELS,
    getPartById
  };
})(typeof window !== 'undefined' ? window : globalThis);
