const KEY = "simrah-share-style-v1";
export const SHARE_THEMES = {
  simrah: { label: "Simrah blue", bg: "#08243d", accent: "#25b6c2", ink: "#ffffff" },
  emerald: { label: "Emerald & gold", bg: "#063b30", accent: "#e9bd63", ink: "#fffaf0" },
  parchment: { label: "Parchment", bg: "#f4eddb", accent: "#9c7440", ink: "#30271d" },
  plum: { label: "Plum", bg: "#311941", accent: "#e2a9f0", ink: "#fff8ff" },
  sunset: { label: "Sunset", bg: "#6c2c26", accent: "#ffc777", ink: "#fffaf4" },
  indigo: { label: "Indigo", bg: "#1d2758", accent: "#9bc4ff", ink: "#ffffff" },
  rose: { label: "Rose", bg: "#552d45", accent: "#ffc2cf", ink: "#fff8fb" },
  slate: { label: "Slate", bg: "#202d38", accent: "#83d8c3", ink: "#ffffff" },
  monochrome: { label: "Monochrome", bg: "#17191d", accent: "#e5e7eb", ink: "#ffffff" },
};
const defaults = { theme: "simrah", aspect: "original", frame: "geometric", font: "serif", size: "standard", showName: false, note: "" };
export function imageSharePrefs() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { /* private browsing */ }
  return {
    theme: SHARE_THEMES[p.theme] ? p.theme : defaults.theme,
    aspect: ["original", "portrait", "square", "story"].includes(p.aspect) ? p.aspect : defaults.aspect,
    frame: ["geometric", "line", "soft", "none"].includes(p.frame) ? p.frame : defaults.frame,
    background: /^#[0-9a-f]{6}$/i.test(p.background || "") ? p.background : "",
    font: ["serif", "sans", "arabic"].includes(p.font) ? p.font : defaults.font,
    size: p.size === "large" ? "large" : "standard",
    showName: !!p.showName,
    note: typeof p.note === "string" ? p.note.slice(0, 120) : "",
  };
}
export function saveImageSharePrefs(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* customization is optional */ }
}
