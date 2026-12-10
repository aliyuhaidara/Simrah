#!/usr/bin/env node
// Learn with Simrah (StudyLoop) server-side account tool. Run from the app folder in the cPanel Terminal:
//
//   node tools/studyloop-user.mjs create-admin you@example.com "Your Name"
//   node tools/studyloop-user.mjs invite "For Amina" [uses] [days]
//   node tools/studyloop-user.mjs list
//   node tools/studyloop-user.mjs reset-password learner@example.com
//   node tools/studyloop-user.mjs make-admin | make-learner <email>
//   node tools/studyloop-user.mjs remove-user <email>
//   node tools/studyloop-user.mjs plan <email> plus 1      (record a paid plan for N months)
//
// Uses the same DATA_DIR as the app (set it the same way as in Setup Node.js App).
import readline from "node:readline";
import { randomUUID } from "node:crypto";
import { db, now, openDatabase } from "../src/db.js";
import { createInvite, hashPassword, normalizeEmail, sha256, validatePassword } from "../src/auth.js";
import { config } from "../src/config.js";

openDatabase();

async function newPassword() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
  let muted = false;
  rl._writeToOutput = (s) => { if (!muted) rl.output.write(s); };
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (q) => {
    muted = false; rl.output.write(q); muted = true;
    const { value, done } = await lines.next();
    muted = false; rl.output.write("\n");
    if (done) throw new Error("No password entered.");
    return value;
  };
  try {
    const a = await ask("New password (8-128 characters): ");
    const b = await ask("Repeat password: ");
    if (a !== b) throw new Error("Passwords do not match.");
    validatePassword(a);
    return a;
  } finally {
    rl.close();
  }
}

const [cmd, arg1, ...rest] = process.argv.slice(2);
const email = normalizeEmail(arg1);
const user = () => {
  const u = db.get("SELECT * FROM users WHERE email=?", email);
  if (!u) throw new Error(`No account for ${email || "(missing email)"}.`);
  return u;
};

try {
  switch (cmd) {
    case "create-admin": {
      const name = rest.join(" ").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Give a valid email.");
      if (name.length < 2) throw new Error('Give a name, e.g. create-admin you@example.com "Your Name"');
      const existing = db.get("SELECT id FROM users WHERE email=?", email);
      const hash = await hashPassword(await newPassword());
      if (existing) {
        db.run("UPDATE users SET password_hash=?, role='admin', name=? WHERE id=?", hash, name, existing.id);
        db.run("DELETE FROM sessions WHERE user_id=?", existing.id);
        console.log(`${email} is now an administrator (password replaced, sessions signed out).`);
      } else {
        db.run("INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?,?,?,?, 'admin', ?)", "u_" + randomUUID(), email, name, hash, now());
        console.log(`Administrator ${email} created. Sign in at ${config.origin || "your app address"}/login`);
      }
      break;
    }
    case "invite": {
      const note = arg1 || "";
      const uses = Number(rest[0]) || 1;
      const days = Number(rest[1]) || 30;
      const code = createInvite({ note, maxUses: uses, days });
      console.log(`Invitation code: ${code}  (uses: ${uses}, valid ${days} days)`);
      console.log(`Share: ${config.origin || "<app address>"}/join?code=${code}`);
      break;
    }
    case "list":
      for (const u of db.all("SELECT email, name, role, created_at FROM users ORDER BY created_at")) console.log(`${u.role.padEnd(7)} ${u.email}  "${u.name}"  joined ${u.created_at.slice(0, 10)}`);
      break;
    case "reset-password": {
      const u = user();
      db.run("UPDATE users SET password_hash=? WHERE id=?", await hashPassword(await newPassword()), u.id);
      db.run("DELETE FROM sessions WHERE user_id=?", u.id);
      db.run("DELETE FROM auth_attempts WHERE bucket=?", "login:" + sha256(email));
      console.log(`Password reset for ${email}; existing sessions signed out.`);
      break;
    }
    case "make-admin":
    case "make-learner": {
      const u = user();
      db.run("UPDATE users SET role=? WHERE id=?", cmd === "make-admin" ? "admin" : "learner", u.id);
      console.log(`${email} is now ${cmd === "make-admin" ? "an administrator" : "a learner"}.`);
      break;
    }
    case "remove-user": {
      const u = user();
      db.run("DELETE FROM sessions WHERE user_id=?", u.id);
      for (const t of ["push_subs", "study_slots", "reminder_log"]) db.run(`DELETE FROM ${t} WHERE user_id=?`, u.id);
      db.run("DELETE FROM users WHERE id=?", u.id);
      console.log(`Removed sign-in for ${email}. Their study data stays until you delete it.`);
      break;
    }
    case "plan": {
      const plan = rest[0];
      const months = Number(rest[1] || 1);
      if (!["free", "plus", "pro", "team"].includes(plan)) throw new Error('Plan must be free, plus, pro or team, e.g. plan amina@example.com plus 1');
      const u = user();
      const until = plan === "free" ? null : new Date(Date.now() + months * 30.44 * 86400_000).toISOString();
      db.run("UPDATE users SET plan=?, plan_until=? WHERE id=?", plan, until, u.id);
      console.log(`${u.email}: ${plan}${until ? ` until ${until.slice(0, 10)}` : ""}${config.billing.enabled ? "" : "  (BILLING is off, so plans are not enforced yet)"}`);
      break;
    }
    default:
      console.log(`Usage:
  node tools/studyloop-user.mjs plan <email> free|plus|pro|team [months]
  node tools/studyloop-user.mjs create-admin <email> "<name>"
  node tools/studyloop-user.mjs invite "<note>" [uses] [days]
  node tools/studyloop-user.mjs list
  node tools/studyloop-user.mjs reset-password <email>
  node tools/studyloop-user.mjs make-admin|make-learner <email>
  node tools/studyloop-user.mjs remove-user <email>`);
      process.exit(cmd ? 2 : 0);
  }
} catch (error) {
  console.error("Error:", error.message);
  process.exit(1);
}
