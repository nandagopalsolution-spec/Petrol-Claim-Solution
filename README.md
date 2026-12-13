# Fujitec Petrol Claim — Transport Reimbursement Management

Production-ready web & Progressive Web Application (PWA) built for **Fujitec India Pvt. Ltd.** field staff to record daily transport journeys, calculate mileage & expenses automatically, route monthly claims through Checker/Approver/Issuer sign-offs, and export official A4 portrait Excel (`.xlsx`) and PDF (`.pdf`) reimbursement sheets.

## Key Features
- **Automated Calculations**: Odometer delta (`To − From`), manual km, or bidirectional **Route Distance Master** suggestions, live entry preview, Indian currency formatting (`₹5,264.00`), and `DD-MM-YYYY` dates.
- **Exact Corporate Excel & PDF Export**: Matches `Petrol_Claim_<Month>_<Year>.xlsx` & `.pdf` on A4 portrait with live Excel formulas (`SUM`, `Km × Rate`, Grand Total), 25 rows on Page 1 + Sub Total, 38 rows/page on Page 2+ + Sub Total, `App By | Chk By | Iss By` approval boxes, `Class / Rate` grid, declaration + optional e-signature, and a hidden `Master` locations worksheet.
- **Excel Import**: Upload an existing Fujitec Excel claim sheet to populate entries and sync new locations automatically.
- **Role-Based Approval Workflow**: `Draft → Submitted → Checked (Chk By) → Approved (App By) → Issued (Iss By)` (with `Rejected` returning to `Draft` with remarks) and Admin month lock/unlock.
- **Master Registers**: Unique vehicle registration enforcement across Car & Motor Cycle with historical rate snapshots, 54+ preloaded de-duplicated Fujitec sites (add/edit/merge/bulk import), and Route Distance Master.
- **Offline-First PWA + Firebase Cloud Sync**: Works offline via Service Worker + `localStorage` (with full JSON backup/restore) and syncs live to Firebase Auth + Cloud Firestore when signed in via Google Cloud Sync.

## Acceptance Test (October 2026)
Click **Load full October 2026 demo** on **My Claims** (or run `npx vitest run`) to verify:
- **1,076 km × ₹4/km = ₹4,304.00 mileage + ₹960.00 parking = ₹5,264.00 total** across 30 journeys (2 printable A4 pages: 25 + 5 rows).

## Seeded Local Accounts (Password: `Fujitec@2026`)
| Role | Name | Email |
| :--- | :--- | :--- |
| Employee | Nanda Gopal Chatterjee (E.F. `03321`, Service) | `nanda.gopal@fujitec.co.in` |
| Checker | Subrata Mukherjee | `checker@fujitec.co.in` |
| Approver | Debashis Sen | `approver@fujitec.co.in` |
| Admin | System Administrator | `admin@fujitec.co.in` |

## Setup & Local Development
```bash
npm install
npm run dev
```

### Environment Variables (`.env`)
Copy `.env.example` to `.env` if you want optional Google Maps road distance lookup:
```env
APP_URL="http://localhost:3000"
VITE_GOOGLE_MAPS_API_KEY=""
```
Firebase configuration is stored in `firebase-applet-config.json`. To enable Firebase Email/Password sign-in in addition to Google Sign-In, enable the Email/Password provider in the Firebase Console (`Authentication → Sign-in method`).

### Running Unit & Security Tests
```bash
npx vitest run
npx eslint firestore.rules
```

### Production Build & Deployment
```bash
npm run build
npm run preview
```
Deploy the `dist/` bundle to Firebase Hosting, Cloud Run, or any static HTTPS host (HTTPS is required for PWA service worker installation).
