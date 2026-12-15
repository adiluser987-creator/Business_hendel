import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit2,
  Eye,
  EyeOff,
  Hash,
  Link2,
  Mail,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  createWorkerAccount,
  deleteInvite,
  removeBusinessMember,
  saveRoleDefinition,
  updateMemberRole,
} from '../lib/businessService';
import {
  buildStaffAuthEmail,
  buildStaffLoginUrl,
  generateSixDigitPin,
  getBusinessShortCode,
  parseStaffAuthEmail,
  sanitizeStaffId,
} from '../lib/staffAuth';
import {
  BaseRoleType,
  Business,
  BusinessInvite,
  BusinessMember,
  Customer,
  EMPTY_CUSTOM_PERMISSIONS,
  FeriTrip,
  LedgerEntry,
  PackingOrder,
  PermissionKey,
  PermissionMap,
  Product,
  ProductionOrder,
  RawMaterial,
  RoleDefinition,
  Sale,
} from '../types/business';
import { BottomSheetModal } from './BottomSheetModal';

interface RolesAndSettingsViewProps {
  business: Business;
  uid: string;
  roles: RoleDefinition[];
  members: BusinessMember[];
  invites: BusinessInvite[];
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

const MODULE_GROUPS: Array<{
  label: string;
  viewKey: PermissionKey;
  writeKey: PermissionKey;
  deleteKey: PermissionKey;
}> = [
  { label: 'Inventory & Stock', viewKey: 'inventoryView', writeKey: 'inventoryWrite', deleteKey: 'inventoryDelete' },
  { label: 'Raw Material (Kacho Mall)', viewKey: 'rawMaterialView', writeKey: 'rawMaterialWrite', deleteKey: 'rawMaterialDelete' },
  { label: 'Production Management', viewKey: 'productionView', writeKey: 'productionWrite', deleteKey: 'productionDelete' },
  { label: 'Packing Management', viewKey: 'packingView', writeKey: 'packingWrite', deleteKey: 'packingDelete' },
  { label: 'Selling & Home Loose', viewKey: 'salesView', writeKey: 'salesWrite', deleteKey: 'salesDelete' },
  { label: 'Feri Route Trips', viewKey: 'feriView', writeKey: 'feriWrite', deleteKey: 'feriDelete' },
  { label: 'Customers & Ledger', viewKey: 'customersView', writeKey: 'customersWrite', deleteKey: 'customersDelete' },
  { label: 'Pending & Due Payments', viewKey: 'paymentsView', writeKey: 'paymentsWrite', deleteKey: 'paymentsDelete' },
];

const SETUP_GUIDE_TEXT = `# NamkeenFlow — Free Supabase + Vercel Setup & Run Guide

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
4. For instant Staff PIN and Email/Password logins without email verification delays, turn OFF "Confirm email" under Authentication -> Providers -> Email.

## 2. Free Vercel Deployment
1. Push this project to GitHub and import it in https://vercel.com.
2. vercel.json is already configured for Vite + SPA routing.
3. Add VITE_DB_PROVIDER, VITE_SUPABASE_URL, and VITE_SUPABASE_ANON_KEY in Vercel -> Project Settings -> Environment Variables.
4. Click Deploy to go live on HTTPS for mobile & desktop.
`;

export const RolesAndSettingsView: React.FC<RolesAndSettingsViewProps> = ({
  business,
  uid,
  roles,
  members,
  invites,
  allDataBackup,
}) => {
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [roleBaseType, setRoleBaseType] = useState<BaseRoleType>('custom');
  const [rolePerms, setRolePerms] = useState<PermissionMap>(EMPTY_CUSTOM_PERMISSIONS);

  const defaultWorkerRoleId =
    roles.find((r) => r.baseType !== 'owner')?.id || roles[0]?.id || '';
  const [provisionMode, setProvisionMode] = useState<'pin' | 'email'>('pin');
  const [inviteName, setInviteName] = useState('');
  const [staffIdInput, setStaffIdInput] = useState('');
  const [staffPinInput, setStaffPinInput] = useState(() => generateSixDigitPin());
  const [inviteEmail, setInviteEmail] = useState('');
  const [workerPassword, setWorkerPassword] = useState('');
  const [showWorkerPassword, setShowWorkerPassword] = useState(false);
  const [inviteRoleId, setInviteRoleId] = useState(defaultWorkerRoleId);

  const [workerMsg, setWorkerMsg] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [lastCreatedShare, setLastCreatedShare] = useState<{
    name: string;
    roleName: string;
    mode: 'pin' | 'email';
    factoryCode: string;
    loginId: string;
    secret: string;
    link: string;
  } | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);
  const [memberActionErr, setMemberActionErr] = useState('');
  const [busy, setBusy] = useState(false);

  const factoryCode = useMemo(() => getBusinessShortCode(business.id), [business.id]);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members],
  );

  const pendingInvites = useMemo(
    () =>
      invites.filter(
        (inv) =>
          inv.status === 'pending' &&
          !activeMembers.some((m) => m.email.toLowerCase() === inv.email.toLowerCase()),
      ),
    [invites, activeMembers],
  );

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleDesc('');
    setRoleBaseType('custom');
    setRolePerms({ ...EMPTY_CUSTOM_PERMISSIONS });
    setRoleModalOpen(true);
  };

  const openEditRole = (role: RoleDefinition) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDesc(role.description);
    setRoleBaseType(role.baseType);
    setRolePerms({ ...role.permissions });
    setRoleModalOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleName.trim()) return;
    setBusy(true);
    try {
      await saveRoleDefinition(business.id, activeMembers, {
        id: editingRole?.id,
        name: roleName,
        baseType: roleBaseType,
        description: roleDesc,
        permissions: rolePerms,
      });
      setRoleModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateWorkerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const role = roles.find((r) => r.id === (inviteRoleId || defaultWorkerRoleId));
    if (!role || !inviteName.trim()) return;

    const cleanStaff = sanitizeStaffId(staffIdInput);
    const targetEmail =
      provisionMode === 'pin'
        ? buildStaffAuthEmail(business.id, cleanStaff)
        : inviteEmail.trim().toLowerCase();
    const targetSecret = provisionMode === 'pin' ? staffPinInput.trim() : workerPassword;

    if (provisionMode === 'pin' && (!cleanStaff || targetSecret.length < 6)) {
      setWorkerMsg({
        type: 'err',
        text: 'Enter a Mobile No. or Staff ID and a 6-digit PIN.',
      });
      return;
    }
    if (provisionMode === 'email' && (!targetEmail.includes('@') || targetSecret.length < 6)) {
      setWorkerMsg({
        type: 'err',
        text: 'Enter a valid email address and a password with at least 6 characters.',
      });
      return;
    }

    setWorkerMsg(null);
    setLastCreatedShare(null);
    setBusy(true);
    try {
      const res = await createWorkerAccount(
        business.id,
        business.name,
        uid,
        role,
        targetEmail,
        targetSecret,
        inviteName,
      );

      if (res.status === 'active') {
        const shareLink =
          provisionMode === 'pin'
            ? buildStaffLoginUrl(business.id, cleanStaff)
            : typeof window !== 'undefined'
              ? window.location.origin
              : '';
        setLastCreatedShare({
          name: inviteName.trim(),
          roleName: role.name,
          mode: provisionMode,
          factoryCode,
          loginId: provisionMode === 'pin' ? cleanStaff : targetEmail,
          secret: targetSecret,
          link: shareLink,
        });
      }

      setInviteName('');
      setStaffIdInput('');
      setStaffPinInput(generateSixDigitPin());
      setInviteEmail('');
      setWorkerPassword('');
      setWorkerMsg({
        type: res.status === 'pending_email_confirm' ? 'warn' : 'ok',
        text: res.message,
      });
    } catch (err) {
      setWorkerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to create worker login.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (member: BusinessMember) => {
    setMemberActionErr('');
    setRemovingUid(member.uid);
    try {
      await removeBusinessMember(business.id, business.ownerId, member);
      setConfirmRemoveUid(null);
    } catch (err) {
      setMemberActionErr(
        err instanceof Error ? err.message : 'Could not remove this team member.',
      );
    } finally {
      setRemovingUid(null);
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
    <div className="space-y-4 sm:space-y-6">
      {/* Top Staff Onboarding Summary & Factory Code */}
      <div className="bg-[#181614] text-white rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-amber-400">
              Owner-Controlled Team Access
            </div>
            <h3 className="mt-0.5 text-lg font-display font-bold text-white">
              Staff PIN &amp; Email Login Setup
            </h3>
          </div>

          <div className="flex items-center gap-2 bg-stone-900/90 border border-stone-700/80 rounded-xl px-3.5 py-2 self-start sm:self-auto">
            <div className="text-xs">
              <span className="text-stone-400">Factory Code: </span>
              <span className="font-mono tabular-nums font-bold text-amber-400 tracking-wider">
                {factoryCode}
              </span>
            </div>
            <button
              type="button"
              onClick={() => copyText('factory_code', factoryCode)}
              className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-stone-300 hover:text-white hover:bg-stone-800"
              aria-label="Copy factory code"
              title="Copy Factory Code"
            >
              {copiedKey === 'factory_code' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs border-t border-stone-800 pt-4">
          <div className="md:border-r md:border-stone-800 md:pr-4">
            <div className="font-semibold text-white">1. Quick Staff PIN (Easiest)</div>
            <p className="mt-1 text-stone-300 leading-relaxed">
              No worker email needed—enter their Mobile No. or short name + 6-digit PIN and share a 1-tap login link.
            </p>
          </div>
          <div className="md:border-r md:border-stone-800 md:pr-4">
            <div className="font-semibold text-white">2. Email &amp; Password / OTP</div>
            <p className="mt-1 text-stone-300 leading-relaxed">
              Staff with real email can sign in via password, Forgot Password reset, or a 6-digit Email OTP code.
            </p>
          </div>
          <div>
            <div className="font-semibold text-white">3. Direct Work Page &amp; Instant Removal</div>
            <p className="mt-1 text-stone-300 leading-relaxed">
              Workers open only their assigned module and are immediately removed from active access if deleted below.
            </p>
          </div>
        </div>
      </div>

      {/* Roles Matrix */}
      <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ECE9E1] pb-4">
          <div>
            <h3 className="text-base font-display font-bold text-stone-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-700" />
              Roles &amp; Permission Matrix
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Customize Owner, Production, Packing, or create Custom Roles with View / Add-Update / Delete controls.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateRole}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Custom Role
          </button>
        </div>

        <div className="divide-y divide-[#ECE9E1] mt-2">
          {roles.map((role) => {
            const canEdit = role.baseType !== 'owner';
            return (
              <div
                key={role.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4"
              >
                <div>
                  <div className="text-sm font-semibold text-stone-900">
                    {role.name}{' '}
                    <span className="text-xs font-normal text-stone-500 capitalize">
                      · {role.baseType}
                    </span>
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5">{role.description}</div>
                </div>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => openEditRole(role)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-semibold border border-[#DCD8CE] rounded-xl hover:bg-[#FAF9F6] whitespace-nowrap shrink-0"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit Permissions
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-emerald-700">Full Access</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Worker + Active Team Members */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Left: Create Worker */}
        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6">
          <h3 className="text-sm font-display font-bold text-stone-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-amber-700" />
            Add Worker Login
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Create a Staff Quick PIN (no email required) or an Email &amp; Password login.
          </p>

          {/* Provisioning Mode Toggle */}
          <div className="mt-3.5 grid grid-cols-2 gap-1 p-1 bg-[#EAE7DF] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setProvisionMode('pin');
                setWorkerMsg(null);
              }}
              className={`min-h-[42px] px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                provisionMode === 'pin'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Hash className="w-3.5 h-3.5" />
              <span>Staff Quick PIN</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setProvisionMode('email');
                setWorkerMsg(null);
              }}
              className={`min-h-[42px] px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                provisionMode === 'email'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email &amp; Password</span>
            </button>
          </div>

          {workerMsg && (
            <div
              className={`mt-3 p-3 rounded-xl text-xs leading-relaxed border ${
                workerMsg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : workerMsg.type === 'warn'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {workerMsg.text}
            </div>
          )}

          {lastCreatedShare && (
            <div className="mt-3 p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E5E1D8] space-y-2.5 text-xs">
              <div className="font-semibold text-stone-900">
                Share Login Details · {lastCreatedShare.name} ({lastCreatedShare.roleName})
              </div>
              <div className="space-y-1 font-mono text-stone-700">
                {lastCreatedShare.mode === 'pin' && (
                  <div>
                    Factory Code: <strong className="text-stone-900">{lastCreatedShare.factoryCode}</strong>
                  </div>
                )}
                <div>
                  {lastCreatedShare.mode === 'pin' ? 'Staff ID: ' : 'Email: '}
                  <strong className="text-stone-900">{lastCreatedShare.loginId}</strong>
                </div>
                <div>
                  {lastCreatedShare.mode === 'pin' ? 'PIN: ' : 'Password: '}
                  <strong className="text-stone-900">{lastCreatedShare.secret}</strong>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {lastCreatedShare.mode === 'pin' && (
                  <button
                    type="button"
                    onClick={() => copyText('share_link', lastCreatedShare.link)}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-[#181614] text-white rounded-lg hover:bg-stone-800 inline-flex items-center gap-1.5"
                  >
                    {copiedKey === 'share_link' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'share_link' ? 'Link Copied' : 'Copy 1-Tap Login Link'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const summary =
                      lastCreatedShare.mode === 'pin'
                        ? `NamkeenFlow Login (${business.name})\nLink: ${lastCreatedShare.link}\nFactory Code: ${lastCreatedShare.factoryCode}\nStaff ID: ${lastCreatedShare.loginId}\nPIN: ${lastCreatedShare.secret}`
                        : `NamkeenFlow Login (${business.name})\nLink: ${lastCreatedShare.link}\nEmail: ${lastCreatedShare.loginId}\nPassword: ${lastCreatedShare.secret}`;
                    copyText('share_all', summary);
                  }}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold border border-[#DCD8CE] bg-white text-stone-800 rounded-lg hover:bg-stone-50 inline-flex items-center gap-1.5"
                >
                  {copiedKey === 'share_all' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'share_all' ? 'Copied!' : 'Copy Full Message'}</span>
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleCreateWorkerSubmit} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">Worker Name</label>
              <input
                type="text"
                required
                maxLength={80}
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="e.g., Suresh (Production)"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            {provisionMode === 'pin' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Mobile Number or Short Staff ID
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={30}
                    value={staffIdInput}
                    onChange={(e) => setStaffIdInput(sanitizeStaffId(e.target.value))}
                    placeholder="e.g., 9825011223 or suresh"
                    className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-stone-700">
                      6-Digit PIN
                    </label>
                    <button
                      type="button"
                      onClick={() => setStaffPinInput(generateSixDigitPin())}
                      className="text-xs font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1 py-0.5"
                    >
                      <RefreshCw className="w-3 h-3" />
                      New Random PIN
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    minLength={6}
                    maxLength={16}
                    value={staffPinInput}
                    onChange={(e) => setStaffPinInput(e.target.value)}
                    placeholder="6-digit PIN"
                    className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums tracking-widest border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Worker Login Email</label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="worker@example.com"
                    className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Set Password (min 6 characters)
                  </label>
                  <div className="relative mt-1">
                    <input
                      type={showWorkerPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={workerPassword}
                      onChange={(e) => setWorkerPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full min-h-[44px] pl-3 pr-11 py-2 text-sm border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowWorkerPassword((prev) => !prev)}
                      aria-label={showWorkerPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-stone-800 rounded-lg"
                    >
                      {showWorkerPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-stone-700">Assign Role</label>
              <select
                value={inviteRoleId || defaultWorkerRoleId}
                onChange={(e) => setInviteRoleId(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] py-2.5 px-4 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700 disabled:opacity-60"
            >
              {busy
                ? 'Creating Worker Login...'
                : provisionMode === 'pin'
                  ? 'Create Staff PIN & Assign Role'
                  : 'Create Email Login & Assign Role'}
            </button>
          </form>

          {pendingInvites.length > 0 && (
            <div className="mt-5 border-t border-[#ECE9E1] pt-4">
              <div className="text-xs font-semibold text-stone-700 mb-2">
                Pending Role Assignments ({pendingInvites.length})
              </div>
              <div className="divide-y divide-[#ECE9E1]">
                {pendingInvites.map((inv) => {
                  const parsed = parseStaffAuthEmail(inv.email);
                  return (
                    <div key={inv.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-stone-900 truncate">
                          {inv.displayName} · {inv.roleName}
                        </div>
                        <div className="text-stone-500 truncate">
                          {parsed.isStaffPin ? `Staff ID: ${parsed.staffId} · PIN` : inv.email} · waiting first sign-in
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteInvite(inv.id)}
                        className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-stone-400 hover:text-red-700 shrink-0 rounded-lg hover:bg-red-50"
                        title="Remove pending assignment"
                        aria-label="Remove pending assignment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Active Team Members (with Remove Deleted Member) & Backup */}
        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6 space-y-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-display font-bold text-stone-900">
                Active Team Members ({activeMembers.length})
              </h3>
            </div>

            {memberActionErr && (
              <div className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {memberActionErr}
              </div>
            )}

            <div className="divide-y divide-[#ECE9E1] mt-3">
              {activeMembers.map((m) => {
                const isOwnerRow = m.uid === business.ownerId;
                const parsed = parseStaffAuthEmail(m.email);
                const confirming = confirmRemoveUid === m.uid;
                const isRemoving = removingUid === m.uid;

                return (
                  <div key={m.uid} className="py-3 space-y-2.5 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-stone-900 truncate text-sm">
                          {m.displayName}
                        </div>
                        <div className="text-stone-500 truncate mt-0.5">
                          {parsed.isStaffPin
                            ? `Staff ID: ${parsed.staffId} · PIN Login`
                            : m.email}
                        </div>
                      </div>

                      {isOwnerRow ? (
                        <span className="font-semibold text-amber-700 shrink-0">Owner</span>
                      ) : (
                        <div className="flex items-center gap-2 shrink-0">
                          {parsed.isStaffPin && (
                            <button
                              type="button"
                              onClick={() =>
                                copyText(
                                  `link_${m.uid}`,
                                  buildStaffLoginUrl(business.id, parsed.staffId),
                                )
                              }
                              className="min-h-[40px] px-2.5 py-1.5 text-xs font-semibold border border-[#DCD8CE] text-stone-700 rounded-xl hover:bg-[#FAF9F6] inline-flex items-center gap-1 whitespace-nowrap"
                              title="Copy 1-tap login link"
                            >
                              {copiedKey === `link_${m.uid}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Link2 className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedKey === `link_${m.uid}` ? 'Copied' : 'Link'}</span>
                            </button>
                          )}

                          <select
                            value={m.roleId}
                            onChange={(e) => {
                              const r = roles.find((x) => x.id === e.target.value);
                              if (r) updateMemberRole(business.id, m, r, 'active');
                            }}
                            aria-label={`Role for ${m.displayName}`}
                            className="min-h-[40px] px-2.5 py-1.5 text-xs border border-[#DCD8CE] rounded-xl bg-white max-w-[160px]"
                          >
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              setConfirmRemoveUid((prev) => (prev === m.uid ? null : m.uid))
                            }
                            aria-label={`Remove ${m.displayName}`}
                            title="Remove member"
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-stone-400 hover:text-red-700 rounded-xl hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {confirming && !isOwnerRow && (
                      <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-red-800 font-medium">
                          Remove {m.displayName} from active team?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveUid(null)}
                            disabled={isRemoving}
                            className="min-h-[36px] px-3 py-1 text-xs font-semibold bg-white border border-stone-200 text-stone-700 rounded-lg hover:bg-stone-50"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m)}
                            disabled={isRemoving}
                            className="min-h-[36px] px-3 py-1 text-xs font-semibold bg-red-700 text-white rounded-lg hover:bg-red-800 disabled:opacity-60"
                          >
                            {isRemoving ? 'Removing...' : 'Confirm Remove'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#ECE9E1] pt-5">
            <h3 className="text-sm font-display font-bold text-stone-900">
              Downloadable Setup Guide &amp; Business Backup
            </h3>
            <p className="text-xs text-stone-500 mt-1">
              Download the step-by-step install/run guide or export a complete JSON backup of all your business data.
            </p>
            <div className="mt-3 flex flex-col sm:flex-row flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => downloadFile('SETUP_GUIDE.md', SETUP_GUIDE_TEXT, 'text/markdown')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Download SETUP_GUIDE.md
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `${business.name.replace(/\s+/g, '_')}_backup.json`,
                    JSON.stringify({ business, roles, ...allDataBackup }, null, 2),
                    'application/json',
                  )
                }
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold border border-[#DCD8CE] text-stone-800 rounded-xl hover:bg-[#FAF9F6] whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export Business Backup (JSON)
              </button>
            </div>
          </div>
        </div>
      </div>

      <BottomSheetModal
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        maxWidthClass="max-w-2xl"
        title={editingRole ? `Edit Role · ${editingRole.name}` : 'Create Custom Role'}
        subtitle="Toggle exact View, Add/Edit, and Delete permissions per business module"
      >
        <form onSubmit={handleSaveRole} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">Role Name</label>
              <input
                type="text"
                required
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="e.g., Feri Supervisor, Billing Clerk"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Description</label>
              <input
                type="text"
                value={roleDesc}
                onChange={(e) => setRoleDesc(e.target.value)}
                placeholder="Short role responsibility"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
          </div>

          <div className="border border-[#E7E4DC] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[360px]">
              <thead className="bg-[#FAF9F6] border-b border-[#E7E4DC] text-stone-500">
                <tr>
                  <th className="py-2.5 px-3">Module</th>
                  <th className="py-2.5 px-2 sm:px-3 text-center">View</th>
                  <th className="py-2.5 px-2 sm:px-3 text-center">Add/Edit</th>
                  <th className="py-2.5 px-2 sm:px-3 text-center">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1]">
                {MODULE_GROUPS.map((mod) => (
                  <tr key={mod.label}>
                    <td className="py-1.5 px-3 font-semibold text-stone-800">{mod.label}</td>
                    {([mod.viewKey, mod.writeKey, mod.deleteKey] as const).map((key) => (
                      <td key={key} className="p-0 text-center">
                        <label className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rolePerms[key]}
                            onChange={(e) =>
                              setRolePerms((prev) => ({
                                ...prev,
                                [key]: e.target.checked,
                              }))
                            }
                            className="w-5 h-5 rounded border-stone-300 text-amber-600 focus:ring-amber-600"
                          />
                        </label>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRoleModalOpen(false)}
              className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl hover:bg-[#FAF9F6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800"
            >
              {busy ? 'Saving...' : 'Save Role Permissions'}
            </button>
          </div>
        </form>
      </BottomSheetModal>
    </div>
  );
};
