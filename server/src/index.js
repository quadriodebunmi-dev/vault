import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import auth from "./routes/auth.js";
import files from "./routes/files.js";

const app = express();
app.set("trust proxy", 1); // behind Vercel's proxy, so rate limiting sees real client IPs
app.use(cors({ origin: process.env.CLIENT_ORIGIN }));
app.use(express.json({ limit: "1mb" }));

// Serverless-friendly: reuse one MongoDB connection across invocations.
let connection;
const connect = () => (connection ??= mongoose.connect(process.env.MONGO_URI).catch((e) => { connection = undefined; throw e; }));
app.use(async (_req, _res, next) => { try { await connect(); next(); } catch (e) { next(e); } });

app.get("/", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, max: 50 }), auth);
app.use("/api/files", files);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || "Server error" });
});

// Vercel runs the exported app itself; only listen when running locally.
if (!process.env.VERCEL) app.listen(process.env.PORT || 5000, () => console.log("Server running"));

export default app;
