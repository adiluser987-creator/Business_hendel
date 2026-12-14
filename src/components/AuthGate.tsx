import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  LogOut,
  Mail,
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
import { AppUser, Business } from '../types/business';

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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [businessName, setBusinessName] = useState('Shreeji Namkeen Udyog');
  const [seedSample, setSeedSample] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await signInWithEmailAccount(email, password);
      setPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in. Check your email and password.');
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
      <div className="min-h-screen bg-[#F6F5F1] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E7E4DC] rounded-2xl px-6 py-5 text-sm text-stone-600">
          Connecting to your NamkeenFlow workspace...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F6F5F1] flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-5xl w-full bg-white border border-[#E5E1D8] rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-[0_12px_36px_rgba(24,22,20,0.06)]">
          {/* Left Espresso Brand Panel */}
          <div className="lg:col-span-6 xl:col-span-7 bg-[#181614] text-[#F5F3EE] p-6 sm:p-10 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#B45309] text-white flex items-center justify-center font-display font-bold text-lg shadow-sm">
                  NF
                </div>
                <span className="font-display font-bold text-xl tracking-tight">NamkeenFlow</span>
              </div>

              <h1 className="mt-6 sm:mt-8 text-2xl sm:text-4xl font-display font-bold leading-tight text-balance">
                From Kadhai to Feri Delivery, Every Kilogram Accounted For.
              </h1>
              <p className="mt-3 sm:mt-4 text-xs sm:text-sm text-stone-300 leading-relaxed max-w-lg">
                Purpose-built operations console for Kali, Sev, Fafdi &amp; Gathiya manufacturing,
                0.5kg and 1kg multi-brand packing, Feri route loading, loose home sales, and
                customer khata management.
              </p>

              <div className="mt-6 space-y-2.5 text-xs text-stone-300">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Owner-managed accounts with direct role routing</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Live stock &amp; customer payment ledger synced across devices</span>
                </div>
              </div>
            </div>

            <div className="mt-8 sm:mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-stone-800 pt-5 sm:pt-6">
              <div>
                <Flame className="w-4 h-4 text-amber-400" />
                <div className="mt-2 text-xs font-semibold text-white">Production Control</div>
                <div className="mt-0.5 text-[11px] text-stone-400">
                  Owner sets batches; workers log raw material &amp; complete.
                </div>
              </div>
              <div>
                <PackageCheck className="w-4 h-4 text-amber-400" />
                <div className="mt-2 text-xs font-semibold text-white">0.5kg &amp; 1kg Packing</div>
                <div className="mt-0.5 text-[11px] text-stone-400">
                  Plain, Named &amp; Other-Name packs tracked accurately.
                </div>
              </div>
              <div>
                <Truck className="w-4 h-4 text-amber-400" />
                <div className="mt-2 text-xs font-semibold text-white">Feri &amp; Home Loose</div>
                <div className="mt-0.5 text-[11px] text-stone-400">
                  First-load tracking, route sales &amp; per-customer rates.
                </div>
              </div>
            </div>
          </div>

          {/* Right Sign-In Panel */}
          <div className="lg:col-span-6 xl:col-span-5 p-6 sm:p-9 flex flex-col justify-center bg-white">
            <h2 className="text-xl font-display font-bold text-stone-900">
              Sign in to Operations
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-stone-600 leading-relaxed">
              Sign in with the email and password provided by your business owner to open your work screen directly.
            </p>

            {errorMsg && (
              <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="mt-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-stone-700">Email Address</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1 w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700">Password</label>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-sm border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-stone-800 rounded-lg"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] py-3 px-4 bg-[#D97706] text-white text-sm font-semibold rounded-xl hover:bg-amber-700 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <Mail className="w-4 h-4" />
                <span>{busy ? 'Signing in...' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="my-4 flex items-center gap-3 text-[11px] font-medium text-stone-400">
              <div className="flex-1 h-px bg-[#ECE9E1]" />
              <span>OR</span>
              <div className="flex-1 h-px bg-[#ECE9E1]" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="w-full min-h-[46px] py-2.5 px-4 bg-[#FAF9F6] border border-[#DCD8CE] text-stone-800 text-sm font-semibold rounded-xl hover:bg-stone-100 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <span>Continue with Google</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F5F1] flex flex-col justify-center items-center p-3.5 sm:p-8">
      <div className="max-w-xl w-full bg-white border border-[#E7E4DC] rounded-2xl p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE9E1] pb-4">
          <div className="min-w-0">
            <h1 className="text-xl font-display font-bold text-stone-900">Owner Workspace Setup</h1>
            <p className="text-xs text-stone-500 mt-0.5 truncate">
              Signed in as {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => signOutAccount()}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 border border-[#E7E4DC] rounded-xl shrink-0"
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
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border border-[#E7E4DC] rounded-xl"
                >
                  <div className="text-sm font-semibold text-stone-900 truncate">{biz.name}</div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSelectOwned(biz.id)}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 whitespace-nowrap shrink-0"
                  >
                    Open Workspace
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleCreateBusiness} className="mt-6 border-t border-[#ECE9E1] pt-6">
          <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-amber-700" />
            Create New Namkeen Business (Owner)
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Sets up full Owner permissions along with Production Manager, Packing Manager, and Feri Sales roles.
          </p>

          <div className="mt-4">
            <label className="block text-xs font-medium text-stone-700">Business Name</label>
            <input
              type="text"
              required
              maxLength={100}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
              placeholder="e.g., Shreeji Namkeen Udyog"
            />
          </div>

          <label className="mt-4 flex items-start gap-2.5 text-xs text-stone-600 cursor-pointer">
            <input
              type="checkbox"
              checked={seedSample}
              onChange={(e) => setSeedSample(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-stone-300 text-amber-600 focus:ring-amber-600"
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
            {busy ? 'Setting up workspace...' : 'Create Owner Workspace'}
          </button>
        </form>
      </div>
    </div>
  );
};
