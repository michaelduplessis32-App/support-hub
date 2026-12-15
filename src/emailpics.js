/* =====================================================================
   AHT Support Hub – pictures: screenshots in emails from the client (shown in the email, not only as attachments),
   pictures pasted into the message of an email from the Hub, and into the description of a new DevOps item.
   Also the "Maximise" button for the case workspace.
   ===================================================================== */
const PIC_EXT = /\.(png|jpe?g|gif|bmp|webp)$/i;
const SAMPLE_PNG = "iVBORw0KGgoAAAANSUhEUgAAADAAAAAgCAIAAADbtmxLAAAASElEQVR4nO3OsQkAMAwDQQ/m/ckQniRVFrDKoEIPKh90Nd3r7px1v/sCBAhQHMh1rHpAgADlgVzHqgcECFAeyHWsekCAAMWBHjGU1qaTHrHeAAAAAElFTkSuQmCC";
W.pics = W.pics || {};                     // NetSuite file id -> data: URL (or {err})
const picMime = (name, type) => ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp" }[String(name || "").split(".").pop().toLowerCase()]
  || (/jpe?g|JPGIMAGE|PJPGIMAGE/i.test(type || "") ? "image/jpeg" : /gif/i.test(type || "") ? "image/gif" : /bmp/i.test(type || "") ? "image/bmp" : "image/png"));
/** A picture: by its name (.png, .jpg…) or, when the name has no extension, by the file type NetSuite gives it. */
const isPic = (a) => !!a && (PIC_EXT.test(a.name || "") || /(png|jpe?g|gif|bmp|webp|image)/i.test(a.type || ""));
/** Pictures saved on the case (not on an email): matched to the client's email that came in within 10 minutes of them,
    the rest shown together under "Pictures on the case" (and all of them under Files). */
function casePicMatch() {
  if (!W.ns) return { byMsg: {}, loose: [] };
  if (W.picMatchFor === W.ns) return W.picMatch;
  const onMail = new Set(), sig = new Set();
  (W.ns.messages || []).forEach((m) => (m.attachments || []).forEach((a) => { onMail.add(String(a.id)); sig.add(lc(a.name) + "|" + Math.round((a.size || 0) / 1024)); }));
  const byMsg = {}, loose = [];
  const incoming = (W.ns.messages || []).filter((m) => m.incoming !== false && m.date);
  (W.ns.files || []).filter(isPic).filter((f) => !onMail.has(String(f.id)) && !sig.has(lc(f.name) + "|" + Math.round((f.size || 0) / 1024))).forEach((f) => {
    const t = new Date(f.date).getTime();
    const m = t ? incoming.map((x) => ({ x, d: Math.abs(new Date(x.date).getTime() - t) })).filter((y) => y.d <= 10 * 60000).sort((a, b) => a.d - b.d)[0] : null;
    if (m) (byMsg[m.x.id] = byMsg[m.x.id] || []).push(f); else loose.push(f);
  });
  W.picMatchFor = W.ns; W.picMatch = { byMsg, loose };
  return W.picMatch;
}
/** Emails tab: pictures on the case that couldn't be matched to an email. */
function casePicsGallery() {
  const { loose } = casePicMatch();
  if (!loose.length) return "";
  return `<section class="wcard" id="wCasePics"><h3>Pictures on the case <span class="muted" style="font-weight:400">(${loose.length})</span></h3>
    <div class="help" style="margin-top:0">Saved on the case in NetSuite, but not linked to a particular email. Click one to see it full size.</div>
    <div class="wpics">${loose.map((f) => picPh({ file: f.id, name: f.name })).join("")}</div></section>`;
}
const DATA_IMG = /^data:image\/(png|jpe?g|gif|webp|bmp);base64,[A-Za-z0-9+/=\s]+$/i;

/* ---------- reading: the email as the client wrote it, with its pictures ---------- */
function wEmailBody(m, clip) {
  const used = new Set();
  let body;
  if (m.html) {
    const doc = new DOMParser().parseFromString(`<div>${m.html}</div>`, "text/html");
    const pics = [];
    doc.querySelectorAll("img").forEach((img) => {
      const src = String(img.getAttribute("src") || "").trim(), alt = img.getAttribute("alt") || "";
      let ph = null;
      const media = /media\.nl\?(?:[^"'#]*&)?id=(\d{1,12})/i.exec(src);
      if (media) ph = { file: media[1], name: alt || "Picture" };
      else if (/^cid:/i.test(src)) {
        const cid = lc(decodeURIComponent(src.slice(4)).split("@")[0]);
        const a = (m.attachments || []).find((x) => lc(x.name) === cid) || (m.attachments || []).find((x) => isPic(x) && cid && lc(x.name).startsWith(cid.replace(/\.[a-z]+$/, "")));
        if (a) { ph = { file: a.id, name: a.name }; used.add(a.id); }
      } else if (DATA_IMG.test(src) && src.length < 3e6) ph = { data: src.replace(/\s+/g, ""), name: alt || "Picture" };
      else if (/^https:\/\//i.test(src)) ph = { ext: src, name: alt || "Picture from the internet" };
      if (!ph) { img.remove(); return; }
      if (/width\s*[:=]\s*["']?1(px)?\b/i.test(img.outerHTML) && ph.ext) { img.remove(); return; }       // tracking pixels
      pics.push(ph); img.replaceWith(doc.createTextNode(`⟦PIC${pics.length - 1}⟧`));
    });
    body = cleanHtml(doc.body.firstChild.innerHTML).replace(/⟦PIC(\d+)⟧/g, (_x, i) => picPh(pics[Number(i)]));
    body = `<div class="wbody whtml ${clip ? "clip" : ""}">${body}</div>`;
  } else body = `<div class="wbody">${esc(clip ? m.body.slice(0, 700) + "…" : m.body)}</div>`;
  const rest = [...(m.attachments || []).filter((a) => isPic(a) && !used.has(a.id)), ...((casePicMatch().byMsg[m.id]) || [])];
  return body + (rest.length ? `<div class="wpics" aria-label="Pictures in this email">${rest.map((a) => picPh({ file: a.id, name: a.name })).join("")}</div>` : "");
}
function picPh(p) {
  if (!p) return "";
  if (p.data) return `<button type="button" class="wpic" data-pic-open title="${esc(p.name)}"><img src="${esc(p.data)}" alt="${esc(p.name)}"></button>`;
  if (p.ext) return `<a class="wpic ext" href="${esc(p.ext)}" target="_blank" rel="noopener noreferrer" title="Pictures from the internet aren't loaded automatically">🖼 ${esc(p.name)}: open</a>`;
  const have = W.pics[p.file];
  return `<button type="button" class="wpic" data-pic-file="${esc(p.file)}" data-pic-name="${esc(p.name)}" title="${esc(p.name)}">${have && have.url ? `<img src="${esc(have.url)}" alt="${esc(p.name)}">` : `<span class="muted">${have && have.err ? esc(have.err) : "Loading picture…"}</span>`}</button>`;
}
let picBusy = 0;
async function wLoadPics() {
  if (!W.open || !nsReady()) return;
  const want = [...new Set([...document.querySelectorAll("#wBody [data-pic-file]")].map((b) => b.dataset.picFile))].filter((id) => !W.pics[id]);
  for (const id of want) {
    if (picBusy >= 3) break;
    W.pics[id] = { loading: true }; picBusy++;
    const node = document.querySelector(`#wBody [data-pic-file="${CSS.escape(id)}"]`), name = node ? node.dataset.picName : "";
    nsAct("file", { fileId: id }).then((r) => { W.pics[id] = { url: `data:${picMime(r.name || name, r.type || r.fileType)};base64,${r.base64}`, name: r.name || name }; })
      .catch((e) => { W.pics[id] = { err: /5 MB/.test(e.message) ? "Too big to show here" : "Couldn't load the picture" }; })
      .finally(() => { picBusy--; document.querySelectorAll(`#wBody [data-pic-file="${CSS.escape(id)}"]`).forEach((b) => { const h = W.pics[id]; b.innerHTML = h.url ? `<img src="${esc(h.url)}" alt="${esc(b.dataset.picName)}">` : `<span class="muted">${esc(h.err || "")}</span>`; }); wLoadPics(); });
  }
}
function picLightbox(src, name) {
  let d = $("picBox");
  if (!d) { document.body.insertAdjacentHTML("beforeend", '<dialog id="picBox" class="picbox" aria-label="Picture"></dialog>'); d = $("picBox"); d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-pic-close]")) d.close(); }); }
  d.innerHTML = `<div class="picboxin"><div class="wrow" style="justify-content:space-between"><b>${esc(name || "Picture")}</b><span><button class="btn2 small" type="button" data-pic-dl>Download</button> <button class="btn2 small" type="button" data-pic-close>Close</button></span></div><img src="${esc(src)}" alt="${esc(name || "Picture")}"></div>`;
  d.querySelector("[data-pic-dl]").onclick = () => { const m = /^data:([^;]+);base64,(.*)$/.exec(src); if (m) saveBlob(b64ToBlob(m[2], m[1]), name || "picture.png"); };
  if (d.showModal) d.showModal(); else d.open = true;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("#wBody .wpic[data-pic-file], #wBody .wpic[data-pic-open]"); if (!b) return;
  const img = b.querySelector("img"); if (img) picLightbox(img.getAttribute("src"), b.dataset.picName || img.alt);
});

/* Files tab: View a picture without downloading it */
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("#wBody [data-pic-view]"); if (!b) return;
  const id = b.dataset.picView, name = b.dataset.name || "Picture";
  if (W.pics[id] && W.pics[id].url) return picLightbox(W.pics[id].url, name);
  b.disabled = true; const was = b.textContent; b.textContent = "Loading…";
  try { const r = await nsAct("file", { fileId: id }); W.pics[id] = { url: `data:${picMime(r.name || name, r.type || r.fileType)};base64,${r.base64}`, name: r.name || name }; picLightbox(W.pics[id].url, name); }
  catch (x) { banner("err", `Couldn't open ${esc(name)}: ${esc(x.message)}`); }
  finally { b.disabled = false; b.textContent = was; }
});
/* ---------- writing: pictures in a message or description (pasted, dropped or chosen) ---------- */
/** W.f[field + "Pics"] = [{ marker: "«Picture 1»", name, file, url }]; the marker sits in the text where the picture goes. */
const picsOf = (field) => (W.f[field + "Pics"] = W.f[field + "Pics"] || []);
function picAdd(field, file, ta) {
  if (!file || !/^image\/(png|jpe?g|gif)$/i.test(file.type || picMime(file.name))) { banner("warn", "Only PNG, JPG or GIF pictures can go in the text."); return; }
  if (file.size > 4 * 1048576) { banner("warn", `${esc(file.name || "That picture")} is larger than 4 MB.`); return; }
  const n = (W.f[field + "PicN"] = (Number(W.f[field + "PicN"]) || 0) + 1);
  const ext = (/\/(png|jpe?g|gif)/i.exec(file.type) || [, "png"])[1].replace("jpeg", "jpg");
  const name = file.name && !/^image\.(png|jpe?g|gif)$/i.test(file.name) ? file.name : `picture-${n}.${ext}`;
  const marker = `«Picture ${n}»`;
  let url = ""; try { url = URL.createObjectURL(file); } catch (x) { url = ""; }
  picsOf(field).push({ marker, name, file, url });
  const el = ta || document.querySelector(`#wBody [data-wf="${field}"]`);
  const cur = W.f[field] !== undefined ? String(W.f[field]) : el ? el.value : "";
  const focused = el && (document.activeElement === el || ta === el);
  const at = focused && el.selectionStart !== undefined && el.selectionStart !== null ? el.selectionStart : cur.replace(/\s+$/, "").length;   // at the cursor, or at the end
  W.f[field] = cur.slice(0, at) + (at && cur[at - 1] !== "\n" ? "\n" : "") + marker + "\n" + cur.slice(at);
  if (field === "cDesc") W.f.cDescEdited = "1";
  wRender();
}
function picRow(field, label) {
  const ps = picsOf(field), text = String(W.f[field] || "");
  return `<div class="picrow">${ps.map((p, i) => `<figure class="picthumb ${text.includes(p.marker) ? "" : "gone"}">${p.url ? `<img src="${esc(p.url)}" alt="${esc(p.name)}">` : ""}<figcaption>${esc(p.marker)}${text.includes(p.marker) ? "" : " (not in the text)"}<button type="button" class="linkbtn" data-pic-rm="${field}" data-i="${i}" aria-label="Remove ${esc(p.name)}">✕</button></figcaption></figure>`).join("")}
    <label class="btn2 small" style="cursor:pointer">${esc(label || "Add a picture")}<input type="file" accept="image/png,image/jpeg,image/gif" multiple data-pic-input="${field}" hidden></label>
    <span class="muted" style="font-size:12.5px">Or paste a screenshot (Ctrl+V) or drop a picture into the text. It goes where «Picture N» is.</span></div>`;
}
/** Upload a pasted picture to DevOps; returns its attachment URL. */
async function doPicUpload(project, p) {
  if (S.demo) return p.url || "https://dev.azure.com/sample/_apis/wit/attachments/" + encodeURIComponent(p.name);
  const r = await ado(`${encodeURIComponent(project)}/_apis/wit/attachments?fileName=${encodeURIComponent(p.name)}&api-version=${API}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: p.file });
  return r.url;
}
const picsSent = (field) => picsOf(field).filter((p) => String(W.f[field] || "").includes(p.marker));
document.addEventListener("paste", (e) => {
  const ta = e.target.closest && e.target.closest('#wBody textarea[data-wf="eBody"], #wBody textarea[data-wf="cDesc"], #wBody textarea[data-wf="dc"]'); if (!ta) return;
  const files = [...((e.clipboardData && e.clipboardData.items) || [])].filter((it) => it.kind === "file" && /^image\//.test(it.type)).map((it) => it.getAsFile()).filter(Boolean);
  if (!files.length) return;
  e.preventDefault(); W.f[ta.dataset.wf] = ta.value; files.forEach((f) => picAdd(ta.dataset.wf, f, ta));
});
document.addEventListener("dragover", (e) => { if (e.target.closest && e.target.closest('#wBody textarea[data-wf="eBody"], #wBody textarea[data-wf="cDesc"], #wBody textarea[data-wf="dc"]')) e.preventDefault(); });
document.addEventListener("drop", (e) => {
  const ta = e.target.closest && e.target.closest('#wBody textarea[data-wf="eBody"], #wBody textarea[data-wf="cDesc"], #wBody textarea[data-wf="dc"]'); if (!ta) return;
  const files = [...((e.dataTransfer && e.dataTransfer.files) || [])].filter((f) => /^image\//.test(f.type)); if (!files.length) return;
  e.preventDefault(); W.f[ta.dataset.wf] = ta.value; files.forEach((f) => picAdd(ta.dataset.wf, f, ta));
});
document.addEventListener("change", (e) => {
  const inp = e.target.closest && e.target.closest("#wBody [data-pic-input]"); if (!inp) return;
  [...inp.files].forEach((f) => picAdd(inp.dataset.picInput, f));
});
document.addEventListener("click", (e) => {
  const rm = e.target.closest && e.target.closest("#wBody [data-pic-rm]"); if (!rm) return;
  const field = rm.dataset.picRm, ps = picsOf(field), p = ps[Number(rm.dataset.i)]; if (!p) return;
  ps.splice(Number(rm.dataset.i), 1); W.f[field] = String(W.f[field] || "").split(p.marker + "\n").join("").split(p.marker).join("");
  wRender();
});

/* ---------- the client's screenshots into a DevOps description ---------- */
function casePictures() {
  const out = [], seen = new Set();
  ((W.ns && W.ns.messages) || []).forEach((m) => (m.attachments || []).forEach((a) => { if (PIC_EXT.test(a.name) && !seen.has(a.id)) { seen.add(a.id); out.push({ id: a.id, name: a.name, from: m.author || "" }); } }));
  ((W.ns && W.ns.files) || []).forEach((f) => { if (PIC_EXT.test(f.name) && !seen.has(f.id)) { seen.add(f.id); out.push({ id: f.id, name: f.name, from: "case file" }); } });
  return out;
}
function casePicsRow(field) {
  const ps = casePictures(); if (!ps.length) return "";
  return `<div class="picrow"><span class="muted" style="font-size:12.5px">The client's pictures on the case:</span>${ps.map((p) => `<button type="button" class="chip" data-pic-case="${esc(p.id)}" data-pic-to="${field}" data-name="${esc(p.name)}">+ ${esc(p.name)}</button>`).join("")}</div>`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("#wBody [data-pic-case]"); if (!b) return;
  b.disabled = true; b.textContent = "Adding…";
  try {
    const r = await nsAct("file", { fileId: b.dataset.picCase });
    const name = r.name || b.dataset.name, blob = b64ToBlob(r.base64, picMime(name));
    let f; try { f = new File([blob], name, { type: picMime(name) }); } catch (x) { f = blob; f.name = name; }
    picAdd(b.dataset.picTo, f);
  } catch (x) { banner("err", `Couldn't add ${esc(b.dataset.name)}: ${esc(x.message)}`); b.disabled = false; b.textContent = "+ " + b.dataset.name; }
});

/* ---------- maximise the case workspace (handy for long emails) ---------- */
function wMaxApply() { const on = !!store.get("sh.wMax", false); $("work").classList.toggle("wmax", on); document.querySelectorAll("[data-w-max]").forEach((b) => { b.textContent = on ? "Restore size" : "Maximise"; b.setAttribute("aria-pressed", String(on)); }); }
document.addEventListener("click", (e) => { if (!(e.target.closest && e.target.closest("[data-w-max]"))) return; store.set("sh.wMax", !store.get("sh.wMax", false)); wMaxApply(); });
