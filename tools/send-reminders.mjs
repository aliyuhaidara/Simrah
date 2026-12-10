#!/usr/bin/env node
// Sends any study reminders that are due. Safe to run as often as you like (nobody is reminded twice).
//
// EASIEST (recommended): set CRON_KEY in Setup Node.js App, then add a cPanel cron job every 5 minutes:
//   */5 * * * * curl -fsS "https://study.haidar.com.ng/api/cron/reminders?key=YOUR_CRON_KEY" >/dev/null 2>&1
// That uses the app's own settings (SMTP etc.) and also wakes the app if it was sleeping.
//
// ALTERNATIVE: run this script directly from cron:
//   */5 * * * * cd /home/haidara/studyloop && DATA_DIR=/home/haidara/studyloop-data /home/haidara/nodevenv/studyloop/22/bin/node tools/send-reminders.mjs >/dev/null 2>&1
// (Copy the exact node path from the "source …/activate" line in Setup Node.js App: …/nodevenv/studyloop/<version>/bin/node.)
// Email reminders also need SMTP_* and MAIL_FROM in the cron line or exported in the shell, the same values as in Setup Node.js App.
import { openDatabase } from "../src/db.js";
import { runReminders } from "../src/reminders.js";
import { runNudges } from "../src/nudges.js";

openDatabase();
const r = await runReminders();
const n = await runNudges();
if (process.argv.includes("-v")) console.log(`Reminders sent: ${r.sent ?? 0} · study nudges sent: ${n.sent ?? 0}`);
