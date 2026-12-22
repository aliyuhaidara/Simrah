// v2.30 Every academic level and field of study, grouped, so a researcher picks their exact level instead of a merged
// one ("Master's (MSc / MA / MEd)"). Used by the research profile, new projects and project settings. "Other" lets
// them type their own.

export const LEVEL_GROUPS = [
  ["School and foundation", ["Secondary school project / extended essay", "A-Level / IJMB / JUPEB / Foundation", "Certificate / vocational (NVQ, City & Guilds)"]],
  ["Diplomas and associate degrees", ["Nigeria Certificate in Education (NCE)", "National Diploma (ND / OND)", "Higher National Diploma (HND)", "Diploma / Advanced Diploma", "Associate degree"]],
  ["Undergraduate", ["Bachelor's degree (BA / BSc / BEd / BEng / LLB)", "Bachelor's with Honours (Hons)", "Final year project", "Medicine (MBBS / MBChB / MD)", "Dentistry (BDS)", "Pharmacy (BPharm / PharmD)", "Nursing (BNSc / BSN)", "Professional bachelor's (BArch, BVSc, BTech)"]],
  ["Postgraduate taught", ["Postgraduate Certificate (PGCert)", "Postgraduate Diploma (PGD / PGDE)", "Master's by coursework (MA / MSc / MEd)", "Master of Research (MRes)", "Master of Business Administration (MBA)", "Master of Public Health (MPH)", "Master of Public Administration (MPA)", "Master of Laws (LLM)", "Master of Engineering (MEng)", "Master of Fine Arts (MFA)", "Master of Philosophy (MPhil)"]],
  ["Doctorate", ["Doctor of Philosophy (PhD / DPhil)", "PhD by publication", "Doctor of Education (EdD)", "Doctor of Business Administration (DBA)", "Professional Doctorate (DProf / DPA / DSW)", "Doctor of Public Health (DrPH)", "Doctor of Nursing Practice (DNP)", "Doctor of Psychology (PsyD / DClinPsy)", "Doctor of Engineering (EngD)", "Doctor of Juridical Science (SJD / JSD)", "Doctor of Medicine by research (MD res)", "Higher doctorate (DSc / DLitt / LLD)"]],
  ["Medical and specialist training", ["Residency (medical / dental)", "Fellowship (FWACS / FMCP / FRCS …)", "Specialist / consultant training"]],
  ["Academic staff", ["Graduate assistant / assistant lecturer", "Lecturer / Assistant professor", "Senior lecturer / Associate professor", "Reader / Principal research fellow", "Professor", "Emeritus professor", "Post-doctoral researcher", "Research assistant / associate", "Research fellow"]],
  ["Beyond the university", ["Clinical researcher", "Industry / R&D researcher", "Government / policy researcher", "NGO / development researcher", "Market / UX researcher", "Journalist / investigative researcher", "Independent researcher"]],
];

export const FIELD_GROUPS = [
  ["Agriculture and environment", ["Agricultural economics", "Agricultural extension", "Agronomy and crop science", "Animal science", "Fisheries and aquaculture", "Food science and technology", "Forestry and wildlife", "Soil science", "Veterinary medicine", "Environmental science", "Environmental management", "Climate change and sustainability", "Ecology", "Water resources"]],
  ["Architecture and built environment", ["Architecture", "Building technology", "Estate management / real estate", "Quantity surveying", "Urban and regional planning", "Surveying and geoinformatics", "Landscape architecture"]],
  ["Arts and humanities", ["English language", "Literature in English", "Linguistics", "African languages (Hausa, Yoruba, Igbo, Igala …)", "Arabic studies", "French", "Other modern languages", "History and international studies", "Philosophy", "Religious studies", "Islamic studies", "Christian religious studies", "Theatre and performing arts", "Music", "Fine and applied arts", "Film and media arts", "Archaeology", "Classics"]],
  ["Business and management", ["Accounting", "Auditing and forensic accounting", "Banking and finance", "Business administration", "Entrepreneurship", "Human resource management", "Insurance and actuarial science", "Marketing", "Operations and supply chain", "Project management", "Public administration", "Taxation", "Tourism and hospitality", "Office and information management"]],
  ["Computing and information", ["Computer science", "Software engineering", "Information technology", "Information systems", "Cybersecurity", "Data science", "Artificial intelligence and machine learning", "Computer networks", "Human-computer interaction", "Library and information science", "Archives and records management"]],
  ["Economics and development", ["Economics", "Development economics", "Econometrics", "Financial economics", "Health economics", "Development studies", "Islamic finance and economics"]],
  ["Education", ["Educational management and administration", "Curriculum and instruction", "Guidance and counselling", "Educational psychology", "Educational technology", "Early childhood education", "Science education", "Mathematics education", "Language education", "Adult and non-formal education", "Special needs education", "Physical and health education", "Vocational and technical education", "Higher education studies"]],
  ["Engineering", ["Aerospace engineering", "Agricultural and biosystems engineering", "Biomedical engineering", "Chemical engineering", "Civil and structural engineering", "Computer engineering", "Electrical and electronic engineering", "Environmental engineering", "Industrial and production engineering", "Materials and metallurgical engineering", "Mechanical engineering", "Mechatronics", "Mining engineering", "Petroleum and gas engineering", "Telecommunications engineering", "Marine engineering"]],
  ["Health and medicine", ["Medicine and surgery", "Public health", "Epidemiology", "Nursing science", "Midwifery", "Pharmacy and pharmaceutical sciences", "Pharmacology", "Medical laboratory science", "Radiography and medical imaging", "Physiotherapy", "Nutrition and dietetics", "Dentistry", "Optometry", "Anatomy", "Physiology", "Biochemistry (medical)", "Community health", "Health information management", "Health policy and management", "Mental health and psychiatry", "Paediatrics", "Obstetrics and gynaecology", "Global health"]],
  ["Law", ["Law (general)", "Constitutional and administrative law", "Criminal law and criminology", "Commercial and corporate law", "International law", "Human rights law", "Islamic law (Sharia)", "Environmental and energy law", "Intellectual property law", "Legal theory"]],
  ["Mathematics and statistics", ["Mathematics", "Applied mathematics", "Statistics", "Biostatistics", "Actuarial science", "Operations research"]],
  ["Natural sciences", ["Biology", "Botany / plant science", "Zoology", "Microbiology", "Biochemistry", "Biotechnology", "Genetics and molecular biology", "Chemistry", "Industrial chemistry", "Physics", "Applied physics / electronics", "Geology", "Geography", "Geophysics", "Meteorology", "Astronomy and space science", "Marine science"]],
  ["Psychology and behaviour", ["Psychology", "Clinical psychology", "Counselling psychology", "Industrial and organisational psychology", "Developmental psychology", "Cognitive science", "Behavioural science"]],
  ["Social sciences", ["Sociology", "Anthropology", "Political science", "International relations", "Peace and conflict studies", "Criminology and security studies", "Social work", "Demography and population studies", "Gender studies", "Mass communication", "Journalism", "Public relations and advertising", "Library science", "Geography (human)", "Sports science"]],
  ["Interdisciplinary", ["Science, technology and society", "Innovation studies", "Disaster and risk management", "Transport and logistics", "Energy studies", "Policy studies", "Monitoring and evaluation"]],
];

export const LEVELS = LEVEL_GROUPS.flatMap(([, l]) => l);
export const FIELDS = FIELD_GROUPS.flatMap(([, l]) => l);
export const OTHER = "__other";

/**
 * A grouped <select> with "Other (type it)": choosing Other shows a text box. Returns { el, value() }.
 * A saved value not in the list (typed before, or from an older version) is kept and shown as Other.
 */
export function groupedPicker(h, groups, current, { label = "Choose…", otherLabel = "Other (type it)", placeholder = "Type it", max = 120, onChange } = {}) {
  const all = groups.flatMap(([, l]) => l);
  const custom = !!current && !all.includes(current);
  const sel = h("select", { class: "input" }, h("option", { value: "" }, label),
    ...groups.map(([g, list]) => h("optgroup", { label: g }, ...list.map((o) => h("option", { value: o, selected: current === o }, o)))),
    h("option", { value: OTHER, selected: custom }, otherLabel));
  const other = h("input", { class: "input rs-other", maxlength: max, placeholder, value: custom ? current : "", hidden: !custom });
  const value = () => (sel.value === OTHER ? other.value.trim() : sel.value);
  sel.addEventListener("change", () => { other.hidden = sel.value !== OTHER; if (!other.hidden) other.focus(); onChange?.(value()); });
  other.addEventListener("input", () => onChange?.(value()));
  return { el: h("div", { class: "rs-picker" }, sel, other), value };
}
