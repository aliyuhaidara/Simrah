/**
 * ijmb.js - v1.63 the Interim Joint Matriculation Board (IJMB) programme for "Learn with Simrah".
 * Plain ES module, no dependencies.
 *
 * IJMB is a one-session Advanced Level (A/L) programme moderated by Ahmadu Bello University (ABU), Zaria, for
 * students who have finished secondary school. Candidates study three A/L subjects chosen for the degree they want,
 * sit the IJMB examination, and use the points to apply through JAMB Direct Entry for admission to 200 level.
 * Lessons are written from each topic's title (t) and one-line description (d), like the school curriculum; `p`
 * names the paper a topic mostly belongs to.
 *
 * ---------------------------------------------------------------------------
 * RESEARCH NOTES (checked 30 October 2026)
 * ---------------------------------------------------------------------------
 *  - Duration: 9 to 12 months (one academic session), in two semesters at accredited centres (universities,
 *    colleges of education, polytechnics and private study centres). Many centres write a first-semester
 *    examination; the final IJMB examination is set and moderated from ABU Zaria.
 *  - 2025 final examination: 17 to 28 June 2025 (proposed timetable), in 3-hour paper sessions.
 *    https://www.freshnote.com.ng/2026/05/the-2025-ijmb-examination-timetable.html
 *  - Papers in the 2025 timetable: Biology I, II, IIIA, IIIB; Physics I, II, IIIA, IIIB; Chemistry I, II, IIIA,
 *    IIIB (the IIIA/IIIB papers are the practicals); A/L Mathematics I, II, III; Literature I, II, III;
 *    Economics I, II, III; History I, II, III; Islamic Studies I, II, III; CRS I, II, III; Arabic I, II, III;
 *    Hausa I (objective), II, III; Geology I, II, III; Accounting I, II; Business Management I, II;
 *    Sociology I, II; Geography I, II; Government I, II; O/L Mathematics I, II; O/L English I (objective), II.
 *  - Grading (A/L subjects): A 70+ = 5 points, B 60-69 = 4, C 50-59 = 3, D 45-49 = 2, E 40-44 = 1, F 0-39 = 0.
 *    One extra point when none of the three subjects is an F, so 16 points is the most.
 *    O/L English and Mathematics are graded A (70+), C (40-69), P (35-39), F, and carry no points.
 *    https://ijmbregportal.blogspot.com/2018/04/subjects-grading.html
 *  - Continuous assessment is part of each subject's mark (20% is reported by centres); science subjects
 *    except A/L Mathematics have practical papers.
 *    https://sowwiseinternationalacademy.wordpress.com/ijmb-2/structure/
 *  - Entry: five O-level credits (WAEC, NECO or NABTEB) in relevant subjects, usually with English and
 *    Mathematics, in not more than two sittings; awaiting results is accepted at many centres. No UTME needed.
 *  - Results come out about two to three months after the examination. Candidates then register for JAMB
 *    Direct Entry, choose the course, and follow up admission on JAMB CAPS.
 *  - Points universities ask for vary by university and course (often 5 to 10, more for Law and Medicine), and
 *    some universities do not accept IJMB at all or only for 100 level. These change every year.
 *    https://academicful.com/universities-ijmb-points
 *  - Subject combinations by course: https://studentvillage.com.ng/ijmb-subject-combination-200-level-admission
 *
 * UNCERTAIN / CONFIRM WITH OFFICIAL SOURCES:
 *  - IJMB does not publish a full public syllabus online; the topic lists below follow the A/L papers and the
 *    100-level university courses they lead to, and say which paper a topic is mostly examined in. Centres may
 *    teach them in a different order.
 *  - Fees differ by centre; dates, points and accepting universities change every session.
 */

export const IJMB = {
  id: "ijmb",
  name: "IJMB",
  full: "Interim Joint Matriculation Board (IJMB) A-Level programme, moderated by Ahmadu Bello University, Zaria",
  forClasses: ["Finished school (preparing for exams)"],
  when: "A one-session programme of 9 to 12 months, in two semesters. Centres usually admit from about August to October, many write a first-semester exam mid-session, and the final IJMB examination is in June (17 to 28 June in 2025). Results come out about two to three months later.",
  format: "Three A-Level subjects, each examined in two or three papers of up to 3 hours. Most papers are theory and essay questions; some include an objective section (Hausa Paper I and O-Level English Paper I are objective). Biology, Chemistry and Physics add practical papers (IIIA and IIIB). Continuous assessment during the session counts towards each subject's mark.",
  grading: "Each A-Level subject is graded A (70 and above, 5 points), B (60 to 69, 4), C (50 to 59, 3), D (45 to 49, 2), E (40 to 44, 1) or F (below 40, 0). One extra point is added when none of the three subjects is an F, so 16 points is the most. O-Level English and Mathematics, for those without the credits, are graded A, C, P or F and carry no points.",
  subjects: "Three A-Level subjects that match the degree you want, from: Accounting, Arabic, Biology, Business Management, Chemistry, Christian Religious Studies, Economics, Geography, Geology, Government, Hausa, History, Islamic Studies, Literature in English, Mathematics, Physics and Sociology. You need five O-level credits (WAEC, NECO or NABTEB) for entry, usually with English and Mathematics.",
  tips: [
    "Choose your three subjects from the course you want, not from what friends are taking: the combination decides which degrees you can enter.",
    "Aim above the minimum. Many universities ask for 5 to 10 points, and Law and Medicine ask for much more.",
    "Never leave a subject at F: the bonus point only comes when all three subjects pass.",
    "IJMB papers are mostly theory. Practise full written answers: define, explain, give examples, and show every step of a calculation.",
    "Keep your continuous assessment strong from the first week; it is part of your final mark.",
    "In the sciences, practise the practical papers: tables with units, correct significant figures, graphs with labelled axes, and precautions.",
    "Make sure your centre is accredited by the IJMB before you pay, and keep your registration slip and receipts.",
    "When results are out, register for JAMB Direct Entry quickly, check the university's IJMB points for your course, and follow your admission on JAMB CAPS.",
  ],
  official: null, // no single public IJMB site was confirmed; the page points to the accredited centre and ABU Zaria
};

/** The grade and points an A-Level mark earns. */
export const IJMB_GRADES = [
  { grade: "A", min: 70, points: 5, label: "Excellent" },
  { grade: "B", min: 60, points: 4, label: "Very good" },
  { grade: "C", min: 50, points: 3, label: "Good" },
  { grade: "D", min: 45, points: 2, label: "Merit" },
  { grade: "E", min: 40, points: 1, label: "Pass" },
  { grade: "F", min: 0, points: 0, label: "Fail" },
];
export const ijmbGrade = (percent) => IJMB_GRADES.find((g) => Number(percent) >= g.min) || IJMB_GRADES[IJMB_GRADES.length - 1];
/** Total points for three marks (or grades): the points of each, plus one when none is an F. */
export function ijmbPoints(list) {
  const grades = list.map((x) => (typeof x === "string" ? IJMB_GRADES.find((g) => g.grade === x.toUpperCase()) : ijmbGrade(x))).filter(Boolean);
  const sum = grades.reduce((n, g) => n + g.points, 0);
  const bonus = grades.length === 3 && grades.every((g) => g.grade !== "F") ? 1 : 0;
  return { points: sum + bonus, bonus, grades: grades.map((g) => g.grade) };
}

/** The year of an IJMB student, in order. */
export const IJMB_STEPS = [
  { t: "Pick your course and combination", d: "Decide the degree you want, then the three A-Level subjects it needs. Check the university's own requirements." },
  { t: "Apply to an accredited centre", d: "Buy the form at an IJMB-accredited centre, usually from about July to October. Bring five O-level credits (WAEC, NECO or NABTEB)." },
  { t: "First semester", d: "Lectures, tests and assignments. Continuous assessment starts counting now. Many centres write a first-semester exam." },
  { t: "Second semester and practicals", d: "The rest of the syllabus, practical classes for the sciences, and revision with past papers." },
  { t: "The IJMB examination", d: "Written in June (17 to 28 June in 2025), two or three papers per subject, moderated from ABU Zaria." },
  { t: "Results and points", d: "Out about two to three months later. Your points are your three grades plus one if none is an F, out of 16." },
  { t: "JAMB Direct Entry", d: "Register for Direct Entry on the JAMB portal with your IJMB result, choose your course and university, and accept the offer on CAPS." },
  { t: "Start at 200 level", d: "Universities that accept IJMB admit you into the second year of the degree." },
];

/**
 * Points universities have been reported to ask for. They change every year and by course, so the page always
 * says to confirm with the university. Medicine and Law are much higher than the general figure.
 */
export const IJMB_POINTS = [
  ["Ahmadu Bello University, Zaria", 10], ["University of Ilorin", 10], ["University of Abuja", 10], ["Federal University of Technology, Minna", 10],
  ["University of Benin", 9], ["University of Maiduguri", 9], ["Umaru Musa Yar'adua University, Katsina", 9], ["Bayero University, Kano", 8],
  ["University of Uyo", 8], ["University of Jos", 7], ["Plateau State University", 7], ["Modibbo Adama University, Yola", 7],
  ["Federal University of Agriculture, Abeokuta", 7], ["Nnamdi Azikiwe University", 6], ["Igbinedion University", 5],
];
export const IJMB_POINTS_NOTE = "Reported general figures. Courses such as Law (often 11 or more) and Medicine (often 13 or more) ask for far more, and a few universities take IJMB only for 100 level or not at all. Confirm on the university's website and the JAMB brochure.";

/** IJMB subject combinations by intended degree. */
export const IJMB_COMBINATIONS = [
  // Sciences
  { course: "Medicine and Surgery", subjects: ["Biology", "Chemistry", "Physics"], note: "Few universities admit Medicine through IJMB; those that do ask for high points." },
  { course: "Dentistry", subjects: ["Biology", "Chemistry", "Physics"] },
  { course: "Pharmacy", subjects: ["Biology", "Chemistry", "Physics"] },
  { course: "Nursing Science", subjects: ["Biology", "Chemistry", "Physics"] },
  { course: "Medical Laboratory Science", subjects: ["Biology", "Chemistry", "Physics"] },
  { course: "Physiotherapy", subjects: ["Biology", "Chemistry", "Physics"] },
  { course: "Radiography", subjects: ["Biology", "Chemistry", "Physics"] },
  { course: "Veterinary Medicine", subjects: ["Biology", "Chemistry", "Physics"] },
  { course: "Anatomy", subjects: ["Biology", "Chemistry", "Physics or Mathematics"] },
  { course: "Physiology", subjects: ["Biology", "Chemistry", "Physics"] },
  { course: "Biochemistry", subjects: ["Biology", "Chemistry", "Physics"] },
  { course: "Microbiology", subjects: ["Biology", "Chemistry", "Physics or Mathematics"] },
  { course: "Biological Sciences", subjects: ["Biology", "Chemistry", "Physics or Mathematics"] },
  { course: "Botany", subjects: ["Biology", "Chemistry", "another science"] },
  { course: "Zoology", subjects: ["Biology", "two of Physics, Chemistry, Mathematics"] },
  { course: "All Engineering courses", subjects: ["Mathematics", "Physics", "Chemistry"], note: "Civil, Mechanical, Electrical, Electronic, Chemical, Computer, Petroleum, Agricultural, Metallurgical and others." },
  { course: "Computer Science", subjects: ["Mathematics", "Physics", "Chemistry or Economics"] },
  { course: "Mathematics", subjects: ["Mathematics", "two of Physics, Chemistry, Biology, Economics"] },
  { course: "Statistics", subjects: ["Mathematics", "two of Physics, Chemistry, Biology"] },
  { course: "Physics", subjects: ["Physics", "Mathematics", "Chemistry or Biology"] },
  { course: "Chemistry", subjects: ["Chemistry", "two of Physics, Biology, Mathematics"] },
  { course: "Industrial Chemistry", subjects: ["Chemistry", "Mathematics", "Physics or Biology"] },
  { course: "Geology", subjects: ["any three of Chemistry, Physics, Mathematics, Biology, Geography, Geology"] },
  { course: "Geography", subjects: ["Geography", "two of Mathematics, Biology, Chemistry, Physics, Economics"] },
  { course: "Architecture, Building, Quantity Surveying", subjects: ["Mathematics", "Physics", "one of Chemistry, Geography, Economics"] },
  { course: "Surveying and Geoinformatics", subjects: ["Mathematics", "Physics", "Geography or Chemistry"] },
  { course: "Urban and Regional Planning", subjects: ["Geography", "two of Economics, Mathematics, Physics, Chemistry"] },
  { course: "Estate Management", subjects: ["Mathematics", "Economics", "one other subject"] },
  { course: "Agriculture (Agronomy, Animal Science, Soil Science, Forestry)", subjects: ["Chemistry", "Biology", "Physics or Mathematics"] },
  { course: "Agricultural Economics and Extension", subjects: ["Chemistry", "Biology", "Mathematics or Economics"] },
  { course: "Food Science and Technology", subjects: ["Chemistry", "Biology", "Mathematics or Physics"] },
  // Social and management sciences
  { course: "Accounting", subjects: ["Accounting", "Economics", "Mathematics or Business Management"] },
  { course: "Business Administration", subjects: ["Economics", "Business Management", "Mathematics or Accounting"] },
  { course: "Banking and Finance", subjects: ["Economics", "Mathematics or Accounting", "Business Management"] },
  { course: "Marketing, Insurance, Human Resource Management", subjects: ["Economics", "Business Management", "one other subject"] },
  { course: "Economics", subjects: ["Economics", "Mathematics", "one of Government, Geography, History, Accounting"] },
  { course: "Public Administration", subjects: ["Government", "Economics", "one other subject"] },
  { course: "Political Science", subjects: ["Government", "two of Economics, History, Sociology, Geography"] },
  { course: "International Relations", subjects: ["Government", "Economics", "History or Literature in English"] },
  { course: "Sociology", subjects: ["Sociology", "two of Government, Economics, Geography, History"] },
  { course: "Psychology", subjects: ["any three Arts or Social Science subjects", "Biology helps at some universities"] },
  { course: "Mass Communication", subjects: ["Literature in English", "Government", "one of Economics, History, Sociology"] },
  { course: "Criminology and Security Studies", subjects: ["Government", "Sociology or Economics", "one of History, Geography, Literature in English"] },
  { course: "Library and Information Science", subjects: ["any three Arts or Social Science subjects"] },
  // Arts, law and religion
  { course: "Law (Common Law)", subjects: ["Literature in English", "Government", "one of CRS, Islamic Studies, History, Economics"] },
  { course: "Sharia / Islamic Law", subjects: ["Islamic Studies or Arabic", "two Arts or Social Science subjects"] },
  { course: "English and Literary Studies", subjects: ["Literature in English", "two Arts subjects"] },
  { course: "Theatre Arts, Linguistics", subjects: ["Literature in English", "two Arts subjects"] },
  { course: "History and International Studies", subjects: ["History or Government", "two Arts or Social Science subjects"] },
  { course: "Islamic Studies", subjects: ["Islamic Studies", "two Arts subjects (Arabic helps)"] },
  { course: "Arabic", subjects: ["Arabic", "two Arts or Social Science subjects"] },
  { course: "Hausa", subjects: ["Hausa", "Literature in English", "one of Arabic, Government, History, Economics"] },
  { course: "Christian Religious Studies", subjects: ["CRS", "two Arts subjects"] },
  { course: "Education (Arts or Science)", subjects: ["the three subjects of the teaching subject you choose"], note: "For example Education Biology takes Biology, Chemistry and Physics or Mathematics." },
];

/**
 * The A-Level syllabus for each IJMB subject, keyed by its curriculum subject id. Subjects that are not taught in
 * secondary school (Business Management, Sociology, Geology) carry their own details in IJMB_ONLY.
 * papers: the papers examined; topics: { t, d, p }.
 */
export const IJMB_ONLY = [
  { id: "business-management", name: "Business Management", stage: "ijmb", group: "commercial", exams: ["IJMB"], emoji: "🏢", topics: {} },
  { id: "sociology", name: "Sociology", stage: "ijmb", group: "art", exams: ["IJMB"], emoji: "👥", topics: {} },
  { id: "geology", name: "Geology", stage: "ijmb", group: "science", exams: ["IJMB"], emoji: "🪨", topics: {} },
];

const P1 = "Paper I", P2 = "Paper II", P3 = "Paper III", PR = "Practical (IIIA/IIIB)";

export const IJMB_SYLLABUS = {
  mathematics: {
    papers: ["Paper I: Pure Mathematics (algebra and trigonometry)", "Paper II: Pure Mathematics (calculus and coordinate geometry)", "Paper III: Applied Mathematics (statistics and mechanics)"],
    topics: [
      { p: P1, t: "Sets, real numbers and indices", d: "Set algebra and Venn diagrams, the real number system, surds, indices and logarithms with their laws." },
      { p: P1, t: "Polynomials and the remainder theorem", d: "Operations on polynomials, the remainder and factor theorems, partial fractions." },
      { p: P1, t: "Quadratic equations and inequalities", d: "Roots and their properties, sum and product of roots, the discriminant, quadratic and modulus inequalities." },
      { p: P1, t: "Sequences and series", d: "Arithmetic and geometric progressions, sums to infinity, sigma notation and mathematical induction." },
      { p: P1, t: "Permutations, combinations and the binomial theorem", d: "Counting principles, nPr and nCr, the binomial expansion for positive integer and rational indices and approximations." },
      { p: P1, t: "Matrices and determinants", d: "Matrix algebra, determinants of 2 by 2 and 3 by 3 matrices, inverses, and solving linear systems." },
      { p: P1, t: "Complex numbers", d: "Algebra of complex numbers, the Argand diagram, modulus and argument, De Moivre's theorem and roots of unity." },
      { p: P1, t: "Circular measure and trigonometric functions", d: "Radians, arc length and sector area, graphs of trigonometric functions, identities." },
      { p: P1, t: "Compound angles and trigonometric equations", d: "Addition formulae, double and half angles, R cos(x - a) form, and general solutions of trigonometric equations." },
      { p: P1, t: "Vectors in two and three dimensions", d: "Vector algebra, the scalar and vector products, equations of lines and planes." },
      { p: P2, t: "Functions and their graphs", d: "Domain and range, composite and inverse functions, odd and even functions, sketching curves." },
      { p: P2, t: "Coordinate geometry of lines and circles", d: "Distance, gradient, equations of lines, the circle, tangents and normals." },
      { p: P2, t: "Conic sections", d: "The parabola, ellipse and hyperbola in standard and parametric forms." },
      { p: P2, t: "Limits and continuity", d: "Limits of functions, standard limits and continuity." },
      { p: P2, t: "Differentiation", d: "First principles, rules of differentiation, implicit and parametric differentiation, derivatives of trigonometric, exponential and logarithmic functions." },
      { p: P2, t: "Applications of differentiation", d: "Rates of change, tangents and normals, maxima and minima, curve sketching and small changes." },
      { p: P2, t: "Integration", d: "Standard integrals, substitution, integration by parts and by partial fractions." },
      { p: P2, t: "Applications of integration", d: "Areas under and between curves, volumes of revolution and mean values." },
      { p: P2, t: "Differential equations", d: "First-order equations with separable variables and simple applications to growth and decay." },
      { p: P3, t: "Descriptive statistics", d: "Frequency distributions, measures of location and spread, grouped data and graphical presentation." },
      { p: P3, t: "Probability", d: "Sample spaces, addition and multiplication rules, conditional probability and independence." },
      { p: P3, t: "Probability distributions", d: "Discrete random variables, expectation and variance, the binomial and Poisson distributions, and the normal distribution." },
      { p: P3, t: "Correlation and regression", d: "Scatter diagrams, Pearson and Spearman correlation, and the least-squares regression line." },
      { p: P3, t: "Kinematics", d: "Motion in a straight line with constant and variable acceleration, and projectiles." },
      { p: P3, t: "Statics and equilibrium of forces", d: "Resultants, resolution, equilibrium of a particle, friction and moments." },
      { p: P3, t: "Newton's laws and dynamics", d: "Newton's laws, connected particles, work, energy, power, impulse and momentum." },
      { p: P3, t: "Circular motion and simple harmonic motion", d: "Uniform circular motion, conical pendulum and simple harmonic motion." },
    ],
  },
  physics: {
    papers: ["Paper I: Mechanics, properties of matter and heat", "Paper II: Waves, optics, electricity, magnetism and modern physics", "Papers IIIA and IIIB: Practical"],
    topics: [
      { p: P1, t: "Units, dimensions and errors", d: "SI units, dimensional analysis, significant figures and errors in measurement." },
      { p: P1, t: "Vectors and kinematics", d: "Vector addition and resolution, equations of motion, motion graphs and projectiles." },
      { p: P1, t: "Newton's laws and momentum", d: "Force, inertia, linear momentum, impulse, conservation of momentum and collisions." },
      { p: P1, t: "Work, energy and power", d: "Work done by a force, kinetic and potential energy, conservation of energy and efficiency." },
      { p: P1, t: "Circular motion and gravitation", d: "Angular velocity, centripetal force, Newton's law of gravitation, gravitational field and satellites." },
      { p: P1, t: "Rotational motion", d: "Moments, torque, moment of inertia, angular momentum and rotational kinetic energy." },
      { p: P1, t: "Simple harmonic motion", d: "Equations of SHM, the simple pendulum, mass on a spring, energy in SHM, damping and resonance." },
      { p: P1, t: "Elasticity", d: "Stress, strain, Young's modulus, the stress-strain curve and energy stored in a stretched wire." },
      { p: P1, t: "Fluids: pressure, surface tension and viscosity", d: "Pressure in fluids, Archimedes' principle, surface tension, capillarity, viscosity and Stokes' law." },
      { p: P1, t: "Temperature and thermometry", d: "Temperature scales, thermometric properties and types of thermometer." },
      { p: P1, t: "Heat capacity, latent heat and expansion", d: "Specific heat and latent heat measurements, and expansion of solids, liquids and gases." },
      { p: P1, t: "Gas laws and the kinetic theory", d: "The ideal gas equation, kinetic theory of gases, and real gases." },
      { p: P1, t: "Thermodynamics and heat transfer", d: "First law of thermodynamics, isothermal and adiabatic changes, conduction, convection and radiation." },
      { p: P2, t: "Wave motion", d: "Progressive and stationary waves, wave equation, superposition, interference, diffraction and polarisation." },
      { p: P2, t: "Sound", d: "Speed of sound, resonance in pipes and strings, beats and the Doppler effect." },
      { p: P2, t: "Geometrical optics", d: "Reflection, refraction, total internal reflection, lenses, mirrors and optical instruments." },
      { p: P2, t: "Physical optics", d: "Young's double slit, diffraction gratings and the electromagnetic spectrum." },
      { p: P2, t: "Electrostatics", d: "Coulomb's law, electric field and potential, capacitors in series and parallel, energy stored." },
      { p: P2, t: "Current electricity", d: "Ohm's law, resistivity, Kirchhoff's laws, the potentiometer and the Wheatstone bridge." },
      { p: P2, t: "Magnetism and electromagnetism", d: "Magnetic fields of currents, force on a conductor and a moving charge, and the moving-coil meter." },
      { p: P2, t: "Electromagnetic induction", d: "Faraday's and Lenz's laws, generators, transformers and self and mutual inductance." },
      { p: P2, t: "Alternating current", d: "r.m.s. values, reactance, impedance, resonance in RLC circuits and power in a.c. circuits." },
      { p: P2, t: "Electronics", d: "Semiconductors, the p-n junction diode, rectification, transistors and simple logic gates." },
      { p: P2, t: "Atomic and nuclear physics", d: "The photoelectric effect, energy levels, X-rays, radioactivity, half-life, nuclear reactions and binding energy." },
      { p: PR, t: "Practical physics: measurement and graphs", d: "Taking readings with the right instruments, tables with units, plotting graphs, gradients and intercepts." },
      { p: PR, t: "Practical physics: standard experiments", d: "Pendulum, spring, lenses and mirrors, specific heat, Ohm's law, potentiometer and meter bridge, with precautions and sources of error." },
    ],
  },
  chemistry: {
    papers: ["Paper I: Physical and inorganic chemistry", "Paper II: Organic chemistry and further physical chemistry", "Papers IIIA and IIIB: Practical"],
    topics: [
      { p: P1, t: "Atomic structure", d: "Subatomic particles, isotopes, mass spectrometry, quantum numbers, orbitals and electronic configuration." },
      { p: P1, t: "Periodic table and periodicity", d: "Trends in atomic radius, ionisation energy, electron affinity and electronegativity across periods and down groups." },
      { p: P1, t: "Chemical bonding and shapes of molecules", d: "Ionic, covalent, dative and metallic bonding, VSEPR shapes, hybridisation, intermolecular forces and hydrogen bonding." },
      { p: P1, t: "The mole concept and stoichiometry", d: "Relative masses, the mole, empirical and molecular formulae, reacting masses and gas volumes." },
      { p: P1, t: "States of matter", d: "Gas laws, the kinetic theory, real gases, liquids, and the structure of solids." },
      { p: P1, t: "Energetics", d: "Enthalpy changes, Hess's law, bond energies, Born-Haber cycles and lattice energy." },
      { p: P1, t: "Chemical kinetics", d: "Rates of reaction, rate equations, order of reaction, half-life, activation energy and catalysis." },
      { p: P1, t: "Chemical equilibrium", d: "Dynamic equilibrium, Kc and Kp, Le Chatelier's principle and industrial processes." },
      { p: P1, t: "Acids, bases and ionic equilibria", d: "Bronsted-Lowry theory, pH, Ka and Kb, buffers, indicators, titration curves and solubility product." },
      { p: P1, t: "Redox and electrochemistry", d: "Oxidation numbers, balancing redox equations, electrode potentials, electrochemical cells and electrolysis." },
      { p: P1, t: "s-block and p-block elements", d: "Groups 1, 2, 14, 15, 16 and 17: properties, compounds and trends." },
      { p: P1, t: "Transition elements", d: "Properties of the d-block, variable oxidation states, complex ions, colour and catalysis." },
      { p: P2, t: "Introduction to organic chemistry", d: "Functional groups, homologous series, IUPAC naming, isomerism and reaction mechanisms." },
      { p: P2, t: "Alkanes, alkenes and alkynes", d: "Preparation, properties and reactions, including free radical substitution and electrophilic addition." },
      { p: P2, t: "Aromatic compounds", d: "Benzene, its structure and electrophilic substitution, and phenol." },
      { p: P2, t: "Halogenoalkanes", d: "Nucleophilic substitution (SN1 and SN2) and elimination reactions." },
      { p: P2, t: "Alcohols, aldehydes and ketones", d: "Preparation, oxidation, and tests that tell them apart." },
      { p: P2, t: "Carboxylic acids and their derivatives", d: "Acids, esters, amides and acid chlorides; esterification and hydrolysis." },
      { p: P2, t: "Amines, amino acids and proteins", d: "Basicity of amines, amino acids, peptides and proteins." },
      { p: P2, t: "Polymers", d: "Addition and condensation polymers, plastics, nylon and polyesters." },
      { p: P2, t: "Petroleum and industrial chemistry", d: "Crude oil refining in Nigeria, cracking, petrochemicals, and environmental pollution." },
      { p: PR, t: "Volumetric analysis", d: "Acid-base and redox titrations, calculating concentrations, and writing results to the right decimal places." },
      { p: PR, t: "Qualitative analysis", d: "Tests for cations, anions and gases, and recording tests, observations and inferences." },
      { p: PR, t: "Organic practical tests", d: "Tests for unsaturation, alcohols, carbonyl compounds, carboxylic acids and reducing sugars." },
    ],
  },
  biology: {
    papers: ["Paper I: Cell biology, diversity of life, and genetics", "Paper II: Physiology, ecology and evolution", "Papers IIIA and IIIB: Practical"],
    topics: [
      { p: P1, t: "The cell and its organelles", d: "Prokaryotic and eukaryotic cells, structure and function of organelles, and the light and electron microscopes." },
      { p: P1, t: "Biological molecules", d: "Carbohydrates, lipids, proteins and nucleic acids: structure, tests and functions." },
      { p: P1, t: "Enzymes", d: "Properties, mechanism, factors affecting activity and inhibition." },
      { p: P1, t: "Cell membrane and transport", d: "The fluid mosaic model, diffusion, osmosis, active transport, endocytosis and exocytosis." },
      { p: P1, t: "Cell division", d: "Mitosis and meiosis, their stages and significance." },
      { p: P1, t: "Classification of living things", d: "Principles of taxonomy, binomial nomenclature, and the kingdoms of life." },
      { p: P1, t: "Viruses, bacteria, protists and fungi", d: "Structure, reproduction, economic importance and diseases they cause in Nigeria." },
      { p: P1, t: "The plant kingdom", d: "Algae, mosses, ferns, gymnosperms and angiosperms: features and life cycles." },
      { p: P1, t: "The animal kingdom", d: "Major invertebrate and vertebrate phyla and classes, with their distinguishing features." },
      { p: P1, t: "Mendelian genetics", d: "Monohybrid and dihybrid crosses, dominance, sex linkage, multiple alleles and blood groups." },
      { p: P1, t: "Molecular genetics", d: "DNA replication, protein synthesis, mutation and an introduction to genetic engineering." },
      { p: P2, t: "Nutrition in plants and animals", d: "Photosynthesis (light and dark reactions), modes of nutrition and digestion in mammals." },
      { p: P2, t: "Respiration", d: "Glycolysis, the Krebs cycle, the electron transport chain, anaerobic respiration and gas exchange." },
      { p: P2, t: "Transport in plants and animals", d: "Xylem and phloem, transpiration, the mammalian heart, blood vessels and blood." },
      { p: P2, t: "Excretion and homeostasis", d: "The kidney and nephron, osmoregulation, temperature and blood sugar control." },
      { p: P2, t: "Coordination: nervous and hormonal", d: "Neurones, the nerve impulse, synapses, the brain, sense organs and the endocrine glands." },
      { p: P2, t: "Plant hormones and responses", d: "Auxins, gibberellins and other plant growth regulators, tropisms and photoperiodism." },
      { p: P2, t: "Support and movement", d: "Skeletons, joints and muscle contraction, and support in plants." },
      { p: P2, t: "Reproduction and development", d: "Reproduction in flowering plants and mammals, the menstrual cycle, fertilisation and growth." },
      { p: P2, t: "Ecology", d: "Ecosystems, energy flow, food webs, nutrient cycles, population and Nigerian biomes." },
      { p: P2, t: "Evolution", d: "Theories of evolution, natural selection, evidence for evolution and speciation." },
      { p: PR, t: "Practical biology: specimens and drawing", d: "Identifying specimens, biological drawings with labels and magnification, and observable features." },
      { p: PR, t: "Practical biology: tests and experiments", d: "Food tests, osmosis, enzyme and photosynthesis experiments, with controls, results and conclusions." },
    ],
  },
  economics: {
    papers: ["Paper I: Principles of economics (microeconomics)", "Paper II: Macroeconomics and the Nigerian economy", "Paper III: Objective questions across the syllabus"],
    topics: [
      { p: P1, t: "Nature and scope of economics", d: "Scarcity, choice, opportunity cost, economic systems, and positive and normative economics." },
      { p: P1, t: "Demand and supply", d: "Laws of demand and supply, determinants, shifts and movements, and market equilibrium." },
      { p: P1, t: "Elasticity", d: "Price, income and cross elasticity of demand, elasticity of supply, and their uses." },
      { p: P1, t: "Consumer behaviour", d: "Cardinal utility, diminishing marginal utility, indifference curves and the budget line." },
      { p: P1, t: "Theory of production", d: "Factors of production, short-run and long-run production, returns to scale." },
      { p: P1, t: "Theory of costs and revenue", d: "Fixed, variable, average and marginal costs, economies of scale, and revenue curves." },
      { p: P1, t: "Market structures", d: "Perfect competition, monopoly, monopolistic competition and oligopoly, with price and output decisions." },
      { p: P1, t: "Factor pricing and distribution", d: "Wages, rent, interest and profit, and marginal productivity theory." },
      { p: P2, t: "National income", d: "Concepts and measurement of national income, its uses and problems in Nigeria." },
      { p: P2, t: "Consumption, saving and investment", d: "Keynesian consumption function, multiplier and accelerator." },
      { p: P2, t: "Money and banking", d: "Functions of money, demand and supply of money, commercial banks, the Central Bank of Nigeria and monetary policy." },
      { p: P2, t: "Inflation, deflation and unemployment", d: "Causes, effects and control, and the Phillips curve." },
      { p: P2, t: "Public finance", d: "Government revenue and expenditure, taxation, budgets, deficit financing and public debt." },
      { p: P2, t: "International trade and balance of payments", d: "Comparative advantage, terms of trade, the balance of payments, exchange rates and the naira." },
      { p: P2, t: "Economic growth and development", d: "Growth versus development, development planning, and problems of developing economies." },
      { p: P2, t: "The Nigerian economy", d: "Agriculture, oil and industry, population, privatisation, and economic integration such as ECOWAS and AfCFTA." },
      { p: P3, t: "Economics objective practice", d: "Short definitions, graphs and calculations across the whole syllabus, as in the objective paper." },
    ],
  },
  government: {
    papers: ["Paper I: Elements of government and political ideas", "Paper II: Nigerian government and politics, and international relations"],
    topics: [
      { p: P1, t: "Meaning and scope of government", d: "Government as an institution, a process and an academic field; politics and political science." },
      { p: P1, t: "Basic concepts", d: "State, nation, sovereignty, power, authority, legitimacy, influence and political culture." },
      { p: P1, t: "Political ideologies", d: "Liberalism, conservatism, socialism, communism, fascism and capitalism." },
      { p: P1, t: "Forms of government", d: "Democracy, monarchy, aristocracy, oligarchy, military rule, and unitary, federal and confederal systems." },
      { p: P1, t: "Constitutions and constitutionalism", d: "Types of constitution, sources, the rule of law, separation of powers and checks and balances." },
      { p: P1, t: "Organs of government", d: "The legislature, executive and judiciary, their functions and relations." },
      { p: P1, t: "Citizenship and human rights", d: "Rights and duties of citizens, ways of acquiring citizenship, and fundamental human rights." },
      { p: P1, t: "Political parties, pressure groups and public opinion", d: "Party systems, functions of parties and pressure groups, and how public opinion is formed." },
      { p: P1, t: "Elections and electoral systems", d: "Franchise, electoral systems, electoral bodies and the conduct of free and fair elections." },
      { p: P1, t: "Public administration and local government", d: "The civil service, public corporations and local government systems." },
      { p: P2, t: "Pre-colonial political systems in Nigeria", d: "Hausa-Fulani emirates, the Yoruba Oyo empire, Igbo segmentary system, and others." },
      { p: P2, t: "Colonial administration and nationalism", d: "British indirect rule, the colonial constitutions (Clifford to Lyttelton) and the nationalist movement." },
      { p: P2, t: "Independence and the First Republic", d: "The 1960 and 1963 constitutions, the parliamentary system and the crises that ended it." },
      { p: P2, t: "Military rule in Nigeria", d: "Causes of military intervention, the civil war, and military regimes and their legacy." },
      { p: P2, t: "The 1979 and 1999 constitutions", d: "The presidential system, the Fourth Republic, amendments and current issues." },
      { p: P2, t: "Nigerian federalism", d: "Creation of states, revenue allocation, the federal character principle and intergovernmental relations." },
      { p: P2, t: "Nigeria's foreign policy", d: "Principles, Africa as centrepiece, and Nigeria in ECOWAS, the AU, the Commonwealth and the UN." },
      { p: P2, t: "International organisations", d: "The UN, AU, ECOWAS, OPEC and the Commonwealth: aims, organs and achievements." },
    ],
  },
  "literature-in-english": {
    papers: ["Paper I: Prose", "Paper II: Drama", "Paper III: Poetry and literary appreciation"],
    topics: [
      { p: P1, t: "Literary terms and devices", d: "Plot, setting, theme, characterisation, point of view, irony, symbolism and style." },
      { p: P1, t: "The novel: African prose", d: "Reading set African novels for theme, character, narrative technique and context. Check your centre's current set texts." },
      { p: P1, t: "The novel: non-African prose", d: "Reading set non-African novels and comparing them with African fiction. Check the current set texts." },
      { p: P1, t: "Writing a literature essay", d: "Planning, using quotation and evidence, and answering exactly the question set." },
      { p: P2, t: "Elements of drama", d: "Tragedy, comedy, tragicomedy, dramatic irony, soliloquy, stage directions and conflict." },
      { p: P2, t: "Shakespeare", d: "Studying the set Shakespeare play: plot, characters, language and themes." },
      { p: P2, t: "African drama", d: "Set plays by African dramatists such as Soyinka, Rotimi and Osofisan: themes and techniques." },
      { p: P2, t: "Non-African drama", d: "Set modern plays: structure, characters and context." },
      { p: P3, t: "Elements of poetry", d: "Imagery, figures of speech, rhythm, rhyme, metre, tone, mood and poetic forms." },
      { p: P3, t: "African poetry", d: "Set African poems: subject matter, themes and devices." },
      { p: P3, t: "Non-African poetry", d: "Set non-African poems from different periods." },
      { p: P3, t: "Unseen prose and poetry", d: "Appreciating passages you have not seen before: what is said, how it is said, and its effect." },
      { p: P3, t: "Literary history and criticism", d: "Major periods and movements, oral literature, and approaches to criticism." },
    ],
  },
  "financial-accounting": {
    papers: ["Paper I: Financial accounting", "Paper II: Cost, partnership, company and public sector accounts"],
    topics: [
      { p: P1, t: "Nature and purpose of accounting", d: "Users of accounting information, accounting concepts and conventions, and the accounting equation." },
      { p: P1, t: "Books of original entry and the ledger", d: "Source documents, journals, double entry and the ledger." },
      { p: P1, t: "Trial balance and errors", d: "Preparing the trial balance, errors that do and do not affect it, and suspense accounts." },
      { p: P1, t: "Cash book and bank reconciliation", d: "Three-column cash book, petty cash and bank reconciliation statements." },
      { p: P1, t: "Adjustments and depreciation", d: "Accruals, prepayments, bad and doubtful debts, and methods of depreciation." },
      { p: P1, t: "Final accounts of a sole trader", d: "Income statement and statement of financial position with adjustments." },
      { p: P1, t: "Control accounts and incomplete records", d: "Sales and purchases ledger control accounts, and accounts from incomplete records." },
      { p: P1, t: "Accounts of not-for-profit organisations", d: "Receipts and payments, income and expenditure, and accumulated fund." },
      { p: P1, t: "Manufacturing accounts", d: "Prime cost, factory overheads, work in progress and cost of production." },
      { p: P2, t: "Partnership accounts", d: "Appropriation, current and capital accounts, admission, retirement and dissolution." },
      { p: P2, t: "Company accounts", d: "Shares and debentures, issue of shares, and published financial statements." },
      { p: P2, t: "Interpretation of accounts", d: "Ratio analysis: profitability, liquidity, efficiency and gearing." },
      { p: P2, t: "Cost accounting", d: "Elements of cost, absorption and marginal costing, and break-even analysis." },
      { p: P2, t: "Public sector accounting", d: "Government accounting in Nigeria, the Consolidated Revenue Fund, and budgets." },
      { p: P2, t: "Computerised accounting and ethics", d: "Accounting software, internal control and professional ethics." },
    ],
  },
  "business-management": {
    papers: ["Paper I: Principles of business and management", "Paper II: Functional areas of business"],
    topics: [
      { p: P1, t: "Business and its environment", d: "Nature of business, objectives, stakeholders, and the PESTLE environment in Nigeria." },
      { p: P1, t: "Forms of business organisation", d: "Sole proprietorship, partnership, companies, cooperatives and public enterprises." },
      { p: P1, t: "Evolution of management thought", d: "Classical, behavioural, quantitative, systems and contingency schools." },
      { p: P1, t: "Functions of management", d: "Planning, organising, staffing, directing, coordinating and controlling." },
      { p: P1, t: "Decision making", d: "Types of decisions, the decision-making process and tools." },
      { p: P1, t: "Organisation structure", d: "Line, staff and functional structures, span of control, delegation and centralisation." },
      { p: P1, t: "Leadership, motivation and communication", d: "Leadership styles, theories of motivation (Maslow, Herzberg, McGregor) and communication in organisations." },
      { p: P1, t: "Business ethics and social responsibility", d: "Ethics, corporate governance and corporate social responsibility." },
      { p: P2, t: "Human resource management", d: "Recruitment, selection, training, appraisal, compensation and labour relations." },
      { p: P2, t: "Marketing management", d: "The marketing concept, market research, the marketing mix and consumer behaviour." },
      { p: P2, t: "Production and operations management", d: "Production systems, plant location and layout, quality control and inventory." },
      { p: P2, t: "Financial management", d: "Sources of finance, capital markets, working capital and investment appraisal." },
      { p: P2, t: "Purchasing and supply", d: "Purchasing procedure, stores management and the supply chain." },
      { p: P2, t: "Entrepreneurship and small business", d: "Entrepreneurs, starting a business, the business plan, and support agencies in Nigeria." },
      { p: P2, t: "Office management and information technology", d: "Office organisation, records and the use of ICT in business." },
    ],
  },
  sociology: {
    papers: ["Paper I: Introduction to sociology, theory and methods", "Paper II: Social institutions and Nigerian society"],
    topics: [
      { p: P1, t: "Nature and scope of sociology", d: "What sociology studies, its origin, and its relation to other social sciences." },
      { p: P1, t: "Founding thinkers", d: "Comte, Durkheim, Weber, Marx and Spencer: their key ideas." },
      { p: P1, t: "Sociological theories", d: "Functionalism, conflict theory and symbolic interactionism." },
      { p: P1, t: "Research methods", d: "The scientific method, surveys, interviews, observation, sampling and ethics." },
      { p: P1, t: "Culture and society", d: "Elements of culture, norms, values, cultural change and diversity in Nigeria." },
      { p: P1, t: "Socialisation", d: "Agents of socialisation, the self, and roles and status." },
      { p: P1, t: "Social groups and organisations", d: "Primary and secondary groups, bureaucracy and formal organisations." },
      { p: P1, t: "Deviance and social control", d: "Theories of deviance, crime, and formal and informal social control." },
      { p: P2, t: "Social stratification", d: "Class, caste, status, social mobility and inequality." },
      { p: P2, t: "Marriage and the family", d: "Types of marriage and family, functions, and changes in the Nigerian family." },
      { p: P2, t: "Religion and society", d: "Functions of religion and religious diversity in Nigeria." },
      { p: P2, t: "Education and society", d: "Functions of education, and education and social change." },
      { p: P2, t: "Economy, work and politics", d: "Economic and political institutions, work, and industrialisation." },
      { p: P2, t: "Population and urbanisation", d: "Demographic concepts, population growth, migration and urban problems in Nigeria." },
      { p: P2, t: "Social change and social problems", d: "Theories of social change, and problems such as poverty, corruption and insecurity." },
    ],
  },
  geography: {
    papers: ["Paper I: Physical geography and practical geography", "Paper II: Human and regional geography, with Nigeria"],
    topics: [
      { p: P1, t: "The earth in the solar system", d: "Shape, size, rotation and revolution of the earth, latitude, longitude and time." },
      { p: P1, t: "Structure of the earth and rocks", d: "The earth's interior, rock types, plate tectonics, folding, faulting, earthquakes and volcanoes." },
      { p: P1, t: "Weathering and mass wasting", d: "Physical, chemical and biological weathering and mass movement." },
      { p: P1, t: "Landforms of rivers, wind, glaciers and coasts", d: "Erosion, transport and deposition, and the landforms each produces." },
      { p: P1, t: "The atmosphere and climate", d: "Structure of the atmosphere, insolation, pressure and winds, humidity and rainfall, and climate classification." },
      { p: P1, t: "Soils and vegetation", d: "Soil formation and profiles, and the world's natural vegetation belts." },
      { p: P1, t: "Map reading and interpretation", d: "Scales, grid references, contours, cross-sections, gradients and identifying features." },
      { p: P1, t: "Statistical mapping and surveying", d: "Graphs, charts, choropleth and dot maps, and chain and prismatic compass surveying." },
      { p: P1, t: "Remote sensing and GIS", d: "Aerial photographs, satellite imagery and an introduction to geographic information systems." },
      { p: P2, t: "Population geography", d: "Distribution, density, growth, migration and population problems." },
      { p: P2, t: "Settlement geography", d: "Rural and urban settlements, functions, hierarchy and urban problems." },
      { p: P2, t: "Economic activities", d: "Agriculture, fishing, forestry, mining, manufacturing and services." },
      { p: P2, t: "Transport and trade", d: "Transport systems, and regional and international trade." },
      { p: P2, t: "Geography of Nigeria", d: "Relief, drainage, climate, vegetation, population, agriculture, minerals, industry and transport in Nigeria." },
      { p: P2, t: "Regional geography of Africa and the world", d: "Selected regions: the ECOWAS states, and major world regions." },
      { p: P2, t: "Environmental problems and resource management", d: "Desertification, erosion, flooding, pollution and conservation." },
    ],
  },
  history: {
    papers: ["Paper I: Nigeria and West Africa before 1800", "Paper II: Nigeria and West Africa from 1800 to independence", "Paper III: Africa and the wider world"],
    topics: [
      { p: P1, t: "Sources and methods of history", d: "Oral tradition, archaeology, written sources, and how historians use them." },
      { p: P1, t: "Early societies in Nigeria", d: "Nok culture, Igbo-Ukwu, Ife and Benin: art, technology and political organisation." },
      { p: P1, t: "The Hausa states and Kanem-Borno", d: "Origins, political systems, trade and the spread of Islam." },
      { p: P1, t: "Oyo and the Yoruba states", d: "Rise, political organisation and decline of the Oyo empire." },
      { p: P1, t: "Benin, the Niger Delta and the Igbo", d: "Political and economic organisation, and trade with Europeans." },
      { p: P1, t: "The western Sudan empires", d: "Ghana, Mali and Songhai: rise, trade across the Sahara, and decline." },
      { p: P2, t: "The Sokoto Jihad and Caliphate", d: "Causes, course and results of the 1804 jihad and the administration of the Caliphate." },
      { p: P2, t: "The Atlantic slave trade and its abolition", d: "Its effects on West Africa, abolition, and legitimate trade." },
      { p: P2, t: "Missionaries and European penetration", d: "Christian missions, explorers, and the trading companies." },
      { p: P2, t: "The British conquest of Nigeria", d: "Resistance, the 1914 amalgamation and the Lugardian system." },
      { p: P2, t: "Colonial economy and society", d: "Cash crops, taxation, transport and education under colonial rule." },
      { p: P2, t: "Nationalism and decolonisation", d: "Nationalist movements, parties, constitutional conferences and independence in 1960." },
      { p: P3, t: "Imperialism and partition of Africa", d: "The Berlin Conference and the scramble for Africa." },
      { p: P3, t: "Decolonisation across Africa", d: "Independence movements in Ghana, Kenya, Algeria and southern Africa." },
      { p: P3, t: "Africa after independence", d: "Pan-Africanism, the OAU and AU, ECOWAS, and post-independence challenges." },
      { p: P3, t: "The world wars and Africa", d: "Africa in the First and Second World Wars and their effects." },
    ],
  },
  crs: {
    papers: ["Paper I: The Old Testament", "Paper II: The New Testament (Gospels and Acts)", "Paper III: The Epistles and Christian doctrine"],
    topics: [
      { p: P1, t: "Creation and the patriarchs", d: "The creation accounts, the fall, and Abraham, Isaac, Jacob and Joseph." },
      { p: P1, t: "Moses and the Exodus", d: "Call of Moses, the plagues, the Passover, the covenant at Sinai and the law." },
      { p: P1, t: "The judges and the monarchy", d: "Deborah, Gideon, Samuel, Saul, David and Solomon." },
      { p: P1, t: "The divided kingdom and the prophets", d: "Elijah, Elisha, Amos, Hosea, Isaiah, Jeremiah and Ezekiel." },
      { p: P1, t: "Exile and return", d: "The Babylonian exile, Ezra and Nehemiah." },
      { p: P2, t: "The Synoptic Gospels", d: "The synoptic problem, and the birth and early ministry of Jesus." },
      { p: P2, t: "Teachings and miracles of Jesus", d: "The Sermon on the Mount, parables and miracles." },
      { p: P2, t: "The passion and resurrection", d: "The last supper, trial, crucifixion and resurrection." },
      { p: P2, t: "The Gospel of John", d: "The signs, the 'I am' sayings and the themes of John." },
      { p: P2, t: "The Acts of the Apostles", d: "Pentecost, the early church, Stephen, Philip, Peter and Paul's journeys." },
      { p: P3, t: "Paul's letters", d: "Romans, Corinthians, Galatians and other epistles: justification, the Spirit and Christian living." },
      { p: P3, t: "The general epistles", d: "Hebrews, James, Peter and John." },
      { p: P3, t: "Christian doctrine and ethics", d: "God, Christ, the Holy Spirit, the church, and Christian ethics in society." },
    ],
  },
  irs: {
    papers: ["Paper I: The Qur'an and Hadith", "Paper II: Tawhid, fiqh and Islamic law", "Paper III: Islamic history and civilisation"],
    topics: [
      { p: P1, t: "Revelation and compilation of the Qur'an", d: "Wahy, the stages of revelation, and compilation under Abu Bakr and 'Uthman." },
      { p: P1, t: "Sciences of the Qur'an", d: "Makki and Madani surahs, asbab al-nuzul, naskh, and tafsir and its methods." },
      { p: P1, t: "Study of selected surahs", d: "Translation and lessons of set surahs and verses. Check your centre's current list." },
      { p: P1, t: "Hadith and its sciences", d: "Compilation, isnad and matn, classification of hadith, and the six books." },
      { p: P1, t: "Study of selected hadith", d: "An-Nawawi's forty hadith and other set texts: meaning and lessons." },
      { p: P2, t: "Tawhid and the articles of faith", d: "Belief in Allah, angels, books, messengers, the Last Day and divine decree; shirk." },
      { p: P2, t: "The sources of Islamic law", d: "Qur'an, Sunnah, ijma', qiyas and other sources, and the schools of law." },
      { p: P2, t: "Ibadat", d: "Taharah, salah, zakah, sawm and hajj with their rules." },
      { p: P2, t: "Mu'amalat: family and commercial law", d: "Marriage, divorce, inheritance, and trade, riba and contracts." },
      { p: P2, t: "Islamic criminal law and the state", d: "Hudud, qisas, ta'zir, and the Islamic political system." },
      { p: P2, t: "Islamic moral teachings", d: "Akhlaq, rights and duties, and moral issues in Nigerian society." },
      { p: P3, t: "The life of the Prophet", d: "The Makkan and Madinan periods, and the Prophet's achievements." },
      { p: P3, t: "The rightly guided caliphs", d: "Abu Bakr, 'Umar, 'Uthman and 'Ali: achievements and challenges." },
      { p: P3, t: "The Umayyads and Abbasids", d: "Expansion, administration and contributions to learning and science." },
      { p: P3, t: "Islam in West Africa and Nigeria", d: "The spread of Islam, the Sokoto Caliphate, scholars and Islamic education in Nigeria." },
    ],
  },
  arabic: {
    papers: ["Paper I: Grammar and composition", "Paper II: Comprehension and translation", "Paper III: Arabic literature"],
    topics: [
      { p: P1, t: "Nahw: the sentence", d: "Nominal and verbal sentences, mubtada' and khabar, fa'il and maf'ul." },
      { p: P1, t: "I'rab and case endings", d: "Marfu', mansub and majrur, and the particles that govern them." },
      { p: P1, t: "Sarf: verb forms", d: "The verb patterns (abwab), the derived forms and their meanings." },
      { p: P1, t: "Kana, inna and their sisters", d: "How they change the nominal sentence." },
      { p: P1, t: "Numbers, adjectives and the idafah", d: "Agreement of numbers and adjectives and the construct state." },
      { p: P1, t: "Composition (insha')", d: "Writing essays, letters and dialogues in Arabic." },
      { p: P2, t: "Comprehension", d: "Reading passages and answering questions in Arabic." },
      { p: P2, t: "Translation", d: "Translating from Arabic into English and from English into Arabic." },
      { p: P2, t: "Balaghah", d: "Rhetoric: tashbih, isti'arah, kinayah and other figures." },
      { p: P3, t: "Pre-Islamic and early Islamic literature", d: "The Jahiliyyah poets, the Mu'allaqat, and literature of the early Islamic era." },
      { p: P3, t: "Umayyad and Abbasid literature", d: "Major poets and prose writers and their styles." },
      { p: P3, t: "Arabic literature in Nigeria", d: "Scholars of the Sokoto Caliphate and Borno and their Arabic works." },
      { p: P3, t: "Set texts", d: "The prescribed poems and prose texts. Check your centre's current list." },
    ],
  },
  hausa: {
    papers: ["Paper I: Objective questions on language", "Paper II: Language: grammar, composition and translation", "Paper III: Literature and culture"],
    topics: [
      { p: P1, t: "Hausa phonology", d: "Sautuka: vowels, consonants, tone and syllable structure." },
      { p: P1, t: "Hausa morphology", d: "Kirar kalma: word formation, plurals, gender and verb grades." },
      { p: P2, t: "Hausa syntax", d: "Ginin jumla: sentence types, tense and aspect, and pronouns." },
      { p: P2, t: "Composition (rubutun insha'i)", d: "Writing essays and letters in standard Hausa." },
      { p: P2, t: "Translation and comprehension", d: "Translating between Hausa and English and reading passages." },
      { p: P2, t: "Hausa dialects and orthography", d: "The main dialects and standard Hausa spelling, including Ajami." },
      { p: P3, t: "Oral literature", d: "Folktales (tatsuniya), proverbs (karin magana), riddles and oral poetry." },
      { p: P3, t: "Written prose and drama", d: "Set Hausa novels and plays: themes, characters and style." },
      { p: P3, t: "Hausa poetry", d: "Classical and modern Hausa poetry: forms, poets and set poems." },
      { p: P3, t: "Hausa culture", d: "Customs, marriage, festivals, occupations, traditional rule and religion in Hausa society." },
    ],
  },
  geology: {
    papers: ["Paper I: Physical and structural geology", "Paper II: Mineralogy, petrology and economic geology", "Paper III: Practical (rocks, minerals, fossils and maps)"],
    topics: [
      { p: P1, t: "The earth as a planet", d: "Origin of the earth, its internal structure and the geological time scale." },
      { p: P1, t: "Plate tectonics", d: "Continental drift, sea-floor spreading, plate boundaries, earthquakes and volcanoes." },
      { p: P1, t: "Geological processes at the surface", d: "Weathering, erosion, transport and deposition by water, wind and ice." },
      { p: P1, t: "Structural geology", d: "Folds, faults, joints and unconformities, and how they form." },
      { p: P1, t: "Stratigraphy and fossils", d: "Principles of stratigraphy, fossilisation and the use of fossils in dating rocks." },
      { p: P2, t: "Minerals", d: "Crystal systems, physical properties and identification of common rock-forming minerals." },
      { p: P2, t: "Igneous rocks", d: "Magma, crystallisation, textures and classification of igneous rocks." },
      { p: P2, t: "Sedimentary rocks", d: "Formation, textures, structures and classification." },
      { p: P2, t: "Metamorphic rocks", d: "Agents and types of metamorphism and the rocks they produce." },
      { p: P2, t: "Geology of Nigeria", d: "The Basement Complex, the Younger Granites and the sedimentary basins." },
      { p: P2, t: "Economic geology", d: "Petroleum, coal, solid minerals and groundwater in Nigeria." },
      { p: P3, t: "Geological maps and practical work", d: "Reading geological maps, cross-sections, and identifying hand specimens of rocks, minerals and fossils." },
    ],
  },
};

/** Subjects with an IJMB syllabus, as { id, papers, topics }. */
export const ijmbSyllabus = (id) => IJMB_SYLLABUS[id] || null;
