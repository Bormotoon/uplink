/*
 * engine/shell.js — чистая (без DOM) POSIX-подобная консоль для NetTerm Lite и CYBER-OS.
 * Реализует сетевые и системные утилиты в соответствии с их man-страницами,
 * виртуальную ФС, пайпы (|), справочник 12 корпораций и управление процессами ПК.
 */
(function (root) {
  'use strict';

  // ==================== СЕТЬ МИРА (12 КОРПОРАЦИЙ + ЛОКАЛЬНЫЕ УЗЛЫ) ====================
  const NETWORK_HOSTS = [
    {
      host: 'localhost',
      aliases: ['127.0.0.1', 'loopback'],
      ip: '127.0.0.1',
      ipv6: '::1',
      cidr: '127.0.0.0/8',
      hops: 0,
      baseRtt: 0.05,
      ttl: 64,
      os: 'Linux 6.6 (local)',
      corpId: null,
      ports: [
        { port: 53, proto: 'udp', state: 'open', service: 'domain', version: 'systemd-resolved' }
      ],
      http: { status: 200, server: 'local-loopback', body: '127.0.0.1 loopback OK' },
      txt: ['v=local; host=loopback']
    },
    {
      host: 'school407.local',
      aliases: ['407', 'chmos', 'school', '10.40.7.1'],
      ip: '10.40.7.1',
      ipv6: 'fd00:407::1',
      cidr: '10.40.7.0/24',
      hops: 2,
      baseRtt: 9.2,
      ttl: 62,
      os: 'чМ.ОСь 4.2 (BioSynth Education)',
      corpId: 'biosynth',
      ports: [
        { port: 22, proto: 'tcp', state: 'filtered', service: 'ssh', version: 'OpenSSH 9.2 (чМ.ОСь)' },
        { port: 80, proto: 'tcp', state: 'open', service: 'http', version: 'nginx 1.24 (Кабинет 407)' },
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'BioSynth-Edu-TLS 1.3' }
      ],
      http: {
        status: 200,
        server: 'nginx/1.24 (chM.OS)',
        body: 'Кабинет информатики 407 · Учебный портал чМ.ОСь. Доступ только для учащихся 10-х классов.'
      },
      txt: ['v=edu1; room=407; vendor=BioSynth-Education']
    },
    {
      host: 'city.local',
      aliases: ['bulletin', 'city', '10.77.0.10'],
      ip: '10.77.0.10',
      ipv6: 'fd00:77::10',
      cidr: '10.77.0.0/16',
      hops: 2,
      baseRtt: 11.4,
      ttl: 61,
      os: 'Horizon-Edge OS 3.1',
      corpId: 'horizon',
      ports: [
        { port: 80, proto: 'tcp', state: 'open', service: 'http', version: 'Horizon-Edge/3.1' },
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'Horizon-Edge/3.1 TLS' }
      ],
      http: { status: 200, server: 'Horizon-Edge/3.1', dynamicBulletin: true },
      txt: ['v=spf1 include:horizon.corp ~all', 'feed=city-bulletin-msk']
    },
    {
      host: 'internic.net',
      aliases: ['internic', '198.41.0.4'],
      ip: '198.41.0.4',
      ipv6: '2001:500:2::4',
      cidr: '198.41.0.0/24',
      hops: 3,
      baseRtt: 16.5,
      ttl: 58,
      os: 'BSD-Relay 14.0',
      corpId: null,
      ports: [
        { port: 22, proto: 'tcp', state: 'open', service: 'ssh', version: 'OpenSSH 9.6' },
        { port: 43, proto: 'tcp', state: 'open', service: 'whois', version: 'InterNIC WHOISd 4.1' },
        { port: 53, proto: 'tcp', state: 'open', service: 'domain', version: 'BIND 9.18' }
      ],
      http: { status: 403, server: 'InterNIC-Core', body: '403 Forbidden — Use WHOIS (43/tcp) or SSH relay.' },
      txt: ['v=internic-relay; log-retention=24h']
    },
    {
      host: 'biosynth.corp',
      aliases: ['biosynth', 'biosynth-gw.local', 'gw', '10.77.0.1'],
      ip: '10.77.0.1',
      ipv6: 'fd00:b10::1',
      cidr: '10.77.0.0/16',
      hops: 3,
      baseRtt: 18.4,
      ttl: 54,
      os: 'BioSynth CoreOS 5.1',
      corpId: 'biosynth',
      ports: [
        { port: 22, proto: 'tcp', state: 'filtered', service: 'ssh', version: 'BioSSH 3.4' },
        { port: 80, proto: 'tcp', state: 'open', service: 'http', version: 'BioSynth-GW/2.8' },
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'BioSynth-GW/2.8 TLS' },
        { port: 8080, proto: 'tcp', state: 'open', service: 'http-proxy', version: 'Bio-Registry API' },
        { port: 9001, proto: 'tcp', state: 'filtered', service: 'tor-orport', version: 'BioSynth Telemetry' }
      ],
      http: { status: 200, server: 'BioSynth-GW/2.8', body: '{"service":"BioSynth Education & City Grid","status":"nominal"}' },
      txt: ['v=spf1 ip4:10.77.0.0/16 -all', 'biosynth-grid=msk-north']
    },
    {
      host: 'arasaka.corp',
      aliases: ['arasaka', '10.88.0.1'],
      ip: '10.88.0.1',
      ipv6: '2001:db8:a5a::1',
      cidr: '10.88.0.0/16',
      hops: 5,
      baseRtt: 24.3,
      ttl: 52,
      os: 'Arasaka ICE-OS 7.4',
      corpId: 'arasaka',
      ports: [
        { port: 22, proto: 'tcp', state: 'filtered', service: 'ssh', version: 'Arasaka-Bastion 4.0' },
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'Arasaka-SecGW/7.4' },
        { port: 8443, proto: 'tcp', state: 'filtered', service: 'https-alt', version: 'BlackICE Sentinel' }
      ],
      http: { status: 403, server: 'Arasaka-SecGW/7.4', body: 'ARASAKA SECURITY GATEWAY // UNAUTHORIZED ACCESS LOGGED.' },
      txt: ['v=spf1 ip4:10.88.0.0/16 -all', 'arasaka-sec=tokyo-msk-backbone']
    },
    {
      host: 'ares.corp',
      aliases: ['ares', 'ares-macrotechnology', '10.91.0.1'],
      ip: '10.91.0.1',
      ipv6: '2001:db8:a9e::1',
      cidr: '10.91.0.0/16',
      hops: 6,
      baseRtt: 41.2,
      ttl: 49,
      os: 'Ares Tactical Linux 6.1',
      corpId: 'ares',
      ports: [
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'Ares-Grid/5.0' },
        { port: 5060, proto: 'tcp', state: 'filtered', service: 'sip', version: 'Knight-Comms' }
      ],
      http: { status: 200, server: 'Ares-Grid/5.0', body: 'Ares Macrotechnology — Detroit Industrial & Aerospace Portal.' },
      txt: ['v=spf1 ip4:10.91.0.0/16 -all', 'hq=detroit']
    },
    {
      host: 'aztechnology.corp',
      aliases: ['aztechnology', 'aztech', '10.92.0.1'],
      ip: '10.92.0.1',
      ipv6: '2001:db8:a2t::1',
      cidr: '10.92.0.0/16',
      hops: 6,
      baseRtt: 48.7,
      ttl: 48,
      os: 'Aztech-OS 3.9',
      corpId: 'aztech',
      ports: [
        { port: 80, proto: 'tcp', state: 'open', service: 'http', version: 'Aztech-Supply/2.2' },
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'Aztech-Supply/2.2 TLS' }
      ],
      http: { status: 200, server: 'Aztech-Supply/2.2', body: 'Aztechnology Consumer & Ration Distribution Network.' },
      txt: ['v=spf1 ip4:10.92.0.0/16 -all', 'region=aztlan-global']
    },
    {
      host: 'evo.corp',
      aliases: ['evo', 'yamatetsu', '10.93.0.1'],
      ip: '10.93.0.1',
      ipv6: '2001:db8:e70::1',
      cidr: '10.93.0.0/16',
      hops: 4,
      baseRtt: 29.6,
      ttl: 55,
      os: 'Evo-FreightOS 4.8',
      corpId: 'evo',
      ports: [
        { port: 22, proto: 'tcp', state: 'open', service: 'ssh', version: 'OpenSSH 9.4 (Vladivostok Hub)' },
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'Evo-Logistics/4.8' }
      ],
      http: { status: 200, server: 'Evo-Logistics/4.8', body: 'Evo Corporation (formerly Yamatetsu) — Vladivostok Freight & Rail Hub.' },
      txt: ['v=spf1 ip4:10.93.0.0/16 -all', 'hq=vladivostok', 'legacy=yamatetsu.jp']
    },
    {
      host: 'horizon.corp',
      aliases: ['horizon', '10.94.0.1'],
      ip: '10.94.0.1',
      ipv6: '2001:db8:407::1',
      cidr: '10.94.0.0/16',
      hops: 4,
      baseRtt: 21.8,
      ttl: 56,
      os: 'Horizon-Edge OS 3.1',
      corpId: 'horizon',
      ports: [
        { port: 80, proto: 'tcp', state: 'open', service: 'http', version: 'Horizon-CDN/3.1' },
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'Horizon-CDN/3.1 TLS' }
      ],
      http: { status: 200, server: 'Horizon-CDN/3.1', body: 'Horizon Media Group — We Know What You Think.' },
      txt: ['v=spf1 ip4:10.94.0.0/16 -all', 'media-syndication=active']
    },
    {
      host: 'mitsuhama.corp',
      aliases: ['mitsuhama', 'mct', '10.95.0.1'],
      ip: '10.95.0.1',
      ipv6: '2001:db8:9c7::1',
      cidr: '10.95.0.0/16',
      hops: 5,
      baseRtt: 35.1,
      ttl: 51,
      os: 'MCT-ZeroZone 6.0',
      corpId: 'mct',
      ports: [
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'MCT-Compute/6.0' },
        { port: 6443, proto: 'tcp', state: 'filtered', service: 'k8s-api', version: 'MCT Cluster Control' }
      ],
      http: { status: 403, server: 'MCT-Compute/6.0', body: 'Mitsuhama Computer Technologies — Zero-Zone Perimeter.' },
      txt: ['v=spf1 ip4:10.95.0.0/16 -all', 'hq=kyoto']
    },
    {
      host: 'spinrad.corp',
      aliases: ['spinrad', 'spinrad-global', '10.96.0.1'],
      ip: '10.96.0.1',
      ipv6: '2001:db8:591::1',
      cidr: '10.96.0.0/16',
      hops: 5,
      baseRtt: 33.4,
      ttl: 53,
      os: 'Spinrad-NetOS 2.5',
      corpId: 'spinrad',
      ports: [
        { port: 80, proto: 'tcp', state: 'open', service: 'http', version: 'Spinrad-Exchange/2.5' },
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'Spinrad-Exchange/2.5 TLS' }
      ],
      http: { status: 200, server: 'Spinrad-Exchange/2.5', body: 'Spinrad Global — Corporate Court Seat Lease & Asset Clearing.' },
      txt: ['v=spf1 ip4:10.96.0.0/16 -all', 'merger=spinrad+sandstorm']
    },
    {
      host: 'renraku.corp',
      aliases: ['renraku', '10.97.0.1'],
      ip: '10.97.0.1',
      ipv6: '2001:db8:9e9::1',
      cidr: '10.97.0.0/16',
      hops: 5,
      baseRtt: 31.9,
      ttl: 52,
      os: 'Renraku ArcologyOS 8.2',
      corpId: 'renraku',
      ports: [
        { port: 22, proto: 'tcp', state: 'filtered', service: 'ssh', version: 'Renraku-SSHd 8.2' },
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'Renraku-DeckGW/8.2' },
        { port: 3306, proto: 'tcp', state: 'filtered', service: 'mysql', version: 'Renraku-DB' }
      ],
      http: { status: 200, server: 'Renraku-DeckGW/8.2', body: 'Renraku Computer Systems — Enterprise Hardware & Security.' },
      txt: ['v=spf1 ip4:10.97.0.0/16 -all', 'hardware=server-blades']
    },
    {
      host: 'saeder-krupp.corp',
      aliases: ['saeder-krupp', 'sk', 'saeder', '10.98.0.1'],
      ip: '10.98.0.1',
      ipv6: '2001:db8:5ae::1',
      cidr: '10.98.0.0/16',
      hops: 4,
      baseRtt: 26.5,
      ttl: 55,
      os: 'SK-IndustrieOS 9.0',
      corpId: 'saeder_krupp',
      ports: [
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'SK-Core/9.0' },
        { port: 502, proto: 'tcp', state: 'filtered', service: 'modbus', version: 'SK SCADA Grid' }
      ],
      http: { status: 200, server: 'SK-Core/9.0', body: 'Saeder-Krupp Heavy Industries — Essen European Backbone.' },
      txt: ['v=spf1 ip4:10.98.0.0/16 -all', 'hq=essen', 'chair=lofwyr']
    },
    {
      host: 'shiawase.corp',
      aliases: ['shiawase', '10.99.0.1'],
      ip: '10.99.0.1',
      ipv6: '2001:db8:541::1',
      cidr: '10.99.0.0/16',
      hops: 5,
      baseRtt: 30.2,
      ttl: 54,
      os: 'Shiawase PowerGrid OS 5.3',
      corpId: 'shiawase',
      ports: [
        { port: 80, proto: 'tcp', state: 'open', service: 'http', version: 'Shiawase-Grid/5.3' },
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'Shiawase-Grid/5.3 TLS' }
      ],
      http: { status: 200, server: 'Shiawase-Grid/5.3', body: 'Shiawase Corporation — Energy, Biotech & Municipal Lighting Schedules.' },
      txt: ['v=spf1 ip4:10.99.0.0/16 -all', 'charter=extraterritorial-01']
    },
    {
      host: 'wuxing.corp',
      aliases: ['wuxing', '10.100.0.1'],
      ip: '10.100.0.1',
      ipv6: '2001:db8:808::1',
      cidr: '10.100.0.0/16',
      hops: 6,
      baseRtt: 39.8,
      ttl: 50,
      os: 'Wuxing FinNet OS 4.4',
      corpId: 'wuxing',
      ports: [
        { port: 443, proto: 'tcp', state: 'open', service: 'https', version: 'Wuxing-SWIFT/4.4' },
        { port: 8080, proto: 'tcp', state: 'open', service: 'http-proxy', version: 'Pacific Freight API' }
      ],
      http: { status: 200, server: 'Wuxing-SWIFT/4.4', body: 'Wuxing Incorporated — Hong Kong Clearing & Pacific Prosperity Group.' },
      txt: ['v=spf1 ip4:10.100.0.0/16 -all', 'hq=hong-kong', 'alliance=pacific-prosperity']
    }
  ];

  // ==================== MAN-СТРАНИЦЫ ====================
  const MAN_PAGES = {
    ping: {
      section: 8,
      short: 'send ICMP ECHO_REQUEST to network hosts',
      synopsis: 'ping [-c count] [-i interval] [-s packetsize] [-t ttl] [-q] [-4] [-W timeout] destination',
      description: 'Отправляет ICMP ECHO_REQUEST указанному узлу (домену, CLI-имени корпорации или IP) и выводит статистику RTT и потерь пакетов.',
      options: [
        '-c count       Остановиться после отправки count пакетов (по умолчанию 4, макс. 20).',
        '-i interval    Интервал между пакетами в секундах (по умолчанию 1.0).',
        '-s packetsize  Размер полезной нагрузки в байтах (по умолчанию 56 -> 64 байта с заголовком ICMP).',
        '-t ttl         Установить IP Time to Live (1..255). Если меньше числа хопов — вернёт Time to live exceeded.',
        '-q             Тихий вывод: только заголовок и итоговая статистика.',
        '-4             Использовать только IPv4.',
        '-W timeout     Таймаут ожидания ответа в секундах.'
      ],
      examples: ['ping arasaka.corp', 'ping -c 3 -s 128 biosynth', 'ping -t 1 saeder-krupp', 'ping -q -c 5 evo']
    },
    traceroute: {
      section: 8,
      short: 'print the route packets trace to network host',
      synopsis: 'traceroute [-n] [-m max_ttl] [-q nqueries] host',
      description: 'Отображает цепочку маршрутизаторов (хопов) и время отклика до целевого узла в городской и корпоративной сети.',
      options: [
        '-n             Выводить числовые IP-адреса без резолвинга имён.',
        '-m max_ttl     Максимальное число хопов (по умолчанию 30).',
        '-q nqueries    Число проб на каждый хоп (по умолчанию 3, макс. 5).'
      ],
      examples: ['traceroute arasaka.corp', 'traceroute -n -m 4 biosynth', 'traceroute evo']
    },
    whois: {
      section: 1,
      short: 'client for the whois directory service',
      synopsis: 'whois [-H] object',
      description: 'Запрашивает регистрационную запись корпорации, домена или IP-подсети из базы InterNIC.',
      options: [
        '-H             Скрыть юридический дисклеймер реестра.'
      ],
      examples: ['whois arasaka', 'whois saeder-krupp.corp', 'whois 10.93.0.1']
    },
    dig: {
      section: 1,
      short: 'DNS lookup utility',
      synopsis: 'dig [@server] name [type] [+short]',
      description: 'Выполняет DNS-запрос к серверу имён. Поддерживает типы записей A, AAAA, MX, NS, TXT, ANY.',
      options: [
        '@server        Адрес DNS-сервера (по умолчанию 10.77.0.53).',
        'type           Тип записи: A, AAAA, MX, NS, TXT, ANY (по умолчанию A).',
        '+short         Краткий вывод (только значения записей).'
      ],
      examples: ['dig biosynth.corp', 'dig arasaka.corp TXT', 'dig evo.corp A +short']
    },
    nslookup: {
      section: 1,
      short: 'query Internet name servers',
      synopsis: 'nslookup [-type=TYPE] host [server]',
      description: 'Инструмент разрешения доменных имён и просмотра DNS-записей корпораций.',
      options: [
        '-type=TYPE     Тип запрашиваемой записи (A, AAAA, MX, NS, TXT).'
      ],
      examples: ['nslookup horizon.corp', 'nslookup -type=TXT shiawase.corp']
    },
    nmap: {
      section: 1,
      short: 'Network exploration tool and security / port scanner',
      synopsis: 'nmap [-sS|-sT|-sV|-sn] [-p ports] [-F] [-O] target',
      description: 'Сканирует узлы и открытые TCP/UDP-порты в локальной подсети или на шлюзах корпораций.',
      options: [
        '-sS / -sT      TCP SYN / Connect сканирование портов.',
        '-sV            Определение версий запущенных сервисов.',
        '-sn            Ping-сканирование (обнаружение хостов без сканирования портов).',
        '-p ports       Список или диапазон портов (например, -p 80,443 или -p 20-100).',
        '-F             Быстрое сканирование популярных портов.',
        '-O             Определение операционной системы узла.'
      ],
      examples: ['nmap -sV biosynth.corp', 'nmap -O arasaka', 'nmap -sn 10.77.0.0/24', 'nmap -p 80,443 school407.local']
    },
    curl: {
      section: 1,
      short: 'transfer a URL',
      synopsis: 'curl [-I|--head] [-i|--include] [-s|--silent] [-v|--verbose] [-X METHOD] URL',
      description: 'Выполняет HTTP/HTTPS-запрос к узлу и выводит ответ сервера.',
      options: [
        '-I, --head     Запросить только HTTP-заголовки (HEAD).',
        '-i, --include  Включить HTTP-заголовки в вывод вместе с телом ответа.',
        '-s, --silent   Тихий режим без служебных сообщений.',
        '-v, --verbose  Подробный вывод соединения и заголовков запроса/ответа.',
        '-X METHOD      Указать HTTP-метод (GET, HEAD, POST, OPTIONS).'
      ],
      examples: ['curl http://city.local/bulletin', 'curl -I https://arasaka.corp', 'curl -v https://biosynth.corp']
    },
    ip: {
      section: 8,
      short: 'show / manipulate routing, network devices, interfaces',
      synopsis: 'ip [addr|route|link]',
      description: 'Отображает сетевые интерфейсы (lo, wlan0/eth0), IP-адреса и таблицу маршрутизации устройства.',
      options: [
        'a, addr        Показать IP-адреса интерфейсов.',
        'r, route       Показать таблицу маршрутизации.',
        'l, link        Показать состояние сетевых интерфейсов.'
      ],
      examples: ['ip a', 'ip route', 'ip link']
    },
    ifconfig: {
      section: 8,
      short: 'configure a network interface',
      synopsis: 'ifconfig [interface]',
      description: 'Показывает конфигурацию активных сетевых интерфейсов (lo, wlan0 или eth0).',
      options: ['interface      Имя конкретного интерфейса (например, lo, wlan0, eth0).'],
      examples: ['ifconfig', 'ifconfig lo']
    },
    ss: {
      section: 8,
      short: 'another utility to investigate sockets',
      synopsis: 'ss [-t] [-u] [-l] [-p] [-n]',
      description: 'Показывает открытые сокеты и активные сетевые соединения устройства.',
      options: [
        '-t             Только TCP-сокеты.',
        '-u             Только UDP-сокеты.',
        '-l             Только слушающие (LISTEN) сокеты.',
        '-p             Показать процессы, владеющие сокетами.',
        '-n             Не преобразовывать номера портов в имена сервисов.'
      ],
      examples: ['ss -tulpn', 'ss -tn']
    },
    netstat: {
      section: 8,
      short: 'Print network connections and listening sockets',
      synopsis: 'netstat [-t] [-u] [-l] [-p] [-n] [-a]',
      description: 'Выводит активные сетевые подключения и открытые порты (совместим с ss).',
      options: ['-t, -u, -l, -p, -n, -a — фильтрация и числовой вывод сокетов.'],
      examples: ['netstat -tulpn', 'netstat -an']
    },
    ls: {
      section: 1,
      short: 'list directory contents',
      synopsis: 'ls [-a] [-l] [-h] [-1] [FILE...]',
      description: 'Выводит список файлов и каталогов виртуальной файловой системы.',
      options: [
        '-a             Показывать скрытые файлы (начинающиеся с точки).',
        '-l             Подробный табличный формат (права, владелец, размер, дата).',
        '-h             Человекочитаемые размеры (вместе с -l).',
        '-1             По одному файлу на строку.'
      ],
      examples: ['ls -la', 'ls -lh /var/log', 'ls /etc']
    },
    cd: {
      section: 1,
      short: 'change the working directory',
      synopsis: 'cd [dir]',
      description: 'Меняет текущий рабочий каталог. Без аргументов или с ~ переходит в /home/user.',
      options: [],
      examples: ['cd /var/log', 'cd ..', 'cd ~']
    },
    pwd: {
      section: 1,
      short: 'print name of current/working directory',
      synopsis: 'pwd',
      description: 'Выводит полный путь текущего рабочего каталога.',
      options: [],
      examples: ['pwd']
    },
    cat: {
      section: 1,
      short: 'concatenate files and print on the standard output',
      synopsis: 'cat [-n] [FILE...]',
      description: 'Выводит содержимое одного или нескольких файлов.',
      options: ['-n             Нумеровать все строки вывода.'],
      examples: ['cat /etc/hosts', 'cat -n /var/log/syslog']
    },
    head: {
      section: 1,
      short: 'output the first part of files',
      synopsis: 'head [-n NUM] [FILE...]',
      description: 'Выводит первые NUM строк файла или потока (по умолчанию 10).',
      options: ['-n NUM         Количество строк для вывода.'],
      examples: ['head -n 5 /etc/hosts', 'cat /var/log/syslog | head -n 3']
    },
    tail: {
      section: 1,
      short: 'output the last part of files',
      synopsis: 'tail [-n NUM] [FILE...]',
      description: 'Выводит последние NUM строк файла или потока (по умолчанию 10).',
      options: ['-n NUM         Количество строк для вывода.'],
      examples: ['tail -n 5 /var/log/syslog']
    },
    grep: {
      section: 1,
      short: 'print lines that match patterns',
      synopsis: 'grep [-i] [-n] [-v] [-c] [-E] PATTERN [FILE...]',
      description: 'Ищет строки, совпадающие с шаблоном, в файлах или на стандартном вводе (через |).',
      options: [
        '-i             Регистронезависимый поиск.',
        '-n             Выводить номер каждой найденной строки.',
        '-v             Инвертировать совпадение (выводить несовпадающие строки).',
        '-c             Вывести только количество совпавших строк.',
        '-E             Расширенные регулярные выражения.'
      ],
      examples: ['grep -i arasaka /etc/hosts', 'ps aux | grep python', 'cat /var/log/syslog | grep -n BioSynth']
    },
    wc: {
      section: 1,
      short: 'print newline, word, and byte counts',
      synopsis: 'wc [-l] [-w] [-c] [FILE...]',
      description: 'Подсчитывает число строк (-l), слов (-w) и байт (-c).',
      options: ['-l строки, -w слова, -c байты.'],
      examples: ['wc -l /etc/hosts', 'ls /etc | wc -l']
    },
    find: {
      section: 1,
      short: 'search for files in a directory hierarchy',
      synopsis: 'find [path] [-name pattern]',
      description: 'Рекурсивно ищет файлы и каталоги в виртуальной ФС.',
      options: ['-name pattern  Фильтр по имени файла (поддерживает * и ?).'],
      examples: ['find /home/user', 'find / -name "*.log"']
    },
    ps: {
      section: 1,
      short: 'report a snapshot of the current processes',
      synopsis: 'ps [aux|-ef|-e]',
      description: 'Показывает список запущенных процессов устройства (на домашнем ПК — реальные процессы CYBER-OS).',
      options: ['aux, -ef, -e   Подробный список процессов с PID, CPU, RAM и командой.'],
      examples: ['ps', 'ps aux']
    },
    kill: {
      section: 1,
      short: 'send a signal to a process',
      synopsis: 'kill [-9|-15|-l] PID',
      description: 'Завершает процесс по его PID. На домашнем ПК реально освобождает RAM в Диспетчере задач CYBER-OS.',
      options: ['-9 (SIGKILL), -15 (SIGTERM), -l (список сигналов).'],
      examples: ['kill -9 104', 'kill -l']
    },
    free: {
      section: 1,
      short: 'display amount of free and used memory in the system',
      synopsis: 'free [-h|-m|-b]',
      description: 'Показывает объём оперативной памяти (RAM) и файла подкачки (Swap) текущего устройства.',
      options: ['-h человекочитаемый, -m в мегабайтах, -b в байтах.'],
      examples: ['free -h', 'free -m']
    },
    uname: {
      section: 1,
      short: 'print system information',
      synopsis: 'uname [-a|-s|-n|-r|-m|-o]',
      description: 'Выводит сведения о ядре и архитектуре ОС.',
      options: ['-a всё, -s ядро, -n hostname, -r релиз, -m архитектура, -o ОС.'],
      examples: ['uname -a', 'uname -r']
    },
    uptime: {
      section: 1,
      short: 'Tell how long the system has been running',
      synopsis: 'uptime [-p]',
      description: 'Показывает текущее игровое время, аптайм и нагрузку системы.',
      options: ['-p             Короткий человекочитаемый формат.'],
      examples: ['uptime', 'uptime -p']
    },
    date: {
      section: 1,
      short: 'print the system date and time',
      synopsis: 'date [+FORMAT]',
      description: 'Выводит текущую дату и время в мире игры (сентябрь 2026). Поддерживает %Y, %m, %d, %H, %M, %S.',
      options: ['+FORMAT        Пользовательский формат вывода.'],
      examples: ['date', 'date +%H:%M', 'date +%Y-%m-%d']
    },
    whoami: {
      section: 1,
      short: 'print effective userid',
      synopsis: 'whoami',
      description: 'Выводит имя текущего пользователя консоли.',
      options: [],
      examples: ['whoami']
    },
    id: {
      section: 1,
      short: 'print real and effective user and group IDs',
      synopsis: 'id',
      description: 'Выводит UID, GID и группы текущего пользователя.',
      options: [],
      examples: ['id']
    },
    hostname: {
      section: 1,
      short: 'show the system host name',
      synopsis: 'hostname [-i]',
      description: 'Показывает сетевое имя устройства (или IP-адрес с флагом -i).',
      options: ['-i             Показать IP-адрес хоста.'],
      examples: ['hostname', 'hostname -i']
    },
    env: {
      section: 1,
      short: 'display environment variables',
      synopsis: 'env',
      description: 'Выводит переменные окружения текущей оболочки.',
      options: [],
      examples: ['env']
    },
    echo: {
      section: 1,
      short: 'display a line of text',
      synopsis: 'echo [-n] [STRING...]',
      description: 'Выводит аргументы с подстановкой переменных ($USER, $HOME, $PWD, $HOST, $SEED).',
      options: ['-n             Без перевода строки.'],
      examples: ['echo $PWD', 'echo "Seed: $SEED"']
    },
    history: {
      section: 1,
      short: 'GNU History Library command list',
      synopsis: 'history [-c]',
      description: 'Показывает историю введённых команд или очищает её (-c).',
      options: ['-c             Очистить историю команд.'],
      examples: ['history', 'history -c']
    },
    man: {
      section: 1,
      short: 'an interface to the system reference manuals',
      synopsis: 'man [-k keyword] [command]',
      description: 'Отображает справочное руководство (manual page) для указанной команды.',
      options: ['-k keyword     Поиск команд по ключевому слову в описаниях.'],
      examples: ['man ping', 'man nmap', 'man -k network']
    },
    corps: {
      section: 1,
      short: 'list known megacorporations and their CLI domains',
      synopsis: 'corps [cli-name]',
      description: 'Показывает реестр мегакорпораций мира Uplink (BioSynth, Arasaka и Совет AAA) и их домены для сетевых утилит.',
      options: [],
      examples: ['corps', 'corps arasaka']
    },
    decode: {
      section: 1,
      short: 'attempt to decode intercepted PROTOCOL_0 packet',
      synopsis: 'decode',
      description: 'Пытается расшифровать перехваченный пакет PROTOCOL_0. Требует >= 2 ГБ RAM (на телефоне NetTerm Lite падает с OOM).',
      options: [],
      examples: ['decode']
    },
    scan: {
      section: 1,
      short: 'quick local subnet discovery (alias for local nmap)',
      synopsis: 'scan',
      description: 'Быстрый скан локальной подсети и ближайших шлюзов (127.0.0.1, BioSynth GW, Кабинет 407).',
      options: [],
      examples: ['scan']
    },
    chats: {
      section: 1,
      short: 'read underground flea-market channel',
      synopsis: 'chats',
      description: 'Проверяет открытый и закрытый (при Чёрной репутации >= 30) каналы Барахолки.',
      options: [],
      examples: ['chats']
    },
    status: {
      section: 1,
      short: 'show current day, time and PC hardware summary',
      synopsis: 'status',
      description: 'Выводит краткую сводку текущего дня, времени, собранного ПК и статуса POST.',
      options: [],
      examples: ['status']
    },
    seed: {
      section: 1,
      short: 'show current procedural run seed',
      synopsis: 'seed',
      description: 'Показывает числовой seed текущего прохождения.',
      options: [],
      examples: ['seed']
    },
    clear: {
      section: 1,
      short: 'clear the terminal screen',
      synopsis: 'clear',
      description: 'Очищает экран терминала.',
      options: [],
      examples: ['clear']
    },
    help: {
      section: 1,
      short: 'list available shell commands',
      synopsis: 'help',
      description: 'Выводит краткий список всех доступных команд. Для подробностей используй man <команда>.',
      options: [],
      examples: ['help']
    }
  };

  // ==================== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ====================
  function tokenize(str) {
    const tokens = [];
    let cur = '';
    let quote = null;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (quote) {
        if (ch === quote) quote = null;
        else cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '|') {
        if (cur) { tokens.push(cur); cur = ''; }
        tokens.push('|');
      } else if (/\s/.test(ch)) {
        if (cur) { tokens.push(cur); cur = ''; }
      } else {
        cur += ch;
      }
    }
    if (cur) tokens.push(cur);
    return tokens;
  }

  function splitPipeline(tokens) {
    const stages = [];
    let cur = [];
    for (const t of tokens) {
      if (t === '|') {
        if (cur.length) stages.push(cur);
        cur = [];
      } else {
        cur.push(t);
      }
    }
    if (cur.length) stages.push(cur);
    return stages;
  }

  function getCorps() {
    return (root.UplinkCalendar && Array.isArray(root.UplinkCalendar.CORPORATIONS))
      ? root.UplinkCalendar.CORPORATIONS
      : [];
  }

  function findHost(query) {
    if (!query) return null;
    const q = String(query).trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
    for (const h of NETWORK_HOSTS) {
      if (h.host === q || h.ip === q) return h;
      if (h.aliases && h.aliases.includes(q)) return h;
    }
    // Поиск по CLI-имени или названию корпорации
    const corp = getCorps().find(c =>
      c.cli === q || c.id === q || c.name.toLowerCase() === q
    );
    if (corp) {
      return NETWORK_HOSTS.find(h => h.corpId === corp.id) || null;
    }
    return null;
  }

  function formatManPage(name) {
    const m = MAN_PAGES[name];
    if (!m) return `No manual entry for ${name}`;
    const lines = [
      `${name.toUpperCase()}(${m.section})                    Uplink Manual                    ${name.toUpperCase()}(${m.section})`,
      '',
      'NAME',
      `       ${name} - ${m.short}`,
      '',
      'SYNOPSIS',
      `       ${m.synopsis}`,
      '',
      'DESCRIPTION',
      `       ${m.description}`
    ];
    if (m.options && m.options.length) {
      lines.push('', 'OPTIONS');
      for (const opt of m.options) lines.push(`       ${opt}`);
    }
    if (m.examples && m.examples.length) {
      lines.push('', 'EXAMPLES');
      for (const ex of m.examples) lines.push(`       $ ${ex}`);
    }
    return lines.join('\n');
  }

  function resolvePath(cwd, target) {
    if (!target || target === '~') return '/home/user';
    let p = target.startsWith('~/') ? '/home/user/' + target.slice(2) : target;
    if (!p.startsWith('/')) p = (cwd === '/' ? '' : cwd) + '/' + p;
    const parts = p.split('/').filter(Boolean);
    const out = [];
    for (const seg of parts) {
      if (seg === '.') continue;
      if (seg === '..') out.pop();
      else out.push(seg);
    }
    return '/' + out.join('/');
  }

  function buildVfs(state, device) {
    const Cal = root.UplinkCalendar;
    const St = root.UplinkState;
    const dayInfo = Cal ? Cal.getDayInfo(state.day) : { dateLabel: 'Вт, 1 сен', bulletin: '' };
    const timeStr = St ? St.formatTime(state.timeMin) : '07:30';
    const isPc = device === 'pc';

    const hostsLines = [
      '127.0.0.1       localhost',
      '10.40.7.1       school407.local',
      '10.77.0.10      city.local',
      '198.41.0.4      internic.net'
    ];
    for (const h of NETWORK_HOSTS) {
      if (h.corpId) hostsLines.push(`${h.ip.padEnd(16)}${h.host} ${h.aliases[0] || ''}`.trim());
    }

    const syslogLines = [
      `Sep 0${state.day} ${timeStr} ${isPc ? 'cyber-os' : 'phone'} kernel: ${isPc ? 'CYBER-OS 6.6.1-uplink booted' : 'NetTerm Lite v0.5 mobile sandbox initialized'}`,
      `Sep 0${state.day} ${timeStr} ${isPc ? 'cyber-os' : 'phone'} dhcpcd[214]: leased ${isPc ? '192.168.1.42' : '10.77.4.18'} from 10.77.0.1`,
      `Sep 0${state.day} ${timeStr} ${isPc ? 'cyber-os' : 'phone'} bulletin-sync[310]: ${dayInfo.bulletin}`
    ];
    if (state.prologueSeen) {
      syslogLines.push(`Sep 01 14:00 chm-os-407 net-tap[407]: intercepted packet BIOSYNTH // PROTOCOL_0 (saved to /home/user/notes/protocol_0.txt)`);
    }
    if (state.uplink && state.uplink.internicDirty) {
      syslogLines.push(`Sep 0${state.day} ${timeStr} internic-audit[88]: WARNING ROUTED 127.0.0.1 trace record still present on InterNIC`);
    }

    const files = {
      '/etc/hosts': hostsLines.join('\n'),
      '/etc/resolv.conf': 'nameserver 10.77.0.53\nnameserver 198.41.0.4\nsearch corp local',
      '/etc/hostname': isPc ? 'cyber-os' : 'netterm-phone',
      '/etc/os-release': isPc
        ? 'NAME="CYBER-OS"\nVERSION="0.2.0 (Uplink)"\nID=cyberos\nHOME_URL="http://school407.local"'
        : 'NAME="NetTerm Lite"\nVERSION="0.5 (Mobile Sandbox)"\nID=netterm',
      '/var/log/syslog': syslogLines.join('\n'),
      '/var/log/auth.log': [
        `Sep 0${state.day} ${timeStr} login[101]: session opened for user (uid=1000)`,
        `Sep 0${state.day} ${timeStr} sshd[402]: Failed password for root from 10.88.0.1 port 51422 ssh2`
      ].join('\n'),
      '/home/user/readme.txt': [
        'Добро пожаловать в терминал Uplink.',
        'Введи `help` для списка команд или `man <команда>` для подробного руководства.',
        'Примеры: `ping -c 3 arasaka.corp`, `whois saeder-krupp`, `nmap -sV biosynth.corp`, `cat /etc/hosts | grep evo`.'
      ].join('\n'),
      '/home/user/.profile': 'export PATH=/usr/local/sbin:/usr/local/bin:/usr/bin:/bin\nexport LANG=ru_RU.UTF-8',
      '/home/user/notes/schedule.txt': `День ${state.day} (${dayInfo.dateLabel}) · ${dayInfo.title || 'Выходной'}\nГородской эфир: ${dayInfo.bulletin}`
    };

    if (state.prologueSeen && Cal && Cal.LESSON_1_BUSES && Cal.LESSON_1_BUSES.prologuePacket) {
      const p = Cal.LESSON_1_BUSES.prologuePacket;
      files['/home/user/notes/protocol_0.txt'] = [
        p.header,
        p.from,
        p.deadline,
        '',
        p.body,
        '',
        p.note
      ].join('\n');
    }

    const dirs = new Set(['/', '/etc', '/var', '/var/log', '/home', '/home/user', '/home/user/notes']);
    return { files, dirs };
  }

  function listDirEntries(vfs, dirPath) {
    const prefix = dirPath === '/' ? '/' : dirPath + '/';
    const entries = new Map();
    for (const d of vfs.dirs) {
      if (d === dirPath) continue;
      if (d.startsWith(prefix)) {
        const rest = d.slice(prefix.length).split('/')[0];
        if (rest) entries.set(rest, { name: rest, isDir: true, size: 4096 });
      }
    }
    for (const [f, content] of Object.entries(vfs.files)) {
      if (f.startsWith(prefix)) {
        const rest = f.slice(prefix.length);
        if (!rest.includes('/')) {
          entries.set(rest, { name: rest, isDir: false, size: content.length });
        }
      }
    }
    return Array.from(entries.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  function wildcardToRegex(pat) {
    const escaped = pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
    return new RegExp('^' + escaped + '$');
  }

  function getProcesses(state, device) {
    if (device === 'pc' && Array.isArray(state.pcProcesses)) {
      return state.pcProcesses
        .filter(p => p.running)
        .map((p, idx) => ({
          pid: 100 + idx + 1,
          id: p.id,
          user: p.essential ? 'root' : 'user',
          cpu: (p.cpuPct || 1).toFixed(1),
          mem: state.pc.ramTotalGb > 0 ? ((p.ramGb / state.pc.ramTotalGb) * 100).toFixed(1) : '0.0',
          ramGb: p.ramGb,
          essential: !!p.essential,
          cmd: p.name
        }));
    }
    return [
      { pid: 1, id: 'init', user: 'root', cpu: '0.1', mem: '4.0', ramGb: 0.02, essential: true, cmd: '/sbin/init (mobile-sandbox)' },
      { pid: 42, id: 'netterm', user: 'user', cpu: '1.8', mem: '18.5', ramGb: 0.09, essential: true, cmd: '/usr/bin/netterm-lite' },
      { pid: 77, id: 'messenger', user: 'user', cpu: '0.6', mem: '14.2', ramGb: 0.07, essential: false, cmd: 'phone-messenger-daemon' },
      { pid: 89, id: 'bulletin', user: 'user', cpu: '0.3', mem: '9.4', ramGb: 0.05, essential: false, cmd: 'horizon-bulletin-sync' }
    ];
  }

  // ==================== СОЗДАНИЕ СЕССИИ ОБОЛОЧКИ ====================
  function createShell(opts) {
    const device = (opts && opts.device) || 'phone'; // 'phone' | 'pc'
    let cwd = '/home/user';
    const history = [];

    function getPrompt() {
      const host = device === 'pc' ? 'cyber-os' : 'phone';
      const shortCwd = cwd === '/home/user' ? '~' : cwd.replace(/^\/home\/user\//, '~/');
      return `user@${host}:${shortCwd}$`;
    }

    function getCommands() {
      return Object.keys(MAN_PAGES).sort();
    }

    function execute(raw, ctx) {
      const state = ctx && ctx.state;
      const line = (raw || '').trim();
      if (!line) return { out: '', exitCode: 0, clear: false, stateChanged: false };

      if (history[history.length - 1] !== line) history.push(line);
      if (history.length > 100) history.shift();

      const tokens = tokenize(line);
      const stages = splitPipeline(tokens);
      let stdin = null;
      let exitCode = 0;
      let clear = false;
      let stateChanged = false;
      let sound = null;

      for (const stage of stages) {
        const res = runSingle(stage, stdin, state);
        stdin = res.out;
        exitCode = res.exitCode;
        if (res.clear) clear = true;
        if (res.stateChanged) stateChanged = true;
        if (res.sound) sound = res.sound;
        if (exitCode !== 0 && stages.length === 1) break;
      }

      return { out: stdin || '', exitCode, clear, stateChanged, sound };
    }

    function runSingle(argv, stdin, state) {
      const cmd = (argv[0] || '').toLowerCase();
      const args = argv.slice(1);
      const vfs = buildVfs(state, device);
      const Cal = root.UplinkCalendar;
      const St = root.UplinkState;
      const Sim = root.UplinkPcSim;

      // Общая обработка --help для любой документированной команды
      if (args.includes('--help') && MAN_PAGES[cmd]) {
        return { out: formatManPage(cmd), exitCode: 0 };
      }

      // ---------- clear ----------
      if (cmd === 'clear') {
        return { out: '', exitCode: 0, clear: true };
      }

      // ---------- help ----------
      if (cmd === 'help') {
        return {
          out: [
            `${device === 'pc' ? 'CYBER-OS Bash' : 'NetTerm Lite v0.5'} — доступные команды (подробности: man <команда>, поддерживаются пайпы |):`,
            '  Сеть:     ping, traceroute, whois, dig, nslookup, nmap, curl, ip, ifconfig, ss, netstat, scan',
            '  Файлы:    ls, cd, pwd, cat, head, tail, grep, wc, find',
            '  Система:  ps, kill, free, uname, uptime, date, whoami, id, hostname, env, echo, history, man, clear',
            '  Uplink:   corps, decode, chats, status, seed'
          ].join('\n'),
          exitCode: 0
        };
      }

      // ---------- man ----------
      if (cmd === 'man') {
        if (!args.length) return { out: 'What manual page do you want?\nFor example, try \'man ping\'.', exitCode: 1 };
        if (args[0] === '-k') {
          const kw = (args[1] || '').toLowerCase();
          if (!kw) return { out: 'man: -k requires a keyword', exitCode: 1 };
          const matches = Object.entries(MAN_PAGES)
            .filter(([k, v]) => k.includes(kw) || v.short.toLowerCase().includes(kw) || v.description.toLowerCase().includes(kw))
            .map(([k, v]) => `${k} (${v.section}) - ${v.short}`);
          return { out: matches.length ? matches.join('\n') : `${kw}: nothing appropriate.`, exitCode: matches.length ? 0 : 16 };
        }
        const target = args[0].toLowerCase();
        if (!MAN_PAGES[target]) return { out: `No manual entry for ${args[0]}`, exitCode: 16 };
        return { out: formatManPage(target), exitCode: 0 };
      }

      // ---------- ping (man 8 ping / iputils) ----------
      if (cmd === 'ping') {
        let count = 4;
        let interval = 1.0;
        let size = 56;
        let ttl = 64;
        let quiet = false;
        let dest = null;

        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === '-h') return { out: formatManPage('ping'), exitCode: 0 };
          else if (a === '-q') quiet = true;
          else if (a === '-4') { /* IPv4 default */ }
          else if (a === '-c' || a === '-i' || a === '-s' || a === '-t' || a === '-W') {
            const val = args[++i];
            if (val === undefined) return { out: `ping: option requires an argument -- '${a[1]}'`, exitCode: 2 };
            const num = Number(val);
            if (Number.isNaN(num) || num <= 0) return { out: `ping: invalid argument: '${val}'`, exitCode: 2 };
            if (a === '-c') count = Math.min(20, Math.floor(num));
            if (a === '-i') interval = Math.max(0.1, num);
            if (a === '-s') size = Math.min(65507, Math.floor(num));
            if (a === '-t') {
              if (num > 255) return { out: `ping: invalid argument: '${val}': out of range: 1 <= value <= 255`, exitCode: 2 };
              ttl = Math.floor(num);
            }
          } else if (a.startsWith('-')) {
            return { out: `ping: invalid option -- '${a.slice(1)}'\nUsage: ${MAN_PAGES.ping.synopsis}`, exitCode: 2 };
          } else {
            dest = a;
          }
        }

        if (!dest) {
          return { out: `ping: usage error: Destination address required\nUsage: ${MAN_PAGES.ping.synopsis}`, exitCode: 2 };
        }
        const h = findHost(dest);
        if (!h) {
          return { out: `ping: ${dest}: Name or service not known`, exitCode: 2 };
        }

        const totalBytes = size + 28;
        const icmpBytes = size + 8;
        const lines = [`PING ${h.host} (${h.ip}) ${size}(${totalBytes}) bytes of data.`];
        const rtts = [];
        let received = 0;
        const ttlExceeded = h.hops > 0 && ttl < h.hops;

        for (let seq = 1; seq <= count; seq++) {
          if (ttlExceeded) {
            if (!quiet) lines.push(`From 10.77.0.1 icmp_seq=${seq} Time to live exceeded`);
          } else {
            const jitter = ((seq * 17 + h.hops * 7) % 11 - 5) * 0.14;
            const rtt = Math.max(0.03, +(h.baseRtt + jitter).toFixed(2));
            rtts.push(rtt);
            received++;
            if (!quiet) {
              lines.push(`${icmpBytes} bytes from ${h.host} (${h.ip}): icmp_seq=${seq} ttl=${h.ttl} time=${rtt.toFixed(1)} ms`);
            }
          }
        }

        const lossPct = Math.round(((count - received) / count) * 100);
        const totalTimeMs = Math.round((count - 1) * interval * 1000 + (rtts[0] || 0));
        lines.push('');
        lines.push(`--- ${h.host} ping statistics ---`);
        lines.push(`${count} packets transmitted, ${received} received, ${lossPct}% packet loss, time ${totalTimeMs}ms`);
        if (rtts.length) {
          const min = Math.min(...rtts);
          const max = Math.max(...rtts);
          const avg = rtts.reduce((s, x) => s + x, 0) / rtts.length;
          const mdev = Math.sqrt(rtts.reduce((s, x) => s + Math.pow(x - avg, 2), 0) / rtts.length);
          lines.push(`rtt min/avg/max/mdev = ${min.toFixed(3)}/${avg.toFixed(3)}/${max.toFixed(3)}/${mdev.toFixed(3)} ms`);
        }
        return { out: lines.join('\n'), exitCode: received > 0 ? 0 : 1 };
      }

      // ---------- traceroute (man 8 traceroute) ----------
      if (cmd === 'traceroute') {
        let numeric = false;
        let maxHops = 30;
        let queries = 3;
        let dest = null;
        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === '-n') numeric = true;
          else if (a === '-m') { maxHops = Math.max(1, Math.min(30, parseInt(args[++i], 10) || 30)); }
          else if (a === '-q') { queries = Math.max(1, Math.min(5, parseInt(args[++i], 10) || 3)); }
          else if (a.startsWith('-')) return { out: `traceroute: invalid option -- '${a.slice(1)}'`, exitCode: 2 };
          else dest = a;
        }
        if (!dest) return { out: `Usage: ${MAN_PAGES.traceroute.synopsis}`, exitCode: 2 };
        const h = findHost(dest);
        if (!h) return { out: `${dest}: Name or service not known\nCannot handle "host" cmdline arg '${dest}' on position 1`, exitCode: 2 };

        const hopsList = [];
        if (h.hops === 0) {
          hopsList.push({ name: 'localhost', ip: '127.0.0.1', rtt: 0.05 });
        } else {
          hopsList.push({ name: device === 'pc' ? 'home-gw.local' : 'cell-gw.local', ip: device === 'pc' ? '192.168.1.1' : '10.77.4.1', rtt: 2.1 });
          if (h.hops >= 2) hopsList.push({ name: 'msk-ix.city.local', ip: '10.77.0.254', rtt: 7.4 });
          if (h.hops >= 3 && h.host !== 'biosynth.corp') hopsList.push({ name: 'internic.net', ip: '198.41.0.4', rtt: 14.2 });
          if (h.hops >= 5) hopsList.push({ name: '*', ip: '*', rtt: null });
          if (h.hops >= 6) hopsList.push({ name: `edge.${h.host}`, ip: h.ip.replace(/\.1$/, '.254'), rtt: h.baseRtt - 4.1 });
          hopsList.push({ name: h.host, ip: h.ip, rtt: h.baseRtt });
        }

        const lines = [`traceroute to ${h.host} (${h.ip}), ${maxHops} hops max, 60 byte packets`];
        const limit = Math.min(maxHops, hopsList.length);
        for (let i = 0; i < limit; i++) {
          const hop = hopsList[i];
          const num = String(i + 1).padStart(2, ' ');
          if (hop.ip === '*') {
            lines.push(`${num}  ${Array(queries).fill('*').join(' ')}`);
          } else {
            const label = numeric ? hop.ip : `${hop.name} (${hop.ip})`;
            const times = [];
            for (let q = 0; q < queries; q++) {
              times.push(`${Math.max(0.03, hop.rtt + (q - 1) * 0.4).toFixed(3)} ms`);
            }
            lines.push(`${num}  ${label}  ${times.join('  ')}`);
          }
        }
        return { out: lines.join('\n'), exitCode: 0 };
      }

      // ---------- whois (man 1 whois) ----------
      if (cmd === 'whois') {
        let hideLegal = false;
        let query = null;
        for (const a of args) {
          if (a === '-H') hideLegal = true;
          else if (!a.startsWith('-')) query = a;
        }
        if (!query) return { out: `Usage: ${MAN_PAGES.whois.synopsis}`, exitCode: 1 };
        const h = findHost(query);
        const corps = getCorps();
        const corp = h && h.corpId
          ? corps.find(c => c.id === h.corpId)
          : corps.find(c => c.cli === query.toLowerCase() || c.name.toLowerCase().includes(query.toLowerCase()));

        if (!h && !corp) {
          return { out: `No match for "${query.toUpperCase()}".`, exitCode: 1 };
        }
        const lines = [];
        if (!hideLegal) lines.push('% InterNIC Corporate Registry WHOIS Server v4.1');
        if (h) {
          lines.push(`Domain Name: ${h.host.toUpperCase()}`);
          lines.push(`IPv4 CIDR: ${h.cidr}`);
          lines.push(`Gateway IP: ${h.ip}`);
          lines.push(`Name Server: ns1.${h.host}`);
        }
        if (corp) {
          lines.push(`Registrant Organization: ${corp.name}${corp.formerName ? ` (formerly ${corp.formerName})` : ''}`);
          lines.push(`Corporate Tier: ${corp.tier}`);
          lines.push(`Headquarters: ${corp.origin}`);
          lines.push(`Sector: ${corp.sector}`);
          lines.push(`CLI Handle: ${corp.cli}`);
          // Соблюдаем границу спойлеров до перехвата PROTOCOL_0
          const summary = (!state.prologueSeen && (corp.id === 'biosynth' || corp.id === 'arasaka'))
            ? (corp.id === 'biosynth'
              ? 'Поставщик техники и софта для городских школ и муниципальной инфраструктуры.'
              : 'Японский гигант корпоративной безопасности, банковского сектора и киберзащиты.')
            : corp.summary;
          lines.push(`Notes: ${summary}`);
        }
        lines.push('Status: active (clientTransferProhibited)');
        return { out: lines.join('\n'), exitCode: 0 };
      }

      // ---------- dig (man 1 dig) ----------
      if (cmd === 'dig') {
        let server = '10.77.0.53';
        let name = null;
        let qtype = 'A';
        let shortMode = false;
        const validTypes = new Set(['A', 'AAAA', 'MX', 'NS', 'TXT', 'ANY']);

        for (const a of args) {
          if (a.startsWith('@')) server = a.slice(1);
          else if (a === '+short') shortMode = true;
          else if (validTypes.has(a.toUpperCase())) qtype = a.toUpperCase();
          else if (!a.startsWith('-') && !a.startsWith('+')) name = a;
        }
        if (!name) return { out: `Usage: ${MAN_PAGES.dig.synopsis}`, exitCode: 1 };
        const h = findHost(name);
        if (!h) {
          if (shortMode) return { out: '', exitCode: 0 };
          return {
            out: [
              `; <<>> DiG 9.18.24 <<>> ${name} ${qtype}`,
              `;; ->>HEADER<<- opcode: QUERY, status: NXDOMAIN, id: 4070`,
              `;; SERVER: ${server}#53(${server}) (UDP)`
            ].join('\n'),
            exitCode: 0
          };
        }

        const records = [];
        if (qtype === 'A' || qtype === 'ANY') records.push({ t: 'A', val: h.ip });
        if (qtype === 'AAAA' || qtype === 'ANY') records.push({ t: 'AAAA', val: h.ipv6 });
        if (qtype === 'NS' || qtype === 'ANY') records.push({ t: 'NS', val: `ns1.${h.host}.` });
        if (qtype === 'MX' || qtype === 'ANY') records.push({ t: 'MX', val: `10 mail.${h.host}.` });
        if (qtype === 'TXT' || qtype === 'ANY') {
          for (const txt of (h.txt || [])) records.push({ t: 'TXT', val: `"${txt}"` });
        }

        if (shortMode) {
          return { out: records.map(r => r.val).join('\n'), exitCode: 0 };
        }
        const lines = [
          `; <<>> DiG 9.18.24 <<>> ${h.host} ${qtype}`,
          `;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 4071`,
          `;; flags: qr rd ra; QUERY: 1, ANSWER: ${records.length}, AUTHORITY: 0, ADDITIONAL: 1`,
          '',
          ';; QUESTION SECTION:',
          `;${h.host}.\t\t\tIN\t${qtype}`,
          '',
          ';; ANSWER SECTION:'
        ];
        for (const r of records) {
          lines.push(`${h.host}.\t\t300\tIN\t${r.t}\t${r.val}`);
        }
        lines.push('', `;; Query time: ${Math.max(1, Math.round(h.baseRtt / 2))} msec`, `;; SERVER: ${server}#53(${server}) (UDP)`);
        return { out: lines.join('\n'), exitCode: 0 };
      }

      // ---------- nslookup (man 1 nslookup) ----------
      if (cmd === 'nslookup') {
        let qtype = 'A';
        let target = null;
        let server = '10.77.0.53';
        for (const a of args) {
          if (a.toLowerCase().startsWith('-type=')) qtype = a.slice(6).toUpperCase();
          else if (!target) target = a;
          else server = a;
        }
        if (!target) return { out: `Usage: ${MAN_PAGES.nslookup.synopsis}`, exitCode: 1 };
        const h = findHost(target);
        const lines = [`Server:\t\t${server}`, `Address:\t${server}#53`, ''];
        if (!h) {
          lines.push(`** server can't find ${target}: NXDOMAIN`);
          return { out: lines.join('\n'), exitCode: 1 };
        }
        lines.push('Non-authoritative answer:');
        if (qtype === 'TXT') {
          for (const txt of (h.txt || [])) lines.push(`${h.host}\ttext = "${txt}"`);
        } else if (qtype === 'MX') {
          lines.push(`${h.host}\tmail exchanger = 10 mail.${h.host}.`);
        } else if (qtype === 'NS') {
          lines.push(`${h.host}\tnameserver = ns1.${h.host}.`);
        } else if (qtype === 'AAAA') {
          lines.push(`Name:\t${h.host}`, `Address: ${h.ipv6}`);
        } else {
          lines.push(`Name:\t${h.host}`, `Address: ${h.ip}`);
        }
        return { out: lines.join('\n'), exitCode: 0 };
      }

      // ---------- nmap (man 1 nmap) ----------
      if (cmd === 'nmap') {
        let showVersion = false;
        let pingOnly = false;
        let detectOs = false;
        let portSpec = null;
        let target = null;

        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === '-sV') showVersion = true;
          else if (a === '-sn') pingOnly = true;
          else if (a === '-O') detectOs = true;
          else if (a === '-sS' || a === '-sT' || a === '-F') { /* supported */ }
          else if (a === '-p') { portSpec = args[++i] || ''; }
          else if (a.startsWith('-')) return { out: `nmap: unrecognized option '${a}'`, exitCode: 2 };
          else target = a;
        }
        if (!target) return { out: `Usage: ${MAN_PAGES.nmap.synopsis}`, exitCode: 2 };

        // Сканирование подсети (например 10.77.0.0/24)
        if (target.includes('/')) {
          const prefix = target.split('.').slice(0, 2).join('.');
          const matched = NETWORK_HOSTS.filter(h => h.ip.startsWith(prefix + '.'));
          const lines = [`Starting Nmap 7.94 ( https://nmap.org )`, `Nmap scan report for subnet ${target}`];
          for (const h of matched) {
            lines.push(`Nmap scan report for ${h.host} (${h.ip})`);
            lines.push(`Host is up (${(h.baseRtt / 1000).toFixed(4)}s latency).`);
          }
          lines.push(`Nmap done: ${matched.length} hosts up scanned in 0.42 seconds`);
          return { out: lines.join('\n'), exitCode: 0 };
        }

        const h = findHost(target);
        if (!h) return { out: `Failed to resolve "${target}".\nWARNING: No targets were specified, so 0 hosts scanned.`, exitCode: 1 };

        const lines = [
          `Starting Nmap 7.94 ( https://nmap.org )`,
          `Nmap scan report for ${h.host} (${h.ip})`,
          `Host is up (${(h.baseRtt / 1000).toFixed(4)}s latency).`
        ];
        if (!pingOnly) {
          let ports = h.ports.slice();
          if (portSpec) {
            const wanted = new Set();
            for (const part of portSpec.split(',')) {
              if (part.includes('-')) {
                const [lo, hi] = part.split('-').map(Number);
                for (let p = lo; p <= hi && p <= 65535; p++) wanted.add(p);
              } else {
                wanted.add(Number(part));
              }
            }
            ports = ports.filter(p => wanted.has(p.port));
          }
          lines.push(showVersion ? 'PORT      STATE    SERVICE      VERSION' : 'PORT      STATE    SERVICE');
          if (!ports.length) {
            lines.push('All scanned ports on ' + h.host + ' are closed/filtered.');
          } else {
            for (const p of ports) {
              const colPort = `${p.port}/${p.proto}`.padEnd(10);
              const colState = p.state.padEnd(9);
              const colSvc = p.service.padEnd(13);
              lines.push(showVersion ? `${colPort}${colState}${colSvc}${p.version}` : `${colPort}${colState}${p.service}`);
            }
          }
          if (detectOs) lines.push(`OS details: ${h.os}`);
        }
        lines.push(`Nmap done: 1 IP address (1 host up) scanned in 0.31 seconds`);
        return { out: lines.join('\n'), exitCode: 0 };
      }

      // ---------- curl (man 1 curl) ----------
      if (cmd === 'curl') {
        let headOnly = false;
        let includeHeaders = false;
        let verbose = false;
        let method = 'GET';
        let url = null;

        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === '-I' || a === '--head') { headOnly = true; method = 'HEAD'; }
          else if (a === '-i' || a === '--include') includeHeaders = true;
          else if (a === '-v' || a === '--verbose') verbose = true;
          else if (a === '-s' || a === '--silent') { /* silent */ }
          else if (a === '-X') method = (args[++i] || 'GET').toUpperCase();
          else if (a.startsWith('-')) return { out: `curl: option ${a}: is unknown`, exitCode: 2 };
          else url = a;
        }
        if (!url) return { out: 'curl: try \'man curl\' for more information', exitCode: 2 };
        const h = findHost(url);
        if (!h || !h.http) return { out: `curl: (6) Could not resolve host: ${url}`, exitCode: 6 };

        const statusText = h.http.status === 200 ? 'OK' : (h.http.status === 403 ? 'Forbidden' : 'Not Found');
        const body = h.http.dynamicBulletin && Cal
          ? `{"day":${state.day},"bulletin":"${Cal.getDayInfo(state.day).bulletin}"}`
          : h.http.body;
        const headers = [
          `HTTP/1.1 ${h.http.status} ${statusText}`,
          `Server: ${h.http.server}`,
          `Content-Type: ${body.startsWith('{') ? 'application/json' : 'text/plain'}; charset=utf-8`,
          `Content-Length: ${body.length}`,
          `X-Node: ${h.host}`
        ];
        const lines = [];
        if (verbose) {
          lines.push(`* Trying ${h.ip}:443...`, `* Connected to ${h.host} (${h.ip})`, `> ${method} / HTTP/1.1`, `> Host: ${h.host}`, '> User-Agent: curl/8.5.0', '>');
          for (const hd of headers) lines.push('< ' + hd);
          lines.push('<');
        } else if (headOnly || includeHeaders) {
          lines.push(...headers);
          if (!headOnly) lines.push('');
        }
        if (!headOnly) lines.push(body);
        return { out: lines.join('\n'), exitCode: 0 };
      }

      // ---------- ip / ifconfig ----------
      if (cmd === 'ip') {
        const sub = (args[0] || 'addr').toLowerCase();
        const iface = device === 'pc' ? 'eth0' : 'wlan0';
        const ipAddr = device === 'pc' ? '192.168.1.42/24' : '10.77.4.18/24';
        const gw = device === 'pc' ? '192.168.1.1' : '10.77.4.1';
        if (sub === 'r' || sub === 'route') {
          return {
            out: [
              `default via ${gw} dev ${iface} proto dhcp metric 100`,
              `${ipAddr.replace(/\.\d+\//, '.0/')} dev ${iface} proto kernel scope link src ${ipAddr.split('/')[0]}`,
              `10.77.0.0/16 via ${gw} dev ${iface}`
            ].join('\n'),
            exitCode: 0
          };
        }
        if (sub === 'l' || sub === 'link') {
          return {
            out: [
              '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN',
              `2: ${iface}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP`
            ].join('\n'),
            exitCode: 0
          };
        }
        return {
          out: [
            '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN',
            '    inet 127.0.0.1/8 scope host lo',
            '    inet6 ::1/128 scope host',
            `2: ${iface}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP`,
            `    inet ${ipAddr} scope global dynamic ${iface}`,
            `    inet6 fe80::407:ff:fe01:26/64 scope link`
          ].join('\n'),
          exitCode: 0
        };
      }

      if (cmd === 'ifconfig') {
        const iface = device === 'pc' ? 'eth0' : 'wlan0';
        const ipAddr = device === 'pc' ? '192.168.1.42' : '10.77.4.18';
        const filter = args[0];
        const blocks = {
          lo: `lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536\n        inet 127.0.0.1  netmask 255.0.0.0`,
          [iface]: `${iface}: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500\n        inet ${ipAddr}  netmask 255.255.255.0  broadcast ${ipAddr.replace(/\.\d+$/, '.255')}`
        };
        if (filter) {
          if (!blocks[filter]) return { out: `${filter}: error fetching interface information: Device not found`, exitCode: 1 };
          return { out: blocks[filter], exitCode: 0 };
        }
        return { out: Object.values(blocks).join('\n\n'), exitCode: 0 };
      }

      // ---------- ss / netstat ----------
      if (cmd === 'ss' || cmd === 'netstat') {
        const flags = args.join('');
        const onlyTcp = flags.includes('t') && !flags.includes('u');
        const onlyUdp = flags.includes('u') && !flags.includes('t');
        const showProc = flags.includes('p');
        const rows = [
          { proto: 'udp', state: 'UNCONN', local: '127.0.0.53:53', peer: '0.0.0.0:*', proc: 'systemd-resolved' },
          { proto: 'tcp', state: 'LISTEN', local: '127.0.0.1:4070', peer: '0.0.0.0:*', proc: device === 'pc' ? 'cyber-os-shell' : 'netterm-lite' }
        ];
        if (device === 'pc' && state.uplink && state.uplink.route && state.uplink.route.length) {
          rows.push({ proto: 'tcp', state: 'ESTAB', local: '192.168.1.42:51407', peer: '198.41.0.4:22', proc: 'uplink-bounce' });
        }
        const filtered = rows.filter(r => (!onlyTcp || r.proto === 'tcp') && (!onlyUdp || r.proto === 'udp'));
        const head = 'Netid  State   Local Address:Port       Peer Address:Port' + (showProc ? '       Process' : '');
        const lines = [head];
        for (const r of filtered) {
          lines.push(
            `${r.proto.padEnd(7)}${r.state.padEnd(8)}${r.local.padEnd(25)}${r.peer.padEnd(24)}${showProc ? `users:(("${r.proc}"))` : ''}`.trimEnd()
          );
        }
        return { out: lines.join('\n'), exitCode: 0 };
      }

      // ---------- Файловые команды: pwd, cd, ls, cat, head, tail, grep, wc, find ----------
      if (cmd === 'pwd') return { out: cwd, exitCode: 0 };

      if (cmd === 'cd') {
        const next = resolvePath(cwd, args[0] || '~');
        if (!vfs.dirs.has(next)) {
          if (vfs.files[next] !== undefined) return { out: `cd: not a directory: ${args[0]}`, exitCode: 1 };
          return { out: `cd: no such file or directory: ${args[0]}`, exitCode: 1 };
        }
        cwd = next;
        return { out: '', exitCode: 0 };
      }

      if (cmd === 'ls') {
        let showAll = false;
        let longFmt = false;
        let onePerLine = false;
        let target = null;
        for (const a of args) {
          if (a.startsWith('-')) {
            if (a.includes('a')) showAll = true;
            if (a.includes('l')) longFmt = true;
            if (a.includes('1')) onePerLine = true;
          } else {
            target = a;
          }
        }
        const p = resolvePath(cwd, target || '.');
        if (vfs.files[p] !== undefined) {
          const name = p.split('/').pop();
          return {
            out: longFmt ? `-rw-r--r-- 1 user user ${String(vfs.files[p].length).padStart(5)} Sep 0${state.day} ${name}` : name,
            exitCode: 0
          };
        }
        if (!vfs.dirs.has(p)) {
          return { out: `ls: cannot access '${target}': No such file or directory`, exitCode: 2 };
        }
        let entries = listDirEntries(vfs, p);
        if (!showAll) entries = entries.filter(e => !e.name.startsWith('.'));
        if (longFmt) {
          const lines = [`total ${entries.length * 4}`];
          for (const e of entries) {
            const perm = e.isDir ? 'drwxr-xr-x' : '-rw-r--r--';
            lines.push(`${perm} 1 user user ${String(e.size).padStart(5)} Sep 0${state.day} ${e.name}${e.isDir ? '/' : ''}`);
          }
          return { out: lines.join('\n'), exitCode: 0 };
        }
        const names = entries.map(e => e.isDir ? e.name + '/' : e.name);
        return { out: names.join(onePerLine ? '\n' : '  '), exitCode: 0 };
      }

      if (cmd === 'cat') {
        let numbered = false;
        const files = [];
        for (const a of args) {
          if (a === '-n') numbered = true;
          else if (!a.startsWith('-')) files.push(a);
        }
        let text = '';
        if (!files.length && stdin !== null) {
          text = stdin;
        } else if (!files.length) {
          return { out: 'cat: missing file operand', exitCode: 1 };
        } else {
          const chunks = [];
          for (const f of files) {
            const p = resolvePath(cwd, f);
            if (vfs.dirs.has(p)) return { out: `cat: ${f}: Is a directory`, exitCode: 1 };
            if (vfs.files[p] === undefined) return { out: `cat: ${f}: No such file or directory`, exitCode: 1 };
            chunks.push(vfs.files[p]);
          }
          text = chunks.join('\n');
        }
        if (numbered) {
          text = text.split('\n').map((l, i) => `${String(i + 1).padStart(6)}  ${l}`).join('\n');
        }
        return { out: text, exitCode: 0 };
      }

      if (cmd === 'head' || cmd === 'tail') {
        let n = 10;
        let file = null;
        for (let i = 0; i < args.length; i++) {
          if (args[i] === '-n') n = Math.max(0, parseInt(args[++i], 10) || 10);
          else if (!args[i].startsWith('-')) file = args[i];
        }
        let content = stdin;
        if (file) {
          const p = resolvePath(cwd, file);
          if (vfs.files[p] === undefined) return { out: `${cmd}: cannot open '${file}' for reading: No such file or directory`, exitCode: 1 };
          content = vfs.files[p];
        }
        if (content === null) return { out: `${cmd}: missing file operand`, exitCode: 1 };
        const arr = content.split('\n');
        const sliced = cmd === 'head' ? arr.slice(0, n) : arr.slice(-n);
        return { out: sliced.join('\n'), exitCode: 0 };
      }

      if (cmd === 'grep') {
        let ignoreCase = false;
        let lineNums = false;
        let invert = false;
        let countOnly = false;
        const pos = [];
        for (const a of args) {
          if (a.startsWith('-')) {
            if (a.includes('i')) ignoreCase = true;
            if (a.includes('n')) lineNums = true;
            if (a.includes('v')) invert = true;
            if (a.includes('c')) countOnly = true;
          } else {
            pos.push(a);
          }
        }
        const pattern = pos[0];
        const file = pos[1];
        if (!pattern) return { out: `Usage: ${MAN_PAGES.grep.synopsis}`, exitCode: 2 };
        let content = stdin;
        if (file) {
          const p = resolvePath(cwd, file);
          if (vfs.files[p] === undefined) return { out: `grep: ${file}: No such file or directory`, exitCode: 2 };
          content = vfs.files[p];
        }
        if (content === null) return { out: `grep: no input`, exitCode: 2 };
        let re;
        try {
          re = new RegExp(pattern, ignoreCase ? 'i' : '');
        } catch (e) {
          return { out: `grep: invalid regular expression: ${pattern}`, exitCode: 2 };
        }
        const matched = [];
        content.split('\n').forEach((l, idx) => {
          const hit = re.test(l);
          if (invert ? !hit : hit) {
            matched.push(lineNums ? `${idx + 1}:${l}` : l);
          }
        });
        if (countOnly) return { out: String(matched.length), exitCode: matched.length ? 0 : 1 };
        return { out: matched.join('\n'), exitCode: matched.length ? 0 : 1 };
      }

      if (cmd === 'wc') {
        const flags = args.filter(a => a.startsWith('-')).join('');
        const file = args.find(a => !a.startsWith('-'));
        let content = stdin;
        if (file) {
          const p = resolvePath(cwd, file);
          if (vfs.files[p] === undefined) return { out: `wc: ${file}: No such file or directory`, exitCode: 1 };
          content = vfs.files[p];
        }
        if (content === null) return { out: 'wc: missing file operand', exitCode: 1 };
        const linesCount = content ? content.split('\n').length : 0;
        const wordsCount = content.trim() ? content.trim().split(/\s+/).length : 0;
        const bytesCount = content.length;
        const showL = !flags || flags.includes('l');
        const showW = !flags || flags.includes('w');
        const showC = !flags || flags.includes('c');
        const parts = [];
        if (showL) parts.push(String(linesCount));
        if (showW) parts.push(String(wordsCount));
        if (showC) parts.push(String(bytesCount));
        if (file) parts.push(file);
        return { out: parts.join(' '), exitCode: 0 };
      }

      if (cmd === 'find') {
        let start = cwd;
        let namePat = null;
        for (let i = 0; i < args.length; i++) {
          if (args[i] === '-name') namePat = args[++i] || '*';
          else if (!args[i].startsWith('-')) start = resolvePath(cwd, args[i]);
        }
        if (!vfs.dirs.has(start) && vfs.files[start] === undefined) {
          return { out: `find: '${start}': No such file or directory`, exitCode: 1 };
        }
        const re = namePat ? wildcardToRegex(namePat) : null;
        const all = [...vfs.dirs, ...Object.keys(vfs.files)].sort();
        const prefix = start === '/' ? '/' : start + '/';
        const hits = all.filter(p => (p === start || p.startsWith(prefix)) && (!re || re.test(p.split('/').pop())));
        return { out: hits.join('\n'), exitCode: 0 };
      }

      // ---------- Системные команды: ps, kill, free, uname, uptime, date, whoami, id, hostname, env, echo, history ----------
      if (cmd === 'ps') {
        const procs = getProcesses(state, device);
        const detailed = args.some(a => a.includes('u') || a.includes('f') || a.includes('e') || a.includes('a'));
        if (detailed) {
          const lines = ['USER       PID  %CPU %MEM  COMMAND'];
          for (const p of procs) {
            lines.push(`${p.user.padEnd(10)} ${String(p.pid).padStart(3)}  ${p.cpu.padStart(4)} ${p.mem.padStart(4)}  ${p.cmd}`);
          }
          return { out: lines.join('\n'), exitCode: 0 };
        }
        const lines = ['  PID TTY          CMD'];
        for (const p of procs) {
          lines.push(`${String(p.pid).padStart(5)} pts/0        ${p.cmd}`);
        }
        return { out: lines.join('\n'), exitCode: 0 };
      }

      if (cmd === 'kill') {
        if (args.includes('-l')) {
          return { out: ' 1) SIGHUP   2) SIGINT   9) SIGKILL  15) SIGTERM', exitCode: 0 };
        }
        const pidArg = args.find(a => !a.startsWith('-'));
        if (!pidArg) return { out: `Usage: ${MAN_PAGES.kill.synopsis}`, exitCode: 1 };
        const pid = parseInt(pidArg, 10);
        const procs = getProcesses(state, device);
        const target = procs.find(p => p.pid === pid);
        if (!target) return { out: `kill: (${pidArg}) - No such process`, exitCode: 1 };
        if (target.essential) return { out: `kill: (${pid}) - Operation not permitted (essential kernel process)`, exitCode: 1 };
        if (device === 'pc' && Array.isArray(state.pcProcesses)) {
          const real = state.pcProcesses.find(p => p.id === target.id);
          if (real) real.running = false;
          return { out: `[kill] Процесс ${pid} (${target.cmd}) завершён. Освобождено ${target.ramGb} ГБ RAM.`, exitCode: 0, stateChanged: true, sound: 'click' };
        }
        return { out: `kill: (${pid}) - Mobile sandbox restricts killing system daemons`, exitCode: 1 };
      }

      if (cmd === 'free') {
        const human = args.includes('-h');
        const inBytes = args.includes('-b');
        let totalMb = 512;
        let usedMb = 340;
        let swapTotalMb = 0;
        let swapUsedMb = 0;
        if (device === 'pc' && Sim && state.pc) {
          const tm = Sim.computeTaskManager(state.pc, state.pcProcesses, state.perks, state.mastery);
          totalMb = Math.round((tm.ramTotal || 4) * 1024);
          usedMb = Math.min(totalMb, Math.round((tm.ramUsed || 1.2) * 1024));
          swapTotalMb = 2048;
          swapUsedMb = tm.swap ? Math.round(totalMb * 0.25) : 0;
        }
        const freeMb = Math.max(0, totalMb - usedMb);
        const fmt = (mb) => {
          if (human) return mb >= 1024 ? `${(mb / 1024).toFixed(1)}Gi` : `${mb}Mi`;
          if (inBytes) return String(mb * 1024 * 1024);
          return String(mb);
        };
        return {
          out: [
            '              total        used        free',
            `Mem:   ${fmt(totalMb).padStart(12)}${fmt(usedMb).padStart(12)}${fmt(freeMb).padStart(12)}`,
            `Swap:  ${fmt(swapTotalMb).padStart(12)}${fmt(swapUsedMb).padStart(12)}${fmt(swapTotalMb - swapUsedMb).padStart(12)}`
          ].join('\n'),
          exitCode: 0
        };
      }

      if (cmd === 'uname') {
        const flags = args.join('');
        const s = 'Linux';
        const n = device === 'pc' ? 'cyber-os' : 'netterm-phone';
        const r = device === 'pc' ? '6.6.1-cyber-os' : '6.1.0-netterm-lite';
        const m = device === 'pc' ? 'x86_64' : 'aarch64';
        const o = 'GNU/Linux';
        if (flags.includes('a')) return { out: `${s} ${n} ${r} #1 SMP PREEMPT ${m} ${o}`, exitCode: 0 };
        if (!flags) return { out: s, exitCode: 0 };
        const parts = [];
        if (flags.includes('s')) parts.push(s);
        if (flags.includes('n')) parts.push(n);
        if (flags.includes('r')) parts.push(r);
        if (flags.includes('m')) parts.push(m);
        if (flags.includes('o')) parts.push(o);
        return { out: parts.join(' ') || s, exitCode: 0 };
      }

      if (cmd === 'uptime') {
        const timeStr = St ? St.formatTime(state.timeMin) : '07:30';
        const minsUp = Math.max(1, state.timeMin - 450);
        const hrs = Math.floor(minsUp / 60);
        const mins = minsUp % 60;
        if (args.includes('-p')) return { out: `up ${hrs} hours, ${mins} minutes`, exitCode: 0 };
        return { out: ` ${timeStr}:00 up ${hrs}:${String(mins).padStart(2, '0')},  1 user,  load average: 0.24, 0.19, 0.15`, exitCode: 0 };
      }

      if (cmd === 'date') {
        const d = String(state.day).padStart(2, '0');
        const hh = String(Math.floor(state.timeMin / 60) % 24).padStart(2, '0');
        const mm = String(state.timeMin % 60).padStart(2, '0');
        const fmtArg = args.find(a => a.startsWith('+'));
        if (fmtArg) {
          const out = fmtArg.slice(1)
            .replace(/%Y/g, '2026').replace(/%m/g, '09').replace(/%d/g, d)
            .replace(/%H/g, hh).replace(/%M/g, mm).replace(/%S/g, '00');
          return { out, exitCode: 0 };
        }
        return { out: `Sep ${d} ${hh}:${mm}:00 MSK 2026`, exitCode: 0 };
      }

      if (cmd === 'whoami') return { out: 'user', exitCode: 0 };
      if (cmd === 'id') return { out: 'uid=1000(user) gid=1000(user) groups=1000(user),27(sudo),108(netdev)', exitCode: 0 };
      if (cmd === 'hostname') {
        if (args.includes('-i')) return { out: device === 'pc' ? '192.168.1.42' : '10.77.4.18', exitCode: 0 };
        return { out: device === 'pc' ? 'cyber-os' : 'netterm-phone', exitCode: 0 };
      }
      if (cmd === 'env') {
        return {
          out: [
            'USER=user',
            'HOME=/home/user',
            `PWD=${cwd}`,
            `HOST=${device === 'pc' ? 'cyber-os' : 'netterm-phone'}`,
            `SHELL=${device === 'pc' ? '/bin/cyber-sh' : '/bin/netterm-lite'}`,
            `SEED=${state.runSeed || 0}`
          ].join('\n'),
          exitCode: 0
        };
      }
      if (cmd === 'echo') {
        const noNl = args[0] === '-n';
        const rest = noNl ? args.slice(1) : args;
        const vars = {
          USER: 'user',
          HOME: '/home/user',
          PWD: cwd,
          HOST: device === 'pc' ? 'cyber-os' : 'netterm-phone',
          SEED: String(state.runSeed || 0)
        };
        const text = rest.join(' ').replace(/\$([A-Z_]+)/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));
        return { out: text, exitCode: 0 };
      }
      if (cmd === 'history') {
        if (args.includes('-c')) {
          history.length = 0;
          return { out: '', exitCode: 0 };
        }
        return { out: history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n'), exitCode: 0 };
      }

      // ---------- Игровые команды Uplink / NetTerm ----------
      if (cmd === 'corps') {
        const corps = getCorps();
        if (args[0]) {
          return runSingle(['whois', '-H', args[0]], null, state);
        }
        const lines = ['CLI-ИМЯ       КОРПОРАЦИЯ                       ТИР     ДОМЕН'];
        for (const c of corps) {
          const h = NETWORK_HOSTS.find(n => n.corpId === c.id);
          lines.push(`${c.cli.padEnd(14)}${c.name.padEnd(33)}${c.tier.slice(0, 7).padEnd(8)}${h ? h.host : '-'}`);
        }
        return { out: lines.join('\n'), exitCode: 0 };
      }

      if (cmd === 'scan') {
        return {
          out: [
            'Локальная сеть: 127.0.0.1 (localhost), 10.77.0.1 (biosynth.corp), 10.40.7.1 (school407.local), 10.77.0.10 (city.local)',
            'Открытые порты: 80/tcp (городской эфир), 443/tcp (зашифровано). Подробнее: nmap -sV biosynth.corp'
          ].join('\n'),
          exitCode: 0
        };
      }

      if (cmd === 'decode') {
        if (!state.prologueSeen) {
          return { out: 'Нет входящих пакетов. Следующая синхронизация на уроке в кабинете 407.', exitCode: 1 };
        }
        const p = Cal.LESSON_1_BUSES.prologuePacket;
        if (device !== 'pc') {
          return {
            out: [
              p.header,
              '[ERROR] OOM: NetTerm Lite (512 МБ RAM) задыхается! Не хватает памяти и CPU.',
              '>> Собери полноценный ПК на верстаке к воскресенью 23:59!'
            ].join('\n'),
            exitCode: 137,
            sound: 'error'
          };
        }
        return {
          out: [
            `[DECODE OK · CYBER-OS ${state.pc.ramTotalGb} ГБ RAM]`,
            p.header,
            p.from,
            p.deadline,
            p.body,
            '>> Перейди во вкладку UPLINK / Python для запуска контракта 00 (PROTOCOL_0).'
          ].join('\n'),
          exitCode: 0,
          sound: 'success'
        };
      }

      if (cmd === 'chats') {
        if (state.rep.black >= 30) {
          return { out: '[ЗАКРЫТЫЙ ЧАТ БАРАХОЛКИ] Открыты скрытые лоты со скидкой −15%! Проверь вкладку Барахолка.', exitCode: 0 };
        }
        return { out: '[БАРАХОЛКА] Открытый канал: «В четверг завоз б/у LGA1155/AM4. Набери Чёрную репутацию ≥ 30 для закрытого чата.»', exitCode: 0 };
      }

      if (cmd === 'status') {
        return {
          out: `ДЕНЬ ${state.day} · ${St.formatTime(state.timeMin)} · RAM ПК: ${state.pc.ramTotalGb} ГБ · TDP: ${Sim.computeTotalTdp(state.pc)}W · POST: ${state.pc.postPassed ? 'OK' : 'НЕТ'}`,
          exitCode: 0
        };
      }

      if (cmd === 'seed') {
        return { out: `Текущий seed забега: #${state.runSeed} (процедурные уроки, ДЗ, ремонты и контракты)`, exitCode: 0 };
      }

      return { out: `${cmd}: command not found (введи help или man -k <слово>)`, exitCode: 127 };
    }

    return {
      execute,
      getPrompt,
      getHistory: () => history.slice(),
      getCommands,
      getHosts: () => NETWORK_HOSTS.map(h => h.host)
    };
  }

  root.UplinkShell = {
    createShell,
    NETWORK_HOSTS,
    MAN_PAGES,
    findHost
  };
})(typeof window !== 'undefined' ? window : globalThis);
