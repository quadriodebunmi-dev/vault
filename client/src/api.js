// In production set VITE_API_URL (e.g. https://your-server.vercel.app/api). In dev it falls back to the Vite proxy.
export const API_URL = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");

export const session = {
  get: () => JSON.parse(localStorage.getItem("vault") || "null"),
  set: (s) => localStorage.setItem("vault", JSON.stringify(s)),
  clear: () => localStorage.removeItem("vault"),
};

export async function api(path, opts = {}) {
  const s = session.get();
  const isForm = opts.body instanceof FormData;
  const headers = { ...(opts.body && !isForm ? { "Content-Type": "application/json" } : {}), ...(s ? { Authorization: `Bearer ${s.token}` } : {}) };
  const res = await fetch(`${API_URL}${path}`, { ...opts, headers, body: opts.body && !isForm ? JSON.stringify(opts.body) : opts.body });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && s) { session.clear(); location.reload(); }
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

const MAX = 100 * 1024 * 1024;
const resourceType = (mime = "") => (mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : "raw");

// Uploads straight to Cloudinary (reporting 0-100), then saves the record to our database.
export async function uploadFile(file, onProgress) {
  if (file.size > MAX) throw new Error(`${file.name} is larger than 100 MB.`);
  const sig = await api("/files/signature");
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sig.apiKey);
  form.append("timestamp", sig.timestamp);
  form.append("folder", sig.folder);
  form.append("signature", sig.signature);

  const cloud = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${sig.cloudName}/${resourceType(file.type)}/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    xhr.onload = () => {
      const data = JSON.parse(xhr.responseText || "{}");
      xhr.status < 300 ? resolve(data) : reject(new Error(data.error?.message || `Upload of ${file.name} failed.`));
    };
    xhr.onerror = () => reject(new Error(`Network error while uploading ${file.name}.`));
    xhr.send(form);
  });

  const saved = await api("/files", {
    method: "POST",
    body: { name: file.name, url: cloud.secure_url, publicId: cloud.public_id, mime: file.type, size: file.size },
  });
  onProgress(100);
  return saved;
}

// ---- downloads ----
export function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const fname = (f) => (f.source === "note" ? `${f.name.replace(/[\\/:*?"<>|]/g, "_")}.txt` : f.name);
async function fileBlob(f) {
  if (f.source === "note") return new Blob([f.content || ""], { type: "text/plain" });
  const r = await fetch(f.url);
  if (!r.ok) throw new Error(`Could not download ${f.name}.`);
  return r.blob();
}
// Cloudinary's fl_attachment flag makes it answer with "download this" instead of "show this",
// so the browser saves the file and stays on the page.
function attachmentUrl(f) {
  const base = f.name.replace(/\.[^.]*$/, "").replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 80) || "file";
  return f.url.replace("/upload/", `/upload/fl_attachment:${base}/`);
}
function clickLink(href) {
  const a = document.createElement("a");
  a.href = href;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
export async function downloadFile(f) {
  if (f.source === "note") return saveBlob(await fileBlob(f), fname(f));
  if (f.kind === "image" || f.kind === "video") return clickLink(attachmentUrl(f));
  try { saveBlob(await fileBlob(f), fname(f)); } catch { clickLink(attachmentUrl(f)); }
}
export async function downloadAll(files, label, onProgress) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const used = new Set();
  for (let i = 0; i < files.length; i++) {
    let n = fname(files[i]);
    while (used.has(n)) n = `(${i + 1}) ${n}`;
    used.add(n);
    zip.file(n, await fileBlob(files[i]));
    onProgress(Math.round(((i + 1) / files.length) * 100));
  }
  saveBlob(await zip.generateAsync({ type: "blob" }), `vault-${label}.zip`);
}
