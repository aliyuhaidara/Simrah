#!/usr/bin/env node
// StudyLoop entry point — cPanel "Setup Node.js App" startup file.
// v1.42: settings made in the app are loaded first, and a change that stops the app from starting is undone by itself
// (src/safeStart.js), so nothing done from the app ever needs the hosting panel to repair.
// v1.42.1: no top-level await here. cPanel's LiteSpeed loads this file with require(), which refuses a module that
// awaits at the top level (ERR_REQUIRE_ASYNC_MODULE), so the app is loaded with import().then() instead.
import "./src/limits.js";
import { dataDir, loadAppEnv, swapInRestoredDatabase } from "./src/preload.js";
import { beforeStart, markGood, revert } from "./src/safeStart.js";

const startedAt = Date.now();
try { swapInRestoredDatabase(); } catch (e) { console.error("[restore]", e.message); }
try { beforeStart(dataDir); } catch (e) { console.error("[safe start]", e.message); }
try { loadAppEnv(); } catch (e) { console.error("[server settings]", e.message); }

import("./src/app.js")
  .then(({ start }) => {
    start();
    setTimeout(() => { try { markGood(dataDir, startedAt); } catch { /* next start */ } }, 30_000).unref();
  })
  .catch((e) => {
    console.error(e);
    // Undo the changes made since the app last worked; the hosting panel (or the next visit) starts it again.
    if (revert(dataDir, e.stack || e.message)) process.exit(1);
    throw e;
  });
