import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import auth from './routes/auth.js';
import files from './routes/files.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN }));
app.use(express.json({ limit: "1mb" }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 50 }), auth);
app.use('/api/files', files);
app.use((err, _req, res, _next) => {
  console.error(err);
  const msg = err.code === 'LIMIT_FILE_SIZE' ? 'File is larger than 100 MB.' : err.message || 'Server error';
  res.status(err.status || 500).json({ error: msg });
});

await mongoose.connect(process.env.MONGO_URI);
app.listen(process.env.PORT || 5000, () => console.log('Server running'));
