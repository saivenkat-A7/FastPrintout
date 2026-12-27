# FastPrintout — AI-Powered Online Document Printing Platform

Modern, mobile-first, bilingual (**English & తెలుగు**) online document printing platform built with **React + Vite + Tailwind CSS**, **Node.js + Express**, **Supabase PostgreSQL / Auth / Private Storage**, **PDF.js**, **Tesseract.js OCR**, **Leaflet + OpenStreetMap**, **Framer Motion**, and optional **Gemini AI** & **Razorpay (Test Mode)**.

**Shop & Support:** Masahebpeta, Payakaropeta mandalam, Tuni, Andhra Pradesh 531127, Near Hanuman Temple  
**Hours:** Mon – Sun: 8:30 AM – 9:30 PM  
**Phone:** +91 9391273193  
**Email:** support07@fastprintout.local

---

## Key Features
- **Multi-File Upload & Validation**: Drag-and-drop PDF, JPG, and PNG (max 25 MB), server magic-byte verification, progress bars, remove & replace.
- **Crisp PDF Preview & Configuration**: PDF.js HiDPI preview at 100% zoom, page navigation, thumbnails, range selection (`1-3, 5`), zoom, B&W/Colour, A4/A3/Legal, Single/Double-sided, Portrait/Landscape, copies & binding.
- **Live Server-Authoritative Pricing**: Configurable admin rates stored in Supabase PostgreSQL. Never trusts browser-supplied totals.
- **FastPrintout AI Scanner**: Local-first PDF.js + Tesseract.js OCR (blank page, contrast/blur, orientation detection, document categorization, printing recommendations) with optional consent-gated Gemini summary enhancement.
- **Bilingual AI Assistant**: Floating chat widget with backend Gemini integration, live FAQ fallback, and secure owner-verified order tracking.
- **Interactive Maps (Tuni Default)**: Leaflet + OpenStreetMap + debounced/cached Nominatim search, GPS locate, draggable marker, pickup collection slots, and doorstep delivery distance pricing.
- **Secure Admin & Delivery Staff Console**: Role-verified Supabase Auth, KPI overview, new-order alerts, order status history, private signed document downloads, retention purge, pricing editor, customer management, analytics charts, payments CSV export, and audit logs.
- **Checkout, PDF Receipts & Order ID + OTP Handover**: Razorpay test-mode architecture (HMAC-SHA256 verified checkout & webhooks), downloadable PDF receipts (`jspdf`), atomic `FPYYYYMMDDXXXX` Order IDs, and single-use 6-digit CSPRNG OTP handover verification (salted `scrypt` hash, 5-attempt lockout, 30-min expiry after ready).

---

## Repository Structure
```text
├── client/                  # React + Vite + Tailwind CSS frontend
│   ├── public/              # Favicon (Fp logo) & Render SPA _redirects
│   ├── src/
│   └── .env.example
├── server/                  # Node.js + Express backend API
│   ├── src/
│   ├── tests/               # 28 unit & Supertest integration tests
│   └── .env.example
├── supabase/
│   ├── migrations/          # 001 through 006 SQL migrations (run in order)
│   └── SETUP.md
├── render.yaml              # Render Blueprint (API Web Service + Static Site)
├── DEPLOYMENT.md            # Step-by-step GitHub, Render & Supabase guide
└── .gitignore
```

---

## Quick Local Setup

### 1. Supabase Database Migrations
Run these files **in exact order** inside **Supabase Dashboard → SQL Editor**:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_locations_and_shop.sql`
3. `supabase/migrations/003_admin_features.sql`
4. `supabase/migrations/004_payments_and_checkout.sql`
5. `supabase/migrations/005_otp_handover.sql`
6. `supabase/migrations/006_grants.sql`

### 2. Environment Variables
```powershell
copy server\.env.example server\.env
copy client\.env.example client\.env
```
Fill your Supabase keys in `server/.env` (never commit `.env` files!).

### 3. Run Locally
```powershell
# Terminal 1 — Backend API (http://localhost:5000)
cd server
npm install
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd client
npm install
npm run dev
```
*(On Windows PowerShell with restricted script policies, use `npm.cmd` instead of `npm`.)*

### 4. Tests & Production Build
```powershell
cd server && npm test
cd client && npm run lint && npm run build
```

## Documentation
- **[DEPLOYMENT.md](DEPLOYMENT.md)** — GitHub, Render, and Supabase deployment checklist & free-tier limitations
- **[SECURITY.md](SECURITY.md)** — Auth, RLS, private storage, OTP handover, AI privacy, and secret management
- **[USER_GUIDE.md](USER_GUIDE.md)** — Customer guide for uploading, scanning, ordering, tracking, and OTP pickup
- **[ADMIN_GUIDE.md](ADMIN_GUIDE.md)** — Staff guide for managing orders, pricing, payments, retention, and OTP verification
