import React, { useState } from 'react';
import { Download, Edit2, Eye, EyeOff, Plus, Shield, Trash2, UserPlus } from 'lucide-react';
import {
  createWorkerAccount,
  deleteInvite,
  saveRoleDefinition,
  updateMemberRole,
} from '../lib/businessService';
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
4. Enable Google Provider under Authentication -> Providers -> Google, and add your Vercel URL to Authentication -> URL Configuration -> Redirect URLs.

## 2. Free Vercel Deployment
1. Push this project to GitHub and import it in https://vercel.com.
2. vercel.json is already configured for Vite + SPA routing.
3. Add VITE_DB_PROVIDER, VITE_SUPABASE_URL, and VITE_SUPABASE_ANON_KEY in Vercel -> Project Settings -> Environment Variables.
4. Click Deploy to go live on HTTPS for mobile & desktop.

## 3. Run Locally
\`\`\`bash
npm install
npm run dev
\`\`\`
Open http://localhost:3000 in your browser.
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
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [workerPassword, setWorkerPassword] = useState('');
  const [showWorkerPassword, setShowWorkerPassword] = useState(false);
  const [inviteRoleId, setInviteRoleId] = useState(defaultWorkerRoleId);
  const [workerMsg, setWorkerMsg] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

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
      await saveRoleDefinition(business.id, members, {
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
    if (!role || !inviteEmail.trim() || !inviteName.trim() || workerPassword.length < 6) return;
    setWorkerMsg(null);
    setBusy(true);
    try {
      const res = await createWorkerAccount(
        business.id,
        business.name,
        uid,
        role,
        inviteEmail,
        workerPassword,
        inviteName,
      );
      setWorkerPassword('');
      setInviteEmail('');
      setInviteName('');
      setWorkerMsg({
        type: res.status === 'pending_email_confirm' ? 'warn' : 'ok',
        text: res.message,
      });
    } catch (err) {
      setWorkerPassword('');
      setWorkerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to create worker login.',
      });
    } finally {
      setBusy(false);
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
      <div className="bg-[#181614] text-white rounded-2xl p-4 sm:p-6">
        <div className="text-xs font-medium text-amber-400">
          Owner-Controlled Staff Logins
        </div>
        <h3 className="mt-1 text-lg font-display font-bold text-white">
          3-Step Worker Account Setup
        </h3>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="md:border-r md:border-stone-800 md:pr-4">
            <div className="font-semibold text-white">1. Pick or Create a Role</div>
            <p className="mt-1 text-stone-300 leading-relaxed">
              Owner gets full Add, Edit &amp; Delete. Production Manager sees only Production. Packing Manager sees only Packing. Custom Roles let you pick exact module checkboxes.
            </p>
          </div>
          <div className="md:border-r md:border-stone-800 md:pr-4">
            <div className="font-semibold text-white">2. Set Worker Email &amp; Password</div>
            <p className="mt-1 text-stone-300 leading-relaxed">
              Create each worker&apos;s Email &amp; Password directly below. Self-signup is disabled so only Owner-approved workers can access your business.
            </p>
          </div>
          <div>
            <div className="font-semibold text-white">3. Direct Work Page Login</div>
            <p className="mt-1 text-stone-300 leading-relaxed">
              When a worker signs in with that email and password, they go straight to their assigned work screen without any Join Business or Create Business prompts.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ECE9E1] pb-4">
          <div>
            <h3 className="text-base font-display font-bold text-stone-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-700" />
              Roles & Permission Matrix
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Customize Owner, Production, Packing, or create new Custom Roles with exact View / Add-Update / Delete controls.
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
              <div key={role.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6">
          <h3 className="text-sm font-display font-bold text-stone-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-stone-600" />
            Create Worker Login (Email &amp; Password)
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Set a worker&apos;s email, password, and role. They sign in directly with these credentials and open only their assigned work page.
          </p>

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
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Worker Login Email</label>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="worker@example.com"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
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
                  className="w-full min-h-[44px] pl-3 pr-11 py-2 text-sm border border-[#DCD8CE] rounded-xl"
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
              {busy ? 'Creating Worker Account...' : 'Create Worker Login & Assign Role'}
            </button>
          </form>

          {invites.length > 0 && (
            <div className="mt-5 border-t border-[#ECE9E1] pt-4">
              <div className="text-xs font-semibold text-stone-700 mb-2">
                Staff Assignments ({invites.length})
              </div>
              <div className="divide-y divide-[#ECE9E1]">
                {invites.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-stone-900 truncate">
                        {inv.displayName} · {inv.roleName}
                      </div>
                      <div className="text-stone-500 truncate">
                        {inv.email} · {inv.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteInvite(inv.id)}
                      className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-stone-400 hover:text-red-700 shrink-0 rounded-lg hover:bg-red-50"
                      title="Remove invite"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6 space-y-5">
          <div>
            <h3 className="text-sm font-display font-bold text-stone-900">Active Team Members</h3>
            <div className="divide-y divide-[#ECE9E1] mt-3">
              {members.map((m) => (
                <div key={m.uid} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-stone-900 truncate">{m.displayName}</div>
                    <div className="text-stone-500 truncate">{m.email}</div>
                  </div>
                  {m.uid === business.ownerId ? (
                    <span className="font-semibold text-amber-700 shrink-0">Owner</span>
                  ) : (
                    <select
                      value={m.roleId}
                      onChange={(e) => {
                        const r = roles.find((x) => x.id === e.target.value);
                        if (r) updateMemberRole(business.id, m, r, m.status);
                      }}
                      className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 text-xs border border-[#DCD8CE] rounded-xl bg-white"
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-[#ECE9E1] pt-5">
            <h3 className="text-sm font-display font-bold text-stone-900">
              Downloadable Setup Guide & Business Backup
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
