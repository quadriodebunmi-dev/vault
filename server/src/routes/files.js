import { Router } from "express";
import cloudinary from "../cloudinary.js";
import File from "../models/File.js";
import requireAuth from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

const DOCS = /pdf|msword|officedocument|presentation|spreadsheet|opendocument|rtf|epub/;
function kindOf(mime = "") {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("text/") || mime === "application/json") return "text";
  if (DOCS.test(mime)) return "document";
  return "other";
}
const typeOf = (kind) => (kind === "image" || kind === "video" ? kind : "raw");

router.get("/", async (req, res, next) => {
  try {
    const q = { user: req.userId };
    if (req.query.kind) q.kind = String(req.query.kind);
    if (req.query.q) q.name = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    res.json(await File.find(q).sort("-createdAt"));
  } catch (e) { next(e); }
});

// Step 1: the browser asks for a signed ticket, then uploads straight to Cloudinary.
router.get("/signature", (req, res) => {
  const timestamp = Math.round(Date.now() / 1000);
  const folder = `vault/${req.userId}`;
  const signature = cloudinary.utils.api_sign_request({ folder, timestamp }, process.env.CLOUDINARY_API_SECRET);
  res.json({ signature, timestamp, folder, apiKey: process.env.CLOUDINARY_API_KEY, cloudName: process.env.CLOUDINARY_CLOUD_NAME });
});

// Step 2: after Cloudinary confirms the upload, the browser saves the metadata here.
router.post("/", async (req, res, next) => {
  try {
    const { name, url, publicId, mime, size } = req.body;
    const kind = kindOf(mime);
    const resourceType = typeOf(kind);
    const okUrl = typeof url === "string" && url.startsWith(`https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload/`);
    if (!name || !okUrl || typeof publicId !== "string" || !publicId.startsWith(`vault/${req.userId}/`))
      return res.status(400).json({ error: "Invalid upload details." });
    res.status(201).json(await File.create({ user: req.userId, name, url, publicId, resourceType, kind, mime, size }));
  } catch (e) { next(e); }
});

// Typed notes live in the database (no Cloudinary involved) so they stay editable.
const cleanNote = (b = {}) => {
  const content = typeof b.content === "string" ? b.content : "";
  const title = (typeof b.title === "string" ? b.title.trim() : "").slice(0, 120) || "Untitled note";
  return { name: title, content, size: Buffer.byteLength(content) };
};

router.post("/notes", async (req, res, next) => {
  try {
    const n = cleanNote(req.body);
    if (n.content.length > 200000) return res.status(400).json({ error: "Notes are limited to 200,000 characters." });
    res.status(201).json(await File.create({ ...n, user: req.userId, source: "note", kind: "text", mime: "text/plain" }));
  } catch (e) { next(e); }
});

router.put("/notes/:id", async (req, res, next) => {
  try {
    const n = cleanNote(req.body);
    if (n.content.length > 200000) return res.status(400).json({ error: "Notes are limited to 200,000 characters." });
    const note = await File.findOneAndUpdate({ _id: req.params.id, user: req.userId, source: "note" }, n, { new: true });
    if (!note) return res.status(404).json({ error: "Note not found." });
    res.json(note);
  } catch (e) { next(e); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const file = await File.findOne({ _id: req.params.id, user: req.userId });
    if (!file) return res.status(404).json({ error: "File not found." });
    if (file.source !== "note") await cloudinary.uploader.destroy(file.publicId, { resource_type: file.resourceType });
    await file.deleteOne();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
