import mongoose from "mongoose";
export default mongoose.model("File", new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: String,
  url: String,
  publicId: String,
  resourceType: String,
  kind: { type: String, enum: ["image", "video", "document", "text", "other"] },
  source: { type: String, enum: ["upload", "note"], default: "upload" },
  content: String, // only used by typed notes
  mime: String,
  size: Number,
}, { timestamps: true }));
