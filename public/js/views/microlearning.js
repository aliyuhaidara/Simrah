import { state } from "../main.js";
import { h, icon } from "../ui.js";

const LESSONS = [
  { id: "remember-more", category: "Study skills", time: 6, title: "Remember more with retrieval practice", intro: "A small effort to recall an idea helps you learn it more deeply than rereading the same page.", sections: ["Read a short section, then close the book and explain the main idea from memory. Check what you missed and try again later.", "Spread practice across several short sessions. A useful pattern is to review after a day, then a few days later, then again the following week.", "Mix related question types once the basics are familiar. This helps you recognise which method fits each problem."], scenario: "You have 20 minutes before class. You can reread a whole chapter or spend 10 minutes answering questions from memory and use the rest to check gaps.", question: "Which choice gives you clearer evidence of what you can recall?", options: ["Answer a few questions without looking, then check your gaps", "Reread highlighted lines while they still look familiar", "Copy the chapter summary word for word"], answer: 0, feedback: "Retrieval practice makes you bring the idea to mind before you see it again. Checking afterwards turns gaps into useful next steps.", reflection: "Choose one topic and write a question you can answer from memory tomorrow." },
  { id: "listen-well", category: "Communication", time: 5, title: "Listen for the meaning, not just your reply", intro: "Good listening makes study groups, interviews and everyday conversations more useful.", sections: ["Give the other person a moment to finish. Notice the main point and any detail they seem unsure about.", "Reflect back the idea in your own words. A short check such as “Do you mean…?” gives them a chance to correct you.", "Ask one open question before offering advice. It helps you understand what kind of help the person actually wants."], scenario: "A classmate says, “I understand the formula when the teacher explains it, but I freeze when I see a new question.”", question: "What is the most helpful first response?", options: ["Ask which part of a new question feels hardest", "Tell them to memorise the formula again", "Start explaining a different chapter"], answer: 0, feedback: "A focused open question helps you learn where the difficulty begins before you suggest a solution.", reflection: "Think of one conversation where you can pause and ask a clearer follow-up question." },
  { id: "simple-circuit", category: "Science", time: 7, title: "See how a simple circuit works", intro: "A circuit lets electric charge move around a complete path. A gap in the path stops the flow.", diagram: "circuit", sections: ["A cell provides a voltage difference that can move charge. Wires connect the components into a path.", "A closed switch completes the path, so current can pass through the lamp. An open switch creates a gap and the lamp goes off.", "In a simple series circuit, the same current passes through each component in the single loop. Real household wiring uses more complex arrangements."], scenario: "A small lamp is connected to a cell and a switch. The lamp is off while the switch is open.", question: "What change completes the path and lets the lamp turn on?", options: ["Close the switch so the two contacts meet", "Remove one of the wires", "Open a second gap in the loop"], answer: 0, feedback: "Closing the switch completes the loop from the cell, through the lamp and back to the cell.", reflection: "Explain what changes in the path when a switch moves from open to closed." },
  { id: "compound-growth", category: "Money", time: 6, title: "Understand growth on growth", intro: "Compounding means that growth can build on an earlier increase. The same idea applies to savings, learning and repeated practice.", sections: ["If a balance grows by a percentage, the next increase is calculated from the new balance. Growth therefore builds on previous growth.", "Time and the rate of change both matter. A small change repeated over many periods can add up, but real products may include fees, tax and risk.", "Use the idea to compare examples, not as a promise about any investment or savings product. Always check the current terms and risks."], scenario: "A learner tracks five new vocabulary words each day and reviews earlier words weekly. The useful effect comes from adding new words while keeping older ones active.", question: "Which habit best shows a compounding learning effect?", options: ["Add a few words daily and revisit earlier ones", "Learn many words once and never review them", "Replace yesterday's words every time"], answer: 0, feedback: "New learning plus spaced review lets earlier knowledge support the next session. The pattern grows through repetition and retention.", reflection: "Pick one skill you can practise briefly and revisit over the next seven days." },
  { id: "water-cycle", category: "Science", time: 7, title: "Follow water through the cycle", intro: "Water changes state and moves between Earth's surface and the atmosphere in a repeating cycle.", diagram: "water", sections: ["Heat from the Sun causes some liquid water to evaporate into water vapour. Plants also release water vapour through transpiration.", "As moist air rises and cools, water vapour condenses into tiny droplets that form clouds.", "When droplets combine and become heavy, water falls as precipitation. It can flow over land, soak into the ground or return to rivers and seas."], scenario: "After a warm afternoon, moist air rises. Later, clouds form and rain reaches the ground.", question: "Which process forms tiny liquid droplets from water vapour?", options: ["Condensation", "Evaporation", "Collection"], answer: 0, feedback: "Condensation happens when water vapour cools and changes into tiny liquid droplets.", reflection: "Trace one drop of rain through two places it may travel before returning to the sea." },
  { id: "check-a-claim", category: "Critical thinking", time: 5, title: "Check what a claim really proves", intro: "Two things happening together do not automatically mean that one caused the other.", sections: ["A correlation is a pattern in which two things change together. It can be useful evidence, but it does not establish the reason for the pattern.", "A third factor may affect both. The order of events, the way information was collected and other explanations all matter.", "Before accepting a cause-and-effect claim, ask what evidence would distinguish it from other plausible explanations."], scenario: "A school notices that students who bring water bottles often score higher on a quiz. The school concludes that bringing a bottle caused the higher scores.", question: "What is the best next question?", options: ["Could another factor, such as preparation, explain both?", "Does this prove that bottles raise grades for everyone?", "Can we ignore how the scores were collected?"], answer: 0, feedback: "Preparation or another factor might explain both observations. More evidence is needed before claiming that one caused the other.", reflection: "Find one claim you saw recently and list one alternative explanation." },
];
const CATEGORIES = ["All", ...new Set(LESSONS.map((lesson) => lesson.category))];
const svgNS = "http://www.w3.org/2000/svg";
const USER_KEY = `simrah-daily-learning:${state.user?.id || "learner"}`;

function svgNode(tag, attrs = {}, text = "") {
  const node = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text) node.textContent = text;
  return node;
}

function diagram(kind) {
  const figure = h("figure", { class: "ml-diagram" });
  const svg = svgNode("svg", { viewBox: "0 0 600 250", role: "img", "aria-label": kind === "circuit" ? "A labelled series circuit showing a cell, closed switch, lamp and connecting wire in one loop." : "The water cycle showing evaporation, condensation, precipitation and collection." });
  const add = (...nodes) => svg.append(...nodes);
  if (kind === "circuit") {
    add(svgNode("path", { d: "M115 70 H238 M302 70 H485 V185 H115 V70", fill: "none", stroke: "#147d72", "stroke-width": 7, "stroke-linecap": "round", "stroke-linejoin": "round" }));
    add(svgNode("line", { x1: 238, y1: 70, x2: 265, y2: 48, stroke: "#147d72", "stroke-width": 7, "stroke-linecap": "round" }));
    add(svgNode("circle", { cx: 285, cy: 70, r: 18, fill: "#fff8de", stroke: "#d58a18", "stroke-width": 4 }), svgNode("path", { d: "M275 60 L295 80 M295 60 L275 80", stroke: "#d58a18", "stroke-width": 3 }));
    add(svgNode("line", { x1: 142, y1: 155, x2: 142, y2: 215, stroke: "#293847", "stroke-width": 5 }), svgNode("line", { x1: 160, y1: 165, x2: 160, y2: 205, stroke: "#293847", "stroke-width": 5 }));
    add(svgNode("text", { x: 112, y: 238, fill: "#273b42", "font-size": 18 }, "Cell"), svgNode("text", { x: 245, y: 30, fill: "#273b42", "font-size": 18 }, "Closed switch"), svgNode("text", { x: 455, y: 125, fill: "#273b42", "font-size": 18 }, "Lamp"));
    add(svgNode("path", { d: "M448 115 Q485 82 515 115 Q485 148 448 115", fill: "#fff8de", stroke: "#d58a18", "stroke-width": 4 }));
  } else {
    add(svgNode("circle", { cx: 95, cy: 66, r: 32, fill: "#ffd66b" }), svgNode("path", { d: "M210 115 Q245 82 280 115 Q315 82 350 115 Q390 78 430 112", fill: "none", stroke: "#8bbbd1", "stroke-width": 20, "stroke-linecap": "round" }));
    add(svgNode("path", { d: "M110 153 C170 125 218 178 280 152 S390 173 490 146 L520 208 H95 Z", fill: "#88c9d4", stroke: "#4c9aaa", "stroke-width": 3 }));
    add(svgNode("path", { d: "M145 145 C145 105 165 82 190 70 M445 125 C480 105 495 90 500 72 M400 132 C394 166 382 182 370 194", fill: "none", stroke: "#147d72", "stroke-width": 4, "stroke-dasharray": "7 7" }));
    add(svgNode("text", { x: 120, y: 105, fill: "#273b42", "font-size": 16 }, "Evaporation"), svgNode("text", { x: 250, y: 66, fill: "#273b42", "font-size": 16 }, "Condensation"), svgNode("text", { x: 430, y: 174, fill: "#273b42", "font-size": 16 }, "Precipitation"), svgNode("text", { x: 108, y: 229, fill: "#273b42", "font-size": 16 }, "Collection"));
  }
  figure.append(svg, h("figcaption", null, kind === "circuit" ? "A closed path lets current flow through the lamp. Open the switch and the path is broken." : "Water evaporates, condenses into clouds, falls as precipitation and collects at the surface."));
  return figure;
}

function readProgress() {
  try { const value = JSON.parse(localStorage.getItem(USER_KEY) || "{}"); return { done: Array.isArray(value.done) ? value.done : [], reflection: value.reflection || {}, last: value.last || "" }; }
  catch { return { done: [], reflection: {}, last: "" }; }
}

export async function microlearning({ main, setTitle, params = {}, onCleanup }) {
  const progress = readProgress();
  let category = "All", search = "";
  setTitle("Daily learning", "/microlearning");
  main.classList.add("microlearning");
  onCleanup?.(() => window.speechSynthesis?.cancel());

  function save() { localStorage.setItem(USER_KEY, JSON.stringify(progress)); }
  function openLesson(lesson) {
    progress.last = lesson.id; save();
    history.pushState({ ...(history.state || {}), microlearning: true }, "", `/microlearning/${lesson.id}`);
    showLesson(lesson);
  }
  function showHub() {
    const searchBox = h("input", { type: "search", class: "input ml-search", placeholder: "Find a short lesson", "aria-label": "Search Daily Learning" });
    const cardGrid = h("div", { class: "ml-grid" });
    const categories = h("div", { class: "ml-categories", role: "group", "aria-label": "Filter lessons by subject" });
    const updateGrid = () => {
      search = searchBox.value.trim().toLowerCase();
      const visible = LESSONS.filter((lesson) => (category === "All" || lesson.category === category) && `${lesson.title} ${lesson.category} ${lesson.intro}`.toLowerCase().includes(search));
      cardGrid.replaceChildren(...visible.map((lesson) => h("a", { class: "ml-card", href: `/microlearning/${lesson.id}`, "data-link": "", onclick: (event) => { event.preventDefault(); openLesson(lesson); } }, h("span", { class: "ml-card-icon" }, icon(lesson.category === "Science" ? "bulb" : lesson.category === "Money" ? "coins" : lesson.category === "Communication" ? "chat" : lesson.category === "Critical thinking" ? "target" : "cards")), h("small", { class: "ml-eyebrow" }, `${lesson.category} · ${lesson.time} min`), h("strong", null, lesson.title), h("span", null, lesson.intro), h("span", { class: "ml-card-cta" }, progress.done.includes(lesson.id) ? "Completed · Review lesson →" : "Start lesson →"))));
      if (!visible.length) cardGrid.replaceChildren(h("p", { class: "ml-empty" }, "No lessons match that search. Try another word or subject."));
    };
    categories.replaceChildren(...CATEGORIES.map((name) => h("button", { type: "button", class: `ml-chip${category === name ? " active" : ""}`, "aria-pressed": String(category === name), onclick: () => { category = name; categories.querySelectorAll("button").forEach((button) => { const active = button.textContent === name; button.classList.toggle("active", active); button.setAttribute("aria-pressed", String(active)); }); updateGrid(); } }, name)));
    searchBox.addEventListener("input", updateGrid);
    const dayPick = LESSONS[Math.floor(Date.now() / 86_400_000) % LESSONS.length];
    main.replaceChildren(h("section", { class: "ml-hero" }, h("span", { class: "ml-hero-mark" }, icon("sparkle")), h("div", null, h("small", { class: "ml-eyebrow" }, "SIMRAH · DAILY LEARNING"), h("h1", null, "Curiosity, one short lesson at a time."), h("p", null, "Explore ideas beyond your course list with quick lessons, interactive scenarios, diagrams and practice. Read or listen, then check what you remember."), h("div", { class: "ml-stats" }, h("span", null, h("b", null, `${progress.done.length}/${LESSONS.length}`), " completed"), h("span", null, "No AI calls · progress stays on this device")))), h("section", { class: "ml-featured" }, h("div", null, h("small", { class: "ml-eyebrow" }, "TODAY’S BITE · " + dayPick.category.toUpperCase()), h("h2", null, dayPick.title), h("p", null, dayPick.intro), h("button", { class: "btn", type: "button", onclick: () => openLesson(dayPick) }, icon("play"), "Start today’s lesson")), h("span", { class: "ml-featured-art", "aria-hidden": "true" }, icon("bulb"))), h("div", { class: "ml-controls" }, h("h2", null, "Explore lessons"), searchBox), categories, cardGrid);
    updateGrid();
  }

  function showLesson(lesson) {
    if (!lesson) { history.replaceState(history.state, "", "/microlearning"); showHub(); return; }
    const feedback = h("div", { class: "ml-feedback", "aria-live": "polite" });
    const reflection = h("textarea", { rows: 3, placeholder: "Add a private note or an idea to try", "aria-label": "Private learning note" });
    reflection.value = progress.reflection[lesson.id] || "";
    const hear = h("button", { class: "btn soft", type: "button", onclick: () => { if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { feedback.textContent = "Audio playback is not available in this browser. The written lesson is ready to read."; return; } window.speechSynthesis.cancel(); const text = [lesson.title, lesson.intro, ...lesson.sections, lesson.scenario, lesson.question, ...lesson.options].join(". "); const utterance = new SpeechSynthesisUtterance(text); utterance.rate = 0.94; window.speechSynthesis.speak(utterance); } }, icon("speaker"), "Listen");
    const stop = h("button", { class: "btn ghost", type: "button", onclick: () => window.speechSynthesis?.cancel() }, icon("stop"), "Stop audio");
    const answers = lesson.options.map((option, index) => h("button", { class: "ml-answer", type: "button", onclick: () => { const correct = index === lesson.answer; feedback.className = `ml-feedback ${correct ? "correct" : "retry"}`; feedback.replaceChildren(h("b", null, correct ? "That’s right" : "Think it through"), h("p", null, lesson.feedback)); if (correct && !progress.done.includes(lesson.id)) { progress.done.push(lesson.id); save(); } } }, option));
    const saveNote = h("button", { class: "btn soft", type: "button", onclick: () => { progress.reflection[lesson.id] = reflection.value.trim(); save(); feedback.className = "ml-feedback correct"; feedback.textContent = "Your note is saved privately on this device."; } }, "Save my note on this device");
    main.replaceChildren(h("div", { class: "ml-backline" }, h("a", { class: "btn ghost", href: "/microlearning", "data-link": "", onclick: (event) => { event.preventDefault(); history.pushState({ ...(history.state || {}), microlearning: true }, "", "/microlearning"); showHub(); } }, icon("back"), "All lessons"), h("span", { class: "ml-eyebrow" }, `${lesson.category} · ${lesson.time} min`)), h("article", { class: "ml-lesson" }, h("header", { class: "ml-lesson-head" }, h("h1", null, lesson.title), h("p", null, lesson.intro), h("div", { class: "ml-audio" }, hear, stop)), ...(lesson.diagram ? [diagram(lesson.diagram)] : []), h("div", { class: "ml-reading" }, ...lesson.sections.map((section, index) => h("section", null, h("span", { class: "ml-step" }, `IDEA ${index + 1}`), h("p", null, section)))), h("section", { class: "ml-scenario" }, h("small", { class: "ml-eyebrow" }, "TRY IT IN A NEW SITUATION"), h("p", null, lesson.scenario)), h("section", { class: "ml-question" }, h("small", { class: "ml-eyebrow" }, "QUICK CHECK"), h("h2", null, lesson.question), h("div", { class: "ml-answers" }, ...answers), feedback), h("section", { class: "ml-reflection" }, h("h2", null, "Make it stick"), h("p", null, lesson.reflection), h("label", { class: "field" }, h("span", null, "My private note"), reflection), saveNote)));
  }

  const selected = LESSONS.find((lesson) => lesson.id === params.id);
  if (selected) showLesson(selected); else showHub();
}
