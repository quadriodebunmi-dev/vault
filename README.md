# Vault

Minimal personal file storage. Express + MongoDB + Cloudinary backend, React (Vite) frontend. Sign up with a Gmail address and password.

## Setup
1. `cd server && cp .env.example .env` and fill in MongoDB + Cloudinary values. `npm install && npm run dev` (port 5000)
2. `cd client && npm install && npm run dev` (port 5173, proxies `/api` to the server)

Note: if PDFs/docs return 401 when opened, enable "PDF and ZIP files delivery" in Cloudinary Settings > Security.

## Uploads
Files go from the browser straight to Cloudinary (signed upload, with a progress percentage), then the file record is saved to MongoDB. File bytes never pass through the Express server, so Vercel body limits do not apply. Cloudinary plan limits still apply (free plan: 10 MB per image/raw file, 100 MB per video).
