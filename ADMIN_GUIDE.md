# FastPrintout — Administrator & Staff Guide

This guide covers daily operations, pricing, security, and handover verification inside `/admin`.

---

## 1. Accessing the Staff Console
1. Navigate to **`/admin`** (or click **Admin** in the top navigation bar while logged out).
2. Sign in with an authorized Supabase Auth email & password whose `public.users.role` is:
   - **`admin`** — Full dashboard access (orders, documents, handover, pricing, shop settings, customers, payments, analytics, audit logs).
   - **`delivery`** — Restricted staff access for verifying assigned doorstep delivery orders via OTP.
3. No hardcoded admin passwords exist in the app. To promote a user, run in **Supabase Dashboard → SQL Editor**:
   ```sql
   update public.users
   set role = 'admin' -- or 'delivery'
   where email = 'staff@example.com';
   ```
4. **Portal View Tip:** Logging in through `/admin` displays only the **Admin** button in the navbar; logging in through `/account` displays your customer name view.

---

## 2. Dashboard Overview & Alerts
- Live KPI cards backed directly by Supabase PostgreSQL: total orders, new/pending, printing, completed, cancelled, today's orders, and revenue.
- Built-in new-order notification badge and optional visual/sound alert settings (deduplicated so the same order does not re-alert).

---

## 3. Managing Orders & Documents
Inside the **Orders** tab:
1. Search by **Order ID** (`FP...`), customer name, or phone; filter by status/date; sort newest or oldest.
2. Open any order to inspect:
   - Uploaded filenames, page counts, copies, print type, paper size, sides, orientation, binding
   - Pickup slot or delivery address with **Open Directions** map link
   - AI scanner warnings (if any)
3. **Preview & Download Documents Securely**:
   - Clicking preview/download generates a **short-lived signed URL** (default 120 seconds) from private Supabase Storage.
   - Public document URLs are never created.
4. **Valid Status Transitions**:
   - `Order Received` → `Order Accepted` → `Printing in Progress` → `Ready for Collection` (pickup) or `Out for Delivery` (delivery) → `Completed` (via OTP handover) or `Cancelled`.
   - Every transition is timestamped in `order_status_history`.
   - Marking an order **Ready for Collection** or **Out for Delivery** starts the **30-minute handover OTP expiry window**.

---

## 4. Order Handover Verification (Order ID + OTP)
Inside the **Handover** tab:
1. Enter the customer's **Order ID** (e.g., `FP202612270001`) and search.
2. Confirm:
   - Payment status is verified
   - Order status is **Ready for Collection** (shop pickup) or **Out for Delivery** (doorstep delivery)
3. Ask the customer for their **6-digit OTP**, enter it, and click **Verify OTP**.
4. Backend checks:
   - **Valid OTP**: Marks OTP consumed, wipes the encrypted copy, records your staff ID and timestamp, updates handover status to **Received by Customer**, and logs the event (without logging the OTP).
   - **Invalid / Expired OTP**: Rejected without changing order status. After **5 wrong attempts**, verification is locked for **15 minutes**.
   - **Role Check**: Delivery staff can only verify doorstep delivery orders.

---

## 5. Pricing & Shop Settings
- **Pricing Tab**: Configure B&W / Colour per-page prices, paper size rates, scanning charge, binding fees, delivery charge, and minimum order amount. All changes save to Supabase and take effect immediately on backend calculations.
- **Shop Settings Tab**: Configure shop name, Masahebpeta/Tuni address, map coordinates, pickup collection slots, delivery availability, document retention hours, and whether offline Pay at Shop / Cash on Delivery options are enabled.

---

## 6. Payments, Refunds & CSV Export
Inside the **Payments** tab:
- View transactions, filter by status (`paid`, `pending`, `failed`, `refunded`), inspect Razorpay references, and record refund status.
- Export transaction reports as **`fastprintout-transactions.csv`** (formula-injection protected).
- Unverified online gateway payments **cannot** be manually marked as paid by admins.

---

## 7. Customers, Analytics & Document Retention
- **Customers Tab**: Search registered accounts, view order history, and disable/restrict accounts when necessary (passwords are never visible).
- **Analytics Tab**: Real database charts for daily orders, status breakdown, revenue trend, B&W vs Colour split, and new vs returning customers with date filters.
- **Retention Cleanup**: Expired documents older than `DOCUMENT_RETENTION_HOURS` are deleted automatically every 6 hours, and authorized admins can manually delete documents when required while retaining order history.

---

## 8. Routine Maintenance Notes
- Review Supabase free-tier database/storage usage monthly so the bucket does not hit limits.
- Keep `ALLOW_LIVE_PAYMENTS=false` until you have tested webhooks and explicitly approved live Razorpay processing.
- Rotate `OTP_ENCRYPTION_SECRET` or API keys immediately if ever suspected compromised.
