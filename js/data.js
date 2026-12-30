/* ==========================================================================
   CENTRALIZED CONTENT & CONFIGURATION MODEL
   Edit personal details, skills, projects, timeline, and links in one place.
   No alternate personal name exposed publicly; exact contact values preserved.
   ========================================================================== */

window.ABPortfolio = window.ABPortfolio || {};

window.ABPortfolio.DATA = {
  config: {
    siteUrl: 'https://abhirambehera.netlify.app',
    name: 'Abhiram Behera',
    monogram: 'AB',
    organization: 'AYTIN',
    role: 'Founder of AYTIN',
    tagline: 'Developer, Technology Entrepreneur & Systems Builder',
    email: 'devloperabhiram@gmail.com',
    phone: '+91 6372545510',
    phoneHref: '+916372545510',
    location: 'Bargarh, Odisha, India',
    resumePath: 'assets/Abhiram_Behera_Resume.pdf',
    profileImage: 'assets/profile-cutout.png',
    // Auto-selects Netlify Function on netlify.app or Vercel API route (/api/contact) elsewhere
    contactEndpoint: (typeof window !== 'undefined' && /netlify\.app$/i.test(window.location.hostname))
      ? '/.netlify/functions/contact'
      : '/api/contact',
    languages: ['English', 'Hindi', 'Odia'],
    education: {
      current: 'Bachelor of Computer Applications (BCA) — Pursuing',
      currentInstitution: 'Vedic Degree College, Sambalpur',
      level: 'Higher Secondary (+2 Science — PCM with Information Technology)',
      institution: 'Panchayat Higher Secondary School, Bargarh',
      board: 'CHSE Odisha'
    },
    socials: [
      { id: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/abhiram-behera-a3273a422', icon: 'fab fa-linkedin-in' },
      { id: 'github', label: 'GitHub', href: 'https://github.com/devloperabhiram', icon: 'fab fa-github' },
      { id: 'instagram', label: 'Instagram', href: 'https://www.instagram.com/devloperabhiram', icon: 'fab fa-instagram' },
      { id: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/profile.php?id=61591886443872', icon: 'fab fa-facebook-f' },
      { id: 'x', label: 'X (Twitter)', href: 'https://x.com/devloperAbhiram', icon: 'fab fa-x-twitter' },
      { id: 'email', label: 'Email', href: 'mailto:devloperabhiram@gmail.com', icon: 'fas fa-envelope' }
    ]
  },

  nav: [
    { id: 'hero', label: 'Home' },
    { id: 'about', label: 'About' },
    { id: 'journey', label: 'Journey' },
    { id: 'skills', label: 'Skills' },
    { id: 'projects', label: 'Projects' },
    { id: 'services', label: 'Services' },
    { id: 'achievements', label: 'Recognition' },
    { id: 'contact', label: 'Contact' }
  ],

  heroRoles: [
    'Founder of AYTIN',
    'Full-Stack Software Engineer',
    'Systems & Engine Builder',
    'Workflow Automation Developer',
    'Technology Entrepreneur'
  ],

  heroTechPreview: [
    { name: 'React', icon: 'fab fa-react', color: '#61DAFB' },
    { name: 'Node.js', icon: 'fab fa-node-js', color: '#8CC84B' },
    { name: 'TypeScript', icon: 'fas fa-code', color: '#60A5FA' },
    { name: 'PostgreSQL', icon: 'fas fa-database', color: '#7DD3FC' },
    { name: 'Firebase', icon: 'fas fa-fire', color: '#FBBF24' },
    { name: 'Python', icon: 'fab fa-python', color: '#FACC15' },
    { name: 'Java', icon: 'fab fa-java', color: '#F97316' },
    { name: 'C / C++', icon: 'fas fa-microchip', color: '#93C5FD' },
    { name: 'Docker', icon: 'fab fa-docker', color: '#38BDF8' },
    { name: 'n8n', icon: 'fas fa-diagram-project', color: '#FB7185' }
  ],

  // Signature One-Way Animated Pipe & Staircase Journey (existing milestones preserved)
  journeyMilestones: [
    {
      step: '01',
      date: '2023 – 2025',
      title: 'Started Learning Programming',
      summary: 'Began building for the web with HTML, CSS, and Vanilla JavaScript—developing a deep appreciation for clean layout structure, responsive interfaces, and how software turns ideas into usable tools.',
      tags: ['HTML5', 'CSS3', 'JavaScript', 'Responsive Web'],
      icon: 'fas fa-seedling',
      phase: 'Foundations'
    },
    {
      step: '02',
      date: '2024 – 2025',
      title: 'Expanded into Full-Stack Development',
      summary: 'Moved beyond static pages into backend logic, databases, and structured application architecture using Python, PHP, MySQL, and SQL—building practical projects such as order management and data-driven web systems.',
      tags: ['Python', 'PHP', 'MySQL', 'REST APIs', 'DBMS'],
      icon: 'fas fa-layer-group',
      phase: 'Full-Stack'
    },
    {
      step: '03',
      date: '2025 – 2026',
      title: 'Automation & Emerging Tech Deep Dive',
      summary: 'Explored workflow automation with n8n alongside modern developer tooling, Google AI Studio, Gemini, and Claude workflows—learning how structured pipelines, API orchestration, and modern software reduce repetitive operational effort.',
      tags: ['n8n', 'Workflow Automation', 'API Orchestration', 'TypeScript'],
      icon: 'fas fa-diagram-project',
      phase: 'Automation'
    },
    {
      step: '04',
      date: '2026 – Present',
      title: 'Founded AYTIN',
      summary: 'Launched AYTIN as an independent technology venture focused on practical software development, web engineering, workflow automation, and digital strategy for startups and growing businesses.',
      tags: ['AYTIN', 'Founder', 'Product Engineering', 'Consulting'],
      icon: 'fas fa-rocket',
      phase: 'Entrepreneurship'
    },
    {
      step: '05',
      date: '2026 – Present',
      title: 'Student to Entrepreneur Program',
      summary: 'Selected among the Top 30 Students of Odisha at the prestigious Student to Entrepreneur Program in Infocity, Bhubaneswar—serving as Team Leader and District Representative for Bargarh.',
      tags: ['Top 30 Odisha', 'Infocity Bhubaneswar', 'Team Leader', 'Bargarh'],
      icon: 'fas fa-award',
      phase: 'Recognition'
    },
    {
      step: '06',
      date: 'Present',
      title: 'Pursuing BCA at Vedic Degree College',
      summary: 'Currently enrolled in the Bachelor of Computer Applications (BCA) program at Vedic Degree College, Sambalpur—continuing to deepen core computer science, programming, and software development foundations.',
      tags: ['BCA', 'Vedic Degree College', 'Sambalpur', 'Education'],
      icon: 'fas fa-graduation-cap',
      phase: 'Education'
    }
  ],

  // 6 Major Interactive 3D Flip Skill Categories (All percentages reset to 0%)
  skillCategories: [
    {
      id: 'languages',
      title: 'Programming Languages',
      subtitle: 'Core syntax, paradigms & typed application code',
      icon: 'fas fa-code',
      accent: '#2563EB',
      headlinePct: 0,
      headlineNote: 'Proficiency',
      frontTags: ['TypeScript', 'JavaScript', 'Python', 'Java', 'C / C++'],
      rainTokens: ['const', 'function', 'class', 'return', 'int*', 'async', 'await', '=>', 'struct', 'def', 'public', 'type', 'enum', 'let', '{}', '[]', ';', 'SQL', 'SELECT', '<?php'],
      skills: [
        { name: 'HTML5 / CSS3', pct: 0, status: '0%' },
        { name: 'JavaScript / TypeScript / TSX', pct: 0, status: '0%' },
        { name: 'Python', pct: 0, status: '0%' },
        { name: 'PHP', pct: 0, status: '0%' },
        { name: 'Java', pct: 0, status: '0%' },
        { name: 'C / C++', pct: 0, status: '0%' },
        { name: 'C#', pct: 0, status: '0%' },
        { name: 'SQL / JSON', pct: 0, status: '0%' }
      ]
    },
    {
      id: 'frontend',
      title: 'Frontend Development',
      subtitle: 'Interfaces, motion engineering & design systems',
      icon: 'fas fa-layer-group',
      accent: '#4F46E5',
      headlinePct: 0,
      headlineNote: 'Proficiency',
      frontTags: ['React', 'Next.js', 'Vite', 'Tailwind CSS', 'GSAP'],
      rainTokens: ['<div />', 'useState', 'useEffect', 'flex', 'grid', '@media', 'gsap.to', 'ease', 'clamp()', 'aria-', 'props', 'theme', 'svg', 'DOM', 'rem', 'blur()'],
      skills: [
        { name: 'Frontend Architecture', pct: 0, status: '0%' },
        { name: 'UI/UX Design & Hierarchy', pct: 0, status: '0%' },
        { name: 'Responsive Web Development', pct: 0, status: '0%' },
        { name: 'React & TSX', pct: 0, status: '0%' },
        { name: 'Tailwind CSS', pct: 0, status: '0%' },
        { name: 'Vite', pct: 0, status: '0%' },
        { name: 'Next.js', pct: 0, status: '0%' },
        { name: 'GSAP & Web Animations', pct: 0, status: '0%' }
      ]
    },
    {
      id: 'backend',
      title: 'Backend Development',
      subtitle: 'APIs, services, validation & server architecture',
      icon: 'fas fa-server',
      accent: '#0284C7',
      headlinePct: 0,
      headlineNote: 'Proficiency',
      frontTags: ['Node.js', 'Express.js', 'NestJS', 'REST APIs', 'PHP'],
      rainTokens: ['GET', 'POST', 'PUT', 'DELETE', '200 OK', 'req', 'res', 'next()', 'JSON', 'router', 'async', 'try{}', 'catch', 'ENV', 'CORS', 'HTTP'],
      skills: [
        { name: 'Backend Development', pct: 0, status: '0%' },
        { name: 'REST APIs & JSON Contracts', pct: 0, status: '0%' },
        { name: 'Node.js Runtime', pct: 0, status: '0%' },
        { name: 'Express.js', pct: 0, status: '0%' },
        { name: 'NestJS', pct: 0, status: '0%' },
        { name: 'PHP Server Scripting', pct: 0, status: '0%' },
        { name: 'Performance Optimization', pct: 0, status: '0%' }
      ]
    },
    {
      id: 'databases',
      title: 'Databases & Data Management',
      subtitle: 'Relational schemas, NoSQL & offline-first sync',
      icon: 'fas fa-database',
      accent: '#0F766E',
      headlinePct: 0,
      headlineNote: 'Proficiency',
      frontTags: ['PostgreSQL', 'MySQL', 'Firestore', 'RTDB', 'IndexedDB'],
      rainTokens: ['SELECT', 'JOIN', 'INDEX', 'WHERE', 'BEGIN', 'COMMIT', 'doc()', 'onSnapshot', 'ref()', 'IDB', 'tx', 'put()', 'key', 'FK', 'PK', 'ACID'],
      skills: [
        { name: 'MySQL / Relational Modeling', pct: 0, status: '0%' },
        { name: 'SQL & DBMS Principles', pct: 0, status: '0%' },
        { name: 'PostgreSQL', pct: 0, status: '0%' },
        { name: 'Cloud Firestore', pct: 0, status: '0%' },
        { name: 'Firebase Realtime Database', pct: 0, status: '0%' },
        { name: 'Firebase Storage & Data Connect', pct: 0, status: '0%' },
        { name: 'IndexedDB', pct: 0, status: '0%' },
        { name: 'Real-Time Sync Patterns', pct: 0, status: '0%' }
      ]
    },
    {
      id: 'systems',
      title: 'Systems & Native Engineering',
      subtitle: 'Systems fundamentals, modules & runtime concepts',
      icon: 'fas fa-microchip',
      accent: '#334155',
      headlinePct: 0,
      headlineNote: 'Proficiency',
      frontTags: ['Python', 'Java', 'C / C++', 'Modules', 'Memory'],
      rainTokens: ['#include', 'malloc', 'free', 'ptr', 'void*', 'class', 'struct', 'Module', 'init()', 'tick()', 'emit()', 'stdin', 'stdout', 'queue', 'lock', 'exec'],
      skills: [
        { name: 'Python Modular Scripting', pct: 0, status: '0%' },
        { name: 'Java Application Architecture', pct: 0, status: '0%' },
        { name: 'C / C++ Systems Fundamentals', pct: 0, status: '0%' },
        { name: 'Native Development Concepts', pct: 0, status: '0%' },
        { name: 'Module Interface Design', pct: 0, status: '0%' },
        { name: 'Memory & Resource Handling', pct: 0, status: '0%' }
      ]
    },
    {
      id: 'automation',
      title: 'Firebase, Automation & Tooling',
      subtitle: 'Firebase Console suite, workflows, containers & dev tools',
      icon: 'fas fa-fire',
      accent: '#6366F1',
      headlinePct: 0,
      headlineNote: 'Proficiency',
      frontTags: ['Firebase Console', 'Auth', 'Hosting', 'Docker', 'n8n'],
      rainTokens: ['FROM', 'COPY', 'RUN', 'auth()', 'doc()', 'rules', 'FCM', 'HTTPS', 'webhook', 'node', 'cron', 'env', 'deploy', 'build', 'push', 'json'],
      skills: [
        { name: 'Firebase Console & Security Rules', pct: 0, status: '0%' },
        { name: 'Firebase Auth, Hosting & App Hosting', pct: 0, status: '0%' },
        { name: 'Cloud Functions, Remote Config & FCM', pct: 0, status: '0%' },
        { name: 'Crashlytics, Analytics & App Check', pct: 0, status: '0%' },
        { name: 'Workflow Automation (n8n)', pct: 0, status: '0%' },
        { name: 'Docker & Compose', pct: 0, status: '0%' },
        { name: 'Netlify Deployment', pct: 0, status: '0%' }
      ]
    }
  ],

  // Verified Projects & Case Studies (Sourced strictly from existing resume PDF)
  projectFilters: [
    { id: 'all', label: 'All' },
    { id: 'web', label: 'Web Applications' },
    { id: 'business', label: 'Business Websites' },
    { id: 'saas', label: 'SaaS / Platforms' },
    { id: 'backend', label: 'Backend Systems' }
  ],

  projects: [
    {
      id: 'ivnaas',
      title: 'IVNAAS',
      subtitle: 'Intelligent Virtual Network for Advanced Academic Systems',
      categories: ['web', 'saas'],
      status: 'In Development',
      statusTone: 'info',
      source: 'Resume PDF',
      icon: 'fas fa-graduation-cap',
      accent: 'linear-gradient(135deg, #EFF6FF 0%, #E0E7FF 100%)',
      iconColor: '#2563EB',
      summary: 'An education platform concept and ongoing build focused on digital learning, academic management, and structured learning workflows.',
      problem: 'Students and academic teams often juggle fragmented notes, schedules, and learning resources across disconnected tools.',
      role: 'Founder, System Architect & Lead Developer',
      features: [
        'Digital learning workspace layout',
        'Academic management concepts & structured modules',
        'TypeScript-ready frontend architecture',
        'Planned database-backed persistence layer'
      ],
      stack: ['HTML5', 'CSS3', 'JavaScript', 'TypeScript', 'Database Technologies'],
      architecture: {
        frontend: 'Modular web UI with typed TypeScript modules',
        backend: 'Structured API design (evolving)',
        database: 'Relational / document hybrid evaluation'
      },
      learnings: 'Designing multi-role academic workflows early saves costly schema refactors later.',
      links: []
    },
    {
      id: 'soms',
      title: 'SOMS',
      subtitle: 'Smart Order Management System',
      categories: ['web', 'backend'],
      status: 'Built Project',
      statusTone: 'success',
      source: 'Resume PDF',
      icon: 'fas fa-utensils',
      accent: 'linear-gradient(135deg, #ECFDF5 0%, #E0F2FE 100%)',
      iconColor: '#059669',
      summary: 'Full-stack web application designed for restaurant order handling, customer interaction flow, and day-to-day operational workflow management.',
      problem: 'Manual order tracking creates friction between customer requests, kitchen updates, and order history.',
      role: 'Full-Stack Developer',
      features: [
        'Responsive ordering & management interface',
        'Structured PHP backend request handling',
        'MySQL relational storage for orders & menus',
        'Workflow-first layout for fast operations'
      ],
      stack: ['HTML5', 'CSS3', 'JavaScript', 'PHP', 'MySQL'],
      architecture: {
        frontend: 'Responsive HTML/CSS/Vanilla JS views',
        backend: 'PHP server-side handlers & form validation',
        database: 'MySQL relational schema'
      },
      learnings: 'Clear order-state transitions and indexed SQL queries keep operational dashboards dependable.',
      links: []
    },
    {
      id: 'vastukabch',
      title: 'VastuKabch Website',
      subtitle: 'Professional Business Website',
      categories: ['business', 'web'],
      status: 'Built Project',
      statusTone: 'success',
      source: 'Resume PDF',
      icon: 'fas fa-building',
      accent: 'linear-gradient(135deg, #F8FAFC 0%, #E0E7FF 100%)',
      iconColor: '#4F46E5',
      summary: 'Responsive business website focused on clean visual hierarchy, brand clarity, smooth layout responsiveness, and fast user experience.',
      problem: 'Establishing a credible, mobile-friendly web presence with clear service communication and effortless navigation.',
      role: 'Web Developer & UI/UX Designer',
      features: [
        'Responsive desktop, tablet & mobile layouts',
        'Structured business information architecture',
        'Performance-conscious asset handling',
        'Modern visual polish & accessible typography'
      ],
      stack: ['HTML5', 'CSS3', 'JavaScript', 'Responsive UI'],
      architecture: {
        frontend: 'Semantic responsive web layout',
        backend: 'Static delivery (no unnecessary server overhead)',
        database: 'N/A — content-first static website'
      },
      learnings: 'Strong spacing, typographic restraint, and clear CTAs outperform heavy decorative effects.',
      links: []
    },
    {
      id: 'pocket-ai',
      title: 'Pocket AI (Offline Mobile Utility)',
      subtitle: 'Offline-Accessible Utility App',
      categories: ['web'],
      status: 'Resume Project',
      statusTone: 'neutral',
      source: 'Resume PDF',
      icon: 'fas fa-mobile-screen-button',
      accent: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)',
      iconColor: '#334155',
      summary: 'Documented in my existing resume as an offline-focused mobile productivity application. Listed factually here without chatbot promotion.',
      problem: 'Accessing helpful utility functionality even when network connectivity is limited or unavailable.',
      role: 'Developer',
      features: [
        'Offline-first mobile accessibility focus',
        'Productivity-oriented utility workflows',
        'Store listing URL pending verification'
      ],
      stack: ['Mobile App', 'Offline-First UX'],
      architecture: {
        frontend: 'Mobile application interface',
        backend: 'Offline local execution focus',
        database: 'Local device storage'
      },
      learnings: 'Designing for intermittent or zero connectivity forces clean local-state handling.',
      links: []
    }
  ],

  // Capabilities / Services (AI Chatbot Development & hype removed)
  services: [
    { icon: 'fas fa-laptop-code', title: 'Full-Stack Web Development', desc: 'Responsive, accessible web applications built with clean component structure, modern frontend tooling, and reliable backend integration.' },
    { icon: 'fas fa-gears', title: 'Custom Software Development', desc: 'Purpose-built software tools tailored around real operational needs, clear data models, and maintainable code architecture.' },
    { icon: 'fas fa-server', title: 'Backend & API Engineering', desc: 'Structured REST APIs, JSON contracts, validation pipelines, error handling, and clean integration boundaries with Node.js, Express, NestJS, or PHP.' },
    { icon: 'fas fa-database', title: 'Database Design & Management', desc: 'Relational schema design (PostgreSQL, MySQL), Firestore document modeling, IndexedDB offline storage, and sensible sync boundaries.' },
    { icon: 'fas fa-diagram-project', title: 'Workflow Automation (n8n)', desc: 'Practical node-based workflows connecting webhooks, APIs, validation steps, storage, and notifications to reduce manual effort.' },
    { icon: 'fas fa-wand-magic-sparkles', title: 'UI/UX Design & Systems', desc: 'Calm, high-clarity interfaces anchored by consistent design tokens, responsive grids, thoughtful motion, and strong readability.' },
    { icon: 'fas fa-gauge-high', title: 'Performance Optimization', desc: 'Lean asset loading, clean layout stability, efficient DOM work, and accessible cross-device polish across desktop and mobile.' },
    { icon: 'fas fa-compass', title: 'Technology & Startup Consulting', desc: 'Practical technical direction, MVP scoping, stack selection, and digital strategy rooted in founder experience with AYTIN.' }
  ],

  // Verified Achievements & Recognition
  achievements: [
    { badge: 'Founder', icon: 'fas fa-rocket', title: 'Founder of AYTIN', desc: 'Established AYTIN (2026) as an independent venture delivering software engineering, web solutions, workflow automation, and practical technology consulting.' },
    { badge: 'Odisha', icon: 'fas fa-award', title: 'Top 30 Students in Odisha', desc: 'Selected among the Top 30 students across Odisha for the prestigious Student to Entrepreneur Program held at Infocity, Bhubaneswar.' },
    { badge: 'Leadership', icon: 'fas fa-users', title: 'Team Leader & District Representative', desc: 'Representing Bargarh district as a Team Leader in the Student to Entrepreneur Program, focused on problem-solving, collaboration, and execution.' },
    { badge: 'Venture', icon: 'fas fa-briefcase', title: 'Technology Entrepreneur', desc: 'Building practical digital products and helping emerging businesses adopt maintainable modern software stacks.' },
    { badge: 'Engineering', icon: 'fas fa-code', title: 'Full-Stack Developer', desc: 'Developing responsive web applications, backend APIs, database schemas, and workflow automations.' },
    { badge: 'Education', icon: 'fas fa-graduation-cap', title: 'BCA — Vedic Degree College', desc: 'Currently pursuing Bachelor of Computer Applications (BCA) at Vedic Degree College, Sambalpur. Previously completed +2 Science (PCM with IT) under CHSE Odisha.' }
  ]
};
