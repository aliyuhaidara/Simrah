/**
 * v1.27 promotion exams for working learners in Nigeria, in the public sector, health, education, the uniformed
 * services, the private sector and NGOs: the services and employers that promote by exam or assessment, and the papers
 * each one sits. A paper is taught like a school subject: one lesson per topic, written by the AI once and shared by
 * every learner who takes that paper (see syllabusFor in src/school.js, track "promo").
 *
 * What changes from year to year (the pass mark, how many questions, the weight of each paper, which grades sit an
 * exam and which only an interview) is set in each year's circular, so it is kept general on purpose. Lessons say
 * which document a rule comes from and ask the learner to check the current edition.
 */

/** The papers. `t` is the topic, `d` what the lesson covers. */
export const PAPERS = [
  {
    id: "psr", name: "Public Service Rules", emoji: "📘",
    blurb: "Appointment, promotion, discipline, leave, allowances and retirement, as the Public Service Rules set them out.",
    topics: [
      { t: "The Public Service Rules: what they are and who they cover", d: "Where the Rules come from, the latest edition, how they relate to the Constitution, circulars and an agency's own conditions of service, and how to find a rule quickly." },
      { t: "Appointment into the public service", d: "Who appoints at each grade, the Federal Character principle, qualifications and age limits, the letter of appointment, documents required, and the oath of secrecy." },
      { t: "Probation and confirmation of appointment", d: "The probation period, what is assessed, extending probation, confirmation, and what happens to an officer not confirmed." },
      { t: "Promotion, seniority and the Annual Performance Evaluation Report", d: "How vacancies, years on the grade, the performance report (APER) and the promotion exam or interview decide promotion, how seniority is worked out, and the effective date of promotion." },
      { t: "Transfers, postings, secondment and acting appointments", d: "The difference between them, who approves each, and an officer's rights and duties when moved." },
      { t: "Discipline: general misconduct", d: "What counts as general misconduct, query and reply, the steps before a penalty, and the penalties: warning, deferment of increment, withholding of increment, reduction in rank." },
      { t: "Serious misconduct, interdiction and suspension", d: "What counts as serious misconduct, interdiction and suspension and how they differ (including pay), the disciplinary committee, fair hearing, dismissal and termination, and appeals." },
      { t: "Leave of every kind", d: "Annual leave by grade, casual, sick, maternity and paternity leave, study leave with and without pay, leave of absence, and how leave is applied for and approved." },
      { t: "Hours of work, absence and conduct at work", d: "Official hours, lateness and absence without leave, dress and conduct, political activity, private business, gifts, and keeping official information confidential." },
      { t: "Salaries, increments and allowances", d: "The salary structure in use, the annual increment, arrears, and the main allowances (duty tour, transfer, leave grant), with the rules for claiming each." },
      { t: "Training and staff development", d: "In-service training, the training levy and policy, study leave and bonding, and how training ties in with promotion." },
      { t: "Medical care, accidents and welfare", d: "Medical attention, the National Health Insurance arrangements, injury on duty and compensation under the Employee's Compensation Act 2010." },
      { t: "Retirement, withdrawal and pensions", d: "Retirement age and years of service, voluntary and compulsory retirement, resignation and withdrawal, notice, the Contributory Pension Scheme under the Pension Reform Act 2014, and the benefits it pays." },
      { t: "Official communication and records", d: "Channels of communication, petitions and how they are handled, the handling of classified documents, and the Official Secrets Act." },
    ],
  },
  {
    id: "fr", name: "Financial Regulations and public finance", emoji: "💰",
    blurb: "Accounting officers, revenue, payments, stores, losses, audit and procurement in government.",
    topics: [
      { t: "The Financial Regulations and the officers who apply them", d: "Who the Accounting Officer, Sub-Accounting Officer, Head of Accounts and Revenue Collector are, their duties, and personal liability for public money." },
      { t: "The budget and the appropriation process", d: "How the budget is prepared, the Appropriation Act, warrants and releases, the Medium-Term Expenditure Framework, and the Fiscal Responsibility Act 2007." },
      { t: "Revenue: collection, receipts and the Treasury Single Account", d: "Collecting and receipting revenue, paying it in promptly, the Treasury Single Account (TSA), Remita, and offences around revenue." },
      { t: "Expenditure control and payment vouchers", d: "Commitment and expenditure control, the parts of a payment voucher, who prepares, checks, authorises and pays, and the documents that must support a payment." },
      { t: "Advances and imprests", d: "Kinds of advances, standing and special imprests, retiring an imprest, and what happens when it is not retired." },
      { t: "Cash, cheques and electronic payments", d: "Safe custody of cash, cash books, the end of cheque payments in favour of e-payment, GIFMIS and IPPIS, and bank reconciliation." },
      { t: "Stores: receipt, custody and issue", d: "Store records and ledgers, receiving and issuing stores, stock taking, and the Board of Survey." },
      { t: "Losses of funds and stores", d: "Reporting a loss, the Board of Enquiry, surcharge and write-off, and the officer's responsibility." },
      { t: "Public procurement", d: "The Public Procurement Act 2007, the Bureau of Public Procurement, thresholds and approving authorities, methods of procurement, the tenders board, and due process." },
      { t: "Audit and accountability", d: "Internal audit, the Auditor-General for the Federation, audit queries and how to answer them, the Public Accounts Committee, and the annual accounts." },
      { t: "Government accounting basics", d: "Cash and accrual accounting, IPSAS in Nigeria, the chart of accounts, votes and sub-heads, and the monthly transcript." },
    ],
  },
  {
    id: "handbook", name: "The civil service and office administration", emoji: "🏛️",
    blurb: "How the service is organised, the Civil Service Handbook, files, registries and office procedure.",
    topics: [
      { t: "The structure of the civil service", d: "Ministries, extra-ministerial departments and parastatals; the Head of the Civil Service, the Permanent Secretary, directors and departments; the cadres and grade levels." },
      { t: "The Federal Civil Service Commission and its work", d: "What the Commission does (appointment, promotion and discipline), its delegated powers, and the role of the Office of the Head of the Civil Service." },
      { t: "The Civil Service Handbook and the ethics of the service", d: "What the Handbook covers, the core values of the service (neutrality, loyalty, integrity, efficiency), and the duties of an officer." },
      { t: "Registry, files and records management", d: "Opening, numbering and moving files, the open and secret registries, file movement records, and electronic document management." },
      { t: "Office procedure and minuting on files", d: "How a minute is written on a file, for action and for information, referring matters up, and turning a file round on time." },
      { t: "Meetings, committees and minutes", d: "Calling a meeting, the agenda, the role of the chair and the secretary, quorum, and writing minutes that record decisions and actions." },
      { t: "Federal Character and representation", d: "The Federal Character principle, the Federal Character Commission, and how it shapes appointment and promotion." },
      { t: "Reform of the public service", d: "Major reforms and their aims: monetisation, IPPIS, the Integrated Personnel and Payroll Information System, performance management, and the federal civil service strategy and implementation plan." },
      { t: "Customer service and SERVICOM", d: "The SERVICOM charter, service standards, handling complaints, and treating the public with respect." },
      { t: "Freedom of Information and open government", d: "The Freedom of Information Act 2011: who can ask, time limits, exemptions, and an officer's duty to keep and release records." },
    ],
  },
  {
    id: "constitution", name: "The Constitution and government", emoji: "⚖️",
    blurb: "The 1999 Constitution (as amended): rights, the arms of government, the federation and its bodies.",
    topics: [
      { t: "The 1999 Constitution: supremacy and structure", d: "Supremacy of the Constitution, its chapters and schedules, the Exclusive, Concurrent and residual lists, and how the Constitution is amended." },
      { t: "Fundamental objectives and directive principles", d: "Chapter II: what it says, why the courts generally cannot enforce it, and how it guides government." },
      { t: "Fundamental human rights", d: "Chapter IV: each right, its limits, and how a right is enforced in court." },
      { t: "Citizenship", d: "Ways of becoming a citizen (birth, registration, naturalisation), dual citizenship and loss of citizenship." },
      { t: "The legislature", d: "The National Assembly and State Houses of Assembly: membership, how a bill becomes law, oversight, and the power of the purse." },
      { t: "The executive", d: "The President and Governors: election, powers, the Federal Executive Council, ministers and commissioners, and removal from office." },
      { t: "The judiciary", d: "The courts and their order, appointment and removal of judges, the National Judicial Council, and independence of the judiciary." },
      { t: "Federal executive bodies", d: "The Third Schedule bodies, including the Federal Civil Service Commission, Code of Conduct Bureau, Federal Character Commission, INEC, and the Revenue Mobilisation, Allocation and Fiscal Commission." },
      { t: "Federalism and local government", d: "The three tiers, revenue allocation, the Federation Account, and the place of local government in the Constitution (the Fourth Schedule)." },
      { t: "The public service in the Constitution", d: "The public service of the federation and of the states, the Code of Conduct for public officers (Fifth Schedule), and the declaration of assets." },
    ],
  },
  {
    id: "current", name: "General knowledge and current affairs", emoji: "🌍",
    blurb: "Nigeria's history, geography and institutions, Africa and the world, and the questions that keep coming up.",
    topics: [
      { t: "Nigeria's history from amalgamation to independence", d: "Amalgamation in 1914, colonial constitutions, nationalists and the road to independence in 1960 and the republic in 1963." },
      { t: "Nigeria since independence", d: "The republics, military governments, the civil war, the return to democracy in 1999, and the leaders in order." },
      { t: "Nigeria's geography, states and resources", d: "The six geopolitical zones, the 36 states and the FCT with their capitals, rivers, vegetation, and the main natural resources." },
      { t: "National symbols and institutions", d: "The flag, coat of arms, anthem and pledge, national honours, and the main federal institutions and what each does." },
      { t: "The Nigerian economy", d: "The main sectors, oil and non-oil revenue, the Central Bank and the naira, inflation, and the main economic plans and policies of recent years." },
      { t: "International organisations", d: "The United Nations and its agencies, the African Union, ECOWAS, the Commonwealth, OPEC and others: when they were formed, headquarters, and Nigeria's role." },
      { t: "Africa and the world", d: "African countries and capitals, regional blocs, world leaders and bodies often asked about, and Nigeria's foreign policy." },
      { t: "Security and national challenges", d: "Insecurity, its causes and responses, the security agencies and what each does, and national programmes on peace and security." },
      { t: "How to keep up with current affairs", d: "Where to find reliable news, what kinds of current-affairs questions come up in promotion exams, and a weekly routine. Recent events change fast, so learners must check the news themselves." },
    ],
  },
  {
    id: "ict", name: "ICT and e-government", emoji: "💻",
    blurb: "Computer basics, Word, Excel, email, cyber safety and the government's digital systems.",
    topics: [
      { t: "Computer basics", d: "Hardware and software, input, output and storage devices, operating systems, files and folders, and caring for a computer." },
      { t: "Word processing for official work", d: "Formatting a letter or memo, styles, tables, headers and footers, mail merge, track changes and saving as PDF." },
      { t: "Spreadsheets", d: "Cells, formulas and functions (SUM, AVERAGE, IF, VLOOKUP), sorting and filtering, charts and printing a neat sheet." },
      { t: "Presentations", d: "Planning slides, keeping them clear, and presenting with confidence." },
      { t: "Email and online communication", d: "Writing official email, attachments, CC and BCC, etiquette, and video meetings." },
      { t: "The internet and research", d: "Browsers, search, judging whether a source is reliable, and using AI tools carefully and honestly at work." },
      { t: "Cyber security", d: "Passwords and two-step sign-in, phishing and scams, malware, backing up, and the Cybercrimes Act 2015." },
      { t: "E-government in Nigeria", d: "IPPIS, GIFMIS, the TSA, e-procurement, the National Identity Number, data protection under the Nigeria Data Protection Act 2023, and digital public services." },
      { t: "ICT terms that come up in exams", d: "Common abbreviations and definitions: CPU, RAM, ROM, LAN, WAN, URL, HTTP, cloud computing and more." },
    ],
  },
  {
    id: "writing", name: "Official writing", emoji: "✍️",
    blurb: "Memos, official letters, minutes, reports, briefs and the essay many promotion exams ask for.",
    topics: [
      { t: "The principles of official writing", d: "Clear, brief, correct and polite; plain English; the right tone up and down the line; and common grammar errors in official writing." },
      { t: "The internal memo", d: "The parts of a memo, writing one for approval or for information, and examples from a Nigerian ministry." },
      { t: "The official letter", d: "Reference numbers, addresses, salutation, subject heading, body, close and signature block, with examples." },
      { t: "Writing minutes", d: "Minutes of a meeting and minutes on a file: what to record, tense and voice, and action points." },
      { t: "Reports", d: "Kinds of reports, terms of reference, structure (introduction, findings, conclusions, recommendations), and a sample report." },
      { t: "Briefs and position papers", d: "Writing a brief for a superior or a minister: background, issues, options and a recommendation." },
      { t: "Circulars, notices and press releases", d: "When each is used and how each is set out." },
      { t: "The promotion exam essay", d: "Planning, an introduction that answers the question, paragraphs with one point each, a conclusion, and topics often set for public servants." },
      { t: "English usage for exams", d: "Concord, tenses, prepositions, commonly confused words, punctuation, and comprehension and summary." },
    ],
  },
  {
    id: "ethics", name: "Ethics, accountability and anti-corruption", emoji: "🛡️",
    blurb: "The Code of Conduct, the anti-corruption agencies, conflicts of interest and whistleblowing.",
    topics: [
      { t: "Ethics in the public service", d: "Integrity, impartiality, accountability and transparency, with examples of right and wrong conduct." },
      { t: "The Code of Conduct for public officers", d: "The Fifth Schedule rules, asset declaration, the Code of Conduct Bureau and the Code of Conduct Tribunal." },
      { t: "Conflict of interest, gifts and abuse of office", d: "What they are, how to declare an interest, the rules on gifts, and penalties." },
      { t: "The anti-corruption agencies", d: "The ICPC and the Corrupt Practices and Other Related Offences Act 2000, the EFCC and its Act, and how they differ." },
      { t: "Whistleblowing and reporting wrongdoing", d: "The whistleblower policy, protecting whistleblowers, and the right channels for a report." },
      { t: "Fraud prevention in the office", d: "Ghost workers, payroll fraud, contract inflation and how controls such as IPPIS, the TSA and internal audit prevent them." },
      { t: "Sexual harassment, discrimination and a safe workplace", d: "What the Rules and the law say, how to report, and how a good officer behaves." },
    ],
  },
  {
    id: "leadership", name: "Leadership, management and the promotion interview", emoji: "🧭",
    blurb: "Managing people and work at a higher grade, and doing well before the interview board.",
    topics: [
      { t: "Principles of management", d: "Planning, organising, staffing, directing and controlling, with examples from Nigerian offices." },
      { t: "Leadership styles", d: "The main styles, when each works, and leading people older or more experienced than you." },
      { t: "Motivation and managing people", d: "Theories of motivation (Maslow, Herzberg, McGregor), recognising good work, and handling a difficult staff member." },
      { t: "Delegation, supervision and performance management", d: "Delegating well, setting targets, the performance report (APER) or the new performance management system, and giving feedback." },
      { t: "Decision making and problem solving", d: "Steps in making a decision, gathering facts, weighing options, and taking responsibility." },
      { t: "Communication and teamwork", d: "Communicating up, down and across, running a team, and managing conflict." },
      { t: "Time management and productivity", d: "Prioritising, beating a backlog, meeting deadlines and working with limited resources." },
      { t: "The promotion interview", d: "What the board looks for, typical questions about your job, your schedule and current affairs, how to dress and carry yourself, and answering with confidence." },
    ],
  },
  {
    id: "lg", name: "Local government administration", emoji: "🏘️",
    blurb: "How local governments are set up, funded and run, and the Local Government Service Commission.",
    topics: [
      { t: "Local government in Nigeria: history and the 1976 reform", d: "Native authorities, the 1976 reform and why it matters, and later reforms." },
      { t: "Local government in the Constitution", d: "Section 7, the Fourth Schedule functions, and the relationship with the state government." },
      { t: "The structure of a local government", d: "The chairman and the executive, the legislative council, the secretary, the departments and their heads." },
      { t: "The Local Government Service Commission", d: "Its role in appointment, promotion and discipline of local government staff, and the unified local government service." },
      { t: "Local government finance", d: "Statutory allocation, internally generated revenue, the joint account with the state, budgeting and financial memoranda." },
      { t: "Functions and services", d: "Primary health care, primary education, markets, roads, birth and death registration, and how they are delivered." },
      { t: "Problems and reforms of local government", d: "Autonomy, funding, elections, capacity, and the Supreme Court judgment on local government autonomy (2024)." },
      { t: "Community development and participation", d: "Community development associations, traditional rulers, and involving people in local decisions." },
    ],
  },
  {
    id: "police", name: "Police law and practice", emoji: "🚓",
    blurb: "The Police Act 2020, criminal law and procedure, evidence, and police duties.",
    topics: [
      { t: "The Police Act 2020", d: "The establishment and duties of the Nigeria Police Force, the Inspector-General, the Police Council and the Police Service Commission, and how the Act changed the old law." },
      { t: "Police ranks, discipline and promotion", d: "The rank structure, the Police Service Commission's role in promotion and discipline, offences against discipline and orderly room trial." },
      { t: "Criminal law: the Criminal Code and the Penal Code", d: "Where each applies, the elements of an offence, parties to an offence, and common offences against the person and property." },
      { t: "The Administration of Criminal Justice Act 2015", d: "Arrest, rights of a suspect, bail, recording statements, remand, and time limits." },
      { t: "The Evidence Act 2011", d: "Relevance and admissibility, confessions, documentary and electronic evidence, and burden of proof." },
      { t: "Investigation and crime scene management", d: "Receiving a complaint, the crime diary, protecting the scene, exhibits and chain of custody, and writing a case file." },
      { t: "Human rights and the use of force", d: "Constitutional rights, the Anti-Torture Act 2017, rules on the use of force and firearms, and community policing." },
      { t: "Public order and traffic duties", d: "Policing assemblies, crowd control, traffic control and offences, and road crash scenes." },
      { t: "Police reports and correspondence", d: "Situation reports, signals, statements and minutes written the police way." },
    ],
  },
  {
    id: "customs", name: "Customs law and procedure", emoji: "🛃",
    blurb: "The Nigeria Customs Service Act 2023, tariff and valuation, clearance and anti-smuggling.",
    topics: [
      { t: "The Nigeria Customs Service Act 2023", d: "Why it replaced the Customs and Excise Management Act, the Board, the Comptroller-General, and the Service's functions." },
      { t: "Ranks, conditions of service and discipline", d: "The rank structure, promotion, discipline and the Board's role." },
      { t: "Tariff and classification", d: "The ECOWAS Common External Tariff, the Harmonised System, classifying goods, duty rates and levies." },
      { t: "Customs valuation", d: "The WTO valuation method, transaction value, and how duty is worked out." },
      { t: "Import and export procedure", d: "Form M, the declaration, risk management, examination, release, and the national single window." },
      { t: "Prohibitions, restrictions and anti-smuggling", d: "The import and export prohibition lists, seizures, forfeiture, and border operations." },
      { t: "Excise duties and revenue", d: "Excise on local goods, revenue collection and accounting." },
      { t: "Trade facilitation and international customs", d: "The World Customs Organization, the AfCFTA, the ECOWAS trade liberalisation scheme and authorised economic operators." },
    ],
  },
  {
    id: "immigration", name: "Immigration law and practice", emoji: "🛂",
    blurb: "The Immigration Act 2015, passports and visas, residence, border management and migration.",
    topics: [
      { t: "The Immigration Act 2015 and the Service", d: "The Nigeria Immigration Service, its functions, the Comptroller-General, and the Civil Defence, Correctional, Fire and Immigration Services Board." },
      { t: "Ranks, conditions of service and discipline", d: "The rank structure, promotion exams, discipline and the Board's role." },
      { t: "Passports and travel documents", d: "Kinds of passports, issuing a passport, the enhanced e-passport, and offences involving passports." },
      { t: "Visas and entry", d: "Classes of visa, visa on arrival, entry requirements, refusing entry, and the Immigration Regulations 2017." },
      { t: "Residence and work permits", d: "Expatriate quota, the Combined Expatriate Residence Permit and Aliens Card (CERPAC), and registering foreigners." },
      { t: "Border management", d: "Land, sea and air borders, patrols, technology at the border, and working with other agencies." },
      { t: "ECOWAS free movement", d: "The 1979 Protocol on Free Movement of Persons, the right of residence and establishment, and the ECOWAS travel certificate." },
      { t: "Irregular migration and human trafficking", d: "Smuggling of migrants, trafficking in persons, the NAPTIP Act 2015, and protecting victims." },
    ],
  },
  {
    id: "nscdc", name: "Civil Defence law and practice", emoji: "🦺",
    blurb: "The NSCDC Act, critical national assets, private guard companies and disaster response.",
    topics: [
      { t: "The NSCDC Act 2003 (as amended in 2007)", d: "The establishment of the Nigeria Security and Civil Defence Corps, its functions and powers, and its Board." },
      { t: "Ranks, conditions of service and discipline", d: "The rank structure, promotion, discipline, and the Civil Defence, Correctional, Fire and Immigration Services Board." },
      { t: "Protecting critical national assets and infrastructure", d: "Pipelines, power lines, telecom masts and other assets, vandalism, and arrest and prosecution of vandals." },
      { t: "Licensing and supervising private guard companies", d: "The Private Guard Companies Act, licensing, monitoring and sanctions." },
      { t: "Disaster management and civil protection", d: "Emergency response, working with NEMA and SEMA, and protecting civilians in emergencies." },
      { t: "Intelligence, investigation and prosecution", d: "Gathering intelligence, investigating and prosecuting offences within the Corps' powers." },
      { t: "Peace building and the Agro Rangers", d: "Mediation, farmer-herder conflicts, the Agro Rangers and community safety." },
    ],
  },
  {
    id: "correctional", name: "Correctional service law and practice", emoji: "🔐",
    blurb: "The Nigerian Correctional Service Act 2019, custodial and non-custodial service, and inmates' rights.",
    topics: [
      { t: "The Nigerian Correctional Service Act 2019", d: "Why it replaced the Prisons Act, the custodial and non-custodial services, and the Service's aims." },
      { t: "Ranks, conditions of service and discipline", d: "The rank structure, promotion, discipline and the Board's role." },
      { t: "Admission, custody and release of inmates", d: "Committal warrants, records, classification, and release." },
      { t: "Rights and welfare of inmates", d: "The Constitution, the Act, the UN Standard Minimum Rules (the Nelson Mandela Rules), health, food and visits." },
      { t: "Rehabilitation and reintegration", d: "Education, skills, farms and industries, counselling, and life after release." },
      { t: "Non-custodial measures", d: "Community service, probation, parole and restorative justice." },
      { t: "Security in custodial centres", d: "Searches, escort duties, preventing escapes and handling emergencies." },
      { t: "Decongestion and awaiting-trial inmates", d: "Why centres are congested, the role of the courts and the ACJA 2015, and what is being done." },
    ],
  },
  {
    id: "fire", name: "Fire service: law, fire science and rescue", emoji: "🚒",
    blurb: "The Fire Service Act, the science of fire, firefighting, rescue and fire safety.",
    topics: [
      { t: "The Federal Fire Service and the law", d: "The Fire Service Act, the Service's duties, ranks, promotion and the Civil Defence, Correctional, Fire and Immigration Services Board." },
      { t: "The chemistry of fire", d: "The fire triangle and tetrahedron, heat transfer, and how fires start and spread." },
      { t: "Classes of fire and extinguishing media", d: "The classes of fire, extinguishers and how each works, and which to use when." },
      { t: "Firefighting equipment and operations", d: "Appliances, hoses, pumps, breathing apparatus, and the order of operations at a fire." },
      { t: "Rescue and first aid", d: "Rescue from buildings, vehicles and water, casualty handling and basic first aid." },
      { t: "Fire prevention and safety inspection", d: "Inspecting premises, fire certificates, the National Fire Safety Code, and teaching the public." },
      { t: "Hazardous materials and special fires", d: "Petrol tanker, gas, electrical and chemical fires, and keeping the crew safe." },
      { t: "Fire investigation and reports", d: "Finding the cause of a fire, protecting evidence, and writing a fire report." },
    ],
  },
  {
    id: "frsc", name: "Road safety law and practice", emoji: "🚦",
    blurb: "The FRSC Act 2007, the National Road Traffic Regulations 2012, offences, rescue and road safety.",
    topics: [
      { t: "The FRSC (Establishment) Act 2007", d: "The Federal Road Safety Corps, its functions, the Corps Marshal, the Board, and the Special Marshals." },
      { t: "Ranks, conditions of service and discipline", d: "The rank structure, promotion exams and discipline in the Corps." },
      { t: "The National Road Traffic Regulations 2012", d: "Vehicle and driver requirements, speed limits, seat belts, phone use, and the main rules of the road." },
      { t: "Traffic offences and penalties", d: "The schedule of offences, the notice of offence, points, and fines." },
      { t: "Driver licensing and vehicle registration", d: "The national driver's licence, learner permits, number plates, and roadworthiness." },
      { t: "Crash rescue and road crash investigation", d: "The rescue chain, first aid, clearing obstructions, and investigating and reporting a crash." },
      { t: "Road safety education and enforcement", d: "Public enlightenment, patrols, speed limiting devices, and the Nigeria Road Safety Strategy." },
    ],
  },
  {
    id: "security", name: "Security, human rights and national laws", emoji: "🛡️",
    blurb: "The national security set-up, human rights in enforcement, and the laws every officer applies.",
    topics: [
      { t: "Nigeria's security architecture", d: "The National Security Adviser, the armed forces, police and paramilitary services, intelligence agencies, and how they work together." },
      { t: "Human rights in law enforcement", d: "The rights of suspects and the public, the Anti-Torture Act 2017, the National Human Rights Commission, and accountability." },
      { t: "Terrorism and organised crime", d: "The Terrorism (Prevention and Prohibition) Act 2022, kidnapping, cybercrime, and money laundering laws." },
      { t: "Arrest, search and detention", d: "Powers of arrest and search under the ACJA 2015, warrants, and the rights of a person detained." },
      { t: "Intelligence and information security", d: "Gathering and protecting information, classification of documents, and the Official Secrets Act." },
      { t: "Leadership and command in a uniformed service", d: "Command and control, discipline, welfare of personnel, and leading by example." },
      { t: "Inter-agency cooperation", d: "Joint operations, sharing intelligence, and avoiding clashes between agencies." },
    ],
  },
  {
    id: "teaching", name: "Education and the teaching profession", emoji: "🍎",
    blurb: "Education theory and practice, the National Policy on Education, and the TRCN code: for promotion and the TRCN exam.",
    topics: [
      { t: "History of education in Nigeria", d: "Traditional, Islamic and Western education, the colonial era, and major developments since independence, including UPE and UBE." },
      { t: "Philosophy and sociology of education", d: "The aims of education, the main philosophies, and education's role in society." },
      { t: "Educational psychology", d: "How children learn, stages of development (Piaget and others), motivation, and individual differences." },
      { t: "Curriculum and instruction", d: "Kinds of curriculum, planning a scheme of work and lesson notes, learning objectives, and instructional materials." },
      { t: "Teaching methods and classroom management", d: "Methods that work, questioning, group work, discipline, and managing a large class." },
      { t: "Measurement and evaluation", d: "Tests, continuous assessment, setting good questions, marking, and record keeping." },
      { t: "Educational management and supervision", d: "School administration, the head teacher's role, supervision of instruction, and school records." },
      { t: "The National Policy on Education and the UBE Act 2004", d: "The structure of education (1-6-3-3-4 and 9-3-4), what the policy says, and the Universal Basic Education Act." },
      { t: "Special and inclusive education", d: "Learners with special needs, inclusion, and the Discrimination Against Persons with Disabilities Act 2018." },
      { t: "The teaching profession and the TRCN", d: "The Teachers Registration Council of Nigeria, registration, the Professional Qualifying Examination, and the Teachers' Code of Conduct." },
      { t: "ICT in education", d: "Using computers, the internet and AI tools in teaching, and keeping learners safe online." },
    ],
  },
  {
    id: "health", name: "The health system and professional practice", emoji: "🩺",
    blurb: "How Nigeria's health system works, ethics, patient safety and the knowledge every health worker is asked about.",
    topics: [
      { t: "Nigeria's health system", d: "The three tiers of care, the Federal Ministry of Health, the NPHCDA, state and local roles, and the National Health Act 2014." },
      { t: "Health financing and insurance", d: "How health care is paid for, the National Health Insurance Authority Act 2022, the Basic Health Care Provision Fund, and out-of-pocket spending." },
      { t: "Regulation of the health professions", d: "The councils that register and discipline health workers (MDCN, NMCN, PCN, MLSCN, CHPRBN and others), licences, and continuing professional development." },
      { t: "Ethics, patient rights and consent", d: "Confidentiality, informed consent, the Patients' Bill of Rights, professional misconduct and handling complaints." },
      { t: "Infection prevention and control", d: "Hand hygiene, standard precautions, sterilisation, waste management, and protecting staff and patients." },
      { t: "Patient safety and quality improvement", d: "Medication errors, incident reporting, clinical audit, and quality improvement cycles." },
      { t: "Public health essentials", d: "Basic epidemiology, immunisation, disease surveillance, outbreaks and the role of the NCDC." },
      { t: "Health records and data", d: "Keeping good records, the national health information system and DHIS2, data quality, and data protection." },
      { t: "Primary health care", d: "The Alma-Ata principles, PHC under one roof, the ward health system, and community health workers." },
      { t: "Leading a clinical team and a unit", d: "Rosters, supervision, teamwork across professions, managing supplies, and handling emergencies." },
      { t: "Emergency preparedness and response", d: "Mass casualty incidents, triage, referral, and preparing a facility for emergencies." },
    ],
  },
  {
    id: "banking", name: "Banking operations and regulation", emoji: "🏦",
    blurb: "The CBN and banking law, KYC and AML, credit, risk, operations, digital banking and fraud.",
    topics: [
      { t: "The Nigerian banking system and the CBN", d: "Kinds of banks and licences, the Central Bank's functions and tools, and the Banks and Other Financial Institutions Act 2020." },
      { t: "Know your customer, AML and CFT", d: "Customer due diligence, the BVN and NIN, suspicious transaction reports, the NFIU, and the Money Laundering (Prevention and Prohibition) Act 2022." },
      { t: "Bank operations", d: "Accounts, clearing and settlement, NIP transfers, cash management, and reconciliation." },
      { t: "Credit and lending", d: "The credit process, the 5 Cs of credit, collateral, monitoring, non-performing loans and the credit bureaux." },
      { t: "Risk management and Basel", d: "Credit, market, liquidity and operational risk, capital adequacy, and the Basel accords in Nigeria." },
      { t: "Digital banking and fraud", d: "Cards, USSD, mobile and internet banking, common frauds, controls, and the Cybercrimes Act 2015." },
      { t: "Customer service and consumer protection", d: "Service standards, complaint handling, the CBN consumer protection framework, and the FCCPA 2018." },
      { t: "Treasury and the money market", d: "Treasury bills, the interbank market, foreign exchange basics, and the monetary policy rate." },
      { t: "Ethics and professionalism in banking", d: "The CIBN code of conduct, conflicts of interest, insider abuse and whistleblowing." },
    ],
  },
  {
    id: "corporate", name: "Business and workplace knowledge", emoji: "📈",
    blurb: "What companies test before promoting: business basics, customers, compliance, risk, projects and HSE.",
    topics: [
      { t: "How a business makes money", d: "Revenue, costs and profit, reading a simple profit and loss statement, budgets, and key performance indicators." },
      { t: "Customer focus and service", d: "Internal and external customers, service recovery, measuring satisfaction, and keeping customers." },
      { t: "Sales and business development", d: "Finding and qualifying leads, pitching, closing, and managing key accounts." },
      { t: "Corporate governance and compliance", d: "Boards and management, the Companies and Allied Matters Act 2020, the Nigerian Code of Corporate Governance, and the Nigeria Data Protection Act 2023." },
      { t: "Risk management at work", d: "Identifying, rating and controlling risk, the risk register, and internal control." },
      { t: "Project management basics", d: "Scope, time, cost and quality, planning a project, tracking it, and closing it well." },
      { t: "Health, safety and environment", d: "Hazards and controls, incident reporting, permits to work, and HSE rules in Nigerian industry." },
      { t: "Nigerian labour law for managers", d: "The Labour Act, contracts of employment, discipline and fair process, the Employee's Compensation Act 2010, and pensions." },
      { t: "Presentations and influencing", d: "Planning and giving a presentation to senior managers, using data, and persuading people." },
      { t: "Innovation and AI at work", d: "Improving a process, using data and AI tools well, and leading change." },
    ],
  },
  {
    id: "ngo", name: "NGO and development work", emoji: "🤝",
    blurb: "Project cycles, M&E, grants and donor rules, safeguarding, humanitarian principles and NGO law in Nigeria.",
    topics: [
      { t: "The development and humanitarian sector in Nigeria", d: "Kinds of organisations (local NGOs, INGOs, UN agencies, foundations), how they are funded, and how they work with government." },
      { t: "Project cycle management", d: "Needs assessment, design, implementation, monitoring, evaluation and close-out." },
      { t: "Logframes and theories of change", d: "Goals, outcomes, outputs and activities, indicators, assumptions, and drawing a theory of change." },
      { t: "Monitoring, evaluation, accountability and learning", d: "Indicators and baselines, data collection, data quality, evaluation types, and feedback from communities." },
      { t: "Grants management and donor compliance", d: "Proposals and budgets, donor rules (USAID, EU, FCDO and others), allowable costs, sub-grants, and reporting." },
      { t: "Finance and procurement in NGOs", d: "Budget monitoring, internal controls, procurement thresholds, and preventing fraud." },
      { t: "Safeguarding and PSEA", d: "Protecting children and vulnerable adults, protection from sexual exploitation and abuse, codes of conduct, and reporting." },
      { t: "Humanitarian principles and standards", d: "Humanity, neutrality, impartiality and independence, the Core Humanitarian Standard, Sphere, and the cluster system." },
      { t: "NGO law and regulation in Nigeria", d: "Registration as incorporated trustees under Part F of CAMA 2020, SCUML, state registration, and tax." },
      { t: "Community engagement and partnerships", d: "Working with communities, traditional and religious leaders, government and other partners." },
      { t: "Leading teams and reporting to donors", d: "Managing field staff, writing donor reports, and telling the story of results." },
    ],
  },
  {
    id: "aptitude", name: "Aptitude: verbal, numerical and reasoning", emoji: "🧠",
    blurb: "The aptitude tests banks and companies use, and that some public exams include.",
    topics: [
      { t: "What aptitude tests are and how to prepare", d: "The kinds of tests used for promotion and recruitment, timing, guessing, and a practice routine." },
      { t: "Verbal reasoning: comprehension and true, false or cannot say", d: "Reading a passage closely and judging statements, with worked examples." },
      { t: "Verbal reasoning: vocabulary, analogies and grammar", d: "Synonyms, antonyms, analogies and sentence correction." },
      { t: "Numerical reasoning: percentages, ratios and averages", d: "Quick methods with worked examples in naira." },
      { t: "Numerical reasoning: tables, charts and data", d: "Reading tables and charts fast and answering the questions they ask." },
      { t: "Abstract and logical reasoning", d: "Series, patterns, odd one out, and syllogisms." },
      { t: "Situational judgement tests", d: "Choosing the best and worst response to work situations, and what employers are testing." },
    ],
  },
];

/** Common Nigerian grade and career ladders used as type-ahead suggestions. The input remains free text because
 * employers and schemes can use different titles, converted grades or internal levels. */
export const GRADES = Array.from({ length: 17 }, (_, i) => `GL ${String(i + 1).padStart(2, "0")}`);
const SGL = Array.from({ length: 17 }, (_, i) => `SGL ${String(i + 1).padStart(2, "0")}`);
const SCALE_LEVELS = (scale, count = 15) => Array.from({ length: count }, (_, i) => `${scale} ${String(i + 1).padStart(2, "0")}`);
// Common federal and state public-service salary structures. Exact adoption varies by employer, so these are suggestions.
const CIVIL_LEVELS = [...GRADES, ...SGL, ...["CONPSS", "CONPASS", "CONRAISS", "CONJUSS", "CONNASS", "CONICSS"].flatMap((scale) => SCALE_LEVELS(scale))];
const CORPORATE_LEVELS = [
  "Intern / NYSC", "Graduate trainee", "Entry level", "Assistant", "Associate", "Officer", "Analyst", "Specialist",
  "Senior officer", "Senior analyst", "Senior specialist", "Team lead", "Supervisor", "Assistant manager", "Deputy manager",
  "Manager", "Senior manager", "Assistant general manager", "Deputy general manager", "General manager", "Director",
  "Executive director", "Chief officer / C-suite", "Managing director / CEO",
];
const EDUCATION_LEVELS = [
  ...CIVIL_LEVELS, "Classroom teacher", "Senior teacher", "Head teacher", "Vice principal", "Principal", "Lecturer III",
  "Lecturer II", "Lecturer I", "Senior lecturer", "Associate professor / Reader", "Professor", "Chief lecturer", "Registrar",
  "Bursar", "Librarian", "Dean", "Head of department", ...SCALE_LEVELS("CONTISS"), ...SCALE_LEVELS("CONUASS", 7),
];
const HEALTH_LEVELS = [
  ...CIVIL_LEVELS, ...SCALE_LEVELS("CONHESS"), ...SCALE_LEVELS("CONMESS"), ...SCALE_LEVELS("CONRAISS"),
  "Intern", "Resident doctor", "Senior registrar", "Consultant", "Chief consultant", "Nursing officer", "Senior nursing officer",
  "Principal nursing officer", "Chief nursing officer", "Pharmacist", "Medical laboratory scientist", "Community health officer",
  "Health records officer", "Physiotherapist", "Radiographer", "Medical social worker",
];
const POLICE_RANKS = ["Constable", "Corporal", "Sergeant", "Sergeant Major", "Inspector", "Assistant Superintendent of Police II (ASP II)", "Assistant Superintendent of Police I (ASP I)", "Deputy Superintendent of Police (DSP)", "Superintendent of Police (SP)", "Chief Superintendent of Police (CSP)", "Assistant Commissioner of Police (ACP)", "Deputy Commissioner of Police (DCP)", "Commissioner of Police (CP)", "Assistant Inspector-General of Police (AIG)", "Deputy Inspector-General of Police (DIG)", "Inspector-General of Police (IGP)"];
const CUSTOMS_RANKS = ["Inspector of Customs (IC)", "Assistant Superintendent of Customs II (ASC II)", "Assistant Superintendent of Customs I (ASC I)", "Deputy Superintendent of Customs (DSC)", "Superintendent of Customs (SC)", "Chief Superintendent of Customs (CSC)", "Assistant Comptroller of Customs (AC)", "Deputy Comptroller of Customs (DC)", "Comptroller of Customs (CC)", "Assistant Comptroller-General (ACG)", "Deputy Comptroller-General (DCG)", "Comptroller-General of Customs (CGC)"];
const IMMIGRATION_RANKS = ["Immigration Assistant III", "Immigration Assistant II", "Immigration Assistant I", "Senior Immigration Assistant", "Chief Immigration Assistant", "Inspector of Immigration", "Senior Inspector of Immigration", "Principal Inspector of Immigration", "Assistant Chief Inspector of Immigration", "Deputy Chief Inspector of Immigration", "Chief Inspector of Immigration", "Assistant Superintendent of Immigration II", "Assistant Superintendent of Immigration I", "Deputy Superintendent of Immigration", "Superintendent of Immigration", "Chief Superintendent of Immigration", "Assistant Comptroller of Immigration (ACI)", "Deputy Comptroller of Immigration (DCI)", "Comptroller of Immigration (CI)", "Assistant Comptroller-General (ACG)", "Deputy Comptroller-General (DCG)", "Comptroller-General of Immigration (CGI)"];
const NSCDC_RANKS = ["Assistant Civil Defence Assistant", "Civil Defence Assistant", "Senior Civil Defence Assistant", "Chief Civil Defence Assistant", "Assistant Inspector", "Inspector", "Senior Inspector", "Principal Inspector", "Assistant Chief Inspector", "Deputy Chief Inspector", "Chief Inspector", "Assistant Superintendent of Corps II", "Assistant Superintendent of Corps I", "Deputy Superintendent of Corps", "Superintendent of Corps", "Chief Superintendent of Corps", "Assistant Commandant", "Deputy Commandant", "Commandant", "Assistant Commandant-General (ACG)", "Deputy Commandant-General (DCG)", "Commandant-General (CG)"];
const CORRECTIONAL_RANKS = ["Correctional Assistant III", "Correctional Assistant II", "Correctional Assistant I", "Senior Correctional Assistant", "Chief Correctional Assistant", "Inspector of Corrections (IC)", "Senior Inspector of Corrections", "Principal Inspector of Corrections", "Assistant Superintendent of Corrections II (ASC II)", "Assistant Superintendent of Corrections I (ASC I)", "Deputy Superintendent of Corrections (DSC)", "Superintendent of Corrections (SC)", "Chief Superintendent of Corrections (CSC)", "Assistant Controller of Corrections (ACC)", "Deputy Controller of Corrections (DCC)", "Controller of Corrections (CC)", "Assistant Controller-General (ACG)", "Deputy Controller-General (DCG)", "Controller-General of Corrections (CGC)"];
const FIRE_RANKS = ["Fire Assistant III", "Fire Assistant II", "Fire Assistant I", "Senior Fire Assistant", "Chief Fire Assistant", "Inspector of Fire", "Senior Inspector of Fire", "Principal Inspector of Fire", "Assistant Superintendent of Fire II", "Assistant Superintendent of Fire I", "Deputy Superintendent of Fire", "Superintendent of Fire", "Chief Superintendent of Fire", "Assistant Controller of Fire", "Deputy Controller of Fire", "Controller of Fire", "Assistant Controller-General of Fire (ACG)", "Deputy Controller-General of Fire (DCG)", "Controller-General of Fire (CGF)"];
const FRSC_RANKS = ["Road Marshal Assistant III (RMAIII · CONPASS 03 · GL 03)", "Road Marshal Assistant II (RMAII · CONPASS 04 · GL 04)", "Road Marshal Assistant I (RMAI · CONPASS 05 · GL 05)", "Senior Road Marshal Assistant (SRMA · CONPASS 06 · GL 06)", "Deputy Road Marshal Assistant (DCRMA · CONPASS 07 · GL 07)", "Chief Road Marshal Assistant (CRMA · CONPASS 08 · GL 08)", "Marshal Inspector III (MI-III · CONPASS 06 · GL 07)", "Marshal Inspector II (MI-II · CONPASS 07 · GL 08)", "Marshal Inspector I (MI-I · CONPASS 08 · GL 09)", "Senior Marshal Inspector (SMI · CONPASS 09 · GL 10)", "Principal Marshal Inspector (PMI · CONPASS 10 · GL 11)", "Assistant Chief Inspector (ACI · CONPASS 11 · GL 12)", "Deputy Chief Inspector (DCI · CONPASS 12 · GL 13)", "Chief Inspector (CI · CONPASS 13 · GL 14)", "Assistant Route Commander (ARC)", "Deputy Route Commander (DRC)", "Route Commander (RC)", "Superintendent Route Commander (SRC)", "Chief Route Commander (CRC)", "Assistant Corps Commander (ACC)", "Deputy Corps Commander (DCC)", "Corps Commander (CC)", "Assistant Corps Marshal (ACM)", "Deputy Corps Marshal (DCM)", "Corps Marshal"];
const ARMY_RANKS = ["Private", "Lance Corporal", "Corporal", "Sergeant", "Staff Sergeant", "Warrant Officer", "Master Warrant Officer", "Second Lieutenant", "Lieutenant", "Captain", "Major", "Lieutenant Colonel", "Colonel", "Brigadier-General", "Major-General", "Lieutenant-General", "General"];
const NAVY_RANKS = ["Ordinary Seaman", "Able Seaman", "Leading Seaman", "Petty Officer", "Chief Petty Officer", "Warrant Chief Petty Officer", "Midshipman", "Sub-Lieutenant", "Lieutenant", "Lieutenant Commander", "Commander", "Captain", "Commodore", "Rear Admiral", "Vice Admiral", "Admiral"];
const AIR_FORCE_RANKS = ["Aircraftman", "Leading Aircraftman", "Corporal", "Sergeant", "Flight Sergeant", "Warrant Officer", "Pilot Officer", "Flying Officer", "Flight Lieutenant", "Squadron Leader", "Wing Commander", "Group Captain", "Air Commodore", "Air Vice-Marshal", "Air Marshal", "Air Chief Marshal"];
const GENERAL_PUBLIC = ["Federal Ministry of Education", "Federal Ministry of Health and Social Welfare", "Federal Ministry of Finance", "Federal Ministry of Justice", "Federal Ministry of Interior", "Federal Ministry of Works", "Federal Ministry of Agriculture and Food Security", "Federal Ministry of Communications, Innovation and Digital Economy", "Federal Ministry of Industry, Trade and Investment", "Federal Ministry of Labour and Employment", "Federal Ministry of Environment", "Federal Ministry of Water Resources and Sanitation", "Federal Ministry of Women Affairs", "Federal Ministry of Youth Development", "Federal Ministry of Housing and Urban Development", "Federal Ministry of Marine and Blue Economy", "Federal Ministry of Aviation and Aerospace Development", "Federal Ministry of Information and National Orientation", "Federal Ministry of Budget and Economic Planning", "Federal Capital Territory Administration", "Federal Civil Service Commission", "Office of the Head of the Civil Service of the Federation", "National Assembly", "Federal Judiciary", "Supreme Court of Nigeria", "Court of Appeal", "Federal High Court", "Federal Character Commission", "Federal Inland Revenue Service (FIRS)", "Corporate Affairs Commission (CAC)", "National Agency for Food and Drug Administration and Control (NAFDAC)", "Standards Organisation of Nigeria (SON)", "National Information Technology Development Agency (NITDA)", "Nigerian Communications Commission (NCC)", "National Identity Management Commission (NIMC)", "Joint Admissions and Matriculation Board (JAMB)", "National Universities Commission (NUC)", "Tertiary Education Trust Fund (TETFund)", "Universal Basic Education Commission (UBEC)", "National Health Insurance Authority (NHIA)", "Nigeria Centre for Disease Control (NCDC)", "National Emergency Management Agency (NEMA)", "Nigerian Ports Authority (NPA)", "Nigerian Maritime Administration and Safety Agency (NIMASA)", "Federal Airports Authority of Nigeria (FAAN)", "Nigerian Railway Corporation (NRC)", "Nigerian National Petroleum Company Limited (NNPC Ltd)", "Nigerian Electricity Regulatory Commission (NERC)", "Central Bank of Nigeria (CBN)", "Securities and Exchange Commission (SEC)", "National Pension Commission (PenCom)", "National Drug Law Enforcement Agency (NDLEA)", "Economic and Financial Crimes Commission (EFCC)", "Independent Corrupt Practices Commission (ICPC)", "National Youth Service Corps (NYSC)", "State government ministry or agency", "State public service commission", "Local government / area council", "Other public organisation"];
// Federal and state organizations are suggestions, not a closed list. Public schemes differ; learners can type
// their exact employer and grade. FIRS is retained as a search alias for staff who still use the former name.
const FEDERAL_AGENCIES = [
  "Nigeria Revenue Service (NRS; formerly FIRS)", "Nigeria Revenue Service (NRS)", "Former Federal Inland Revenue Service (FIRS)",
  "Nigerian Deposit Insurance Corporation (NDIC)", "Bureau of Public Enterprises (BPE)", "Debt Management Office (DMO)",
  "National Bureau of Statistics (NBS)", "National Orientation Agency (NOA)", "National Council on Privatisation (NCP)",
  "National Examination Council (NECO)", "West African Examinations Council (WAEC)", "National Population Commission (NPC)",
  "Independent National Electoral Commission (INEC)", "Federal Character Commission", "Revenue Mobilisation, Allocation and Fiscal Commission (RMAFC)",
  "Code of Conduct Bureau (CCB)", "Code of Conduct Tribunal (CCT)", "Public Complaints Commission (PCC)", "National Human Rights Commission (NHRC)",
  "National Agency for the Prohibition of Trafficking in Persons (NAPTIP)", "National Agency for the Control of AIDS (NACA)",
  "National Primary Health Care Development Agency (NPHCDA)", "National Institute for Medical Research (NIMR)", "Medical and Dental Council of Nigeria (MDCN)",
  "Nursing and Midwifery Council of Nigeria (NMCN)", "Pharmacy Council of Nigeria (PCN)", "Medical Laboratory Science Council of Nigeria (MLSCN)",
  "National Council for Colleges of Education (NCCE)", "National Board for Technical Education (NBTE)", "Nigerian Educational Research and Development Council (NERDC)",
  "Teachers Registration Council of Nigeria (TRCN)", "Industrial Training Fund (ITF)", "National Directorate of Employment (NDE)",
  "Nigeria Export Promotion Council (NEPC)", "Nigeria Investment Promotion Commission (NIPC)", "Nigeria Export Processing Zones Authority (NEPZA)",
  "Nigerian Customs Service (NCS)", "Federal Road Safety Corps (FRSC)", "Nigeria Immigration Service (NIS)", "Nigerian Correctional Service (NCoS)",
  "Nigeria Security and Civil Defence Corps (NSCDC)", "Federal Fire Service", "Nigeria Police Force (NPF)", "Nigeria Police Service Commission (PSC)",
  "Nigerian Army", "Nigerian Navy", "Nigerian Air Force", "Department of State Services (DSS / SSS)", "Defence Intelligence Agency (DIA)",
  "National Intelligence Agency (NIA)", "Office of the National Security Adviser (ONSA)", "Nigerian Financial Intelligence Unit (NFIU)",
  "Nigeria Extractive Industries Transparency Initiative (NEITI)", "Nigerian Upstream Petroleum Regulatory Commission (NUPRC)",
  "Nigerian Midstream and Downstream Petroleum Regulatory Authority (NMDPRA)", "Nigerian Electricity Management Services Agency (NEMSA)",
  "Rural Electrification Agency (REA)", "Nigerian Meteorological Agency (NiMet)", "National Environmental Standards and Regulations Enforcement Agency (NESREA)",
  "National Oil Spill Detection and Response Agency (NOSDRA)", "National Inland Waterways Authority (NIWA)", "Nigerian Shippers' Council (NSC)",
  "National Automotive Design and Development Council (NADDC)", "Nigerian Nuclear Regulatory Authority (NNRA)", "National Space Research and Development Agency (NASRDA)",
  "National Agency for Science and Engineering Infrastructure (NASENI)", "Nigeria Data Protection Commission (NDPC)", "Galaxy Backbone Limited",
  "National Institute for Hospitality and Tourism (NIHOTOUR)", "Nigerian Tourism Development Authority (NTDA)", "Federal Housing Authority (FHA)",
  "Federal Mortgage Bank of Nigeria (FMBN)", "Federal Roads Maintenance Agency (FERMA)", "Federal Competition and Consumer Protection Commission (FCCPC)",
  "Nigerian Communications Satellite Limited (NIGCOMSAT)", "Nigerian National Merit Award (NNMA)", "Niger Delta Development Commission (NDDC)",
  "North-East Development Commission (NEDC)", "South-East Development Commission (SEDC)", "Other federal ministry, department, agency or parastatal",
];
const PUBLIC_EMPLOYERS = [...GENERAL_PUBLIC, ...FEDERAL_AGENCIES];
const STATES = ["Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara"];
const STATE_EMPLOYERS = [...STATES.flatMap((s) => [
  `${s} State Government`, `${s} State Civil Service Commission`, `${s} Local Government Service Commission`,
  `${s} State Ministry of Finance`, `${s} State Internal Revenue Service`, `${s} State Ministry of Education`, `${s} State Universal Basic Education Board (SUBEB)`,
  `${s} Teaching Service Commission (TESCOM)`, `${s} State Ministry of Health`, `${s} State Hospital Management Board`, `${s} State Primary Health Care Development Board`,
  `${s} State House of Assembly`, `${s} State Judiciary`, `${s} State Independent Electoral Commission`, `${s} State University`,
  `${s} State Environmental Protection Agency`, `${s} State Traffic Management Agency`,
]), "Federal Capital Territory Administration", "FCT Civil Service Commission", "FCT Area Councils", "Other state or FCT organisation"];
const PRIVATE_EMPLOYERS = ["Dangote Group", "BUA Group", "Nigerian Breweries", "Nestlé Nigeria", "Unilever Nigeria", "Flour Mills of Nigeria", "PZ Cussons Nigeria", "Coca-Cola Nigeria", "Seven-Up Bottling Company", "International Breweries", "MTN Nigeria", "Airtel Nigeria", "Globacom", "9mobile", "IHS Nigeria", "MainOne", "Interswitch", "Paystack", "Flutterwave", "Moniepoint", "OPay", "PalmPay", "Kuda Bank", "Shell Nigeria", "Chevron Nigeria", "TotalEnergies Nigeria", "Seplat Energy", "NNPC Ltd", "NLNG", "Oando", "Sahara Group", "Eko Electricity Distribution Company", "Ikeja Electric", "Abuja Electricity Distribution Company", "Jumia Nigeria", "DHL Nigeria", "Nigerian Breweries", "Julius Berger Nigeria", "PwC Nigeria", "Deloitte Nigeria", "KPMG Nigeria", "EY Nigeria", "Andela", "Other private company"];
const FINANCE_EMPLOYERS = ["Access Bank", "Zenith Bank", "FirstBank", "United Bank for Africa (UBA)", "GTBank / Guaranty Trust", "Fidelity Bank", "FCMB", "Stanbic IBTC", "Sterling Bank", "Wema Bank", "Ecobank Nigeria", "Polaris Bank", "Keystone Bank", "Union Bank", "Jaiz Bank", "TajBank", "Providus Bank", "Moniepoint", "OPay", "PalmPay", "Kuda Bank", "Paystack", "Flutterwave", "Central Bank of Nigeria (CBN)", "Nigerian Deposit Insurance Corporation (NDIC)", "Securities and Exchange Commission (SEC)", "Nigerian Exchange Group (NGX)", "National Pension Commission (PenCom)", "Leadway Assurance", "AIICO Insurance", "AXA Mansard", "Other financial institution"];
const NGO_EMPLOYERS = ["UNICEF", "World Health Organization (WHO)", "United Nations Development Programme (UNDP)", "World Food Programme (WFP)", "International Organization for Migration (IOM)", "UNHCR", "UN Women", "International Labour Organization (ILO)", "Nigerian Red Cross Society", "Save the Children", "Médecins Sans Frontières (MSF)", "Plan International", "ActionAid Nigeria", "International Rescue Committee (IRC)", "FHI 360", "Clinton Health Access Initiative (CHAI)", "WaterAid Nigeria", "CARE Nigeria", "Oxfam", "Mercy Corps", "Christian Aid", "Society for Family Health", "local NGO / community organisation", "Other NGO or foundation"];
const COMPANY_LEVELS = CORPORATE_LEVELS;
const PRIVATE_HEALTH_LEVELS = [...HEALTH_LEVELS, ...COMPANY_LEVELS];
const PRIVATE_EMPLOYERS_MORE = [
  "Honeywell Group", "UAC of Nigeria", "BUA Foods", "Okomu Oil Palm Company", "FrieslandCampina WAMCO Nigeria", "Guinness Nigeria", "Cadbury Nigeria",
  "Procter & Gamble Nigeria", "Coca-Cola HBC Nigeria", "Lafarge Africa", "Airtel Africa Nigeria", "Huawei Technologies Nigeria", "Nigerian Breweries (Heineken)",
  "Remita / SystemSpecs", "Paga", "Konga", "Jumia", "GIG Logistics", "ABC Transport", "Air Peace", "Arik Air", "Bolt Nigeria", "Uber Nigeria",
  "Reddington Hospital", "Lagoon Hospitals", "Eko Hospital", "Evercare Hospital Lekki", "Reliance Health / Reliance HMO", "HealthPlus Nigeria",
  "Greensprings School", "Corona Schools Trust Council", "Covenant University", "Babcock University", "Pan-Atlantic University", "American University of Nigeria",
  "PwC Nigeria", "Deloitte Nigeria", "KPMG Nigeria", "EY Nigeria", "Andersen Nigeria", "Bain & Company Nigeria", "Accenture Nigeria",
  "Other private Nigerian employer",
];
const TECH_EMPLOYERS_MORE = ["Remita / SystemSpecs", "Paga", "Huawei Technologies Nigeria", "Airtel Africa Nigeria", "Microsoft Nigeria", "Google Nigeria", "Amazon Web Services Nigeria"];
const ENERGY_EMPLOYERS_MORE = ["Aiteo Eastern E&P", "Nestoil", "ExxonMobil Nigeria", "Eni Nigeria", "Niger Delta Petroleum Resources", "Nigerian Gas Company", "Transcorp Power", "Egbin Power", "Geregu Power", "Kainji / Jebba Hydropower"];
const MANUFACTURERS_MORE = ["BUA Foods", "UAC of Nigeria", "Okomu Oil Palm Company", "FrieslandCampina WAMCO Nigeria", "Guinness Nigeria", "Cadbury Nigeria", "Procter & Gamble Nigeria", "Coca-Cola HBC Nigeria", "Honeywell Flour Mills", "May & Baker Nigeria"];
const ENGINEERING_EMPLOYERS_MORE = ["Lafarge Africa", "Cappa & D'Alberto", "Arbico Plc", "Monier Construction Company (MCC)"];
const RETAIL_EMPLOYERS_MORE = ["Konga", "Shoprite Nigeria", "GIG Logistics", "ABC Transport", "Air Peace", "Arik Air", "Bolt Nigeria", "Uber Nigeria", "FoodCo Nigeria"];
const PRIVATE_HEALTH_EMPLOYERS = ["Reddington Hospital", "Lagoon Hospitals", "Eko Hospital", "Evercare Hospital Lekki", "Reliance Health / Reliance HMO", "HealthPlus Nigeria", "Duchess International Hospital"];
const PRIVATE_EDUCATION_EMPLOYERS = ["Greensprings School", "Corona Schools Trust Council", "Covenant University", "Babcock University", "Pan-Atlantic University", "American University of Nigeria", "Lead City University"];
const CBN_LEVELS = ["Assistant Manager", "Manager", "Senior Manager", "Principal Manager", "Assistant Director", "Deputy Director", "Director", "Deputy Governor", "Governor"];
const NDIC_LEVELS = ["Deputy Manager", "Manager", "Senior Manager", "Principal Manager", "Assistant Director", "Deputy Director", "Director", "Executive Director", "Managing Director / CEO"];
const NRS_LEVELS = [...CIVIL_LEVELS, "Assistant Director", "Deputy Director", "Director", "Executive Director", "Executive Chairman"];
const PUBLIC_PAPERS = ["psr", "fr", "handbook", "constitution", "current", "ict", "writing", "ethics", "leadership"];
const UNIFORMED_PAPERS = ["security", "psr", "constitution", "current", "ict", "writing", "ethics", "leadership"];
const PRIVATE_PAPERS = ["corporate", "aptitude", "leadership", "writing", "ict", "current"];
const makeService = (id, sector, name, short, board, rankOptions, organizations, papers = PRIVATE_PAPERS, rankNote = "") => ({ id, sector, name, short, board, rankOptions, organizations, papers, rankNote });

/**
 * Services are grouped by sector and work setting. Organization and rank lists are suggestions, not closed lists:
 * every learner can type the exact employer, grade or rank used at their workplace.
 */
export const SERVICES = [
  makeService("federal", "public", "Federal civil service", "Federal ministries, departments and agencies (MDAs)", "Federal Civil Service Commission promotion exams, often on a computer, with an interview for senior grades", CIVIL_LEVELS, PUBLIC_EMPLOYERS, PUBLIC_PAPERS),
  makeService("state", "public", "State civil service", "All 36 state governments and the FCT", "your State Civil Service Commission's promotion exam and interview", CIVIL_LEVELS, STATE_EMPLOYERS, PUBLIC_PAPERS),
  makeService("lg", "public", "Local government / area council", "Local government service and area councils", "the Local Government Service Commission's promotion exam and interview", CIVIL_LEVELS, ["All 774 Nigerian Local Government Areas", "FCT Area Councils", "Local Government Service Commission", "State Local Government Service Commission", "Other local authority"], ["lg", ...PUBLIC_PAPERS]),
  makeService("judiciary", "public", "Judiciary and courts", "Federal and state courts, judicial commissions and registries", "your Judicial Service Commission or court service's promotion process", [...CIVIL_LEVELS, "Court Registrar", "Chief Registrar", "Deputy Chief Registrar", "Director", "Chief Magistrate", "Magistrate", "Court officer", "Legal officer"], ["Federal Judiciary", "Supreme Court of Nigeria", "Court of Appeal", "Federal High Court", "National Industrial Court", "State Judiciary", "State Judicial Service Commission", "National Judicial Council", "Other court or judicial body"], PUBLIC_PAPERS),
  makeService("legislature", "public", "Legislative service", "National and state assemblies and legislative service commissions", "your Assembly Service Commission or legislative service promotion process", [...CIVIL_LEVELS, "Legislative officer", "Principal legislative officer", "Director", "Clerk", "Deputy Clerk", "Clerk of the House"], ["National Assembly", "Senate", "House of Representatives", "State House of Assembly", "National Assembly Service Commission", "State Assembly Service Commission", "Other legislative office"], PUBLIC_PAPERS),
  makeService("parastatal", "public", "Government agencies and parastatals", "Federal/state commissions, boards, regulators and public institutions", "your agency's promotion exam and interview, under its conditions of service and applicable Public Service Rules", CIVIL_LEVELS, [...PUBLIC_EMPLOYERS, ...STATE_EMPLOYERS], PUBLIC_PAPERS),
  makeService("nrs", "public", "Nigeria Revenue Service (NRS)", "Federal revenue and tax administration staff", "the NRS scheme of service, current staff regulations and promotion assessment", NRS_LEVELS, ["Nigeria Revenue Service (NRS)", "Nigeria Revenue Service (NRS; formerly FIRS)", "NRS Headquarters", "NRS Zonal Office", "NRS State Office"], ["fr", "psr", "constitution", "current", "ict", "writing", "ethics", "leadership"], "The NRS Act names its Executive Chairman and Executive Directors; staff grade suggestions here are indicative. Check the current staff regulations or type your exact grade."),
  makeService("public-company", "public", "Public corporations and government-owned companies", "Government-owned companies, utilities and public enterprises", "your organisation's conditions of service, promotion assessment and interview", [...CIVIL_LEVELS, ...COMPANY_LEVELS], ["NNPC Ltd", "Nigerian Ports Authority (NPA)", "Nigerian Railway Corporation (NRC)", "Nigerian Electricity Management Services Agency (NEMSA)", "Federal Mortgage Bank of Nigeria", "Nigerian Television Authority (NTA)", "Federal Radio Corporation of Nigeria (FRCN)", "Nigerian Postal Service (NIPOST)", "Other public corporation or SOE"], PUBLIC_PAPERS),
  makeService("teachers", "education", "School teachers and basic education", "SUBEB, TESCOM, public/private schools and TRCN", "your SUBEB, Teaching Service Commission or employer's promotion assessment; TRCN professional qualification where relevant", EDUCATION_LEVELS, ["Universal Basic Education Commission (UBEC)", "State Universal Basic Education Board (SUBEB)", "State Teaching Service Commission (TESCOM)", "Federal Teaching Service Commission", "Federal Unity College", "Public primary school", "Public secondary school", "Private school", ...PRIVATE_EDUCATION_EMPLOYERS, "Teachers Registration Council of Nigeria (TRCN)", "Other school or education employer"], ["teaching", "psr", "constitution", "current", "ict", "writing", "aptitude"]),
  makeService("tertiary-education", "education", "Universities, colleges and tertiary education", "Public/private universities, polytechnics, colleges and research institutions", "your institution's scheme of service, promotion assessment and interview", EDUCATION_LEVELS, ["Federal university", "State university", "Private university", ...PRIVATE_EDUCATION_EMPLOYERS, "Federal polytechnic", "State polytechnic", "Private polytechnic", "College of education", "College of health technology", "School of nursing or midwifery", "National Universities Commission (NUC)", "Tertiary Education Trust Fund (TETFund)", "Other tertiary institution"], ["teaching", ...PUBLIC_PAPERS]),
  makeService("private-education", "education", "Private education and training", "Private schools, vocational institutes, edtech and training providers", "your employer's promotion assessment, appraisal and interview", [...EDUCATION_LEVELS, ...COMPANY_LEVELS], ["Private school", "Private university", "Private polytechnic", "Vocational or technical training centre", "Edtech company", "Professional training provider", "Other education employer"], ["teaching", ...PRIVATE_PAPERS]),
  makeService("health", "health", "Public health services", "Federal/state hospitals, PHC boards and health agencies", "the promotion exam and interview for your hospital, board or agency under its scheme of service", HEALTH_LEVELS, ["Federal Ministry of Health and Social Welfare", "Federal Medical Centre", "Teaching hospital", "National Hospital Abuja", "State Ministry of Health", "State hospital management board", "State primary health care development board", "National Health Insurance Authority (NHIA)", "Nigeria Centre for Disease Control (NCDC)", "National Primary Health Care Development Agency (NPHCDA)", "Other public health employer"], ["health", ...PUBLIC_PAPERS]),
  makeService("private-health", "health", "Private health care and insurance", "Private hospitals, health maintenance organisations, diagnostics and pharmacies", "your employer's promotion assessment, clinical/professional requirements and interview", PRIVATE_HEALTH_LEVELS, [...PRIVATE_HEALTH_EMPLOYERS, "Private hospital", "Health maintenance organisation (HMO)", "Diagnostic laboratory or imaging centre", "Other private health employer"], ["health", ...PRIVATE_PAPERS]),
  makeService("health-private", "health", "Private health services", "Private hospitals, clinics, HMOs, pharmaceutical and diagnostic organisations", "your organisation's promotion assessment: usually an interview, a test and your appraisal", HEALTH_LEVELS, ["Private hospital", "Private clinic", "Diagnostic laboratory", "Health Maintenance Organisation (HMO)", "Pharmaceutical company", "Community pharmacy", "Private primary health centre", "Other private health employer"], ["health", ...PRIVATE_PAPERS]),
  makeService("police", "uniformed", "Nigeria Police Force", "Police promotion examinations and Police Service Commission process", "the Police promotion exams and the Police Service Commission's promotion process", POLICE_RANKS, ["Nigeria Police Force Headquarters", "State Police Command", "Police Service Commission", "Nigeria Police Academy", "Other police formation"], ["police", ...UNIFORMED_PAPERS]),
  makeService("customs", "uniformed", "Nigeria Customs Service", "Officer, superintendent and inspectorate cadres", "the Customs promotion exams set by the Service and its Board", CUSTOMS_RANKS, ["Nigeria Customs Service Headquarters", "Nigeria Customs Area Command", "Nigeria Customs Training College", "Other Customs formation"], ["customs", ...UNIFORMED_PAPERS]),
  makeService("immigration", "uniformed", "Nigeria Immigration Service", "Comptroller, superintendent, inspectorate and assistant cadres", "the CDCFIB promotion exams and interview", IMMIGRATION_RANKS, ["Nigeria Immigration Service Headquarters", "NIS State Command", "NIS Passport Office", "NIS Training School", "Other Immigration formation"], ["immigration", ...UNIFORMED_PAPERS]),
  makeService("nscdc", "uniformed", "Nigeria Security and Civil Defence Corps", "NSCDC officers and assistants", "the CDCFIB promotion exams and interview", NSCDC_RANKS, ["NSCDC National Headquarters", "NSCDC State Command", "NSCDC Area Command", "NSCDC Divisional Office", "Other NSCDC formation"], ["nscdc", ...UNIFORMED_PAPERS]),
  makeService("correctional", "uniformed", "Nigerian Correctional Service", "Controllers, superintendents, inspectors and correctional assistants", "the CDCFIB promotion exams and interview", CORRECTIONAL_RANKS, ["Nigerian Correctional Service Headquarters", "NCoS Zonal Office", "NCoS State Command", "Custodial centre", "Non-custodial service", "Other Correctional Service workplace"], ["correctional", ...UNIFORMED_PAPERS]),
  makeService("fire", "uniformed", "Federal Fire Service", "Federal Fire Service officers and firefighters", "the CDCFIB promotion exams and interview", FIRE_RANKS, ["Federal Fire Service Headquarters", "Federal Fire Service State Command", "Federal Fire Service station", "National Fire Academy", "State Fire Service", "Other fire and rescue service"], ["fire", ...UNIFORMED_PAPERS]),
  makeService("frsc", "uniformed", "Federal Road Safety Corps", "Officer and regular marshal ranks with CONPASS / grade levels", "the FRSC promotion exams and interview", FRSC_RANKS, ["Federal Road Safety Corps National Headquarters", "FRSC Sector Command", "FRSC Unit Command", "FRSC Training School", "Other FRSC formation"], ["frsc", ...UNIFORMED_PAPERS]),
  makeService("army", "uniformed", "Nigerian Army", "Soldier, non-commissioned and commissioned officer ranks", "your formation's promotion examination, course and board process", ARMY_RANKS, ["Nigerian Army Headquarters", "Army division or formation", "Nigerian Defence Academy", "Other Army unit"], UNIFORMED_PAPERS),
  makeService("navy", "uniformed", "Nigerian Navy", "Ratings and commissioned officer ranks", "your formation's promotion examination, course and board process", NAVY_RANKS, ["Nigerian Navy Headquarters", "Naval command", "Nigerian Naval College", "Other Navy unit"], UNIFORMED_PAPERS),
  makeService("air-force", "uniformed", "Nigerian Air Force", "Airmen and commissioned officer ranks", "your formation's promotion examination, course and board process", AIR_FORCE_RANKS, ["Nigerian Air Force Headquarters", "Air command", "Nigerian Air Force Institute of Technology", "Other Air Force unit"], UNIFORMED_PAPERS),
  makeService("ndlea", "uniformed", "National Drug Law Enforcement Agency", "NDLEA officer and narcotic-agent cadres", "your agency's promotion examination, course and interview", ["Narcotic Agent", "Senior Narcotic Agent", "Chief Narcotic Agent", "Assistant Superintendent", "Deputy Superintendent", "Superintendent", "Chief Superintendent", "Assistant Commander", "Deputy Commander", "Commander", "Assistant Commander-General", "Deputy Commander-General", "Chairman / Chief Executive"], ["NDLEA National Headquarters", "NDLEA State Command", "NDLEA Area Command", "NDLEA Training Academy", "Other NDLEA formation"], UNIFORMED_PAPERS),
  makeService("other-security", "uniformed", "Other security or response agency", "DSS/SSS, EFCC, ICPC, NEMA and other federal/state services", "your agency's current scheme of service, assessment and interview", [...CIVIL_LEVELS, ...CORPORATE_LEVELS, ...POLICE_RANKS], ["Department of State Services (DSS / SSS)", "Economic and Financial Crimes Commission (EFCC)", "Independent Corrupt Practices Commission (ICPC)", "National Emergency Management Agency (NEMA)", "Nigeria Security and Civil Defence Corps (NSCDC)", "National Agency for the Prohibition of Trafficking in Persons (NAPTIP)", "Other security, emergency or enforcement agency"], ["security", ...PUBLIC_PAPERS]),
  makeService("banking", "finance", "Banking and financial technology", "Commercial, microfinance, non-interest banks, fintech and payment companies", "your institution's promotion assessment: an aptitude or technical test, interview and appraisal", COMPANY_LEVELS, FINANCE_EMPLOYERS, ["banking", ...PRIVATE_PAPERS]),
  makeService("cbn", "finance", "Central Bank of Nigeria (CBN)", "CBN professional and management career titles", "the Bank's current staff regulations, grade structure and promotion assessment", CBN_LEVELS, ["Central Bank of Nigeria (CBN)", "CBN Headquarters", "CBN Branch Office"], ["banking", ...PUBLIC_PAPERS], "Published CBN pages use these role titles; this is not a complete internal pay-grade scale. Type your exact grade if needed."),
  makeService("ndic", "finance", "Nigeria Deposit Insurance Corporation (NDIC)", "NDIC professional and management career titles", "the Corporation's current staff regulations, grade structure and promotion assessment", NDIC_LEVELS, ["Nigerian Deposit Insurance Corporation (NDIC)", "NDIC Headquarters", "NDIC Zonal Office"], ["banking", ...PUBLIC_PAPERS], "NDIC publishes these management titles; this is not a complete internal pay-grade scale. Type your exact grade if needed."),
  makeService("insurance-pensions", "finance", "Insurance and pensions", "Insurance, pension fund administrators, trustees and regulators", "your organisation's scheme of service, technical assessment and interview", COMPANY_LEVELS, [...FINANCE_EMPLOYERS, "National Insurance Commission (NAICOM)", "National Pension Commission (PenCom)", "Other insurance or pension organisation"], ["banking", ...PRIVATE_PAPERS]),
  makeService("capital-markets", "finance", "Capital markets and financial regulation", "Investment firms, exchanges, securities and financial regulators", "your organisation's scheme of service, technical assessment and interview", COMPANY_LEVELS, [...FINANCE_EMPLOYERS, "Nigerian Exchange Group (NGX)", "Financial Reporting Council of Nigeria (FRCN)", "Other capital markets organisation"], ["banking", ...PRIVATE_PAPERS]),
  makeService("technology", "technology", "Technology and telecommunications", "Telecoms, software, IT services, data, cybersecurity and digital platforms", "your company's promotion assessment, skills evidence and interview", COMPANY_LEVELS, ["MTN Nigeria", "Airtel Nigeria", "Globacom", "9mobile", "IHS Nigeria", "MainOne", "Interswitch", "Paystack", "Flutterwave", "Moniepoint", "OPay", "PalmPay", "Kuda Bank", "Andela", ...TECH_EMPLOYERS_MORE, "Other technology or telecoms employer"], PRIVATE_PAPERS),
  makeService("energy", "energy", "Oil, gas, power and energy", "Upstream, midstream, downstream, renewables, utilities and electricity distribution", "your company's promotion assessment, technical qualifications and interview", COMPANY_LEVELS, ["NNPC Ltd", "Shell Nigeria", "Chevron Nigeria", "TotalEnergies Nigeria", "Seplat Energy", "ExxonMobil Nigeria", "NLNG", "Oando", "Sahara Group", "Dangote Refinery", "Eko Electricity Distribution Company", "Ikeja Electric", "Abuja Electricity Distribution Company", ...ENERGY_EMPLOYERS_MORE, "Other energy employer"], PRIVATE_PAPERS),
  makeService("manufacturing", "private", "Manufacturing and consumer goods", "Industrial production, FMCG, food, beverages, pharmaceuticals and textiles", "your company's promotion assessment, performance review and interview", COMPANY_LEVELS, ["Dangote Group", "BUA Group", "Nestlé Nigeria", "Unilever Nigeria", "Flour Mills of Nigeria", "Nigerian Breweries", "International Breweries", "PZ Cussons Nigeria", "Coca-Cola Nigeria", "Seven-Up Bottling Company", ...MANUFACTURERS_MORE, "Other manufacturer"], PRIVATE_PAPERS),
  makeService("engineering", "private", "Construction, engineering and infrastructure", "Construction, architecture, civil engineering and project delivery", "your company's promotion assessment, professional credentials and interview", COMPANY_LEVELS, ["Julius Berger Nigeria", "Lafarge Africa", "BUA Cement", "Dangote Cement", "China Civil Engineering Construction Corporation (CCECC)", ...ENGINEERING_EMPLOYERS_MORE, "Other construction or engineering employer"], PRIVATE_PAPERS),
  makeService("professional-services", "private", "Professional and business services", "Consulting, accounting, legal, HR, marketing and advisory firms", "your firm's promotion assessment, professional credentials and interview", COMPANY_LEVELS, ["PwC Nigeria", "Deloitte Nigeria", "KPMG Nigeria", "EY Nigeria", "Andersen Nigeria", "Other professional services employer"], PRIVATE_PAPERS),
  makeService("retail-logistics", "private", "Retail, trade, transport and logistics", "Retail, e-commerce, shipping, transport, warehousing and delivery", "your company's promotion assessment, performance review and interview", COMPANY_LEVELS, ["Jumia Nigeria", "DHL Nigeria", "Nigerian Shippers' Council", "Nigerian Ports Authority (NPA)", ...RETAIL_EMPLOYERS_MORE, "Other retail, transport or logistics employer"], PRIVATE_PAPERS),
  makeService("agriculture", "private", "Agriculture and agribusiness", "Farming, food processing, agricultural inputs and supply chains", "your company's promotion assessment, technical credentials and interview", COMPANY_LEVELS, ["Flour Mills of Nigeria", "Olam Agri Nigeria", "Dangote Group", "BUA Group", "Other agribusiness employer"], PRIVATE_PAPERS),
  makeService("hospitality-media", "private", "Hospitality, media and creative industries", "Hotels, tourism, broadcasting, publishing, entertainment and communications", "your organisation's promotion assessment, portfolio and interview", COMPANY_LEVELS, ["Nigerian Television Authority (NTA)", "Federal Radio Corporation of Nigeria (FRCN)", "Channels Television", "Arise News", "Multichoice Nigeria", "Other hospitality, media or creative employer"], PRIVATE_PAPERS),
  makeService("private", "private", "Other private company or workplace", "Any employer, sector or job not listed above", "your company's promotion assessment: usually an aptitude or skills test, an interview and sometimes a presentation", COMPANY_LEVELS, [...PRIVATE_EMPLOYERS, ...PRIVATE_EMPLOYERS_MORE], PRIVATE_PAPERS),
  makeService("ngo", "ngo", "NGOs, development organisations and foundations", "Local NGOs, INGOs, UN agencies, charities and foundations", "your organisation's promotion or internal recruitment: usually a written test, competency interview and references", COMPANY_LEVELS, NGO_EMPLOYERS, ["ngo", "leadership", "writing", "aptitude", "ict", "current"]),
  makeService("other", "other", "Other sector or workplace", "Choose this if your organisation or occupation is not listed", "your employer's promotion or progression process; type your organisation and exact grade or rank", [...CIVIL_LEVELS, ...COMPANY_LEVELS], [...PUBLIC_EMPLOYERS, ...STATE_EMPLOYERS, ...PRIVATE_EMPLOYERS, ...PRIVATE_EMPLOYERS_MORE, ...NGO_EMPLOYERS, "Type my organisation"], ["corporate", "aptitude", "leadership", "writing", "ict", "current"]),
];

/** The sectors, in the order the picker shows them. */
export const SECTORS = [
  ["public", "Government and public service"], ["uniformed", "Uniformed and security services"], ["education", "Education"],
  ["health", "Health"], ["finance", "Finance"], ["technology", "Technology and telecoms"], ["energy", "Energy"],
  ["private", "Other private sectors"], ["ngo", "NGOs and development"], ["other", "Other"],
];

export const paperById = (id) => PAPERS.find((p) => p.id === id) || null;
export const serviceById = (id) => SERVICES.find((s) => s.id === id) || null;
