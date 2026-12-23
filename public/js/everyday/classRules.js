// v2.96 Attendance: what the rule leaves you. `total` is how many classes the course has in all, if you know it.
export function standing({ went = 0, missed = 0, total = 0, rule = 75 }) {
  const held = went + missed, p = rule / 100, now = held ? went / held * 100 : null, e = 1e-9;
  if (total && total >= held) { const needed = Math.ceil(total * p - e), left = total - held, must = Math.max(0, needed - went); return { held, now, left, must, canMiss: left - must, lost: must > left, best: (went + left) / total * 100, known: true }; }
  const canMiss = held ? Math.max(0, Math.floor(went / p - held + e)) : 0, must = held && now < rule - e ? (p >= 1 ? Infinity : Math.ceil((p * held - went) / (1 - p) - e)) : 0; return { held, now, canMiss, must, lost: must === Infinity, known: false };
}
