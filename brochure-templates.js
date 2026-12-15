/*
 * brochure-templates.js — quick templates for the brochure editor (brochure.html): File › New from
 * template. Each one is a whole brochure in the JSON Brochures' build.py reads, written to pass
 * CarinoBrochure.check() and to fit its page in the three themes (tests/brochure-templates.test.js).
 *
 *   CarinoBrochureTemplates.list               [{ key, kind, title, desc, langs }]   title/desc are
 *       English keys of brochure-i18n.js
 *   CarinoBrochureTemplates.make(key, lang)    -> { kind, lang, content, network, fallback }
 *       content: a fresh copy, in `lang` when the template has it, else in English (fallback: true);
 *       network: a Topo document for the map page, or null. The editor turns it into a Topo link.
 *
 * Offers come in English and Spanish only: their page labels (OFFER_LABELS) and the price page's
 * headings exist in those two. Nothing here makes a request.
 */
(function (root) {
    'use strict';

    /* ---- Topo documents: devices on a grid, cables between them, frames around groups ---- */
    function net(names, nodes, links, groups) {
        var n = function (k) { return names[k] || k; };
        return {
            name: n('_name'),
            groups: (groups || []).map(function (g) { return { id: g[0], kind: g[1], name: n(g[0]) }; }),
            nodes: nodes.map(function (d) {
                var o = { id: d[0], type: d[1], name: n(d[0]), x: d[2], y: d[3], interfaces: [{ id: 'i1', name: 'eth0', ip: '' }] };
                if (d[4]) o.group = d[4];
                return o;
            }),
            links: links.map(function (l, i) {
                var o = { id: 'l' + (i + 1), source: l[0], target: l[1] };
                if (l[2]) o.medium = l[2];
                return o;
            })
        };
    }

    /* ---- 1. A Carino app: the product page ---- */
    var APP = {
        en: {
            slug: 'app', name: 'Carino App', domain: 'app.carino.systems', dir: 'App',
            kicker: 'Carino App · Free and open source',
            headline: 'One short promise that says what it does.',
            lede: 'Two or three sentences: who it is for, the job it does for them, and why it is better than what they use now. It runs in the browser, keeps their data on their own device and costs nothing.',
            facts: [
                { l: 'Price', v: 'Free', s: 'Open source, AGPL-3.0' },
                { l: 'Platforms', v: 'Web, desktop', s: 'Linux, macOS and Windows' },
                { l: 'Languages', v: 'Five', s: 'English, Spanish and more' },
                { l: 'Your data', v: 'Stays home', s: 'Nothing is uploaded' }
            ],
            features: [
                { t: 'The main thing it does', d: 'One or two sentences on the feature people come for, said as what they get, not how it is built.' },
                { t: 'The second reason', d: 'What saves them time or worry every day. Name the task it replaces, and how long that used to take.' },
                { t: 'Works without internet', d: 'Everything runs on the device; it keeps working on a plane, in a clinic basement or out in the field.' },
                { t: 'Files they already have', d: 'Opens and saves the formats they use today, so nothing has to be converted or retyped first.' },
                { t: 'In their language', d: 'The whole app speaks English, Spanish, Portuguese, Japanese and Russian, and follows the device.' },
                { t: 'Theirs to keep', d: 'Free and open source: they can read the code, run it on their own server and keep it as long as they like.' }
            ],
            audience: [
                'The people who do this job every day and want it done in fewer steps',
                'Small teams and clinics that need it to work without an IT department',
                'Anyone who would rather not hand their data to a cloud service'
            ],
            steps: [
                { t: 'Open it', d: 'Go to the address below, or install the desktop app. There is no account to make.' },
                { t: 'Add your work', d: 'Type it in, or drop in the files you already have. It is saved on this device as you go.' },
                { t: 'Share the result', d: 'Print it, save it as PDF, or send the file. Nothing leaves the device until you do.' }
            ],
            note: 'Carino App is free software (AGPL-3.0) by Carino Systems. It runs on your own devices, with no cloud and no tracking. Help, support plans and installation: carino.systems.'
        },
        es: {
            slug: 'app', name: 'Carino App', domain: 'app.carino.systems', dir: 'App',
            kicker: 'Carino App · Libre y de código abierto',
            headline: 'Una promesa corta que diga qué hace.',
            lede: 'Dos o tres frases: para quién es, qué trabajo les resuelve y por qué es mejor que lo que usan hoy. Corre en el navegador, guarda sus datos en su propio equipo y no cuesta nada.',
            facts: [
                { l: 'Precio', v: 'Gratis', s: 'Código abierto, AGPL-3.0' },
                { l: 'Plataformas', v: 'Web y PC', s: 'Linux, macOS y Windows' },
                { l: 'Idiomas', v: 'Cinco', s: 'Español, inglés y más' },
                { l: 'Sus datos', v: 'En su equipo', s: 'No se sube nada' }
            ],
            features: [
                { t: 'Lo principal que hace', d: 'Una o dos frases sobre la función por la que llegan, dicha como lo que obtienen, no como está hecha.' },
                { t: 'La segunda razón', d: 'Lo que les ahorra tiempo o preocupación cada día. Nombre la tarea que sustituye y cuánto tardaba.' },
                { t: 'Funciona sin internet', d: 'Todo corre en el equipo; sigue funcionando en un avión, en un sótano o en campo.' },
                { t: 'Los archivos que ya tienen', d: 'Abre y guarda los formatos que usan hoy, sin convertir ni volver a capturar nada.' },
                { t: 'En su idioma', d: 'Toda la app habla español, inglés, portugués, japonés y ruso, y sigue el idioma del equipo.' },
                { t: 'Suya para siempre', d: 'Libre y de código abierto: pueden leer el código, correrlo en su servidor y usarlo cuanto quieran.' }
            ],
            audience: [
                'Quienes hacen este trabajo a diario y lo quieren en menos pasos',
                'Equipos pequeños y clínicas que necesitan que funcione sin un área de TI',
                'Quien prefiere no entregar sus datos a un servicio en la nube'
            ],
            steps: [
                { t: 'Ábrala', d: 'Entre a la dirección de abajo o instale la app de escritorio. No hay cuenta que crear.' },
                { t: 'Agregue su trabajo', d: 'Escríbalo o suelte los archivos que ya tiene. Se guarda en este equipo mientras avanza.' },
                { t: 'Comparta el resultado', d: 'Imprímalo, guárdelo como PDF o envíe el archivo. Nada sale del equipo hasta que usted lo hace.' }
            ],
            note: 'Carino App es software libre (AGPL-3.0) de Carino Systems. Corre en sus propios equipos, sin nube y sin rastreo. Ayuda, planes de soporte e instalación: carino.systems.'
        },
        'pt-BR': {
            slug: 'app', name: 'Carino App', domain: 'app.carino.systems', dir: 'App',
            kicker: 'Carino App · Livre e de código aberto',
            headline: 'Uma promessa curta que diga o que ele faz.',
            lede: 'Duas ou três frases: para quem é, qual trabalho resolve e por que é melhor do que o que usam hoje. Roda no navegador, guarda os dados no próprio aparelho e não custa nada.',
            facts: [
                { l: 'Preço', v: 'Grátis', s: 'Código aberto, AGPL-3.0' },
                { l: 'Plataformas', v: 'Web e PC', s: 'Linux, macOS e Windows' },
                { l: 'Idiomas', v: 'Cinco', s: 'Português, inglês e mais' },
                { l: 'Seus dados', v: 'Ficam aqui', s: 'Nada é enviado' }
            ],
            features: [
                { t: 'O principal que ele faz', d: 'Uma ou duas frases sobre o recurso pelo qual vêm, dito como o que ganham, não como é feito.' },
                { t: 'O segundo motivo', d: 'O que poupa tempo ou preocupação todo dia. Diga a tarefa que ele substitui e quanto ela levava.' },
                { t: 'Funciona sem internet', d: 'Tudo roda no aparelho; continua funcionando no avião, num porão ou em campo.' },
                { t: 'Os arquivos que já têm', d: 'Abre e salva os formatos que usam hoje, sem converter nem digitar nada de novo.' },
                { t: 'No idioma deles', d: 'O app inteiro fala português, inglês, espanhol, japonês e russo, e segue o idioma do aparelho.' },
                { t: 'Deles para sempre', d: 'Livre e de código aberto: podem ler o código, rodá-lo no próprio servidor e usá-lo quanto quiserem.' }
            ],
            audience: [
                'Quem faz esse trabalho todo dia e quer menos passos',
                'Equipes pequenas e clínicas que precisam que funcione sem um setor de TI',
                'Quem prefere não entregar seus dados a um serviço na nuvem'
            ],
            steps: [
                { t: 'Abra', d: 'Acesse o endereço abaixo ou instale o app de desktop. Não é preciso criar conta.' },
                { t: 'Adicione seu trabalho', d: 'Digite ou solte os arquivos que já tem. Tudo é salvo neste aparelho enquanto você avança.' },
                { t: 'Compartilhe', d: 'Imprima, salve como PDF ou envie o arquivo. Nada sai do aparelho até você enviar.' }
            ],
            note: 'Carino App é software livre (AGPL-3.0) da Carino Systems. Roda nos seus próprios aparelhos, sem nuvem e sem rastreamento. Ajuda, planos de suporte e instalação: carino.systems.'
        },
        ja: {
            slug: 'app', name: 'Carino App', domain: 'app.carino.systems', dir: 'App',
            kicker: 'Carino App · 無料・オープンソース',
            headline: '何ができるかを一言で伝える約束。',
            lede: '誰のためか、どんな仕事を片付けるか、今の道具より何が良いかを二、三文で。ブラウザーで動き、データは自分の端末に残り、費用はかかりません。',
            facts: [
                { l: '価格', v: '無料', s: 'AGPL-3.0' },
                { l: '対応', v: 'Web・PC', s: 'Linux・Mac・Win' },
                { l: '言語', v: '5言語', s: '日本語・英語ほか' },
                { l: 'データ', v: '端末内', s: '送信しません' }
            ],
            features: [
                { t: '一番の機能', d: '選ばれる理由となる機能を、作り方ではなく得られることとして一、二文で。' },
                { t: '二つ目の理由', d: '毎日の時間や手間をどう減らすか。置き換える作業と、以前の所要時間を書きます。' },
                { t: 'オフラインで動く', d: 'すべて端末上で動くので、機内や地下、現場でも使えます。' },
                { t: '今のファイルのまま', d: '今使っている形式を開いて保存でき、変換や入力し直しは要りません。' },
                { t: '五つの言語', d: '日本語、英語、スペイン語、ポルトガル語、ロシア語に対応します。' },
                { t: 'ずっと使える', d: 'オープンソースなので、コードを読み、自分のサーバーで動かせます。' }
            ],
            audience: [
                'この仕事を毎日こなし、手順を減らしたい方',
                'IT担当なしで使いたい小さなチームや診療所',
                'データをクラウドに預けたくない方'
            ],
            steps: [
                { t: '開く', d: '下のアドレスを開くか、デスクトップ版を入れます。登録は不要です。' },
                { t: '作業を入れる', d: '入力するか、手元のファイルをドロップ。端末に自動で保存されます。' },
                { t: '結果を渡す', d: '印刷、PDF保存、ファイル送信。送るまで端末から出ません。' }
            ],
            note: 'Carino AppはCarino Systemsの自由ソフトウェア（AGPL-3.0）です。クラウドも追跡もなく、自分の端末で動きます。サポートと導入：carino.systems'
        },
        ru: {
            slug: 'app', name: 'Carino App', domain: 'app.carino.systems', dir: 'App',
            kicker: 'Carino App · Свободная программа',
            headline: 'Короткое обещание о том, что она делает.',
            lede: 'Две-три фразы: для кого она, какую работу берёт на себя и чем лучше того, чем пользуются сейчас. Работает в браузере, хранит данные на своём устройстве и ничего не стоит.',
            facts: [
                { l: 'Цена', v: 'Бесплатно', s: 'Открытый код, AGPL-3.0' },
                { l: 'Платформы', v: 'Веб и ПК', s: 'Linux, macOS и Windows' },
                { l: 'Языки', v: 'Пять', s: 'Русский, английский и др.' },
                { l: 'Данные', v: 'У вас', s: 'Ничего не загружается' }
            ],
            features: [
                { t: 'Главное, что она делает', d: 'Одна-две фразы о функции, ради которой приходят: что человек получает, а не как это устроено.' },
                { t: 'Вторая причина', d: 'Что каждый день экономит время или нервы. Назовите задачу, которую она заменяет, и сколько та занимала.' },
                { t: 'Работает без интернета', d: 'Всё выполняется на устройстве: в самолёте, в подвале клиники или в поле.' },
                { t: 'Ваши файлы как есть', d: 'Открывает и сохраняет привычные форматы: ничего не нужно конвертировать или перепечатывать.' },
                { t: 'На вашем языке', d: 'Программа говорит по-русски, по-английски, по-испански, по-португальски и по-японски.' },
                { t: 'Остаётся у вас', d: 'Свободный код: его можно читать, запускать на своём сервере и пользоваться сколько угодно.' }
            ],
            audience: [
                'Тем, кто делает эту работу каждый день и хочет меньше шагов',
                'Небольшим командам и клиникам, у которых нет своего ИТ-отдела',
                'Тем, кто не хочет отдавать свои данные облачному сервису'
            ],
            steps: [
                { t: 'Откройте', d: 'Перейдите по адресу ниже или установите версию для ПК. Регистрация не нужна.' },
                { t: 'Добавьте работу', d: 'Введите данные или перетащите свои файлы. Всё сохраняется на этом устройстве.' },
                { t: 'Поделитесь', d: 'Напечатайте, сохраните в PDF или отправьте файл. Без вас ничего не уходит.' }
            ],
            note: 'Carino App — свободная программа (AGPL-3.0) от Carino Systems. Работает на ваших устройствах, без облака и слежки. Помощь, поддержка и установка: carino.systems.'
        }
    };

    /* ---- 2. A self-hosted service, with its network and prices ---- */
    var SERVICE = {
        en: {
            slug: 'self-hosted-service', name: 'Self-hosted service', domain: 'carino.systems', dir: '',
            kicker: 'Self-hosted · Monthly support',
            headline: 'Your own service, on your own server, looked after.',
            lede: 'We install an open-source service on a server in your office, connect your team to it and look after it every month. Your files stay in the building, it keeps working when the internet is down, and you pay no per-user licence.',
            facts: [
                { l: 'Where it runs', v: 'Your office', s: 'On a server you own' },
                { l: 'Licences', v: 'None', s: 'Open-source software' },
                { l: 'Backups', v: 'Every night', s: 'Kept off-site, encrypted' },
                { l: 'Support', v: 'Monthly', s: 'Remote, with visits if needed' }
            ],
            features: [
                { t: 'Installed and connected', d: 'We set up the server, the service and every computer that uses it, and check it all works before we leave.' },
                { t: 'Reachable from outside', d: 'Your team reaches it from home or on the road through a private VPN, never open to the whole internet.' },
                { t: 'Backed up every night', d: 'An encrypted copy goes to a second place each night, and we test a restore every month.' },
                { t: 'Watched every day', d: 'We are told if the disk fills up, a backup fails or the server stops, usually before you notice.' },
                { t: 'Kept up to date', d: 'Security updates and new versions are applied each month, at a time that does not stop your work.' },
                { t: 'A person to call', d: 'Hours of remote help each month for questions, new users and anything that is not working.' }
            ],
            audience: [
                'Offices that want their files and email on their own equipment',
                'Teams paying a growing bill for licences per user, every month',
                'Businesses that must keep client data under their own roof'
            ],
            steps: [
                { t: 'Survey', d: 'We look at your office, your network and the work you do, and agree what to install.' },
                { t: 'Set-up', d: 'We install the server and the service, move your data over and connect each computer.' },
                { t: 'Monthly support', d: 'Monitoring, backups, updates and hours of help each month, remote or on site.' }
            ],
            note: 'The software is open source and runs on your equipment, with no cloud. You can take it over, or move it to another provider, at any time. Prices on page 3.',
            map: {
                title: 'How your office connects',
                intro: 'Every computer in the office reaches the server on the local network; from outside, only through the VPN.',
                scenarios: [
                    { t: 'A normal day', d: 'Everyone in the office works on the server over the local network, as fast as a shared drive.' },
                    { t: 'Working from home', d: 'Staff connect through the VPN and see the same files, with nothing open to the internet.' },
                    { t: 'The internet is down', d: 'The office keeps working: the server is in the building, so only outside access waits.' },
                    { t: 'Something fails', d: 'Our monitoring sees it over the VPN; we fix it remotely or come on site.' }
                ],
                legend: [['solid', '#94a3b8', 'Network cable'], ['dotted', '#8b5cf6', 'Wi-Fi'], ['dashed', '#14b8a6', 'Carino VPN']]
            },
            prices: {
                title: 'Prices',
                intro: 'Mexican pesos, before VAT. On-site work includes travel within Mexico City and its metropolitan area.',
                groups: [
                    { title: 'Set-up', unit_head: 'One payment', rows: [
                        ['Installation', 'Server and service installed, data moved over, and up to ten computers connected.', '6,000', 'per office'],
                        ['Each extra computer', 'Beyond the first ten, connected and checked.', '250', 'per computer']
                    ] },
                    { title: 'Monthly support', unit_head: 'Each month', rows: [
                        ['Standard plan', 'Monitoring, nightly backups, updates and 4 hours of remote help.', '1,800', 'per office'],
                        ['On-site visit', 'A visit to the office, with the first hour of work.', '800', 'per visit']
                    ] },
                    { title: 'Hardware', unit_head: 'One payment', rows: [
                        ['Office server', 'A small quiet server with mirrored disks, ready for the service.', '18,000', 'each'],
                        ['Backup disk', 'An external disk for a second local copy.', '2,500', 'each']
                    ] }
                ],
                notes: [
                    'Included hours do not carry over from one month to the next.',
                    'Reference prices; the final quote depends on your office. Valid for 30 days.'
                ]
            }
        },
        es: {
            slug: 'servicio-autoalojado', name: 'Servicio autoalojado', domain: 'carino.systems', dir: '',
            kicker: 'Autoalojado · Soporte mensual',
            headline: 'Su propio servicio, en su servidor, bien atendido.',
            lede: 'Instalamos un servicio de código abierto en un servidor de su oficina, conectamos a su equipo y lo atendemos cada mes. Sus archivos no salen del edificio, sigue funcionando sin internet y no paga licencias por usuario.',
            facts: [
                { l: 'Dónde corre', v: 'Su oficina', s: 'En un servidor suyo' },
                { l: 'Licencias', v: 'Ninguna', s: 'Software de código abierto' },
                { l: 'Respaldos', v: 'Cada noche', s: 'Fuera de sitio y cifrados' },
                { l: 'Soporte', v: 'Mensual', s: 'Remoto, o con visitas' }
            ],
            features: [
                { t: 'Instalado y conectado', d: 'Instalamos el servidor, el servicio y cada computadora que lo usa, y probamos todo antes de irnos.' },
                { t: 'Acceso desde fuera', d: 'Su equipo entra desde casa o de viaje por una VPN privada, nunca abierta a todo internet.' },
                { t: 'Respaldo cada noche', d: 'Una copia cifrada va a un segundo lugar cada noche, y probamos una restauración cada mes.' },
                { t: 'Vigilado a diario', d: 'Nos avisa si el disco se llena, falla un respaldo o el servidor se detiene, casi siempre antes que usted.' },
                { t: 'Siempre al día', d: 'Aplicamos actualizaciones de seguridad y versiones nuevas cada mes, sin detener su trabajo.' },
                { t: 'Alguien a quien llamar', d: 'Horas de ayuda remota cada mes para dudas, usuarios nuevos y lo que no funcione.' }
            ],
            audience: [
                'Oficinas que quieren sus archivos y correo en sus propios equipos',
                'Equipos que pagan cada mes una cuenta creciente de licencias por usuario',
                'Negocios que deben guardar los datos de sus clientes bajo su propio techo'
            ],
            steps: [
                { t: 'Levantamiento', d: 'Revisamos su oficina, su red y su trabajo, y acordamos qué instalar.' },
                { t: 'Implementación', d: 'Instalamos el servidor y el servicio, pasamos sus datos y conectamos cada computadora.' },
                { t: 'Soporte mensual', d: 'Monitoreo, respaldos, actualizaciones y horas de ayuda cada mes, remoto o en sitio.' }
            ],
            note: 'El software es de código abierto y corre en sus equipos, sin nube. Puede hacerse cargo de él, o llevarlo con otro proveedor, cuando quiera. Precios en la página 3.',
            map: {
                title: 'Cómo se conecta su oficina',
                intro: 'Cada computadora de la oficina llega al servidor por la red local; desde fuera, solo por la VPN.',
                scenarios: [
                    { t: 'Un día normal', d: 'Todos en la oficina trabajan en el servidor por la red local, tan rápido como una unidad compartida.' },
                    { t: 'Trabajo desde casa', d: 'El personal se conecta por la VPN y ve los mismos archivos, sin nada abierto a internet.' },
                    { t: 'Se cae el internet', d: 'La oficina sigue trabajando: el servidor está en el edificio, solo espera el acceso de fuera.' },
                    { t: 'Algo falla', d: 'Nuestro monitoreo lo ve por la VPN; lo resolvemos a distancia o vamos al sitio.' }
                ],
                legend: [['solid', '#94a3b8', 'Cable de red'], ['dotted', '#8b5cf6', 'Wi-Fi'], ['dashed', '#14b8a6', 'VPN de Carino']]
            },
            prices: {
                title: 'Precios',
                intro: 'Pesos mexicanos, antes de IVA. En sitio incluye traslado en CDMX y zona metropolitana.',
                groups: [
                    { title: 'Implementación', unit_head: 'Pago único', rows: [
                        ['Instalación', 'Servidor y servicio instalados, datos migrados y hasta diez computadoras conectadas.', '6,000', 'por oficina'],
                        ['Computadora adicional', 'A partir de la undécima, conectada y probada.', '250', 'por equipo']
                    ] },
                    { title: 'Soporte mensual', unit_head: 'Cada mes', rows: [
                        ['Plan estándar', 'Monitoreo, respaldo nocturno, actualizaciones y 4 h de ayuda remota.', '1,800', 'por oficina'],
                        ['Visita en sitio', 'Visita a la oficina, con la primera hora de trabajo.', '800', 'por visita']
                    ] },
                    { title: 'Equipo', unit_head: 'Pago único', rows: [
                        ['Servidor de oficina', 'Servidor pequeño y silencioso, con discos en espejo, listo para el servicio.', '18,000', 'cada uno'],
                        ['Disco de respaldo', 'Disco externo para una segunda copia local.', '2,500', 'cada uno']
                    ] }
                ],
                notes: [
                    'Las horas incluidas no se acumulan de un mes a otro.',
                    'Precios de referencia; la cotización final depende de su oficina. Vigencia de 30 días.'
                ]
            }
        }
    };
    var SERVICE_NET = {
        layout: [
            [['pc1', 'pc', 80, 80, 'g_of'], ['pc2', 'pc', 80, 200, 'g_of'], ['lap', 'pc', 80, 320, 'g_of'],
                ['sw', 'switch', 240, 200, 'g_of'], ['srv', 'server', 400, 120, 'g_of'], ['rt', 'router', 400, 280, 'g_of'],
                ['net', 'cloud', 560, 280], ['home', 'pc', 720, 160], ['mon', 'vpn', 720, 400, 'g_car']],
            [['pc1', 'sw'], ['pc2', 'sw'], ['lap', 'sw', 'wireless'], ['sw', 'srv'], ['sw', 'rt'], ['rt', 'net'],
                ['net', 'home', 'vpn'], ['net', 'mon', 'vpn']],
            [['g_of', 'building'], ['g_car', 'custom']]
        ],
        names: {
            en: { _name: 'Self-hosted service: the office network', g_of: 'Your office', g_car: 'Carino Systems', pc1: 'Desk', pc2: 'Desk', lap: 'Laptop',
                sw: 'Switch', srv: 'Office server', rt: 'Router', net: 'Internet', home: 'Working from home', mon: 'Carino monitoring' },
            es: { _name: 'Servicio autoalojado: la red de la oficina', g_of: 'Su oficina', g_car: 'Carino Systems', pc1: 'Escritorio', pc2: 'Escritorio', lap: 'Laptop',
                sw: 'Switch', srv: 'Servidor de oficina', rt: 'Router', net: 'Internet', home: 'Desde casa', mon: 'Monitoreo Carino' }
        }
    };

    /* ---- 3. Medical imaging: Carino DICOM at every site ---- */
    var IMAGING = {
        es: {
            slug: 'imagen-medica', name: 'Imagen médica', domain: 'carino.systems', dir: 'Carino-DICOM/docs',
            kicker: 'Imagen médica · Soporte mensual',
            headline: 'Sus estudios llegan al PACS, aunque algo falle.',
            lede: 'Instalamos Carino DICOM entre sus equipos y su PACS, en cada sede, y lo atendemos cada mes. Si el PACS o la red fallan, guarda los estudios y los entrega al volver; su personal también puede enviarlos a mano.',
            facts: [
                { l: 'Cobertura', v: 'Cada sede', s: 'Sucursales y unidades móviles' },
                { l: 'Si el PACS cae', v: 'Nada se pierde', s: 'Retiene y entrega al volver' },
                { l: 'Sin internet', v: 'Sigue operando', s: 'Funciona sin conexión' },
                { l: 'Modalidad', v: 'Mensual', s: 'Remoto o con visitas en sitio' }
            ],
            features: [
                { t: 'Un punto de llegada', d: 'Cada equipo DICOM envía al gateway de su sede, que entrega al PACS que usted indique.' },
                { t: 'Conmutación de emergencia', d: 'Si el PACS deja de responder, retiene los estudios entrantes y se los entrega cuando vuelve.' },
                { t: 'Carga manual de estudios', d: 'Copie estudios de USB o CD a la carpeta de envío, o reenvíe uno desde el panel con un clic.' },
                { t: 'Equipos que solo exportan', d: 'Si un equipo solo exporta a una carpeta, el gateway la vigila y envía cada estudio al terminar.' },
                { t: 'Monitoreo y avisos', d: 'Revisamos cada sede a diario y el gateway avisa por correo cuando el PACS cae o un envío se atora.' },
                { t: 'Soporte cada mes', d: 'Horas de atención remota, actualizaciones y diagnóstico de conexiones, con visitas si las contrata.' }
            ],
            audience: [
                'Clínicas y cadenas con varias sedes de imagen que envían a un PACS central',
                'Unidades móviles y campañas de salud que trabajan con internet lento',
                'Equipos de TI que necesitan que la imagen siga sin un ingeniero de PACS'
            ],
            steps: [
                { t: 'Levantamiento', d: 'Revisamos sus sedes, equipos y PACS, y acordamos a dónde va cada estudio.' },
                { t: 'Implementación', d: 'Instalamos el gateway en cada sede, lo conectamos y probamos un envío y la conmutación.' },
                { t: 'Soporte mensual', d: 'Monitoreo diario, horas de soporte y actualizaciones, remoto o en sitio.' }
            ],
            note: 'Carino DICOM es software libre (AGPL-3.0) y corre en sus equipos, sin nube. No es un dispositivo médico ni es para diagnóstico primario; quien lo despliega valida su uso clínico. Precios en la página 3.',
            map: {
                title: 'Cómo viajan sus estudios',
                intro: 'De los equipos DICOM al gateway Carino DICOM de cada sede, y de ahí al PACS central por la red o por internet.',
                scenarios: [
                    { t: 'Un día normal', d: 'Cada equipo envía a Carino DICOM, que entrega al PACS central en cuanto llega el estudio.' },
                    { t: 'El PACS se cae', d: 'Carino DICOM sigue recibiendo, guarda los estudios y los entrega en cuanto el PACS responde.' },
                    { t: 'Carga manual', d: 'Su personal copia estudios a la carpeta de envío o los reenvía desde el panel del gateway.' },
                    { t: 'Unidad móvil', d: 'El gateway funciona sin internet: recibe en el lugar y envía en cuanto vuelve la señal.' }
                ],
                legend: [['solid', '#94a3b8', 'Cable de red'], ['dotted', '#8b5cf6', 'Inalámbrico (LTE)'], ['dashed', '#14b8a6', 'VPN de Carino']]
            },
            prices: {
                title: 'Precios',
                intro: 'Pesos mexicanos, antes de IVA. En sitio incluye traslado en CDMX y zona metropolitana; fuera, viáticos al costo.',
                groups: [
                    { title: 'Implementación por sede', unit_head: 'Pago único', rows: [
                        ['Remota', 'Gateway instalado y conectado al PACS a distancia, con prueba de envío y de conmutación.', '500', 'por sede'],
                        ['En sitio', 'Lo mismo, hecho en la sede. Ciudad de México y zona metropolitana.', '1,500', 'por sede']
                    ] },
                    { title: 'Soporte mensual', unit_head: 'Cada mes', rows: [
                        ['Plan mensual', 'Monitoreo y avisos, actualizaciones y 4 h al mes de soporte remoto.', '1,000', 'por 4 sedes'],
                        ['Visita en sitio', 'Visita a una sede, con la primera hora de trabajo.', '800', 'por visita']
                    ] }
                ],
                notes: [
                    'El equipo donde corre el gateway (mini PC o servidor) no está incluido; lo cotizamos si lo necesita.',
                    'Precios de referencia; la cotización final depende de sus sedes y equipos. Vigencia de 30 días.'
                ]
            }
        },
        en: {
            slug: 'medical-imaging', name: 'Medical imaging', domain: 'carino.systems', dir: 'Carino-DICOM/docs',
            kicker: 'Medical imaging · Monthly support',
            headline: 'Your studies reach the PACS, even when something fails.',
            lede: 'We install Carino DICOM between your modalities and your PACS at every site, and look after it each month. If the PACS or the network fails, it keeps the studies and delivers them when it is back; staff can also send them by hand.',
            facts: [
                { l: 'Coverage', v: 'Every site', s: 'Branches and mobile units' },
                { l: 'If PACS fails', v: 'Nothing lost', s: 'Held and delivered on return' },
                { l: 'No internet', v: 'Keeps going', s: 'Works offline' },
                { l: 'Terms', v: 'Monthly', s: 'Remote, or with site visits' }
            ],
            features: [
                { t: 'One place to send to', d: 'Every DICOM device sends to its site\'s gateway, which delivers to the PACS you choose.' },
                { t: 'Emergency failover', d: 'If the PACS stops answering, incoming studies are held and delivered as soon as it is back.' },
                { t: 'Studies by hand', d: 'Copy studies from USB or CD into the send folder, or resend one from the dashboard in one click.' },
                { t: 'Devices that only export', d: 'If a device only exports to a folder, the gateway watches it and sends each study when copied.' },
                { t: 'Monitoring and alerts', d: 'We check every site daily, and the gateway emails you when the PACS is down or a send is stuck.' },
                { t: 'Support every month', d: 'Hours of remote help, updates and diagnosis of failing connections, with visits if you add them.' }
            ],
            audience: [
                'Clinics and chains with several imaging sites sending to one central PACS',
                'Mobile units and health campaigns working on slow internet',
                'IT teams that need imaging to keep running without a PACS engineer'
            ],
            steps: [
                { t: 'Survey', d: 'We review your sites, devices and PACS, and agree where each study goes.' },
                { t: 'Set-up', d: 'We install the gateway at each site, connect it and test a send and the failover.' },
                { t: 'Monthly support', d: 'Daily monitoring, support hours and updates, remote or on site.' }
            ],
            note: 'Carino DICOM is free software (AGPL-3.0) and runs on your equipment, with no cloud. It is not a medical device nor for primary diagnosis; whoever deploys it validates its clinical use. Prices on page 3.',
            map: {
                title: 'How your studies travel',
                intro: 'From the DICOM devices to each site\'s Carino DICOM gateway, and on to the central PACS over the network or the internet.',
                scenarios: [
                    { t: 'A normal day', d: 'Every device sends to Carino DICOM, which delivers to the central PACS as each study arrives.' },
                    { t: 'The PACS is down', d: 'Carino DICOM keeps receiving, holds the studies and delivers them as soon as the PACS answers.' },
                    { t: 'By hand', d: 'Staff copy studies into the send folder, or resend them from the gateway\'s dashboard.' },
                    { t: 'Mobile unit', d: 'The gateway works offline: it receives on site and sends once the signal is back.' }
                ],
                legend: [['solid', '#94a3b8', 'Network cable'], ['dotted', '#8b5cf6', 'Wireless (LTE)'], ['dashed', '#14b8a6', 'Carino VPN']]
            },
            prices: {
                title: 'Prices',
                intro: 'Mexican pesos, before VAT. On site includes travel within Mexico City and its metro area; elsewhere, travel at cost.',
                groups: [
                    { title: 'Set-up per site', unit_head: 'One payment', rows: [
                        ['Remote', 'Gateway installed and connected to the PACS remotely, with a send and failover test.', '500', 'per site'],
                        ['On site', 'The same, done at the site. Mexico City and its metro area.', '1,500', 'per site']
                    ] },
                    { title: 'Monthly support', unit_head: 'Each month', rows: [
                        ['Monthly plan', 'Monitoring and alerts, updates and 4 hours a month of remote support.', '1,000', 'per 4 sites'],
                        ['Site visit', 'A visit to one site, with the first hour of work.', '800', 'per visit']
                    ] }
                ],
                notes: [
                    'The computer the gateway runs on (mini PC or server) is not included; we quote it if you need one.',
                    'Reference prices; the final quote depends on your sites and devices. Valid for 30 days.'
                ]
            }
        }
    };
    var IMAGING_NET = {
        layout: [
            [['ct', 'dicom', 80, 80, 'g_suc'], ['rx', 'dicom', 80, 180, 'g_suc'], ['man', 'pc', 80, 280, 'g_suc'],
                ['gw', 'carinodicom', 260, 180, 'g_suc'], ['net', 'cloud', 470, 180], ['pacs', 'pacs', 680, 120, 'g_ctr'],
                ['mu', 'dicom', 80, 470, 'g_mov'], ['mg', 'carinodicom', 260, 470, 'g_mov'], ['lte', 'router', 470, 470, 'g_mov'],
                ['mon', 'vpn', 680, 380, 'g_car']],
            [['ct', 'gw'], ['rx', 'gw'], ['man', 'gw'], ['gw', 'net'], ['net', 'pacs'], ['mu', 'mg'], ['mg', 'lte'],
                ['lte', 'net', 'wireless'], ['net', 'mon', 'vpn']],
            [['g_suc', 'building'], ['g_mov', 'custom'], ['g_ctr', 'building'], ['g_car', 'custom']]
        ],
        names: {
            es: { _name: 'Imagen médica: flujo de estudios', g_suc: 'Sede de imagen', g_mov: 'Unidad móvil', g_ctr: 'Central', g_car: 'Carino Systems',
                ct: 'Tomógrafo', rx: 'Rayos X (a carpeta)', man: 'Carga manual (USB, CD)', gw: 'Carino DICOM', net: 'Internet',
                pacs: 'PACS central', mu: 'Equipo móvil', mg: 'Carino DICOM', lte: 'Módem LTE', mon: 'Monitoreo Carino' },
            en: { _name: 'Medical imaging: how studies travel', g_suc: 'Imaging site', g_mov: 'Mobile unit', g_ctr: 'Head office', g_car: 'Carino Systems',
                ct: 'CT scanner', rx: 'X-ray (to a folder)', man: 'By hand (USB, CD)', gw: 'Carino DICOM', net: 'Internet',
                pacs: 'Central PACS', mu: 'Mobile device', mg: 'Carino DICOM', lte: 'LTE modem', mon: 'Carino monitoring' }
        }
    };

    /* ---- 4. Equipment and installation: prices, no map ---- */
    var INSTALL = {
        en: {
            slug: 'equipment-installation', name: 'Equipment and installation', domain: 'carino.systems', dir: '',
            kicker: 'Equipment · Installation · Support',
            headline: 'The right equipment, installed and working.',
            lede: 'We choose the equipment with you, buy it, install it and leave it working, then support it. One quote covers the whole job, and the prices on page 2 go straight into it.',
            facts: [
                { l: 'Equipment', v: 'Chosen', s: 'With you, for the work you do' },
                { l: 'Installation', v: 'On site', s: 'Cabled, set up and tested' },
                { l: 'Warranty', v: '12 months', s: 'On our installation work' },
                { l: 'Support', v: 'Optional', s: 'Monthly, remote or on site' }
            ],
            features: [
                { t: 'A visit first', d: 'We see the place, measure the runs and ask what each area needs before anything is bought.' },
                { t: 'Equipment that lasts', d: 'Well-known brands with spare parts and updates for years, and no subscriptions to unlock them.' },
                { t: 'Clean installation', d: 'Cables in conduit or trunking, labelled at both ends, with every point tested before we leave.' },
                { t: 'Set up for you', d: 'Users, passwords, networks and printers configured, and written down in a short handover.' },
                { t: 'Training on the day', d: 'We show your team how to use it and what to do when something stops working.' },
                { t: 'Support afterwards', d: 'A monthly plan, or visits when you call: the same people who installed it come back.' }
            ],
            audience: [
                'Offices and clinics opening a new space or renewing old equipment',
                'Businesses that want one supplier for the equipment and the work',
                'Owners who need a clear quote before they commit'
            ],
            steps: [
                { t: 'Site visit', d: 'We visit, measure and agree on the equipment and the work with you.' },
                { t: 'Installation', d: 'We deliver, cable, set up and test everything, usually in one or two days.' },
                { t: 'Handover', d: 'We train your team and hand over the passwords and a short written guide.' }
            ],
            note: 'The quote lists every item and its price. Equipment is invoiced when it is ordered, and the work when it is finished. Prices on page 2.',
            prices: {
                title: 'Prices',
                intro: 'Mexican pesos, before VAT. Installation includes travel within Mexico City and its metropolitan area.',
                groups: [
                    { title: 'Equipment', unit_head: 'One payment', rows: [
                        ['Computer', 'Desktop for office work, with a 27-inch monitor, keyboard and mouse.', '16,500', 'each'],
                        ['Network switch', 'Managed 24-port switch for the office network.', '4,800', 'each'],
                        ['Wi-Fi access point', 'Ceiling-mounted access point for one area.', '2,900', 'each']
                    ] },
                    { title: 'Installation', unit_head: 'One payment', rows: [
                        ['Network point', 'One cabled network point, terminated, labelled and tested.', '650', 'per point'],
                        ['Set-up', 'Each computer or device configured and connected.', '400', 'per device']
                    ] },
                    { title: 'Support', unit_head: 'Each month', rows: [
                        ['Support plan', 'Remote help and one visit a month.', '1,500', 'per office']
                    ] }
                ],
                notes: [
                    'Equipment prices depend on availability and change with the exchange rate.',
                    'Reference prices; the final quote depends on the site visit. Valid for 15 days.'
                ]
            }
        },
        es: {
            slug: 'equipo-instalacion', name: 'Equipo e instalación', domain: 'carino.systems', dir: '',
            kicker: 'Equipo · Instalación · Soporte',
            headline: 'El equipo correcto, instalado y funcionando.',
            lede: 'Elegimos el equipo con usted, lo compramos, lo instalamos y lo dejamos funcionando, y después le damos soporte. Una sola cotización cubre todo el trabajo, y los precios de la página 2 pasan directo a ella.',
            facts: [
                { l: 'Equipo', v: 'A su medida', s: 'Elegido para su trabajo' },
                { l: 'Instalación', v: 'En sitio', s: 'Cableado, listo y probado' },
                { l: 'Garantía', v: '12 meses', s: 'En nuestra mano de obra' },
                { l: 'Soporte', v: 'Opcional', s: 'Mensual, remoto o en sitio' }
            ],
            features: [
                { t: 'Primero una visita', d: 'Vemos el lugar, medimos los recorridos y preguntamos qué necesita cada área antes de comprar.' },
                { t: 'Equipo que dura', d: 'Marcas conocidas con refacciones y actualizaciones por años, sin suscripciones para usarlas.' },
                { t: 'Instalación limpia', d: 'Cables en tubo o canaleta, etiquetados en ambos extremos, y cada punto probado antes de irnos.' },
                { t: 'Configurado para usted', d: 'Usuarios, contraseñas, redes e impresoras listos, y anotados en una entrega breve.' },
                { t: 'Capacitación el mismo día', d: 'Le mostramos a su equipo cómo usarlo y qué hacer cuando algo deja de funcionar.' },
                { t: 'Soporte después', d: 'Un plan mensual, o visitas cuando llame: regresan las mismas personas que lo instalaron.' }
            ],
            audience: [
                'Oficinas y clínicas que abren un espacio o renuevan su equipo',
                'Negocios que quieren un solo proveedor para el equipo y el trabajo',
                'Dueños que necesitan una cotización clara antes de decidir'
            ],
            steps: [
                { t: 'Visita', d: 'Visitamos, medimos y acordamos con usted el equipo y el trabajo.' },
                { t: 'Instalación', d: 'Entregamos, cableamos, configuramos y probamos todo, casi siempre en uno o dos días.' },
                { t: 'Entrega', d: 'Capacitamos a su equipo y entregamos contraseñas y una guía breve por escrito.' }
            ],
            note: 'La cotización lista cada partida y su precio. El equipo se factura al pedirlo y el trabajo al terminarlo. Precios en la página 2.',
            prices: {
                title: 'Precios',
                intro: 'Pesos mexicanos, antes de IVA. La instalación incluye traslado en CDMX y zona metropolitana.',
                groups: [
                    { title: 'Equipo', unit_head: 'Pago único', rows: [
                        ['Computadora', 'Equipo de escritorio para oficina, con monitor de 27", teclado y ratón.', '16,500', 'cada una'],
                        ['Switch de red', 'Switch administrable de 24 puertos para la red de la oficina.', '4,800', 'cada uno'],
                        ['Punto de acceso Wi-Fi', 'Punto de acceso de techo para un área.', '2,900', 'cada uno']
                    ] },
                    { title: 'Instalación', unit_head: 'Pago único', rows: [
                        ['Nodo de red', 'Un punto de red cableado, rematado, etiquetado y probado.', '650', 'por nodo'],
                        ['Configuración', 'Cada computadora o dispositivo configurado y conectado.', '400', 'por equipo']
                    ] },
                    { title: 'Soporte', unit_head: 'Cada mes', rows: [
                        ['Plan de soporte', 'Ayuda remota y una visita al mes.', '1,500', 'por oficina']
                    ] }
                ],
                notes: [
                    'Los precios del equipo dependen de existencias y cambian con el tipo de cambio.',
                    'Precios de referencia; la cotización final depende de la visita. Vigencia de 15 días.'
                ]
            }
        }
    };

    /* ---- 5. Support plans: three tiers, no map ---- */
    var SUPPORT = {
        en: {
            slug: 'support-plans', name: 'Support plans', domain: 'carino.systems', dir: '',
            kicker: 'Support plans · Month to month',
            headline: 'Someone who knows your systems, every month.',
            lede: 'Three plans for the computers, network and software you already have. Each one watches your systems, keeps them up to date and gives you hours of help; they differ in how many hours and how fast we answer.',
            facts: [
                { l: 'Plans', v: 'Three', s: 'Basic, Standard, Priority' },
                { l: 'Contract', v: 'Monthly', s: 'Cancel with 30 days\' notice' },
                { l: 'Reply within', v: '4 hours', s: 'On the Priority plan' },
                { l: 'Where', v: 'Remote', s: 'Site visits on every plan' }
            ],
            features: [
                { t: 'Monitoring', d: 'We watch your servers, backups and network every day and are told when something goes wrong.' },
                { t: 'Updates', d: 'Security updates for computers and servers each month, at a time that does not stop your work.' },
                { t: 'Hours of help', d: 'Questions, new users, a printer that stopped: answered by phone, chat or remote session.' },
                { t: 'Site visits', d: 'When it cannot be fixed remotely, we come over; visits are included or charged by the hour.' },
                { t: 'A record of the work', d: 'Each month you get a short report of what we did, what we found and what we suggest next.' },
                { t: 'No lock-in', d: 'Passwords and documentation stay with you, so you can change provider whenever you like.' }
            ],
            audience: [
                'Offices with no IT person who need someone they can call',
                'Teams with an IT person who want a second pair of hands',
                'Clinics and businesses whose systems must not stop'
            ],
            steps: [
                { t: 'Review', d: 'We list your equipment and accounts and look for anything urgent.' },
                { t: 'Choose a plan', d: 'Pick the hours and response time that fit; change plan at any month.' },
                { t: 'Monthly support', d: 'Monitoring, updates, help and a short report every month.' }
            ],
            note: 'Plans are month to month and can be changed or cancelled with 30 days\' notice. Unused hours do not carry over. Prices on page 2.',
            prices: {
                title: 'Plans',
                intro: 'Mexican pesos per month, before VAT. Each plan covers one office of up to 15 computers.',
                groups: [
                    { title: 'Basic', unit_head: 'Each month', rows: [
                        ['Basic plan', 'Monitoring, monthly updates and 2 hours of remote help. Reply the next working day.', '1,200', 'per office'],
                        ['Site visit', 'A visit with the first hour of work.', '900', 'per visit']
                    ] },
                    { title: 'Standard', unit_head: 'Each month', rows: [
                        ['Standard plan', 'Everything in Basic, 5 hours of help and one site visit. Reply the same working day.', '2,500', 'per office']
                    ] },
                    { title: 'Priority', unit_head: 'Each month', rows: [
                        ['Priority plan', 'Everything in Standard, 10 hours of help and two site visits. Reply within 4 hours.', '4,800', 'per office']
                    ] }
                ],
                notes: [
                    'Working hours are Monday to Friday, 9:00 to 18:00. Unused hours do not carry over.',
                    'Extra hours are charged at 350 per hour. Reference prices, valid for 30 days.'
                ]
            }
        },
        es: {
            slug: 'planes-de-soporte', name: 'Planes de soporte', domain: 'carino.systems', dir: '',
            kicker: 'Planes de soporte · Mes a mes',
            headline: 'Alguien que conoce sus sistemas, cada mes.',
            lede: 'Tres planes para las computadoras, la red y el software que ya tiene. Todos vigilan sus sistemas, los mantienen al día y le dan horas de ayuda; cambian en cuántas horas y qué tan rápido respondemos.',
            facts: [
                { l: 'Planes', v: 'Tres', s: 'Básico, Estándar, Prioritario' },
                { l: 'Contrato', v: 'Mensual', s: 'Se cancela con 30 días' },
                { l: 'Respuesta', v: '4 horas', s: 'En el plan Prioritario' },
                { l: 'Dónde', v: 'Remoto', s: 'Visitas en todos los planes' }
            ],
            features: [
                { t: 'Monitoreo', d: 'Vigilamos sus servidores, respaldos y red cada día, y nos enteramos cuando algo falla.' },
                { t: 'Actualizaciones', d: 'Parches de seguridad para computadoras y servidores cada mes, sin detener su trabajo.' },
                { t: 'Horas de ayuda', d: 'Dudas, usuarios nuevos, una impresora que dejó de imprimir: por teléfono, chat o sesión remota.' },
                { t: 'Visitas en sitio', d: 'Cuando no se resuelve a distancia, vamos; las visitas están incluidas o se cobran por hora.' },
                { t: 'Registro del trabajo', d: 'Cada mes recibe un informe breve de lo que hicimos, lo que encontramos y lo que sugerimos.' },
                { t: 'Sin ataduras', d: 'Las contraseñas y la documentación son suyas, para cambiar de proveedor cuando quiera.' }
            ],
            audience: [
                'Oficinas sin persona de TI que necesitan a quién llamar',
                'Equipos con persona de TI que quieren un par de manos más',
                'Clínicas y negocios cuyos sistemas no pueden detenerse'
            ],
            steps: [
                { t: 'Revisión', d: 'Hacemos la lista de sus equipos y cuentas y buscamos lo urgente.' },
                { t: 'Elija un plan', d: 'Escoja las horas y el tiempo de respuesta; puede cambiar de plan cada mes.' },
                { t: 'Soporte mensual', d: 'Monitoreo, actualizaciones, ayuda y un informe breve cada mes.' }
            ],
            note: 'Los planes son mes a mes y se cambian o cancelan con 30 días de aviso. Las horas no usadas no se acumulan. Precios en la página 2.',
            prices: {
                title: 'Planes',
                intro: 'Pesos mexicanos al mes, antes de IVA. Cada plan cubre una oficina de hasta 15 computadoras.',
                groups: [
                    { title: 'Básico', unit_head: 'Cada mes', rows: [
                        ['Plan básico', 'Monitoreo, actualizaciones y 2 h de ayuda remota. Respuesta el siguiente día hábil.', '1,200', 'por oficina'],
                        ['Visita en sitio', 'Visita con la primera hora de trabajo.', '900', 'por visita']
                    ] },
                    { title: 'Estándar', unit_head: 'Cada mes', rows: [
                        ['Plan estándar', 'Todo lo del Básico, 5 h de ayuda y una visita. Respuesta el mismo día hábil.', '2,500', 'por oficina']
                    ] },
                    { title: 'Prioritario', unit_head: 'Cada mes', rows: [
                        ['Plan prioritario', 'Todo lo del Estándar, 10 h de ayuda y dos visitas. Respuesta en menos de 4 horas.', '4,800', 'por oficina']
                    ] }
                ],
                notes: [
                    'Horario de lunes a viernes, de 9 a 18 h. Las horas no usadas no se acumulan.',
                    'La hora adicional cuesta 350. Precios de referencia, vigencia de 30 días.'
                ]
            }
        }
    };

    var ALL = [
        { key: 'app', kind: 'product', title: 'Carino app', desc: 'A product page: four facts, six features, three steps and who it is for.', text: APP },
        { key: 'service', kind: 'offer', title: 'Self-hosted service', desc: 'A service offer with the office network on a map, and prices for set-up, support and hardware.', text: SERVICE, net: SERVICE_NET },
        { key: 'imaging', kind: 'offer', title: 'Medical imaging', desc: 'Carino DICOM at every site: a map of how studies travel, and prices per site.', text: IMAGING, net: IMAGING_NET },
        { key: 'install', kind: 'offer', title: 'Equipment and installation', desc: 'An offer with a price page only: equipment, installation and support.', text: INSTALL },
        { key: 'support', kind: 'offer', title: 'Support plans', desc: 'Basic, Standard and Priority plans on one price page, with their terms.', text: SUPPORT }
    ];

    function make(key, lang) {
        var t = ALL.filter(function (x) { return x.key === key; })[0];
        if (!t) throw new Error('no template ' + key);
        var use = t.text[lang] ? lang : 'en';
        var c = JSON.parse(JSON.stringify(t.text[use]));
        // The Brochures files' order: the prices, then the map.
        if (c.map && c.prices) { var mp = c.map; delete c.map; c.map = mp; }
        var network = null;
        if (t.net) network = net(t.net.names[use], t.net.layout[0], t.net.layout[1], t.net.layout[2]);
        return { kind: t.kind, lang: use, content: c, network: network, fallback: use !== lang };
    }

    var api = {
        list: ALL.map(function (t) { return { key: t.key, kind: t.kind, title: t.title, desc: t.desc, langs: Object.keys(t.text) }; }),
        make: make
    };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.CarinoBrochureTemplates = api;
})(typeof window !== 'undefined' ? window : this);
