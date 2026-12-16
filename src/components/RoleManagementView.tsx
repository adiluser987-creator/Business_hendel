import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Edit2,
  Eye,
  Hash,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  createWorkerAccount,
  deleteInvite,
  deleteRoleDefinition,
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
  EMPTY_CUSTOM_PERMISSIONS,
  PermissionKey,
  PermissionMap,
  RoleDefinition,
  TimestampLike,
} from '../types/business';
import { BottomSheetModal } from './BottomSheetModal';
import { BrandLogo } from './BrandLogo';

interface RoleManagementViewProps {
  business: Business;
  uid: string;
  roles: RoleDefinition[];
  members: BusinessMember[];
  invites: BusinessInvite[];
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

function formatDateTime(ts: TimestampLike): string {
  if (!ts) return '—';
  let date: Date | null = null;
  if (typeof ts === 'string') {
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  } else if (ts instanceof Date) {
    date = ts;
  } else if (typeof ts === 'object' && 'toDate' in ts && typeof ts.toDate === 'function') {
    date = ts.toDate();
  }
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export const RoleManagementView: React.FC<RoleManagementViewProps> = ({
  business,
  uid,
  roles,
  members,
  invites,
}) => {
  const [activeTab, setActiveTab] = useState<'workers' | 'roles'>('workers');
  const [searchTerm, setSearchTerm] = useState('');

  // Add Worker (PIN) Modal State
  const [addWorkerOpen, setAddWorkerOpen] = useState(false);
  const defaultWorkerRoleId =
    roles.find((r) => r.baseType !== 'owner')?.id || roles[0]?.id || '';
  const [workerName, setWorkerName] = useState('');
  const [staffIdInput, setStaffIdInput] = useState('');
  const [staffPinInput, setStaffPinInput] = useState(() => generateSixDigitPin());
  const [workerRoleId, setWorkerRoleId] = useState(defaultWorkerRoleId);
  const [workerMsg, setWorkerMsg] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [lastCreatedShare, setLastCreatedShare] = useState<{
    name: string;
    roleName: string;
    factoryCode: string;
    staffId: string;
    pin: string;
    link: string;
  } | null>(null);

  // Worker Details & Permanent Delete State
  const [detailWorkerUid, setDetailWorkerUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState('');

  // Role Create/Edit Modal & Delete State
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [roleBaseType, setRoleBaseType] = useState<BaseRoleType>('custom');
  const [rolePerms, setRolePerms] = useState<PermissionMap>(EMPTY_CUSTOM_PERMISSIONS);
  const [confirmDeleteRoleId, setConfirmDeleteRoleId] = useState<string | null>(null);
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const factoryCode = useMemo(() => getBusinessShortCode(business.id), [business.id]);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members],
  );

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return activeMembers;
    return activeMembers.filter((m) => {
      const parsed = parseStaffAuthEmail(m.email);
      const idStr = parsed.isStaffPin ? parsed.staffId : m.email;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.roleName.toLowerCase().includes(q) ||
        idStr.toLowerCase().includes(q)
      );
    });
  }, [activeMembers, searchTerm]);

  const pendingInvites = useMemo(
    () =>
      invites.filter(
        (inv) =>
          inv.status === 'pending' &&
          !activeMembers.some((m) => m.email.toLowerCase() === inv.email.toLowerCase()),
      ),
    [invites, activeMembers],
  );

  const detailWorker = useMemo(
    () => activeMembers.find((m) => m.uid === detailWorkerUid) || null,
    [activeMembers, detailWorkerUid],
  );

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  const openAddWorkerModal = () => {
    setWorkerMsg(null);
    setWorkerName('');
    setStaffIdInput('');
    setStaffPinInput(generateSixDigitPin());
    setWorkerRoleId(defaultWorkerRoleId);
    setAddWorkerOpen(true);
  };

  const handleCreateWorkerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const role = roles.find((r) => r.id === (workerRoleId || defaultWorkerRoleId));
    if (!role || !workerName.trim()) return;

    const cleanStaff = sanitizeStaffId(staffIdInput);
    const pin = staffPinInput.trim();
    if (!cleanStaff || pin.length < 6) {
      setWorkerMsg({
        type: 'err',
        text: 'Enter a Mobile No. or Staff ID and at least a 6-digit PIN.',
      });
      return;
    }

    const staffAuthEmail = buildStaffAuthEmail(business.id, cleanStaff);
    setWorkerMsg(null);
    setLastCreatedShare(null);
    setBusy(true);

    try {
      const res = await createWorkerAccount(
        business.id,
        business.name,
        uid,
        role,
        staffAuthEmail,
        pin,
        workerName,
      );

      if (res.status === 'active') {
        setLastCreatedShare({
          name: workerName.trim(),
          roleName: role.name,
          factoryCode,
          staffId: cleanStaff,
          pin,
          link: buildStaffLoginUrl(business.id, cleanStaff),
        });
      }

      setWorkerName('');
      setStaffIdInput('');
      setStaffPinInput(generateSixDigitPin());
      setWorkerMsg({
        type: res.status === 'pending_email_confirm' ? 'warn' : 'ok',
        text: res.message,
      });
    } catch (err) {
      setWorkerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to create worker PIN login.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePermanentDeleteWorker = async (worker: BusinessMember) => {
    setActionErr('');
    setDeletingUid(worker.uid);
    try {
      await removeBusinessMember(business.id, business.ownerId, worker);
      setConfirmDeleteUid(null);
      if (detailWorkerUid === worker.uid) {
        setDetailWorkerUid(null);
      }
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'Could not permanently delete this worker.',
      );
    } finally {
      setDeletingUid(null);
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

  const handleDeleteRole = async (role: RoleDefinition) => {
    setActionErr('');
    setDeletingRoleId(role.id);
    try {
      await deleteRoleDefinition(business.id, role.id);
      setConfirmDeleteRoleId(null);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Could not delete this role.');
    } finally {
      setDeletingRoleId(null);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Royal Plum Hero Command Banner */}
      <div className="bg-gradient-to-br from-[#2B0854] via-[#220644] to-[#16032E] text-white rounded-2xl p-4 sm:p-6 shadow-[0_12px_30px_rgba(37,8,71,0.16)] border border-purple-900/50">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <BrandLogo size="md" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-amber-300">
                {business.name} · Admin Control
              </div>
              <h2 className="mt-0.5 text-lg sm:text-2xl font-display font-bold text-white tracking-tight">
                Role &amp; Worker Management
              </h2>
              <p className="mt-1 text-xs text-purple-100/80 leading-relaxed">
                Assign Worker PIN logins, inspect complete staff access &amp; permissions, and permanently delete removed workers.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2 bg-[#16032E]/80 border border-purple-400/25 rounded-xl px-3.5 py-2">
              <div className="text-xs">
                <span className="text-purple-200/75">Factory Code: </span>
                <span className="font-mono tabular-nums font-bold text-amber-300 tracking-wider">
                  {factoryCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => copyText('rm_factory_code', factoryCode)}
                className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-purple-200 hover:text-white hover:bg-purple-900/60"
                aria-label="Copy factory code"
                title="Copy Factory Code"
              >
                {copiedKey === 'rm_factory_code' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={openAddWorkerModal}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-600 transition-colors whitespace-nowrap shadow-xs"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Add Worker (PIN)</span>
            </button>

            <button
              type="button"
              onClick={openCreateRole}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white/10 text-white border border-white/20 rounded-xl hover:bg-white/15 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-amber-300" />
              <span>New Role</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-xs">
          <div>
            <div className="text-purple-200/70">Active Team</div>
            <div className="mt-0.5 text-lg sm:text-xl font-display font-bold font-mono tabular-nums text-white">
              {activeMembers.length}
            </div>
          </div>
          <div>
            <div className="text-purple-200/70">PIN Workers</div>
            <div className="mt-0.5 text-lg sm:text-xl font-display font-bold font-mono tabular-nums text-amber-300">
              {activeMembers.filter((m) => parseStaffAuthEmail(m.email).isStaffPin).length}
            </div>
          </div>
          <div>
            <div className="text-purple-200/70">Defined Roles</div>
            <div className="mt-0.5 text-lg sm:text-xl font-display font-bold font-mono tabular-nums text-white">
              {roles.length}
            </div>
          </div>
        </div>
      </div>

      {actionErr && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{actionErr}</span>
        </div>
      )}

      {/* Segmented Navigation + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:inline-flex gap-1 p-1 bg-[#EAE7DF] rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('workers')}
            className={`min-h-[42px] px-4 py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              activeTab === 'workers'
                ? 'bg-white text-[#2B0854] shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Workers &amp; Details ({activeMembers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('roles')}
            className={`min-h-[42px] px-4 py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              activeTab === 'roles'
                ? 'bg-white text-[#2B0854] shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Roles &amp; Permissions ({roles.length})</span>
          </button>
        </div>

        {activeTab === 'workers' && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search worker, Staff ID, role..."
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-xs bg-white border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3C0D73]"
            />
          </div>
        )}
      </div>

      {/* Last Created Worker Share Card (if recently created) */}
      {lastCreatedShare && (
        <div className="bg-[#FAF8FC] border border-[#D8CFE4] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#2B0854]">
                Worker PIN Ready to Share · {lastCreatedShare.name}
              </div>
              <div className="text-xs text-stone-600 mt-0.5">
                Assigned Role: <strong className="text-stone-900">{lastCreatedShare.roleName}</strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLastCreatedShare(null)}
              className="text-xs font-medium text-stone-500 hover:text-stone-800 px-2 py-1"
            >
              Dismiss
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 bg-white border border-[#E6DFEF] rounded-xl p-3 text-xs font-mono">
            <div>
              <div className="text-[11px] font-sans text-stone-500">Factory Code</div>
              <div className="font-bold text-stone-900 mt-0.5">{lastCreatedShare.factoryCode}</div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-stone-500">Staff ID</div>
              <div className="font-bold text-stone-900 mt-0.5 truncate">{lastCreatedShare.staffId}</div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-stone-500">6-Digit PIN</div>
              <div className="font-bold text-[#2B0854] mt-0.5">{lastCreatedShare.pin}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyText('banner_link', lastCreatedShare.link)}
              className="min-h-[42px] px-3.5 py-2 text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] inline-flex items-center gap-1.5"
            >
              {copiedKey === 'banner_link' ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Link2 className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>{copiedKey === 'banner_link' ? 'Link Copied' : 'Copy 1-Tap Login Link'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                copyText(
                  'banner_msg',
                  `MS Namkeen Worker Login\nLink: ${lastCreatedShare.link}\nFactory Code: ${lastCreatedShare.factoryCode}\nStaff ID: ${lastCreatedShare.staffId}\nPIN: ${lastCreatedShare.pin}`,
                )
              }
              className="min-h-[42px] px-3.5 py-2 text-xs font-semibold border border-[#D8CFE4] bg-white text-stone-800 rounded-xl hover:bg-stone-50 inline-flex items-center gap-1.5"
            >
              {copiedKey === 'banner_msg' ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === 'banner_msg' ? 'Message Copied!' : 'Copy Full Message'}</span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'workers' ? (
        <div className="space-y-4">
          {/* Worker Directory Cards */}
          <div className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[#ECE9E1] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-display font-bold text-stone-900">
                  All Workers &amp; Team Members
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Tap Details to inspect permissions, login credentials, or permanently delete a worker.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold text-stone-500">
                {filteredMembers.length} shown
              </span>
            </div>

            {filteredMembers.length === 0 ? (
              <div className="p-10 text-center text-xs text-stone-500">
                No matching workers found. Add a Worker PIN login using the button above.
              </div>
            ) : (
              <div className="divide-y divide-[#ECE9E1]">
                {filteredMembers.map((m) => {
                  const isOwnerRow = m.uid === business.ownerId;
                  const parsed = parseStaffAuthEmail(m.email);
                  const confirming = confirmDeleteUid === m.uid;
                  const isDeleting = deletingUid === m.uid;
                  const enabledModulesCount = MODULE_GROUPS.filter(
                    (g) => m.permissions[g.viewKey],
                  ).length;

                  return (
                    <div key={m.uid} className="p-4 sm:px-6 space-y-3 hover:bg-[#FAF9F6]/60 transition-colors">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm sm:text-base font-display font-bold text-stone-900 truncate">
                              {m.displayName}
                            </span>
                            <span className="text-xs font-semibold text-[#2B0854]">
                              · {m.roleName}
                            </span>
                            {isOwnerRow && (
                              <span className="text-[11px] font-semibold text-amber-700 inline-flex items-center gap-1">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                Business Admin
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
                            <span className="inline-flex items-center gap-1 font-mono">
                              {parsed.isStaffPin ? (
                                <>
                                  <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                                  <span>Staff ID: {parsed.staffId} (PIN)</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3.5 h-3.5 text-[#2B0854]" />
                                  <span>{m.email} (Google)</span>
                                </>
                              )}
                            </span>
                            <span>
                              Access:{' '}
                              <strong className="text-stone-700 font-medium">
                                {isOwnerRow
                                  ? 'Full Admin'
                                  : `${enabledModulesCount} module${enabledModulesCount === 1 ? '' : 's'}`}
                              </strong>
                            </span>
                            <span className="hidden sm:inline">
                              Added: {formatDateTime(m.createdAt)}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActionErr('');
                              setDetailWorkerUid(m.uid);
                            }}
                            className="min-h-[42px] px-3 py-2 text-xs font-semibold border border-[#DCD8CE] bg-white text-stone-800 rounded-xl hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#2B0854]" />
                            <span>Full Details</span>
                          </button>

                          {parsed.isStaffPin && (
                            <button
                              type="button"
                              onClick={() =>
                                copyText(
                                  `link_${m.uid}`,
                                  buildStaffLoginUrl(business.id, parsed.staffId),
                                )
                              }
                              className="min-h-[42px] px-3 py-2 text-xs font-semibold border border-[#DCD8CE] bg-white text-stone-800 rounded-xl hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              {copiedKey === `link_${m.uid}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Link2 className="w-3.5 h-3.5 text-amber-600" />
                              )}
                              <span>{copiedKey === `link_${m.uid}` ? 'Copied' : '1-Tap Link'}</span>
                            </button>
                          )}

                          {!isOwnerRow && (
                            <>
                              <select
                                value={m.roleId}
                                onChange={(e) => {
                                  const r = roles.find((x) => x.id === e.target.value);
                                  if (r) updateMemberRole(business.id, m, r, 'active');
                                }}
                                aria-label={`Role for ${m.displayName}`}
                                className="min-h-[42px] px-3 py-2 text-xs font-semibold border border-[#DCD8CE] rounded-xl bg-white max-w-[170px]"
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
                                  setConfirmDeleteUid((prev) => (prev === m.uid ? null : m.uid))
                                }
                                className="min-h-[42px] px-3 py-2 text-xs font-semibold text-red-700 border border-red-200 bg-red-50/60 hover:bg-red-100 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                                title="Permanent delete worker"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {confirming && !isOwnerRow && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                          <div className="text-red-800">
                            <strong className="font-semibold">Permanent Delete {m.displayName}?</strong>{' '}
                            This immediately revokes access and removes this worker account from {business.name}.
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUid(null)}
                              disabled={isDeleting}
                              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold bg-white border border-stone-200 text-stone-700 rounded-lg hover:bg-stone-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePermanentDeleteWorker(m)}
                              disabled={isDeleting}
                              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold bg-red-700 text-white rounded-lg hover:bg-red-800 disabled:opacity-60"
                            >
                              {isDeleting ? 'Deleting...' : 'Permanent Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Assignments (if any) */}
          {pendingInvites.length > 0 && (
            <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6">
              <h3 className="text-sm font-display font-bold text-stone-900">
                Pending Worker Setups ({pendingInvites.length})
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Workers waiting for their first PIN sign-in.
              </p>
              <div className="divide-y divide-[#ECE9E1] mt-3">
                {pendingInvites.map((inv) => {
                  const parsed = parseStaffAuthEmail(inv.email);
                  return (
                    <div
                      key={inv.id}
                      className="py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-stone-900 truncate">
                          {inv.displayName} · {inv.roleName}
                        </div>
                        <div className="text-stone-500 truncate mt-0.5 font-mono">
                          {parsed.isStaffPin ? `Staff ID: ${parsed.staffId} (PIN)` : inv.email}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteInvite(inv.id)}
                        className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-xl hover:bg-red-50 inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Roles & Permission Matrix Tab */
        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#ECE9E1] pb-4">
            <div>
              <h3 className="text-base font-display font-bold text-stone-900 flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#2B0854]" />
                Roles &amp; Permission Matrix
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Configure exact View, Add/Edit, and Delete access for every worker role.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateRole}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Custom Role
            </button>
          </div>

          <div className="divide-y divide-[#ECE9E1] mt-2">
            {roles.map((role) => {
              const canEdit = role.baseType !== 'owner';
              const canDelete = role.baseType === 'custom';
              const assignedCount = activeMembers.filter((m) => m.roleId === role.id).length;
              const confirmingDelete = confirmDeleteRoleId === role.id;
              const isDeletingRole = deletingRoleId === role.id;

              return (
                <div key={role.id} className="py-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-stone-900">
                        {role.name}{' '}
                        <span className="text-xs font-normal text-stone-500 capitalize">
                          · {role.baseType} · {assignedCount} member{assignedCount === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5">{role.description}</div>
                    </div>

                    {canEdit ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditRole(role)}
                          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#DCD8CE] rounded-xl hover:bg-[#FAF9F6] whitespace-nowrap"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Edit Permissions
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteRoleId((prev) => (prev === role.id ? null : role.id))
                            }
                            disabled={assignedCount > 0}
                            title={
                              assignedCount > 0
                                ? 'Reassign workers before deleting this role'
                                : 'Delete custom role'
                            }
                            className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center text-red-700 border border-red-200 rounded-xl hover:bg-red-50 disabled:opacity-40"
                            aria-label={`Delete role ${role.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-700 shrink-0">
                        Full Admin Access
                      </span>
                    )}
                  </div>

                  {confirmingDelete && canDelete && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-red-800 font-medium">
                        Delete custom role &ldquo;{role.name}&rdquo;?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRoleId(null)}
                          className="min-h-[36px] px-3 py-1 font-semibold bg-white border border-stone-200 text-stone-700 rounded-lg"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRole(role)}
                          disabled={isDeletingRole}
                          className="min-h-[36px] px-3 py-1 font-semibold bg-red-700 text-white rounded-lg hover:bg-red-800"
                        >
                          {isDeletingRole ? 'Deleting...' : 'Confirm Delete'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal 1: Add Worker (PIN Provided by Admin) */}
      <BottomSheetModal
        open={addWorkerOpen}
        onClose={() => setAddWorkerOpen(false)}
        maxWidthClass="max-w-md"
        title="Add Worker with PIN"
        subtitle={`Factory Code: ${factoryCode} · Worker signs in directly to their assigned screen`}
      >
        <form onSubmit={handleCreateWorkerSubmit} className="space-y-4">
          {workerMsg && (
            <div
              className={`p-3 rounded-xl text-xs leading-relaxed border ${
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

          <div>
            <label className="block text-xs font-medium text-stone-700">Worker Name</label>
            <input
              type="text"
              required
              maxLength={80}
              value={workerName}
              onChange={(e) => setWorkerName(e.target.value)}
              placeholder="e.g., Suresh (Production)"
              className="mt-1 w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3C0D73]"
            />
          </div>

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
              className="mt-1 w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3C0D73]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-stone-700">6-Digit PIN</label>
              <button
                type="button"
                onClick={() => setStaffPinInput(generateSixDigitPin())}
                className="text-xs font-semibold text-[#2B0854] hover:text-[#41107B] inline-flex items-center gap-1 py-0.5"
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
              className="mt-1 w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums tracking-widest border border-[#DCD8CE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3C0D73]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">Assign Role</label>
            <select
              value={workerRoleId || defaultWorkerRoleId}
              onChange={(e) => setWorkerRoleId(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAddWorkerOpen(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-5 py-2 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700 disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
            >
              <Hash className="w-3.5 h-3.5" />
              <span>{busy ? 'Creating PIN...' : 'Create Worker PIN'}</span>
            </button>
          </div>
        </form>
      </BottomSheetModal>

      {/* Modal 2: Full Worker Details + Permission Inspection + Permanent Delete */}
      <BottomSheetModal
        open={Boolean(detailWorker)}
        onClose={() => setDetailWorkerUid(null)}
        maxWidthClass="max-w-2xl"
        title={detailWorker ? `${detailWorker.displayName} · Worker Profile` : 'Worker Details'}
        subtitle={
          detailWorker
            ? `Role: ${detailWorker.roleName} · Status: ${detailWorker.status}`
            : undefined
        }
      >
        {detailWorker && (() => {
          const isOwnerRow = detailWorker.uid === business.ownerId;
          const parsed = parseStaffAuthEmail(detailWorker.email);
          const roleObj = roles.find((r) => r.id === detailWorker.roleId);
          const loginLink = parsed.isStaffPin
            ? buildStaffLoginUrl(business.id, parsed.staffId)
            : '';
          const isDeleting = deletingUid === detailWorker.uid;
          const confirming = confirmDeleteUid === detailWorker.uid;

          return (
            <div className="space-y-5">
              {/* Identity & Credentials Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#FAF8FC] border border-[#E6DFEF] rounded-xl p-4 text-xs">
                <div>
                  <div className="text-stone-500">Worker Name</div>
                  <div className="mt-0.5 text-sm font-semibold text-stone-900">
                    {detailWorker.displayName}
                  </div>
                </div>
                <div>
                  <div className="text-stone-500">Login Method</div>
                  <div className="mt-0.5 text-sm font-semibold text-[#2B0854]">
                    {parsed.isStaffPin ? 'Worker with PIN (Admin Issued)' : 'Google Account'}
                  </div>
                </div>
                <div>
                  <div className="text-stone-500">
                    {parsed.isStaffPin ? 'Staff ID / Mobile' : 'Google Email'}
                  </div>
                  <div className="mt-0.5 font-mono font-semibold text-stone-900 break-all">
                    {parsed.isStaffPin ? parsed.staffId : detailWorker.email || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-stone-500">Factory Code</div>
                  <div className="mt-0.5 font-mono font-bold text-[#2B0854]">
                    {factoryCode}
                  </div>
                </div>
                <div>
                  <div className="text-stone-500">Added On</div>
                  <div className="mt-0.5 font-medium text-stone-800">
                    {formatDateTime(detailWorker.createdAt)}
                  </div>
                </div>
                <div>
                  <div className="text-stone-500">Last Updated</div>
                  <div className="mt-0.5 font-medium text-stone-800">
                    {formatDateTime(detailWorker.updatedAt)}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-stone-500">Account ID (UID)</div>
                  <div className="mt-0.5 font-mono text-[11px] text-stone-600 break-all">
                    {detailWorker.uid}
                  </div>
                </div>
              </div>

              {/* 1-Tap Login Link Share for PIN workers */}
              {parsed.isStaffPin && (
                <div className="p-3.5 rounded-xl border border-[#DCD4E6] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-stone-900">1-Tap Worker Login Link</div>
                    <div className="font-mono text-[11px] text-stone-500 truncate mt-0.5">
                      {loginLink}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(`modal_link_${detailWorker.uid}`, loginLink)}
                    className="min-h-[40px] px-3.5 py-2 text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    {copiedKey === `modal_link_${detailWorker.uid}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5 text-amber-300" />
                    )}
                    <span>
                      {copiedKey === `modal_link_${detailWorker.uid}` ? 'Copied!' : 'Copy Link'}
                    </span>
                  </button>
                </div>
              )}

              {/* Role Assignment Control */}
              {!isOwnerRow && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl border border-[#E7E4DC] bg-white">
                  <div>
                    <div className="text-xs font-semibold text-stone-900">Assigned Role</div>
                    <div className="text-[11px] text-stone-500 mt-0.5">
                      {roleObj?.description || 'Controls exactly which screens this worker sees.'}
                    </div>
                  </div>
                  <select
                    value={detailWorker.roleId}
                    onChange={(e) => {
                      const r = roles.find((x) => x.id === e.target.value);
                      if (r) updateMemberRole(business.id, detailWorker, r, 'active');
                    }}
                    className="min-h-[42px] px-3 py-2 text-xs font-semibold border border-[#DCD8CE] rounded-xl bg-white"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Full Effective Permissions Matrix */}
              <div>
                <div className="text-xs font-semibold text-stone-800 mb-2">
                  Active Module Permissions
                </div>
                <div className="border border-[#E7E4DC] rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[340px]">
                    <thead className="bg-[#FAF9F6] border-b border-[#E7E4DC] text-stone-500">
                      <tr>
                        <th className="py-2 px-3">Module</th>
                        <th className="py-2 px-2 text-center">View</th>
                        <th className="py-2 px-2 text-center">Add/Edit</th>
                        <th className="py-2 px-2 text-center">Delete</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECE9E1]">
                      {MODULE_GROUPS.map((mod) => (
                        <tr key={mod.label}>
                          <td className="py-2 px-3 font-medium text-stone-800">{mod.label}</td>
                          {([mod.viewKey, mod.writeKey, mod.deleteKey] as const).map((key) => {
                            const allowed = detailWorker.permissions[key];
                            return (
                              <td key={key} className="py-2 px-2 text-center">
                                {allowed ? (
                                  <span className="text-emerald-700 font-bold">Yes</span>
                                ) : (
                                  <span className="text-stone-300">—</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Permanent Delete Zone */}
              {!isOwnerRow && (
                <div className="border-t border-[#ECE9E1] pt-4">
                  {confirming ? (
                    <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-2.5 text-xs">
                      <div className="text-red-800 font-semibold">
                        Confirm Permanent Delete: {detailWorker.displayName}
                      </div>
                      <p className="text-red-700 leading-relaxed">
                        This permanently removes their access, workspace membership, and worker login record from {business.name}. This cannot be undone.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUid(null)}
                          disabled={isDeleting}
                          className="min-h-[40px] px-4 py-2 text-xs font-semibold bg-white border border-stone-200 text-stone-700 rounded-xl"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePermanentDeleteWorker(detailWorker)}
                          disabled={isDeleting}
                          className="min-h-[40px] px-4 py-2 text-xs font-semibold bg-red-700 text-white rounded-xl hover:bg-red-800 disabled:opacity-60"
                        >
                          {isDeleting ? 'Permanently Deleting...' : 'Yes, Permanently Delete Worker'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-xs text-stone-500">
                        Need to revoke access permanently?
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUid(detailWorker.uid)}
                        className="min-h-[44px] px-4 py-2 text-xs font-semibold text-red-700 border border-red-200 bg-red-50/70 hover:bg-red-100 rounded-xl inline-flex items-center justify-center gap-1.5"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Permanent Delete Worker</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </BottomSheetModal>

      {/* Modal 3: Create / Edit Role */}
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
                            className="w-5 h-5 rounded border-stone-300 text-[#2B0854] focus:ring-[#3C0D73]"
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
              className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E]"
            >
              {busy ? 'Saving...' : 'Save Role Permissions'}
            </button>
          </div>
        </form>
      </BottomSheetModal>
    </div>
  );
};
