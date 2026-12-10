// v2.50 "Send to mail": any export (Word, PDF text, PowerPoint, JPG, Markdown…) can be emailed to the signed-in person's own address.
//   GET  /api/export/mail            { enabled }     whether email is set up on this server
//   POST /api/export/mail            { name, mime, data (base64), title? }   sends the file to the account's own email
import { HttpError, readJson } from "../http.js";
import { mailEnabled, sendMail } from "../notify/mailer.js";

const OK = /^(application\/(vnd\.openxmlformats-officedocument\.[\w.+-]+|pdf|x-bibtex|x-research-info-systems|json|zip|rtf|msword|vnd\.ms-(excel|powerpoint)|vnd\.oasis\.opendocument\.[\w.+-]+)|text\/(plain|markdown|html|csv|calendar|vcard|rtf)|image\/(jpeg|png|webp|gif))$/;
const MAX = 8 * 1024 * 1024;
const sent = new Map();

export function registerExportMail(router, { requireUser }) {
  router.get("/api/export/mail", (ctx) => { requireUser(ctx); return { enabled: mailEnabled() }; });
  router.post("/api/export/mail", async (ctx) => {
    const user = requireUser(ctx);
    if (!mailEnabled()) throw new HttpError(503, "Email isn't set up on this server yet. Download the file instead.");
    const b = await readJson(ctx.req, 12 * 1024 * 1024);
    const name = String(b.name || "").replace(/[^\w.\- ]+/g, "").trim().slice(0, 80);
    if (!name || !/\.[A-Za-z0-9]{2,5}$/.test(name)) throw new HttpError(400, "Name the file with its ending, like paper.docx.");
    if (!OK.test(String(b.mime || ""))) throw new HttpError(400, "That kind of file can't be emailed.");
    const content = Buffer.from(String(b.data || ""), "base64");
    if (!content.length) throw new HttpError(400, "The file is empty.");
    if (content.length > MAX) throw new HttpError(413, "That file is over 8 MB. Download it instead.");
    const hour = Date.now() - 3_600_000, log = (sent.get(user.id) || []).filter((t) => t > hour);
    if (log.length >= 10) throw new HttpError(429, "You've emailed 10 files this hour. Try again a little later.");
    log.push(Date.now()); sent.set(user.id, log);
    const title = String(b.title || name).slice(0, 120);
    try {
      await sendMail({ to: user.email, subject: `Your file from Simrah: ${title}`.slice(0, 160), text: `Hi ${String(user.name || "").split(" ")[0] || "there"},\n\nYour file “${name}” is attached.\n\nSent because you chose “Send to mail” in Simrah.`, attachments: [{ filename: name, contentType: String(b.mime), content }] });
    } catch (e) { console.error("[export-mail]", e.message); throw new HttpError(502, "The email couldn't be sent just now. Download the file instead."); }
    return { ok: true, to: user.email.replace(/^(.).*(@.*)$/, "$1•••$2") };
  });
}
