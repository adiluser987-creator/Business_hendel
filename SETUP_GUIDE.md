# NamkeenFlow — Installation & Run Guide

NamkeenFlow is a role-based manufacturing, packing, raw material, Feri route sales, loose sales, customer ledger, and pending payment management web application built with React, TypeScript, Tailwind CSS, and Firebase (Authentication + Cloud Firestore).

## 1. Prerequisites
- **Node.js** v18 or newer (recommended v20 LTS)
- **npm** v9 or newer
- A **Firebase project** with **Firestore** and **Google Authentication** enabled

## 2. Install Dependencies
```bash
npm install
```

## 3. Configure Firebase
1. Open `firebase-applet-config.json` in the project root and verify your Firebase project configuration (`projectId`, `appId`, `apiKey`, `authDomain`, `firestoreDatabaseId`).
2. In the [Firebase Console](https://console.firebase.google.com/), go to **Authentication -> Sign-in method** and ensure **Google** is enabled.
3. Deploy the included Firestore security rules (`firestore.rules`):
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase deploy --only firestore:rules
   ```

## 4. Run Locally (Development Server)
```bash
npm run dev
```
Then open **http://localhost:3000** in your browser.

## 5. Build for Production
```bash
npm run build
npm run preview
```

## 6. Role-Based Workflow Guide
1. **Owner**:
   - Has full **Add, Edit, and Delete** permissions across every module.
   - Assigns **Production Orders** (what namkeen to make: Kali, Sev, Fafdi, Gathiya, or custom customer orders).
   - Assigns **Packing Orders** (what item and which packing: 0.5kg or 1kg in Plain, Named, or Other Name pack).
   - Creates **Custom Roles** with module-level View, Add/Update, and Delete permissions and invites staff via their Google email.
2. **Production Manager**:
   - Sees the exact production queue assigned by the Owner.
   - Logs Raw Materials used (Besan, Groundnut Oil, Spices, Salt) and marks batches **Completed** (no delete permission).
3. **Packing Manager**:
   - Sees the exact packing instructions assigned by the Owner (0.5kg / 1kg Plain, Named, Other Name).
   - Updates packed packet counts and marks tasks **Completed**, automatically converting Loose Bulk Stock into Packed Inventory (no delete permission).
4. **Feri Route Sales, Home Loose Sales (1kg+) & Customer Ledger**:
   - **First Load Feri**: Load packed packets or loose stock onto a Feri vehicle, record route sales per customer using customer-specific pricing, then settle & return unsold stock back to warehouse inventory.
   - **Home Loose Sales**: Sell 1kg+ loose packs directly at home with per-customer custom rates.
   - **Customers, Khata Ledger & Pending Dues**: Track billed/paid/due totals, collect partial or full payments via Cash/UPI/Bank, and export CSV ledgers or full JSON backups.
