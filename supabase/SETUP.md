# QuickPrint — Supabase & Backend Setup Guide

This guide connects QuickPrint's Node.js + Express backend (`server/`) and React frontend (`client/`) to **Supabase PostgreSQL**, **Supabase Authentication**, and **private Supabase Storage** (`quickprint-documents`).

> **Why `@supabase/supabase-js` instead of Prisma?**
> Render's free tier runs serverless-style restarts where direct PostgreSQL connections and Prisma binary engines can hit pooler/memory limits. `@supabase/supabase-js` talks cleanly over HTTPS with Supabase's managed connection pooler, full Row Level Security (RLS), and native private Storage signed URLs — zero extra paid dependencies.

---

## 1. Create a Free Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a new free project.
2. Open **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **anon public key** (`SUPABASE_ANON_KEY`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`) — **backend ONLY, never put this in `client/.env`!**

## 2. Run the Database Migration
1. In the Supabase dashboard, open **SQL Editor**.
2. Paste the entire contents of `supabase/migrations/001_initial_schema.sql`.
3. Click **Run**.
4. Verify in **Table Editor** that these tables exist with RLS enabled:
   - `users`
   - `print_orders`
   - `print_files`
   - `addresses`
   - `payments`
   - `pricing` (seeded with sample rates)
   - `service_fees` (seeded with binding & delivery fees)
5. Verify in **Storage** that the bucket **`quickprint-documents`** exists and is set to **Private** (`public = false`).

## 3. Configure Environment Files
Copy the example templates (do NOT commit real `.env` files):

```powershell
copy server\.env.example server\.env
copy client\.env.example client\.env
```

Fill `server/.env` with your Supabase keys. Keep `client/.env`'s `VITE_API_URL` empty for local development so Vite proxies `/api` to `http://localhost:5000`.

## 4. Create Your First Admin Account
1. Register normally on QuickPrint (`/account`).
2. In Supabase **SQL Editor**, promote your user to `admin`:

```sql
update public.users
set role = 'admin'
where email = 'your-admin-email@example.com';
```

3. Sign in at `/admin` with that email & password to manage orders, statuses, analytics, and live pricing rates!

## 5. Run Locally (Two Terminals)
Terminal 1 — Backend API:
```powershell
cd server
npm.cmd install
npm.cmd run dev
```
Check `http://localhost:5000/api/health` → should return `"supabaseConfigured": true`.

Terminal 2 — Frontend App:
```powershell
cd client
npm.cmd install
npm.cmd run dev
```
Open `http://localhost:5173`.

## 6. Security Notes
- Uploaded customer documents are streamed from memory (`multer.memoryStorage()`) straight to private Supabase Storage. **No files touch Render's local filesystem.**
- File magic bytes (`%PDF-`, `JPEG`, `PNG`) are verified on the server.
- Download URLs are short-lived signed URLs (`120s` default) accessible only to the file owner or an admin.
- Order totals are always calculated on the server from `public.pricing` & `public.service_fees`.
- Expired files (`expires_at`) are automatically purged every 6 hours by `server/src/utils/retention.js`.
