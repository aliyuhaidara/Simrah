/**
 * Professional certifications, licences and memberships for working
 * professionals, mainly in Nigeria, plus a keyword matcher that suggests them
 * from a profile (employer, job title, industry, qualification, discipline,
 * experience). The matcher uses keywords only, with no AI.
 *
 * Facts that change often (fees, exam structures, exact levels) are kept
 * general on purpose. Check the body's own site before acting.
 */

/** Highest-qualification options, lowest to highest. "Professional qualification" ranks as Bachelor's level. */
export const QUALIFICATIONS = [
  "SSCE / O'Level",
  "OND / NCE",
  "HND",
  "Bachelor's degree",
  "Postgraduate diploma",
  "Master's degree",
  "Doctorate (PhD)",
  "Professional qualification",
];

const [SSCE, OND, HND, BSC, PGD, MSC] = QUALIFICATIONS;

/**
 * Sectors and the lowercase keywords that point to them. A keyword can be found
 * in a job title, an employer name or an industry description.
 */
export const SECTORS = [
  { id: "banking", name: "Banking and finance", words: ["bank", "banker", "banking", "microfinance", "fintech", "mortgage", "payments", "lending", "loan", "credit", "teller", "treasury", "financial services", "bureau de change", "relationship manager", "relationship officer", "branch manager"] },
  { id: "accounting", name: "Accounting and tax", words: ["accounting", "accountant", "accounts", "bookkeeping", "bookkeeper", "tax", "taxation", "audit", "auditor", "chartered accountants", "bursar", "bursary", "payroll", "finance officer", "financial controller", "cfo", "budget"] },
  { id: "insurance", name: "Insurance and pensions", words: ["insurance", "assurance", "underwriter", "underwriting", "claims", "insurance broker", "reinsurance", "actuarial", "actuary", "takaful", "loss adjuster", "pension", "pfa"] },
  { id: "capital", name: "Capital markets and investment", words: ["stockbroking", "stockbroker", "securities", "investment", "investments", "asset management", "wealth", "fund manager", "portfolio", "equity", "private equity", "capital market", "capital markets", "ngx", "sec", "trustees", "registrar", "issuing house", "investment banking"] },
  { id: "ict", name: "ICT, data and cybersecurity", words: ["software", "developer", "programmer", "it", "ict", "tech", "technology", "data", "cyber", "cybersecurity", "information security", "cloud", "devops", "database", "network", "web", "computer", "digital", "helpdesk", "help desk", "erp", "systems administrator", "analytics", "machine learning", "ai"] },
  { id: "telecoms", name: "Telecommunications", words: ["telecom", "telecoms", "telecommunication", "telco", "rf", "transmission", "network", "base station", "isp", "fibre", "fiber", "broadband", "satellite", "noc"] },
  { id: "oil_gas", name: "Oil and gas", words: ["oil", "gas", "petroleum", "upstream", "downstream", "midstream", "offshore", "onshore", "drilling", "rig", "refinery", "pipeline", "lng", "well", "reservoir", "subsea", "hse", "exploration", "petrochemical"] },
  { id: "power", name: "Power and energy", words: ["power", "electricity", "energy", "disco", "genco", "renewable", "solar", "utility", "utilities", "electrical installation", "lineman", "electrician"] },
  { id: "engineering", name: "Engineering", words: ["engineer", "engineering", "mechanical", "electrical", "civil", "chemical", "technician", "technologist", "maintenance", "fabrication", "instrumentation", "mechatronics", "structural"] },
  { id: "construction", name: "Construction and the built environment", words: ["construction", "building", "builder", "contractor", "quantity surveyor", "architect", "architecture", "site engineer", "site manager", "civil works", "estimator", "town planner", "urban planning", "surveyor"] },
  { id: "real_estate", name: "Real estate and property", words: ["real estate", "property", "properties", "estate surveyor", "valuer", "valuation", "facility management", "facility manager", "facilities", "realtor", "letting", "estate agent"] },
  { id: "health", name: "Health care", words: ["hospital", "clinic", "health", "healthcare", "medical", "medicine", "nurse", "nursing", "doctor", "physician", "pharmacy", "pharmacist", "pharmaceutical", "laboratory", "lab scientist", "radiographer", "physiotherapist", "dentist", "dental", "midwife", "hmo", "primary health care", "teaching hospital", "optometrist", "dietitian", "public health", "community health", "caregiver"] },
  { id: "education", name: "Education", words: ["school", "teacher", "teaching", "lecturer", "university", "polytechnic", "college of education", "academy", "education", "educator", "tutor", "principal", "headteacher", "head teacher", "nursery", "ubec", "subeb", "waec", "neco", "jamb", "instructor"] },
  { id: "law", name: "Law and justice", words: ["law", "legal", "lawyer", "solicitor", "barrister", "counsel", "attorney", "chambers", "law firm", "litigation", "judiciary", "court", "magistrate", "paralegal", "arbitration", "mediation", "notary"] },
  { id: "public", name: "Public service and government", words: ["ministry", "federal", "state government", "civil service", "civil servant", "local government", "lga", "parastatal", "government", "public service", "house of assembly", "secretariat", "mda", "permanent secretary", "administrative officer", "commission", "agency", "police", "army", "navy", "air force", "customs", "immigration", "nysc", "inec", "firs"] },
  { id: "ngo", name: "NGOs and international development", words: ["ngo", "non-profit", "nonprofit", "not-for-profit", "foundation", "charity", "humanitarian", "international development", "development partner", "programme officer", "program officer", "project officer", "monitoring and evaluation", "m&e", "meal", "donor", "grants", "ingo", "civil society", "relief"] },
  { id: "hr", name: "Human resources", words: ["hr", "human resources", "human resource", "people operations", "talent", "recruitment", "recruiter", "learning and development", "l&d", "personnel", "hrbp", "compensation", "employee relations", "industrial relations"] },
  { id: "marketing", name: "Marketing and sales", words: ["marketing", "marketer", "brand", "sales", "advertising", "advert", "digital marketing", "social media", "seo", "growth", "business development", "trade marketing", "product marketing", "market research", "customer acquisition"] },
  { id: "media", name: "Media, PR and communications", words: ["media", "journalist", "journalism", "reporter", "editor", "broadcaster", "broadcasting", "newspaper", "tv", "television", "radio", "communications", "public relations", "pr", "publicist", "corporate communications", "content", "copywriter", "publisher", "publishing"] },
  { id: "procurement", name: "Procurement and purchasing", words: ["procurement", "purchasing", "buyer", "sourcing", "vendor", "tender", "contracts", "bpp", "store", "storekeeper"] },
  { id: "logistics", name: "Logistics and supply chain", words: ["logistics", "supply chain", "warehouse", "transport", "fleet", "freight", "haulage", "courier", "distribution", "dispatch", "clearing and forwarding", "inventory", "shipping"] },
  { id: "risk", name: "Audit, risk and compliance", words: ["risk", "compliance", "internal audit", "internal control", "fraud", "aml", "kyc", "governance", "regulatory", "forensic", "control", "assurance"] },
  { id: "management", name: "Management and entrepreneurship", words: ["manager", "management", "director", "ceo", "md", "managing director", "executive", "founder", "co-founder", "entrepreneur", "business owner", "sme", "startup", "start-up", "administrator", "admin", "administration", "operations", "coo", "general manager", "supervisor", "team lead", "head of", "consulting", "consultancy", "consultant"] },
  { id: "aviation", name: "Aviation", words: ["aviation", "airline", "airport", "pilot", "cabin crew", "flight", "aircraft", "air traffic", "ground handling", "aeronautical", "aerospace"] },
  { id: "maritime", name: "Maritime and ports", words: ["maritime", "vessel", "seafarer", "marine", "port", "ports", "mariner", "ship", "shipping", "shipyard", "dockyard", "terminal operator"] },
  { id: "agriculture", name: "Agriculture and food", words: ["agriculture", "agricultural", "agric", "farm", "farmer", "farming", "agro", "agribusiness", "livestock", "poultry", "fishery", "fisheries", "aquaculture", "crop", "agronomist", "veterinary", "vet", "extension officer", "food science", "food processing", "irrigation"] },
  { id: "hospitality", name: "Hospitality and tourism", words: ["hotel", "hospitality", "restaurant", "catering", "caterer", "chef", "cook", "tourism", "travel", "events", "event planner", "resort", "front desk", "front office", "housekeeping", "food and beverage", "f&b", "eatery", "kitchen", "bartender", "waiter"] },
  { id: "manufacturing", name: "Manufacturing and FMCG", words: ["manufacturing", "factory", "plant", "production", "fmcg", "quality control", "quality assurance", "qa", "qc", "process", "packaging", "machine operator", "cement", "brewery", "breweries"] },
  { id: "security", name: "Security services", words: ["security", "loss prevention", "guard", "private security", "safety and security"] },
];

/**
 * Well-known Nigerian employers and kinds of employer, mapped to a sector.
 * `match` holds lowercase names or fragments found in an employer field.
 */
export const EMPLOYERS = [
  { match: ["gtbank", "gtco", "guaranty trust", "zenith", "access bank", "first bank", "firstbank", "uba", "united bank for africa", "fidelity", "stanbic", "fcmb", "union bank", "sterling bank", "wema", "ecobank", "polaris", "keystone", "unity bank", "providus", "globus", "titan trust", "premium trust", "parallex", "optimus bank", "lotus bank", "jaiz", "taj bank", "citibank", "standard chartered", "heritage bank", "cbn", "central bank", "boi", "bank of industry", "development bank of nigeria", "afreximbank", "afdb", "lapo", "ab microfinance", "accion", "nirsal", "nibss", "ndic"], sector: "banking" },
  { match: ["paystack", "flutterwave", "opay", "moniepoint", "interswitch", "palmpay", "kuda", "carbon", "fairmoney", "remita", "systemspecs", "etranzact", "cowrywise", "piggyvest", "paga"], sector: "banking" },
  { match: ["deloitte", "pwc", "pricewaterhousecoopers", "kpmg", "ernst & young", "ernst and young", "ey", "bdo", "grant thornton", "baker tilly", "pkf", "crowe", "mazars", "forvis mazars", "sia partners", "andersen", "firs", "federal inland revenue", "nigeria revenue service", "lirs", "internal revenue service", "auditor-general", "auditor general", "office of the accountant general"], sector: "accounting" },
  { match: ["aiico", "leadway", "axa mansard", "custodian", "cornerstone insurance", "nem insurance", "sovereign trust", "allianz", "coronation insurance", "heirs insurance", "consolidated hallmark", "naicom", "pencom", "stanbic ibtc pension", "arm pension", "premium pension", "pal pensions", "tangerine", "fidelity pension", "crusader sterling"], sector: "insurance" },
  { match: ["ngx", "nigerian exchange", "sec nigeria", "securities and exchange commission", "fmdq", "chapel hill denham", "stanbic ibtc asset", "arm", "meristem", "cardinalstone", "cordros", "afrinvest", "united capital", "fbnquest", "coronation", "vetiva", "rand merchant bank", "csd", "central securities clearing"], sector: "capital" },
  { match: ["andela", "microsoft", "google", "ibm", "oracle", "cisco", "huawei", "galaxy backbone", "nitda", "ndpc", "nigeria data protection", "softcom", "seamfix", "cyberspace", "chams", "sidmach", "computer warehouse", "zinox", "konga", "jumia", "ncs"], sector: "ict" },
  { match: ["mtn", "airtel", "glo", "globacom", "9mobile", "ihs", "american tower", "ericsson", "nokia", "zte", "ncc", "nigerian communications commission", "mainone", "ipnx", "spectranet", "smile communications", "starlink", "nigcomsat", "ntel", "phase3"], sector: "telecoms" },
  { match: ["nnpc", "nnpcl", "shell", "spdc", "snepco", "chevron", "exxonmobil", "mobil", "totalenergies", "total e&p", "agip", "naoc", "eni", "seplat", "oando", "nlng", "nigeria lng", "ncdmb", "nuprc", "nmdpra", "dpr", "aiteo", "heirs energies", "renaissance africa", "first e&p", "addax", "schlumberger", "slb", "halliburton", "baker hughes", "saipem", "dangote refinery", "conoil", "ardova", "mrs oil", "11 plc", "pipelines and products marketing", "ppmc"], sector: "oil_gas" },
  { match: ["ikeja electric", "eko electricity", "ekedc", "aedc", "abuja electricity", "ibedc", "ibadan electricity", "phed", "port harcourt electricity", "kaduna electric", "jed", "enugu electricity", "tcn", "transmission company of nigeria", "nerc", "nemsa", "rea", "rural electrification", "egbin", "azura", "transcorp power", "mainstream energy", "niger delta power"], sector: "power" },
  { match: ["julius berger", "rcc", "setraco", "cccc", "china civil", "costain", "dantata", "arab contractors", "federal ministry of works", "ministry of works", "fha", "federal housing authority", "lekki", "eko atlantic", "landmark africa", "propertypro", "fmbn", "federal mortgage bank", "family homes"], sector: "construction" },
  { match: ["teaching hospital", "luth", "lasuth", "uch", "ucth", "uith", "abuth", "unth", "oauthc", "unth", "fmc", "federal medical centre", "general hospital", "specialist hospital", "reddington", "evercare", "lagoon hospital", "st nicholas", "nhia", "ministry of health", "primary health care", "phc", "ncdc", "nafdac", "emzor", "fidson", "may & baker", "gsk", "pharmacy", "hygeia", "avon hmo", "reliance health", "medplus", "healthplus"], sector: "health" },
  { match: ["university", "unilag", "unibadan", "ui", "oau", "unn", "abu", "ahmadu bello", "uniben", "unilorin", "uniport", "lasu", "covenant", "babcock", "pan-atlantic", "lagos business school", "polytechnic", "yabatech", "college of education", "secondary school", "primary school", "high school", "college", "academy", "montessori", "international school", "ubec", "subeb", "ministry of education", "waec", "neco", "jamb", "nuc", "trcn", "tetfund"], sector: "education" },
  { match: ["law firm", "chambers", "& co", "and partners", "llp", "aluko", "banwo", "templars", "udo udoma", "g. elias", "olaniwun", "aelex", "famsville", "judiciary", "high court", "court of appeal", "supreme court", "ministry of justice", "legal aid", "nigerian law school"], sector: "law" },
  { match: ["ministry", "federal ministry", "state ministry", "civil service", "local government", "lga", "secretariat", "house of assembly", "national assembly", "presidency", "state house", "governor's office", "head of service", "commission", "nigeria police", "army", "navy", "air force", "customs", "immigration", "nscdc", "fire service", "nysc", "inec", "efcc", "icpc", "cbn", "npc", "nbs", "nipost", "bpp", "fct administration", "fcta"], sector: "public" },
  { match: ["unicef", "undp", "unfpa", "unhcr", "ocha", "world health organization", "world bank", "usaid", "fcdo", "giz", "jica", "save the children", "msf", "medecins sans frontieres", "doctors without borders", "irc", "international rescue committee", "mercy corps", "oxfam", "action against hunger", "red cross", "ifrc", "icrc", "fhi 360", "jhpiego", "pathfinder", "cri", "catholic relief", "crs", "plan international", "christian aid", "actionaid", "gates foundation", "dangote foundation", "tony elumelu foundation", "macarthur", "ford foundation", "ngo", "foundation", "initiative"], sector: "ngo" },
  { match: ["dangote", "bua", "lafarge", "nestle", "unilever", "nigerian breweries", "guinness", "diageo", "international breweries", "pz cussons", "cadbury", "flour mills", "olam", "promasidor", "friesland", "wamco", "honeywell", "presco", "okomu", "nascon", "chi limited", "indomie", "dufil", "coca-cola", "nbc", "seven-up", "7up", "innoson", "beta glass"], sector: "manufacturing" },
  { match: ["dhl", "gig logistics", "gigl", "kobo360", "red star express", "fedex", "ups", "maersk", "msc", "cma cgm", "apm terminals", "npa", "nigerian ports authority", "nimasa", "nigerian shippers council", "jumia logistics", "sendbox", "kwik", "nrc", "nigerian railway"], sector: "logistics" },
  { match: ["npa", "nimasa", "maritime academy", "apm terminals", "ptml", "lekki port", "dockyard", "nnpc shipping"], sector: "maritime" },
  { match: ["air peace", "arik", "ibom air", "dana air", "azman", "overland airways", "united nigeria airlines", "united nigeria", "valuejet", "max air", "green africa", "faan", "ncaa", "nama", "nimet", "nsib", "nahco", "skyway", "saho", "emirates", "british airways", "qatar airways", "ethiopian airlines", "kenya airways"], sector: "aviation" },
  { match: ["ministry of agriculture", "fmard", "iita", "nirsal", "babban gona", "thrive agric", "farmcrowdy", "olam", "notore", "indorama", "zartech", "chi farms", "amo farm", "obasanjo farms", "agricultural development programme", "adp"], sector: "agriculture" },
  { match: ["eko hotel", "transcorp hilton", "hilton", "sheraton", "radisson", "marriott", "four points", "federal palace", "protea", "lagos continental", "chicken republic", "kilimanjaro", "mr bigg", "domino", "kfc", "dodo pizza", "ntda", "tourism", "wakanow", "travelstart"], sector: "hospitality" },
  { match: ["halogen", "kotlin security", "g4s", "securitas"], sector: "security" },
  { match: ["channels", "arise", "tvc", "nta", "frcn", "punch", "the guardian", "guardian newspapers", "vanguard", "thisday", "businessday", "premium times", "the nation", "daily trust", "leadership", "sahara reporters", "stears", "techcabal", "radio", "tv", "fm"], sector: "media" },
  { match: ["ogilvy", "noah's ark", "insight publicis", "x3m", "sterling 360", "rosabel", "dentsu", "zenith media", "mediacom", "mindshare"], sector: "marketing" },
  { match: ["accenture", "mckinsey", "bcg", "boston consulting", "bain", "phillips consulting", "dalberg", "workforce group", "kc gaming"], sector: "management" },
];

/** Builds one credential with sensible defaults. */
function c(o) {
  return {
    kind: "certification",
    region: "International",
    disciplines: [],
    minQualification: null,
    stage: "any",
    required: false,
    pricing: { type: "paid", note: "The awarding body's current exam, membership or registration fee varies. Check its official site before paying." },
    ...o,
  };
}

/**
 * Credentials. `roles` are matched against the job title and `disciplines`
 * against the degree discipline. `sectors` are ids from SECTORS.
 * `required` is true where practising in Nigeria legally needs it.
 * Optional `excludeRoles` lists job-title words that rule a credential out
 * (for example, "software" for engineering regulators).
 */
export const CREDENTIALS = [
  // ---------- Accounting, tax, audit ----------
  c({ id: "ican", name: "Chartered Accountant (ACA)", body: "Institute of Chartered Accountants of Nigeria (ICAN)", kind: "chartered", region: "Nigeria",
    sectors: ["accounting", "banking", "public", "risk", "insurance", "capital"], roles: ["accountant", "accounts", "audit", "auditor", "finance", "financial", "tax", "bursar", "controller", "cfo", "budget", "treasury", "reporting"],
    disciplines: ["accounting", "accountancy", "finance", "economics", "banking", "business", "actuarial"], minQualification: OND,
    why: "The best-known accounting qualification in Nigeria; many employers and regulators expect it for senior finance and audit posts.",
    path: "Foundation, Skills and Professional exam levels (exemptions for relevant degrees), plus practical experience, before admission as ACA.",
    url: "https://icanig.org" }),
  c({ id: "atswa", name: "Accounting Technician (ATSWA)", body: "Accounting Technicians Scheme West Africa, run under ICAN", region: "Nigeria",
    sectors: ["accounting"], roles: ["accounts clerk", "accounts assistant", "accounts officer", "bookkeeper", "cashier", "accounts", "account clerk"],
    disciplines: ["accounting", "accountancy", "business"], minQualification: SSCE, stage: "early",
    why: "A practical entry route into accounting work that can count towards exemptions in the ICAN exams.",
    path: "Three exam parts for O'Level holders, plus practical experience.",
    url: "https://icanig.org" }),
  c({ id: "anan", name: "Certified National Accountant (CNA)", body: "Association of National Accountants of Nigeria (ANAN)", kind: "chartered", region: "Nigeria",
    sectors: ["accounting", "public", "banking"], roles: ["accountant", "accounts", "audit", "auditor", "finance", "bursar", "tax", "budget"],
    disciplines: ["accounting", "accountancy", "finance"], minQualification: HND,
    why: "A chartered accounting status that is widely accepted in Nigerian public service and the private sector.",
    path: "Accounting degree or HND, then ANAN's professional programme (Nigerian College of Accountancy) and its exams.",
    url: "https://anan.org.ng" }),
  c({ id: "acca", name: "ACCA Qualification", body: "Association of Chartered Certified Accountants (ACCA)", kind: "chartered",
    sectors: ["accounting", "banking", "risk", "ngo", "oil_gas", "manufacturing"], roles: ["accountant", "accounts", "audit", "auditor", "finance", "financial", "tax", "controller", "reporting"],
    disciplines: ["accounting", "accountancy", "finance", "economics", "business"], minQualification: SSCE,
    why: "A global accounting qualification valued by multinationals, Big Four firms and NGOs in Nigeria, and useful for work abroad.",
    path: "Applied Knowledge, Applied Skills and Strategic Professional exams (degree exemptions possible), an ethics module and three years' practical experience.",
    url: "https://www.accaglobal.com" }),
  c({ id: "acca-dipifr", name: "Diploma in International Financial Reporting (DipIFR)", body: "Association of Chartered Certified Accountants (ACCA)",
    sectors: ["accounting", "banking", "insurance", "capital"], roles: ["financial reporting", "reporting", "accountant", "controller", "audit", "auditor"],
    disciplines: ["accounting", "accountancy", "finance"], minQualification: BSC, stage: "mid",
    why: "Shows IFRS expertise, which Nigerian listed and regulated companies must use for reporting.",
    path: "One exam; candidates need some accounting experience or a related qualification.",
    url: "https://www.accaglobal.com" }),
  c({ id: "cima", name: "Chartered Global Management Accountant (CGMA)", body: "Chartered Institute of Management Accountants (CIMA), part of AICPA & CIMA", kind: "chartered",
    sectors: ["accounting", "manufacturing", "telecoms", "oil_gas", "banking"], roles: ["management accountant", "finance analyst", "financial analyst", "fp&a", "budget", "cost", "controller", "finance business partner", "finance"],
    disciplines: ["accounting", "finance", "economics", "business"], minQualification: SSCE,
    why: "Suits finance roles that support business decisions, such as budgeting, costing and FP&A in FMCG, telecoms and multinationals.",
    path: "Certificate level (or exemptions), then Operational, Management and Strategic levels, each ending in a case study exam, plus experience.",
    url: "https://www.aicpa-cima.com" }),
  c({ id: "cpa-us", name: "US Certified Public Accountant (CPA)", body: "AICPA and NASBA (US state boards of accountancy)", kind: "licence",
    sectors: ["accounting", "risk"], roles: ["accountant", "audit", "auditor", "tax", "reporting", "controller"],
    disciplines: ["accounting", "accountancy", "finance"], minQualification: BSC, stage: "mid",
    why: "Respected by US multinationals and audit firms, and helpful for remote or international accounting roles.",
    path: "Credit-hour evaluation, four exam sections (taken at international test centres) and state licensing requirements.",
    url: "https://nasba.org" }),
  c({ id: "citn", name: "Chartered Tax Practitioner (ACTI)", body: "Chartered Institute of Taxation of Nigeria (CITN)", kind: "chartered", region: "Nigeria",
    sectors: ["accounting", "public", "law"], roles: ["tax", "taxation", "revenue", "accountant", "tax consultant", "tax officer", "transfer pricing"],
    disciplines: ["accounting", "accountancy", "law", "economics", "finance"], minQualification: OND,
    why: "The professional standard for tax practice in Nigeria; useful in revenue services, tax advisory and corporate tax teams.",
    path: "CITN's professional exams (exemptions for related degrees and qualifications), then induction as an associate member.",
    url: "https://citn.org" }),
  c({ id: "cipfa", name: "CIPFA Certificate/Diploma in IPSAS or Public Financial Management", body: "Chartered Institute of Public Finance and Accountancy (CIPFA)",
    sectors: ["public", "accounting", "ngo"], roles: ["public finance", "treasury", "budget", "accountant", "finance officer", "ipsas", "financial management"],
    disciplines: ["accounting", "accountancy", "finance", "public administration", "economics"], minQualification: HND, stage: "mid",
    why: "Fits public sector finance staff, since Nigerian governments report under IPSAS.",
    path: "Short certificates or diplomas assessed online; full CIPFA chartered membership takes longer.",
    url: "https://www.cipfa.org" }),
  c({ id: "cia", name: "Certified Internal Auditor (CIA)", body: "The Institute of Internal Auditors (IIA), with a chapter in Nigeria",
    sectors: ["risk", "accounting", "banking", "public", "insurance", "oil_gas"], roles: ["internal audit", "internal auditor", "audit", "auditor", "internal control", "control", "assurance"],
    disciplines: ["accounting", "accountancy", "finance"], minQualification: BSC, stage: "mid",
    why: "The leading internal audit credential; banks, regulators and large companies in Nigeria look for it in audit leaders.",
    path: "Three exam parts and a period of internal audit (or related) experience.",
    url: "https://www.theiia.org" }),
  c({ id: "cfe", name: "Certified Fraud Examiner (CFE)", body: "Association of Certified Fraud Examiners (ACFE)",
    sectors: ["risk", "banking", "accounting", "public", "insurance"], roles: ["fraud", "forensic", "investigator", "investigation", "audit", "auditor", "compliance", "anti-fraud"],
    disciplines: ["accounting", "law", "criminology", "finance"], minQualification: BSC, stage: "mid",
    why: "Valued in banks, fintechs, anti-corruption agencies and forensic audit teams that deal with fraud.",
    path: "ACFE membership, a four-section exam, and points from education and professional experience.",
    url: "https://www.acfe.com" }),

  // ---------- Banking, compliance, investment ----------
  c({ id: "cibn", name: "Associate of the Chartered Institute of Bankers (ACIB)", body: "Chartered Institute of Bankers of Nigeria (CIBN)", kind: "chartered", region: "Nigeria",
    sectors: ["banking"], roles: ["banker", "banking", "relationship", "relationship manager", "teller", "cashier", "credit", "loan", "branch", "treasury", "customer service", "operations officer", "trade finance", "retail"],
    disciplines: ["banking", "finance", "economics", "accounting", "business", "management"], minQualification: OND,
    why: "The core professional qualification for Nigerian bankers; it often supports promotion and is expected for senior bank roles.",
    path: "CIBN's professional exams at diploma and associate levels (exemptions for related degrees), then induction.",
    url: "https://www.cibng.org" }),
  c({ id: "cibn-mcp", name: "Microfinance Certification Programme", body: "Chartered Institute of Bankers of Nigeria (CIBN), with the Central Bank of Nigeria", region: "Nigeria",
    sectors: ["banking"], roles: ["microfinance", "loan officer", "credit officer", "field officer", "branch manager", "operations"],
    disciplines: [], minQualification: OND, stage: "early",
    why: "Aimed at microfinance bank staff and widely recognised for operations and management roles in that sector.",
    path: "Modular CIBN exams covering microfinance operations, credit and regulation; check current requirements with CIBN.",
    url: "https://www.cibng.org" }),
  c({ id: "aci-dealing", name: "ACI Dealing Certificate", body: "ACI – The Financial Markets Association",
    sectors: ["banking", "capital"], roles: ["treasury", "dealer", "fx", "forex", "money market", "trader", "trading", "fixed income"],
    disciplines: ["finance", "economics", "banking"], minQualification: BSC, stage: "early",
    why: "A standard credential for bank treasury and dealing room staff who trade money market and foreign exchange products.",
    path: "One exam on foreign exchange, money markets and the ACI Model Code.",
    url: "https://acifma.com" }),
  c({ id: "cams", name: "Certified Anti-Money Laundering Specialist (CAMS)", body: "Association of Certified Anti-Money Laundering Specialists (ACAMS)",
    sectors: ["banking", "risk", "capital", "insurance"], roles: ["compliance", "aml", "kyc", "financial crime", "anti-money laundering", "sanctions", "fraud", "cft", "nfiu"],
    disciplines: ["law", "finance", "accounting", "banking", "economics", "criminology"], minQualification: BSC, stage: "mid",
    why: "The best-known AML credential; Nigerian banks and fintechs want it for compliance roles because regulators watch AML closely.",
    path: "Eligibility points from education and experience, ACAMS membership, then one exam.",
    url: "https://www.acams.org" }),
  c({ id: "ica-compliance", name: "ICA Certificate or Diploma in Compliance / Anti Money Laundering", body: "International Compliance Association (ICA)",
    sectors: ["banking", "risk", "capital", "insurance"], roles: ["compliance", "aml", "kyc", "regulatory", "financial crime", "governance"],
    disciplines: ["law", "finance", "accounting", "banking"], minQualification: OND,
    why: "A UK-awarded compliance qualification, common among compliance officers in banks and fintechs.",
    path: "Certificate, Advanced Certificate or Diploma levels, assessed by exam or assignments.",
    url: "https://www.int-comp.org" }),
  c({ id: "cfa", name: "Chartered Financial Analyst (CFA)", body: "CFA Institute (with CFA Society Nigeria)", kind: "chartered",
    sectors: ["capital", "banking", "insurance"], roles: ["investment", "investment analyst", "equity analyst", "research analyst", "financial analyst", "portfolio", "asset", "fund manager", "equity", "research", "wealth", "treasury", "credit analyst", "valuation", "corporate finance", "relationship manager"],
    disciplines: ["finance", "economics", "accounting", "banking", "mathematics", "statistics", "actuarial"], minQualification: BSC, stage: "any",
    why: "The leading investment credential; strong for asset management, investment banking, research and treasury jobs in Nigeria and abroad.",
    path: "Three exam levels and qualifying work experience before using the charter.",
    url: "https://www.cfainstitute.org" }),
  c({ id: "cfa-esg", name: "Certificate in ESG Investing", body: "CFA Institute",
    sectors: ["capital", "banking", "insurance", "ngo"], roles: ["esg", "sustainability", "sustainable finance", "climate", "impact", "investment"],
    disciplines: ["finance", "economics", "environmental"], minQualification: BSC,
    why: "Useful as Nigerian banks and investors take on sustainable banking and ESG reporting work.",
    path: "One exam after self-study; no experience required.",
    url: "https://www.cfainstitute.org" }),
  c({ id: "frm", name: "Financial Risk Manager (FRM)", body: "Global Association of Risk Professionals (GARP)",
    sectors: ["banking", "risk", "capital", "insurance"], roles: ["risk", "market risk", "credit risk", "risk analyst", "risk manager", "treasury", "basel", "alm"],
    disciplines: ["finance", "economics", "mathematics", "statistics", "actuarial", "banking"], minQualification: BSC, stage: "mid",
    why: "The leading credential for credit, market and enterprise risk teams in banks and other financial institutions.",
    path: "Part I and Part II exams, then two years of relevant work experience.",
    url: "https://www.garp.org" }),
  c({ id: "cis", name: "Chartered Stockbroker (ACS)", body: "Chartered Institute of Stockbrokers (CIS), Nigeria", kind: "chartered", region: "Nigeria",
    sectors: ["capital"], roles: ["stockbroker", "broker", "dealer", "securities", "investment", "portfolio", "trader", "wealth", "capital market", "stockbroking"],
    disciplines: ["finance", "economics", "accounting", "banking"], minQualification: OND,
    why: "The professional body for stockbroking in Nigeria; dealing and broking roles on the exchange usually expect its membership.",
    path: "CIS professional exams (exemptions for related qualifications), then induction.",
    url: "https://cisinigeria.org" }),
  c({ id: "ciin", name: "Associate of the Chartered Insurance Institute of Nigeria (ACIIN)", body: "Chartered Insurance Institute of Nigeria (CIIN)", kind: "chartered", region: "Nigeria",
    sectors: ["insurance"], roles: ["insurance", "underwriter", "underwriting", "claims", "broker", "agent", "loss adjuster", "reinsurance", "pension", "takaful"],
    disciplines: ["insurance", "actuarial", "finance", "economics", "business"], minQualification: SSCE,
    why: "The main professional qualification for Nigerian insurance staff; it supports careers in underwriting, claims and broking.",
    path: "Certificate, diploma and associate exam levels (exemptions for related degrees).",
    url: "https://www.ciinigeria.org" }),
  c({ id: "cii", name: "CII Diploma / Advanced Diploma in Insurance (ACII)", body: "Chartered Insurance Institute (CII), UK", kind: "chartered",
    sectors: ["insurance"], roles: ["insurance", "underwriter", "underwriting", "claims", "broker", "reinsurance"],
    disciplines: ["insurance", "actuarial", "finance"], minQualification: OND, stage: "mid",
    why: "A global insurance qualification valued by multinational insurers, brokers and reinsurers.",
    path: "Unit-based exams towards the Diploma, then the Advanced Diploma and chartered status.",
    url: "https://www.cii.co.uk" }),
  c({ id: "ifoa", name: "Actuary (FIA/AIA)", body: "Institute and Faculty of Actuaries (IFoA), UK", kind: "chartered",
    sectors: ["insurance", "capital", "banking"], roles: ["actuary", "actuarial", "pricing", "reserving", "quantitative analyst", "pension"],
    disciplines: ["actuarial", "mathematics", "statistics", "economics", "physics"], minQualification: BSC,
    why: "Nigeria has few qualified actuaries, so those working towards IFoA exams are in demand at insurers, pension firms and regulators.",
    path: "Core and specialist exam series plus work-based skills; often several years.",
    url: "https://www.actuaries.org.uk" }),

  // ---------- Governance, management, directors ----------
  c({ id: "nim", name: "Chartered Manager / Member of the Nigerian Institute of Management (MNIM)", body: "Nigerian Institute of Management (Chartered)", kind: "chartered", region: "Nigeria",
    sectors: ["management", "public", "ngo", "manufacturing", "hospitality", "logistics"], roles: ["manager", "management", "supervisor", "admin", "administrator", "administrative", "head", "director", "coordinator", "team lead", "executive", "entrepreneur", "business owner", "owner", "founder", "ceo", "md"],
    disciplines: ["business", "management", "public administration"], minQualification: OND,
    why: "A widely recognised management credential in Nigeria, often counted for promotion in the public and private sectors.",
    path: "Membership grade based on qualifications and experience, sometimes after NIM's professional exams or courses.",
    url: "https://nimng.org" }),
  c({ id: "iod", name: "Institute of Directors Nigeria membership and director programmes", body: "Institute of Directors Nigeria (IoD Nigeria)", kind: "membership", region: "Nigeria",
    sectors: ["management", "banking", "capital", "insurance", "risk"], roles: ["director", "executive director", "managing director", "ceo", "md", "board", "chairman", "founder", "company secretary", "non-executive"],
    disciplines: [], minQualification: BSC, stage: "senior",
    why: "Gives board-level governance training and a network; regulators expect directors of banks and listed firms to know governance codes.",
    path: "Membership grade based on board or senior experience; director development courses run alongside.",
    url: "https://www.iodnigeria.org" }),
  c({ id: "icsan", name: "Chartered Secretary (ACIS)", body: "Institute of Chartered Secretaries and Administrators of Nigeria (ICSAN)", kind: "chartered", region: "Nigeria",
    sectors: ["law", "management", "banking", "capital", "public", "risk"], roles: ["company secretary", "secretary", "governance", "board", "legal", "administrator", "compliance", "corporate affairs"],
    disciplines: ["law", "business", "accounting", "public administration", "management"], minQualification: OND,
    why: "The recognised qualification for company secretaries and governance professionals in Nigerian companies.",
    path: "ICSAN's professional exam levels (exemptions for law and related degrees), then induction.",
    url: "https://icsan.org" }),
  c({ id: "cmi", name: "CMI Level 5/7 in Management and Leadership (Chartered Manager)", body: "Chartered Management Institute (CMI), UK",
    sectors: ["management", "ngo", "public"], roles: ["manager", "management", "team lead", "head", "supervisor", "director", "operations"],
    disciplines: [], minQualification: OND, stage: "mid",
    why: "An internationally recognised management qualification, useful in multinationals and NGOs.",
    path: "Assignment-based Level 5 or Level 7 awards through an approved centre; Chartered Manager status needs more experience.",
    url: "https://www.managers.org.uk" }),
  c({ id: "lbs-exec", name: "Executive and Owner-Manager programmes", body: "Lagos Business School (Pan-Atlantic University)", region: "Nigeria",
    sectors: ["management"], roles: ["founder", "co-founder", "entrepreneur", "business owner", "ceo", "md", "managing director", "general manager", "owner"],
    disciplines: [], minQualification: null, stage: "senior",
    why: "Respected executive education for Nigerian business owners and senior managers, with a strong alumni network.",
    path: "Part-time programmes of a few days to several months; admission by experience and interview.",
    url: "https://www.lbs.edu.ng" }),
  c({ id: "nipss", name: "Senior Executive Course (mni)", body: "National Institute for Policy and Strategic Studies (NIPSS), Kuru", region: "Nigeria",
    sectors: ["public"], roles: ["director", "permanent secretary", "deputy director", "assistant director", "commissioner", "general", "commandant"],
    disciplines: [], minQualification: BSC, stage: "senior",
    why: "A prestigious policy course for senior public servants and officers; the mni title is well regarded in government.",
    path: "Nomination by an employer or agency at senior level, then a residential course of several months.",
    url: "https://nipsskuru.gov.ng" }),

  // ---------- Project, quality, process ----------
  c({ id: "pmp", name: "Project Management Professional (PMP)", body: "Project Management Institute (PMI)",
    sectors: ["engineering", "construction", "oil_gas", "ict", "telecoms", "ngo", "power", "banking", "management", "manufacturing", "public"], roles: ["project", "project manager", "programme manager", "program manager", "project engineer", "project officer", "pmo", "delivery", "coordinator", "implementation"],
    disciplines: [], minQualification: null, stage: "mid",
    why: "The most recognised project management credential in Nigeria, often asked for in oil and gas, telecoms, tech, construction and NGO roles.",
    path: "35 hours of project management training plus three to five years of project experience (depending on education), then one exam.",
    url: "https://www.pmi.org" }),
  c({ id: "capm", name: "Certified Associate in Project Management (CAPM)", body: "Project Management Institute (PMI)",
    sectors: ["engineering", "construction", "ict", "ngo", "telecoms", "management"], roles: ["project", "project officer", "project assistant", "coordinator", "pmo"],
    disciplines: [], minQualification: OND, stage: "early",
    why: "A starting project management credential for people who do not yet have the experience PMP needs.",
    path: "23 hours of project management education, then one exam.",
    url: "https://www.pmi.org" }),
  c({ id: "prince2", name: "PRINCE2 Foundation / Practitioner", body: "PeopleCert (on behalf of AXELOS)",
    sectors: ["public", "ngo", "ict", "banking", "management"], roles: ["project", "project manager", "programme", "pmo", "delivery", "coordinator"],
    disciplines: [], minQualification: OND,
    why: "Common in UK-linked organisations, development programmes and some public sector projects.",
    path: "Foundation exam, then Practitioner exam; no experience needed.",
    url: "https://www.peoplecert.org" }),
  c({ id: "pmi-acp", name: "PMI Agile Certified Practitioner (PMI-ACP)", body: "Project Management Institute (PMI)",
    sectors: ["ict", "banking", "telecoms"], roles: ["agile", "scrum", "project manager", "delivery", "product", "product manager"],
    disciplines: [], minQualification: OND, stage: "mid",
    why: "Fits tech and fintech teams in Nigeria that run agile delivery.",
    path: "Agile training hours and agile project experience, then one exam.",
    url: "https://www.pmi.org" }),
  c({ id: "psm", name: "Professional Scrum Master (PSM I) or Certified ScrumMaster (CSM)", body: "Scrum.org or Scrum Alliance",
    sectors: ["ict", "banking"], roles: ["scrum master", "scrum", "agile", "product owner", "delivery", "project manager", "product manager"],
    disciplines: [], minQualification: null, stage: "early",
    why: "Widely asked for in Nigerian tech and fintech product teams.",
    path: "PSM I: one online exam; CSM: a two-day course and a test.",
    url: "https://www.scrum.org" }),
  c({ id: "lss-gb", name: "Six Sigma Green Belt (CSSGB)", body: "American Society for Quality (ASQ)",
    sectors: ["manufacturing", "oil_gas", "banking", "telecoms", "logistics", "health"], roles: ["quality", "process", "operations", "improvement", "production", "continuous improvement", "lean", "plant", "efficiency"],
    disciplines: ["engineering", "statistics", "industrial", "production"], minQualification: OND, stage: "mid",
    why: "Shows process improvement skills that FMCG, manufacturing, oil and gas and banking operations teams value.",
    path: "Work experience in the Six Sigma body of knowledge, then one exam (other recognised providers also certify).",
    url: "https://asq.org" }),
  c({ id: "lss-bb", name: "Six Sigma Black Belt (CSSBB)", body: "American Society for Quality (ASQ)",
    sectors: ["manufacturing", "oil_gas", "banking", "telecoms", "logistics"], roles: ["quality", "process", "operations", "continuous improvement", "lean", "transformation", "excellence"],
    disciplines: ["engineering", "statistics", "industrial"], minQualification: BSC, stage: "senior",
    why: "For people who lead improvement programmes; respected in plant and operations leadership.",
    path: "Completed Six Sigma projects and relevant experience, then one exam.",
    url: "https://asq.org" }),
  c({ id: "iso9001-la", name: "ISO 9001 Lead Auditor", body: "CQI and IRCA (Chartered Quality Institute)",
    sectors: ["manufacturing", "oil_gas", "construction", "health", "logistics"], roles: ["quality", "qa", "qc", "qhse", "quality assurance", "quality control", "auditor", "compliance", "iso"],
    disciplines: ["engineering", "science", "chemistry", "microbiology", "food science"], minQualification: OND, stage: "mid",
    why: "Fits quality roles in companies certified to ISO 9001, common in manufacturing and oil and gas services.",
    path: "A five-day certified course and exam through an approved training provider.",
    url: "https://www.quality.org" }),

  // ---------- HSE ----------
  c({ id: "nebosh-igc", name: "NEBOSH International General Certificate in Occupational Health and Safety", body: "NEBOSH (National Examination Board in Occupational Safety and Health), UK",
    sectors: ["oil_gas", "construction", "manufacturing", "power", "engineering", "logistics", "maritime"], roles: ["hse", "hse officer", "safety", "health and safety", "ehs", "qhse", "hsse", "safety officer", "site supervisor", "site manager", "facility", "facilities", "supervisor"],
    disciplines: [], minQualification: SSCE,
    why: "The most requested safety certificate in Nigerian oil and gas, construction and manufacturing job adverts.",
    path: "Course study, then an open-book exam and a practical risk assessment.",
    url: "https://www.nebosh.org.uk" }),
  c({ id: "nebosh-env", name: "NEBOSH Environmental Management Certificate", body: "NEBOSH, UK",
    sectors: ["oil_gas", "manufacturing", "construction", "power"], roles: ["environmental", "environment", "sustainability", "hse", "ehs", "qhse"],
    disciplines: ["environmental", "geography", "chemistry", "biology"], minQualification: OND,
    why: "Supports environmental officer roles in industries that face environmental impact and permit rules.",
    path: "Course study, then assessment by exam and a practical review.",
    url: "https://www.nebosh.org.uk" }),
  c({ id: "iosh-ms", name: "IOSH Managing Safely", body: "Institution of Occupational Safety and Health (IOSH), UK",
    sectors: ["oil_gas", "construction", "manufacturing", "logistics", "power", "hospitality"], roles: ["supervisor", "manager", "team lead", "site", "foreman", "operations"],
    disciplines: [], minQualification: null, stage: "early",
    why: "A short safety course for supervisors that many contractors and plants ask for.",
    path: "A few days of training with a short test and a risk assessment project.",
    url: "https://iosh.com" }),

  // ---------- Oil and gas ----------
  c({ id: "iwcf", name: "IWCF Well Control Certificate", body: "International Well Control Forum (IWCF)",
    sectors: ["oil_gas"], roles: ["drilling", "driller", "well", "toolpusher", "rig", "completion", "workover", "intervention", "wellsite", "derrickman"],
    disciplines: ["petroleum", "engineering", "geology"], minQualification: null,
    why: "Operators and drilling contractors normally require it for drilling and well staff, and it must be renewed regularly.",
    path: "Course and written and simulator assessments at a level matching your job, with periodic renewal.",
    url: "https://www.iwcf.org" }),
  c({ id: "bosiet", name: "BOSIET / FOET Offshore Safety Training", body: "OPITO",
    sectors: ["oil_gas", "maritime"], roles: ["offshore", "rig", "operator", "production", "marine", "drilling", "technician", "roustabout", "field"],
    disciplines: [], minQualification: null, stage: "early",
    why: "Needed before travelling offshore by helicopter on most Nigerian and international installations.",
    path: "A few days of approved training (sea survival, fire, first aid), refreshed with FOET.",
    url: "https://www.opito.com" }),
  c({ id: "api-inspector", name: "API Individual Certification (API 510 / 570 / 653)", body: "American Petroleum Institute (API)",
    sectors: ["oil_gas", "engineering", "manufacturing"], roles: ["inspector", "inspection", "integrity", "piping", "pressure vessel", "tank", "corrosion", "mechanical engineer", "asset integrity"],
    disciplines: ["engineering", "mechanical", "metallurgy", "materials"], minQualification: OND, stage: "mid",
    why: "Asked for in asset integrity and inspection roles at refineries, terminals and plants.",
    path: "Education plus inspection experience, then a closed-book exam on the relevant code.",
    url: "https://www.api.org" }),
  c({ id: "asnt-ndt", name: "NDT Level II / III Certification", body: "American Society for Nondestructive Testing (ASNT)",
    sectors: ["oil_gas", "engineering", "manufacturing", "aviation"], roles: ["ndt", "inspector", "inspection", "technician", "welding", "quality", "radiography"],
    disciplines: ["engineering", "physics", "metallurgy"], minQualification: OND,
    why: "Nondestructive testing technicians are hired by oil and gas service companies, fabrication yards and aviation maintenance.",
    path: "Method-specific training and experience hours, then exams (Level II through employer schemes, Level III through ASNT).",
    url: "https://www.asnt.org" }),
  c({ id: "spe", name: "Society of Petroleum Engineers membership", body: "Society of Petroleum Engineers (SPE), with Nigerian sections", kind: "membership",
    sectors: ["oil_gas"], roles: ["petroleum engineer", "reservoir", "production engineer", "drilling", "completion", "petroleum", "subsurface", "well"],
    disciplines: ["petroleum", "chemical", "engineering", "geology"], minQualification: null,
    why: "The main technical network for upstream engineers in Nigeria, with active student and professional sections.",
    path: "Annual membership; student rates available.",
    url: "https://www.spe.org" }),
  c({ id: "nape", name: "Nigerian Association of Petroleum Explorationists membership", body: "Nigerian Association of Petroleum Explorationists (NAPE)", kind: "membership", region: "Nigeria",
    sectors: ["oil_gas"], roles: ["geologist", "geophysicist", "geoscientist", "exploration", "seismic", "subsurface", "petrophysicist"],
    disciplines: ["geology", "geophysics", "geoscience", "physics"], minQualification: null,
    why: "The main Nigerian network for geoscientists in exploration and production.",
    path: "Annual membership; student membership available.",
    url: "https://nape.org.ng" }),

  // ---------- Power ----------
  c({ id: "nemsa", name: "Electrical installation competency certificate", body: "Nigerian Electricity Management Services Agency (NEMSA)", kind: "licence", region: "Nigeria",
    sectors: ["power", "construction", "engineering"], roles: ["electrician", "electrical", "installation", "lineman", "electrical technician", "electrical engineer", "wireman"],
    disciplines: ["electrical", "electronics"], minQualification: null, required: true,
    why: "NEMSA certifies electrical installation personnel, and power companies and contractors expect its competency certificate.",
    path: "Apply with your training records, then pass NEMSA's tests for your grade of competency.",
    url: "https://nemsa.gov.ng" }),

  // ---------- Engineering ----------
  c({ id: "coren", name: "COREN Registration (Engineer, Technologist, Technician or Craftsman)", body: "Council for the Regulation of Engineering in Nigeria (COREN)", kind: "licence", region: "Nigeria",
    sectors: ["engineering", "construction", "oil_gas", "power", "telecoms", "manufacturing"], roles: ["engineer", "engineering", "technologist", "technician", "craftsman"],
    excludeRoles: ["software", "data", "sales", "customer", "cloud", "devops", "site reliability", "machine learning", "ai", "prompt", "solutions", "support engineer", "frontend", "backend", "full stack", "fullstack", "qa engineer", "test engineer", "security engineer"],
    disciplines: ["engineering"], minQualification: OND, required: true,
    why: "Practising engineering in Nigeria legally requires COREN registration, and it is needed to sign off designs and projects.",
    path: "Accredited qualification plus supervised experience, then the professional review (graduates often register through NSE membership).",
    url: "https://coren.gov.ng" }),
  c({ id: "nse", name: "Corporate Member of the Nigerian Society of Engineers (MNSE)", body: "Nigerian Society of Engineers (NSE)", kind: "membership", region: "Nigeria",
    sectors: ["engineering", "construction", "oil_gas", "power", "telecoms", "manufacturing"], roles: ["engineer", "engineering", "graduate engineer", "project engineer"],
    excludeRoles: ["software", "data", "sales", "customer", "cloud", "devops", "site reliability", "machine learning", "ai", "prompt", "solutions", "support engineer", "frontend", "backend", "full stack", "fullstack", "qa engineer", "test engineer", "security engineer"],
    disciplines: ["engineering"], minQualification: BSC, stage: "early",
    why: "The main professional body for Nigerian engineers and the usual route to COREN registration as an engineer.",
    path: "Graduate membership, then corporate membership after supervised experience and a professional interview.",
    url: "https://www.nse.org.ng" }),
  c({ id: "ceng-uk", name: "Chartered Engineer (CEng)", body: "Engineering Council UK, through licensed institutions such as IET, IMechE or ICE", kind: "chartered",
    sectors: ["engineering", "oil_gas", "power", "construction", "telecoms"], roles: ["engineer", "engineering", "lead engineer", "principal engineer", "engineering manager"],
    excludeRoles: ["software", "data", "sales", "customer", "cloud", "devops", "site reliability", "machine learning", "ai", "prompt", "solutions", "support engineer", "frontend", "backend", "full stack", "fullstack", "qa engineer", "test engineer", "security engineer"],
    disciplines: ["engineering"], minQualification: BSC, stage: "senior",
    why: "An international mark of engineering competence, useful with multinationals and for work abroad.",
    path: "Membership of a licensed institution, evidence of competence against UK-SPEC, then a professional review interview.",
    url: "https://www.engc.org.uk" }),
  c({ id: "autodesk", name: "Autodesk Certified Professional (AutoCAD, Revit or Civil 3D)", body: "Autodesk",
    sectors: ["construction", "engineering", "real_estate"], roles: ["draughtsman", "draftsman", "drafter", "cad", "designer", "architect", "civil engineer", "structural", "bim", "design engineer"],
    disciplines: ["architecture", "engineering", "building", "civil"], minQualification: null, stage: "early",
    why: "Shows hands-on design software skills that architecture and engineering firms test for in interviews.",
    path: "One exam per product through an authorised test centre.",
    url: "https://www.autodesk.com/certification" }),

  // ---------- Built environment ----------
  c({ id: "niqs", name: "Registered Quantity Surveyor (MNIQS, QSRBN)", body: "Nigerian Institute of Quantity Surveyors (NIQS) and Quantity Surveyors Registration Board of Nigeria (QSRBN)", kind: "licence", region: "Nigeria",
    sectors: ["construction", "real_estate", "oil_gas"], roles: ["quantity surveyor", "qs", "cost engineer", "estimator", "cost consultant", "commercial manager", "contracts manager"],
    disciplines: ["quantity surveying", "building", "estate management"], minQualification: HND, required: true,
    why: "Quantity surveying practice in Nigeria needs QSRBN registration, which comes after NIQS membership.",
    path: "Accredited degree or HND, NIQS professional exams and experience, then QSRBN registration.",
    url: "https://www.niqs.org.ng" }),
  c({ id: "corbon", name: "Registered Builder (NIOB, CORBON)", body: "Nigerian Institute of Building (NIOB) and Council of Registered Builders of Nigeria (CORBON)", kind: "licence", region: "Nigeria",
    sectors: ["construction"], roles: ["builder", "building", "site manager", "construction manager", "site engineer", "project manager", "builder"],
    disciplines: ["building", "construction", "civil"], minQualification: HND, required: true,
    why: "Builders who manage building production in Nigeria need CORBON registration, and building control rules look for it.",
    path: "NIOB membership after its professional exams and experience, then CORBON's registration process.",
    url: "https://corbon.gov.ng" }),
  c({ id: "nia", name: "Registered Architect (MNIA, ARCON)", body: "Nigerian Institute of Architects (NIA) and Architects Registration Council of Nigeria (ARCON)", kind: "licence", region: "Nigeria",
    sectors: ["construction", "real_estate"], roles: ["architect", "architectural", "architecture", "design architect"],
    disciplines: ["architecture"], minQualification: MSC, required: true,
    why: "Only architects registered with ARCON can practise and sign drawings in Nigeria.",
    path: "Accredited architecture degree, supervised practice, then NIA professional exams and ARCON registration.",
    url: "https://www.nia.ng" }),
  c({ id: "niesv", name: "Registered Estate Surveyor and Valuer (ANIVS, RSV)", body: "Nigerian Institution of Estate Surveyors and Valuers (NIESV) and ESVARBON", kind: "licence", region: "Nigeria",
    sectors: ["real_estate", "construction", "banking"], roles: ["estate surveyor", "valuer", "valuation", "property", "real estate", "facility manager", "estate manager", "property manager"],
    disciplines: ["estate management", "real estate", "property"], minQualification: HND, required: true,
    why: "Valuations for banks, courts and government in Nigeria must be signed by an ESVARBON-registered estate surveyor.",
    path: "Estate management degree or HND, NIESV professional exams and experience, then ESVARBON registration.",
    url: "https://www.niesv.org.ng" }),
  c({ id: "nitp", name: "Registered Town Planner (MNITP, TOPREC)", body: "Nigerian Institute of Town Planners (NITP) and Town Planners Registration Council (TOPREC)", kind: "licence", region: "Nigeria",
    sectors: ["construction", "public", "real_estate"], roles: ["town planner", "urban planner", "planning officer", "urban planning", "physical planning", "regional planning"],
    disciplines: ["urban and regional planning", "town planning", "urban planning", "geography"], minQualification: HND, required: true,
    why: "Town planning practice and approvals in Nigeria need TOPREC registration.",
    path: "Accredited planning degree or HND, NITP professional exams and experience, then TOPREC registration.",
    url: "https://toprec.gov.ng" }),
  c({ id: "surcon", name: "Registered Surveyor (SURCON)", body: "Surveyors Council of Nigeria (SURCON)", kind: "licence", region: "Nigeria",
    sectors: ["construction", "real_estate", "oil_gas", "public"], roles: ["land surveyor", "surveyor", "geomatics", "gis", "survey", "cartographer", "hydrographic"],
    disciplines: ["surveying", "geoinformatics", "geomatics", "geography"], minQualification: HND, required: true,
    why: "Survey plans in Nigeria must be signed by a SURCON-registered surveyor.",
    path: "Accredited surveying qualification, supervised experience, then SURCON's professional exams.",
    url: "https://surcon.gov.ng" }),
  c({ id: "rics", name: "Member of the Royal Institution of Chartered Surveyors (MRICS)", body: "Royal Institution of Chartered Surveyors (RICS)", kind: "chartered",
    sectors: ["real_estate", "construction"], roles: ["quantity surveyor", "valuer", "surveyor", "property", "facility manager", "cost manager", "project manager", "real estate"],
    disciplines: ["quantity surveying", "estate management", "building", "real estate"], minQualification: BSC, stage: "mid",
    why: "An international mark for surveyors and property professionals, valued by multinational developers and consultancies.",
    path: "Assessment of Professional Competence (APC) after relevant degree and experience.",
    url: "https://www.rics.org" }),
  c({ id: "ifma-fmp", name: "Facility Management Professional (FMP)", body: "International Facility Management Association (IFMA)",
    sectors: ["real_estate", "management"], roles: ["facility", "facilities", "facility manager", "estate manager", "building manager", "maintenance manager"],
    disciplines: [], minQualification: OND, stage: "mid",
    why: "Fits the growing facility management sector serving Nigerian offices, estates and banks.",
    path: "Four course modules, each with an assessment.",
    url: "https://www.ifma.org" }),

  // ---------- Health ----------
  c({ id: "mdcn", name: "Full Registration and Annual Practising Licence (Doctors and Dentists)", body: "Medical and Dental Council of Nigeria (MDCN)", kind: "licence", region: "Nigeria",
    sectors: ["health"], roles: ["doctor", "medical officer", "physician", "surgeon", "dentist", "dental surgeon", "house officer", "resident doctor", "medical director", "gp", "general practitioner"],
    disciplines: ["medicine", "mbbs", "surgery", "dentistry"], minQualification: BSC, required: true,
    why: "Doctors and dentists need MDCN registration and an annual licence to practise in Nigeria.",
    path: "Provisional registration for housemanship, then full registration and yearly renewal with CPD.",
    url: "https://mdcn.gov.ng" }),
  c({ id: "npmcn", name: "Postgraduate Medical Fellowship (FMC / FWACS / FWACP)", body: "National Postgraduate Medical College of Nigeria, or West African Colleges of Physicians and Surgeons", kind: "chartered", region: "Nigeria",
    sectors: ["health"], roles: ["resident doctor", "resident", "registrar", "senior registrar", "medical officer", "doctor", "surgeon", "physician"],
    disciplines: ["medicine", "mbbs", "dentistry"], minQualification: BSC, stage: "mid",
    why: "Specialist training that leads to consultant posts in Nigerian teaching and specialist hospitals.",
    path: "Primary, part I and part II exams over a residency programme of several years.",
    url: "https://www.npmcn.edu.ng" }),
  c({ id: "nmcn", name: "Registered Nurse / Registered Midwife (RN, RM) licence", body: "Nursing and Midwifery Council of Nigeria (NMCN)", kind: "licence", region: "Nigeria",
    sectors: ["health"], roles: ["nurse", "nursing", "midwife", "midwifery", "matron", "nursing officer", "staff nurse", "public health nurse"],
    disciplines: ["nursing", "midwifery"], minQualification: null, required: true,
    why: "Nurses and midwives must hold a current NMCN licence to practise, and it is renewed periodically with CPD.",
    path: "Approved nursing or midwifery programme, NMCN licensing exam, then periodic licence renewal.",
    url: "https://nmcn.gov.ng" }),
  c({ id: "pcn", name: "Pharmacist Registration and Annual Licence", body: "Pharmacy Council of Nigeria (PCN)", kind: "licence", region: "Nigeria",
    sectors: ["health", "manufacturing"], roles: ["pharmacist", "pharmacy", "superintendent pharmacist", "clinical pharmacist", "pharmacy technician"],
    disciplines: ["pharmacy", "pharmaceutical"], minQualification: BSC, required: true,
    why: "Pharmacists and pharmacy technicians need PCN registration, and premises need a superintendent pharmacist.",
    path: "Pharmacy degree, internship and PCN's pre-registration exam, then annual licence renewal (technicians have their own scheme).",
    url: "https://pcn.gov.ng" }),
  c({ id: "mlscn", name: "Medical Laboratory Scientist Registration and Licence", body: "Medical Laboratory Science Council of Nigeria (MLSCN)", kind: "licence", region: "Nigeria",
    sectors: ["health"], roles: ["medical laboratory", "lab scientist", "laboratory scientist", "laboratory", "lab technician", "medical lab", "phlebotomist"],
    disciplines: ["medical laboratory", "laboratory science", "microbiology", "biochemistry"], minQualification: OND, required: true,
    why: "Medical laboratory scientists and technicians must register with MLSCN to practise.",
    path: "Accredited training and internship, then registration and periodic licence renewal.",
    url: "https://mlscn.gov.ng" }),
  c({ id: "rrbn", name: "Registered Radiographer", body: "Radiographers Registration Board of Nigeria (RRBN)", kind: "licence", region: "Nigeria",
    sectors: ["health"], roles: ["radiographer", "radiography", "sonographer", "imaging", "radiology technologist", "x-ray"],
    disciplines: ["radiography", "radiology"], minQualification: BSC, required: true,
    why: "Radiographers must register with RRBN to practise in Nigerian hospitals and diagnostic centres.",
    path: "Radiography degree and internship, then RRBN registration and licence renewal.",
    url: "https://rrbn.gov.ng" }),
  c({ id: "mrtb", name: "Registered Physiotherapist / Rehabilitation Therapist", body: "Medical Rehabilitation Therapists (Registration) Board of Nigeria (MRTB)", kind: "licence", region: "Nigeria",
    sectors: ["health"], roles: ["physiotherapist", "physiotherapy", "occupational therapist", "speech therapist", "rehabilitation", "physical therapist"],
    disciplines: ["physiotherapy", "occupational therapy", "speech"], minQualification: BSC, required: true,
    why: "Physiotherapists and other rehabilitation therapists need MRTB registration to practise.",
    path: "Accredited degree and internship, then registration and periodic renewal.",
    url: "https://mrtb.gov.ng" }),
  c({ id: "chprbn", name: "Registered Community Health Practitioner (CHEW, CHO)", body: "Community Health Practitioners Registration Board of Nigeria (CHPRBN)", kind: "licence", region: "Nigeria",
    sectors: ["health", "public", "ngo"], roles: ["community health", "chew", "cho", "community health officer", "community health extension worker", "health extension"],
    disciplines: ["community health", "public health"], minQualification: SSCE, required: true,
    why: "Community health workers in primary health care must register with CHPRBN.",
    path: "Approved community health training, then the board's exams and registration.",
    url: "https://chprbn.gov.ng" }),
  c({ id: "ehorecon", name: "Registered Environmental Health Officer", body: "Environmental Health Council of Nigeria (EHORECON)", kind: "licence", region: "Nigeria",
    sectors: ["health", "public"], roles: ["environmental health", "environmental health officer", "sanitation", "public health officer", "health inspector"],
    disciplines: ["environmental health", "public health"], minQualification: OND, required: true,
    why: "Environmental health practice (inspections, sanitation, food premises) requires registration with this council.",
    path: "Accredited environmental health programme, then registration and periodic renewal.",
    url: "https://ehorecon.gov.ng" }),
  c({ id: "bls-acls", name: "Basic Life Support (BLS) / Advanced Cardiovascular Life Support (ACLS)", body: "American Heart Association (through accredited training centres)",
    sectors: ["health", "aviation", "oil_gas"], roles: ["nurse", "doctor", "medical officer", "paramedic", "emergency", "icu", "theatre", "first aider", "cabin crew"],
    disciplines: ["medicine", "nursing"], minQualification: null, stage: "early",
    why: "Private hospitals, oil and gas clinics and employers abroad often require current life-support cards.",
    path: "One- or two-day course with hands-on skills test, renewed every two years.",
    url: "https://cpr.heart.org" }),
  c({ id: "vcn", name: "Veterinary Surgeon Registration", body: "Veterinary Council of Nigeria (VCN)", kind: "licence", region: "Nigeria",
    sectors: ["agriculture", "health"], roles: ["veterinary", "vet", "veterinarian", "veterinary doctor", "veterinary officer", "animal health"],
    disciplines: ["veterinary"], minQualification: BSC, required: true,
    why: "Veterinary surgeons must register with the VCN to practise in Nigeria.",
    path: "DVM degree, then the council's registration and annual practising licence.",
    url: "https://vcn.gov.ng" }),

  // ---------- Agriculture and food ----------
  c({ id: "nias", name: "Registered Animal Scientist", body: "Nigerian Institute of Animal Science (NIAS)", kind: "licence", region: "Nigeria",
    sectors: ["agriculture"], roles: ["animal scientist", "livestock", "poultry", "animal production", "feed", "farm manager", "fishery"],
    disciplines: ["animal science", "animal production", "agriculture"], minQualification: OND,
    why: "NIAS is the regulator for animal science practice, and its registration helps with livestock, feed and poultry jobs.",
    path: "Relevant qualification, then NIAS registration and its professional development requirements.",
    url: "https://nias.gov.ng" }),
  c({ id: "nifst", name: "Member of the Nigerian Institute of Food Science and Technology (MNIFST)", body: "Nigerian Institute of Food Science and Technology (NIFST)", kind: "membership", region: "Nigeria",
    sectors: ["manufacturing", "agriculture"], roles: ["food scientist", "food technologist", "quality", "food safety", "product development", "r&d", "qa", "qc"],
    disciplines: ["food science", "food technology", "microbiology", "biochemistry", "chemistry"], minQualification: OND,
    why: "The professional body for food scientists in Nigeria's food and beverage industry.",
    path: "Membership grade based on qualification and experience.",
    url: "https://www.nifst.org" }),
  c({ id: "food-safety", name: "Food Safety / HACCP Level 2-3", body: "Highfield Qualifications (through approved centres)",
    sectors: ["hospitality", "manufacturing", "agriculture"], roles: ["chef", "cook", "kitchen", "catering", "caterer", "food handler", "restaurant", "food safety", "quality", "production supervisor", "f&b"],
    disciplines: [], minQualification: null, stage: "early",
    why: "Hotels, quick service restaurants and food factories increasingly ask for documented food safety training.",
    path: "A short course and exam at an approved centre; Level 3 suits supervisors.",
    url: "https://www.highfieldqualifications.com" }),

  // ---------- Hospitality and aviation ----------
  c({ id: "ahlei", name: "AHLEI Hospitality Certifications (e.g. Certified Hospitality Supervisor)", body: "American Hotel & Lodging Educational Institute (AHLEI)",
    sectors: ["hospitality"], roles: ["hotel", "front desk", "front office", "receptionist", "housekeeping", "guest", "hospitality", "supervisor", "duty manager", "concierge", "reservations"],
    disciplines: ["hospitality", "tourism", "hotel"], minQualification: null,
    why: "International hotel chains in Lagos and Abuja recognise these certificates for guest service and supervisory roles.",
    path: "Online or classroom courses with an exam; higher titles need supervisory experience.",
    url: "https://www.ahlei.org" }),
  c({ id: "iata", name: "IATA Travel and Tourism / Airline Customer Service Diplomas", body: "International Air Transport Association (IATA)",
    sectors: ["aviation", "hospitality"], roles: ["travel agent", "ticketing", "reservations", "cabin crew", "ground handling", "airline", "travel consultant", "customer service agent", "passenger"],
    disciplines: [], minQualification: null, stage: "early",
    why: "Recognised by Nigerian airlines, ground handlers and travel agencies for customer-facing aviation roles.",
    path: "Self-study or classroom courses with an exam, at foundation and higher levels.",
    url: "https://www.iata.org/en/training" }),
  c({ id: "ncaa", name: "NCAA Personnel Licence (Pilot, Engineer, Air Traffic Controller, Dispatcher)", body: "Nigerian Civil Aviation Authority (NCAA)", kind: "licence", region: "Nigeria",
    sectors: ["aviation"], roles: ["pilot", "first officer", "captain", "aircraft maintenance", "ame", "licensed engineer", "air traffic", "flight dispatcher", "flight operations officer"],
    disciplines: ["aviation", "aeronautical", "aerospace"], minQualification: null, required: true,
    why: "Pilots, licensed aircraft engineers, air traffic controllers and dispatchers need an NCAA licence to work in Nigeria.",
    path: "Approved training, required hours and NCAA exams and checks, with medical and recurrent checks.",
    url: "https://ncaa.gov.ng" }),

  // ---------- Maritime and logistics ----------
  c({ id: "nimasa-coc", name: "Certificate of Competency (STCW)", body: "Nigerian Maritime Administration and Safety Agency (NIMASA)", kind: "licence", region: "Nigeria",
    sectors: ["maritime", "oil_gas"], roles: ["seafarer", "mariner", "master mariner", "deck officer", "marine engineer", "able seaman", "chief officer", "officer of the watch", "deckhand"],
    disciplines: ["marine", "nautical", "maritime"], minQualification: null, required: true,
    why: "Officers and ratings serving on vessels need STCW certificates endorsed by NIMASA.",
    path: "Approved maritime training and sea time, then NIMASA exams for each grade.",
    url: "https://nimasa.gov.ng" }),
  c({ id: "crffn", name: "Registered Freight Forwarder", body: "Council for the Regulation of Freight Forwarding in Nigeria (CRFFN)", kind: "licence", region: "Nigeria",
    sectors: ["logistics", "maritime"], roles: ["freight", "freight forwarder", "clearing agent", "clearing and forwarding", "customs broker", "customs agent", "shipping agent"],
    disciplines: [], minQualification: OND, required: true,
    why: "Freight forwarding and clearing practitioners at Nigerian ports and airports must register with CRFFN.",
    path: "Registration with relevant qualification or training, plus CRFFN's professional exams or courses.",
    url: "https://crffn.gov.ng" }),
  c({ id: "cilt", name: "CILT Certificate / Diploma in Logistics and Transport (MCILT)", body: "Chartered Institute of Logistics and Transport (CILT) Nigeria", kind: "chartered",
    sectors: ["logistics", "maritime", "aviation", "manufacturing", "oil_gas"], roles: ["logistics", "transport", "fleet", "supply chain", "warehouse", "distribution", "dispatch", "shipping", "haulage"],
    disciplines: ["transport", "logistics", "supply chain", "maritime"], minQualification: SSCE,
    why: "A widely recognised logistics and transport qualification in Nigeria, with routes to chartered status.",
    path: "Certificate, diploma and advanced diploma levels, then chartered membership with experience.",
    url: "https://ciltinternational.org" }),
  c({ id: "cips", name: "CIPS Diploma / Chartered Procurement (MCIPS)", body: "Chartered Institute of Procurement & Supply (CIPS), UK", kind: "chartered",
    sectors: ["procurement", "oil_gas", "manufacturing", "ngo", "logistics", "telecoms"], roles: ["procurement", "purchasing", "buyer", "sourcing", "supply chain", "contracts", "category manager", "vendor"],
    disciplines: [], minQualification: SSCE,
    why: "The most requested procurement qualification in multinational, oil and gas and NGO job adverts in Nigeria.",
    path: "Levels 2 to 6 by exam, then MCIPS with three years in a relevant role.",
    url: "https://www.cips.org" }),
  c({ id: "cipsmn", name: "Chartered Purchasing and Supply Management (CIPSMN)", body: "Chartered Institute of Purchasing and Supply Management of Nigeria (CIPSMN)", kind: "chartered", region: "Nigeria",
    sectors: ["procurement", "public"], roles: ["procurement", "purchasing", "buyer", "store", "storekeeper", "supply", "procurement officer", "tender"],
    disciplines: ["purchasing", "supply", "procurement", "business"], minQualification: OND,
    why: "The Nigerian professional body for procurement, recognised especially in government and public procurement roles.",
    path: "CIPSMN professional exams (exemptions for related qualifications), then induction.",
    url: "https://cipsmn.org" }),
  c({ id: "ascm-cscp", name: "Certified Supply Chain Professional (CSCP)", body: "Association for Supply Chain Management (ASCM)",
    sectors: ["logistics", "manufacturing", "procurement", "oil_gas"], roles: ["supply chain", "planning", "demand planner", "supply planner", "logistics", "inventory", "s&op", "operations"],
    disciplines: [], minQualification: BSC, stage: "mid",
    why: "Respected end-to-end supply chain credential in FMCG and manufacturing.",
    path: "A degree or experience requirement, then one exam.",
    url: "https://www.ascm.org" }),
  c({ id: "ascm-cpim", name: "Certified in Planning and Inventory Management (CPIM)", body: "Association for Supply Chain Management (ASCM)",
    sectors: ["manufacturing", "logistics"], roles: ["planner", "planning", "inventory", "materials", "production planning", "mrp", "warehouse"],
    disciplines: [], minQualification: OND, stage: "mid",
    why: "Fits production and inventory planning roles in factories and distribution companies.",
    path: "One exam (in two parts) after self-study.",
    url: "https://www.ascm.org" }),

  // ---------- HR ----------
  c({ id: "cipm", name: "Associate of the Chartered Institute of Personnel Management (ACIPM)", body: "Chartered Institute of Personnel Management of Nigeria (CIPM)", kind: "chartered", region: "Nigeria",
    sectors: ["hr"], roles: ["hr", "human resources", "human resource", "personnel", "people", "talent", "recruitment", "recruiter", "learning and development", "payroll", "hrbp", "compensation", "employee relations", "industrial relations"],
    disciplines: ["human resource", "industrial relations", "psychology", "business", "management", "sociology"], minQualification: OND, required: true,
    why: "CIPM regulates HR practice in Nigeria, and its membership is expected for HR roles in most organisations.",
    path: "CIPM professional exams (exemptions for related degrees) and experience, then induction and an annual practising licence.",
    url: "https://cipmnigeria.org" }),
  c({ id: "cipd", name: "CIPD Level 5 / Level 7 in People Management", body: "Chartered Institute of Personnel and Development (CIPD), UK", kind: "chartered",
    sectors: ["hr"], roles: ["hr", "human resources", "people", "talent", "learning and development", "l&d", "hrbp", "organisational development", "reward"],
    disciplines: ["human resource", "psychology", "business"], minQualification: OND, stage: "mid",
    why: "Globally recognised HR qualification, valued by multinationals and NGOs operating in Nigeria.",
    path: "Level 3, 5 or 7 assignments through an approved centre, with membership grades based on experience.",
    url: "https://www.cipd.org" }),
  c({ id: "shrm", name: "SHRM Certified Professional (SHRM-CP) / Senior Certified Professional (SHRM-SCP)", body: "Society for Human Resource Management (SHRM)",
    sectors: ["hr"], roles: ["hr", "human resources", "people", "talent", "hrbp", "hr manager", "hr generalist"],
    disciplines: ["human resource", "business", "psychology"], minQualification: null, stage: "mid",
    why: "A US credential that many Nigerian HR professionals add for international recognition.",
    path: "One exam; SCP needs more senior HR experience.",
    url: "https://www.shrm.org" }),
  c({ id: "hrci", name: "Professional in Human Resources – International (PHRi / SPHRi)", body: "HR Certification Institute (HRCI)",
    sectors: ["hr"], roles: ["hr", "human resources", "hr generalist", "hr manager", "people", "hrbp"],
    disciplines: ["human resource", "business"], minQualification: null, stage: "mid",
    why: "An international HR credential that is not tied to US law, so it suits HR practice outside the United States.",
    path: "HR experience depending on education level, then one exam.",
    url: "https://www.hrci.org" }),
  c({ id: "cptd", name: "Certified Professional in Talent Development (CPTD)", body: "Association for Talent Development (ATD)",
    sectors: ["hr", "education"], roles: ["learning and development", "l&d", "training", "trainer", "facilitator", "talent development", "instructional designer"],
    disciplines: [], minQualification: null, stage: "mid",
    why: "Fits learning and development and training roles in banks, telecoms and consulting firms.",
    path: "Experience in talent development, then a knowledge exam (an entry-level APTD is also available).",
    url: "https://www.td.org" }),

  // ---------- Marketing, PR, media ----------
  c({ id: "nimn", name: "Member of the National Institute of Marketing of Nigeria (MNIMN)", body: "National Institute of Marketing of Nigeria (NIMN)", kind: "chartered", region: "Nigeria",
    sectors: ["marketing"], roles: ["marketing", "marketer", "brand", "sales", "business development", "trade marketing", "product marketing", "market research", "relationship"],
    disciplines: ["marketing", "business", "mass communication"], minQualification: OND,
    why: "The statutory professional body for marketing practice in Nigeria; membership supports marketing careers and credibility.",
    path: "NIMN professional exams or membership by qualification and experience, then induction.",
    url: "https://nimn.com.ng" }),
  c({ id: "cim", name: "CIM Certificate / Diploma in Marketing (Chartered Marketer)", body: "Chartered Institute of Marketing (CIM), UK", kind: "chartered",
    sectors: ["marketing"], roles: ["marketing", "marketer", "brand", "digital marketing", "product marketing", "communications"],
    disciplines: ["marketing", "business"], minQualification: OND,
    why: "A global marketing qualification valued by FMCG multinationals and agencies.",
    path: "Foundation, Certificate and Diploma levels by assignment, with Chartered Marketer status through CPD.",
    url: "https://www.cim.co.uk" }),
  c({ id: "arcon", name: "Registered Advertising Practitioner", body: "Advertising Regulatory Council of Nigeria (ARCON)", kind: "licence", region: "Nigeria",
    sectors: ["marketing", "media"], roles: ["advertising", "advert", "media buyer", "media planner", "creative director", "copywriter", "account executive", "brand"],
    disciplines: ["mass communication", "advertising", "marketing"], minQualification: OND, required: true,
    why: "Advertising practice in Nigeria requires ARCON registration, and adverts need ARCON vetting.",
    path: "Registration with relevant qualification or experience, an induction programme, then annual renewal.",
    url: "https://advertcouncil.gov.ng" }),
  c({ id: "nipr", name: "Registered Public Relations Practitioner (MNIPR)", body: "Nigerian Institute of Public Relations (NIPR)", kind: "chartered", region: "Nigeria",
    sectors: ["media", "public", "marketing", "ngo"], roles: ["public relations", "pr", "communications", "corporate communications", "media relations", "publicist", "spokesperson", "information officer", "corporate affairs"],
    disciplines: ["mass communication", "public relations", "journalism", "english"], minQualification: OND, required: true,
    why: "NIPR regulates PR practice in Nigeria, and communications roles in government and companies expect its membership.",
    path: "NIPR professional exams or membership by qualification and experience, then induction.",
    url: "https://nipr.org.ng" }),
  c({ id: "cipr", name: "CIPR Professional Qualifications (Chartered PR Practitioner)", body: "Chartered Institute of Public Relations (CIPR), UK", kind: "chartered",
    sectors: ["media", "marketing", "ngo"], roles: ["public relations", "pr", "communications", "corporate communications", "media relations"],
    disciplines: ["mass communication", "public relations", "journalism"], minQualification: OND, stage: "mid",
    why: "An international PR qualification useful for multinational, embassy and NGO communications roles.",
    path: "Foundation, Professional and Diploma levels by assignment.",
    url: "https://www.cipr.co.uk" }),
  c({ id: "google-ads", name: "Google Ads and Google Analytics Certifications", body: "Google (Skillshop)",
    sectors: ["marketing", "media"], roles: ["digital marketing", "performance marketing", "ppc", "paid media", "growth", "media buyer", "seo", "analytics", "digital"],
    disciplines: [], minQualification: null, stage: "early",
    why: "Free certificates that show practical digital advertising skills to agencies and e-commerce companies.",
    path: "Free online learning and an exam for each product; renew yearly.",
    url: "https://skillshop.withgoogle.com" }),
  c({ id: "meta-blueprint", name: "Meta Certified Digital Marketing Associate", body: "Meta (Meta Blueprint)",
    sectors: ["marketing", "media"], roles: ["social media", "digital marketing", "community manager", "content", "growth", "media buyer"],
    disciplines: [], minQualification: null, stage: "early",
    why: "Shows skills with Facebook and Instagram advertising, which many Nigerian businesses rely on.",
    path: "One proctored exam after free online learning.",
    url: "https://www.facebook.com/business/learn/certification" }),
  c({ id: "hubspot", name: "HubSpot Inbound / Content Marketing Certification", body: "HubSpot Academy",
    sectors: ["marketing", "media"], roles: ["content", "content writer", "marketing", "inbound", "crm", "email marketing", "copywriter"],
    disciplines: [], minQualification: null, stage: "early",
    why: "Free certificates that help content and marketing staff show modern marketing skills.",
    path: "Free online course and exam.",
    url: "https://academy.hubspot.com" }),
  c({ id: "dmi", name: "Professional Diploma in Digital Marketing", body: "Digital Marketing Institute (DMI)",
    sectors: ["marketing"], roles: ["digital marketing", "marketing", "social media", "growth", "brand", "seo"],
    disciplines: ["marketing", "mass communication"], minQualification: null,
    why: "A structured digital marketing qualification for marketers moving from traditional to digital channels.",
    path: "Online modules, then one exam.",
    url: "https://digitalmarketinginstitute.com" }),
  c({ id: "nuj", name: "Nigeria Union of Journalists membership", body: "Nigeria Union of Journalists (NUJ)", kind: "membership", region: "Nigeria",
    sectors: ["media"], roles: ["journalist", "reporter", "editor", "correspondent", "broadcaster", "news", "presenter", "producer", "anchor"],
    disciplines: ["mass communication", "journalism"], minQualification: null,
    why: "The main professional union for Nigerian journalists; membership helps with accreditation and press access.",
    path: "Join through your media house's chapel or state council.",
    url: "https://nujnational.org" }),

  // ---------- Law and dispute resolution ----------
  c({ id: "nba", name: "Call to the Nigerian Bar and NBA practising membership", body: "Council of Legal Education (Nigerian Law School), Body of Benchmarks and Nigerian Bar Association (NBA)", kind: "licence", region: "Nigeria",
    sectors: ["law"], roles: ["lawyer", "legal", "counsel", "solicitor", "barrister", "attorney", "legal officer", "legal adviser", "legal practitioner", "litigation", "associate counsel"],
    disciplines: ["law", "llb"], minQualification: BSC, required: true,
    why: "Practising law in Nigeria requires a call to the Bar, enrolment at the Supreme Court and yearly NBA practising fees.",
    path: "LLB, Nigerian Law School and Bar Finals, call to the Bar, then yearly practising fees and CPD.",
    url: "https://nigerianbar.org.ng" }),
  c({ id: "ciarb", name: "Chartered Arbitrator pathway (ACIArb / MCIArb / FCIArb)", body: "Chartered Institute of Arbitrators (CIArb), Nigeria Branch", kind: "chartered",
    sectors: ["law", "construction", "oil_gas", "banking"], roles: ["lawyer", "arbitration", "arbitrator", "dispute", "counsel", "legal", "contracts", "claims", "quantity surveyor", "commercial manager"],
    disciplines: ["law", "quantity surveying", "engineering"], minQualification: BSC, stage: "mid",
    why: "Valued by lawyers, engineers and surveyors who handle commercial and construction disputes.",
    path: "Introductory course for Associate, then higher courses and awards for Member and Fellow.",
    url: "https://www.ciarb.org" }),
  c({ id: "icmc", name: "Chartered Mediator and Conciliator", body: "Institute of Chartered Mediators and Conciliators (ICMC), Nigeria", kind: "chartered", region: "Nigeria",
    sectors: ["law", "hr", "public", "ngo"], roles: ["mediator", "mediation", "conflict", "dispute", "lawyer", "legal", "industrial relations", "employee relations", "peacebuilding"],
    disciplines: ["law", "peace and conflict", "industrial relations"], minQualification: BSC,
    why: "Mediation is growing in Nigerian courts and workplaces, and ICMC accreditation shows formal training.",
    path: "Mediation skills accreditation course, then membership grades by experience.",
    url: "https://icmcnigeria.org" }),
  c({ id: "cipp-e", name: "Certified Information Privacy Professional/Europe (CIPP/E)", body: "International Association of Privacy Professionals (IAPP)",
    sectors: ["law", "ict", "risk", "banking"], roles: ["data protection", "privacy", "dpo", "data protection officer", "grc"],
    disciplines: ["law", "computer"], minQualification: BSC, stage: "mid",
    why: "Useful as Nigerian organisations work to comply with the Nigeria Data Protection Act and GDPR-style rules.",
    path: "Self-study or training, then one exam.",
    url: "https://iapp.org" }),

  // ---------- ICT: support, networking, cloud ----------
  c({ id: "comptia-a", name: "CompTIA A+", body: "CompTIA",
    sectors: ["ict"], roles: ["it support", "helpdesk", "help desk", "desktop support", "technician", "it officer", "it assistant", "service desk", "computer technician", "field engineer"],
    disciplines: ["computer"], minQualification: SSCE, stage: "early",
    why: "A strong entry credential for IT support jobs in banks, schools and offices.",
    path: "Two exams covering hardware, software, networking and troubleshooting.",
    url: "https://www.comptia.org" }),
  c({ id: "comptia-net", name: "CompTIA Network+", body: "CompTIA",
    sectors: ["ict", "telecoms"], roles: ["network", "network engineer", "network administrator", "noc", "it support", "infrastructure", "systems administrator"],
    disciplines: ["computer", "electrical", "electronics", "telecommunication"], minQualification: SSCE, stage: "early",
    why: "A vendor-neutral networking credential that suits ISPs, telecoms and corporate IT teams.",
    path: "One exam; A+ or some networking experience helps.",
    url: "https://www.comptia.org" }),
  c({ id: "ccna", name: "Cisco Certified Network Associate (CCNA)", body: "Cisco",
    sectors: ["telecoms", "ict", "banking"], roles: ["network", "network engineer", "network administrator", "noc", "infrastructure", "transmission", "ip", "systems engineer", "support engineer"],
    disciplines: ["computer", "electrical", "electronics", "telecommunication"], minQualification: OND, stage: "early",
    why: "The best-known networking certificate among Nigerian ISPs, telecoms operators and bank IT teams.",
    path: "One exam covering networking fundamentals, IP services, security and automation.",
    url: "https://www.cisco.com/site/us/en/learn/training-certifications/certifications/enterprise/ccna/index.html" }),
  c({ id: "ccnp", name: "Cisco Certified Network Professional (CCNP Enterprise)", body: "Cisco",
    sectors: ["telecoms", "ict"], roles: ["network engineer", "senior network", "network architect", "infrastructure", "core network", "ip", "noc"],
    disciplines: ["computer", "electrical", "electronics", "telecommunication"], minQualification: BSC, stage: "mid",
    why: "Marks senior network engineers at operators, data centres and large enterprises.",
    path: "A core exam plus one concentration exam.",
    url: "https://www.cisco.com/site/us/en/learn/training-certifications/certifications/enterprise/ccnp-enterprise/index.html" }),
  c({ id: "huawei-hcia", name: "Huawei Certified ICT Associate / Professional (HCIA / HCIP)", body: "Huawei (Huawei Talent)",
    sectors: ["telecoms", "ict"], roles: ["network", "network engineer", "rf", "transmission", "telecom", "datacom", "wireless", "5g", "lte", "noc", "field engineer"],
    disciplines: ["electrical", "electronics", "telecommunication", "computer"], minQualification: OND, stage: "early",
    why: "Much of Nigeria's telecom network runs on Huawei equipment, so these certificates are valued by operators and their vendors.",
    path: "One exam per track and level (Associate, then Professional and Expert).",
    url: "https://e.huawei.com/en/talent" }),
  c({ id: "aws-ccp", name: "AWS Certified Cloud Practitioner", body: "Amazon Web Services (AWS)",
    sectors: ["ict"], roles: ["cloud", "it", "developer", "software", "support", "sales engineer", "solutions", "devops"],
    disciplines: ["computer", "software", "information"], minQualification: null, stage: "early",
    why: "A first cloud credential that tech employers and fintechs recognise.",
    path: "One foundational exam; no experience needed.",
    url: "https://aws.amazon.com/certification/" }),
  c({ id: "aws-saa", name: "AWS Certified Solutions Architect – Associate", body: "Amazon Web Services (AWS)",
    sectors: ["ict"], roles: ["cloud", "solutions architect", "devops", "backend", "software engineer", "systems engineer", "infrastructure", "sre"],
    disciplines: ["computer", "software", "information"], minQualification: null, stage: "mid",
    why: "One of the most in-demand cloud certificates for Nigerian and remote tech jobs.",
    path: "One exam; hands-on AWS experience recommended.",
    url: "https://aws.amazon.com/certification/" }),
  c({ id: "azure-az900", name: "Microsoft Azure Fundamentals (AZ-900)", body: "Microsoft",
    sectors: ["ict", "banking"], roles: ["cloud", "it", "it officer", "systems", "support"],
    disciplines: ["computer", "information"], minQualification: null, stage: "early",
    why: "A starting cloud credential for organisations that use Microsoft 365 and Azure, which many Nigerian banks and firms do.",
    path: "One foundational exam.",
    url: "https://learn.microsoft.com/credentials/" }),
  c({ id: "azure-az104", name: "Microsoft Azure Administrator Associate (AZ-104)", body: "Microsoft",
    sectors: ["ict", "banking"], roles: ["cloud", "systems administrator", "infrastructure", "devops", "it manager", "cloud engineer", "sysadmin"],
    disciplines: ["computer", "information"], minQualification: null, stage: "mid",
    why: "Fits IT staff who run Microsoft cloud environments for enterprises.",
    path: "One exam; hands-on Azure experience recommended.",
    url: "https://learn.microsoft.com/credentials/" }),
  c({ id: "gcp-ace", name: "Google Cloud Associate Cloud Engineer", body: "Google Cloud",
    sectors: ["ict"], roles: ["cloud", "cloud engineer", "devops", "sre", "infrastructure", "data engineer", "backend"],
    disciplines: ["computer", "software"], minQualification: null, stage: "mid",
    why: "Shows hands-on skills on Google Cloud for startups and data teams that use it.",
    path: "One exam; hands-on experience recommended.",
    url: "https://cloud.google.com/learn/certification" }),
  c({ id: "rhcsa", name: "Red Hat Certified System Administrator (RHCSA)", body: "Red Hat",
    sectors: ["ict", "telecoms", "banking"], roles: ["linux", "systems administrator", "sysadmin", "devops", "infrastructure", "server"],
    disciplines: ["computer"], minQualification: null, stage: "mid",
    why: "A hands-on Linux credential valued by banks, telecoms and data centres.",
    path: "One practical, lab-based exam.",
    url: "https://www.redhat.com/en/services/certification/rhcsa" }),
  c({ id: "oracle-db", name: "Oracle Database Administrator Certified Professional (OCP)", body: "Oracle",
    sectors: ["ict", "banking"], roles: ["dba", "database administrator", "database", "oracle", "data engineer"],
    disciplines: ["computer"], minQualification: null, stage: "mid",
    why: "Many Nigerian banks and large firms run core systems on Oracle databases.",
    path: "Associate-level exam first, then the professional exam.",
    url: "https://education.oracle.com" }),
  c({ id: "itil", name: "ITIL 4 Foundation", body: "PeopleCert (on behalf of AXELOS)",
    sectors: ["ict", "banking", "telecoms"], roles: ["it service", "service desk", "it operations", "it manager", "service delivery", "service management", "it support", "infrastructure"],
    disciplines: [], minQualification: null,
    why: "Standard IT service management knowledge, often asked for in bank and telecom IT departments.",
    path: "One foundation exam; higher modules follow.",
    url: "https://www.peoplecert.org" }),
  c({ id: "cpn", name: "Registered Computer Professional (CPN)", body: "Computer Professionals (Registration Council of Nigeria) (CPN)", kind: "licence", region: "Nigeria",
    sectors: ["ict"], roles: ["software", "developer", "programmer", "it", "ict", "network", "systems", "database", "computer", "data", "cyber", "web"],
    disciplines: ["computer", "information technology", "software", "information systems"], minQualification: OND,
    why: "The legal register for computing professionals in Nigeria; government jobs and contracts increasingly ask for it.",
    path: "Registration with a relevant qualification or experience, CPN's professional exams where needed, then induction.",
    url: "https://cpn.gov.ng" }),
  c({ id: "ncs", name: "Nigeria Computer Society membership (MNCS)", body: "Nigeria Computer Society (NCS)", kind: "membership", region: "Nigeria",
    sectors: ["ict"], roles: ["software", "developer", "programmer", "it", "ict", "network", "systems", "computer", "cyber"],
    disciplines: ["computer", "information technology", "software"], minQualification: null,
    why: "The main professional society for Nigerian IT people, with conferences and networking.",
    path: "Membership grade based on qualification and experience.",
    url: "https://www.ncs.org.ng" }),

  // ---------- Cybersecurity, IT audit ----------
  c({ id: "comptia-sec", name: "CompTIA Security+", body: "CompTIA",
    sectors: ["ict", "banking", "telecoms"], roles: ["security", "cyber", "cybersecurity", "information security", "soc", "security analyst", "it officer", "network"],
    disciplines: ["computer", "information"], minQualification: SSCE, stage: "early",
    why: "The usual starting credential for cybersecurity jobs, including bank and fintech security teams.",
    path: "One exam; Network+ or two years of IT experience recommended.",
    url: "https://www.comptia.org" }),
  c({ id: "ceh", name: "Certified Ethical Hacker (CEH)", body: "EC-Council",
    sectors: ["ict", "banking"], roles: ["penetration", "pentester", "ethical hacker", "security analyst", "soc", "cyber", "cybersecurity", "red team", "vulnerability"],
    disciplines: ["computer"], minQualification: null, stage: "early",
    why: "Widely recognised in Nigerian job adverts for offensive security and security analyst roles.",
    path: "Official training or proven security experience, then one exam (a practical exam is optional).",
    url: "https://www.eccouncil.org" }),
  c({ id: "cissp", name: "Certified Information Systems Security Professional (CISSP)", body: "ISC2",
    sectors: ["ict", "banking", "telecoms", "risk"], roles: ["security", "cyber", "cybersecurity", "information security", "ciso", "security manager", "security architect", "grc"],
    disciplines: ["computer"], minQualification: null, stage: "senior",
    why: "A senior security credential that banks and regulators look for in security leads.",
    path: "Five years of security work across its domains (less with some degrees), then one exam and endorsement.",
    url: "https://www.isc2.org" }),
  c({ id: "cism", name: "Certified Information Security Manager (CISM)", body: "ISACA",
    sectors: ["ict", "banking", "risk"], roles: ["information security", "security manager", "ciso", "grc", "cyber", "risk", "security"],
    disciplines: [], minQualification: null, stage: "senior",
    why: "For people who run security programmes, with a management and governance focus.",
    path: "One exam plus five years of information security experience, including management.",
    url: "https://www.isaca.org" }),
  c({ id: "cisa", name: "Certified Information Systems Auditor (CISA)", body: "ISACA",
    sectors: ["risk", "banking", "accounting", "ict"], roles: ["it audit", "it auditor", "information systems audit", "is audit", "technology risk", "audit", "auditor", "control", "assurance", "grc"],
    disciplines: ["accounting", "computer", "information"], minQualification: null, stage: "mid",
    why: "The standard credential for IT audit; Big Four firms and banks hire for it heavily.",
    path: "One exam plus five years of IS audit, control or security experience (some waivers).",
    url: "https://www.isaca.org" }),
  c({ id: "crisc", name: "Certified in Risk and Information Systems Control (CRISC)", body: "ISACA",
    sectors: ["risk", "banking", "ict"], roles: ["it risk", "technology risk", "risk", "grc", "control", "operational risk"],
    disciplines: [], minQualification: null, stage: "senior",
    why: "Fits technology risk managers in banks and regulated firms.",
    path: "One exam plus three years of IT risk and control experience.",
    url: "https://www.isaca.org" }),
  c({ id: "iso27001", name: "ISO/IEC 27001 Lead Auditor or Lead Implementer", body: "PECB (and other accredited certification bodies)",
    sectors: ["ict", "banking", "risk", "telecoms"], roles: ["information security", "iso", "grc", "security", "it audit", "it risk"],
    disciplines: [], minQualification: null, stage: "mid",
    why: "Many Nigerian banks, fintechs and data centres hold ISO 27001 and need staff who can run or audit it.",
    path: "A five-day course and exam, then certification with relevant experience.",
    url: "https://pecb.com" }),

  // ---------- Data and business software ----------
  c({ id: "google-da", name: "Google Data Analytics Professional Certificate", body: "Google (on Coursera)",
    sectors: ["ict", "banking", "marketing", "ngo", "telecoms"], roles: ["data", "analyst", "data analyst", "business analyst", "mis", "reporting", "research", "insights", "m&e"],
    disciplines: ["statistics", "economics", "mathematics", "computer"], minQualification: null, stage: "early",
    why: "A practical start in spreadsheets, SQL and dashboards, skills now asked for in many roles.",
    path: "Self-paced online courses with a capstone project.",
    url: "https://grow.google/certificates/data-analytics/" }),
  c({ id: "pl-300", name: "Microsoft Power BI Data Analyst Associate (PL-300)", body: "Microsoft",
    sectors: ["ict", "banking", "telecoms", "manufacturing", "ngo"], roles: ["data", "analyst", "data analyst", "business intelligence", "bi", "mis", "reporting", "insights", "performance", "m&e", "financial analyst"],
    disciplines: ["statistics", "economics", "mathematics", "computer", "accounting"], minQualification: null,
    why: "Power BI is the most common dashboard tool in Nigerian banks and corporates, so this certificate is often asked for.",
    path: "One exam; hands-on Power BI practice recommended.",
    url: "https://learn.microsoft.com/credentials/" }),
  c({ id: "tableau", name: "Tableau Certified Data Analyst", body: "Tableau (Salesforce)",
    sectors: ["ict", "marketing", "banking"], roles: ["data", "analyst", "data analyst", "business intelligence", "bi", "visualization", "insights"],
    disciplines: ["statistics", "computer", "economics"], minQualification: null,
    why: "Shows dashboard skills in Tableau, used by many international and consulting teams.",
    path: "One exam (an entry-level Specialist exam is also available).",
    url: "https://www.tableau.com/learn/certification" }),
  c({ id: "ibm-ds", name: "IBM Data Science Professional Certificate", body: "IBM (on Coursera)",
    sectors: ["ict", "banking", "telecoms"], roles: ["data scientist", "data science", "machine learning", "ai", "data", "analyst", "quantitative"],
    disciplines: ["statistics", "mathematics", "computer", "physics", "economics"], minQualification: null, stage: "early",
    why: "A structured start in Python, SQL and machine learning for people moving into data science.",
    path: "Self-paced online courses with projects.",
    url: "https://www.coursera.org/professional-certificates/ibm-data-science" }),
  c({ id: "salesforce-admin", name: "Salesforce Certified Administrator", body: "Salesforce (Trailhead)",
    sectors: ["ict", "marketing", "banking"], roles: ["salesforce", "crm", "crm administrator", "crm analyst", "sales operations", "admin"],
    disciplines: [], minQualification: null, stage: "early",
    why: "CRM skills that are in demand for local and remote roles.",
    path: "Free Trailhead learning, then one proctored exam.",
    url: "https://trailhead.salesforce.com/credentials" }),
  c({ id: "sap", name: "SAP Certified Associate (e.g. Finance, Procurement, HCM)", body: "SAP",
    sectors: ["ict", "oil_gas", "manufacturing", "telecoms", "procurement"], roles: ["sap", "erp", "functional consultant", "erp analyst", "sap consultant", "business analyst"],
    disciplines: [], minQualification: null, stage: "mid",
    why: "Large Nigerian companies in oil and gas, FMCG and telecoms run SAP and hire certified consultants.",
    path: "SAP Learning courses, then one exam per module.",
    url: "https://learning.sap.com" }),
  c({ id: "mos-excel", name: "Microsoft Office Specialist: Excel (MOS)", body: "Microsoft (through Certiport)",
    sectors: ["management", "accounting", "public", "banking"], roles: ["admin", "administrator", "administrative", "secretary", "assistant", "clerk", "data entry", "receptionist", "front desk", "executive assistant", "personal assistant"],
    disciplines: [], minQualification: null, stage: "early",
    why: "Proves the Excel skills that office jobs test for, and is quick to earn.",
    path: "One practical exam at a Certiport test centre (Associate or Expert level).",
    url: "https://certiport.pearsonvue.com" }),
  c({ id: "asis-cpp", name: "Certified Protection Professional (CPP)", body: "ASIS International",
    sectors: ["security", "oil_gas", "banking", "management"], roles: ["security manager", "security officer", "security", "loss prevention", "protection", "corporate security", "security supervisor"],
    disciplines: [], minQualification: null, stage: "senior",
    why: "A respected credential for corporate security managers in oil and gas, banking and multinationals.",
    path: "Security management experience depending on education, then one exam (PSP and APP are other levels).",
    url: "https://www.asisonline.org" }),

  // ---------- NGO and development ----------
  c({ id: "pmd-pro", name: "Project Management for Development Professionals (PMD Pro)", body: "PM4NGOs",
    sectors: ["ngo"], roles: ["project", "programme", "program", "project officer", "programme officer", "program officer", "coordinator", "field officer", "project manager"],
    disciplines: [], minQualification: null, stage: "early",
    why: "Project management made for NGOs and recognised by international organisations working in Nigeria.",
    path: "Self-study, then an online exam at foundation or higher level.",
    url: "https://pm4ngos.org" }),
  c({ id: "meal-dpro", name: "MEAL DPro (Monitoring, Evaluation, Accountability and Learning)", body: "PM4NGOs",
    sectors: ["ngo", "public", "health"], roles: ["m&e", "meal", "monitoring", "evaluation", "monitoring and evaluation", "learning", "data", "research"],
    disciplines: ["statistics", "economics", "sociology", "public health"], minQualification: null, stage: "early",
    why: "Fits M&E jobs, which are among the most common NGO roles in Nigeria.",
    path: "Free guide, then an online exam.",
    url: "https://pm4ngos.org" }),
  c({ id: "ciof", name: "Certificate in Fundraising", body: "Chartered Institute of Fundraising, UK",
    sectors: ["ngo"], roles: ["fundraising", "fundraiser", "grants", "grant writer", "resource mobilisation", "partnerships", "donor relations", "business development"],
    disciplines: [], minQualification: null,
    why: "Gives NGO staff structured fundraising and grant skills, which every Nigerian non-profit needs.",
    path: "A course and an assessment through the institute or a partner.",
    url: "https://ciof.org.uk" }),

  // ---------- Education ----------
  c({ id: "trcn", name: "TRCN Registration and Teaching Licence", body: "Teachers Registration Council of Nigeria (TRCN)", kind: "licence", region: "Nigeria",
    sectors: ["education"], roles: ["teacher", "teaching", "headteacher", "head teacher", "principal", "vice principal", "educator", "tutor", "class teacher", "subject teacher", "proprietor"],
    disciplines: ["education", "nce", "pgde"], minQualification: OND, required: true,
    why: "Teaching in Nigerian schools requires TRCN registration and a licence, which schools are expected to check.",
    path: "A teaching qualification (NCE, B.Ed or PGDE), the Professional Qualifying Examination, then induction and licence renewal.",
    url: "https://trcn.gov.ng" }),
  c({ id: "celta", name: "Cambridge CELTA", body: "Cambridge English (Cambridge University Press & Assessment)",
    sectors: ["education"], roles: ["english teacher", "esl", "language teacher", "english tutor", "language tutor", "ielts tutor"],
    disciplines: ["english", "linguistics", "education", "languages"], minQualification: null,
    why: "The best-known English language teaching certificate for language schools and teaching abroad.",
    path: "An intensive four-week (or part-time) course with assessed teaching practice.",
    url: "https://www.cambridgeenglish.org/teaching-english/teaching-qualifications/celta/" }),
  c({ id: "google-educator", name: "Google Certified Educator (Level 1 / 2)", body: "Google for Education",
    sectors: ["education"], roles: ["teacher", "teaching", "tutor", "educator", "ict teacher", "instructor", "lecturer"],
    disciplines: [], minQualification: null, stage: "early",
    why: "Shows digital classroom skills that private and international schools in Nigeria value.",
    path: "Free online training, then an online exam.",
    url: "https://edu.google.com" }),
  c({ id: "fhea", name: "Fellowship of the Higher Education Academy (FHEA)", body: "Advance HE, UK",
    sectors: ["education"], roles: ["lecturer", "senior lecturer", "academic", "professor", "teaching fellow", "instructor"],
    disciplines: [], minQualification: MSC, stage: "mid",
    why: "Recognises university teaching quality and helps lecturers applying to international institutions.",
    path: "A written account of teaching practice against the UK framework, or an accredited programme.",
    url: "https://www.advance-he.ac.uk" }),
  c({ id: "montessori", name: "Montessori Teacher Diploma", body: "Association Montessori Internationale (AMI) or an accredited Montessori training centre",
    sectors: ["education"], roles: ["nursery", "early years", "montessori", "creche", "kindergarten", "pre-school", "preschool"],
    disciplines: ["early childhood", "education"], minQualification: null,
    why: "Many private nursery and primary schools in Nigeria follow a Montessori approach and prefer trained teachers.",
    path: "A diploma course with practical teaching, from an accredited centre.",
    url: "https://montessori-ami.org" }),
  c({ id: "ibm-skillsbuild", name: "IBM SkillsBuild digital credentials", body: "IBM SkillsBuild",
    sectors: ["ict", "banking", "health", "education", "ngo", "management", "marketing"],
    roles: ["data analyst", "cybersecurity", "project officer", "business analyst", "health information", "digital skills", "student"],
    disciplines: ["computer", "information technology", "statistics", "business", "health", "education", "communication"],
    minQualification: null, stage: "early", alwaysShowFree: true,
    why: "A free starting point for AI, cybersecurity, data analysis and workplace skills, with shareable IBM digital credentials on selected learning paths.",
    path: "Create a free SkillsBuild account, choose a career-relevant learning path and complete its credential requirements.",
    url: "https://skillsbuild.org/" }),
  c({ id: "cisco-netacad-free", name: "Cisco Networking Academy free course certificates and badges", body: "Cisco Networking Academy",
    sectors: ["ict", "telecoms", "engineering"], roles: ["it support", "network", "cybersecurity", "programmer", "software", "student"],
    disciplines: ["computer", "information technology", "telecommunications", "electrical engineering"],
    minQualification: null, stage: "early", alwaysShowFree: true,
    why: "Free self-paced introductions to cybersecurity, networking, programming, AI and digital skills; some courses provide a certificate or badge on completion.",
    path: "Choose a free course in the catalog and check its completion credential before enrolling.",
    url: "https://www.netacad.com/" }),
  c({ id: "freecodecamp", name: "freeCodeCamp certifications", body: "freeCodeCamp",
    sectors: ["ict"], roles: ["web developer", "software developer", "programmer", "data analyst", "developer", "student"],
    disciplines: ["computer science", "software engineering", "information technology", "mathematics"],
    minQualification: null, stage: "early", alwaysShowFree: true,
    why: "Project-based web development and data learning with free, shareable certifications after completing the required projects.",
    path: "Work through the curriculum and submit the required projects for each certification.",
    url: "https://www.freecodecamp.org/learn/" }),
  c({ id: "aws-educate", name: "AWS Educate learning badges", body: "Amazon Web Services (AWS Educate)",
    sectors: ["ict", "banking", "telecoms", "management"], roles: ["cloud", "developer", "data", "systems administrator", "it support", "student"],
    disciplines: ["computer science", "information technology", "engineering", "statistics"],
    minQualification: null, stage: "early", alwaysShowFree: true,
    why: "Free cloud learning and digital badges for students and early-career learners. These badges are separate from paid AWS Certification exams.",
    path: "Create a free AWS Educate account, complete a learning path and claim the badge offered for that path.",
    url: "https://aws.amazon.com/education/awseducate/" }),
  c({ id: "microsoft-learn", name: "Microsoft Learn achievement badges and Applied Skills", body: "Microsoft Learn",
    sectors: ["ict", "accounting", "banking", "education", "marketing", "management", "logistics"],
    roles: ["data analyst", "business analyst", "administrator", "developer", "it support", "student", "accountant"],
    disciplines: ["computer", "information technology", "accounting", "business", "statistics", "education"],
    minQualification: null, stage: "early", alwaysShowFree: true,
    why: "Free learning modules and shareable achievements; formal role-based Microsoft certification exams are separate and usually paid.",
    path: "Choose a Microsoft Learn path, complete its modules and check whether the target is a learning achievement, Applied Skill or paid exam certification.",
    url: "https://learn.microsoft.com/training/" }),
  c({ id: "gcp-pca", name: "Google Cloud Professional Cloud Architect", body: "Google Cloud",
    sectors: ["ict", "telecoms", "banking", "management"],
    roles: ["cloud architect", "solutions architect", "cloud engineer", "devops", "systems architect", "technology lead"],
    disciplines: ["computer science", "information technology", "engineering"], minQualification: null, stage: "senior",
    why: "A professional-level cloud credential for people who design Google Cloud solutions against security, reliability and business requirements.",
    path: "Prepare with the official learning path and exam guide; the provider recommends substantial hands-on cloud experience.",
    url: "https://cloud.google.com/learn/certification/cloud-architect",
    pricing: { type: "paid", amountUsd: 200, unit: "one exam attempt", sourceUrl: "https://cloud.google.com/learn/certification/cloud-architect", note: "Published exam fee before applicable taxes; local checkout pricing can differ." } }),
];

const PRICING = {
  "google-ads": { type: "free", note: "Google Skillshop offers free training and Google Ads certifications.", sourceUrl: "https://skillshop.withgoogle.com/googleads/" },
  hubspot: { type: "free", note: "HubSpot Academy advertises its core certifications as free; some software certification exercises require a Pro or Enterprise subscription.", sourceUrl: "https://academy.hubspot.com/certification-overview" },
  "ibm-skillsbuild": { type: "free", note: "Free learning paths and digital credentials on selected SkillsBuild courses.", sourceUrl: "https://skillsbuild.org/" },
  "cisco-netacad-free": { type: "free", note: "Free self-paced courses; check the course page to confirm whether a completion badge or certificate is included.", sourceUrl: "https://www.netacad.com/" },
  freecodecamp: { type: "free", note: "Free curriculum and project-based certifications.", sourceUrl: "https://www.freecodecamp.org/learn/" },
  "aws-educate": { type: "free", note: "Free cloud learning and badges; these are separate from paid AWS Certification exams.", sourceUrl: "https://aws.amazon.com/education/awseducate/" },
  "microsoft-learn": { type: "free", note: "Free learning modules and achievements; formal role-based certification exams are separate and usually paid.", sourceUrl: "https://learn.microsoft.com/training/" },
  "aws-ccp": { type: "paid", amountUsd: 100, unit: "one exam attempt", sourceUrl: "https://aws.amazon.com/certification/policies/before-testing/", note: "AWS lists Foundational exams at US$100; taxes may apply." },
  "aws-saa": { type: "paid", amountUsd: 150, unit: "one exam attempt", sourceUrl: "https://aws.amazon.com/certification/certified-solutions-architect-associate/", note: "AWS lists Associate exams at US$150; taxes may apply." },
  pmp: { type: "paid", amountUsd: 655, unit: "non-member exam attempt", sourceUrl: "https://www.pmi.org/certifications/project-management-pmp", note: "PMI lists US$655 full price and US$405 for members. Membership is separate; regional checkout and taxes may vary." },
  capm: { type: "paid", amountUsd: 300, unit: "non-member exam attempt", sourceUrl: "https://www.pmi.org/certifications/certified-associate-capm", note: "PMI lists US$300 full price and US$225 for members. Membership is separate; regional checkout and taxes may vary." },
  "azure-az900": { type: "paid", amountUsd: 99, unit: "one exam attempt", sourceUrl: "https://learn.microsoft.com/en-us/certifications/exams/az-900", note: "Microsoft's displayed price is based on the country or region where the exam is proctored; taxes and local pricing can differ." },
  "pl-300": { type: "paid", amountUsd: 165, unit: "one exam attempt", sourceUrl: "https://learn.microsoft.com/en-us/credentials/certifications/exams/pl-300", note: "Microsoft's displayed price is based on the country or region where the exam is proctored; taxes and local pricing can differ." },
  ccna: { type: "paid", amountUsd: 300, unit: "one exam attempt", sourceUrl: "https://www.cisco.com/site/us/en/learn/training-certifications/certifications/enterprise/ccna/index.html", note: "Cisco lists the CCNA exam at US$300; local currency, taxes and retakes can change the total." },
  cissp: { type: "paid", amountUsd: 749, unit: "one standard exam attempt", sourceUrl: "https://www.isc2.org/register-for-exam/isc2-exam-pricing", note: "ISC2 lists the standard CISSP exam at US$749 for Africa and most other regions; maintenance fees and taxes are separate." },
  cisa: { type: "paid", amountUsd: 810, unit: "non-member exam and application", sourceUrl: "https://www.isaca.org/credentialing/cisa", note: "Non-member estimate: US$760 exam plus US$50 application. ISACA lists a lower member exam rate; taxes and checkout currency may vary." },
  cism: { type: "paid", amountUsd: 810, unit: "non-member exam and application", sourceUrl: "https://www.isaca.org/credentialing/cism", note: "Non-member estimate: US$760 exam plus US$50 application. ISACA lists a lower member exam rate; taxes and checkout currency may vary." },
  crisc: { type: "paid", amountUsd: 810, unit: "non-member exam and application", sourceUrl: "https://www.isaca.org/credentialing/crisc", note: "Non-member estimate: US$760 exam plus US$50 application. ISACA lists a lower member exam rate; taxes and checkout currency may vary." },
  "gcp-ace": { type: "paid", amountUsd: 125, unit: "one standard exam attempt", sourceUrl: "https://cloud.google.com/learn/certification/cloud-engineer", note: "Google Cloud lists the standard exam fee before applicable taxes; local checkout pricing can differ." },
  "gcp-pca": { type: "paid", amountUsd: 200, unit: "one standard exam attempt", sourceUrl: "https://cloud.google.com/learn/certification/cloud-architect", note: "Google Cloud lists the standard exam fee before applicable taxes; local checkout pricing can differ." },
};

/** Returns a clear free/paid label and converts published USD exam fees using the app's current USD/NGN rate. */
export function credentialPricing(credential, usdNgn) {
  const info = { ...credential.pricing, ...(PRICING[credential.id] || {}) };
  if (info.type === "free") return { type: "free", amountNgn: 0, display: "Free · ₦0", note: info.note, sourceUrl: info.sourceUrl || credential.url };
  if (Number.isFinite(Number(info.amountUsd)) && Number(info.amountUsd) > 0 && Number.isFinite(Number(usdNgn)) && Number(usdNgn) > 0) {
    const amountNgn = Math.round(Number(info.amountUsd) * Number(usdNgn));
    return { type: "paid", amountNgn, amountUsd: Number(info.amountUsd), unit: info.unit || "one credential route", display: `About ₦${amountNgn.toLocaleString("en-NG")}`, note: info.note, sourceUrl: info.sourceUrl || credential.url, exchangeRate: Number(usdNgn) };
  }
  if (info.type === "paid") return { type: "paid", amountNgn: null, display: "Paid · fee varies", note: info.note || "Current exam, registration, membership or tuition fees vary by route. Check the official site.", sourceUrl: info.sourceUrl || credential.url };
  return { type: "unknown", amountNgn: null, display: "Fee not confirmed", note: info.note || "This credential's current fee has not been verified. Check the official provider before enrolling.", sourceUrl: info.sourceUrl || credential.url };
}

// ---------- Matching ----------

const SUFFIX = "(?:s|es|ed|er|ers|or|ors|ing|al|ant|ants|ion|ions|ist|ists|y|ies)?";
const reCache = new Map();

/** True when keyword `kw` appears in `text` as a word (or a simple inflection of it). */
function hasWord(text, kw) {
  if (!text || !kw) return false;
  let re = reCache.get(kw);
  if (!re) {
    const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    re = new RegExp(`(?:^|[^a-z0-9])${esc}${kw.length >= 4 ? SUFFIX : ""}(?![a-z0-9])`);
    reCache.set(kw, re);
  }
  return re.test(text);
}

function norm(s) {
  return String(s ?? "").toLowerCase().replace(/[‐-―]/g, "-").replace(/\s+/g, " ").trim();
}

function qualIndex(q) {
  const i = QUALIFICATIONS.indexOf(q);
  if (i < 0) return -1;
  return q === "Professional qualification" ? QUALIFICATIONS.indexOf(BSC) : i;
}

function stageFor(experience) {
  const e = norm(experience);
  if (!e) return null;
  if (/under 1|less than|^0|1-3|1 - 3|1 to 3/.test(e)) return "early";
  if (/10\+|10 \+|over 10|more than 10|10 years and/.test(e)) return "senior";
  if (/3-5|5-10|3 - 5|5 - 10|3 to 5|5 to 10/.test(e)) return "mid";
  const n = parseFloat(e);
  if (!Number.isNaN(n)) return n < 3 ? "early" : n < 10 ? "mid" : "senior";
  return null;
}

/** Sector ids found in a piece of text. */
function sectorsIn(text) {
  const out = [];
  if (!text) return out;
  for (const s of SECTORS) {
    if (hasWord(text, s.id.replace("_", " ")) || hasWord(text, norm(s.name)) || s.words.some((w) => hasWord(text, w))) out.push(s.id);
  }
  return out;
}

function employerSectors(employer) {
  const out = new Set();
  if (!employer) return out;
  for (const e of EMPLOYERS) if (e.match.some((m) => hasWord(employer, m))) out.add(e.sector);
  for (const id of sectorsIn(employer)) out.add(id);
  return out;
}

// Short names (acronyms) that identify exactly one credential, used to skip what a user already holds.
const ACRONYMS = (() => {
  const count = new Map();
  const per = CREDENTIALS.map((cr) => {
    const set = new Set((cr.name.match(/\b[A-Z][A-Z0-9+&/-]{1,}[a-z]?\b/g) || []).map((a) => a.toLowerCase()));
    for (const a of set) count.set(a, (count.get(a) || 0) + 1);
    return set;
  });
  return per.map((set) => [...set].filter((a) => count.get(a) === 1 && a.length >= 2));
})();

// The shortest opening words of each name (2+ words, 10+ letters) that no other credential's name shares.
const LEADS = (() => {
  const names = CREDENTIALS.map((cr) => norm(cr.name.replace(/\(.*?\)/g, " ")).split(" ").filter(Boolean));
  return names.map((words, i) => {
    for (let n = 2; n <= words.length; n++) {
      const lead = words.slice(0, n).join(" ");
      if (lead.length < 10) continue;
      if (!names.some((w, j) => j !== i && w.slice(0, n).join(" ") === lead)) return lead;
    }
    return null;
  });
})();

function alreadyHeld(cr, idx, held) {
  if (!held) return false;
  if (hasWord(held, cr.id) || hasWord(held, cr.id.replace(/-/g, " "))) return true;
  if (LEADS[idx] && held.includes(LEADS[idx])) return true;
  return ACRONYMS[idx].some((a) => hasWord(held, a));
}

function sectorLabel(id) {
  const s = SECTORS.find((x) => x.id === id);
  if (!s) return id;
  return /^[A-Z]{2}/.test(s.name) ? s.name : s.name.charAt(0).toLowerCase() + s.name.slice(1);
}

function article(w) {
  return /^[aeiou]/i.test(w) ? "an" : "a";
}

// Credentials that do the same job: holding one makes the others much less useful.
const EQUIVALENTS = [["ican", "anan", "atswa"], ["shrm", "hrci"], ["psm", "pmi-acp"], ["cia", "anan"]];

const FALLBACK_IDS = ["nim", "pmp", "google-da", "mos-excel", "pl-300"];

/**
 * Returns ranked credential suggestions for a working professional.
 * @param {{employer?: string, jobTitle?: string, industry?: string, qualification?: string,
 *          discipline?: string, experience?: string, certification?: string}} profile
 * @param {{limit?: number}} [options]
 * @returns {Array<object>} credentials with added `score` and `reasons`, best first.
 */
export function suggestCredentials(profile = {}, { limit = 8, includeAll = false } = {}) {
  const p = profile || {};
  const title = norm(p.jobTitle);
  const employer = norm(p.employer);
  const industry = norm(p.industry);
  const discipline = norm(p.discipline);
  const held = norm(p.certification);
  const stage = stageFor(p.experience);
  const qIdx = qualIndex(p.qualification);

  const strongSectors = new Set([...sectorsIn(industry), ...sectorsIn(title)]);
  const contextSectors = new Set([...sectorsIn(industry), ...employerSectors(employer)]);
  const sectors = new Set([...strongSectors, ...contextSectors]);

  const heldIdx = new Set();
  CREDENTIALS.forEach((cr, i) => { if (alreadyHeld(cr, i, held)) heldIdx.add(cr.id); });
  const covered = new Set();
  for (const group of EQUIVALENTS) if (group.some((id) => heldIdx.has(id))) group.forEach((id) => covered.add(id));

  const scored = [];
  CREDENTIALS.forEach((cr, idx) => {
    if (heldIdx.has(cr.id)) return;
    if (title && cr.excludeRoles && cr.excludeRoles.some((r) => hasWord(title, r))) return;

    let qualPenalty = 0;
    if (cr.minQualification && qIdx >= 0) {
      const gap = qualIndex(cr.minQualification) - qIdx;
      if (gap > 1) return;
      if (gap === 1) qualPenalty = -0.5;
    }

    const reasons = [];
    let score = 0;

    const roleHits = title ? cr.roles.filter((r) => hasWord(title, r)) : [];
    if (roleHits.length) {
      score += 3 * Math.min(roleHits.length, 2);
      reasons.push(`Matches your role as ${article(title)} ${title}`);
    }

    const sectorHit = cr.sectors.find((s) => strongSectors.has(s)) || cr.sectors.find((s) => sectors.has(s));
    const discHit = Boolean(discipline && cr.disciplines.length && cr.disciplines.some((d) => hasWord(discipline, d) || discipline.includes(d)));
    // For a licence, the right degree in the right sector counts as doing that job.
    const doesTheJob = roleHits.length > 0 || (cr.required && discHit && cr.sectors.some((x) => contextSectors.has(x)));

    if (sectorHit) {
      // A licence for a different profession should not rise just because the sector matches;
      // a sector known only from the employer counts a little less than one from the title or industry.
      score += cr.required && !doesTheJob ? 0.5 : strongSectors.has(sectorHit) ? 2 : 1.5;
      reasons.push(`Common in ${sectorLabel(sectorHit)}`);
    }

    if (discHit) {
      score += 1.5;
      reasons.push(`Fits your background in ${p.discipline.trim()}`);
    }

    if (cr.required && doesTheJob) {
      score += 2;
      reasons.push("Required to practise in Nigeria");
    }

    if (score > 0) {
      if (stage && cr.stage !== "any") {
        if (cr.stage === stage) {
          score += 0.5;
          reasons.push("Suits your career stage");
        } else if ((cr.stage === "senior" && stage === "early") || (cr.stage === "early" && stage === "senior")) {
          score -= 0.75;
        }
      }
      // Entry-level awards are less useful to graduates unless the role clearly calls for them.
      if (!roleHits.length && cr.stage === "early" && cr.minQualification === SSCE && qIdx >= qualIndex(BSC)) score -= 1.5;
      score += qualPenalty;
      if (covered.has(cr.id)) score -= 4;
    }

    if (score > 0) scored.push({ ...cr, score: Math.round(score * 10) / 10, reasons });
  });

  scored.sort((a, b) =>
    b.score - a.score ||
    (b.region === "Nigeria") - (a.region === "Nigeria") ||
    a.sectors.length - b.sectors.length);
  let ranked;
  if (scored.length) {
    // Drop weak filler once there are strong matches.
    const floor = scored[0].score * 0.4;
    ranked = includeAll ? scored : scored.filter((x) => x.score >= floor);
  } else {
    ranked = FALLBACK_IDS.map((id) => CREDENTIALS.findIndex((x) => x.id === id))
      .filter((i) => i >= 0 && !alreadyHeld(CREDENTIALS[i], i, held))
      .map((i) => ({ ...CREDENTIALS[i], score: 0.5, reasons: ["Useful in most roles"] }));
  }
  if (!includeAll) return ranked.slice(0, limit);

  // Keep the profile matches first, then surface free starter options and a broad browse list.
  // Items already held by the learner stay out of the recommendations.
  const seen = new Set(ranked.map((x) => x.id));
  const free = CREDENTIALS.filter((x) => x.alwaysShowFree && !seen.has(x.id) && !alreadyHeld(x, CREDENTIALS.indexOf(x), held))
    .map((x) => ({ ...x, score: 0.3, reasons: ["Free learning option"] }));
  for (const x of free) seen.add(x.id);
  const broad = CREDENTIALS.filter((x) => !seen.has(x.id) && !alreadyHeld(x, CREDENTIALS.indexOf(x), held))
    .map((x) => ({ ...x, score: 0, reasons: ["Explore this credential"] }));
  return [...ranked, ...free, ...broad].slice(0, limit);
}
