# FastPrintout — Customer User Guide

Welcome to **FastPrintout** — online document printing, photocopying, binding, pickup, and doorstep delivery in **Tuni, Andhra Pradesh**.

- **Shop Address:** Masahebpeta, Payakaropeta mandalam, Tuni, Andhra Pradesh 531127, Near Hanuman Temple
- **Hours:** Mon – Sun: 8:30 AM – 9:30 PM
- **Phone / Support:** +91 9391273193 | support07@fastprintout.local

---

## 1. Switch Language (English / తెలుగు)
Use the **EN / తెలుగు** toggle in the top navigation bar at any time. Your selected language persists automatically when you refresh or return later.

## 2. Create an Account or Sign In
1. Click **Sign In** (top right) or navigate to `/account`.
2. Sign up with your name, email, and password (or sign in to an existing account).
3. You can browse pricing, preview documents, and run local AI scans first — signing in is required when **saving a delivery address** or **placing an order**.

## 3. Upload & Preview Your Documents
1. Open **Print Now** (`/print`).
2. Drag and drop or select **PDF, JPG, or PNG** files (up to **25 MB** per file). Multiple documents are supported.
3. Inspect each page in the **PDF Preview** panel:
   - Crisp HiDPI rendering at **100% zoom**
   - Zoom in/out, page navigation, and thumbnail strip
   - Select **All pages**, individual pages, or custom ranges like `1-3, 5`
4. Remove or replace any uploaded file before placing your order.

## 4. Configure Printing Options & View Live Price
Choose your preferences and watch the total update immediately:
- **Print Type:** Black & White or Full Colour
- **Paper Size:** A4 (and supported sizes configured by admin)
- **Print Sides:** Single-sided or Double-sided
- **Orientation:** Portrait or Landscape
- **Copies & Binding:** Any number of copies plus optional finishing

Final pricing is always recalculated securely on the backend when your order is created.

## 5. Run the FastPrintout AI Scanner (Optional)
In the **AI Scanner** panel, click to scan your uploaded document **locally in your browser** (no external upload required):
- Extracts readable text via **PDF.js + Tesseract.js OCR**
- Flags possible blank pages, sideways/rotated pages, or low-quality scans as **suggestions**
- Suggests document category (Resume, Hall ticket, Certificate, Assignment, Application form, or General) and print tips
- Optional external Gemini summary is **only** requested if you give explicit consent

You can dismiss suggestions and continue printing at any time.

## 6. Choose Pickup or Doorstep Delivery
Open **Location** (`/location`):
- **Shop Pickup:** View our Masahebpeta, Tuni shop pin, pickup address, and choose an available collection slot.
- **Doorstep Delivery:** Search for an address, click **Use Current Location** (with permission), or drag the blue pin directly on the map. Fill house number, village/town, district, state, PIN code, landmark, and optional delivery instructions. Save to your account.

## 7. Checkout, Order ID & Handover OTP
1. Click **Place Order** to go to `/checkout/<orderId>`.
2. Review the itemized price breakdown and choose an available payment method (Razorpay test mode when configured, or admin-enabled Pay at Shop / Cash on Delivery).
3. After confirmed payment, save your:
   - **Order ID** (e.g., `FP202612270001`)
   - **6-digit Handover OTP** (single-use; valid for **30 minutes** after your order becomes ready for pickup or out for delivery)
4. Click **Download Receipt (PDF)** to save a clean copy of your receipt.

## 8. Track Orders & Handover
- Open **Track Order** (`/track`) to check progress from **Payment Successful** → **Order Accepted** → **Printing in Progress** → **Ready for Collection / Out for Delivery** → **OTP Verified** → **Received by Customer**.
- Keep your **OTP private** — share it **only** with authorized FastPrintout shop or delivery staff when receiving your printed documents. (Public tracking never reveals your OTP.)

## 9. Need Help?
Click the floating **AI Help** button (bottom right) to ask questions in **English or తెలుగు** about pricing, uploads, delivery, order tracking, cancellations, or technical issues.
