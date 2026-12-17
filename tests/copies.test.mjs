// The "Copies of the app" health check: finds other running copies of the app and builds the command that stops them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "studyloop-copies-"));
const { findCopies, stopCopiesCommand } = await import("../src/ops.js");

test("another process with the same command line is a copy; ourselves and other programs are not", () => {
  const cmd = "lsnode:/home/haidara/studyloop/";
  const entries = [
    { pid: 10, cmd }, { pid: 11, cmd: cmd + " " }, { pid: 12, cmd }, // us (12), two old copies
    { pid: 20, cmd: "/bin/bash -l" }, { pid: 21, cmd: "lsnode:/home/haidara/other-app/" }, { pid: 22, cmd: "" },
  ];
  assert.deepEqual(findCopies(12, cmd, entries), [10, 11]);
  assert.deepEqual(findCopies(10, cmd, [{ pid: 10, cmd }]), []);
  assert.deepEqual(findCopies(10, "", entries), [], "an unknown command line never matches everything");
});

test("the stop command matches the title as a literal and survives quotes", () => {
  const c = stopCopiesCommand("lsnode:/home/haidara/studyloop/");
  assert.equal(c, "pkill -TERM -u $(whoami) -f 'lsnode:/home/haidara/studyloop/'");
  assert.match(stopCopiesCommand("node a.b (x)"), /a\\\.b \\\(x\\\)/);
  assert.match(stopCopiesCommand("it's"), /it'\\''s/);
});

test("the pattern really matches only the copies (pgrep on a real process)", { skip: process.platform !== "linux" }, () => {
  const cmd = "studyloop-copies-test-" + process.pid;
  execSync(`bash -c "exec -a '${cmd}' sleep 20" >/dev/null 2>&1 &`, { shell: "/bin/bash", stdio: "ignore" });
  try {
    execSync("sleep 0.5");
    const out = execSync(stopCopiesCommand(cmd).replace("pkill -TERM -u $(whoami)", "pgrep -u $(whoami)"), { shell: "/bin/bash" }).toString().trim();
    assert.match(out, /^\d+(\n\d+)*$/);
  } finally { try { execSync(stopCopiesCommand(cmd), { shell: "/bin/bash", stdio: "ignore" }); } catch { /* gone */ } }
});
