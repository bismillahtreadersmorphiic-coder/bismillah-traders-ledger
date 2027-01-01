# Bismillah Ledger — Business Udhaar Ledger, `.img` Photo-Billing & Customer Portal

A unified React + TypeScript + Vite + Tailwind CSS full-stack web application supporting two distinct runtime surfaces from one codebase:

1. **Admin-Only Website** (Windows 11 / desktop & mobile browsers):
   - Fresh Admin login required on every browser session / tab visit (session token kept strictly in JS memory).
   - Never exposes a public Customer Portal or an "Admin Login" button on public screens.
   - Visitors without Admin credentials see the **Admin Portal Only — Customers use the Android APK** gate with the direct APK download link, sideloading guidance (*"Android warning aaye to More details -> Install anyway"*), and 1-tap Call/WhatsApp links for `8899203177` and `9086116055`.
2. **Customer APK / Mobile Surface** (`?surface=apk`, `/apk`, or Capacitor native Android build):
   - Protected by a 4-digit PIN/Passcode lock on entry (default first-run PIN: `1234`, changeable in APK settings).
   - Low-literacy friendly **Mera Hisaab** portal with offline cached read-only view, bilingual `EN | اردو` RTL support, `.img` receipt viewer, payment screenshot upload, Sunday 1–5 star review + voice note recorder, and 24/7 AI Complaint Bot.
   - Supports account-ownership-checked `/bill/[billId]` deep links.

## Shop Defaults & Reference Demo Credentials (Documentation Only)

- **Primary Shop Phone (WhatsApp enquiry & call):** `8899203177`
- **Secondary Owner Report Phone (Evening summary & escalation):** `9086116055`
- **Bank Defaults:** `J&K Bank` | Account: `0256010100002634` | IFSC: `JAKA0QAMMAR`
- **Scanner Vault Lock Key:** `ACTIVE_FIXED_SCANNER`
- **Demo Admin Credentials** *(configure `ADMIN_ID` / `ADMIN_PASSWORD` in server secrets for production; never displayed in UI)*:
  - Admin ID: `admin`
  - Admin Password: `admin123`
- **Initial Ledger Data:** Clean fresh start — no pre-seeded demo customers, bills, proofs, reviews, complaints, or supplier records.
- **APK 4-Digit Entry PIN (Default):** `1234`

## Hard Exclusions (By Design)
- No GST, tax slabs, CGST/SGST/IGST, HSN codes, or tax invoices.
- No Return, Exchange, or Credit-Note workflow (only **Delete Item**, which prepares an updated `.img` WhatsApp share).
- No Inventory/Stock deduction linked to sales ("Maal Aaya" is strictly isolated).
- No Interest, penalty, compounding, or late-fee calculator.
- No SMS OTP or WhatsApp OTP verification.
- No A4 PDF exports for customers (every bill, update, reminder, wish, VIP card, and evening summary is a crisp `.img` PNG/JPG asset).

## Optional On-Demand AI Modules (Server-Side)
Automatically skipped/disabled when **Low-End Fast Mode** is enabled:
1. **Sort, score & decide (`gemini-decision-2`):** Triage recommendations in Pending Approvals, Proof Vault, and Complaints via `/api/ai/triage` (Admin retains final decision authority).
2. **Live translation (`gemini-4-live-translate` + `gemini-helium`):** Real-time speech-to-speech WebSocket bridge at `/ws/translate` and conversational EN | اردو text translation preserving `0-9` digits.
3. **Text-to-speech (`gemini-3.8-flash-lite-tts`):** On-demand `"Listen / سنیں"` WAV playback in the Customer APK via `/api/ai/tts`.
4. **Gemini intelligence (`gemini-helium`):** Read-only background digests and duplicate-bill checks via `/api/ai/intelligence` (never modifies manual math or carried-forward totals).
5. **Gemini chatbot (`gemini-helium`):** 24/7 APK complaint assistant creating structured `ComplaintSlip` records and routing to `8899203177` / `9086116055` via `/api/ai/chat`.

## Packaging the Android APK with Capacitor

1. Build the production web bundle:
   ```bash
   npm run build
   ```
2. Install Capacitor dependencies in a local Android build environment:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap add android
   ```
3. Ensure `capacitor.config.ts` points `webDir` to `dist`.
4. Sync assets and open Android Studio to sign and build the APK:
   ```bash
   npx cap sync android
   npx cap open android
   ```
5. In Android Studio: **Build -> Generate Signed Bundle / APK -> APK**. Host the resulting `.apk` file and paste its direct link into **Admin Dashboard -> Tab 10 (Branding & Settings) -> APK Download URL**.
6. Customers sideloading the APK on Android see the reminder: *"Android warning aaye to More details -> Install anyway."*
