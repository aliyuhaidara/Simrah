// Where SIMCODE projects live on this device.
import { toast } from "../ui.js";
import { state } from "../main.js";

export const KEY = () => `simrah.codestudio.v2.${state?.user?.id || "guest"}`;
export const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY()) || "null"); if (v?.projects?.length) return v; } catch { /* fresh start */ } return null; };
export const persist = (d) => { try { localStorage.setItem(KEY(), JSON.stringify(d)); } catch { toast("Browser storage is full. Export your project to keep it."); } };
export const uid = () => Math.random().toString(36).slice(2, 9);
