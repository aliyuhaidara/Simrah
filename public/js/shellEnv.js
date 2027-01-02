// v3.16.1 Presentational environment tag for the shared premium UI layer. Never used for permissions or routing.
export function environmentOf(pathname = "/", { public: isPublic = false, tab = "" } = {}) {
  const p = String(pathname || "/");
  if (p.startsWith("/admin")) return "admin";
  if (p.startsWith("/business")) return "business";
  if (p.startsWith("/research")) return "research";
  if (p.startsWith("/deen") || p.startsWith("/islamic") || p.startsWith("/quran")) return "deen";
  if (p.startsWith("/school") || p.startsWith("/ijmb")) return "school";
  if (/^\/(?:p|program|o)\//.test(p)) return "organization";
  if (tab === "faith") return "faith";
  if (isPublic) return "public";
  return "learner";
}
