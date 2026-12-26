/* ==========================================================================
   AI Career Copilot — Application Logic
   Features: Gemini API (Server Proxy + Local Fallback), PDF.js Parsing,
   Prompt Engineering Studio & Versioning, History, EN/HI Multi-language,
   jsPDF Export, Dark Mode & Brand Themes.
   ========================================================================== */

const STORAGE_KEYS = {
  API_KEY: 'acc_gemini_api_key',
  THEME: 'acc_theme',
  BRAND: 'acc_brand',
  BRAND_NAME: 'acc_brand_name',
  OWNER_NAME: 'acc_owner_name',
  LANGUAGE: 'acc_language',
  MODEL: 'acc_model',
  PERSONA: 'acc_persona',
  PROMPT_PARTS: 'acc_prompt_parts',
  PROMPT_VERSIONS: 'acc_prompt_versions',
  HISTORY: 'acc_analysis_history'
};

const DEFAULT_FORMAT_SCHEMA = `Return ONLY a valid JSON object (no markdown fences or extra commentary) with these exact fields:
{
  "ats_score": <integer 0-100>,
  "role_title": "<detected job title from JD>",
  "seniority_match": "<e.g., Strong Mid-Level Fit / Under-qualified / Over-qualified>",
  "estimated_salary_band": "<realistic market band for this role & location/currency if evident, e.g., $120k-$150k or ₹12L-₹18L>",
  "sub_scores": {
    "keyword_match": <integer 0-100>,
    "experience_fit": <integer 0-100>,
    "impact_metrics": <integer 0-100>,
    "clarity_formatting": <integer 0-100>
  },
  "summary": "<2-3 sentence overall assessment, specific and data-backed>",
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>", "<strength 4>"],
  "missing_keywords": ["<exact keyword from JD missing in resume 1>", "<keyword 2>", "<keyword 3>", "<keyword 4>", "<keyword 5>"],
  "matched_skills": ["<matched skill 1>", "<matched skill 2>", "<matched skill 3>", "<matched skill 4>"],
  "skill_gaps": ["<gap 1>", "<gap 2>", "<gap 3>"],
  "improvements": ["<actionable improvement 1>", "<actionable improvement 2>", "<actionable improvement 3>"],
  "bullet_rewrites": [
    {
      "before": "<weak or generic bullet/line from resume>",
      "after": "<quantified, ATS-optimized rewrite tailored to JD>",
      "reason": "<brief 1-sentence reason why this improves ATS & recruiter impact>"
    }
  ]
}`;

const PROMPT_PRESETS = {
  general: {
    label: 'General Career Coach & ATS Specialist',
    role: 'You are an expert career coach and ATS (Applicant Tracking System) specialist with 10+ years of experience helping professionals land interviews at top companies.',
    task: 'Analyze the provided resume against the target job description. Evaluate keyword alignment, quantified achievements, seniority fit, skill gaps, and provide concrete bullet-point rewrites.',
    rules: '- Be SPECIFIC and DATA-BACKED. Reference numbers, years, and exact skills from the resume.\n- Focus on ACTIONABLE edits, never generic advice.\n- missing_keywords MUST be real terms present in the JD that are absent from the resume.\n- Provide 2-3 high-impact bullet_rewrites using the XYZ formula (Accomplished X as measured by Y, by doing Z).\n- Keep each strength and improvement concise (1-2 sentences max).'
  },
  tech: {
    label: 'FAANG / Tech Industry Specialist',
    role: 'You are a senior staff software engineer and technical hiring committee member at a FAANG company reviewing resumes for engineering roles.',
    task: 'Evaluate technical depth, system design ownership, production scale metrics, programming languages, architecture choices, and engineering rigor against the job description.',
    rules: '- Scrutinize system scale, latency/throughput improvements, reliability, and ownership.\n- Flag vague claims like "worked on backend" without tech stack or scale numbers.\n- Prioritize missing technical keywords (frameworks, cloud, CI/CD, distributed systems, testing).\n- Rewrite bullets to emphasize measurable engineering impact and architectural decisions.\n- Be strict, objective, and realistic in ATS scoring.'
  },
  fresher: {
    label: 'Fresh Graduate & Campus Advisor',
    role: 'You are a university campus recruiter who has hired 500+ interns and new-graduate engineers across startups and global tech firms.',
    task: 'Assess the candidate based on internships, academic/personal projects, technical fundamentals, hackathons, coursework, and growth potential relative to the entry-level/intern JD.',
    rules: '- Highlight strong projects, GitHub/deployment proof, and relevant coursework.\n- Be encouraging yet honest about missing foundational skills or weak project descriptions.\n- Suggest how to reframe academic projects into production-style impact statements.\n- Identify concrete entry-level keywords from the JD that should be added cleanly.'
  },
  changer: {
    label: 'Career Transition Guide',
    role: 'You are an executive career transition coach specializing in helping professionals pivot into new roles and industries.',
    task: 'Identify transferable skills, domain bridges, learning agility, and reframing opportunities that connect the candidate’s prior background to the target job description.',
    rules: '- Highlight hidden transferable strengths (leadership, analytics, stakeholder management, domain knowledge).\n- Clearly call out hard-skill gaps that require upskilling or portfolio proof.\n- Rewrite past-industry bullets using the target industry’s vocabulary.\n- Keep tone constructive, strategic, and grounded in ATS reality.'
  }
};

const SAMPLE_DATA = {
  swe: {
    label: 'Stripe — Full-Stack Engineer',
    resume: `Aarav Mehta
aarav.mehta@email.com | github.com/aaravm | Bengaluru, India

SUMMARY
Full-Stack Software Engineer with 3 years of experience building customer-facing web applications and REST APIs using React, Node.js, and PostgreSQL.

EXPERIENCE
Software Engineer — FinFlow Labs (Jul 2023 – Present)
• Built merchant onboarding dashboard in React and TypeScript used by 12,000+ SMBs.
• Developed payment webhook handlers in Node.js and Express, reducing failed sync retries by 32%.
• Optimized slow PostgreSQL queries with composite indexes, cutting API p95 latency from 620ms to 180ms.
• Collaborated with product managers and QA to ship bi-weekly releases.

Junior Developer — CloudNest Systems (Jun 2022 – Jun 2023)
• Created internal admin tools using JavaScript, React, and Tailwind CSS.
• Implemented JWT authentication and role-based access control for 40+ internal users.
• Maintained Docker containers for local development environments.

PROJECTS
LedgerSync — Open-source double-entry bookkeeping microservice built with Node.js, PostgreSQL, and Redis.

EDUCATION
B.Tech in Computer Science — NIT Surathkat (2022) | CGPA: 8.6/10

SKILLS
JavaScript, TypeScript, React, Node.js, Express, PostgreSQL, Redis, Docker, Git, HTML, CSS`,
    jobDesc: `Role: Mid-Level Full-Stack Software Engineer (Payments Platform)
Location: Bengaluru / Hybrid

About the Role:
We are looking for a Full-Stack Software Engineer with 2-4 years of experience to build resilient payment checkout flows, merchant analytics, and high-throughput APIs.

Required Qualifications:
• 2+ years of production experience with TypeScript, React, and Node.js (or Python/Go).
• Strong experience designing RESTful and GraphQL APIs with idempotency and rate limiting.
• Hands-on expertise with PostgreSQL performance tuning and Redis caching.
• Experience with automated testing (Jest, Playwright, or Cypress) and CI/CD pipelines (GitHub Actions).
• Familiarity with AWS (ECS, RDS, SQS) and observability tools (Datadog, OpenTelemetry).

Preferred:
• Experience in fintech, payment gateways, or distributed systems.
• Strong focus on accessibility (WCAG), web performance, and end-to-end reliability.`
  },
  aiml: {
    label: 'ApnoAI — AI/ML Engineering Intern',
    resume: `Priya Sharma
priya.sharma@email.com | linkedin.com/in/priyasharma | Pune, India

EDUCATION
B.E. in Artificial Intelligence & Data Science (2023 – 2027) | CGPA: 8.9/10

SKILLS
Python, Pandas, NumPy, Scikit-learn, SQL, HTML, CSS, JavaScript, Git, Jupyter Notebook

PROJECTS
Customer Churn Predictor
• Cleaned a 7,000-row telecom dataset using Pandas and trained Logistic Regression and Random Forest models achieving 82% accuracy.
• Visualized feature importance using Matplotlib and Seaborn.

News Sentiment Classifier
• Built a TF-IDF + Naive Bayes classifier on 10,000 headlines to tag positive/negative sentiment.

EXPERIENCE
Data Science Trainee — Campus Analytics Club (Jan 2025 – Present)
• Conducted weekly Python and Pandas workshops for 60+ sophomore students.
• Organized a 24-hour Kaggle-style college datathon.`,
    jobDesc: `Role: AI / ML Engineering Intern
About the Role:
Join our applied AI team to build LLM-powered career & productivity products, evaluate model outputs, and ship production web prototypes.

Requirements:
• Solid foundation in Python, Pandas, and ML model evaluation (precision, recall, F1, cross-validation).
• Experience integrating LLM APIs (Google Gemini API or OpenAI API) with structured JSON outputs.
• Understanding of prompt engineering frameworks (system prompts, few-shot prompting, evaluation).
• Ability to build and deploy interactive web prototypes using HTML/CSS/JavaScript, Git/GitHub, and Vercel.
• Bonus: Experience with RAG, vector databases, or PDF text extraction.`,
  },
  analyst: {
    label: 'Razorpay — Product & Data Analyst',
    resume: `Rohan Kulkarni
rohan.k@email.com | Mumbai, India

EXPERIENCE
Business Analyst Intern — RetailPulse (6 months)
• Analyzed daily sales data across 150 stores using Excel and SQL.
• Built weekly management reports tracking revenue and inventory turnover.
• Helped marketing team segment repeat customers, lifting email campaign CTR by 14%.

SKILLS
SQL, Microsoft Excel, Python (Pandas), Power BI, Google Sheets, Statistics

EDUCATION
B.Com (Honours) + Minor in Data Analytics — Mumbai University (2025)`,
    jobDesc: `Role: Product & Growth Data Analyst
Responsibilities:
• Partner with Product Managers to define funnel metrics, retention cohorts, and A/B test experiments.
• Write complex SQL queries (window functions, CTEs) and build self-serve dashboards in Looker or Tableau.
• Analyze user drop-off across onboarding and checkout flows to uncover conversion opportunities.

Requirements:
• 1-3 years experience in product analytics, SQL, and BI visualization (Tableau / Looker / Power BI).
• Strong grasp of A/B testing, statistical significance, cohort analysis, and funnel diagnostics.
• Experience with Python/R for exploratory analysis and Amplitude/Mixpanel event tracking.`
  }
};

const UI_TEXT = {
  en: {
    brandSub: 'Resume Intelligence Studio',
    btnPromptStudio: 'Prompt Studio',
    btnHistory: 'History',
    heroTitle: 'NO FLUFF. PURE ATS SIGNAL.',
    heroDesc: 'FORM FOLLOWS FUNCTION // UPLOAD A PDF OR PASTE YOUR RESUME, SELECT A RECRUITER PERSONA, AND RECEIVE STRUCTURED ATS SCORING, SKILL GAPS & BULLET REWRITES.',
    btnLoadSample: 'LOAD SAMPLE RESUME & JD',
    btnClear: 'CLEAR',
    resumeHeading: 'Your Resume',
    btnUploadPdf: 'Upload PDF / TXT',
    dropzoneHint: 'Drag & drop a PDF/TXT resume here, or click to browse — parsed privately in your browser',
    jdHeading: 'Target Job Description',
    optLoadPreset: 'Sample Roles...',
    labelRoleTag: 'Target label (optional):',
    labelPersona: 'AI Persona',
    labelModel: 'Gemini Model',
    labelOutputLang: 'Report Language',
    btnAnalyze: 'SUBMIT // ANALYZE RESUME',
    emptyTitle: 'READY FOR YOUR FIRST ATS & CAREER AUDIT',
    emptyDesc: 'Your analysis generates 5 core diagnostics plus deep skill-gap mapping, bullet rewrites, and structured JSON output you can export as PDF or save to history.',
    loadingTitle: 'Analyzing resume against job requirements...',
    loadingSub: 'Evaluating ATS alignment, extracting missing keywords, and generating rewrites.',
    secAtsScore: 'ATS Match Evaluation',
    subKeyword: 'Keyword Match',
    subExperience: 'Experience Fit',
    subImpact: 'Impact & Metrics',
    subClarity: 'Clarity & Structure',
    btnExportPdf: 'Export PDF',
    btnCopyReport: 'Copy Report',
    secSummary: 'AI Executive Summary',
    secKeywords: 'Missing Keywords',
    btnCopyAll: 'Copy all',
    keywordsHint: 'Click any keyword to copy it. Integrate relevant terms naturally into your bullets or skills section.',
    secStrengths: 'What Your Resume Does Well',
    secImprovements: 'Recommended Improvements',
    tabSkillGap: 'Skill Gap Matrix',
    tabRewrites: 'Bullet Rewriter',
    tabJson: 'Structured JSON Inspector',
    matchedSkills: 'Matched Skills',
    skillGaps: 'Skill Gaps to Address',
    historyTitle: 'Analysis History'
  },
  hi: {
    brandSub: 'रेज़्यूमे इंटेलिजेंस स्टूडियो',
    btnPromptStudio: 'प्रॉम्प्ट स्टूडियो',
    btnHistory: 'इतिहास',
    heroTitle: 'सटीक ATS स्कोर और विश्लेषण के साथ अपने रेज़्यूमे का मूल्यांकन करें',
    heroDesc: 'PDF अपलोड करें या रेज़्यूमे पेस्ट करें, प्रॉम्प्ट स्टूडियो से रिक्रूटर पर्सोना चुनें, और स्कोर, मिसिंग कीवर्ड्स, स्किल गैप व बुलेट रीराइट प्राप्त करें।',
    btnLoadSample: 'सैंपल रेज़्यूमे और JD लोड करें',
    btnClear: 'साफ़ करें',
    resumeHeading: 'आपका रेज़्यूमे',
    btnUploadPdf: 'PDF / TXT अपलोड करें',
    dropzoneHint: 'PDF या TXT रेज़्यूमे यहाँ ड्रॉप करें या चुनें — ब्राउज़र में सुरक्षित रूप से पढ़ा जाएगा',
    jdHeading: 'जॉब डिस्क्रिप्शन (JD)',
    optLoadPreset: 'सैंपल रोल चुनें...',
    labelRoleTag: 'रोल लेबल (वैकल्पिक):',
    labelPersona: 'AI पर्सोना',
    labelModel: 'Gemini मॉडल',
    labelOutputLang: 'रिपोर्ट भाषा',
    btnAnalyze: 'रेज़्यूमे का विश्लेषण करें',
    emptyTitle: 'आपके पहले ATS और करियर मूल्यांकन के लिए तैयार',
    emptyDesc: 'यह विश्लेषण 5 मुख्य सेक्शन के साथ स्किल-गैप मैट्रिक्स, बुलेट रीराइट और JSON आउटपुट देता है जिसे आप PDF में एक्सपोर्ट कर सकते हैं।',
    loadingTitle: 'जॉब की ज़रूरतों के अनुसार रेज़्यूमे का विश्लेषण हो रहा है...',
    loadingSub: 'ATS मिलान, मिसिंग कीवर्ड्स और सुधार सुझाव तैयार किए जा रहे हैं।',
    secAtsScore: 'ATS मैच मूल्यांकन',
    subKeyword: 'कीवर्ड मिलान',
    subExperience: 'अनुभव फिट',
    subImpact: 'प्रभाव और आँकड़े',
    subClarity: 'स्पष्टता और संरचना',
    btnExportPdf: 'PDF डाउनलोड करें',
    btnCopyReport: 'रिपोर्ट कॉपी करें',
    secSummary: 'AI कार्यकारी सारांश',
    secKeywords: 'गायब कीवर्ड्स (Missing Keywords)',
    btnCopyAll: 'सभी कॉपी करें',
    keywordsHint: 'कॉपी करने के लिए किसी भी कीवर्ड पर क्लिक करें और उन्हें अपने रेज़्यूमे में स्वाभाविक रूप से शामिल करें।',
    secStrengths: 'आपके रेज़्यूमे की मज़बूत बातें',
    secImprovements: 'सुधार के सुझाव',
    tabSkillGap: 'स्किल गैप मैट्रिक्स',
    tabRewrites: 'बुलेट रीराइटर',
    tabJson: 'JSON आउटपुट इंस्पेक्टर',
    matchedSkills: 'मिलान किए गए कौशल',
    skillGaps: 'सुधारने योग्य कौशल (Skill Gaps)',
    historyTitle: 'विश्लेषण इतिहास'
  }
};

// Application State
const state = {
  hasServerKey: false,
  serverAvailable: false,
  language: 'en',
  reportLanguage: 'en',
  activePersona: 'general',
  currentAnalysis: null,
  currentMeta: null,
  translationCache: {},
  history: [],
  promptVersions: [],
  isAnalyzing: false,
  isTranslating: false,
  lenis: null
};

// Utility: Safe HTML escaping
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.remove('show'), 2600);
}

// Initialization
document.addEventListener('DOMContentLoaded', () => {
  initPdfWorker();
  loadPreferences();
  loadPromptParts();
  loadPromptVersions();
  loadHistory();
  setupDropzone();
  updateTextStats();
  checkConnectionHealth();
  initMotionEngine();
});

function initMotionEngine() {
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Lenis Smooth Scroll
  if (!prefersReduced && typeof window.Lenis === 'function') {
    state.lenis = new window.Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true
    });
  }

  // GSAP + ScrollTrigger
  if (typeof window.gsap === 'undefined') {
    if (state.lenis) {
      const raf = (time) => {
        state.lenis.raf(time);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);
    }
    return;
  }

  const gsap = window.gsap;
  if (window.ScrollTrigger) {
    gsap.registerPlugin(window.ScrollTrigger);
  }

  if (state.lenis) {
    if (window.ScrollTrigger) {
      state.lenis.on('scroll', window.ScrollTrigger.update);
    }
    gsap.ticker.add((time) => {
      state.lenis.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);
  }

  if (prefersReduced) return;

  // Crisp Neo-Brutalist entrance sequence
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.from('.gsap-hero-poster', { y: 22, opacity: 0, duration: 0.42, clearProps: 'transform,opacity' })
    .from('.gsap-hero-actions .btn-brutal', { y: 12, opacity: 0, duration: 0.3, stagger: 0.06, clearProps: 'transform,opacity' }, '-=0.2')
    .from('.gsap-reveal-card', { y: 18, opacity: 0, duration: 0.36, stagger: 0.08, clearProps: 'transform,opacity' }, '-=0.18');

  if (window.ScrollTrigger) {
    gsap.utils.toArray('.gsap-scroll-reveal').forEach((el) => {
      gsap.from(el, {
        y: 20,
        opacity: 0,
        duration: 0.38,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: el,
          start: 'top 92%',
          once: true
        }
      });
    });
  }
}

function initPdfWorker() {
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
}

function loadPreferences() {
  const theme = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
  applyTheme(theme);

  const brand = localStorage.getItem(STORAGE_KEYS.BRAND) || 'editorial';
  setBrandTheme(brand, false);

  const brandName = localStorage.getItem(STORAGE_KEYS.BRAND_NAME) || 'AI Career Copilot';
  const ownerName = localStorage.getItem(STORAGE_KEYS.OWNER_NAME) || 'Hemant Gupta';
  document.getElementById('brandTitle').textContent = brandName;
  document.getElementById('footerOwnerName').textContent = ownerName;
  document.getElementById('customBrandName').value = brandName;
  document.getElementById('customOwnerName').value = ownerName;

  const validModels = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];
  const savedModel = localStorage.getItem(STORAGE_KEYS.MODEL);
  const model = validModels.includes(savedModel) ? savedModel : 'gemini-3.5-flash';
  document.getElementById('modelSelect').value = model;
  localStorage.setItem(STORAGE_KEYS.MODEL, model);

  const persona = localStorage.getItem(STORAGE_KEYS.PERSONA) || 'general';
  state.activePersona = persona;
  document.getElementById('personaSelect').value = persona;

  const lang = localStorage.getItem(STORAGE_KEYS.LANGUAGE) || 'en';
  setLanguage(lang, false);

  const savedKey = localStorage.getItem(STORAGE_KEYS.API_KEY) || '';
  document.getElementById('localApiKeyInput').value = savedKey;
}

function savePreferences() {
  localStorage.setItem(STORAGE_KEYS.MODEL, document.getElementById('modelSelect').value);
  localStorage.setItem(STORAGE_KEYS.PERSONA, document.getElementById('personaSelect').value);
}

// Theme & Brand
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(STORAGE_KEYS.THEME, theme);
  const sun = document.getElementById('themeIconSun');
  const moon = document.getElementById('themeIconMoon');
  if (sun && moon) {
    sun.style.display = theme === 'dark' ? 'block' : 'none';
    moon.style.display = theme === 'dark' ? 'none' : 'block';
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

function setBrandTheme(brand, notify = true) {
  document.documentElement.setAttribute('data-brand', brand);
  localStorage.setItem(STORAGE_KEYS.BRAND, brand);
  document.querySelectorAll('.palette-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.brandOpt === brand);
  });
  if (notify) showToast('Brand palette updated');
}

function saveBrandSettings() {
  const name = document.getElementById('customBrandName').value.trim() || 'AI Career Copilot';
  const owner = document.getElementById('customOwnerName').value.trim() || 'Hemant Gupta';
  localStorage.setItem(STORAGE_KEYS.BRAND_NAME, name);
  localStorage.setItem(STORAGE_KEYS.OWNER_NAME, owner);
  document.getElementById('brandTitle').textContent = name;
  document.getElementById('footerOwnerName').textContent = owner;
  document.title = `${name} — Resume Intelligence Studio`;
  showToast('Brand settings saved');
}

// Multi-language (EN / HI)
function setLanguage(lang, notify = false, autoTranslate = false) {
  state.language = lang === 'hi' ? 'hi' : 'en';
  localStorage.setItem(STORAGE_KEYS.LANGUAGE, state.language);

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === state.language);
  });
  const langSelect = document.getElementById('outputLangSelect');
  if (langSelect) langSelect.value = state.language;

  const dict = UI_TEXT[state.language];
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.textContent = dict[key];
  });

  if (autoTranslate && state.currentAnalysis && state.reportLanguage !== state.language) {
    translateCurrentResult(state.language);
    return;
  }

  const translateBtnText = document.getElementById('translateBtnText');
  if (translateBtnText && !state.isTranslating) {
    const shownLang = state.currentAnalysis ? state.reportLanguage : state.language;
    translateBtnText.textContent = shownLang === 'hi' ? 'Translate to English' : 'Translate to हिन्दी';
  }

  if (notify) {
    showToast(state.language === 'hi' ? 'भाषा हिन्दी पर सेट की गई' : 'Language set to English');
  }
}

// Connection Health & Credentials
async function checkConnectionHealth() {
  const pill = document.getElementById('connectionPill');
  const label = document.getElementById('connectionLabel');
  const notice = document.getElementById('serverKeyNotice');
  const localKey = (localStorage.getItem(STORAGE_KEYS.API_KEY) || '').trim();

  if (window.location.protocol === 'file:') {
    state.serverAvailable = false;
    state.hasServerKey = false;
    updateConnectionUI(localKey);
    if (notice) {
      notice.innerHTML = 'Opened as a local file (<code>file://</code>). Enter your Gemini API key below to call Gemini directly from your browser, or run <code>npm start</code> / deploy on Vercel for server-side key hiding.';
    }
    return;
  }

  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      state.serverAvailable = true;
      state.hasServerKey = Boolean(data.hasServerKey);
      updateConnectionUI(localKey);
      if (notice) {
        notice.innerHTML = state.hasServerKey
          ? '<strong>Server Environment Key Active:</strong> <code>GEMINI_API_KEY</code> is securely loaded on the server. No browser key is needed.'
          : '<strong>Server Proxy Ready:</strong> Add <code>GEMINI_API_KEY</code> to Vercel Environment Variables (or local <code>.env</code>) to hide your key, or enter a temporary key below.';
      }
      return;
    }
  } catch {
    // Static host without /api/health
  }

  state.serverAvailable = false;
  state.hasServerKey = false;
  updateConnectionUI(localKey);
  if (notice) {
    notice.innerHTML = 'Static hosting detected. Enter your Gemini API key below (stored locally in this browser) to analyze resumes.';
  }
}

function updateConnectionUI(localKey) {
  const pill = document.getElementById('connectionPill');
  const label = document.getElementById('connectionLabel');
  pill.classList.remove('status-checking', 'status-connected', 'status-missing');

  if (state.hasServerKey) {
    pill.classList.add('status-connected');
    label.textContent = 'Server Key Active';
  } else if (localKey) {
    pill.classList.add('status-connected');
    label.textContent = 'Local Key Ready';
  } else {
    pill.classList.add('status-missing');
    label.textContent = 'Add API Key';
  }
}

function toggleKeyVisibility() {
  const input = document.getElementById('localApiKeyInput');
  input.type = input.type === 'password' ? 'text' : 'password';
}

function clearLocalApiKey() {
  localStorage.removeItem(STORAGE_KEYS.API_KEY);
  document.getElementById('localApiKeyInput').value = '';
  updateConnectionUI('');
  const fb = document.getElementById('apiTestFeedback');
  fb.style.display = 'none';
  showToast('Local API key removed');
}

async function saveAndTestApiKey() {
  const rawKey = document.getElementById('localApiKeyInput').value.trim();
  const fb = document.getElementById('apiTestFeedback');
  fb.style.display = 'block';
  fb.style.background = 'var(--surface-subtle)';
  fb.style.color = 'var(--text)';
  fb.textContent = 'Testing Gemini API connection...';

  if (rawKey) {
    localStorage.setItem(STORAGE_KEYS.API_KEY, rawKey);
  }
  updateConnectionUI(rawKey);

  try {
    const model = document.getElementById('modelSelect').value;
    const res = await executeGeminiRequest({ mode: 'test', model });
    fb.style.background = 'var(--success-soft)';
    fb.style.color = 'var(--success)';
    fb.textContent = `Connected successfully (${res.model || model} · Key source: ${res.keySource === 'server_env' ? 'Server Env' : 'Local Key'})`;
    showToast('Gemini API connection verified');
  } catch (err) {
    fb.style.background = 'var(--danger-soft)';
    fb.style.color = 'var(--danger)';
    fb.textContent = `Connection failed: ${err.message}`;
  }
}

// PDF.js & File Upload
function setupDropzone() {
  const dropzone = document.getElementById('pdfDropzone');
  const fileInput = document.getElementById('pdfFileInput');

  dropzone.addEventListener('click', (e) => {
    if (e.target.closest('.file-clear')) return;
    fileInput.click();
  });

  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('drag-over');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('drag-over');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleResumeFile(file);
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleResumeFile(file);
    fileInput.value = '';
  });
}

async function handleResumeFile(file) {
  const ext = file.name.split('.').pop()?.toLowerCase();
  const idle = document.getElementById('dropzoneIdle');
  const active = document.getElementById('dropzoneActiveFile');
  const nameEl = document.getElementById('uploadedFileName');
  const metaEl = document.getElementById('uploadedFileMeta');

  try {
    let extracted = '';
    let pageLabel = 'text file';

    if (ext === 'txt' || ext === 'md') {
      extracted = await file.text();
    } else if (ext === 'pdf') {
      if (!window.pdfjsLib) {
        throw new Error('PDF.js library failed to load. Check internet connection or paste resume text manually.');
      }
      initPdfWorker();
      idle.innerHTML = '<span class="dropzone-label">Extracting text from PDF...</span>';
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const lineText = reconstructPdfLines(content.items);
        pages.push(lineText);
      }
      extracted = pages.join('\n\n').trim();
      pageLabel = `${pdf.numPages} page${pdf.numPages > 1 ? 's' : ''}`;
    } else {
      throw new Error('Unsupported file format. Please upload a .pdf, .txt, or .md resume.');
    }

    if (!extracted || extracted.length < 20) {
      throw new Error('Could not extract readable text from this file (it may be a scanned image PDF). Try pasting text directly.');
    }

    document.getElementById('resume').value = extracted;
    updateTextStats();
    nameEl.textContent = file.name;
    metaEl.textContent = `${pageLabel} · ${extracted.length} chars`;
    idle.style.display = 'none';
    active.style.display = 'inline-flex';
    showToast(`Loaded ${file.name}`);
  } catch (err) {
    idle.innerHTML = `<span class="dropzone-label">${escapeHtml(UI_TEXT[state.language].dropzoneHint)}</span>`;
    idle.style.display = 'block';
    active.style.display = 'none';
    showToast(err.message);
  }
}

function reconstructPdfLines(items) {
  let lastY = null;
  let lines = [];
  let current = [];

  for (const item of items) {
    const text = item.str || '';
    const y = item.transform?.[5];
    if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 4) {
      lines.push(current.join(' ').replace(/\s+/g, ' ').trim());
      current = [];
    }
    if (text.trim()) current.push(text);
    if (y !== undefined) lastY = y;
  }
  if (current.length) lines.push(current.join(' ').replace(/\s+/g, ' ').trim());
  return lines.filter(Boolean).join('\n');
}

function clearUploadedFile(event) {
  if (event) event.stopPropagation();
  document.getElementById('dropzoneIdle').innerHTML = `<span class="dropzone-label">${escapeHtml(UI_TEXT[state.language].dropzoneHint)}</span>`;
  document.getElementById('dropzoneIdle').style.display = 'block';
  document.getElementById('dropzoneActiveFile').style.display = 'none';
}

// Text Counters & Sample Loaders
function updateTextStats() {
  const r = document.getElementById('resume').value.trim();
  const j = document.getElementById('jobDesc').value.trim();
  const countWords = (s) => (s ? s.split(/\s+/).length : 0);
  document.getElementById('resumeStats').textContent = `${countWords(r)} words · ${r.length} chars`;
  document.getElementById('jdStats').textContent = `${countWords(j)} words · ${j.length} chars`;
}

function onSampleSelect(key) {
  if (!key) return;
  loadSamplePair(key);
  document.getElementById('sampleJdSelect').value = '';
}

function loadSamplePair(key) {
  const sample = SAMPLE_DATA[key] || SAMPLE_DATA.swe;
  document.getElementById('resume').value = sample.resume;
  document.getElementById('jobDesc').value = sample.jobDesc;
  document.getElementById('roleLabelInput').value = sample.label;
  clearUploadedFile();
  updateTextStats();
  showToast(`Loaded sample: ${sample.label}`);
}

function clearInputs() {
  document.getElementById('resume').value = '';
  document.getElementById('jobDesc').value = '';
  document.getElementById('roleLabelInput').value = '';
  clearUploadedFile();
  updateTextStats();
}

// Prompt Engineering Studio & Versioning
function loadPromptParts() {
  const saved = localStorage.getItem(STORAGE_KEYS.PROMPT_PARTS);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      document.getElementById('promptRole').value = parsed.role || PROMPT_PRESETS.general.role;
      document.getElementById('promptTask').value = parsed.task || PROMPT_PRESETS.general.task;
      document.getElementById('promptRules').value = parsed.rules || PROMPT_PRESETS.general.rules;
      document.getElementById('promptFormat').value = parsed.format || DEFAULT_FORMAT_SCHEMA;
      updatePromptCharCount();
      return;
    } catch {
      // Fallback to default
    }
  }
  applyPromptPreset('general', false);
}

function applyPromptPreset(presetKey, notify = true) {
  const preset = PROMPT_PRESETS[presetKey] || PROMPT_PRESETS.general;
  document.getElementById('promptRole').value = preset.role;
  document.getElementById('promptTask').value = preset.task;
  document.getElementById('promptRules').value = preset.rules;
  document.getElementById('promptFormat').value = DEFAULT_FORMAT_SCHEMA;
  state.activePersona = presetKey;
  document.getElementById('personaSelect').value = presetKey;
  persistPromptParts();
  savePreferences();
  updatePromptCharCount();
  if (notify) showToast(`Applied preset: ${preset.label}`);
}

function selectPersona(val) {
  if (val === 'custom') {
    openModal('promptModal');
    return;
  }
  applyPromptPreset(val, true);
}

function markPromptCustom() {
  state.activePersona = 'custom';
  document.getElementById('personaSelect').value = 'custom';
  updatePromptCharCount();
}

function toggleSchemaLock() {
  const locked = document.getElementById('lockSchemaCheck').checked;
  document.getElementById('promptFormat').readOnly = locked;
}

function persistPromptParts() {
  const parts = {
    role: document.getElementById('promptRole').value.trim(),
    task: document.getElementById('promptTask').value.trim(),
    rules: document.getElementById('promptRules').value.trim(),
    format: document.getElementById('promptFormat').value.trim()
  };
  localStorage.setItem(STORAGE_KEYS.PROMPT_PARTS, JSON.stringify(parts));
  return parts;
}

function assembleSystemPrompt() {
  const role = document.getElementById('promptRole').value.trim();
  const task = document.getElementById('promptTask').value.trim();
  const rules = document.getElementById('promptRules').value.trim();
  const format = document.getElementById('promptFormat').value.trim();
  return `ROLE:\n${role}\n\nTASK:\n${task}\n\nOUTPUT FORMAT:\n${format}\n\nRULES:\n${rules}`;
}

function updatePromptCharCount() {
  const total = assembleSystemPrompt().length;
  const el = document.getElementById('promptCharCount');
  if (el) el.textContent = `${total} chars (~${Math.round(total / 4)} tokens)`;
}

function savePromptChanges() {
  persistPromptParts();
  savePreferences();
  updatePromptCharCount();
  closeModal('promptModal');
  showToast('System prompt updated');
}

function loadPromptVersions() {
  try {
    state.promptVersions = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROMPT_VERSIONS) || '[]');
  } catch {
    state.promptVersions = [];
  }
  renderPromptVersions();
}

function savePromptVersion() {
  const nameInput = document.getElementById('promptVersionName');
  const name = nameInput.value.trim() || `v${state.promptVersions.length + 1} (${state.activePersona})`;
  const parts = persistPromptParts();
  state.promptVersions.unshift({
    id: Date.now().toString(36),
    name,
    persona: state.activePersona,
    parts,
    createdAt: new Date().toISOString()
  });
  state.promptVersions = state.promptVersions.slice(0, 12);
  localStorage.setItem(STORAGE_KEYS.PROMPT_VERSIONS, JSON.stringify(state.promptVersions));
  nameInput.value = '';
  renderPromptVersions();
  showToast(`Saved prompt "${name}"`);
}

function renderPromptVersions() {
  const container = document.getElementById('promptVersionList');
  if (!container) return;
  if (!state.promptVersions.length) {
    container.innerHTML = '<span class="meta-counter">No saved prompt versions yet. Save versions to A/B test prompt iterations.</span>';
    return;
  }
  container.innerHTML = state.promptVersions
    .map(
      (v) => `
      <span class="version-pill">
        <button type="button" class="btn-link" onclick="restorePromptVersion('${v.id}')">${escapeHtml(v.name)}</button>
        <button type="button" class="file-clear" onclick="deletePromptVersion('${v.id}')" title="Delete version">&times;</button>
      </span>`
    )
    .join('');
}

function restorePromptVersion(id) {
  const v = state.promptVersions.find((item) => item.id === id);
  if (!v) return;
  document.getElementById('promptRole').value = v.parts.role;
  document.getElementById('promptTask').value = v.parts.task;
  document.getElementById('promptRules').value = v.parts.rules;
  document.getElementById('promptFormat').value = v.parts.format;
  state.activePersona = v.persona || 'custom';
  document.getElementById('personaSelect').value = state.activePersona;
  persistPromptParts();
  updatePromptCharCount();
  showToast(`Restored "${v.name}"`);
}

function deletePromptVersion(id) {
  state.promptVersions = state.promptVersions.filter((item) => item.id !== id);
  localStorage.setItem(STORAGE_KEYS.PROMPT_VERSIONS, JSON.stringify(state.promptVersions));
  renderPromptVersions();
}

// Gemini Request Executor (Server Proxy first, direct fallback if local file/static host)
async function executeGeminiRequest(payload) {
  const localKey = (localStorage.getItem(STORAGE_KEYS.API_KEY) || '').trim();

  if (state.serverAvailable || window.location.protocol !== 'file:') {
    const headers = { 'Content-Type': 'application/json' };
    if (localKey) headers['x-gemini-api-key'] = localKey;

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await response.json();
        if (!response.ok || !data.ok) {
          const err = new Error(data.error || `Request failed (${response.status})`);
          err.code = data.code || 'SERVER_ERROR';
          err.fromApiJson = true;
          throw err;
        }
        return data;
      }
      // If 404 HTML returned on static hosting, fall through to direct browser mode
      if (response.status !== 404) {
        throw new Error(`Unexpected server response (${response.status})`);
      }
    } catch (err) {
      if (err.fromApiJson || state.serverAvailable) {
        throw err;
      }
    }
  }

  // Direct client-side fallback (for opening index.html directly via file:// or static server)
  if (!localKey) {
    const err = new Error('No Gemini API key configured. Open Settings to enter your free Gemini API key.');
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  return await callGeminiDirectFromBrowser(localKey, payload);
}

async function callGeminiDirectFromBrowser(apiKey, payload) {
  const requested = payload.model || 'gemini-3.5-flash';
  const candidates = [requested, ...['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash'].filter((m) => m !== requested)];

  let prompt = '';
  if (payload.mode === 'test') {
    prompt = 'Reply with exact JSON: {"status":"connected"}';
  } else if (payload.mode === 'translate') {
    const targetLang = payload.language === 'hi' ? 'Hindi (Devanagari script)' : 'English';
    prompt = `Translate all descriptive text values in this JSON resume analysis into ${targetLang}. Keep keys, numbers, and standard technical keywords intact. Return ONLY valid JSON:\n${JSON.stringify(payload.analysis)}`;
  } else {
    const langRule =
      payload.language === 'hi'
        ? '\n\nIMPORTANT: Write all descriptive feedback in Hindi (Devanagari script), keeping technical tool/skill names and missing_keywords in standard English terms.'
        : '';
    prompt = `${payload.systemPrompt}${langRule}\n\n=== RESUME ===\n${payload.resume}\n\n=== JOB DESCRIPTION ===\n${payload.jobDesc}\n\nReturn ONLY valid JSON.`;
  }

  let lastErr = null;
  for (const model of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json'
        }
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      lastErr = new Error(data.error?.message || `Gemini API error (${res.status})`);
      if (res.status === 404 || res.status === 503 || res.status === 429) continue;
      throw lastErr;
    }

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty response from Gemini API.');
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('AI did not return valid JSON.');
    const parsed = JSON.parse(match[0]);

    if (payload.mode === 'test') {
      return { ok: true, model, keySource: 'client_direct', result: parsed };
    }
    const score = Number.isFinite(Number(parsed.ats_score))
      ? Math.min(100, Math.max(0, Math.round(Number(parsed.ats_score))))
      : 0;
    const sub = parsed.sub_scores && typeof parsed.sub_scores === 'object' ? parsed.sub_scores : {};
    const normalized = {
      ats_score: score,
      role_title: String(parsed.role_title || '').trim(),
      seniority_match: String(parsed.seniority_match || '').trim(),
      estimated_salary_band: String(parsed.estimated_salary_band || '').trim(),
      summary: String(parsed.summary || '').trim(),
      sub_scores: {
        keyword_match: Number.isFinite(Number(sub.keyword_match)) ? Math.min(100, Math.max(0, Math.round(Number(sub.keyword_match)))) : score,
        experience_fit: Number.isFinite(Number(sub.experience_fit)) ? Math.min(100, Math.max(0, Math.round(Number(sub.experience_fit)))) : score,
        impact_metrics: Number.isFinite(Number(sub.impact_metrics)) ? Math.min(100, Math.max(0, Math.round(Number(sub.impact_metrics)))) : Math.max(0, score - 5),
        clarity_formatting: Number.isFinite(Number(sub.clarity_formatting)) ? Math.min(100, Math.max(0, Math.round(Number(sub.clarity_formatting)))) : Math.min(100, score + 5)
      },
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String) : [],
      missing_keywords: Array.isArray(parsed.missing_keywords) ? parsed.missing_keywords.map(String) : [],
      matched_skills: Array.isArray(parsed.matched_skills) ? parsed.matched_skills.map(String) : [],
      skill_gaps: Array.isArray(parsed.skill_gaps) ? parsed.skill_gaps.map(String) : [],
      improvements: Array.isArray(parsed.improvements) ? parsed.improvements.map(String) : [],
      bullet_rewrites: Array.isArray(parsed.bullet_rewrites) ? parsed.bullet_rewrites : []
    };
    return { ok: true, model, keySource: 'client_direct', analysis: normalized, rawText: text };
  }

  throw lastErr || new Error('Gemini request failed.');
}

// Core Analyze Flow
async function analyzeResume() {
  if (state.isAnalyzing) return;

  const resume = document.getElementById('resume').value.trim();
  const jobDesc = document.getElementById('jobDesc').value.trim();
  const roleLabel = document.getElementById('roleLabelInput').value.trim();
  const model = document.getElementById('modelSelect').value;

  if (!resume || !jobDesc) {
    showErrorState('Both fields required', 'Please upload/paste your resume AND paste the target job description before running an analysis.');
    return;
  }

  if (resume.length < 50 || jobDesc.length < 50) {
    showErrorState('Content too short', 'Include at least 50 characters in both the resume and job description so the AI has enough context.');
    return;
  }

  setAnalyzeLoading(true);
  const systemPrompt = assembleSystemPrompt();

  try {
    setLoadingStep(1);
    await new Promise((r) => setTimeout(r, 150));
    setLoadingStep(2);

    const response = await executeGeminiRequest({
      mode: 'analyze',
      resume,
      jobDesc,
      systemPrompt,
      model,
      language: state.language
    });

    setLoadingStep(3);
    const analysis = response.analysis;

    const meta = {
      id: Date.now().toString(36),
      timestamp: new Date().toISOString(),
      roleLabel: roleLabel || analysis.role_title || 'Resume Evaluation',
      persona: document.getElementById('personaSelect').selectedOptions[0]?.textContent || state.activePersona,
      model: response.model || model,
      language: state.language,
      resume,
      jobDesc
    };

    const prevDelta = computeScoreDelta(analysis.ats_score, meta.roleLabel);
    state.currentAnalysis = analysis;
    state.currentMeta = meta;
    state.translationCache = { [state.language]: analysis };

    saveToHistory({ ...meta, analysis });
    renderAnalysisResults(analysis, meta, prevDelta);
  } catch (err) {
    const actions =
      err.code === 'MISSING_API_KEY'
        ? [{ label: 'Open API Settings', fn: () => openModal('settingsModal') }]
        : [];
    showErrorState('Analysis failed', err.message, actions);
  } finally {
    setAnalyzeLoading(false);
  }
}

function setAnalyzeLoading(loading) {
  state.isAnalyzing = loading;
  const btn = document.getElementById('analyzeBtn');
  btn.disabled = loading;

  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('errorState').style.display = 'none';
  if (loading) {
    document.getElementById('resultsCanvas').style.display = 'none';
    document.getElementById('loadingState').style.display = 'block';
  } else {
    document.getElementById('loadingState').style.display = 'none';
  }
}

function setLoadingStep(stepNum) {
  for (let i = 1; i <= 3; i++) {
    const el = document.getElementById(`lstep${i}`);
    if (!el) continue;
    el.classList.remove('active', 'done');
    if (i < stepNum) el.classList.add('done');
    if (i === stepNum) el.classList.add('active');
  }
}

function showErrorState(title, message, actions = []) {
  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('loadingState').style.display = 'none';
  document.getElementById('resultsCanvas').style.display = 'none';

  const errBox = document.getElementById('errorState');
  document.getElementById('errorTitle').textContent = title;
  document.getElementById('errorMessage').textContent = message;

  const actionsEl = document.getElementById('errorActions');
  actionsEl.innerHTML = '';
  actions.forEach((act) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn-secondary btn-sm';
    b.textContent = act.label;
    b.onclick = act.fn;
    actionsEl.appendChild(b);
  });

  errBox.style.display = 'flex';
}

// Render Results
function renderAnalysisResults(analysis, meta, delta = null, shouldScroll = true) {
  const canvas = document.getElementById('resultsCanvas');
  canvas.style.display = 'block';

  const detectedHindi = /[\u0900-\u097F]/.test(analysis.summary || '');
  state.reportLanguage = meta?.language === 'hi' || detectedHindi ? 'hi' : 'en';
  const isHi = state.reportLanguage === 'hi';

  const translateBtnText = document.getElementById('translateBtnText');
  if (translateBtnText && !state.isTranslating) {
    translateBtnText.textContent = isHi ? 'Translate to English' : 'Translate to हिन्दी';
  }

  const score = Math.min(100, Math.max(0, Math.round(Number(analysis.ats_score) || 0)));
  const circumference = 2 * Math.PI * 52; // 326.73
  const offset = circumference - (score / 100) * circumference;

  const progressCircle = document.getElementById('scoreProgressCircle');
  progressCircle.style.strokeDashoffset = offset;

  let tierColor = 'var(--danger)';
  let tierBg = 'var(--danger-soft)';
  let tierInk = 'var(--text)';
  let tierText = isHi ? 'बड़े सुधार की आवश्यकता' : 'Needs Major Tailoring';
  if (score >= 80) {
    tierColor = 'var(--success)';
    tierBg = 'var(--success-soft)';
    tierInk = '#000000';
    tierText = isHi ? 'उत्कृष्ट मिलान' : 'Strong Match';
  } else if (score >= 60) {
    tierColor = 'var(--ink)';
    tierBg = 'var(--accent)';
    tierInk = 'var(--accent-ink)';
    tierText = isHi ? 'अच्छा मिलान' : 'Good Match';
  } else if (score >= 45) {
    tierText = isHi ? 'औसत मिलान' : 'Fair Match';
  }

  progressCircle.style.stroke = tierColor;
  const resScoreEl = document.getElementById('resScore');
  resScoreEl.style.color = tierColor;

  if (shouldScroll && typeof window.gsap !== 'undefined' && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    const counter = { val: 0 };
    resScoreEl.textContent = '0';
    window.gsap.to(counter, {
      val: score,
      duration: 0.75,
      ease: 'power2.out',
      onUpdate: () => {
        resScoreEl.textContent = String(Math.round(counter.val));
      }
    });
  } else {
    resScoreEl.textContent = score;
  }

  const badge = document.getElementById('resScoreBadge');
  badge.textContent = tierText;
  badge.style.color = tierInk;
  badge.style.background = tierBg;

  const deltaEl = document.getElementById('scoreDeltaBadge');
  if (delta !== null && delta !== 0) {
    deltaEl.style.display = 'inline-block';
    deltaEl.textContent = `${delta > 0 ? '+' : ''}${delta} pts vs previous`;
    deltaEl.style.background = delta > 0 ? 'var(--success-soft)' : 'var(--warning-soft)';
    deltaEl.style.color = delta > 0 ? 'var(--success)' : 'var(--warning)';
  } else {
    deltaEl.style.display = 'none';
  }

  document.getElementById('resRoleTitle').textContent = meta?.roleLabel || analysis.role_title || 'Target Role Analysis';
  document.getElementById('resSeniority').textContent = analysis.seniority_match || 'Role Fit Evaluated';
  document.getElementById('resSalary').textContent = analysis.estimated_salary_band || 'Market Band';
  document.getElementById('resMetaTag').textContent = `${meta?.model || 'gemini'} · ${new Date(meta?.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  // Subscores
  const sub = analysis.sub_scores || {};
  setSubScore('Keyword', sub.keyword_match ?? score);
  setSubScore('Experience', sub.experience_fit ?? score);
  setSubScore('Impact', sub.impact_metrics ?? Math.max(0, score - 5));
  setSubScore('Clarity', sub.clarity_formatting ?? Math.min(100, score + 5));

  // Core 4 text sections
  document.getElementById('resSummary').textContent = analysis.summary || 'No summary returned.';

  const kwEl = document.getElementById('resMissingKeywords');
  const missingKw = analysis.missing_keywords || [];
  kwEl.innerHTML = missingKw.length
    ? missingKw.map((k) => `<button type="button" class="keyword-chip" onclick="copyText('${escapeHtml(k).replace(/'/g, "\\'")}')">+ ${escapeHtml(k)}</button>`).join('')
    : '<span class="meta-counter">No major missing keywords detected.</span>';

  document.getElementById('resStrengths').innerHTML = (analysis.strengths || [])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('') || '<li>No strengths listed.</li>';

  document.getElementById('resImprovements').innerHTML = (analysis.improvements || [])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('') || '<li>No improvements listed.</li>';

  // Advanced Tabs
  const matchedSkills = analysis.matched_skills || [];
  document.getElementById('resMatchedSkills').innerHTML = matchedSkills.length
    ? matchedSkills.map((s) => `<span class="skill-tag matched">${escapeHtml(s)}</span>`).join('')
    : '<span class="meta-counter">None listed</span>';

  const skillGaps = analysis.skill_gaps || [];
  document.getElementById('resSkillGaps').innerHTML = skillGaps.length
    ? skillGaps.map((s) => `<span class="skill-tag gap">${escapeHtml(s)}</span>`).join('')
    : '<span class="meta-counter">No critical skill gaps flagged</span>';

  const rewrites = analysis.bullet_rewrites || [];
  document.getElementById('resBulletRewrites').innerHTML = rewrites.length
    ? rewrites
        .map(
          (r, idx) => `
        <div class="rewrite-card">
          <div class="rewrite-grid">
            <div>
              <div class="rewrite-label">BEFORE</div>
              <div class="rewrite-before">${escapeHtml(r.before)}</div>
            </div>
            <div>
              <div class="rewrite-label">AFTER (ATS-OPTIMIZED)</div>
              <div class="rewrite-after">${escapeHtml(r.after)}</div>
            </div>
          </div>
          <div class="rewrite-footer">
            <span>${escapeHtml(r.reason || '')}</span>
            <button type="button" class="btn-secondary btn-sm" onclick="copyRewrite(${idx})">Copy Rewrite</button>
          </div>
        </div>`
        )
        .join('')
    : '<span class="meta-counter">No bullet rewrites returned. Include experience bullets in your resume for tailored rewrites.</span>';

  document.getElementById('resJsonPreview').textContent = JSON.stringify(analysis, null, 2);

  if (shouldScroll) {
    if (typeof window.gsap !== 'undefined' && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      window.gsap.from('#resultsCanvas .hero-result-card, #resultsCanvas .result-card, #resultsCanvas .advanced-panel', {
        y: 18,
        opacity: 0,
        duration: 0.35,
        stagger: 0.06,
        ease: 'power3.out',
        clearProps: 'transform,opacity'
      });
    }
    if (state.lenis) {
      state.lenis.scrollTo('#resultsSection', { offset: -84, duration: 0.85 });
    } else {
      canvas.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

function setSubScore(key, val) {
  const num = Math.min(100, Math.max(0, Math.round(Number(val) || 0)));
  document.getElementById(`subVal${key}`).textContent = `${num}%`;
  document.getElementById(`subBar${key}`).style.width = `${num}%`;
}

function switchResultTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
  document.querySelectorAll('.tab-pane').forEach((pane) => {
    pane.style.display = pane.id === `tab-${tabName}` ? 'block' : 'none';
  });
}

// Translate existing result between EN and HI
async function translateCurrentResult(explicitTargetLang = null) {
  if (!state.currentAnalysis || state.isTranslating) return;
  const targetLang = explicitTargetLang || (state.reportLanguage === 'hi' ? 'en' : 'hi');
  if (state.reportLanguage === targetLang) return;

  if (state.translationCache && state.translationCache[targetLang]) {
    state.currentAnalysis = state.translationCache[targetLang];
    state.reportLanguage = targetLang;
    if (state.currentMeta) state.currentMeta.language = targetLang;
    setLanguage(targetLang, false, false);
    renderAnalysisResults(state.currentAnalysis, state.currentMeta, null, false);
    showToast(targetLang === 'hi' ? 'हिन्दी अनुवाद दिखाया गया' : 'Switched to English');
    return;
  }

  state.isTranslating = true;
  const btn = document.getElementById('translateResultBtn');
  const btnText = document.getElementById('translateBtnText');
  const langSelect = document.getElementById('outputLangSelect');
  if (btn) btn.disabled = true;
  if (langSelect) langSelect.disabled = true;
  if (btnText) btnText.textContent = targetLang === 'hi' ? 'अनुवाद हो रहा है...' : 'Translating...';
  showToast(targetLang === 'hi' ? 'रिपोर्ट का हिन्दी में अनुवाद हो रहा है...' : 'Translating report to English...');

  try {
    const model = document.getElementById('modelSelect').value;
    const res = await executeGeminiRequest({
      mode: 'translate',
      analysis: state.currentAnalysis,
      language: targetLang,
      model
    });
    state.currentAnalysis = res.analysis;
    state.reportLanguage = targetLang;
    if (!state.translationCache) state.translationCache = {};
    state.translationCache[targetLang] = res.analysis;
    if (state.currentMeta) state.currentMeta.language = targetLang;
    state.isTranslating = false;
    setLanguage(targetLang, false, false);
    renderAnalysisResults(state.currentAnalysis, state.currentMeta, null, false);
    showToast(targetLang === 'hi' ? 'हिन्दी अनुवाद पूरा हुआ' : 'Translated to English');
  } catch (err) {
    state.isTranslating = false;
    if (btnText) btnText.textContent = state.reportLanguage === 'hi' ? 'Translate to English' : 'Translate to हिन्दी';
    showToast(`Translation failed: ${err.message}`);
  } finally {
    state.isTranslating = false;
    if (btn) btn.disabled = false;
    if (langSelect) langSelect.disabled = false;
  }
}

// Copy & Export Features
function copyText(text) {
  navigator.clipboard.writeText(text).then(() => showToast(`Copied: ${text}`));
}

function copyAllKeywords() {
  const kws = state.currentAnalysis?.missing_keywords || [];
  if (!kws.length) return;
  copyText(kws.join(', '));
}

function copyRewrite(idx) {
  const rw = state.currentAnalysis?.bullet_rewrites?.[idx];
  if (!rw) return;
  navigator.clipboard.writeText(rw.after).then(() => showToast('Copied rewritten bullet'));
}

function copyRawJson() {
  if (!state.currentAnalysis) return;
  navigator.clipboard.writeText(JSON.stringify(state.currentAnalysis, null, 2)).then(() => showToast('Copied JSON output'));
}

function copyMarkdownReport() {
  if (!state.currentAnalysis) return;
  const a = state.currentAnalysis;
  const title = state.currentMeta?.roleLabel || a.role_title || 'Resume Evaluation';
  const md = `# AI Career Copilot Report — ${title}
**ATS Score:** ${a.ats_score}/100 | **Fit:** ${a.seniority_match || '-'} | **Salary Band:** ${a.estimated_salary_band || '-'}

## Executive Summary
${a.summary}

## Missing Keywords
${(a.missing_keywords || []).map((k) => `- ${k}`).join('\n')}

## Strengths
${(a.strengths || []).map((s) => `- ${s}`).join('\n')}

## Recommended Improvements
${(a.improvements || []).map((i) => `- ${i}`).join('\n')}

## Bullet Rewrites
${(a.bullet_rewrites || []).map((r) => `- **Before:** ${r.before}\n  **After:** ${r.after}`).join('\n')}
`;
  navigator.clipboard.writeText(md).then(() => showToast('Copied Markdown report'));
}

function exportPdfReport() {
  if (!state.currentAnalysis) return;
  const hasNonLatin = /[^\u0000-\u024F\u2000-\u206F]/.test(state.currentAnalysis.summary || '');
  if (!window.jspdf?.jsPDF || hasNonLatin) {
    if (hasNonLatin) {
      showToast('Opening print-to-PDF for Unicode script support...');
    }
    window.print();
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const a = state.currentAnalysis;
  const brandName = document.getElementById('brandTitle').textContent || 'AI Career Copilot';
  const roleTitle = state.currentMeta?.roleLabel || a.role_title || 'Resume Evaluation';

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 44) {
      doc.addPage();
      y = 48;
    }
  };

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(brandName, margin, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(`ATS Evaluation: ${roleTitle}`, margin, 56);
  doc.setFontSize(9);
  doc.text(`Generated ${new Date().toLocaleDateString()}`, margin, 72);

  // Score Box on right
  doc.setFillColor(234, 88, 12);
  doc.roundedRect(pageWidth - margin - 92, 18, 92, 50, 6, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(`${a.ats_score}/100`, pageWidth - margin - 46, 44, { align: 'center' });
  doc.setFontSize(8);
  doc.text('ATS SCORE', pageWidth - margin - 46, 58, { align: 'center' });

  y = 112;
  doc.setTextColor(15, 23, 42);

  const addSection = (heading, lines) => {
    ensureSpace(50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(234, 88, 12);
    doc.text(heading.toUpperCase(), margin, y);
    y += 16;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(30, 41, 59);

    for (const line of lines) {
      const wrapped = doc.splitTextToSize(line, maxWidth);
      ensureSpace(wrapped.length * 14 + 6);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 14 + 5;
    }
    y += 10;
  };

  addSection('Role Fit & Sub-Scores', [
    `Seniority Fit: ${a.seniority_match || 'N/A'}   |   Estimated Salary Band: ${a.estimated_salary_band || 'N/A'}`,
    `Keyword Match: ${a.sub_scores?.keyword_match ?? a.ats_score}%   ·   Experience Fit: ${a.sub_scores?.experience_fit ?? a.ats_score}%   ·   Impact: ${a.sub_scores?.impact_metrics ?? a.ats_score}%   ·   Clarity: ${a.sub_scores?.clarity_formatting ?? a.ats_score}%`
  ]);

  addSection('AI Executive Summary', [a.summary || '']);
  addSection('Missing Keywords', [(a.missing_keywords || []).join('  •  ') || 'None']);
  addSection('Strengths', (a.strengths || []).map((s) => `• ${s}`));
  addSection('Recommended Improvements', (a.improvements || []).map((i) => `• ${i}`));

  if ((a.bullet_rewrites || []).length) {
    addSection(
      'ATS Bullet Rewrites',
      a.bullet_rewrites.map((r) => `Before: ${r.before}\nAfter: ${r.after}`)
    );
  }

  const safeSlug = roleTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'resume-report';
  doc.save(`${safeSlug}-ats-report.pdf`);
  showToast('PDF report downloaded');
}

// History Drawer (localStorage)
function loadHistory() {
  try {
    state.history = JSON.parse(localStorage.getItem(STORAGE_KEYS.HISTORY) || '[]');
  } catch {
    state.history = [];
  }
  renderHistoryList();
}

function saveToHistory(entry) {
  state.history.unshift(entry);
  state.history = state.history.slice(0, 30);
  localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(state.history));
  renderHistoryList();
}

function computeScoreDelta(newScore, roleLabel) {
  const prevSame = state.history.find((h) => h.roleLabel === roleLabel) || state.history[0];
  if (!prevSame || typeof prevSame.analysis?.ats_score !== 'number') return null;
  return newScore - prevSame.analysis.ats_score;
}

function renderHistoryList() {
  const badge = document.getElementById('historyCountBadge');
  if (badge) badge.textContent = state.history.length;

  const trendEl = document.getElementById('historyTrendSummary');
  if (trendEl) {
    if (state.history.length) {
      const scores = state.history.map((h) => Number(h.analysis?.ats_score || 0));
      const best = Math.max(...scores);
      trendEl.textContent = `${state.history.length} saved · Best score: ${best}/100`;
    } else {
      trendEl.textContent = 'Saved locally in your browser';
    }
  }

  const list = document.getElementById('historyList');
  if (!list) return;

  const query = (document.getElementById('historySearch')?.value || '').trim().toLowerCase();
  const filtered = state.history.filter(
    (h) =>
      !query ||
      (h.roleLabel || '').toLowerCase().includes(query) ||
      (h.persona || '').toLowerCase().includes(query) ||
      String(h.analysis?.ats_score || '').includes(query)
  );

  if (!filtered.length) {
    list.innerHTML = `<div class="meta-counter" style="padding:16px 0;">${
      state.history.length ? 'No matching history items.' : 'Run an analysis to build your saved history.'
    }</div>`;
    return;
  }

  list.innerHTML = filtered
    .map(
      (h) => `
      <div class="history-item" onclick="loadHistoryEntry('${h.id}')">
        <div class="history-top">
          <div class="history-role">${escapeHtml(h.roleLabel || 'Resume Evaluation')}</div>
          <span class="history-score">${h.analysis?.ats_score ?? 0}/100</span>
        </div>
        <div class="history-meta">
          <span>${escapeHtml(h.persona || 'General')} · ${h.language === 'hi' ? 'HI' : 'EN'}</span>
          <span>
            ${new Date(h.timestamp).toLocaleDateString()}
            <button type="button" class="file-clear" onclick="deleteHistoryEntry(event, '${h.id}')" title="Delete item">&times;</button>
          </span>
        </div>
      </div>`
    )
    .join('');
}

function loadHistoryEntry(id) {
  const entry = state.history.find((h) => h.id === id);
  if (!entry) return;

  document.getElementById('resume').value = entry.resume || '';
  document.getElementById('jobDesc').value = entry.jobDesc || '';
  document.getElementById('roleLabelInput').value = entry.roleLabel || '';
  updateTextStats();

  state.currentAnalysis = entry.analysis;
  state.currentMeta = entry;
  const entryLang = entry.language === 'hi' || /[\u0900-\u097F]/.test(entry.analysis?.summary || '') ? 'hi' : 'en';
  state.translationCache = { [entryLang]: entry.analysis };
  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('errorState').style.display = 'none';
  renderAnalysisResults(entry.analysis, entry);
  toggleHistoryDrawer(false);
  showToast(`Loaded "${entry.roleLabel}"`);
}

function deleteHistoryEntry(event, id) {
  event.stopPropagation();
  state.history = state.history.filter((h) => h.id !== id);
  localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(state.history));
  renderHistoryList();
}

function clearAllHistory() {
  state.history = [];
  localStorage.removeItem(STORAGE_KEYS.HISTORY);
  renderHistoryList();
  showToast('History cleared');
}

function toggleHistoryDrawer(open) {
  const drawer = document.getElementById('historyDrawer');
  const backdrop = document.getElementById('historyBackdrop');
  drawer.classList.toggle('open', open);
  backdrop.classList.toggle('open', open);
  drawer.setAttribute('aria-hidden', String(!open));
  if (state.lenis) {
    if (open) state.lenis.stop();
    else state.lenis.start();
  }
}

// Modals
function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.style.display = 'flex';
  if (state.lenis) state.lenis.stop();
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.style.display = 'none';
  if (state.lenis) state.lenis.start();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModal('promptModal');
    closeModal('settingsModal');
    toggleHistoryDrawer(false);
  }
});
