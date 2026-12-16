import React, { useMemo, useState } from 'react';
import { Check, Copy, Database, Download, FileText, ShieldCheck } from 'lucide-react';
import { getBusinessShortCode } from '../lib/staffAuth';
import {
  Business,
  Customer,
  FeriTrip,
  LedgerEntry,
  PackingOrder,
  Product,
  ProductionOrder,
  RawMaterial,
  RoleDefinition,
  Sale,
} from '../types/business';
import { BrandLogo } from './BrandLogo';

interface RolesAndSettingsViewProps {
  business: Business;
  roles: RoleDefinition[];
  allDataBackup: {
    products: Product[];
    rawMaterials: RawMaterial[];
    productionOrders: ProductionOrder[];
    packingOrders: PackingOrder[];
    feriTrips: FeriTrip[];
    customers: Customer[];
    sales: Sale[];
    ledgerEntries: LedgerEntry[];
  };
}

const SETUP_GUIDE_TEXT = `# MS Namkeen — Free Supabase + Vercel Setup & Run Guide

## Where to Change Database (Supabase <-> Firebase)
Option 1 (Vercel / .env):
  VITE_DB_PROVIDER=supabase
  VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
  VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY

Option 2 (Code file):
  Edit src/lib/backendConfig.ts (MANUAL_DB_PROVIDER, MANUAL_SUPABASE_URL, MANUAL_SUPABASE_ANON_KEY)

## 1. Free Supabase Setup
1. Create a free project at https://supabase.com
2. Open SQL Editor -> New Query, paste the contents of supabase/schema.sql, and click Run.
3. Copy Project URL and anon public key from Settings -> API.
4. For instant Worker PIN logins without email verification delays, turn OFF "Confirm email" under Authentication -> Providers -> Email.
5. Enable Google under Authentication -> Providers -> Google for Admin sign-in.

## 2. Free Vercel Deployment
1. Push this project to GitHub and import it in https://vercel.com.
2. vercel.json is already configured for Vite + SPA routing.
3. Add VITE_DB_PROVIDER, VITE_SUPABASE_URL, and VITE_SUPABASE_ANON_KEY in Vercel -> Project Settings -> Environment Variables.
4. Click Deploy to go live on HTTPS for mobile & desktop.
`;

export const RolesAndSettingsView: React.FC<RolesAndSettingsViewProps> = ({
  business,
  roles,
  allDataBackup,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const factoryCode = useMemo(() => getBusinessShortCode(business.id), [business.id]);

  const copyFactoryCode = async () => {
    try {
      await navigator.clipboard.writeText(factoryCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* MS Namkeen Workspace Identity & Login Policy Banner */}
      <div className="bg-gradient-to-br from-[#2B0854] via-[#220644] to-[#16032E] text-white rounded-2xl p-4 sm:p-6 shadow-[0_12px_30px_rgba(37,8,71,0.14)] border border-purple-900/50">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <BrandLogo size="md" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-amber-300">
                Workspace Preferences &amp; Backups
              </div>
              <h2 className="mt-0.5 text-lg sm:text-2xl font-display font-bold text-white truncate">
                {business.name}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#16032E]/80 border border-purple-400/25 rounded-xl px-3.5 py-2 self-start sm:self-auto">
            <div className="text-xs">
              <span className="text-purple-200/75">Factory Code: </span>
              <span className="font-mono tabular-nums font-bold text-amber-300 tracking-wider">
                {factoryCode}
              </span>
            </div>
            <button
              type="button"
              onClick={copyFactoryCode}
              className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-purple-200 hover:text-white hover:bg-purple-900/60"
              aria-label="Copy factory code"
              title="Copy Factory Code"
            >
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-purple-100/85">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-white">Strict Two-Method Sign-In</div>
              <p className="mt-0.5 leading-relaxed">
                Admin accesses via Google Sign-In; Workers access directly via Admin-issued 6-digit PINs managed under Role Management.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Database className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-white">Live Database Sync</div>
              <p className="mt-0.5 leading-relaxed">
                {allDataBackup.products.length} products · {allDataBackup.customers.length} customers · {allDataBackup.sales.length} bills backed up cleanly.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Backup & Setup Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="w-10 h-10 rounded-xl bg-[#FAF8FC] border border-[#E6DFEF] flex items-center justify-center text-[#2B0854]">
              <Database className="w-5 h-5" />
            </div>
            <h3 className="mt-3.5 text-base font-display font-bold text-stone-900">
              Complete Business Data Backup
            </h3>
            <p className="mt-1 text-xs text-stone-500 leading-relaxed">
              Export a full JSON snapshot of MS Namkeen products, raw materials, cooking &amp; packing orders, Feri trips, customer khata, and ledger history.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                `MS_Namkeen_${business.name.replace(/\s+/g, '_')}_backup.json`,
                JSON.stringify({ business, roles, ...allDataBackup }, null, 2),
                'application/json',
              )
            }
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-amber-300" />
            Export Business Backup (JSON)
          </button>
        </div>

        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
              <FileText className="w-5 h-5" />
            </div>
            <h3 className="mt-3.5 text-base font-display font-bold text-stone-900">
              Deployment &amp; Database Setup Guide
            </h3>
            <p className="mt-1 text-xs text-stone-500 leading-relaxed">
              Download the step-by-step Supabase SQL schema and Vercel environment setup instructions for MS Namkeen.
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadFile('SETUP_GUIDE.md', SETUP_GUIDE_TEXT, 'text/markdown')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold border border-[#DCD8CE] text-stone-800 rounded-xl hover:bg-[#FAF9F6] whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download SETUP_GUIDE.md
          </button>
        </div>
      </div>
    </div>
  );
};
