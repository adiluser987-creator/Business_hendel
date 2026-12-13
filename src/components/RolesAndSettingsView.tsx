import React, { useState } from 'react';
import { Download, Edit2, Plus, Shield, Trash2, UserPlus } from 'lucide-react';
import {
  createTeamInvite,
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

const SETUP_GUIDE_TEXT = `# NamkeenFlow — Complete Installation & Run Guide

## Prerequisites
- Node.js v18+ (recommended v20 LTS)
- npm v9+
- A Firebase project with Firestore & Google Authentication enabled

## 1. Install Dependencies
\`\`\`bash
npm install
\`\`\`

## 2. Configure Firebase
1. Ensure \`firebase-applet-config.json\` is in the project root with your Firebase Web App config.
2. Enable **Google Sign-In** in Firebase Console -> Authentication -> Sign-in method.
3. Deploy the security rules in \`firestore.rules\` via Firebase CLI:
   \`\`\`bash
   npm install -g firebase-tools
   firebase login
   firebase deploy --only firestore:rules
   \`\`\`

## 3. Run in Development
\`\`\`bash
npm run dev
\`\`\`
Open http://localhost:3000 in your browser.

## 4. Build for Production
\`\`\`bash
npm run build
npm run preview
\`\`\`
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

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState(roles[1]?.id || roles[0]?.id || '');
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

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const role = roles.find((r) => r.id === (inviteRoleId || roles[0]?.id));
    if (!role || !inviteEmail.trim() || !inviteName.trim()) return;
    setBusy(true);
    try {
      await createTeamInvite(business.id, business.name, uid, role, inviteEmail, inviteName);
      setInviteEmail('');
      setInviteName('');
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
    <div className="space-y-6">
      <div className="bg-white border border-[#E7E4DC] rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE9E1] pb-4">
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Custom Role
          </button>
        </div>

        <div className="divide-y divide-[#ECE9E1] mt-2">
          {roles.map((role) => {
            const canEdit = role.baseType !== 'owner';
            return (
              <div key={role.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#DCD8CE] rounded-xl hover:bg-[#FAF9F6] whitespace-nowrap shrink-0"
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-6">
          <h3 className="text-sm font-display font-bold text-stone-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-stone-600" />
            Invite Worker / Staff Member
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Enter their Google email and pick a role. When they sign in, they automatically join with those exact permissions.
          </p>

          <form onSubmit={handleInviteSubmit} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">Staff Name</label>
              <input
                type="text"
                required
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="e.g., Suresh (Production)"
                className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Google Email</label>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="worker@gmail.com"
                className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Assign Role</label>
              <select
                value={inviteRoleId}
                onChange={(e) => setInviteRoleId(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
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
              className="w-full py-2.5 px-4 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700"
            >
              {busy ? 'Sending Invite...' : 'Create Staff Invite'}
            </button>
          </form>

          {invites.length > 0 && (
            <div className="mt-5 border-t border-[#ECE9E1] pt-4">
              <div className="text-xs font-semibold text-stone-700 mb-2">
                Invitations ({invites.length})
              </div>
              <div className="divide-y divide-[#ECE9E1]">
                {invites.map((inv) => (
                  <div key={inv.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-stone-900">
                        {inv.displayName} · {inv.roleName}
                      </div>
                      <div className="text-stone-500">
                        {inv.email} · {inv.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteInvite(inv.id)}
                      className="p-1 text-stone-400 hover:text-red-700"
                      title="Remove invite"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="text-sm font-display font-bold text-stone-900">Active Team Members</h3>
            <div className="divide-y divide-[#ECE9E1] mt-3">
              {members.map((m) => (
                <div key={m.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-stone-900">{m.displayName}</div>
                    <div className="text-stone-500">{m.email}</div>
                  </div>
                  {m.uid === business.ownerId ? (
                    <span className="font-semibold text-amber-700">Owner</span>
                  ) : (
                    <select
                      value={m.roleId}
                      onChange={(e) => {
                        const r = roles.find((x) => x.id === e.target.value);
                        if (r) updateMemberRole(business.id, m, r, m.status);
                      }}
                      className="px-2.5 py-1.5 text-xs border border-[#DCD8CE] rounded-lg bg-white"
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
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => downloadFile('SETUP_GUIDE.md', SETUP_GUIDE_TEXT, 'text/markdown')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 whitespace-nowrap shrink-0"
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#DCD8CE] text-stone-800 rounded-xl hover:bg-[#FAF9F6] whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export Business Backup (JSON)
              </button>
            </div>
          </div>
        </div>
      </div>

      {roleModalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E7E4DC] rounded-2xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-display font-bold text-stone-900">
              {editingRole ? `Edit Role · ${editingRole.name}` : 'Create Custom Role'}
            </h3>
            <form onSubmit={handleSaveRole} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Role Name</label>
                  <input
                    type="text"
                    required
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder="e.g., Feri Supervisor, Billing Clerk"
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Description</label>
                  <input
                    type="text"
                    value={roleDesc}
                    onChange={(e) => setRoleDesc(e.target.value)}
                    placeholder="Short role responsibility"
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
                  />
                </div>
              </div>

              <div className="border border-[#E7E4DC] rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] border-b border-[#E7E4DC] text-stone-500">
                    <tr>
                      <th className="py-2.5 px-3">Module</th>
                      <th className="py-2.5 px-3 text-center">View</th>
                      <th className="py-2.5 px-3 text-center">Add / Update</th>
                      <th className="py-2.5 px-3 text-center">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE9E1]">
                    {MODULE_GROUPS.map((mod) => (
                      <tr key={mod.label}>
                        <td className="py-2.5 px-3 font-semibold text-stone-800">{mod.label}</td>
                        {([mod.viewKey, mod.writeKey, mod.deleteKey] as const).map((key) => (
                          <td key={key} className="py-2.5 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={rolePerms[key]}
                              onChange={(e) =>
                                setRolePerms((prev) => ({
                                  ...prev,
                                  [key]: e.target.checked,
                                }))
                              }
                              className="rounded border-stone-300 text-amber-600 focus:ring-amber-600"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRoleModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800"
                >
                  {busy ? 'Saving...' : 'Save Role Permissions'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
