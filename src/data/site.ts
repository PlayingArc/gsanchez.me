// Everything personal lives in this folder. Edit these files; the page reads from them.
// Profile, links and experience are real (#5); so are the projects on the TV's channels (#24).
// Every string a visitor reads exists in English and Spanish: `site(locale)` returns one language.

export type Locale = 'en' | 'es';
export const locales: Locale[] = ['en', 'es'];
export const otherLocale = (l: Locale): Locale => (l === 'en' ? 'es' : 'en');

// Language-neutral facts. Text that gets translated lives in `copy` below.
export const profile = {
  firstName: 'Gerardo',
  lastName: 'Sanchez',
  fullName: 'Gerardo Sánchez López', // full name, for search engines only (JSON-LD in OnePage.astro)
  role: 'AI Engineer', // kept in English in both languages, as on the résumé
  timezone: 'America/Mexico_City',
  available: false, // shows the "open to new roles" note in the header
  email: 'hello@gsanchez.me',
  resumeUrl: '/gerardo-sanchez-resume.pdf', // public CV, no phone; source resume/resume.html (npm run resume)
  sourceUrl: 'https://github.com/PlayingArc/gsanchez.me', // public mirror of this repo (scripts/publish-mirror.sh)
};

export type Link = { label: string; href: string; handle: string };

export type Experience = {
  start: string;
  end: string;
  role: string;
  company: string;
  href?: string;
  summary: string;
  tags: string[];
};

// What a TV's screen shows; each one is drawn in src/scripts/dashboards.ts.
// 'twin' is this site's own channel: a static twin of the page (src/pages/<locale>/twin.astro).
export type Preview = 'budget' | 'money' | 'tarimas' | 'twin';

export type Project = {
  slug: string;
  title: string;
  kind: string;
  year: string;
  summary: string;
  stack: string[];
  href: string;
  repo?: string;
  preview: Preview;
};

// A phone app: it plays in an iPhone on wide screens and on a poster on phones (Apps.astro).
export type App = Omit<Project, 'preview' | 'repo'> & {
  platforms: string;
  web?: string; // the same app's web version, if it has one
  features: { title: string; text: string }[]; // three, told one by one as you scroll (TOUR in phone-apps.ts)
  shot: string; // a picture of its first screen, until the live one loads (npm run og:images)
  tint: string; // its poster's colour
};

// Each project's poster colour on phones (Work.astro), taken from the work itself. Ink is set on it.
export const POSTER: Record<Preview, string> = {
  budget: '#8fd6b4',
  money: '#c9b8ff',
  tarimas: '#ffc93c',
  twin: '#4de74c',
};


type Copy = {
  langName: string; // this language, in itself
  switchLabel: string; // short label for the switcher that leads here
  skip: string;
  nav: { about: string; experience: string; work: string; apps: string; contact: string };
  header: { status: string; cta: string };
  location: string;
  pitch: string;
  statement: string[];
  about: string[];
  now: [string, string][];
  hero: {
    portfolio: string;
    onThisPage: string;
    notes: { about: string; experience: (roles: number, since: string) => string; work: (n: number) => string; apps: (n: number) => string; contact: string };
    basedIn: string;
    local: string;
    scroll: string;
  };
  experience: { resume: string; tools: string; jobs: Experience[] };
  work: {
    title: string;
    liveDemos: string;
    stepInside: string;
    // The TV, its channel details and the pager that flips channels.
    set: {
      // The TV's name when it has focus, which is when its number keys work.
      label: (n: number) => string;
      channels: string;
      channelUp: string;
      channelDown: string;
      signal: string;
      liveNote: string;
      tryNote: string; // how to try a live demo on the screen; not shown on touch screens
      previewNote: string;
      tag: { live: string; preview: string; tuning: string };
      credit: string;
    };
    source: string;
    index: string;
    cols: { no: string; project: string; type: string; stack: string; year: string; link: string };
    stackLabel: string;
    projects: Project[];
  };
  apps: {
    title: string;
    platforms: string;
    signal: string;
    try: string;
    hint: string; // on the iPhone, under a mouse
    open: string;
    web: string;
    projects: App[];
  };
  // The static twin of the page that this site's channel plays (src/pages/<locale>/twin.astro).
  // `here` is the note the hero shows when you step inside that channel: you're already in.
  twin: { title: string; note: string; here: (ch: string) => string };
  contact: { links: Link[]; builtWith: string; source: string; palette: string; backToTop: string };
  notFound: { title: string; kicker: string; heading: string; back: string };
};

const copy: Record<Locale, Copy> = {
  en: {
    langName: 'English',
    switchLabel: 'EN',
    skip: 'Skip to content',
    nav: { about: 'About', experience: 'Experience', work: 'Web', apps: 'Mobile', contact: 'Contact' },
    header: { status: '(Open to new roles)', cta: 'Get in touch →' },
    location: 'Mexico City',
    pitch:
      'I bring AI into companies and make it work: agents, local models and the platforms around them, with security and compliance built in.',
    statement: ['I take AI', 'past the toy stage', 'and into', 'real work', 'companies', 'can trust.'],
    about: [
      "I'm an AI engineer. I work with agents, with AI models that run locally, and with the software that makes them useful to a business, from the first requirements to the finished product.",
      'Finance sets a high bar for AI, and I design for it from the start: keep sensitive data in-house, limit access by role, trace results to their source, and have a person approve the decisions that matter. That is how a company can approve a system and put it to work.',
      "I've shipped data platforms, automation and internal tools for businesses in retail and manufacturing. My own product, Money on Rails, uses AI to sort a household's budget and shows how closely its spending follows the plan. I studied physics at UANL, where I simulated 223k light curves to train a machine-learning classifier.",
    ],
    now: [
      ['Currently', 'Financiera Atlas'],
      ['Side project', 'Money on Rails'],
      ['Based in', 'Mexico City'],
    ],
    hero: {
      portfolio: 'Portfolio',
      onThisPage: 'On this page',
      notes: {
        about: 'Who I am, what I work with',
        experience: (roles, since) => `${roles} roles, ${since}–now`,
        work: (n) => `${n} live demos`, // demoCount(): matches the section's own count
        apps: (n) => `${n} iOS and Android apps`,
        contact: 'Email, GitHub, LinkedIn',
      },
      basedIn: 'Based in',
      local: 'local',
      scroll: 'Scroll ↓',
    },
    experience: {
      resume: 'Full résumé ↗',
      tools: 'Tools',
      // Internal work (Power BI production dashboard, Looker Studio dashboard, Dashboard de
      // Mantenimiento) is described here only, never linked. See CONTEXT.md.
      jobs: [
        {
          start: '2026',
          end: 'Now',
          role: 'AI Development Analyst',
          company: 'Financiera Atlas',
          summary:
            'I develop internal software and apply AI to work in finance, using agents, LLM APIs and models that run locally. I meet with business and technical teams to define requirements, show demos and agree on decisions. I work in small pull requests, with automated checks in GitHub Actions and end-to-end tests in Playwright.',
          tags: ['AI agents', 'Local LLMs', 'Python', 'TypeScript', 'Playwright', 'GitHub Actions'],
        },
        {
          start: '2025',
          end: '2026',
          role: 'Independent Data & AI Consultant',
          company: 'Freelance',
          summary:
            'Built a Python webhook integration that sends in-store CRM sales to the Meta Conversions API, giving a client with no prior setup its first digital attribution. It was in production within a week. Designed a serverless data platform on Google Cloud with BigQuery, Cloud Functions and Pub/Sub, with dbt models and executive dashboards on top.',
          tags: ['Python', 'GCP', 'BigQuery', 'Pub/Sub', 'dbt', 'Meta CAPI'],
        },
        {
          start: '2024',
          end: '2025',
          role: 'Lead Data Analyst',
          company: 'TortiRegias · Nyjisa · Chilokia',
          summary:
            'Built App Tarimas, a React app that generates Walmart pallet labels with scannable barcodes and cut an impractical manual task to about two minutes. Automated recurring reports and payroll receipts in Python, removing about two months of manual work a year. Led the data side of a group-wide ERP rollout, with traceability and quality controls from purchasing to accounting, and gave management its first live view of operations.',
          tags: ['Python', 'React', 'SQL', 'Streamlit', 'Power BI'],
        },
        {
          start: '2022',
          end: '2023',
          role: 'Undergraduate Researcher',
          company: 'UANL · Facultad de Ciencias Físico Matemáticas',
          summary:
            'Generated the training data for a machine-learning model that detects gravitational microlensing events. Derived the lensing model from first principles, simulated it in Fortran across a parameter sweep, and produced 223k labelled light curves.',
          tags: ['Machine learning', 'Python', 'Fortran'],
        },
      ],
    },
    work: {
      title: 'Websites & web apps',
      liveDemos: 'live demos',
      stepInside: 'Step inside →',
      set: {
        label: (n) => `TV: keys 1 to ${n} pick a channel, plus and minus flip through them`,
        channels: 'Channels',
        channelUp: 'Channel up',
        channelDown: 'Channel down',
        signal: 'Signal',
        liveNote: 'Live',
        tryNote: 'hover the screen to try it',
        previewNote: 'Preview · runs on its own site',
        tag: { live: 'Live', preview: 'Preview', tuning: 'Tuning in…' },
        credit: 'TV: “IBM PCjr 4863 Computer” by Freepoly.org, CC BY 4.0',
      },
      source: 'Source',
      index: 'Index',
      cols: { no: 'No.', project: 'Project', type: 'Type', stack: 'Stack', year: 'Year', link: 'Link' },
      stackLabel: 'Stack',
      // The TV's channels: the web apps, my own first, and last this site, whose channel plays a static twin of the page (never the page itself; stepping inside
      // it just takes you back to the top). `href` is where
      // the channel takes you (a same-site href also plays live on the screen); `preview`
      // picks its static screen in src/scripts/dashboards.ts.
      projects: [
        {
          slug: 'money-on-rails-budget',
          title: 'Money on Rails Budget',
          kind: 'Case study',
          year: '2026',
          summary:
            "The web side of my budgeting app, with everything that suits a big screen. You can type transactions straight into a register, import your bank's CSV, OFX or QFX files and match them against what's already there, reconcile an account, and see reports on spending, trends and net worth. It shares one engine with the iOS and Android app, so an edit on one shows on the other within a moment. Free for anyone to self-host. Try it on an invented household, no sign-in.",
          stack: ['React', 'TypeScript', 'Hono', 'Postgres'],
          href: '/demos/budget/',
          preview: 'budget',
        },
        {
          slug: 'money-on-rails',
          title: 'Money on Rails',
          kind: 'Case study',
          year: '2026',
          summary:
            "Money on Rails connects to YNAB and tells you what YNAB won't: an adherence rating for how closely you followed your plan, a plan-quality score for how well it's built (needs, wants and savings split, emergency fund, true expenses), and a chart of where each month's money went. A language model sorts your categories into needs, wants and savings, and the ones it isn't sure about go to a review queue. The invite-only 1.0 shipped in September 2026. Try it on an invented household, no sign-in.",
          stack: ['Next.js', 'TypeScript', 'YNAB API', 'Postgres', 'ECharts', 'OpenAI'],
          href: '/en/demos/money-on-rails/overview',
          preview: 'money',
        },
        {
          slug: 'tarimas',
          title: 'App Tarimas',
          kind: 'Case study',
          year: '2025',
          summary:
            'The pallet-labelling app I built for Walmart orders at a food-manufacturing group in Monterrey (tarima is Spanish for pallet). Capture the order, drag its boxes onto pallets, and it prints the logistics label for each one. It cut labelling to about two minutes. The demo uses sample products and is in Spanish, like the app.',
          stack: ['React', 'Ant Design', 'dnd-kit', 'Barcodes'],
          href: '/demos/tarimas/',
          preview: 'tarimas',
        },
        {
          slug: 'gsanchez-me',
          title: 'gsanchez.me',
          kind: 'Case study',
          year: '2026',
          summary:
            "How meta: you're already here, and this channel plays a static twin of the page. My portfolio, inspired by ASCII art and built with an eye for detail: live ASCII backgrounds after Andreas Gysin's play.core, my name in block letters, text that scrambles into place, and a palette sampled from Cyberfeminism Index. The work plays live on an IBM PCjr Color Display, curved glass and all: real dashboards and apps, not screenshots.",
          stack: ['Astro', 'TypeScript', 'SVG filters', 'Cloudflare Workers'],
          href: '/en/twin/',
          repo: profile.sourceUrl,
          preview: 'twin',
        },
      ],
    },
    apps: {
      title: 'iOS & Android apps',
      platforms: 'Runs on',
      signal: 'Demo',
      try: 'Live: click the phone to use it',
      hint: 'Click to use it',
      open: 'Open full size',
      web: 'Web version',
      projects: [
        {
          slug: 'powdr',
          title: 'Powdr',
          kind: 'Case study',
          year: '2026',
          summary:
            "I've logged my workouts for three years and trained for more than eight. I always wanted better support for calisthenics, but no calisthenics app also handled weights and progressive overload well. So I'm building Powdr, a native iOS and Android app for hybrid athletes who like both. You choose goals, such as a one-arm push-up or a heavier squat, and science-based algorithms build your week and work out every set. It reflects how I like to train, and you can set your own preferences, but science stays the main driver. Try it on an invented athlete.",
          stack: ['React Native', 'Expo', 'TypeScript', 'Postgres', 'Garmin Connect IQ'],
          href: '/demos/powdr/',
          platforms: 'iOS, Android, Garmin',
          features: [
            { title: 'Pick a goal', text: 'A move, a lift, a body, or keeping what you have. Powdr lays out the steps to get there and says honestly how long it takes.' },
            { title: 'It builds your week', text: 'Calisthenics and weights count the same, planned around the days you train. Hold a day and drag it to move it.' },
            { title: 'Every set counts', text: 'What you log decides your next set, and you can watch your strength change on each exercise.' },
          ],
          shot: '/apps/powdr.webp',
          tint: '#ff8f66',
        },
        {
          slug: 'money-on-rails-budget',
          title: 'Money on Rails Budget',
          kind: 'Case study',
          year: '2026',
          summary:
            "I've been a power user of budgeting apps for the past three years, and I always wanted a good open-source one I could host myself instead of paying for a subscription. So I made this one, with my own preferences in mind and a lot of attention to detail. It's a native envelope budgeting app for iOS and Android that stays in step with its web version. On iPhone you can tell Siri what you spent, or let it read a screenshot of your bank's list. It's free for anyone to self-host, and I hope you like it. Try it on an invented household, no sign-in.",
          stack: ['React Native', 'Expo', 'Swift', 'TypeScript', 'Hono', 'Postgres'],
          href: '/demos/budget-app/',
          platforms: 'iOS, Android, web',
          web: '/demos/budget/',
          features: [
            { title: 'Record it in seconds', text: 'Type the amount, pick the payee and save. One purchase can be split across several categories.' },
            { title: 'Every account in one place', text: 'Cash, cards and savings, in step with the web app: an edit on one shows on the other within a moment.' },
            { title: 'Find any purchase', text: 'Search by payee, category, memo or amount, and swipe a transaction to clear or delete it.' },
          ],
          shot: '/apps/budget.webp',
          tint: '#8fd6b4',
        },
      ],
    },
    twin: {
      title: 'gsanchez.me, the twin',
      note: 'Static twin · the real one ↗',
      here: (ch) => `CH ${ch} · Back at the top. You never left.`,
    },
    contact: {
      links: [
        { label: 'GitHub', href: 'https://github.com/PlayingArc', handle: '@PlayingArc' },
        { label: 'LinkedIn', href: 'https://www.linkedin.com/in/gerardo-s-4ab806105', handle: 'in/gerardo-s-4ab806105' },
        { label: 'Email', href: `mailto:${profile.email}`, handle: profile.email },
        { label: 'Résumé', href: profile.resumeUrl, handle: 'PDF' },
      ],
      builtWith: 'Designed and built by me · Astro on Cloudflare Workers · ASCII based on play.core',
      source: 'Source code',
      palette: 'Palette sampled from',
      backToTop: 'Back to top ↑',
    },
    notFound: {
      title: 'Not found',
      kicker: 'Error 404 · No signal',
      heading: 'This channel is off the air.',
      back: '← Back to gsanchez.me',
    },
  },

  es: {
    langName: 'Español',
    switchLabel: 'ES',
    skip: 'Saltar al contenido',
    nav: { about: 'Sobre mí', experience: 'Experiencia', work: 'Web', apps: 'Móvil', contact: 'Contacto' },
    header: { status: '(Abierto a ofertas de trabajo)', cta: 'Escríbeme →' },
    location: 'Ciudad de México',
    pitch:
      'Llevo la IA a las empresas y la hago funcionar: agentes, modelos locales y las plataformas que los rodean, con seguridad y cumplimiento desde el diseño.',
    statement: ['Hago que la IA', 'pase de juguete', 'a hacer', 'trabajo real', 'en el que', 'puedes confiar.'],
    about: [
      'Me dedico a la ingeniería de IA. Trabajo con agentes, con modelos de IA que corren localmente y con el software que los vuelve útiles para un negocio, desde los primeros requisitos hasta el producto terminado.',
      'Las finanzas le exigen mucho a la IA, y diseño para eso desde el principio: mantener los datos sensibles dentro de la empresa, limitar el acceso por rol, rastrear los resultados hasta su fuente y que una persona apruebe las decisiones importantes. Así una empresa puede aprobar un sistema y ponerlo a trabajar.',
      'He entregado plataformas de datos, automatizaciones y herramientas internas para empresas de comercio y manufactura. Mi propio producto, Money on Rails, usa IA para organizar el presupuesto de un hogar y muestra qué tanto sus gastos siguen el plan. Estudié Física en la UANL, donde simulé 223 mil curvas de luz para entrenar un clasificador de machine learning.',
    ],
    now: [
      ['Actualmente', 'Financiera Atlas'],
      ['Por mi cuenta', 'Money on Rails'],
      ['Ubicación', 'Ciudad de México'],
    ],
    hero: {
      portfolio: 'Portafolio',
      onThisPage: 'En esta página',
      notes: {
        about: 'Quién soy, con qué trabajo',
        experience: (roles, since) => `${roles} puestos, ${since}–hoy`,
        work: (n) => `${n} demos en vivo`,
        apps: (n) => `${n} apps para iOS y Android`,
        contact: 'Correo, GitHub, LinkedIn',
      },
      basedIn: 'Desde',
      local: 'hora local',
      scroll: 'Desliza ↓',
    },
    experience: {
      resume: 'CV completo ↗',
      tools: 'Herramientas',
      jobs: [
        {
          start: '2026',
          end: 'Hoy',
          role: 'Analista de Desarrollo IA',
          company: 'Financiera Atlas',
          summary:
            'Desarrollo software interno y aplico IA al trabajo en el sector financiero, con agentes, APIs de modelos de lenguaje y modelos que corren localmente. Me reúno con las áreas de negocio y tecnología para definir requisitos, mostrar demos y acordar decisiones. Trabajo en pull requests pequeños, con verificaciones automáticas en GitHub Actions y pruebas de extremo a extremo en Playwright.',
          tags: ['Agentes de IA', 'LLMs locales', 'Python', 'TypeScript', 'Playwright', 'GitHub Actions'],
        },
        {
          start: '2025',
          end: '2026',
          role: 'Consultor independiente de Datos e IA',
          company: 'Freelance',
          summary:
            'Desarrollé una integración por webhooks en Python que envía las ventas en tienda del CRM a la Meta Conversions API, con lo que un cliente que partía de cero tuvo su primera atribución digital. Quedó en producción en una semana. Diseñé una plataforma de datos serverless en Google Cloud con BigQuery, Cloud Functions y Pub/Sub, con modelos en dbt y dashboards ejecutivos.',
          tags: ['Python', 'GCP', 'BigQuery', 'Pub/Sub', 'dbt', 'Meta CAPI'],
        },
        {
          start: '2024',
          end: '2025',
          role: 'Lead Data Analyst',
          company: 'TortiRegias · Nyjisa · Chilokia',
          summary:
            'Desarrollé App Tarimas, una app en React que genera etiquetas de tarimas para Walmart con códigos de barras escaneables y redujo a unos dos minutos una tarea manual poco práctica. Automaticé en Python reportes recurrentes y recibos de nómina, lo que eliminó unos dos meses de trabajo manual al año. Dirigí la parte de datos de la implementación de un ERP en todo el grupo, con trazabilidad y controles de calidad desde compras hasta contabilidad, y le di a la dirección su primera vista en tiempo real de la operación.',
          tags: ['Python', 'React', 'SQL', 'Streamlit', 'Power BI'],
        },
        {
          start: '2022',
          end: '2023',
          role: 'Tesista de licenciatura',
          company: 'UANL · Facultad de Ciencias Físico Matemáticas',
          summary:
            'Generé los datos de entrenamiento para un modelo de machine learning que detecta eventos de microlente gravitacional. Derivé el modelo de la lente a partir de primeros principios, lo simulé en Fortran con un barrido de parámetros y produje 223 mil curvas de luz etiquetadas.',
          tags: ['Machine learning', 'Python', 'Fortran'],
        },
      ],
    },
    work: {
      title: 'Sitios y apps web',
      liveDemos: 'demos en vivo',
      stepInside: 'Entrar →',
      set: {
        label: (n) => `TV: las teclas del 1 al ${n} eligen un canal; más y menos cambian de canal`,
        channels: 'Canales',
        channelUp: 'Canal siguiente',
        channelDown: 'Canal anterior',
        signal: 'Señal',
        liveNote: 'En vivo',
        tryNote: 'pasa el cursor sobre la pantalla para probarla',
        previewNote: 'Vista previa · se abre en su propio sitio',
        tag: { live: 'En vivo', preview: 'Vista previa', tuning: 'Sintonizando…' },
        credit: 'TV: “IBM PCjr 4863 Computer” de Freepoly.org, CC BY 4.0',
      },
      source: 'Código',
      index: 'Índice',
      cols: { no: 'No.', project: 'Proyecto', type: 'Tipo', stack: 'Stack', year: 'Año', link: 'Enlace' },
      stackLabel: 'Stack',
      // Budget is English-only and App Tarimas Spanish-only, so both languages open the same build.
      projects: [
        {
          slug: 'money-on-rails-budget',
          title: 'Money on Rails Budget',
          kind: 'Caso de estudio',
          year: '2026',
          summary:
            'El lado web de mi app de presupuesto, con todo lo que conviene hacer en una pantalla grande. Puedes escribir movimientos directo en un registro, importar los archivos CSV, OFX o QFX de tu banco y compararlos con lo que ya está, conciliar una cuenta y ver reportes de gastos, tendencias y patrimonio neto. Comparte un mismo motor con la app para iOS y Android, así que un cambio en una aparece en la otra en un momento. Cualquiera puede alojarla gratis. Pruébala con un hogar inventado, sin iniciar sesión; la app está en inglés.',
          stack: ['React', 'TypeScript', 'Hono', 'Postgres'],
          href: '/demos/budget/',
          preview: 'budget',
        },
        {
          slug: 'money-on-rails',
          title: 'Money on Rails',
          kind: 'Caso de estudio',
          year: '2026',
          summary:
            'Money on Rails se conecta a YNAB y te dice lo que YNAB no: una calificación de apego (qué tanto seguiste tu plan), una de calidad del plan (qué tan bien está armado: reparto entre necesidades, gustos y ahorro, fondo de emergencia y gastos reales) y una gráfica de a dónde se fue el dinero de cada mes. Un modelo de lenguaje clasifica tus categorías en necesidades, gustos y ahorro, y las dudosas pasan a una lista de revisión. La versión 1.0, por invitación, salió en septiembre de 2026. Pruébala con un hogar inventado, sin iniciar sesión.',
          stack: ['Next.js', 'TypeScript', 'YNAB API', 'Postgres', 'ECharts', 'OpenAI'],
          href: '/es/demos/money-on-rails/overview',
          preview: 'money',
        },
        {
          slug: 'tarimas',
          title: 'App Tarimas',
          kind: 'Caso de estudio',
          year: '2025',
          summary:
            'La app para etiquetar las tarimas de los pedidos de Walmart que desarrollé en un grupo de manufactura de alimentos en Monterrey. Capturas el pedido, arrastras sus cajas a las tarimas y la app imprime la etiqueta logística de cada una. Redujo el etiquetado a unos dos minutos. La demo usa productos de ejemplo.',
          stack: ['React', 'Ant Design', 'dnd-kit', 'Códigos de barras'],
          href: '/demos/tarimas/',
          preview: 'tarimas',
        },
        {
          slug: 'gsanchez-me',
          title: 'gsanchez.me',
          kind: 'Caso de estudio',
          year: '2026',
          summary:
            'Muy meta: ya estás aquí, y este canal transmite un gemelo estático de la página. Mi portafolio, inspirado en el arte ASCII y cuidado al detalle: fondos ASCII en vivo a partir de play.core de Andreas Gysin, mi nombre en letras de bloque, texto que se descifra al aparecer y una paleta tomada de Cyberfeminism Index. Los proyectos corren en vivo en un IBM PCjr Color Display, con todo y su cristal curvo: dashboards y apps reales, no capturas de pantalla.',
          stack: ['Astro', 'TypeScript', 'Filtros SVG', 'Cloudflare Workers'],
          href: '/es/twin/',
          repo: profile.sourceUrl,
          preview: 'twin',
        },
      ],
    },
    apps: {
      title: 'Apps para iOS y Android',
      platforms: 'Para',
      signal: 'Demo',
      try: 'En vivo: haz clic en el teléfono',
      hint: 'Haz clic para usarla',
      open: 'Abrir en grande',
      web: 'Versión web',
      // Both are English-only.
      projects: [
        {
          slug: 'powdr',
          title: 'Powdr',
          kind: 'Caso de estudio',
          year: '2026',
          summary:
            "Llevo tres años registrando mis entrenamientos y más de ocho entrenando. Siempre quise mejor soporte para la calistenia, pero ninguna app de calistenia manejaba bien también las pesas y la sobrecarga progresiva. Por eso estoy haciendo Powdr, una app nativa para iOS y Android, para atletas híbridos a quienes les gustan las dos cosas. Eliges metas, como una lagartija a una mano o una sentadilla más pesada, y algoritmos con base científica arman tu semana y calculan cada serie. Refleja cómo me gusta entrenar y puedes ajustar tus propias preferencias, pero la ciencia sigue al mando. Pruébala con un atleta inventado; la app está en inglés.",
          stack: ['React Native', 'Expo', 'TypeScript', 'Postgres', 'Garmin Connect IQ'],
          href: '/demos/powdr/',
          platforms: 'iOS, Android, Garmin',
          features: [
            { title: 'Elige una meta', text: 'Un movimiento, un levantamiento, un físico o conservar lo que tienes. Powdr traza los pasos y te dice con honestidad cuánto tarda.' },
            { title: 'Arma tu semana', text: 'La calistenia y las pesas cuentan igual, planeadas según los días que entrenas. Mantén presionado un día y arrástralo para moverlo.' },
            { title: 'Cada serie cuenta', text: 'Lo que registras decide tu siguiente serie, y puedes ver cómo cambia tu fuerza en cada ejercicio.' },
          ],
          shot: '/apps/powdr.webp',
          tint: '#ff8f66',
        },
        {
          slug: 'money-on-rails-budget',
          title: 'Money on Rails Budget',
          kind: 'Caso de estudio',
          year: '2026',
          summary:
            "Llevo tres años usando a fondo apps de presupuesto, y siempre quise una buena, de código abierto, que pudiera alojar yo mismo en lugar de pagar una suscripción. Así que hice esta, pensada a mi gusto y con mucha atención al detalle. Es una app nativa de presupuesto por sobres para iOS y Android, siempre al día con su versión web. En el iPhone puedes decirle a Siri lo que gastaste o dejar que lea una captura de la lista de tu banco. Cualquiera puede alojarla gratis, y espero que te guste. Pruébala con un hogar inventado, sin iniciar sesión; la app está en inglés.",
          stack: ['React Native', 'Expo', 'Swift', 'TypeScript', 'Hono', 'Postgres'],
          href: '/demos/budget-app/',
          platforms: 'iOS, Android, web',
          web: '/demos/budget/',
          features: [
            { title: 'Regístralo en segundos', text: 'Escribe el monto, elige el comercio y guarda. Una compra se puede dividir entre varias categorías.' },
            { title: 'Todas tus cuentas juntas', text: 'Efectivo, tarjetas y ahorros, al día con la app web: un cambio en una aparece en la otra en un momento.' },
            { title: 'Encuentra cualquier compra', text: 'Busca por comercio, categoría, nota o monto, y desliza un movimiento para confirmarlo o borrarlo.' },
          ],
          shot: '/apps/budget.webp',
          tint: '#8fd6b4',
        },
      ],
    },
    twin: {
      title: 'gsanchez.me, el gemelo',
      note: 'Gemelo estático · ir al de verdad ↗',
      here: (ch) => `CH ${ch} · De vuelta arriba. Nunca te fuiste.`,
    },
    contact: {
      links: [
        { label: 'GitHub', href: 'https://github.com/PlayingArc', handle: '@PlayingArc' },
        { label: 'LinkedIn', href: 'https://www.linkedin.com/in/gerardo-s-4ab806105', handle: 'in/gerardo-s-4ab806105' },
        { label: 'Correo', href: `mailto:${profile.email}`, handle: profile.email },
        { label: 'CV', href: profile.resumeUrl, handle: 'PDF' },
      ],
      builtWith: 'Diseñado y hecho por mí · Astro sobre Cloudflare Workers · ASCII basado en play.core',
      source: 'Código fuente',
      palette: 'Paleta tomada de',
      backToTop: 'Volver arriba ↑',
    },
    notFound: {
      title: 'Página no encontrada',
      kicker: 'Error 404 · Sin señal',
      heading: 'Este canal salió del aire.',
      back: '← Volver a gsanchez.me',
    },
  },
};

export const site = (locale: Locale) => copy[locale];

// Product names a browser's page translation must leave alone ("Dinero sobre rieles"), so any
// element that is just one of them gets translate="no" (#59).
const names = ['Powdr', 'Money on Rails Budget', 'Money on Rails', 'App Tarimas', 'gsanchez.me'];
export const translate = (text: string) => (names.includes(text) ? 'no' : undefined);

// "n live demos" (hero note, Work header) counts the demos, not this site's own channel.
export const demoCount = (projects: Project[]) => projects.filter((p) => p.preview !== 'twin').length;

// The hero's "On this page" rows, shared by the hero and its static twin.
export const heroIndex = (locale: Locale) => {
  const t = copy[locale];
  const jobs = t.experience.jobs;
  return [
    ['01', t.nav.about, t.hero.notes.about, '#about'],
    ['02', t.nav.experience, t.hero.notes.experience(jobs.length, jobs.at(-1)?.start ?? ''), '#experience'],
    ['03', t.nav.work, t.hero.notes.work(demoCount(t.work.projects)), '#work'],
    ['04', t.nav.apps, t.hero.notes.apps(t.apps.projects.length), '#apps'],
    ['05', t.nav.contact, t.hero.notes.contact, '#contact'],
  ];
};
