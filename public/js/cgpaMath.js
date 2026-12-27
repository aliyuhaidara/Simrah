// The sums of the CGPA planner. The server uses them when it saves, and the phone uses them when there is no internet (outbox.js).
export const SCALES = { "5": { A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 }, "4": { A: 4, AB: 3.5, B: 3.25, BC: 3, C: 2.75, CD: 2.5, D: 2.25, E: 2, F: 0 } };
const CLASSES = {
  "5": [[4.5, "First Class"], [3.5, "Second Class Upper"], [2.4, "Second Class Lower"], [1.5, "Third Class"], [1.0, "Pass"]],
  "4": [[3.5, "Distinction"], [3.0, "Upper Credit"], [2.5, "Lower Credit"], [2.0, "Pass"]],
};

/** GPA per semester, the CGPA, the class it falls in, and what's needed for the target. */
export function cgpaSummary(c) {
  const grades = SCALES[c.scale];
  let units = 0, points = 0;
  const semesters = c.semesters.map((s) => {
    let u = 0, pts = 0;
    for (const x of s.courses) if (x.grade && x.units) { u += x.units; pts += x.units * grades[x.grade]; }
    units += u; points += pts;
    return { name: s.name, units: u, gpa: u ? Math.round((pts / u) * 100) / 100 : null };
  });
  const cgpa = units ? Math.round((points / units) * 100) / 100 : null;
  const cls = cgpa === null ? null : (CLASSES[c.scale].find(([min]) => cgpa >= min) || [0, "Below a pass"])[1];
  let needed = null;
  if (c.target && c.totalUnits && c.totalUnits > units) {
    const left = c.totalUnits - units;
    needed = Math.round(((c.target * c.totalUnits - points) / left) * 100) / 100;
  }
  return { semesters, units, cgpa, class: cls, needed, reachable: needed === null ? null : needed <= Number(c.scale), classes: CLASSES[c.scale].map(([min, name]) => ({ min, name })), grades: Object.keys(grades) };
}
