/* Smaller files, made on this device by the built-in engine of Haidar IT Solutions. Nothing is uploaded.
     PDF                         the pictures inside are made smaller; words, links, forms and signatures' look stay as they are
     Photos and pictures         made smaller, and the place where a photo was taken is taken out of it
     Word, PowerPoint, Excel     the pictures inside are made smaller; the document stays editable
     Lists, text and web pages   packed in a ZIP
   HSQ.squeeze(file, { mode, limit }) gives { blob, name, before, after, how, note }. HSQ.pack and HSQ.open make and read ZIP files.
   This file has no imports, so a page loads it with a script tag and Simrah loads it as a module. */
(() => {
  const G = globalThis, U8 = b => b instanceof Uint8Array ? b : new Uint8Array(b), enc = new TextEncoder(), dec = new TextDecoder();
  /* longest side in pixels and picture quality, from gentle to small */
  const STEPS = [[2600, .86], [2100, .8], [1700, .74], [1400, .66], [1150, .58], [950, .5], [780, .42], [620, .34]], START = { light: 0, balanced: 2, small: 4 };
  const ext = n => (/\.([a-z0-9]{1,8})$/i.exec(n || '') || [, ''])[1].toLowerCase(), stem = n => (n || 'file').replace(/\.[a-z0-9]{1,8}$/i, '');
  const through = async (bytes, S) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(S)).arrayBuffer());
  const deflate = (b, f = 'deflate-raw') => through(b, new CompressionStream(f)), inflate = (b, f = 'deflate-raw') => through(b, new DecompressionStream(f));
  const pause = () => new Promise(r => setTimeout(r));

  /* ---------- ZIP ---------- */
  let T; const crc = b => { if (!T) { T = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[i] = c >>> 0; } } let c = ~0; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const DONE = /^(jpe?g|png|webp|gif|heic|avif|mp[34]|m4[av]|mov|webm|ogg|opus|aac|zip|rar|7z|gz|docx|xlsx|pptx|odt|ods|odp|epub|apk|woff2?)$/;
  /** entries: [{ name, data }] or, copied as they were, [{ name, raw, method, crc, size }] */
  async function zip(entries, when = new Date()) {
    const parts = [], dir = []; let at = 0; const time = when.getHours() << 11 | when.getMinutes() << 5 | when.getSeconds() >> 1, date = Math.max(0, when.getFullYear() - 1980) << 9 | when.getMonth() + 1 << 5 | when.getDate();
    for (const e of entries) {
      let { raw, method, size } = e, sum = e.crc; const n = enc.encode(e.name);
      if (!raw) { const d = U8(e.data); size = d.length; sum = crc(d); raw = d; method = 0; if (size > 60 && !e.store && !DONE.test(ext(e.name))) { const z = await deflate(d); if (z.length < size) { raw = z; method = 8; } } }
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(8, method, true); h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, sum, true); h.setUint32(18, raw.length, true); h.setUint32(22, size, true); h.setUint16(26, n.length, true);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(10, method, true); c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, sum, true); c.setUint32(20, raw.length, true); c.setUint32(24, size, true); c.setUint16(28, n.length, true); c.setUint32(42, at, true);
      parts.push(h.buffer, n, raw); dir.push(c.buffer, n); at += 30 + n.length + raw.length; if (at > 4e9) throw Error('Together these files are too large for one ZIP.');
    }
    const len = dir.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true); e.setUint32(12, len, true); e.setUint32(16, at, true);
    return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
  }
  function entries(bytes) {
    const b = U8(bytes), v = new DataView(b.buffer, b.byteOffset, b.byteLength); let i = b.length - 22; for (const low = Math.max(0, b.length - 66000); i >= low && v.getUint32(i, true) !== 0x06054b50; i--); if (i < 0 || v.getUint32(i, true) !== 0x06054b50) throw Error('This ZIP file is damaged, or it is not a ZIP file.');
    const n = v.getUint16(i + 10, true), out = []; let p = v.getUint32(i + 16, true);
    for (let k = 0; k < n; k++) {
      if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) throw Error('This ZIP file is damaged.');
      const flag = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), sum = v.getUint32(p + 16, true), pack = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true), name = dec.decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); if (from + pack > b.length) throw Error('This ZIP file is damaged.');
      out.push({ name, method, crc: sum, size, locked: !!(flag & 1), folder: name.endsWith('/'), raw: b.subarray(from, from + pack) });
    }
    return out;
  }
  const body = async e => { if (e.data) return U8(e.data); if (e.locked) throw Error(e.name + ' is locked with a password.'); if (e.method === 0) return e.raw; if (e.method !== 8) throw Error(e.name + ' is packed in a way this page cannot open.'); if (e.size > 6e8) throw Error(e.name + ' is too large to open here.'); return inflate(e.raw); };

  /* ---------- pictures ---------- */
  const board = (w, h) => { if (G.OffscreenCanvas) return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const out = (c, type, q) => c.convertToBlob ? c.convertToBlob({ type, quality: q }) : new Promise((r, x) => c.toBlob(b => b ? r(b) : x(Error('This picture could not be made.')), type, q));
  const drawn = (bmp, side, white) => { const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k)), c = board(w, h), x = c.getContext('2d'); if (white) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); } x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, w, h); return c; };
  const clear = c => { const s = drawn(c, 220), d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; };
  const read = async (blob, turn = 'from-image') => { try { return await createImageBitmap(blob, { imageOrientation: turn }); } catch (e) { throw Error('This picture could not be opened. A photo in HEIC form opens on an iPhone, or save it as JPG first.'); } };
  async function picture(file, { mode, limit }) {
    const bmp = await read(file), type0 = file.type || 'image/' + ext(file.name).replace('jpg', 'jpeg'), see = /png|webp|gif|svg/.test(type0) && clear(bmp), type = see ? (/webp/.test(type0) ? 'image/webp' : 'image/png') : 'image/jpeg', e = see ? type.slice(6) : 'jpg'; let best = null;
    const make = async (side, q) => { const b = await out(drawn(bmp, side, !see), type, q); if (b.type !== type) throw Error('This browser cannot save that kind of picture.'); return b; };
    try {
      if (!limit) best = await make(...STEPS[START[mode]]);
      else for (let i = 0; i < STEPS.length; i++) {
        best = await make(...STEPS[i]); if (best.size > limit) continue;
        // it fits: use the room that is left for a better picture
        if (!see) { let lo = STEPS[i][1], hi = Math.min(.92, lo + .2); const side = i ? (STEPS[i][0] + STEPS[i - 1][0]) / 2 : STEPS[0][0]; for (let k = 0; k < 4; k++) { const m = (lo + hi) / 2, b = await make(side, m); if (b.size <= limit) { if (b.size > best.size) best = b; lo = m; } else hi = m; } } break;
      }
    } finally { bmp.close && bmp.close(); }
    return { blob: best, ext: e, how: 'picture' };
  }

  /* ---------- PDF ---------- */
  const unfilter = (d, w, n, bits) => { // the PNG row filters that many PDF writers use
    const bpp = Math.max(1, n * bits >> 3), row = Math.ceil(w * n * bits / 8), h = Math.floor(d.length / (row + 1)), o = new Uint8Array(row * h);
    for (let y = 0; y < h; y++) { const f = d[y * (row + 1)], s = y * (row + 1) + 1, t = y * row; for (let x = 0; x < row; x++) { const a = x >= bpp ? o[t + x - bpp] : 0, b = y ? o[t - row + x] : 0, c = x >= bpp && y ? o[t - row + x - bpp] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = a + b >> 1; else if (f === 4) { const q = a + b - c, A = Math.abs(q - a), B = Math.abs(q - b), C = Math.abs(q - c); p = A <= B && A <= C ? a : B <= C ? b : c; } o[t + x] = d[s + x] + p; } }
    return o;
  };
  const jpegParts = b => { for (let i = 2; i + 9 < b.length;) { if (b[i] !== 255) { i++; continue; } const m = b[i + 1]; if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return { h: b[i + 5] << 8 | b[i + 6], w: b[i + 7] << 8 | b[i + 8], n: b[i + 9] }; if (m === 0xD8 || m === 1 || m >= 0xD0 && m <= 0xD7) { i += 2; continue; } i += 2 + (b[i + 2] << 8 | b[i + 3]); } return null; };
  async function pdfOnce(bytes, L, side, q, note) {
    const { PDFDocument: P, PDFName: N, PDFRawStream: RS, PDFNumber: Nu, PDFArray: A, PDFDict: Di, PDFRef: R } = L, doc = await P.load(bytes, { updateMetadata: false }), X = doc.context, n = s => N.of(s), get = (d, k) => { const v = d.get(n(k)); return v instanceof R ? X.lookup(v) : v; }; let done = 0, seen = 0;
    // leave out what nothing in the document points to any more (old versions of edited pages)
    const live = new Set(), todo = [X.trailerInfo.Root, X.trailerInfo.Info, X.trailerInfo.ID].filter(Boolean); while (todo.length) { const o = todo.pop(); if (o instanceof R) { const k = o.toString(); if (live.has(k)) continue; live.add(k); const v = X.lookup(o); if (v) todo.push(v); } else if (o instanceof A) todo.push(...o.asArray()); else if (o instanceof Di) for (const [, v] of o.entries()) todo.push(v); else if (o && o.dict instanceof Di) todo.push(o.dict); }
    for (const [ref] of X.enumerateIndirectObjects()) if (!live.has(ref.toString())) X.delete(ref);
    const all = X.enumerateIndirectObjects().filter(([, o]) => o instanceof RS);
    for (const [ref, o] of all) {
      const d = o.dict, F = get(d, 'Filter'), f = F instanceof A ? F.asArray().map(x => String(x instanceof R ? X.lookup(x) : x)) : F ? [String(F)] : [], isPic = String(get(d, 'Subtype')) === '/Image';
      if (!isPic) { if (!f.length && o.contents.length > 200 && String(get(d, 'Type')) !== '/Metadata') { const z = await deflate(o.contents, 'deflate'); if (z.length < o.contents.length) { d.set(n('Filter'), n('FlateDecode')); X.assign(ref, RS.of(d, z)); } } continue; }
      if (++seen % 4 === 0) { note && note(seen); await pause(); }
      const w = get(d, 'Width'), h = get(d, 'Height'), W = w && w.asNumber(), H = h && h.asNumber(), bits = get(d, 'BitsPerComponent'); if (!W || !H || W * H < 14400 || String(get(d, 'ImageMask')) === 'true' || o.contents.length < 6000 || f.length > 2) continue;
      let bmp; try {
        let b = o.contents, last = f[f.length - 1]; if (f.length === 2 && f[0] === '/FlateDecode' && last === '/DCTDecode') b = await inflate(b, 'deflate'); else if (f.length === 2) continue;
        if (last === '/DCTDecode') { const j = jpegParts(b); if (!j || j.n === 4 || get(d, 'Decode')) continue; bmp = await createImageBitmap(new Blob([b], { type: 'image/jpeg' }), { imageOrientation: 'none' }); }
        else if (last === '/FlateDecode' && bits && bits.asNumber() === 8 && !get(d, 'Decode')) {
          let cs = get(d, 'ColorSpace'), c = 0; if (cs instanceof A) { const k = String(cs.get(0)); if (k === '/ICCBased') { const s = X.lookup(cs.get(1)); c = s && s.dict && get(s.dict, 'N') ? get(s.dict, 'N').asNumber() : 0; } else if (k === '/CalRGB') c = 3; else if (k === '/CalGray') c = 1; } else c = String(cs) === '/DeviceRGB' ? 3 : String(cs) === '/DeviceGray' ? 1 : 0; if (c !== 1 && c !== 3 || W * H > 6e7) continue;
          let px = await inflate(b, 'deflate'), dp = get(d, 'DecodeParms'); if (dp instanceof A) dp = dp.get(0) instanceof R ? X.lookup(dp.get(0)) : dp.get(0); const pr = dp instanceof Di && get(dp, 'Predictor') ? get(dp, 'Predictor').asNumber() : 1; if (pr >= 10) px = unfilter(px, W, c, 8); else if (pr !== 1) continue; if (px.length < W * H * c) continue;
          const im = new ImageData(W, H), t = im.data; for (let i = 0, s = 0, e = W * H; i < e; i++) { const j = i * 4; if (c === 3) { t[j] = px[s++]; t[j + 1] = px[s++]; t[j + 2] = px[s++]; } else t[j] = t[j + 1] = t[j + 2] = px[s++]; t[j + 3] = 255; } bmp = await createImageBitmap(im);
        } else continue;
        const cv = drawn(bmp, side, true), z = U8(await (await out(cv, 'image/jpeg', q)).arrayBuffer()); if (z.length > o.contents.length * .92) continue;
        const D = d.clone(X); for (const k of ['DecodeParms', 'Decode', 'Length']) D.delete(n(k)); D.set(n('Width'), Nu.of(cv.width)); D.set(n('Height'), Nu.of(cv.height)); D.set(n('BitsPerComponent'), Nu.of(8)); D.set(n('ColorSpace'), n('DeviceRGB')); D.set(n('Filter'), n('DCTDecode')); X.assign(ref, RS.of(D, z)); done++;
      } catch (e) { /* a picture this browser cannot read stays as it is */ } finally { bmp && bmp.close && bmp.close(); }
    }
    return { blob: new Blob([await doc.save({ useObjectStreams: true, updateFieldAppearances: false })], { type: 'application/pdf' }), pics: done };
  }
  async function pdf(file, { mode, limit, note, lib, pages }) {
    const L = G.PDFLib || lib && await lib(), bytes = U8(await file.arrayBuffer()); if (!L) throw Error('The PDF part of this page did not load. Connect once, then try again.'); let r = null, i = limit ? 0 : START[mode];
    for (; i < STEPS.length; i++) { let x; try { x = await pdfOnce(bytes, L, ...STEPS[i], note); } catch (e) { throw Error(/encrypt/i.test(e.message) ? 'This PDF is locked with a password. Unlock it first, then make it smaller.' : 'This PDF could not be read. It may be damaged.'); } if (!r || x.blob.size < r.blob.size) r = x; if (!limit || r.blob.size <= limit || !x.pics && i > 0) break; }
    if (limit && r.blob.size > limit && pages) { const x = await pages(file, limit, note); if (x && x.blob.size < r.blob.size) return { blob: x.blob, ext: 'pdf', how: 'pages', note: x.note || 'Its pages became pictures to reach that size, so the words can no longer be selected.' }; }
    return { blob: r.blob, ext: 'pdf', how: 'pdf', note: r.pics ? '' : 'It holds words more than pictures, so there was little to take out.' };
  }

  /* ---------- Word, PowerPoint, Excel ---------- */
  async function office(file, { mode, limit, note }) {
    const L = entries(await file.arrayBuffer()), pics = L.filter(e => /(^|\/)media\/[^/]+\.(jpe?g|png|bmp)$/i.test(e.name) && e.size > 12000 && !e.locked); let best = null;
    const once = async (side, q) => {
      const put = new Map(), names = []; let k = 0;
      for (const e of pics) {
        if (++k % 3 === 0) { note && note(k); await pause(); }
        try { const t = ext(e.name), b = await body(e), bmp = await createImageBitmap(new Blob([b], { type: 'image/' + t.replace('jpg', 'jpeg') }), { imageOrientation: 'none' }), see = t === 'png' && clear(bmp), z = U8(await (await out(drawn(bmp, side, !see), see ? 'image/png' : 'image/jpeg', q)).arrayBuffer()); bmp.close && bmp.close();
          if (z.length > e.raw.length * .92) continue; const name = see || /jpe?g/.test(t) ? e.name : e.name.replace(/\.\w+$/, '-s.jpeg'); put.set(e.name, { name, data: z, store: 1 }); if (name !== e.name) names.push([e.name.split('/').pop(), name.split('/').pop()]); } catch (x) { /* stays as it is */ }
      }
      const all = []; for (const e of L) {
        if (put.has(e.name)) { all.push(put.get(e.name)); continue; } let y = e;
        if (names.length && /\.rels$/.test(e.name)) { let s = dec.decode(await body(e)); const s0 = s; for (const [a, b] of names) s = s.split('/' + a + '"').join('/' + b + '"'); if (s !== s0) y = { name: e.name, data: enc.encode(s) }; }
        if (names.length && e.name === '[Content_Types].xml') { const s = dec.decode(await body(e)); if (!/Extension="jpeg"/i.test(s)) y = { name: e.name, data: enc.encode(s.replace(/(<Types[^>]*>)/, '$1<Default Extension="jpeg" ContentType="image/jpeg"/>')) }; }
        if (y === e && e.method === 0 && e.size > 300 && !DONE.test(ext(e.name)) && e.name !== 'mimetype') y = { name: e.name, data: e.raw }; all.push(y);
      }
      return { blob: new Blob([await zip(all)], { type: file.type || 'application/octet-stream' }), n: put.size };
    };
    for (let i = limit ? 0 : START[mode]; i < STEPS.length; i++) { const x = await once(...STEPS[i]); if (!best || x.blob.size < best.blob.size) best = x; if (!limit || best.blob.size <= limit || !pics.length) break; }
    return { blob: best.blob, ext: ext(file.name), how: 'office', note: best.n ? '' : 'It has no large pictures inside, so there was little to take out.' };
  }

  /* ---------- any file ---------- */
  const kind = f => { const e = ext(f.name), t = f.type || ''; return e === 'pdf' || t === 'application/pdf' ? 'pdf' : /^(jpe?g|png|webp|bmp|gif|heic|heif|avif)$/.test(e) || /^image\/(?!svg)/.test(t) ? 'picture' : /^(docx|dotx|docm|pptx|ppsx|pptm|potx|xlsx|xlsm|xltx|odt|ods|odp)$/.test(e) ? 'office' : e === 'zip' ? 'zip' : /^(mp4|mov|webm|mkv|avi|3gp|mp3|m4a|ogg|opus|wav|aac|amr)$/.test(e) || /^(video|audio)\//.test(t) ? 'film' : 'other'; };
  async function squeeze(file, o = {}) {
    const k = kind(file), a = { mode: START[o.mode] === undefined ? 'balanced' : o.mode, limit: Math.max(0, +o.limit || 0), note: o.note, lib: o.lib, pages: o.pages }, before = file.size, same = note => ({ blob: file, name: file.name, before, after: before, how: 'same', note });
    if (!before) return same('This file is empty.'); if (a.limit && before <= a.limit) return same('It is already below that size, so it stays as it was.');
    if (k === 'film') return same('Films and recordings are already compressed, so they stay as they are.');
    const r = k === 'pdf' ? await pdf(file, a) : k === 'picture' ? await picture(file, a) : k === 'office' ? await office(file, a) : { blob: await zip([{ name: file.name, data: await file.arrayBuffer() }]), ext: 'zip', how: 'zip' };
    if (r.blob.size >= before * .985) return same(k === 'zip' ? 'A ZIP file is already compressed.' : k === 'other' ? 'This kind of file does not get smaller.' : 'It is already as small as it can be without losing more quality.');
    const after = r.blob.size; return { blob: r.blob, name: (k === 'other' ? stem(file.name) : stem(file.name) + '-small') + '.' + r.ext, before, after, how: r.how, over: !!(a.limit && after > a.limit), note: a.limit && after > a.limit ? 'This is the smallest it can be made here. ' + (k === 'pdf' ? 'Split it into parts, or take out some pages.' : k === 'office' ? 'Save it as a PDF and make that smaller, or take out some pictures.' : '') : r.note || (r.how === 'zip' ? 'Packed in a ZIP. It opens on any phone or computer.' : '') };
  }
  const size = n => n >= 1048576 ? (n / 1048576).toFixed(n >= 1e7 ? 0 : 1) + ' MB' : n >= 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : n + ' bytes';
  /** Several files as one ZIP. Two files with one name both stay. */
  const pack = async files => { const used = new Set(), L = []; for (const f of files) { let n = f.name || 'file', i = 2; while (used.has(n.toLowerCase())) n = stem(f.name) + ' (' + i++ + ')' + (ext(f.name) ? '.' + ext(f.name) : ''); used.add(n.toLowerCase()); L.push({ name: n, data: await (f.blob || f).arrayBuffer() }); } return zip(L); };
  /** What is inside a ZIP: [{ name, size, blob() }] */
  const open = async file => entries(await file.arrayBuffer()).filter(e => !e.folder && !/(^|\/)(__MACOSX|\.DS_Store)/.test(e.name)).map(e => ({ name: e.name.split('/').pop(), path: e.name, size: e.size, locked: e.locked, blob: async () => new Blob([await body(e)]) }));
  G.HSQ = { squeeze, pack, open, zip, entries, body, kind, size, STEPS };
})();
