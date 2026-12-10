// v1.24: names shared by the menu, the section tabs and the shell. In their own file so a phone that still has the
// previous dock.js saved never breaks the new main.js (see the 1.23.1 note in the changelog).
import { state } from "./main.js";

export const DESK_NAME = () => `${state.config?.assistantName || "Simrah"} Desk`;
/** An administrator sees everything, unless they are viewing the app as a kind of learner (Developer → View as). */
export const superAdmin = () => state.user?.role === "admin" && !state.viewAs;
