import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Hash,
  LogOut,
  PackageCheck,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import {
  createBusinessWorkspace,
  signInWithEmailAccount,
  signInWithGoogleAccount,
  signOutAccount,
  switchActiveBusiness,
} from '../lib/businessService';
import { LanguageToggle, useLanguage } from '../lib/i18n';
import { buildStaffAuthEmail, sanitizeStaffId } from '../lib/staffAuth';
import { AppUser, Business } from '../types/business';
import { BrandLogo } from './BrandLogo';

interface AuthGateProps {
  user: AppUser | null;
  authReady: boolean;
  ownedBusinesses: Business[];
  setupError?: string;
  onWorkspaceReady: (businessId: string) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  user,
  authReady,
  ownedBusinesses,
  setupError,
  onWorkspaceReady,
}) => {
  const { t } = useLanguage();
  // Worker with PIN state
  const [bizCode, setBizCode] = useState('');
  const [staffId, setStaffId] = useState('');
  const [staffPin, setStaffPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  // Owner workspace setup state
  const [businessName, setBusinessName] = useState('MS Namkeen');
  const [seedSample, setSeedSample] = useState(true);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Auto-fill 1-tap Worker Login Links (?code=...&staff=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qCode = params.get('code');
    const qStaff = params.get('staff');
    if (qCode) setBizCode(sanitizeStaffId(qCode));
    if (qStaff) setStaffId(sanitizeStaffId(qStaff));
  }, []);

  const handleWorkerPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const staffAuthEmail = buildStaffAuthEmail(bizCode, staffId);
    if (!staffAuthEmail) {
      setErrorMsg('Enter the Factory Code and Staff ID / Mobile provided by your admin.');
      return;
    }
    if (staffPin.trim().length < 6) {
      setErrorMsg('Enter the 6-digit PIN provided by your admin.');
      return;
    }
    setBusy(true);
    try {
      await signInWithEmailAccount(staffAuthEmail, staffPin.trim());
      setStaffPin('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Invalid Factory Code, Staff ID, or PIN. Contact your MS Namkeen admin.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await signInWithGoogleAccount();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !businessName.trim()) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const bizId = await createBusinessWorkspace(user, businessName, seedSample);
      onWorkspaceReady(bizId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create workspace.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectOwned = async (bizId: string) => {
    if (!user) return;
    setErrorMsg('');
    setBusy(true);
    try {
      await switchActiveBusiness(user.uid, bizId);
      onWorkspaceReady(bizId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not switch workspace.');
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F5F9] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E6E0EE] rounded-2xl px-6 py-5 flex items-center gap-3 text-sm text-stone-700 shadow-xs">
          <BrandLogo size="sm" />
          <span>{t.auth.connecting}</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F7F5F9] flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-5xl w-full bg-white border border-[#E4DCEC] rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-[0_18px_48px_rgba(37,8,71,0.10)]">
          {/* Left Royal Plum & Gold Brand Panel */}
          <div className="lg:col-span-6 xl:col-span-7 bg-gradient-to-br from-[#2B0854] via-[#220644] to-[#16032E] text-[#FBF9FD] p-6 sm:p-10 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <BrandLogo variant="bare" size="lg" />
                  <div className="min-w-0">
                    <span className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-white block leading-none">
                      MS Namkeen
                    </span>
                    <span className="text-xs text-amber-300/90 mt-1 block">
                      {t.auth.tagline}
                    </span>
                  </div>
                </div>
                <LanguageToggle dark className="lg:hidden" />
              </div>

              <h1 className="mt-7 sm:mt-9 text-2xl sm:text-4xl font-display font-bold leading-tight text-balance text-white">
                {t.auth.heroTitle}
              </h1>
              <p className="mt-3 sm:mt-4 text-xs sm:text-sm text-purple-100/80 leading-relaxed max-w-lg">
                Complete operations system for Kali, Sev, Fafdi &amp; Gathiya manufacturing,
                0.5kg and 1kg multi-brand packing, Feri route loading, loose home sales, and
                customer khata ledger.
              </p>

              <div className="mt-6 space-y-2.5 text-xs text-purple-100/90">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>Admin Google sign-in &amp; Worker PIN logins assigned by Admin</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>Live factory stock, packing &amp; customer dues synced across phones</span>
                </div>
              </div>
            </div>

            <div className="mt-8 sm:mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/10 pt-5 sm:pt-6">
              <div>
                <Flame className="w-4 h-4 text-amber-300" />
                <div className="mt-2 text-xs font-semibold text-white">Production Control</div>
                <div className="mt-0.5 text-[11px] text-purple-200/75">
                  Date-wise batches, raw material logs &amp; output tracking.
                </div>
              </div>
              <div>
                <PackageCheck className="w-4 h-4 text-amber-300" />
                <div className="mt-2 text-xs font-semibold text-white">0.5kg &amp; 1kg Packing</div>
                <div className="mt-0.5 text-[11px] text-purple-200/75">
                  Plain, Named &amp; Other-Name packs tracked accurately.
                </div>
              </div>
              <div>
                <Truck className="w-4 h-4 text-amber-300" />
                <div className="mt-2 text-xs font-semibold text-white">Feri &amp; Khata Ledger</div>
                <div className="mt-0.5 text-[11px] text-purple-200/75">
                  Route loading, loose sales &amp; customer due collection.
                </div>
              </div>
            </div>
          </div>

          {/* Right Sign-In Panel — Strictly Only Two Logins: Worker with PIN OR Google */}
          <div className="lg:col-span-6 xl:col-span-5 p-6 sm:p-9 flex flex-col justify-center bg-white">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-stone-900">
                  {t.auth.signInTitle}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-stone-600 leading-relaxed">
                  {t.auth.signInSubtitle}
                </p>
              </div>
              <LanguageToggle className="hidden lg:inline-flex" />
            </div>

            {errorMsg && (
              <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
                {errorMsg}
              </div>
            )}

            {/* Option 1: Worker PIN Login */}
            <div className="mt-5 p-4 sm:p-5 rounded-2xl bg-[#FAF8FC] border border-[#E6DFEF]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#2B0854]">
                <Hash className="w-4 h-4 text-amber-600" />
                <span>{t.auth.workerLoginTitle}</span>
              </div>

              <form onSubmit={handleWorkerPinSubmit} className="mt-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      {t.auth.factoryCode}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={12}
                      value={bizCode}
                      onChange={(e) => setBizCode(sanitizeStaffId(e.target.value))}
                      placeholder="e.g. a7k2m9"
                      className="mt-1 w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD4E6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3C0D73]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      {t.auth.staffId}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={30}
                      value={staffId}
                      onChange={(e) => setStaffId(sanitizeStaffId(e.target.value))}
                      placeholder="e.g. 9825011223"
                      className="mt-1 w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white border border-[#DCD4E6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3C0D73]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">6-Digit PIN</label>
                  <div className="relative mt-1">
                    <input
                      type={showPin ? 'text' : 'password'}
                      inputMode="numeric"
                      required
                      minLength={6}
                      maxLength={16}
                      value={staffPin}
                      onChange={(e) => setStaffPin(e.target.value)}
                      placeholder="Enter 6-digit PIN"
                      className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-sm font-mono tabular-nums tracking-widest bg-white border border-[#DCD4E6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3C0D73]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((p) => !p)}
                      aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-stone-800 rounded-lg"
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] py-3 px-4 bg-gradient-to-r from-[#2B0854] to-[#41107B] text-white text-sm font-semibold rounded-xl hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3C0D73]"
                >
                  <span>{busy ? 'Opening Work Screen...' : 'Sign In as Worker'}</span>
                  <ArrowRight className="w-4 h-4 text-amber-300" />
                </button>
              </form>
            </div>

            <div className="my-5 flex items-center gap-3 text-[11px] font-medium text-stone-400">
              <div className="flex-1 h-px bg-[#ECE7F2]" />
              <span>ADMIN / OWNER</span>
              <div className="flex-1 h-px bg-[#ECE7F2]" />
            </div>

            {/* Option 2: Google Login */}
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="w-full min-h-[48px] py-2.5 px-4 bg-white border border-[#D8CFE4] text-stone-900 text-sm font-semibold rounded-xl hover:bg-[#FAF8FC] transition-colors inline-flex items-center justify-center gap-2.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3C0D73]"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Continue with Google</span>
              <ArrowRight className="w-4 h-4 text-stone-400" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F5F9] flex flex-col justify-center items-center p-3.5 sm:p-8">
      <div className="max-w-xl w-full bg-white border border-[#E4DCEC] rounded-2xl p-5 sm:p-8 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE7F2] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <h1 className="text-xl font-display font-bold text-stone-900">
                MS Namkeen Workspace Setup
              </h1>
              <p className="text-xs text-stone-500 mt-0.5 truncate">
                Signed in as {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOutAccount()}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 border border-[#E4DCEC] rounded-xl shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>

        {(errorMsg || setupError) && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {errorMsg || setupError}
          </div>
        )}

        {ownedBusinesses.length > 0 && (
          <div className="mt-6">
            <h2 className="text-sm font-semibold text-stone-900">Your Workspaces</h2>
            <div className="mt-3 space-y-2.5">
              {ownedBusinesses.map((biz) => (
                <div
                  key={biz.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border border-[#E4DCEC] rounded-xl"
                >
                  <div className="text-sm font-semibold text-stone-900 truncate">{biz.name}</div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSelectOwned(biz.id)}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] whitespace-nowrap shrink-0"
                  >
                    Open Workspace
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleCreateBusiness} className="mt-6 border-t border-[#ECE7F2] pt-6">
          <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#2B0854]" />
            Create MS Namkeen Business (Admin)
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Sets up full Admin permissions along with Production Manager, Packing Manager, and Feri Sales roles.
          </p>

          <div className="mt-4">
            <label className="block text-xs font-medium text-stone-700">Business Name</label>
            <input
              type="text"
              required
              maxLength={100}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD4E6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3C0D73]"
              placeholder="e.g., MS Namkeen"
            />
          </div>

          <label className="mt-4 flex items-start gap-2.5 text-xs text-stone-600 cursor-pointer">
            <input
              type="checkbox"
              checked={seedSample}
              onChange={(e) => setSeedSample(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-stone-300 text-[#2B0854] focus:ring-[#3C0D73]"
            />
            <span>
              Pre-load starter catalog (Kali, Sev, Fafdi, Gathiya, Besan, Groundnut Oil, 0.5kg/1kg pouches, and sample customers)
            </span>
          </label>

          <button
            type="submit"
            disabled={busy || !businessName.trim()}
            className="mt-5 w-full min-h-[48px] py-2.5 px-4 bg-[#D97706] text-white text-sm font-semibold rounded-xl hover:bg-amber-700 transition-colors disabled:opacity-60"
          >
            {busy ? 'Setting up workspace...' : 'Create MS Namkeen Workspace'}
          </button>
        </form>
      </div>
    </div>
  );
};
