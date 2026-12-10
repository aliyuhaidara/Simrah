// Shared professional learning paths for onboarding, My Path and Administration previews.
// Keep these concrete and source-led: learners should verify current fees, eligibility and
// deadlines with the relevant official body, then use their own materials to build lessons.
export const PATH_PROFILE_VERSION = 2;

const COMMON_ACTIONS = {
  courses: { type: "courses", label: "Find learning materials", note: "Search Simrah's Library for shared courses and study materials." },
  upload: { type: "upload", label: "Add your official study material", note: "Upload a syllabus, manual, notes or course text; Simrah turns it into lessons and practice." },
  timetable: { type: "timetable", label: "Plan my study time", note: "Set study sessions around your work and target date." },
  toolkit: { type: "toolkit", label: "Open the coaching toolkit", note: "Use the relevant practice, writing, interview and workplace tools." },
  certifications: { type: "certifications", label: "Check certification options", note: "Review matching credentials, official provider links and fee notes." },
  jobs: { type: "jobs", label: "Find current opportunities", note: "Search profile-matched jobs, internships or paid gigs." },
  cv: { type: "cv", label: "Build or improve my CV", note: "Create a CV and tailor it to the role or opportunity." },
  growth: { type: "growth", label: "Make a step-by-step plan", note: "Turn your goal and timeline into a tracked plan in Build Lab." },
  promotion: { type: "promotion", label: "Open promotion exam preparation", note: "Use service papers, CBT mocks, interview practice and memo marking." },
  record: { type: "record", label: "Keep a learning record", note: "Record study time and export a dated learning log." },
  findCourses: { type: "findCourses", label: "Find my university courses", note: "Search your institution and course, then build lessons from the course outline." },
  helpers: { type: "helpers", label: "Open Simrah Helpers", note: "Plan a side business, budget, applications and practical next steps." },
};

const make = (title, intro, outcomes, steps, lessonName, lessons, actionIds, search = "") => ({
  title, intro, outcomes, steps,
  lessons: [{ id: "pathway", name: lessonName, icon: "sparkle", lessons }],
  actionIds,
  search,
});

export const PRO_PATHWAYS = {
  "Professional certification": make(
    "Professional certification pathway",
    "Prepare for {credential} with a syllabus-first study route, exam-style lessons, question practice and a realistic weekly plan.",
    ["Pass my next paper", "Pass with a strong score", "Complete this stage", "Qualify and meet the experience requirements"],
    [
      "Confirm the exact {credential} syllabus, paper or level, registration window and exam format with {body}.",
      "Break the syllabus into weekly topics and fit study blocks around your work and exam date.",
      "Add your official study text or notes; use Simrah lessons, quizzes and past-question practice to find weak topics.",
      "Run timed mocks, review every mistake and verify exam-day instructions with the awarding body.",
    ],
    "Certification study skills",
    ["Map the official syllabus into study blocks", "Learn a difficult topic through a worked example", "Practise exam questions and repair weak areas", "Prepare for a timed paper"],
    ["courses", "upload", "certifications", "timetable"],
  ),
  "Membership / chartered status": make(
    "Membership and chartered-status pathway",
    "Work out the route to your selected membership grade, prepare for assessments and gather the evidence the professional body requires.",
    ["Meet the membership requirements", "Pass the next assessment", "Complete experience and evidence requirements", "Reach chartered or fellow status"],
    [
      "Check {body}'s current entry route, exemptions, experience rules, assessments and fees for {credential}.",
      "Compare your current grade with the grade you want and list the papers, experience or evidence still needed.",
      "Study the relevant standards and code of conduct; build lessons and practice from official materials.",
      "Prepare your application evidence, interview or assessment and confirm submission deadlines with the body.",
    ],
    "Membership and professional standards",
    ["Read the membership route and grade requirements", "Apply the professional code to real situations", "Organise evidence of experience and competence", "Prepare for an assessment or membership interview"],
    ["courses", "upload", "certifications", "record"],
  ),
  "Licensing or regulatory exam": make(
    "Licensing and regulatory-exam pathway",
    "Follow a careful route from eligibility and required experience to the licensing assessment and registration steps for your profession.",
    ["Confirm my eligibility", "Pass the next licensing assessment", "Complete required supervised practice", "Finish registration to practise"],
    [
      "Verify eligibility, supervised-practice requirements, exam format and the current registration process for {credential} with {body}.",
      "Organise the regulator's syllabus into theory, practical and professional-conduct topics.",
      "Use official materials for lessons and quizzes, then practise applied scenarios and timed questions.",
      "Check documents, fees, deadlines and post-exam registration steps directly with the regulator.",
    ],
    "Licensing exam readiness",
    ["Understand eligibility and the regulator's exam route", "Study core principles with applied examples", "Practise safe, ethical and professional decisions", "Prepare for theory, practical or interview assessments"],
    ["courses", "upload", "certifications", "timetable"],
  ),
  "Vendor / technical certification": make(
    "Vendor and technical-certification pathway",
    "Turn the vendor's exam objectives into short lessons, hands-on practice, revision and evidence of what you can build.",
    ["Pass the entry-level exam", "Earn the next certification level", "Build a practical portfolio", "Apply the skill in my current role"],
    [
      "Match {credential} and its exam code to the vendor's current objectives and official learning portal.",
      "Check each objective against what you already know; choose a course, lab or device you can practise on safely.",
      "Build a small project or lab for every major skill and keep notes, screenshots or code as evidence.",
      "Use timed practice questions, revisit weak objectives and verify the exam version and booking rules with the vendor.",
    ],
    "Technical certification and labs",
    ["Read the vendor exam objectives and make a checklist", "Practise a core task in a safe lab", "Build a small project that proves the skill", "Review exam questions and weak objectives"],
    ["courses", "upload", "certifications", "toolkit"],
  ),
  "Promotion exam or interview": make(
    "Promotion-exam and interview pathway",
    "Prepare for your next grade or role with service-specific papers, a mock exam, interview practice and clear workplace writing.",
    ["Pass the promotion exam", "Perform well at the interview board", "Move to my target grade", "Show readiness for a bigger role"],
    [
      "Confirm the current promotion syllabus, grade criteria and assessment format with your service or HR office.",
      "Collect the circulars, policies, role duties and past papers that apply to your service and target grade.",
      "Use promotion lessons, CBT mocks, essay and memo marking, and interview-board practice to close gaps.",
      "Review your weak topics, prepare examples of your work and confirm the board date and required documents.",
    ],
    "Promotion exam and board practice",
    ["Break down the promotion syllabus and circulars", "Practise role-based questions and service rules", "Sit a timed CBT or written mock", "Prepare evidence and answers for the interview board"],
    ["promotion", "upload", "timetable", "toolkit"],
  ),
  "Upskilling for my career": make(
    "Career upskilling pathway",
    "Build the selected skill from your current level, practise it on a real task and keep evidence you can use at work or in a promotion conversation.",
    ["Use the skill confidently at work", "Get ready for promotion", "Move into a new role", "Earn more from this skill"],
    [
      "Choose one practical outcome for each selected skill and note what you can already do.",
      "Learn the foundations in short steps, then practise with examples from your job and industry.",
      "Use {skill} on a real work task or safe sample project; ask for feedback and revise it.",
      "Save a short portfolio example and agree the next skill or responsibility to take on.",
    ],
    "Your selected skills at work",
    ["Build the foundations of {skill}", "Practise {skill} on a realistic work task", "Check your work and improve it from feedback", "Show {skill} in a small portfolio example"],
    ["courses", "upload", "timetable", "growth", "toolkit", "record"],
  ),
  "Changing careers": make(
    "Career-change pathway",
    "Move toward your chosen field with a skill-gap map, targeted learning, a small portfolio and an organised transition plan.",
    ["Explore the new field", "Build the first job-ready skills", "Create a portfolio and start applying", "Complete my transition into the new role"],
    [
      "Compare real job adverts for {targetRole} and identify repeated skills, credentials and entry requirements.",
      "Map what transfers from your current work and choose the two most important gaps to close first.",
      "Study those skills, complete a small portfolio project and get feedback from someone in the field.",
      "Update your CV, practise interviews and apply to suitable roles while keeping a realistic transition timeline.",
    ],
    "Skills for your target career",
    ["Map the skills employers ask for in your target role", "Learn the first high-priority skill", "Build a portfolio project for the new field", "Explain your career change clearly in an interview"],
    ["jobs", "cv", "courses", "upload", "timetable", "growth"],
  ),
  "Getting a new job": make(
    "New-job pathway",
    "Get ready for the roles you want with a targeted CV, relevant skills, steady applications and interview and aptitude-test practice.",
    ["Get shortlisted for suitable roles", "Pass aptitude tests and interviews", "Secure a better role", "Move into a role with better pay or conditions"],
    [
      "Choose {targetRole} and compare current adverts to understand the requirements and application steps.",
      "Match your strongest achievements and skills to the role; build a clear CV and tailored cover letter.",
      "Apply consistently, practise aptitude questions and rehearse interview answers using your real experience.",
      "Prepare questions and a fair negotiation plan before accepting an offer.",
    ],
    "Job search and interview practice",
    ["Read a job advert and identify what the employer needs", "Write achievement-focused CV evidence", "Practise aptitude and interview questions", "Prepare for an offer and salary conversation"],
    ["jobs", "cv", "courses", "upload", "timetable", "toolkit"],
  ),
  "Postgraduate study (MBA, Masters, PhD)": make(
    "Postgraduate-study pathway",
    "Move from choosing a programme or preparing an application to managing coursework, research, exams and thesis milestones alongside work.",
    ["Choose a suitable programme", "Submit a strong application", "Progress confidently in my programme", "Complete my research or thesis"],
    [
      "Compare official entry requirements, fees, application dates and entrance tests for {study} at each university.",
      "Prepare your CV, statement, references and research idea; confirm each document against the university's checklist.",
      "Turn your course outline and readings into lessons, a weekly timetable and manageable assignment milestones.",
      "Plan research, ethics approval, writing and supervisor feedback against the institution's thesis requirements.",
    ],
    "Postgraduate study and research skills",
    ["Compare programme entry requirements and deadlines", "Read research and manage sources responsibly", "Plan assignments and research milestones", "Prepare a clear thesis or dissertation chapter"],
    ["findCourses", "courses", "upload", "growth", "toolkit"],
  ),
  "Continuing professional development (CPD)": make(
    "Continuing professional development pathway",
    "Plan the units or hours you still need, learn from relevant material, keep evidence and meet your professional body's renewal deadline.",
    ["Complete my required CPD units", "Meet my annual renewal requirement", "Keep my professional knowledge current", "Maintain a clear evidence log"],
    [
      "Check {body}'s current CPD rules, accepted learning activities, reporting period and renewal deadline.",
      "Choose relevant learning activities and set a weekly or monthly target for the units or hours remaining.",
      "Use Simrah lessons or approved provider materials, then record what you learned and how it applies to your work.",
      "Keep certificates or evidence and export your dated learning log before the reporting deadline.",
    ],
    "CPD learning and evidence",
    ["Check your body's CPD rules and target units", "Choose a learning activity linked to your role", "Reflect on how the learning changes your practice", "Prepare your CPD evidence and annual log"],
    ["courses", "upload", "record", "timetable"],
  ),
  "Leadership and management": make(
    "Leadership and management pathway",
    "Practise the selected people and management skills in realistic situations, then apply them to one real team or organisational outcome.",
    ["Lead my team more confidently", "Prepare for a management role", "Improve team performance", "Handle difficult conversations well"],
    [
      "Choose one leadership behaviour to strengthen for {targetRole} and identify a real situation where it matters.",
      "Learn a practical approach to feedback, delegation, meetings, planning or conflict management.",
      "Rehearse realistic workplace scenarios and write a short plan for applying the skill with your team.",
      "Ask for feedback, review the outcome and keep evidence of the improvement you helped make.",
    ],
    "Leadership practice at work",
    ["Set clear expectations and delegate fairly", "Give useful feedback and handle a difficult conversation", "Run a meeting that ends in decisions and owners", "Make a team plan and review the result"],
    ["courses", "upload", "timetable", "toolkit", "growth", "record"],
  ),
  "Starting or growing a business": make(
    "Business-start and growth pathway",
    "Test the customer problem, understand the numbers, create a simple offer and grow through small, measured experiments.",
    ["Validate my business idea", "Launch my first offer", "Increase sales and profit", "Build a stable business operation"],
    [
      "Speak with likely customers for {targetRole} and check whether the problem and demand are real before spending heavily.",
      "Cost the offer, set a price, record cash flow and choose one affordable way to reach customers.",
      "Run a small sales test, track enquiries and repeat purchases, then adjust the offer using what you learn.",
      "Check registration, tax and sector rules with the relevant official agencies before taking regulated steps.",
    ],
    "Business skills and a first launch",
    ["Test a customer problem before investing", "Work out costs, price and break-even sales", "Create a simple marketing and sales experiment", "Keep business records and check official requirements"],
    ["helpers", "growth", "courses", "upload", "timetable", "toolkit"],
  ),
};

export const pathByTrack = (track) => PRO_PATHWAYS[track] || null;
export const professionalPathChoices = () => Object.keys(PRO_PATHWAYS);

export function pathwayForProfile(profile = {}) {
  const base = pathByTrack(profile.track);
  if (!base) return null;
  const credential = profile.certification || profile.awardingBody || profile.targetRole || profile.track;
  const body = profile.awardingBody || "the professional body or provider";
  const skill = profile.skillFocus || profile.targetRole || profile.jobTitle || "your selected skill";
  const study = profile.programme || [profile.award, profile.institution].filter(Boolean).join(" at ") || "your programme";
  const targetRole = profile.targetRole || profile.skillFocus || profile.jobTitle || "your target role";
  const vars = { credential, body, skill, study, stage: profile.stage || "your current stage", jobTitle: profile.jobTitle || "your current role", targetRole };
  const fill = (text) => String(text || "").replace(/\{(\w+)\}/g, (_, key) => vars[key] || "your goal");
  const search = profile.certification || profile.skillFocus || profile.targetRole || profile.programme || profile.track;
  const focus = [profile.certification, profile.stage, profile.skillFocus, profile.targetRole, profile.programme].filter(Boolean).join(" · ") || profile.track;
  return {
    track: profile.track,
    title: base.title,
    intro: fill(base.intro),
    outcomes: [...base.outcomes],
    steps: base.steps.map(fill),
    lessons: base.lessons.map((topic) => ({ ...topic, name: profile.certification ? `${profile.certification}: ${topic.name}` : profile.skillFocus ? `${profile.skillFocus}: ${topic.name}` : topic.name, lessons: topic.lessons.map(fill) })),
    actions: base.actionIds.map((id) => ({ ...COMMON_ACTIONS[id] })),
    search: String(search || "").trim().slice(0, 120),
    selectedGoal: profile.goal || "",
    selectedStage: profile.stage || "",
    examDate: profile.examDate || "",
    focus,
  };
}
