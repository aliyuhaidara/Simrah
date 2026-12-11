// v2.64 A working title from what the researcher already wrote (their topic or question), so nobody is asked for the
// same thing twice: once in the research profile and again for a new project. Pure.
export function titleFromTopic(topic) {
  let t = String(topic || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  t = t.split(/(?<=[.?!])\s+|\n/)[0];
  t = t.replace(/^(i (want|would like|plan|intend|hope) to (research|study|investigate|examine|explore|look at|find out|write about|work on)|my (research |thesis |project )?(topic|title|idea|question) is|the (topic|title) is|this (study|research|project) (will|seeks to|aims to)|i am (researching|studying|working on))\s*[:,-]?\s*/i, "");
  t = t.replace(/^(to |about |on )/i, "").replace(/[.!]+$/, "").trim();
  if (t.length > 140) { t = t.slice(0, 140); t = t.slice(0, t.lastIndexOf(" ") > 60 ? t.lastIndexOf(" ") : 140) + "…"; }
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}
