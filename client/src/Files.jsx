import { useEffect, useRef, useState, useCallback } from "react";
import { api, uploadFile, downloadFile, downloadAll } from "./api.js";

const SECTIONS = [["image", "Images"], ["video", "Videos"], ["document", "Documents"], ["text", "Text"], ["other", "Other"]];
const TABS = [["", "All"], ...SECTIONS];
const size = (b = 0) => (b < 1024 ** 2 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 ** 2).toFixed(1)} MB`);
const ext = (n) => (n.includes(".") ? n.split(".").pop().slice(0, 4) : "file");

export default function Files({ email, onSignOut }) {
  const [files, setFiles] = useState([]);
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState([]);
  const [zipping, setZipping] = useState({});
  const [editing, setEditing] = useState(null); // { _id?, title, content, saved }
  const [saving, setSaving] = useState(false);
  const input = useRef();

  const load = useCallback(async () => {
    try { setFiles(await api(`/files?kind=${kind}&q=${encodeURIComponent(q)}`)); } catch (e) { setError(e.message); }
  }, [kind, q]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  async function upload(list) {
    const picked = [...list];
    if (!picked.length) return;
    setBusy(true); setError("");
    setProgress(picked.map((f) => ({ name: f.name, pct: 0 })));
    const failed = [];
    for (let i = 0; i < picked.length; i++) {
      try {
        await uploadFile(picked[i], (pct) => setProgress((p) => p.map((x, j) => (j === i ? { ...x, pct } : x))));
      } catch (e) { failed.push(e.message); }
    }
    if (failed.length) setError(failed.join(" "));
    setProgress([]); setBusy(false);
    await load();
  }

  async function remove(f) {
    if (!confirm(`Delete "${f.name}"? This cannot be undone.`)) return;
    try { await api(`/files/${f._id}`, { method: "DELETE" }); setFiles((x) => x.filter((i) => i._id !== f._id)); } catch (e) { setError(e.message); }
  }

  async function zipSection(key, label, items) {
    setError(""); setZipping((z) => ({ ...z, [key]: 0 }));
    try { await downloadAll(items, label.toLowerCase(), (pct) => setZipping((z) => ({ ...z, [key]: pct }))); }
    catch (e) { setError(e.message); }
    setZipping((z) => { const n = { ...z }; delete n[key]; return n; });
  }

  const dirty = editing && (editing.title !== editing.saved.title || editing.content !== editing.saved.content);
  const openNote = (n) => {
    const v = { title: n?.name || "", content: n?.content || "" };
    setEditing({ _id: n?._id, ...v, saved: v });
  };
  const closeNote = () => { if (!dirty || confirm("Discard your unsaved changes?")) setEditing(null); };

  async function saveNote(e) {
    e?.preventDefault();
    setSaving(true); setError("");
    try {
      const body = { title: editing.title, content: editing.content };
      const note = editing._id
        ? await api(`/files/notes/${editing._id}`, { method: "PUT", body })
        : await api("/files/notes", { method: "POST", body });
      const v = { title: note.name, content: note.content };
      setEditing({ _id: note._id, ...v, saved: v });
      await load();
    } catch (err) { setError(err.message); }
    setSaving(false);
  }

  return (
    <main className="app" onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={(e) => e.currentTarget === e.target && setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}>
      <header>
        <h1>Vault</h1>
        <span className="muted">{email}</span>
        <button className="link" onClick={onSignOut}>Sign out</button>
      </header>

      <div className={`drop ${drag ? "on" : ""}`}>
        <p>{busy ? "Uploading, keep this tab open…" : "Drop files here"}</p>
        <button className="primary" disabled={busy} onClick={() => input.current.click()}>Choose files</button>
        <button className="secondary" onClick={() => openNote()}>New note</button>
        <input ref={input} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
        <span className="muted">Up to 100 MB each</span>
      </div>

      {progress.length > 0 && (
        <ul className="progress" aria-live="polite">
          {progress.map((p, i) => (
            <li key={i}>
              <span className="name">{p.name}</span>
              <div className="track"><div style={{ width: `${p.pct}%` }} /></div>
              <span className="pct">{p.pct}%</span>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      <div className="bar">
        <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={kind === k ? "active" : ""} onClick={() => setKind(k)}>{l}</button>)}</div>
        <input type="search" placeholder="Search files" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search files" />
      </div>

      {files.length === 0 && <p className="empty muted">{q || kind ? "No files match." : "Nothing here yet. Upload a file or write a note."}</p>}

      {SECTIONS.map(([key, label]) => {
        const items = files.filter((f) => f.kind === key);
        if (!items.length) return null;
        const z = zipping[key];
        return (
          <section key={key}>
            <div className="section-head">
              <h2>{label} <span className="muted">{items.length}</span></h2>
              <button className="link" disabled={z !== undefined} onClick={() => zipSection(key, label, items)}>
                {z !== undefined ? `Preparing ${z}%` : "Download all"}
              </button>
            </div>
            <ul className="grid">
              {items.map((f) => (
                <li key={f._id}>
                  {f.source === "note" ? (
                    <button className="thumb note" onClick={() => openNote(f)} aria-label={`Edit ${f.name}`}>{(f.content || "").slice(0, 140) || "Empty note"}</button>
                  ) : (
                    <a className="thumb" href={f.url} target="_blank" rel="noreferrer" aria-label={`Open ${f.name}`}>
                      {f.kind === "image" ? <img src={f.url} alt="" loading="lazy" /> : <span>{ext(f.name)}</span>}
                    </a>
                  )}
                  <div className="meta">
                    <strong title={f.name}>{f.name}</strong>
                    <span className="muted">{size(f.size)} · {new Date(f.updatedAt || f.createdAt).toLocaleDateString()}</span>
                  </div>
                  <div className="actions">
                    <button className="link" onClick={() => downloadFile(f)}>Download</button>
                    {f.source === "note" && <button className="link" onClick={() => openNote(f)}>Edit</button>}
                    <button className="link danger" onClick={() => remove(f)}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {editing && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && closeNote()}>
          <form className="editor" onSubmit={saveNote}
            onKeyDown={(e) => { if (e.key === "Escape") closeNote(); if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") saveNote(e); }}>
            <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Title" maxLength={120} aria-label="Note title" />
            <textarea autoFocus value={editing.content} onChange={(e) => setEditing({ ...editing, content: e.target.value })} placeholder="Start typing…" aria-label="Note text" />
            <div className="editor-actions">
              <span className="muted">{saving ? "Saving…" : dirty ? "Unsaved changes" : editing._id ? "Saved" : ""}</span>
              <button type="button" className="secondary" onClick={closeNote}>{dirty ? "Cancel" : "Close"}</button>
              <button className="primary" disabled={saving || !dirty}>Save</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
