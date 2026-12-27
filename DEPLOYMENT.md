# FastPrintout — Cloud Deployment Guide (GitHub + Render + Supabase)

Follow this checklist to deploy **FastPrintout** safely using free-tier services. No secrets are committed to Git, and **no customer documents are ever stored on Render's local filesystem** (all uploads stream directly from memory to private Supabase Storage).

---

## 1. Environment Variables Checklist

*(Only variables actually read by the FastPrintout codebase are listed. Because we use `@supabase/supabase-js` over HTTPS, `DATABASE_URL` is **not** required on Render.)*

### Backend (`server/.env` & Render Web Service)
| Variable | Required | Description |
| :--- | :---: | :--- |
| `NODE_ENV` | Yes | `production` on Render |
| `CLIENT_ORIGIN` | Yes | Exact Render Static Site URL, e.g. `https://fastprintout-web.onrender.com` (comma-separate multiple origins) |
| `SUPABASE_URL` | Yes | Supabase Project URL (`https://<ref>.supabase.co`) |
| `SUPABASE_ANON_KEY` | Yes | Supabase publishable / anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase **secret / service_role** key (**BACKEND ONLY**) |
| `SUPABASE_STORAGE_BUCKET` | Yes | `quickprint-documents` (must remain **Private**) |
| `SIGNED_URL_EXPIRES_SECONDS` | Optional | Default `120` |
| `DOCUMENT_RETENTION_HOURS` | Optional | Default `72` |
| `OTP_ENCRYPTION_SECRET` | Recommended | Random 32+ char secret for owner-only OTP envelope encryption |
| `GEMINI_API_KEY` | Optional | Google AI Studio free-tier key (FAQ fallback works without it) |
| `GEMINI_MODEL` | Optional | Default `gemini-2.0-flash` |
| `RAZORPAY_KEY_ID` | Optional | Razorpay **test** key (`rzp_test_...`) |
| `RAZORPAY_KEY_SECRET` | Optional | Razorpay **test** secret (**BACKEND ONLY**) |
| `RAZORPAY_WEBHOOK_SECRET` | Optional | Secret configured for `/api/payments/webhook` |
| `ALLOW_LIVE_PAYMENTS` | Optional | Keep `false` until you explicitly approve live payments |

### Frontend (`client/.env` & Render Static Site)
| Variable | Required | Description |
| :--- | :---: | :--- |
| `VITE_API_URL` | Yes (prod) | Your deployed backend URL, e.g. `https://fastprintout-api.onrender.com` (leave blank locally to use Vite proxy) |
| `VITE_SUPABASE_URL` | Optional | Public Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Optional | Public Supabase publishable / anon key |

> **Security Rule:** NEVER place `SUPABASE_SERVICE_ROLE_KEY`, `OTP_ENCRYPTION_SECRET`, `GEMINI_API_KEY`, `RAZORPAY_KEY_SECRET`, or `RAZORPAY_WEBHOOK_SECRET` in `client/.env` or Render Static Site env vars!

---

## 2. Initialize Clean Git Repository & Push to GitHub

> **Important:** Make sure you initialize Git **inside** `xerox shop\` (not your home directory `C:\Users\USER`).

```powershell
cd "c:\Users\USER\OneDrive\Desktop\xerox shop"

# Initialize a clean repo solely for FastPrintout
git init -b main

# Verify .env files are NOT listed below!
git status

git add .
git commit -m "Initial FastPrintout production release"

# Create an EMPTY repository on GitHub (github.com/new), then run:
git remote add origin https://github.com/YOUR_USERNAME/fastprintout.git
git push -u origin main
```

Double-check on GitHub that **`server/.env`** and **`client/.env`** do **not** appear in the repository.

---

## 3. Supabase Production Checklist
1. Open [supabase.com/dashboard](https://supabase.com/dashboard) → **SQL Editor**.
2. Confirm all 6 migrations ran cleanly in order:
   - `001_initial_schema.sql`
   - `002_locations_and_shop.sql`
   - `003_admin_features.sql`
   - `004_payments_and_checkout.sql`
   - `005_otp_handover.sql`
   - `006_grants.sql`
3. **Storage → Buckets**: Confirm `quickprint-documents` is **Private**.
4. **Authentication → URL Configuration**:
   - **Site URL**: `https://fastprintout-web.onrender.com`
   - **Redirect URLs**: `https://fastprintout-web.onrender.com/**`
5. **Authentication → Providers → Email**: Confirm enabled.
6. Promote your admin account (`role = 'admin'`) and optional delivery staff (`role = 'delivery'`) in `public.users`.

---

## 4. Deploy on Render (Blueprint or Manual)

### Option A: One-Click Blueprint (`render.yaml`)
1. Go to [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint**.
2. Connect your GitHub `fastprintout` repository.
3. Render reads [`render.yaml`](render.yaml) and creates both:
   - **`fastprintout-api`** (Node Web Service)
   - **`fastprintout-web`** (Static Site with SPA rewrite)
4. Fill the prompted environment variables (`sync: false`) in Render Dashboard.
5. After the first deploy finishes:
   - Copy the backend URL into `fastprintout-web` → `VITE_API_URL` and trigger a manual redeploy.
   - Copy the frontend URL into `fastprintout-api` → `CLIENT_ORIGIN`.

### Option B: Manual Setup
**Backend Web Service**
- Root Directory: `server`
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/api/health`

**Frontend Static Site**
- Root Directory: `client`
- Build Command: `npm install && npm run build`
- Publish Directory: `dist`
- Redirects/Rewrites: Source `/*` → Destination `/index.html` → Action `Rewrite` (also backed up by `client/public/_redirects`)

---

## 5. Razorpay Test-Mode Webhook (When Ready)
1. In **Razorpay Dashboard (Test Mode) → Settings → Webhooks**, add:
   - **Webhook URL**: `https://fastprintout-api.onrender.com/api/payments/webhook`
   - **Secret**: Same value as `RAZORPAY_WEBHOOK_SECRET` in Render
   - **Events**: `payment.captured`, `payment.failed`, `refund.processed`

---

## 6. Post-Deployment Verification Checklist
1. `https://<api-url>/api/health` → `ok: true`
2. `https://<api-url>/api/ready` → `supabaseConfigured: true`
3. Open `https://<web-url>` → Homepage loads over HTTPS with `Fp` logo & blue theme.
4. Refresh `/print`, `/location`, `/track`, `/account`, `/admin` directly (verifies SPA rewrite works).
5. Switch **EN / తెలుగు** and refresh (verifies persistence).
6. Sign in/up as customer, upload a PDF & JPG, verify crisp 100% zoom preview, run local OCR scan.
7. Pick a location near Tuni, save address, place an order, verify row appears in Supabase `print_orders` & private file appears in `quickprint-documents`.
8. Sign in at `/admin` with admin account, verify order appears, update status to **Ready**, and test **Order Handover Verification**.
9. Confirm non-admin customer account cannot access `/admin`.
10. Download PDF receipt and verify mobile layout (`375px`).

---

## 7. Free-Tier Limitations (Good to Know)
- **Render Free Web Service** spins down after ~15 minutes of inactivity; the first request after sleep may take ~30–60 seconds to wake up.
- **Render Free Tier** has limited RAM/CPU — large OCR work already runs in the customer's browser via `tesseract.js` to keep backend memory low.
- **Supabase Free Tier** includes storage, database size, and bandwidth quotas and may pause after extended inactivity (unpause from Supabase Dashboard).
- **Google Gemini Free Tier** has RPM/daily quotas; FastPrintout automatically falls back to its built-in bilingual FAQ engine when exhausted.
- **Razorpay** charges transaction fees once live payments are enabled (keep `ALLOW_LIVE_PAYMENTS=false` during testing).
- **Custom domains** may require purchasing a domain name separately.

---

## 8. Troubleshooting
- **`CORS` error**: Ensure `CLIENT_ORIGIN` on Render backend matches the exact frontend URL (including `https://`, no trailing slash).
- **`permission denied for table ...`**: Re-run `supabase/migrations/006_grants.sql` in Supabase SQL Editor.
- **404 on refreshing `/print` or `/admin`**: Confirm Render Static Site rewrite rule `/* -> /index.html` is active.
- **Password reset redirects to localhost**: Update **Supabase → Authentication → URL Configuration → Site URL** to your Render frontend URL.
- **Updating & Redeploying**: Push new commits to GitHub `main` — Render auto-deploys both services automatically!
