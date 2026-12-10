// v2.42.2 Simrah Docs with no connection: summary, explanation, key details, deadlines and questions about a
// document, worked out on the phone by the same reader the chat uses (public/js/chat/brain.js). Pure: tested in node.

/** v2.42.2 Simrah's document tasks without a connection, from the phone's own reader (chat/brain.js). */
export async function localDocAi(task, text, extra = {}) {
  const t = String(text || "").trim(); if (t.replace(/\s/g, "").length < 20) return null;
  const B = await import("../chat/brain.js"), x = B.extract(t), kind = B.kindOf(t), w = t.split(/\s+/).length;
  const lead = `This looks like ${/^[aeiou]/i.test(kind) ? "an" : "a"} ${kind} · ${w.toLocaleString()} words · about ${Math.max(1, Math.round(w / 230))} min to read.`;
  const cut = (s, n = 260) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  if (task === "summary") return { oneLine: lead, summary: "", points: B.summarize(t, 6).map((s) => cut(s)) };
  if (task === "explain") return { simple: lead, sections: [{ heading: "The main points", text: B.summarize(t, 5).map((s) => `- ${cut(s)}`).join("\n") }, ...(x.dates.length || x.money.length ? [{ heading: "Dates and amounts", text: [...x.dates.slice(0, 6), ...x.money.slice(0, 6)].map((v) => `- ${v}`).join("\n") }] : [])] };
  if (task === "fields") {
    const f = [...x.fields];
    const add = (label, a) => a.slice(0, 4).forEach((v, i) => f.push({ label: a.length > 1 ? `${label} ${i + 1}` : label, value: v }));
    add("Date", x.dates); add("Amount", x.total ? [] : x.money); add("Email", x.emails); add("Phone", x.phones); add("Link", x.links);
    return { title: kind[0].toUpperCase() + kind.slice(1), total: x.total, fields: f.slice(0, 40) };
  }
  if (task === "actions") {
    const items = B.sentences(t).filter((s) => B.extract(s).dates.length || /\b(must|shall|should|deadline|due|submit|pay|renew|expires?|before|no later than|notice)\b/i.test(s)).slice(0, 12)
      .map((s) => ({ what: cut(s, 180), when: B.extract(s).dates[0] || "", important: /\b(must|shall|deadline|due|expires?|no later than)\b/i.test(s) }));
    return { items };
  }
  if (task === "ask") {
    const q = String(extra.question || "").trim(); if (!q) return null;
    const a = B.answer(t, q) || (() => {
      const top = B.rank(t, q, B.sentences(t)).filter((r) => r.cover >= 0.5).slice(0, 2);
      return top.length ? `The closest ${top.length > 1 ? "lines" : "line"} in the document:\n\n${top.map((r) => `> ${cut(r.p, 400)}`).join("\n\n")}` : null;
    })();
    return a ? { answer: a } : { answer: "I couldn't find that in the document on the phone. Ask again when you're back online and Simrah will read it properly." };
  }
  return null;
}

