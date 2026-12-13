# NamkeenFlow — Free Supabase + Vercel Live Deployment & Setup Guide

NamkeenFlow supports **both Supabase (PostgreSQL + Auth + Realtime)** and **Firebase (Firestore + Auth)**, and includes `vercel.json` for free 1-click hosting on **Vercel**.

---

## Where to Change Database & Keys (Supabase <-> Firebase)

You only need to change **ONE place** (either in Vercel Environment Variables or in code):

### Option 1 — Vercel Environment Variables / `.env` (Recommended)
Add these 3 variables in **Vercel Dashboard -> Project Settings -> Environment Variables** (or in your local `.env` file):
```env
VITE_DB_PROVIDER=supabase
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

### Option 2 — Direct Code Edit
Open `src/lib/backendConfig.ts` and update:
```ts
const MANUAL_DB_PROVIDER: DatabaseProvider | 'auto' = 'supabase';
const MANUAL_SUPABASE_URL = 'https://YOUR_PROJECT_ID.supabase.co';
const MANUAL_SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';
```

---

## Part A: Free Supabase Database Setup

1. Create a free account & project at **https://supabase.com**.
2. Open **SQL Editor -> New Query**, paste the full contents of **`supabase/schema.sql`**, and click **Run**.
   - This creates all 14 tables (`user_profiles`, `businesses`, `business_roles`, `business_members`, `business_invites`, `products`, `raw_materials`, `raw_material_logs`, `production_orders`, `packing_orders`, `customers`, `feri_trips`, `sales`, `ledger_entries`), sets up Row Level Security (RBAC), and enables Realtime sync.
3. Go to **Project Settings -> API** and copy:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **anon public key** (`VITE_SUPABASE_ANON_KEY`)
4. Enable Google Login in Supabase:
   - Go to **Authentication -> Providers -> Google** and enable it with your Google OAuth Client ID & Secret (from Google Cloud Console).
   - Under **Authentication -> URL Configuration**:
     - Set **Site URL** to your live Vercel URL (e.g., `https://namkeenflow.vercel.app`)
     - Add `https://namkeenflow.vercel.app/**` and `http://localhost:3000/**` to **Redirect URLs**.

---

## Part B: Free Live Hosting on Vercel

1. Push this project folder to a free **GitHub** repository.
2. Go to **https://vercel.com**, click **Add New -> Project**, and import your repository.
3. Vercel automatically detects **Vite** + `vercel.json` (`npm run build` -> `dist`).
4. Under **Environment Variables**, add:
   - `VITE_DB_PROVIDER` = `supabase`
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase anon public key
5. Click **Deploy**. Your app will be live on a free `https://your-app.vercel.app` HTTPS URL that works directly on mobile phones.

---

## Part C: Run Locally (Development Server)

```bash
npm install
npm run dev
```
Open **http://localhost:3000** in your browser.

Build for production:
```bash
npm run build
npm run preview
```

---

## Part D: Firebase Alternative (Optional)
If you prefer Firebase instead of Supabase:
1. Keep `VITE_DB_PROVIDER=firebase` (or leave Supabase variables unset).
2. Update `firebase-applet-config.json` with your Firebase Web App config.
3. Enable **Google Sign-In** in Firebase Console and deploy `firestore.rules` (`firebase deploy --only firestore:rules`).
4. Add your Vercel domain to **Firebase Console -> Authentication -> Settings -> Authorized domains**.
