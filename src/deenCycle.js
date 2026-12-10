import { randomUUID } from "node:crypto";
import { db, now } from "./db.js";
import { HttpError } from "./http.js";
import { readProfile } from "./engine/profile.js";

/*
 * v1.30 the period and purity guide for sisters (My Deen → Tools → For sisters). A sister notes when bleeding starts
 * and stops; the app (public/js/deen/cycle.js) works out where she is by her school's rules (the Maliki school
 * first) and what to do: when to make ghusl, which prayers to pray, the fasts to make up. Private: only she sees it.
 */
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ["hayd", "nifas"];
const okDay = (s) => typeof s === "string" && DAY.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

export function assertSister(user) {
  const g = readProfile(user).gender;
  if (g && g !== "female") throw new HttpError(403, "This guide is for sisters.");
}

export function listCycles(user) {
  assertSister(user);
  return db.all("SELECT id, kind, start_day AS start, end_day AS end, note FROM deen_cycles WHERE user_id=? ORDER BY start_day DESC LIMIT 36", user.id);
}

export function saveCycle(user, input = {}, id = null) {
  assertSister(user);
  const kind = KINDS.includes(input.kind) ? input.kind : "hayd";
  const start = input.start;
  const end = input.end === null || input.end === "" ? null : input.end;
  if (!okDay(start)) throw new HttpError(400, "Choose the day the bleeding started.");
  if (end !== null && end !== undefined && (!okDay(end) || end < start)) throw new HttpError(400, "The day it stopped must be on or after the day it started.");
  const today = new Date().toISOString().slice(0, 10);
  if (start > today) throw new HttpError(400, "That day hasn't come yet.");
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 200) : "";
  // Only one open entry at a time: a new start closes nothing silently, it is refused.
  if (!id && !end && db.get("SELECT 1 FROM deen_cycles WHERE user_id=? AND end_day IS NULL", user.id)) throw new HttpError(409, "Your last period is still open. Mark when it ended first.");
  // No two entries may cover the same days.
  const last = end || today;
  const clash = db.all("SELECT start_day AS s, end_day AS e FROM deen_cycles WHERE user_id=? AND id<>?", user.id, id || "")
    .some((c) => c.s <= last && (c.e || today) >= start);
  if (clash) throw new HttpError(400, "Those days overlap another entry in your record.");
  if (id) {
    const had = db.get("SELECT id FROM deen_cycles WHERE id=? AND user_id=?", id, user.id);
    if (!had) throw new HttpError(404, "That entry isn't there.");
    db.run("UPDATE deen_cycles SET kind=?, start_day=?, end_day=?, note=? WHERE id=?", kind, start, end ?? null, note, id);
  } else {
    id = "c_" + randomUUID();
    db.run("INSERT INTO deen_cycles (id, user_id, kind, start_day, end_day, note, created_at) VALUES (?,?,?,?,?,?,?)", id, user.id, kind, start, end ?? null, note, now());
  }
  return listCycles(user);
}

export function deleteCycle(user, id) {
  assertSister(user);
  db.run("DELETE FROM deen_cycles WHERE id=? AND user_id=?", id, user.id);
  return listCycles(user);
}
