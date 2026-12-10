import { api } from "../api.js";
import { h, icon, sheet, toast } from "../ui.js";
import { linkCard } from "../orgShare.js";
import { certCard } from "./book.js";

async function compactLogo(file) {
  if (!file) return "";
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Choose a PNG, JPEG or WebP logo.");
  let source;
  if (globalThis.createImageBitmap) source = await createImageBitmap(file);
  else {
    source = new Image(); const url = URL.createObjectURL(file); source.src = url;
    await new Promise((resolve, reject) => { source.onload = resolve; source.onerror = reject; }); URL.revokeObjectURL(url);
  }
  try {
    const scale = Math.min(1, 500 / Math.max(source.width, source.height));
    const canvas = document.createElement("canvas"); canvas.width = Math.max(1, source.width * scale); canvas.height = Math.max(1, source.height * scale);
    
    const ctx = canvas.getContext("2d"); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    if (!blob || blob.size > 350_000) throw new Error("The resized logo must be under 350 KB.");
    return await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(blob); });
  } finally { source.close?.(); }
}

export async function adminTrainingPrograms({ main, setTitle }) {
  setTitle("Custom training programmes", "/admin");
  main.className = "main wide admin-page og-main";
  let data;
  try { data = await api.get("/api/admin/training-programs"); }
  catch (error) {
    main.replaceChildren(h("section", { class: "card empty" }, h("h2", null, "Custom programmes couldn't load"), h("p", { class: "muted" }, error.message),
      h("button", { class: "btn soft", type: "button", onclick: () => adminTrainingPrograms({ main, setTitle }) }, "Try again")));
    return;
  }
  let selectedSections = new Set(), selectedModules = new Set(), selectedFeatures = new Set(), selectedCourses = new Set(), logo = "", editingId = null;
  const name = h("input", { class: "input", maxlength: 140, required: true, placeholder: "e.g. IJMB preparation programme" });
  const organizationCode = h("input", { class: "input", maxlength: 20, minlength: 3, pattern: "[A-Za-z0-9][A-Za-z0-9-]{2,19}", autocapitalize: "characters", required: true, placeholder: "e.g. FUD-IJMB" });
  const organization = h("input", { class: "input", maxlength: 160, required: true, placeholder: "e.g. Federal University Dutse or company name" });
  const organizationType = h("select", { class: "input" }, h("option", { value: "university" }, "University or institution"), h("option", { value: "organization" }, "Organization or employer"));
  const logoFile = h("input", { class: "input", type: "file", accept: "image/png,image/jpeg,image/webp", "aria-label": "Organization logo" });
  const logoPreview = h("img", { class: "training-program-logo-preview", alt: "Organization logo preview", hidden: true });
  const certificateTitle = h("input", { class: "input", maxlength: 120, required: true, value: "Certificate of Completion", placeholder: "Certificate title" });
  const certificateIssuer = h("input", { class: "input", maxlength: 160, placeholder: "Certificate issuer" });
  const certificateBody = h("textarea", { class: "input", rows: 3, maxlength: 300, required: true, value: "has completed the required learning programme and subjects", placeholder: "What should the certificate confirm?" });
  const certificateKicker = h("input", { class: "input", maxlength: 80, value: "Certificate of completion" });
  const certificatePresented = h("input", { class: "input", maxlength: 80, value: "This certifies that" });
  const certificateSignName = h("input", { class: "input", maxlength: 80, placeholder: "Signer name" });
  const certificateSignRole = h("input", { class: "input", maxlength: 100, placeholder: "Signer title / role" });
  const certificateNote = h("input", { class: "input", maxlength: 200, placeholder: "Optional note or registration detail" });
  const certificateColour = h("select", { class: "input" }, ...[["teal", "Teal"], ["green", "Green"], ["navy", "Navy"], ["maroon", "Maroon"], ["gold", "Gold"], ["black", "Black"]].map(([value, label]) => h("option", { value }, label)));
  const previewTitle = h("input", { class: "input", maxlength: 120, placeholder: "Defaults to organization and programme name" });
  const previewDescription = h("textarea", { class: "input", rows: 3, maxlength: 250, placeholder: "A short description shown when the learner link is shared" });
  const previewImage = h("img", { class: "organization-link-preview-logo", alt: "Organization logo", hidden: true });
  const previewTitleText = h("b", null, "Your organization · Your programme");
  const previewDescriptionText = h("p", { class: "small muted" }, "A preview of the learner link shared in WhatsApp and other apps.");
  const previewUrlText = h("small", { class: "muted" }, `${location.origin}/p/ORG-ID`);
  const linkPreview = h("article", { class: "organization-link-preview" }, previewImage,
    h("div", { class: "organization-link-preview-copy" }, previewTitleText, previewDescriptionText, previewUrlText));
  const certificatePreview = h("div", { class: "training-certificate-preview" });
  const courseSearch = h("input", { class: "input", type: "search", placeholder: "Find a subject or course", "aria-label": "Search Library courses" });
  const courseChoices = h("div", { class: "training-choice-list" });
  const moduleChoices = h("div", { class: "training-choice-grid" });
  const featureChoices = h("div", { class: "training-choice-grid og-features" });
  const sectionChoices = h("div", { class: "training-choice-grid" });
  const status = h("p", { class: "small muted" });
  organizationCode.addEventListener("input", () => { organizationCode.value = organizationCode.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20); });

  const drawPreviews = () => {
    const org = organization.value.trim() || "Your organization";
    const programme = name.value.trim() || "Your programme";
    previewTitleText.textContent = previewTitle.value.trim() || `${org} · ${programme}`;
    previewDescriptionText.textContent = previewDescription.value.trim() || `Join ${org} on Simrah for ${programme}.`;
    previewUrlText.textContent = `${location.origin}/p/${organizationCode.value || "ORG-ID"}?share=preview`;
    if (logo) { previewImage.src = logo; previewImage.hidden = false; }
    else { previewImage.removeAttribute("src"); previewImage.hidden = true; }
    certificatePreview.replaceChildren(certCard({ kind: "training", id: "PREVIEW", name: "Amina Yusuf",
      title: certificateTitle.value || "Certificate of Completion", programName: programme, organization: org,
      issuer: certificateIssuer.value || org, certificateBody: certificateBody.value, logo: logo || "",
      courseCount: selectedCourses.size, issuedAt: new Date().toISOString() },
    { kicker: "Certificate of completion", presented: "This certifies that", body: certificateBody.value,
      signName: certificateSignName.value || certificateIssuer.value || org, signRole: certificateSignRole.value || org, note: certificateNote.value, kicker: certificateKicker.value, presented: certificatePresented.value, colour: certificateColour.value, showScore: false, showAuthor: false },
    { app: "Simrah", company: "" }));
  };
  for (const input of [name, organization, organizationCode, certificateTitle, certificateIssuer, certificateBody, certificateKicker, certificatePresented, certificateSignName, certificateSignRole, certificateNote, previewTitle, previewDescription])
    input.addEventListener("input", drawPreviews);
  certificateColour.addEventListener("change", drawPreviews);

  const drawModules = () => moduleChoices.replaceChildren(...data.modules.map((m) => {
    const input = h("input", { type: "checkbox", checked: selectedModules.has(m.id) });
    input.addEventListener("change", () => { input.checked ? selectedModules.add(m.id) : selectedModules.delete(m.id); drawCourses(); });
    return h("label", { class: "check-row small" }, input, h("span", null, m.name));
  }));
  const drawSections = () => sectionChoices.replaceChildren(...data.sections.map((s) => {
    const input = h("input", { type: "checkbox", checked: selectedSections.has(s.id) });
    input.addEventListener("change", () => {
      if (input.checked) selectedSections.add(s.id);
      else { selectedSections.delete(s.id); for (const c of data.courses.filter((x) => x.section === s.id)) selectedCourses.delete(c.id); }
      drawCourses();
    });
    return h("label", { class: "check-row small" }, input, h("span", null, s.name));
  }));
  const drawFeatures = () => featureChoices.replaceChildren(...[[true, "AI required"], [false, "Works without AI"]].flatMap(([usesAi, label]) => [
    h("h4", { class: "section-title" }, label),
    ...data.organizationFeatures.filter((f) => f.aiRequired === usesAi).map((f) => {
      const input = h("input", { type: "checkbox", checked: selectedFeatures.has(f.id) });
      input.addEventListener("change", () => { input.checked ? selectedFeatures.add(f.id) : selectedFeatures.delete(f.id); drawCourses(); });
      return h("label", { class: "check-row small" }, input, h("span", null, h("b", null, f.label), h("small", { class: "muted" }, f.note)));
    }),
  ]));
  const drawCourses = () => {
    const q = courseSearch.value.trim().toLowerCase();
    const rows = data.courses.filter((c) => selectedSections.has(c.section) && (!q || `${c.title} ${c.institution} ${c.level} ${c.category}`.toLowerCase().includes(q)));
    courseChoices.replaceChildren(...(rows.length ? rows.map((c) => {
      const input = h("input", { type: "checkbox", checked: selectedCourses.has(c.id) });
      input.addEventListener("change", () => { input.checked ? selectedCourses.add(c.id) : selectedCourses.delete(c.id); drawPreviews(); });
      return h("label", { class: "training-course-choice" }, input, h("span", { class: "grow" }, h("b", null, c.title), h("small", { class: "muted" }, `${c.sectionName} · ${c.institution || c.category}${c.level ? ` · ${c.level}` : ""} · ${c.lessons} lessons`)));
    }) : [h("p", { class: "small muted" }, selectedSections.size ? "No Library courses match this search in the selected sections." : "Choose one or more Library sections first.")]));
    status.textContent = `${selectedModules.size} modules · ${selectedFeatures.size} extra features · ${selectedCourses.size} required courses`;
  };
  courseSearch.addEventListener("input", drawCourses);
  logoFile.addEventListener("change", async () => {
    try { logo = await compactLogo(logoFile.files?.[0]); logoPreview.src = logo; logoPreview.hidden = !logo; drawPreviews(); }
    catch (e) { logo = ""; logoFile.value = ""; logoPreview.hidden = true; drawPreviews(); toast(e.message); }
  });
  const form = h("form", { class: "og-formwrap", hidden: true, id: "og-form" });
  const stepper = (n, label, ...kids) => h("fieldset", { class: "og-step" }, h("legend", null, h("i", null, String(n)), label), ...kids);
  const create = h("button", { class: "btn", type: "submit" }, icon("plus"), "Create and publish programme");
  const cancelEdit = h("button", { class: "btn ghost", type: "button", hidden: true, onclick: () => {
    editingId = null; selectedSections.clear(); selectedModules.clear(); selectedFeatures.clear(); selectedCourses.clear(); logo = ""; form.reset();
    certificateTitle.value = "Certificate of Completion"; certificateBody.value = "has completed the required learning programme and subjects";
    certificateColour.value = "teal"; previewTitle.value = previewDescription.value = "";
    logoPreview.hidden = true; create.replaceChildren(icon("plus"), "Create and publish programme"); cancelEdit.hidden = true;
    drawModules(); drawFeatures(); drawSections(); drawCourses(); drawPreviews();
  } }, "Cancel editing");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    create.disabled = true;
    try {
      const body = { code: organizationCode.value, name: name.value, organizationType: organizationType.value, organization: organization.value,
        logo, modules: [...selectedModules], featureIds: [...selectedFeatures], sections: [...selectedSections], courseIds: [...selectedCourses], certificateTitle: certificateTitle.value,
        certificateIssuer: certificateIssuer.value || organization.value, certificateBody: certificateBody.value, certificateColour: certificateColour.value, certificateKicker: certificateKicker.value, certificatePresented: certificatePresented.value, certificateSignName: certificateSignName.value, certificateSignRole: certificateSignRole.value, certificateNote: certificateNote.value,
        previewTitle: previewTitle.value, previewDescription: previewDescription.value };
      if (editingId) {
        const r = await api.patch(`/api/admin/training-programs/${editingId}`, body);
        data.programs = data.programs.map((x) => x.id === editingId ? r.program : x);
        toast("Organization programme updated.");
      } else {
        const r = await api.post("/api/admin/training-programs", body);
        data.programs = [r.program, ...data.programs];
        toast(`Programme published with organization ID ${r.program.code}. Share the short links with the organization.`);
      }
      editingId = null;
      selectedSections.clear(); selectedModules.clear(); selectedFeatures.clear(); selectedCourses.clear(); logo = ""; form.reset(); certificateTitle.value = "Certificate of Completion";
      certificateKicker.value = "Certificate of completion"; certificatePresented.value = "This certifies that"; certificateSignName.value = certificateSignRole.value = certificateNote.value = "";
      certificateBody.value = "has completed the required learning programme and subjects"; certificateColour.value = "teal";
      previewTitle.value = previewDescription.value = ""; logoPreview.hidden = true;
      create.replaceChildren(icon("plus"), "Create and publish programme"); cancelEdit.hidden = true;
      drawModules(); drawFeatures(); drawSections(); drawCourses(); drawPreviews(); drawPrograms();
    } catch (e) { toast(e.message); }
    create.disabled = false;
  });

  const programs = h("div", { class: "og-orgs" });
  const drawPrograms = () => {
    const visible = data.programs.filter((p) => p.status !== "deleted");
    programs.replaceChildren(...(visible.length ? visible.map((p) => {
    const href = `/p/${p.code}?share=${encodeURIComponent(p.updatedAt || Date.now())}`;
    const portalHref = `/o/${p.code}#${p.manageToken}`;
    const copy = h("button", { class: "btn ghost small", type: "button", onclick: () => sheet(`${p.organization} links`, () => h("div", { class: "stack" },
      linkCard({ icon: "group", title: "Learner link", note: "Learners open this to join and learn.", url: `${location.origin}${href}`, shareText: `Join ${p.organization}: ${p.name} on Simrah.` }),
      linkCard({ icon: "shield", title: "Organization link", note: "For the organization's administrator. They sign in with the credentials you create.", url: `${location.origin}/o/${p.code}`, shareText: `Manage ${p.organization} on Simrah.` }),
      linkCard({ icon: "key", title: "Private access link", note: "Opens the workspace without signing in. Share only with an authorized contact.", url: `${location.origin}${portalHref}`, open: false }))) }, icon("share"), "Links");
    const portal = null;
    const adminPortal = h("a", { class: "btn ghost small", href: `/o/${p.code}`, "data-link": "" }, icon("shield"), "Open as admin");
    const freeCodeButton = h("button", { class: "btn ghost small", type: "button", onclick: async () => {
      freeCodeButton.disabled = true;
      try { const r = await api.post(`/api/admin/training-programs/${p.id}/free-signup-code`, {}, { noOffline: true });
        const shown = `${r.code} · expires ${new Date(r.expiresAt).toLocaleDateString()}`;
        try { await navigator.clipboard.writeText(r.code); toast(`Free learner signup code copied: ${shown}`); } catch { toast(`Free learner signup code: ${shown}`); }
      } catch (e) { toast(e.message); } finally { freeCodeButton.disabled = false; }
    } }, icon("plus"), "Free signup code");
    const toggle = h("button", { class: "btn ghost small", type: "button", onclick: async () => {
      toggle.disabled = true;
      try { const r = await api.patch(`/api/admin/training-programs/${p.id}`, { status: p.status === "published" ? "archived" : "published" }); data.programs = data.programs.map((x) => x.id === p.id ? r.program : x); drawPrograms(); }
      catch (e) { toast(e.message); toggle.disabled = false; }
    } }, p.status === "published" ? "Archive" : "Republish");
    const edit = h("button", { class: "btn ghost small", type: "button", onclick: () => {
      editingId = p.id; organizationCode.value = p.code; name.value = p.name; organization.value = p.organization; organizationType.value = p.organizationType;
      selectedModules = new Set(p.modules); selectedFeatures = new Set(p.featureIds || []); selectedSections = new Set(p.sections); selectedCourses = new Set(p.courseIds);
      logo = p.logo || ""; logoFile.value = ""; logoPreview.src = logo; logoPreview.hidden = !logo;
      certificateTitle.value = p.certificateTitle; certificateIssuer.value = p.certificateIssuer; certificateBody.value = p.certificateBody;
      certificateKicker.value = p.certificateKicker || "Certificate of completion"; certificatePresented.value = p.certificatePresented || "This certifies that"; certificateSignName.value = p.certificateSignName || ""; certificateSignRole.value = p.certificateSignRole || ""; certificateNote.value = p.certificateNote || "";
      certificateColour.value = p.certificateColour || "teal"; previewTitle.value = p.previewTitle || ""; previewDescription.value = p.previewDescription || "";
      create.replaceChildren(icon("check"), "Save organization changes"); cancelEdit.hidden = false; form.hidden = false;
      drawModules(); drawFeatures(); drawSections(); drawCourses(); drawPreviews(); form.scrollIntoView({ behavior: "smooth", block: "start" });
    } }, icon("edit"), "Edit organization");
    const adminsToggle = h("button", { class: "btn ghost small", type: "button" }, icon("group"), "Organization admins");
    const diagnosticsButton = h("button", { class: "btn ghost small", type: "button" }, icon("settings"), "System details");
    const diagnostics = h("section", { class: "card flat stack", hidden: true });
    diagnosticsButton.addEventListener("click", async () => {
      if (!diagnostics.hidden) { diagnostics.hidden = true; return; }
      diagnostics.hidden = false; diagnostics.replaceChildren(h("p", { class: "small muted" }, "Loading organization configuration…"));
      diagnosticsButton.disabled = true;
      try {
        const d = await api.get(`/api/admin/training-programs/${p.id}/diagnostics`, { noOffline: true });
        diagnostics.replaceChildren(h("div", { class: "row between wrap" }, h("b", null, "Organization configuration and health"), h("span", { class: "pill" }, `${d.learnerCount} learners · ${d.adminCount} admins · ${d.activeCodes} active codes · ${d.seatCredits} seats`)),
          h("p", { class: "small muted" }, `Learner link: ${location.origin}${d.urls.learner} · Organization portal: ${location.origin}${d.urls.organization}`),
          h("div", { class: "grid two" }, h("div", null, h("b", null, "Enabled modules"), h("p", { class: "small muted" }, d.modules.join(", ") || "None")), h("div", null, h("b", null, "Assigned features"), h("p", { class: "small muted" }, d.features.map((f) => `${f.name}${f.aiRequired ? " (AI)" : " (no AI)"}`).join(", ") || "None"))),
          h("div", { class: "stack" }, h("b", null, "Required course health"), ...d.courses.map((c) => h("div", { class: "row between wrap small" }, h("span", null, c.title || c.id), h("span", { class: c.buildStatus === "ready" && c.catalogueStatus === "listed" ? "pill good" : "pill" }, `${c.catalogueStatus || "missing"} · ${c.buildStatus || "missing"} · ${c.lessons || 0} lessons · ${c.pastQuestionSets || 0} paper sets`)))));
      } catch (e) { diagnostics.replaceChildren(h("p", { class: "notice bad small" }, e.message)); }
      finally { diagnosticsButton.disabled = false; }
    });
    const adminList = h("div", { class: "stack" });
    const adminNotice = h("div");
    const adminName = h("input", { class: "input", required: true, maxlength: 80, placeholder: "Full name" });
    const adminEmail = h("input", { class: "input", required: true, type: "email", maxlength: 200, placeholder: "admin@organization.ng" });
    const adminUsername = h("input", { class: "input", required: true, minlength: 3, maxlength: 32, pattern: "[A-Za-z0-9_.-]{3,32}", placeholder: "Organization username" });
    const adminForm = h("form", { class: "grid two" },
      h("label", { class: "field" }, h("span", null, "Name"), adminName),
      h("label", { class: "field" }, h("span", null, "Email"), adminEmail),
      h("label", { class: "field" }, h("span", null, "Username"), adminUsername),
      h("button", { class: "btn soft", type: "submit" }, icon("user"), "Create scoped admin"));
    const adminPanel = h("section", { class: "card flat stack", hidden: true },
      h("div", null, h("h3", { class: "h3" }, "Organization administrators"),
        h("p", { class: "small muted" }, "These accounts can manage this organization's seats and learner roster only. Existing Simrah accounts can be assigned without changing their password.")),
      adminList, adminNotice, adminForm);
    let adminsLoaded = false;
    const drawAdmins = (rows = []) => adminList.replaceChildren(...(rows.length ? rows.map((a) => h("article", { class: "card flat row wrap between" },
      h("div", null, h("b", null, a.name), h("small", { class: "muted", style: { display: "block" } }, `${a.username} · ${a.email}`)))
    ) : [h("p", { class: "small muted" }, "No organization administrators have been assigned yet.")]));
    const loadAdmins = async () => {
      const r = await api.get(`/api/admin/training-programs/${p.id}/admins`, { noOffline: true });
      drawAdmins(r.admins);
    };
    adminsToggle.addEventListener("click", async () => {
      adminPanel.hidden = !adminPanel.hidden;
      if (adminPanel.hidden || adminsLoaded) return;
      adminsToggle.disabled = true;
      try { await loadAdmins(); adminsLoaded = true; }
      catch (e) { toast(e.message); }
      finally { adminsToggle.disabled = false; }
    });
    adminForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!adminForm.reportValidity()) return;
      const button = adminForm.querySelector('button[type="submit"]'); button.disabled = true; adminNotice.replaceChildren();
      try {
        const r = await api.post(`/api/admin/training-programs/${p.id}/admins`, { name: adminName.value, email: adminEmail.value, username: adminUsername.value });
        const a = r.admin;
        adminNotice.replaceChildren(h("div", { class: "notice info small stack" },
          h("b", null, a.temporaryPassword ? "Organization admin created — share these sign-in details securely" : "Organization admin access assigned"),
          h("span", null, `Organization ID: ${p.code}`), h("span", null, `Username: ${a.username}`), h("span", null, `Email: ${a.email}`),
          a.temporaryPassword ? h("span", null, `Temporary password: ${a.temporaryPassword}`) : h("span", null, "They can sign in with the password for their existing Simrah account."),
          h("button", { class: "btn ghost small", type: "button", onclick: async () => {
            const text = `Organization ID: ${p.code}\nUsername: ${a.username}\nEmail: ${a.email}${a.temporaryPassword ? `\nTemporary password: ${a.temporaryPassword}` : "\nUse your existing Simrah password."}`;
            try { await navigator.clipboard.writeText(text); toast("Organization admin details copied."); } catch { toast(text); }
          } }, icon("copy"), "Copy sign-in details")));
        adminName.value = adminEmail.value = adminUsername.value = "";
        await loadAdmins(); adminsLoaded = true; toast("Organization admin access assigned.");
      } catch (error) { toast(error.message); }
      finally { button.disabled = false; }
    });
    const remove = h("button", { class: "btn ghost small danger", type: "button", onclick: async () => {
      if (!confirm(`Remove ${p.organization} and its ${p.name} programme? Learner accounts and payment history will be retained, but organization sign-in, signup codes and access links will stop working.`)) return;
      remove.disabled = true;
      try { await api.del(`/api/admin/training-programs/${p.id}`); data.programs = data.programs.map((x) => x.id === p.id ? { ...x, status: "deleted" } : x); drawPrograms(); toast("Organization removed. Learner accounts and payment history were retained."); }
      catch (e) { toast(e.message); remove.disabled = false; }
    } }, icon("trash"), "Delete organization");
    const card = h("article", { class: "og-org" },
      h("div", { class: "og-org-top" }, p.logo ? h("img", { class: "og-org-logo", src: p.logo, alt: "" }) : h("span", { class: "og-org-logo" }, icon("shield")),
        h("div", { class: "grow" }, h("h3", null, p.organization), h("small", { class: "og-muted" }, `${p.name} · ID ${p.code}`)),
        h("span", { class: `og-pill ${p.status === "published" ? "good" : "warn"}` }, p.status === "published" ? "Live" : p.status)),
      h("div", { class: "og-org-meta" }, h("div", null, h("b", null, String(p.enrolled)), h("small", null, "learners")), h("div", null, h("b", null, String(p.seatCredits)), h("small", null, "prepaid seats")), h("div", null, h("b", null, String(p.courseIds.length)), h("small", null, "subjects"))),
      h("p", { class: "og-small og-muted" }, `Tools: ${p.modules.map((id) => data.modules.find((m) => m.id === id)?.name || id).join(", ") || "none"} · ${p.featureIds?.length || 0} extra features${p.previousCodes?.length ? ` · older links: ${p.previousCodes.join(", ")}` : ""}`),
      h("div", { class: "og-btns" }, h("a", { class: "btn small", href: href, "data-link": "" }, icon("eye"), "Preview"), adminPortal, copy, edit),
      h("details", { class: "og-more" }, h("summary", null, "More actions"), h("div", { class: "og-btns" }, portal, freeCodeButton, adminsToggle, diagnosticsButton, toggle, remove)));
    return h("div", { class: "stack" }, card, adminPanel, diagnostics);
  }) : [h("p", { class: "small muted" }, visible.length === 0 && data.programs.length ? "No active organizations. Removed records remain in the audit history." : "No custom programmes yet.")]));
  };

  form.append(
    h("div", null, h("p", { class: "eyebrow" }, "New organization"), h("h2", null, "Create a learning programme"),
      h("p", { class: "small muted" }, "Choose the organization ID, modules and Library subjects for this branded platform. Share the short organization and learner links after publishing. Each ₦3,000 seat is a one-off fee for the full programme (for IJMB, the full IJMB period) and adds ₦3,000 in Simrah AI credit when assigned.")),
    stepper(1, "Who is it for?", h("div", { class: "og-two" }, h("label", { class: "field" }, h("span", null, "Programme name"), name),
      h("label", { class: "field" }, h("span", null, "Organization ID · used for sign-in and the short URL"), organizationCode),
      h("label", { class: "field" }, h("span", null, "Organization type"), organizationType),
      h("label", { class: "field" }, h("span", null, "University or organization name"), organization),
      h("label", { class: "field" }, h("span", null, "Organization logo (optional)"), logoFile, logoPreview))),
    stepper(2, "How the link looks when shared", h("div", { class: "og-card flat" }, h("b", null, "Learner link preview"),
      h("p", { class: "small muted", style: { margin: 0 } }, "The organization name, programme name, description and logo appear when the learner link is shared."),
      h("label", { class: "field" }, h("span", null, "Preview title"), previewTitle),
      h("label", { class: "field" }, h("span", null, "Preview description"), previewDescription), linkPreview)),
    stepper(3, "Tools learners get", h("div", { class: "field" }, h("span", null, "Simrah modules included"), moduleChoices),
    h("details", { class: "og-details" }, h("summary", null, "Additional features (optional) · AI features need learner credit or an admin allowance"), featureChoices)),
    stepper(4, "Subjects to study", h("div", { class: "field" }, h("span", null, "Library sections to draw required subjects from"), sectionChoices),
    h("div", { class: "field" }, h("span", null, "Required Library courses or subjects"), courseSearch, courseChoices, status)),
    stepper(5, "Certificate", h("div", { class: "og-card flat" }, h("b", null, "Certificate to issue on completion"),
      h("label", { class: "field" }, h("span", null, "Certificate title"), certificateTitle),
      h("label", { class: "field" }, h("span", null, "Issuer shown on the certificate"), certificateIssuer),
      h("label", { class: "field" }, h("span", null, "Completion wording"), certificateBody),
      h("div", { class: "grid two" }, h("label", { class: "field" }, h("span", null, "Certificate heading"), certificateKicker), h("label", { class: "field" }, h("span", null, "Presented wording"), certificatePresented), h("label", { class: "field" }, h("span", null, "Authorized signer"), certificateSignName), h("label", { class: "field" }, h("span", null, "Signer role"), certificateSignRole), h("label", { class: "field" }, h("span", null, "Optional certificate note"), certificateNote)),
      h("label", { class: "field" }, h("span", null, "Certificate colour"), certificateColour),
      h("div", { class: "stack" }, h("b", null, "Live certificate preview"), certificatePreview))),
    h("div", { class: "og-btns" }, create, cancelEdit));
  drawModules(); drawFeatures(); drawSections(); drawCourses(); drawPreviews(); drawPrograms();
  const live = data.programs.filter((x) => x.status === "published").length, all = data.programs.filter((x) => x.status !== "deleted");
  const newBtn = h("button", { class: "btn", type: "button", onclick: () => { form.hidden = !form.hidden; newBtn.replaceChildren(icon(form.hidden ? "plus" : "close"), form.hidden ? "New organization" : "Close form"); if (!form.hidden) form.scrollIntoView({ behavior: "smooth", block: "start" }); } }, icon("plus"), "New organization");
  main.replaceChildren(h("div", { class: "og" }, h("a", { class: "back-link", href: "/admin", "data-link": "" }, icon("back"), " Administration"),
    h("div", { class: "og-adminhead" }, h("div", null, h("p", { class: "eyebrow" }, "Administration · Organizations"), h("h1", null, "Organizations and programmes"), h("p", { class: "og-muted" }, "Branded learning platforms for universities, schools and employers.")), newBtn),
    h("section", { class: "og-stats four" }, [[all.length, "organizations"], [live, "live"], [all.reduce((n, x) => n + (x.enrolled || 0), 0), "learners"], [all.reduce((n, x) => n + (x.seatCredits || 0), 0), "prepaid seats"]].map(([n, l]) => h("div", { class: "og-stat" }, h("b", null, String(n)), h("span", null, l)))),
    form,
    h("section", { class: "og-section" }, h("div", { class: "og-head" }, h("h2", null, "Your organizations"), h("span", { class: "og-count" }, String(all.length))), programs)));
}
