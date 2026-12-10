// v1.44 what a working learner is aiming for, and the questions that fit each aim. Shared by the server
// (src/engine/profile.js: options, required details, Simrah's picture of the learner) and the profile form.
// The saved keys stay the same for every aim (certification, awardingBody, stage, examDate, skillFocus, targetRole);
// only the questions asked, their wording and the suggestions change.

const CERTS = ["ICAN", "ACCA", "CIMA", "CFA", "CITN", "ANAN", "CIBN", "CIPM", "CIS", "NIM", "PMP", "PRINCE2", "CISA", "CISM", "CISSP", "CIA (Internal Auditor)", "CIPS", "SHRM", "CIPD", "CPA", "FRM", "Six Sigma", "ITIL", "Scrum Master (CSM / PSM)", "Nursing & Midwifery (NMCN)", "Bar exams"];
const BODIES = ["NIM (Nigerian Institute of Management)", "CIPM (Personnel Management)", "CIBN (Bankers)", "ICAN (Chartered Accountants)", "ANAN (National Accountants)", "CITN (Taxation)", "NSE (Society of Engineers)", "COREN", "CIPS (Purchasing & Supply)", "CILT (Logistics & Transport)", "NIPR (Public Relations)", "APCON (Advertising)", "CIS (Stockbrokers)", "IoD Nigeria (Directors)", "NIQS (Quantity Surveyors)", "NIA (Architects)", "NITP (Town Planners)", "CIoD", "RICS", "CIM (Marketing)"];
const LICENCES = ["Nigerian Bar Final (Council of Legal Education)", "MDCN licensing exam (doctors)", "PCN pre-registration exam (pharmacists)", "NMCN licensing exam (nurses and midwives)", "MLSCN exam (medical laboratory)", "COREN registration (engineers)", "ARCON registration (architects)", "ESVARBON (estate surveyors and valuers)", "TRCN qualifying exam (teachers)", "RRBN (radiographers)", "Insurance licence (CIIN)", "SEC registration (capital market)", "NAICOM / NDIC compliance"];
const VENDOR = ["AWS Cloud Practitioner", "AWS Solutions Architect", "Microsoft Azure Fundamentals (AZ-900)", "Microsoft Azure Administrator (AZ-104)", "Google Cloud Associate Engineer", "Cisco CCNA", "CompTIA A+", "CompTIA Network+", "CompTIA Security+", "Certified Ethical Hacker (CEH)", "Oracle Database", "Salesforce Administrator", "Google Data Analytics", "Microsoft Power BI (PL-300)", "Microsoft Excel (MOS)", "Huawei HCIA", "Red Hat (RHCSA)", "Kubernetes (CKA)"];
const SKILLS = ["Excel and spreadsheets", "Data analysis", "Power BI or dashboards", "Report and proposal writing", "Public speaking and presentations", "Project management", "Digital marketing", "Coding", "AI tools at work", "Customer service", "Sales and negotiation", "Financial modelling", "Bookkeeping", "Cybersecurity basics", "Graphic design", "Leading a team", "Time management"];
const ROLES = ["Data analyst", "Product manager", "Software developer", "Cybersecurity analyst", "Project manager", "HR manager", "Financial analyst", "Digital marketer", "UX designer", "Business analyst", "Health informatics", "Teacher or trainer", "Consultant"];
const PROMO = ["Civil service promotion exam (Federal)", "Civil service promotion exam (State)", "Local government promotion exam", "Bank promotion interview", "Military or paramilitary promotion exam", "Police promotion exam", "Teaching service promotion (TESCOM / SUBEB)", "Health sector promotion interview", "Oil and gas competency assessment", "Company promotion interview"];
const LEAD = ["Leading a team", "Managing people", "Giving feedback", "Strategy and planning", "Decision making", "Communication", "Negotiation", "Managing change", "Running meetings", "Budgeting"];
const AWARDING = ["ICAN", "ACCA Global", "CIMA (AICPA & CIMA)", "CFA Institute", "CITN", "ANAN", "CIBN", "CIPM", "CIS", "NIM", "PMI (Project Management Institute)", "PeopleCert / AXELOS (PRINCE2, ITIL)", "ISACA (CISA, CISM)", "ISC2 (CISSP)", "IIA (Internal Auditors)", "CIPS", "SHRM", "CIPD", "GARP (FRM)", "Scrum Alliance / Scrum.org", "NMCN", "Council of Legal Education"];
const CERT_STAGES = ["Foundation / entry level", "Skills / intermediate level", "Professional / final level", "Level I", "Level II", "Level III", "Just registered", "Resitting a paper"];
const REGULATORS = ["Council of Legal Education", "MDCN (Medical and Dental Council)", "PCN (Pharmacy Council)", "NMCN (Nursing and Midwifery Council)", "MLSCN (Medical Laboratory Science Council)", "COREN", "ARCON", "ESVARBON", "TRCN", "RRBN", "CIIN", "SEC Nigeria", "NAICOM"];
const VENDORS = ["AWS", "Microsoft", "Google", "Cisco", "CompTIA", "EC-Council", "Oracle", "Salesforce", "Huawei", "Red Hat", "Linux Foundation (CNCF)", "ISC2", "ISACA"];
const VENDOR_LEVELS = ["Fundamentals / entry", "Associate", "Professional", "Expert", "Specialty"];
const PROMO_BY = ["Federal Civil Service Commission", "State Civil Service Commission", "Local Government Service Commission", "My bank's HR", "Nigerian Army, Navy or Air Force", "Nigeria Police Force", "Customs, Immigration, NSCDC, Correctional or FRSC", "TESCOM / SUBEB", "Hospital management board", "My company's HR"];
const GRADES = ["GL 06 to GL 07", "GL 07 to GL 08", "GL 08 to GL 09", "GL 09 to GL 10", "GL 10 to GL 12", "GL 12 to GL 13", "GL 13 to GL 14", "GL 14 to GL 15", "GL 15 to GL 16", "GL 16 to GL 17", "Officer II to Officer I", "Officer to Senior Officer", "Senior Officer to Manager", "Manager to Senior Manager", "Rank promotion (forces or police)"];
const UPSKILL_FOR = ["Do my job better", "Get promoted", "Move to a new role", "Earn more", "Start a side business", "Keep up with technology"];
const JOB_PREP = ["Interviews", "Aptitude tests", "My CV and cover letter", "Excel tests", "Assessment centres", "Case studies", "Salary negotiation", "LinkedIn profile"];
const CPD_LEFT = ["5 units", "10 units", "20 units", "30 units", "40 units or more", "10 hours", "20 hours", "40 hours", "Not sure"];
const LEAD_ROLES = ["Team lead or supervisor", "Manager", "Head of department", "Director", "General manager", "Executive (C-suite)", "Running my own business"];
const BUSINESS_TYPES = ["Food or catering", "Bakery", "Fashion and tailoring", "Beauty and salon", "Retail shop", "Online store", "Farming or agribusiness", "Logistics and delivery", "Consulting", "Tech or software", "Education or tutoring", "Real estate", "Health or pharmacy", "Events", "Manufacturing", "Import and export"];
const BUSINESS = ["Bookkeeping and records", "Pricing", "Marketing and social media", "Selling", "Raising money", "Tax and registration (CAC, FIRS)", "Hiring and managing staff", "Writing a business plan"];

/**
 * Each aim: a short line about it, and its questions. A question: key (where it's saved), label, placeholder or a
 * fixed list of choices (choose), suggestions to pick from (suggest), whether it's needed (need), and a hint.
 */
export const PRO_TRACKS = [
  { id: "Professional certification", ic: "award", blurb: "An exam-based qualification such as ICAN, ACCA, CFA or CIPM.",
    ask: [{ key: "certification", name: "Your certification", label: "Which certification?", placeholder: "e.g. ICAN, ACCA, CFA, CIPM", suggest: CERTS, need: true },
      { key: "awardingBody", label: "Awarding body (optional)", placeholder: "e.g. ICAN, ACCA Global, CFA Institute", suggest: AWARDING },
      { key: "stage", label: "Level or paper you're on (optional)", placeholder: "e.g. Skills level, Paper F7, Level II", suggest: CERT_STAGES },
      { key: "examDate", label: "Next exam date (optional)", type: "date" }] },
  { id: "Membership / chartered status", ic: "shield", blurb: "Becoming a member, chartered or a fellow of a professional institute.",
    ask: [{ key: "certification", name: "The institute or body", label: "Which institute or body?", placeholder: "e.g. NIM, CIPM, CIBN, NSE", suggest: BODIES, need: true },
      { key: "stage", label: "Grade you're working towards (optional)", choose: ["Student or graduate member", "Associate member", "Full member", "Chartered", "Fellow"] },
      { key: "examDate", label: "Interview, assessment or induction date (optional)", type: "date" }] },
  { id: "Licensing or regulatory exam", ic: "scale", blurb: "The exam or registration you need to practise: the Bar, MDCN, PCN, NMCN, COREN and others.",
    ask: [{ key: "certification", name: "The licence or exam", label: "Which licence or exam?", placeholder: "e.g. Nigerian Bar Final, PCN pre-registration exam", suggest: LICENCES, need: true },
      { key: "awardingBody", label: "Regulator (optional)", placeholder: "e.g. Council of Legal Education, MDCN, NMCN", suggest: REGULATORS },
      { key: "stage", label: "Attempt (optional)", choose: ["First attempt", "Resit", "Not booked yet"] },
      { key: "examDate", label: "Exam date (optional)", type: "date" }] },
  { id: "Vendor / technical certification", ic: "code", blurb: "Technology certifications such as AWS, Microsoft, Cisco, CompTIA or Google.",
    ask: [{ key: "certification", name: "Your certification", label: "Which certification?", placeholder: "e.g. AWS Solutions Architect, CCNA, Security+", suggest: VENDOR, need: true },
      { key: "awardingBody", label: "Vendor (optional)", placeholder: "e.g. AWS, Microsoft, Cisco, CompTIA", suggest: VENDORS },
      { key: "stage", label: "Level (optional)", placeholder: "e.g. Associate, or the exam code: SAA-C03", suggest: VENDOR_LEVELS },
      { key: "examDate", label: "Exam date (optional)", type: "date" }] },
  { id: "Promotion exam or interview", ic: "trend", blurb: "A promotion exam, board or interview at work: civil service, banks, the forces, teaching and more.",
    ask: [{ key: "certification", name: "The exam or interview", label: "Which exam or interview?", placeholder: "e.g. Civil service promotion exam (Federal)", suggest: PROMO, need: true },
      { key: "awardingBody", label: "Organised by (optional)", placeholder: "e.g. Federal Civil Service Commission, your HR", suggest: PROMO_BY },
      { key: "stage", label: "Your grade now and the one you want (optional)", placeholder: "e.g. GL 08 to GL 09, Officer II to Officer I", suggest: GRADES },
      { key: "examDate", label: "Exam or interview date (optional)", type: "date" }],
    hint: "Promotion exam prep in Grow has practice papers and a mock exam for your service." },
  { id: "Upskilling for my career", ic: "sparkle", blurb: "Getting better at skills for the job you have: no exam needed.",
    ask: [{ key: "skillFocus", name: "The skills you want to build", label: "Which skills do you want to build?", placeholder: "e.g. Excel, data analysis, report writing", suggest: SKILLS, many: true, need: true },
      { key: "stage", label: "Where you're starting (optional)", choose: ["Complete beginner", "I know the basics", "Fairly confident", "Advanced, polishing up"] },
      { key: "targetRole", label: "What it's for (optional)", placeholder: "e.g. do my job better, a promotion, a new role", suggest: UPSKILL_FOR }] },
  { id: "Changing careers", ic: "compass", blurb: "Moving into a new field or a different kind of work.",
    ask: [{ key: "targetRole", name: "The career you want to move into", label: "Which career do you want to move into?", placeholder: "e.g. Data analyst, Product manager, Health informatics", suggest: ROLES, need: true },
      { key: "skillFocus", label: "Skills you'll need (optional)", placeholder: "e.g. SQL, Excel, Power BI", suggest: SKILLS, many: true },
      { key: "stage", label: "Where you are now (optional)", choose: ["Just exploring", "Decided and learning", "Applying for roles"] }] },
  { id: "Getting a new job", ic: "briefcase", blurb: "Preparing for applications, aptitude tests and interviews.",
    ask: [{ key: "targetRole", name: "The job you are going for", label: "Which job are you going for?", placeholder: "e.g. Senior accountant, Software developer", suggest: ROLES, need: true },
      { key: "skillFocus", label: "What to sharpen (optional)", placeholder: "e.g. interviews, aptitude tests, my CV, Excel tests", suggest: JOB_PREP, many: true },
      { key: "examDate", label: "Interview or aptitude test date (optional)", type: "date" }] },
  { id: "Postgraduate study (MBA, Masters, PhD)", ic: "school", blurb: "An MBA, a master's, a PGD or a PhD, or getting ready to apply.",
    // v1.44.2 the degree, then the university from the list of Nigerian institutions, then the course and level, the
    // same details a university learner gives (so Find my courses works for them too). Saved as award, institution,
    // programme and level; the certification line reads "Master's degree in Economics".
    study: true,
    ask: [{ key: "study", type: "study", label: "Your programme", need: true,
      keys: [["award", "Your degree (PGD, master's, MBA or PhD)"], ["institution", "Your university"], ["programme", "Your course"], ["level", "Your level"]] },
      { key: "stage", label: "Where you are (optional)", choose: ["Planning to apply", "Applying", "Admitted", "In the programme", "Writing my thesis"] },
      { key: "examDate", label: "Entrance test or deadline (optional)", type: "date", hint: "GMAT, GRE, IELTS or the application deadline." }] },
  { id: "Continuing professional development (CPD)", ic: "refresh", blurb: "Keeping your licence or membership current with CPD units or hours.",
    ask: [{ key: "certification", name: "The body you report CPD to", label: "Which body do you report CPD to?", placeholder: "e.g. ICAN, NMCN, COREN, MDCN, PCN", suggest: [...BODIES, ...LICENCES], need: true },
      { key: "stage", label: "Units or hours you still need (optional)", placeholder: "e.g. 20 units by December", suggest: CPD_LEFT },
      { key: "examDate", label: "CPD deadline (optional)", type: "date" }],
    hint: "Your Study record (in Study) prints as a CPD log." },
  { id: "Leadership and management", ic: "group", blurb: "Leading people and teams well, new manager or senior leader.",
    ask: [{ key: "skillFocus", name: "What you want to get better at", label: "What do you want to get better at?", placeholder: "e.g. leading a team, giving feedback", suggest: LEAD, many: true, need: true },
      { key: "stage", label: "Your role now (optional)", choose: ["Hoping to lead soon", "New manager", "Manager", "Senior manager", "Director or owner"] },
      { key: "targetRole", label: "Role you're working towards (optional)", placeholder: "e.g. Head of Finance", suggest: LEAD_ROLES }] },
  { id: "Starting or growing a business", ic: "store", blurb: "Running your own business, on the side or full time.",
    ask: [{ key: "targetRole", name: "Your business or idea", label: "Your business or idea", placeholder: "e.g. a bakery, a logistics start-up, consulting", suggest: BUSINESS_TYPES, need: true },
      { key: "skillFocus", label: "What you need to learn (optional)", placeholder: "e.g. bookkeeping, pricing, marketing", suggest: BUSINESS, many: true },
      { key: "stage", label: "Where it is (optional)", choose: ["An idea", "Just started", "Running", "Growing or hiring"] }] },
];
export const TRACK_IDS = PRO_TRACKS.map((t) => t.id);
export const trackOf = (id) => PRO_TRACKS.find((t) => t.id === id) || null;
/** The details an aim can't do without, as [{ key, label }]. */
export const trackNeeds = (id) => (trackOf(id)?.ask || []).filter((q) => q.need).flatMap((q) => (q.keys ? q.keys.map(([key, label]) => ({ key, label })) : [{ key: q.key, label: q.name }]));
/** Every key an aim asks for (the others are cleared when the learner changes aim). */
export const trackKeys = (id) => [...(trackOf(id)?.ask || []).flatMap((q) => (q.keys ? q.keys.map(([k]) => k) : [q.key])), ...(trackOf(id)?.study ? ["certification"] : [])];
/** v1.44.2 aims that are a course of study (postgraduate): they carry the university details too. */
export const POSTGRAD_TRACK = "Postgraduate study (MBA, Masters, PhD)";
export const isPostgrad = (p) => (p?.role === "professional" || p?.role === "both") && p?.track === POSTGRAD_TRACK;
export const PRO_KEYS = ["certification", "awardingBody", "stage", "examDate", "skillFocus", "targetRole"];
