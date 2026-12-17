// v2.79 The paper layout's plain data helpers (no DOM), shared by the editor, the preview, the exports and the tests.
export const EMPTY = { logo: "", logoW: 0, logoH: 0, institution: "", department: "", titleLogo: "center", titleLogoSize: "medium", headerLogo: false, headerLogoSide: "left", headerText: "", headerAlign: "center", footerText: "", footerAlign: "center", pageNumbers: true, pageNumberAlign: "center", skipTitlePage: true, watermark: "none", watermarkText: "DRAFT", watermarkStrength: "light" };
/** A layout with nothing switched on: exports then look exactly as before. */
export const isPlain = (l) => !l || (!l.logo && !l.institution && !l.department && !l.headerText && !l.footerText && l.pageNumbers !== false && (l.pageNumberAlign || "center") === "center" && (l.watermark || "none") === "none");
/** The title page is made when there is a logo to place or an institution to name. */
export const hasCover = (l) => !!l && ((!!l.logo && l.titleLogo !== "off") || !!l.institution || !!l.department);
