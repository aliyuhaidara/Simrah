// A stand-in for the AI providers (Anthropic, OpenAI, Gemini and Meta request/response shapes) so the tests and the
// browser walkthrough can exercise every AI screen with no key and no network.
// Usage as a server: node tests/mock-ai.mjs <port>        In tests: import { startMockAi } from "./mock-ai.mjs"
import { createServer } from "node:http";

const KERNEL = {
  title: "Demand and supply", summary: "Prices come from buyers and sellers meeting in a market.", hook: "Why does tomato cost more in the dry season?",
  prereq: ["What a market is", "Price and quantity"],
  ideas: [
    { h: "Demand", what: "Demand is the quantity buyers are willing and able to buy at each price.", how: "When the price rises, buyers buy less because their money goes less far and substitutes look cheaper.", eg: "At ₦500 a basket Amina buys 2; at ₦300 she buys 4.", pts: ["The demand curve slopes down."] },
    { h: "Supply", what: "Supply is the quantity sellers are willing to offer at each price.", how: "A higher price covers higher costs, so sellers offer more.", eg: "Farmers bring more tomatoes when prices rise.", pts: ["The supply curve slopes up."] },
    { h: "Equilibrium", what: "Equilibrium is the price at which quantity demanded equals quantity supplied.", how: "Shortages push prices up and surpluses push them down until the market clears.", eg: "", pts: ["No shortage or surplus at equilibrium."] },
  ],
  links: "Demand and supply together set the equilibrium price; elasticity, next, says how strongly they respond.",
  terms: [{ term: "Demand", def: "The quantity buyers are willing and able to buy at each price" }, { term: "Equilibrium", def: "Where quantity demanded equals quantity supplied" }],
  diagram: { kind: "cycle", title: "How a market finds its price", nodes: ["Price too high", "Surplus of goods", "Sellers cut prices", "Buyers buy more", "Equilibrium"], note: "A surplus pushes the price down until the market clears." },
  worked: { q: "Qd = 100 − 2P and Qs = 20 + 2P. Find the equilibrium price.", steps: ["Set Qd = Qs: 100 − 2P = 20 + 2P.", "Collect terms: 80 = 4P.", "Divide by 4: P = 20."], ans: "P = 20, Q = 60" },
  analogy: "Like a tug of war between buyers and sellers in Kano market.",
  real: "In the dry season, fewer tomatoes reach Mile 12 market. Buyers still want them, so sellers raise prices until fewer people buy.",
  traps: [{ myth: "A change in price shifts the demand curve.", truth: "A price change moves along the curve; other factors shift it." }],
  exam: ["Draw and label both curves.", "State ceteris paribus."],
  mcq: [
    { q: "What happens at equilibrium?", o: ["Qd = Qs", "Qd > Qs", "Qd < Qs", "Prices rise"], a: 0, why: "Equilibrium means the quantities match.", d: 1 },
    { q: "Price rises, demand?", o: ["Falls", "Rises", "Unchanged", "Doubles"], a: 0, why: "Law of demand.", d: 1 },
    { q: "A surplus will usually…", o: ["Push prices down", "Push prices up", "Do nothing", "Raise demand"], a: 0, why: "Sellers cut prices.", d: 2 },
    { q: "Fuel prices rise and transport costs climb. What happens to the supply of tomatoes in Lagos?", o: ["It falls", "It rises", "No change", "Demand falls"], a: 0, why: "Higher costs reduce supply.", d: 3 },
  ],
  tf: [{ q: "The demand curve slopes upward.", a: false, why: "It slopes down." }],
  short: [{ q: "Distinguish demand from quantity demanded.", a: "Demand is the whole schedule; quantity demanded is one point on it.", pts: ["schedule", "one point"] }],
  essay: { q: "Discuss how a market reaches equilibrium.", a: "Shortages and surpluses move prices until the quantities match.", pts: ["shortage", "surplus", "price signals"] },
  wiki: "Supply and demand",
};

export const lesson = {
  title: "The Accounting Equation", summary: "Everything a business owns was paid for by someone: the owner or a lender.",
  explanation: "### The big idea\nAssets = Liabilities + Equity. Every naira a business controls came from the owner or from someone it owes.\n\n### Why it matters\nIf the two sides ever differ, there's a mistake in the books.",
  key_points: ["Assets equal liabilities plus equity.", "Every transaction keeps both sides equal.", "Equity is the owner's claim on the business."],
  terms: [{ term: "Asset", definition: "something the business controls that has value" }, { term: "Liability", definition: "an amount the business owes to others" }, { term: "Equity", definition: "the owner's claim on what is left after debts" }, { term: "Transaction", definition: "an event that changes the business's finances" }],
  analogy: "A market stall: the goods on the table (assets) were bought with your savings (equity) and a loan from your aunt (liability).",
  example: "You borrow 50,000 naira to buy tomatoes: assets up 50,000, liabilities up 50,000.",
  bites: [{ title: "What the business owns", body: "Assets are the things a business controls that have value: cash, stock, equipment. If you can use it to earn money, it is probably an asset." }, { title: "What the business owes", body: "Liabilities are amounts owed to others, like a bank loan or money owed to a supplier. They are claims on your assets by outsiders." }, { title: "What is left for the owner", body: "Equity is what remains for the owner once the debts are taken away. That is why assets always equal liabilities plus equity." }],
  flashcards: [{ front: "Why must the accounting equation always balance?", back: "Because every asset was financed by either the owner or a lender." }, { front: "What is equity?", back: "The owner's claim on the business after debts." }],
  questions: [
    { type: "mcq", prompt: "A business borrows 100,000 naira from a bank. What happens?", options: ["Assets and liabilities both rise", "Only equity rises", "Assets fall", "Nothing changes"], answer: 0, explanation: "Cash (an asset) rises and so does the loan (a liability).", source_quote: "assets always equal liabilities plus equity", difficulty: 2 },
    { type: "mcq", prompt: "Which one is a liability?", options: ["A delivery van", "A bank loan", "Cash in the till", "Stock on the shelf"], answer: 1, explanation: "A loan is owed to someone else.", source_quote: "amounts owed to others", difficulty: 1 },
    { type: "tf", prompt: "True or false: the accounting equation can be out of balance.", answer: false, explanation: "Both sides always match.", source_quote: "always balance", difficulty: 1 },
    { type: "mcq", prompt: "The owner puts in 20,000 of their own savings. What changes?", options: ["Assets and equity both rise", "Liabilities rise", "Assets fall", "Equity falls"], answer: 0, explanation: "Cash rises, and so does the owner's claim.", source_quote: "owner's claim", difficulty: 3 },
    { type: "fill", prompt: "Assets = Liabilities + _____", answer: "Equity", explanation: "The owner's claim completes the equation.", source_quote: "assets equal liabilities plus equity", difficulty: 1 },
    { type: "short", prompt: "Explain why the accounting equation always balances.", answer: "Every asset a business has was paid for either by the owner (equity) or by someone it owes (a liability), so the two sides are always equal.", points: ["Every asset is financed by the owner or a lender", "So assets equal liabilities plus equity"], marks: 3, explanation: "Examiners want the financing idea, not just the formula.", difficulty: 2 },
    { type: "scenario", prompt: "Mama Tolu starts a stall with ₦100,000 of her savings and borrows ₦50,000 from her aunt. She spends ₦120,000 on stock.\n\nShow her assets, liabilities and equity after these transactions and explain whether the equation balances.", answer: "Assets are ₦150,000 (₦30,000 cash and ₦120,000 stock). Liabilities are ₦50,000 (the loan). Equity is ₦100,000. 150,000 = 50,000 + 100,000, so it balances: buying stock only swapped one asset for another.", points: ["Assets total ₦150,000 (cash 30,000 + stock 120,000)", "Liabilities ₦50,000", "Equity ₦100,000", "Buying stock swaps one asset for another, so the equation still balances"], marks: 5, explanation: "State the three totals, then show they balance.", difficulty: 3 },
    { type: "essay", prompt: "Discuss why the accounting equation is the foundation of double-entry bookkeeping.", answer: "The equation says that everything a business owns was financed by owners or lenders. Double entry records each transaction twice so that both sides move together; this makes errors visible and lets a balance sheet be drawn up at any time.", points: ["States the equation", "Every transaction has two effects", "Both sides stay equal after every entry", "Errors show up as an imbalance", "It underpins the balance sheet"], marks: 10, explanation: "Define, explain the two-sided effect, then give the consequences.", difficulty: 3 },
  ],
};
export const deep = {
  hook: "Imagine you run a market stall and your aunt lends you money for stock. Who really owns the tomatoes on your table?",
  predict: { question: "You borrow 50,000 naira to buy tomatoes. What happens to what your stall owns?", options: ["It goes down", "It goes up", "It stays the same"], answer: 1, reveal: "Your stall now owns 50,000 more in stock — and owes 50,000 more." },
  real_world: { title: "At Mama Tolu's stall", scenario: "Mama Tolu has 100,000 naira of her own savings and borrows 50,000 from her aunt. She buys 150,000 of tomatoes. Her stall owns 150,000, owes 50,000 and she owns the other 100,000.", insight: "What the stall owns is always split between what it owes and what the owner owns." },
  order: { prompt: "Put these in the order they happen at the stall", steps: ["Borrow money", "Buy stock", "Sell the stock", "Repay the loan"] },
  apply: [{ scenario: "A bakery pays 30,000 naira cash for flour that it uses straight away.", prompt: "What happens to the bakery's assets?", options: ["They fall", "They rise", "They stay the same"], answer: 0, explanation: "Cash is an asset; paying it out makes assets smaller, and the cost reduces the owner's equity too." }],
  traps: [{ myth: "Equity is the same as cash.", truth: "Equity is the owner's claim, not a pile of money." }, { myth: "Liabilities are always bad.", truth: "Borrowing wisely lets a business grow." }],
  beyond: { title: "Why do the books 'balance'?", body: "Double-entry bookkeeping was described in 1494 by Luca Pacioli. Each transaction is written twice — once as where value came from and once as where it went — which is why the two sides can never drift apart without a mistake being visible.", why: "It explains why accountants trust the equation." },
  teach_back: { prompt: "Explain the accounting equation to a friend who runs a small shop.", checklist: ["Assets equal liabilities plus equity", "Everything owned was financed by the owner or a lender", "Both sides always balance"], model_answer: "Everything a business owns was paid for by the owner or by someone it owes, so the two always match." },
  share: "Here's a neat way to see business money: everything a shop owns was paid for either by the owner or by someone the shop owes. Add up what it owns, take away what it owes, and what's left is the owner's share.",
};
export const solved = {
  question: "Solve 3x + 7 = 25", subject: "Algebra", answer: "x = 6",
  solution: "1. Take 7 from both sides: 3x = 25 − 7 = **18**\n2. Divide both sides by 3: x = 18 ÷ 3 = **6**\n\n```\n3x + 7 = 25\n3x     = 18\n x     = 6\n```",
  check: "Put x = 6 back in: 3 × 6 + 7 = 25 ✓", similar: "Solve 5x − 4 = 21", confidence: "high", others: ["Solve 2y + 9 = 3"],
};
export const paper = {
  paper: { title: "ACC 101 Principles of Accounting — May 2023", year: "2023" },
  questions: [
    { type: "mcq", prompt: "Which of the following is a current asset?", options: ["Bank loan", "Inventory", "Share capital", "Retained earnings"], answer: "B", explanation: "Inventory is expected to be sold within a year, so it is a current asset.", marks: 1, year: "2023" },
    { type: "tf", prompt: "True or false: a credit entry always decreases an account.", answer: "False", explanation: "A credit increases liabilities, equity and income.", marks: 1 },
    { type: "short", prompt: "State the accounting equation and explain each term.", answer: "Assets = Liabilities + Equity. Assets are resources controlled by the business; liabilities are amounts owed; equity is the owners' residual claim.", points: ["States Assets = Liabilities + Equity", "Defines assets", "Defines liabilities", "Defines equity"], marks: 4, explanation: "One mark for the equation and one for each definition." },
    { type: "scenario", prompt: "Bello Ltd bought a machine for ₦2,000,000 on credit. Show the effect on the accounting equation.", answer: "Assets rise by ₦2,000,000 (machine) and liabilities rise by ₦2,000,000 (payable); equity is unchanged.", points: ["Assets up ₦2,000,000", "Liabilities up ₦2,000,000", "Equity unchanged"], marks: 3, explanation: "Both sides rise together." },
    { type: "junk" },
  ],
};
export const webPast = {
  found: true, exam: "ICAN Foundation — Financial Accounting",
  note: "Found the ICAN Foundation pathfinders for 2022 and 2023; these questions follow their Section A and B pattern.",
  questions: [
    { type: "mcq", prompt: "A trader's assets are ₦900,000 and liabilities ₦350,000. What is the equity?", options: ["₦550,000", "₦1,250,000", "₦350,000", "₦900,000"], answer: 0, explanation: "Equity = Assets − Liabilities = 900,000 − 350,000.", marks: 1, year: "2023", basis: "ICAN Foundation pathfinder, Nov 2023, Section A style" },
    { type: "short", prompt: "Explain the dual aspect concept.", answer: "Every transaction affects at least two accounts, so the accounting equation stays in balance.", points: ["Two effects for every transaction", "Equation stays in balance"], marks: 2, explanation: "Define it, then link to the equation.", basis: "ICAN Foundation pathfinder, May 2022, Q2(a) style" },
    { type: "essay", prompt: "Discuss the purposes of a trial balance and its limitations.", answer: "A trial balance checks arithmetical accuracy and helps prepare final accounts, but it does not reveal errors of omission, commission, principle or compensating errors.", points: ["Checks arithmetical accuracy", "Basis for final accounts", "Misses errors of omission", "Misses compensating errors"], marks: 10, explanation: "Purposes first, then four limitations.", basis: "" },
  ],
};
const sources = [{ uri: "https://icanig.org/students/pathfinder", title: "icanig.org" }, { uri: "https://example.org/past-papers/ican-foundation-2023", title: "example.org" }];

/** Decides what the "model" says from the words of the request. */
export function reply(text) {
  // v3.16 central orchestrator routing and project-aware work requests
  if (/You route requests inside Simrah/.test(text)) {
    if (/INVALID_ROUTE_TEST/.test(text)) return { json: { agents: ["does-not-exist"], reason: "bad" } };
    if (/RUN_WORKFLOW_AUTO/.test(text)) return { json: { agents: [], workflow: "http_flow", reason: "Saved workflow fits." } };
    if (/Compare research and write/i.test(text)) return { json: { agents: ["research", "document"], reason: "Research then a document." } };
    if (/\bFix\b|\bedit index\.php\b|\bbug\b/i.test(text)) return { json: { agents: ["coding"], reason: "Code change." } };
    if (/\bspreadsheet\b|\bcsv\b/i.test(text)) return { json: { agents: ["data"], reason: "Data analysis." } };
    if (/\bresearch\b|\bpapers?\b/i.test(text)) return { json: { agents: ["research"], reason: "Research task." } };
    return { json: { agents: ["general"], reason: "General request." } };
  }
  if (/Simrah, working directly on the person's uploaded project/.test(text)) {
    if (/TOOL RESULTS/.test(text)) return { text: "Updated index.php in the project." };
    if (/\b(fix|edit|change|update|modify|debug)\b[^\n]*index\.php/i.test(text)) return { text: '{"tool":"project","args":{"action":"edit","file":"index.php","old":"hello","new":"hello again"}}' };
    return { text: "Checked the project." };
  }
  if (/Choose the 3 best ANCHOR papers/.test(text)) return /ANCHOR-JUNK/.test(text) ? { text: "I could not decide." } : { json: { picks: [{ n: 2, role: "Closest to your question", why: "It studies the same intervention in a comparable setting." }, { n: 1, role: "Methodological model", why: "A rigorous quasi-experimental design you can follow." }, { n: 3, role: "Latest evidence", why: "The newest findings in the field." }, { n: 2, role: "dup", why: "duplicate pick that must be ignored" }] } }; // v2.85
  if (/STICKER-TEST thank you/i.test(text) && /\[\[sticker: id\]\]/.test(text)) return { text: "You're very welcome! You worked hard on that.\n\n[[sticker: welldone]]" }; // v2.84
  if (/WRITER-CITE-TEST/.test(text) && /Write exactly these sections/.test(text)) return { text: "## 1.1 Background to the study\n\nAs shown [S1] and [S7], learning improves [S1, S9]." }; // v2.77 a reply with citations that are not in the library
  // v2.59 Simrah Work: several tasks in one request, a single task that calls a tool, and the answer after the tool ran
  if (/doing a piece of work for the person/.test(text)) {
    if (/You will get several separate tasks/.test(text)) return { json: { answers: [...text.matchAll(/<task id="(t\d+)">/g)].map((m) => ({ id: m[1], answer: `Mock answer for ${m[1]}.` })) } };
    if (/TOOL RESULTS/.test(text)) return { text: `The total with VAT is ${/\[calc\]\s*([^\n]+)/.exec(text)?.[1] || "ready"}.` };
    if (/Task: .*total with VAT/i.test(text) && /"tool":"calc"/.test(text)) return { text: '{"tool":"calc","args":{"task":"(120000 + 80000) * 1.075"}}' };
    return { text: "Mock work answer." };
  }
  // v2.41.2 Simrah Translate and Chef Simrah, called from the chat
  if (/Return ONLY a JSON object with these keys:[\s\S]*"translation"/.test(text)) return { json: { detected: "English", original: "good morning", translation: "Ina kwana", pronunciation: "ee-nah kwah-nah" } };
  if (/You are Chef Simrah/.test(text) && /"ingredients"/.test(text)) return { json: { title: "Jollof rice", serves: 4, prep_mins: 15, cook_mins: 45, intro: "A party favourite.", ingredients: [{ group: "", items: [{ qty: 3, unit: "cups", item: "rice" }, { qty: 6, unit: "", item: "tomatoes" }] }], steps: [{ title: "Blend", text: "Blend the tomatoes and peppers." }, { title: "Cook", text: "Fry the blend, add the rice and stock, and simmer." }], serve: "With fried plantain." } };
  // v2.41.2 the research agent in Simrah Chat, and a paper review it runs
  if (/No data exist yet\. Before any are simulated, think this study through/.test(text)) return { text: "Working notes: pupils in public secondary schools in Kano, 2026. Sample by Yamane: 240 of about 600, with a 90% response rate expected. Study hours: mean 9 a week, SD 4 (typical in Nigerian school surveys). Hypothesis on gender is unlikely to be supported." };
  if (/Design the dataset this study would collect/.test(text)) return { json: { n: 240, unit: "pupils", instrument: "A questionnaire and the term examination scores", outcome: "exam_score", variables: [
    { name: "age", label: "Age in years", kind: "numeric", mean: 13, sd: 1.5, min: 10, max: 17 }, { name: "gender", label: "Gender", kind: "category", levels: ["Male", "Female"], probs: [0.5, 0.5] },
    { name: "mobile_use", label: "Use of mobile learning", kind: "likert", mean: 3.2, sd: 0.8, items: 6 }, { name: "exam_score", label: "Examination score", kind: "numeric", mean: 58, sd: 12, min: 0, max: 100 }],
    effects: [{ from: "mobile_use", strength: 0.45, why: "H1" }, { from: "age", strength: 0.05, why: "control" }] } };
  if (/Critically review this journal paper/.test(text)) return { json: { title: "Malaria trial", authors: "Bello A", year: "2024", aim: "Test a vaccine", design: "RCT", sample: "400 children", setting: "Kano", theory: "", keyFindings: ["Fewer cases"], strengths: ["Randomised"], weaknesses: [{ type: "sample", detail: "One state only" }], gaps: [{ type: "population", gap: "Adults not studied", evidence: "Children only" }], futureWork: ["Study adults"], keywords: ["malaria", "vaccine"] } };
  if (/YOU CAN ACT IN THE APP/.test(text)) {
    if (/TOOL RESULTS/.test(text)) return { text: "I saved your paper to the library and reviewed it: the main gap is that adults were not studied." };
    if (/@@NOTES/.test(text)) return { text: ['ACTION {"tool":"add_note","args":{"section":"methodology","title":"Sampling idea","body":"Use stratified sampling across the six zones so every zone is counted fairly."}}', 'ACTION {"tool":"add_note","args":{"section":"Methodology","body":"Use stratified sampling across the six zones so every zone is counted fairly."}}', 'ACTION {"tool":"add_note","args":{"section":"introduction","body":"Open with the Kano exam results gap in a single sentence."}}', 'ACTION {"tool":"write_section","args":{"title":"Intro","body":"Mobile learning is growing fast in Nigeria and results vary widely by region."}}', 'ACTION {"tool":"write_section","args":{"title":"Introduction","body":"Mobile learning is growing fast in Nigeria and results vary widely by region."}}', 'ACTION {"tool":"write_section","args":{"title":"Paper","body":"# Methodology\\nWe use a survey of 400 students in six zones.\\n\\n# Results\\nScores rose by twelve percent."}}'].join("\n") };
    if (/@attachment1 = /.test(text)) return { text: 'ACTION {"tool": "save_to_library", "args": {"text": "@attachment1", "title": "Malaria trial"}}\nACTION {"tool": "review_paper", "args": {"text": "@attachment1", "title": "Malaria trial"}}' };
    return { text: "Hello! Which part of your research shall we work on?" };
  }
  // v2.41 Simrah Chat: the interpreter, and answers in the "answer, then <<<META notes" format.
  if (/You route messages in the Simrah phone app/.test(text)) {
    const msg = /Message: """([\s\S]*?)"""/.exec(text)?.[1] || "";
    if (/build the slides|give me the powerpoint/i.test(msg)) return { json: { tool: "build_previous", args: { kind: "deck" }, confidence: 0.9 } };
    if (/slides|presentation/i.test(msg)) return { json: { tool: "deck", args: { topic: msg, slides: 5 }, confidence: 0.9 } };
    return { json: { tool: "ai", args: {}, confidence: 0.6 } };
  }
  if (/You are Simrah, an all-in-one AI assistant/.test(text) && /<<<META/.test(text)) {
    if (/slides|presentation/i.test(text.slice(-90))) return { text: 'Here is your 2-slide deck.\n\n## Slide 1: How to Cook Rice\n- Wash the rice\n- Boil it\nNotes: welcome\n\n## Slide 2: Stew\n- Blend peppers\n- Fry and simmer\n<<<META {"title":"Rice and stew","remember":[],"actions":[],"followups":["Make it 8 slides"],"do":{"tool":"deck","title":"Rice and Stew","theme":"sunrise"}}' };
    if (/This is a general question/.test(text)) return { text: 'Vaccines train your immune system to recognise a germ safely, so it can fight the real one quickly.\n<<<META {"title":"How vaccines work","remember":[],"actions":[],"followups":["Are vaccines safe?"],"do":null}' };
    return { text: 'Hello! I remember you run a fabric shop. Here is a helpful answer with several words to stream.\n<<<META {"title":"Friendly chat","remember":["Likes tea"],"actions":[{"label":"Open","path":"/docs"},{"label":"Bad","path":"/evil"}],"followups":["Tell me more","Thanks"],"do":null}' };
  }
  if (/understanding-first extras/.test(text)) return { json: deep };
  if (/Judge ONLY their understanding/.test(text)) return { json: { score: 2, got: ["Assets equal liabilities plus equity"], missed: ["Both sides always balance"], feedback: "Good start — you've got the core equation. Add that it always balances." } };
  if (/You are marking one exam answer/.test(text)) {
    const marks = Number(/whole number from 0 to (\d+)/.exec(text)?.[1] || 3);
    const good = /financed|owner|lender|balance/i.test(/<answer>([\s\S]*?)<\/answer>/.exec(text)?.[1] || "");
    return { json: { awarded: good ? Math.max(1, marks - 1) : 0, got: good ? ["Financing by owner or lender"] : [], missed: good ? ["Say that both sides stay equal"] : ["Explain where assets come from"], feedback: good ? "You explained where assets come from. Add one line showing the two sides are equal to pick up the last mark." : "This doesn't yet answer the question. Start from who paid for each asset." } };
  }
  if (/Search the web for PAST EXAM QUESTIONS/.test(text)) return { json: webPast, sources };
  if (/<paper part=/.test(text)) return { json: paper };
  if (/Return ONLY a JSON object with exactly these keys:\s*\{"question"/.test(text)) return { json: /Do NOT give the final answer/.test(text) ? { ...solved, answer: "", solution: "1. What is the question really asking? The value of x.\n2. Undo the + 7 first.\n3. First step: 3x = 18." } : solved };
  if (/If I gave my own answer or working, check it/.test(text)) return { text: "Yes — dividing both sides by 3 keeps the equation balanced, which is why x = 6." };
  // MOCK_SECTION_TITLES=1 (dev only): keep each section's own heading as the lesson title, so a demo course reads like a real one.
  // v2.43 a university course's outline, and a kernel for a topic taught from subject knowledge (no material).
  if (/list the topics it covers in teaching order/.test(text)) return { json: { note: "From the NUC CCMAS benchmark.", topics: [{ t: "Demand and supply", d: "The laws of demand and supply and market equilibrium." }, { t: "Elasticity", d: "Price, income and cross elasticity." }, { t: "Consumer behaviour", d: "Utility and indifference curves." }] } };
  if (/compact lesson plan \(a "kernel"\)/.test(text) && !/<material>/.test(text)) return { json: KERNEL };
  // v2.43 compact lessons ask for a kernel; this mock answers in the full lesson shape, which the app also accepts.
  if (/compact lesson plan \(a "kernel"\)/.test(text)) return { json: process.env.MOCK_SECTION_TITLES ? { ...lesson, title: "" } : lesson };
  if (/<material/.test(text) && /Turn this section into a lesson/.test(text)) return { json: process.env.MOCK_SECTION_TITLES ? { ...lesson, title: "" } : lesson };
  if (/Turn this lesson into an animated storyboard/.test(text)) return { json: { title: "Photosynthesis in one minute", scenes: [
    { kind: "title", emoji: "🌱", heading: "Photosynthesis", sub: "How plants make food", say: "Let's see how plants make their own food." },
    { kind: "cycle", heading: "The cycle", items: ["Sunlight", "Water", "Carbon dioxide", "Glucose"], say: "Light, water and carbon dioxide become glucose." },
    { kind: "chart", heading: "Made up", items: [{ label: "A", value: 3 }, { label: "B", value: "x" }], say: "A small chart." },
    { kind: "video", heading: "not a template", say: "dropped" },
    { kind: "points", heading: "Remember", items: ["Leaves trap light", "Oxygen is released"], say: "Remember these two points." }],
    check: { q: "What do plants release?", options: ["Oxygen", "Nitrogen", "Smoke"], answer: 0, why: "Oxygen is given off." } } };
  if (/Write a one-page cram sheet/.test(text)) return { text: "## The course in 5 sentences\nAssets equal liabilities plus equity.\n## Must-know ideas\n- Every transaction has two effects" };
  if (/Name this Islamic book from its opening pages/.test(text)) return { json: { title: "The Pillars of Islam Explained", author: "Shaykh Abdullah Musa", topic: "Fiqh" } };
  if (/Name this course from its opening pages/.test(text)) return { json: { title: "ACC 101: Principles of Accounting", author: "" } };
  if (/Write an executive brief/.test(text)) return { text: "**In one line:** assets always equal liabilities plus equity.\n\n- Every asset is financed by owners or lenders\n- Each transaction has two effects\n- It is examined as a short calculation" };
  return { text: "Great question. Your notes say assets equal liabilities plus equity [1].\n\nBeyond your material: this is called the 'accounting equation'.\n\nTry this: if a business owns 500 and owes 200, what is the owner's share?" };
}

/** All the words of a request, whatever the provider's JSON layout (pictures and files left out). */
function wordsOf(bodyText) {
  const out = [];
  const walk = (v, key) => {
    if (typeof v === "string") { if (key !== "data" && key !== "url" && key !== "file_data") out.push(v); }
    else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  try { walk(JSON.parse(bodyText)); } catch { out.push(bodyText); }
  return out.join("\n");
}

/** Wraps a reply in the shape the provider at this URL would send. */
export function respond(url, bodyText) {
  const r = reply(wordsOf(bodyText));
  const text = r.json ? JSON.stringify(r.json) : r.text;
  if (/generateContent/.test(url)) return { candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP", ...(r.sources ? { groundingMetadata: { groundingChunks: r.sources.map((web) => ({ web })) } } : {}) }], usageMetadata: { promptTokenCount: 800, candidatesTokenCount: 700 } };
  if (/\/responses$/.test(url)) return { status: "completed", output: [...(r.sources ? [{ type: "web_search_call", status: "completed" }] : []), { type: "message", role: "assistant", content: [{ type: "output_text", text, annotations: (r.sources || []).map((s) => ({ type: "url_citation", url: s.uri, title: s.title })) }] }], usage: { input_tokens: 800, output_tokens: 700, output_tokens_details: { reasoning_tokens: 200 } } };
  if (/chat\/completions/.test(url)) return { choices: [{ message: { content: text }, finish_reason: "stop" }], usage: { prompt_tokens: 800, completion_tokens: 700 } };
  return { content: [{ type: "text", text }, ...(r.sources ? [{ type: "web_search_tool_result", content: r.sources.map((s) => ({ type: "web_search_result", url: s.uri, title: s.title })) }] : [])], usage: { input_tokens: 800, output_tokens: 700 }, stop_reason: "end_turn" };
}

/** Starts the stand-in on a port (0 = any). `fail()` returning true makes it answer 400, to test the fallbacks. */
export function startMockAi(port = 0, { fail = () => false } = {}) {
  const calls = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      calls.push({ url: req.url, body });
      res.setHeader("content-type", "application/json");
      if (fail(wordsOf(body), req.url)) { res.statusCode = 400; return res.end(JSON.stringify({ error: { message: "mock failure" } })); }
      // v2.41 streamed answers, in each provider's own event shape.
      if (/"stream":\s*true|streamGenerateContent/.test(body + req.url)) {
        const r = reply(wordsOf(body)), text = r.json ? JSON.stringify(r.json) : r.text, pieces = text.match(/[\s\S]{1,12}/g) || [""];
        res.setHeader("content-type", "text/event-stream");
        // MOCK_STREAM_MS (dev only): pause between pieces, to watch an answer arrive
        const gap = Number(process.env.MOCK_STREAM_MS) || 0, queue = [];
        const ev = gap ? (o) => queue.push(`data: ${JSON.stringify(o)}\n\n`) : (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
        if (/streamGenerateContent/.test(req.url)) { pieces.forEach((t) => ev({ candidates: [{ content: { parts: [{ text: t }] } }] })); ev({ candidates: [{ content: { parts: [] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 300 } }); }
        else if (/chat\/completions/.test(req.url)) { pieces.forEach((t) => ev({ choices: [{ delta: { content: t } }] })); ev({ choices: [{ delta: {}, finish_reason: "stop" }] }); ev({ choices: [], usage: { prompt_tokens: 900, completion_tokens: 300 } }); res.write("data: [DONE]\n\n"); }
        else { ev({ type: "message_start", message: { usage: { input_tokens: 900 } } }); pieces.forEach((t) => ev({ type: "content_block_delta", delta: { type: "text_delta", text: t } })); ev({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 300 } }); }
        if (gap) { const tick = () => { if (!queue.length || res.destroyed) return res.end(); res.write(queue.shift()); setTimeout(tick, gap); }; return tick(); }
        return res.end();
      }
      const send = () => res.end(JSON.stringify(respond(req.url, body)));
      const delay = Number(process.env.MOCK_DELAY_MS) || 0; // dev only: watch a build happen at a human pace
      if (delay) setTimeout(send, delay); else send();
    });
  });
  return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok({ server, calls, url: `http://127.0.0.1:${server.address().port}` })));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const { url } = await startMockAi(Number(process.argv[2] || 4010));
  console.log("mock AI on", url);
}
