import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

const router = Router();
const GMAIL = /^[a-z0-9](\.?[a-z0-9_+-])*@gmail\.com$/i;
const sign = (u) => jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: "7d" });

function check(email = "", password = "") {
  if (!GMAIL.test(email.trim())) return "Use a Gmail address (name@gmail.com).";
  if (password.length < 8) return "Password must be at least 8 characters.";
}

router.post("/register", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const bad = check(email, password);
    if (bad) return res.status(400).json({ error: bad });
    if (await User.findOne({ email: email.toLowerCase().trim() }))
      return res.status(409).json({ error: "An account with this email already exists." });
    const user = await User.create({ email, password: await bcrypt.hash(password, 12) });
    res.status(201).json({ token: sign(user), email: user.email });
  } catch (e) { next(e); }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email = "", password = "" } = req.body;
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !(await bcrypt.compare(password, user.password)))
      return res.status(401).json({ error: "Email or password is incorrect." });
    res.json({ token: sign(user), email: user.email });
  } catch (e) { next(e); }
});

export default router;
