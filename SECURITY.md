# FastPrintout — Security Architecture & Policy

This document describes the security controls implemented across **FastPrintout** (`client/`, `server/`, and `supabase/`).

## 1. Authentication & Authorization
- **Supabase Auth**: Passwords are never stored in application tables or plaintext. Sessions use signed JWT Bearer tokens verified on every protected API call via `supabase.auth.getUser(token)`.
- **Fail-Closed Role Enforcement**:
  - `requireAuth`: Authenticated customer (`public.users` record checked; disabled accounts rejected with `403`).
  - `requireStaff`: Restricted strictly to `role IN ('admin', 'delivery')`.
  - `requireAdmin`: Restricted strictly to `role = 'admin'`.
- **No Self-Elevation**: Customers cannot modify their own `role` column via profile APIs or Supabase RLS.
- **No Hardcoded Passwords**: Staff sign-in requires a real Supabase Auth account promoted in `public.users`.

## 2. Database Security (Supabase PostgreSQL)
- **Row Level Security (RLS)** is enabled across customer, order, file, address, payment, pricing, handover, and audit tables.
- **Explicit Least-Privilege Grants** (`supabase/migrations/006_grants.sql`) ensure `service_role`, `authenticated`, and `anon` only have intended privileges.
- **Server-Authoritative Pricing**: Totals are always recomputed on the backend from Supabase `pricing` and `service_fees` tables. Browser-supplied prices are never trusted.
- **Audit Logging**: Sensitive admin actions (status updates, pricing changes, refunds, document deletions) are recorded in `admin_audit_logs`.

## 3. Private Document Storage & Retention
- **Private Bucket**: Uploaded documents live in the **private** Supabase Storage bucket (`quickprint-documents`). Public URLs are never exposed.
- **No Local Disk Storage**: Express uses `multer.memoryStorage()` only — no customer file is ever written to Render's local filesystem.
- **Strict File Validation**:
  - Allowed formats: **PDF, JPG, PNG** (max **25 MB** per file, 1 file per upload request).
  - **Magic-byte verification** (`%PDF-`, `FF D8 FF`, `89 50 4E 47`) rejects spoofed extensions and disguised executables.
  - Empty (0-byte) files are rejected.
- **Short-Lived Signed URLs**: Default expiry **120 seconds** (`SIGNED_URL_EXPIRES_SECONDS`, clamped 30–900s). Only the document owner or authorized staff can request a signed URL.
- **Automated Retention Cleanup**: Documents past `DOCUMENT_RETENTION_HOURS` (default `72` hours) are purged automatically on a 6-hour interval, with manual purge available to admins.

## 4. Order ID + OTP Handover Security
- **Order ID Format**: Atomic `FPYYYYMMDDXXXX` generated in PostgreSQL (`generate_fp_order_number`).
- **CSPRNG OTP**: 6-digit OTP generated with Node's `crypto.randomInt`.
- **No Plaintext Storage**: Only a salted **`scrypt`** hash (`otp_hash`) is stored for verification; comparisons use `crypto.timingSafeEqual`.
- **Owner-Only Retrieval**: An encrypted envelope (`AES-256-GCM` using `OTP_ENCRYPTION_SECRET`) allows the authenticated order owner to view their OTP before handover and is **wiped to `NULL`** immediately upon consumption.
- **Abuse Controls**: Single-use consumption, **5 incorrect attempts** triggers a **15-minute lockout**, and **30-minute expiry** starts once the order is ready for pickup or out for delivery.
- **Public Tracking Privacy**: OTP values are **never** exposed through public tracking endpoints or audit logs.

## 5. Payments & Webhooks
- **Razorpay Test Mode Only**: Live keys (`rzp_live_...`) are blocked unless `ALLOW_LIVE_PAYMENTS=true` is explicitly set.
- **HMAC-SHA256 Verification**: Both client payment callbacks and webhooks (`/api/payments/webhook` using raw request body) verify HMAC signatures before updating payment status.
- **Idempotency**: Duplicate payment confirmations and duplicate webhook events are safely ignored.
- **No Card Data**: Card numbers, CVVs, and UPI PINs never touch FastPrintout servers.

## 6. AI Privacy & Safety
- **Local-First OCR**: PDF.js inspection and Tesseract.js OCR execute locally in the customer's browser.
- **Explicit Consent**: Document text is never sent to external Gemini APIs without explicit customer consent.
- **Prompt & PII Hygiene**: Secrets, passwords, and payment details are never forwarded to AI models; backend Gemini calls fall back cleanly to the built-in bilingual FAQ engine when unavailable or rate-limited.

## 7. Web, API & Export Hardening
- **Security Headers**: `helmet()` enabled globally.
- **Strict CORS**: Allowed origins come from `CLIENT_ORIGIN`. Wildcard `*` origins are rejected when `NODE_ENV=production`.
- **Rate Limiting**: Dedicated limiters for general API (`300/15m`), auth (`25/15m`), uploads (`40/15m`), orders (`30/15m`), and AI (`30/15m`).
- **CSV Formula Neutralization**: Admin payment CSV exports neutralize leading `=`, `+`, `-`, `@`, tab, and carriage-return characters.
- **Safe Error Handling**: Stack traces, secrets, and internal DB errors are never exposed to production clients.
- **Search Engine Privacy**: `robots.txt` and dynamic `<meta name="robots" content="noindex, nofollow">` exclude `/admin`, `/account`, `/checkout/*`, and `/api/`.

## 8. Secret Management Checklist
Never place these variables in `client/.env`, GitHub commits, or browser code:
- `SUPABASE_SERVICE_ROLE_KEY`
- `OTP_ENCRYPTION_SECRET`
- `GEMINI_API_KEY`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`

## 9. Reporting a Security Issue
Please report suspected vulnerabilities privately to **support07@fastprintout.local** or **+91 9391273193** before disclosing publicly.
