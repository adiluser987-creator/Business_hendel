import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Boxes,
  Flame,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wheat,
  X,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { BrandLogo } from './components/BrandLogo';
import { CustomersLedgerView } from './components/CustomersLedgerView';
import { DashboardOverview } from './components/DashboardOverview';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeriView } from './components/FeriView';
import { InventoryView } from './components/InventoryView';
import { PackingView } from './components/PackingView';
import { PaymentsDueView } from './components/PaymentsDueView';
import { ProductionView } from './components/ProductionView';
import { RawMaterialsView } from './components/RawMaterialsView';
import { RoleManagementView } from './components/RoleManagementView';
import { RolesAndSettingsView } from './components/RolesAndSettingsView';
import { SellingView } from './components/SellingView';
import {
  acceptInvite,
  ensureUserProfile,
  findMemberBusinessIds,
  findOwnedBusinesses,
  findPendingInvites,
  signOutAccount,
  subscribeToAuth,
  subscribeToPackTypes,
  subscribeToWorkspaceCollections,
  subscribeToWorkspaceMeta,
  subscribeToWorkspaceOwnerData,
  switchActiveBusiness,
} from './lib/businessService';
import { isSupabaseMode } from './lib/backendConfig';
import { LanguageProvider, LanguageToggle, useLanguage } from './lib/i18n';
import {
  AppSection,
  AppUser,
  Business,
  BusinessInvite,
  BusinessMember,
  Customer,
  EMPTY_CUSTOM_PERMISSIONS,
  FeriTrip,
  LedgerEntry,
  MasterPackType,
  PackingOrder,
  PermissionMap,
  Product,
  ProductionOrder,
  RawMaterial,
  RawMaterialLog,
  RoleDefinition,
  Sale,
} from './types/business';

function AppShell() {
  const { t, lang } = useLanguage();
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeBusinessId, setActiveBusinessId] = useState('');
  const [ownedBusinesses, setOwnedBusinesses] = useState<Business[]>([]);
  const [setupLoading, setSetupLoading] = useState(false);
  const [setupError, setSetupError] = useState('');

  const [business, setBusiness] = useState<Business | null>(null);
  const [myMember, setMyMember] = useState<BusinessMember | null>(null);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [bizInvites, setBizInvites] = useState<BusinessInvite[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [rawLogs, setRawLogs] = useState<RawMaterialLog[]>([]);
  const [productionOrders, setProductionOrders] = useState<ProductionOrder[]>([]);
  const [packingOrders, setPackingOrders] = useState<PackingOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [feriTrips, setFeriTrips] = useState<FeriTrip[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [packTypes, setPackTypes] = useState<MasterPackType[]>([]);

  const [section, setSection] = useState<AppSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [previewRoleId, setPreviewRoleId] = useState<string>('');
  const [metaResolved, setMetaResolved] = useState({ biz: false, member: false });

  useEffect(() => {
    const unsub = subscribeToAuth(async (u) => {
      setUser(u);
      if (!u) {
        setActiveBusinessId('');
        setBusiness(null);
        setMyMember(null);
        setPackTypes([]);
        setMetaResolved({ biz: false, member: false });
        setAuthReady(true);
        return;
      }
        setSetupLoading(true);
        setSetupError('');
        try {
          const [profile, invites, owned, memberBizIds] = await Promise.all([
            ensureUserProfile(u),
            findPendingInvites(u.email || ''),
            findOwnedBusinesses(u.uid),
            findMemberBusinessIds(u.uid),
          ]);
          setOwnedBusinesses(owned);

          const validBizIds = new Set<string>([
            ...owned.map((b) => b.id),
            ...memberBizIds,
          ]);

          let resolvedBizId = profile.activeBusinessId;
          if (invites.length > 0) {
            await acceptInvite(u, invites[0]);
            resolvedBizId = invites[0].businessId;
          } else if (resolvedBizId && isSupabaseMode() && !validBizIds.has(resolvedBizId)) {
            const fallbackBizId = memberBizIds[0] || owned[0]?.id || '';
            resolvedBizId = fallbackBizId;
            await switchActiveBusiness(u.uid, fallbackBizId);
          } else if (resolvedBizId && validBizIds.size > 0 && !validBizIds.has(resolvedBizId)) {
            const fallbackBizId = memberBizIds[0] || owned[0]?.id || '';
            resolvedBizId = fallbackBizId;
            await switchActiveBusiness(u.uid, fallbackBizId);
          } else if (!resolvedBizId && memberBizIds.length > 0) {
            resolvedBizId = memberBizIds[0];
            await switchActiveBusiness(u.uid, resolvedBizId);
          } else if (!resolvedBizId && owned.length > 0) {
            resolvedBizId = owned[0].id;
            await switchActiveBusiness(u.uid, resolvedBizId);
          }

          setActiveBusinessId(resolvedBizId || '');
        } catch (err) {
          setSetupError(
            err instanceof Error
              ? err.message
              : 'Unable to load workspace data. Make sure supabase/schema.sql has been run in your Supabase SQL Editor.',
          );
        } finally {
          setSetupLoading(false);
          setAuthReady(true);
        }
      });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !activeBusinessId) {
      setMetaResolved({ biz: false, member: false });
      return;
    }
    setMetaResolved({ biz: false, member: false });
    return subscribeToWorkspaceMeta(activeBusinessId, user.uid, {
      onBusiness: (b) => {
        setBusiness(b);
        setMetaResolved((prev) => ({ ...prev, biz: true }));
      },
      onMember: (m) => {
        setMyMember(m);
        setMetaResolved((prev) => ({ ...prev, member: true }));
      },
      onRoles: setRoles,
    });
  }, [authReady, user, activeBusinessId]);

  const actualIsOwner = Boolean(
    user &&
      business &&
      (business.ownerId === user.uid || myMember?.baseType === 'owner'),
  );

  const actualPerms: PermissionMap = myMember?.permissions || EMPTY_CUSTOM_PERMISSIONS;

  const previewRole = useMemo(
    () => (actualIsOwner && previewRoleId ? roles.find((r) => r.id === previewRoleId) : undefined),
    [actualIsOwner, previewRoleId, roles],
  );

  const effectivePerms: PermissionMap = previewRole ? previewRole.permissions : actualPerms;
  const effectiveIsOwner = previewRole ? previewRole.baseType === 'owner' : actualIsOwner;
  const effectiveBaseType = previewRole ? previewRole.baseType : myMember?.baseType || 'owner';
  const effectiveRoleName = previewRole ? previewRole.name : myMember?.roleName || 'Owner';

  useEffect(() => {
    if (!authReady || !user || !activeBusinessId || !actualIsOwner) {
      setMembers([]);
      setBizInvites([]);
      return;
    }

    return subscribeToWorkspaceOwnerData(activeBusinessId, {
      onMembers: setMembers,
      onInvites: setBizInvites,
    });
  }, [authReady, user, activeBusinessId, actualIsOwner]);

  useEffect(() => {
    if (!authReady || !user || !activeBusinessId || !myMember) return;
    return subscribeToWorkspaceCollections(activeBusinessId, actualIsOwner, actualPerms, {
      onProducts: setProducts,
      onRawMaterials: setRawMaterials,
      onRawLogs: setRawLogs,
      onProductionOrders: setProductionOrders,
      onPackingOrders: setPackingOrders,
      onCustomers: setCustomers,
      onFeriTrips: setFeriTrips,
      onSales: setSales,
      onLedgerEntries: setLedgerEntries,
    });
  }, [authReady, user, activeBusinessId, myMember, actualIsOwner, actualPerms]);

  useEffect(() => {
    if (!authReady || !user || !activeBusinessId || !myMember) {
      setPackTypes([]);
      return;
    }
    return subscribeToPackTypes(activeBusinessId, setPackTypes);
  }, [authReady, user, activeBusinessId, myMember]);

  const pendingProdCount = productionOrders.filter((o) => o.status !== 'completed').length;
  const pendingPackCount = packingOrders.filter((o) => o.status !== 'completed').length;
  const lowRawCount = rawMaterials.filter((m) => m.currentStock <= m.minThreshold).length;
  const activeFeriCount = feriTrips.filter((t) => t.status !== 'returned_settled').length;

  const navItems = useMemo<
    Array<{ id: AppSection; label: string; icon: React.ReactNode; count?: number }>
  >(() => {
    if (effectiveBaseType === 'production') {
      return [
        {
          id: 'production',
          label: t.nav.production,
          icon: <Flame className="w-4 h-4" />,
          count: pendingProdCount > 0 ? pendingProdCount : undefined,
        },
      ];
    }

    if (effectiveBaseType === 'packing') {
      return [
        {
          id: 'packing',
          label: t.nav.packing,
          icon: <PackageCheck className="w-4 h-4" />,
        },
      ];
    }

    const moduleItems: Array<{
      id: AppSection;
      label: string;
      icon: React.ReactNode;
      count?: number;
      visible: boolean;
    }> = [
      {
        id: 'inventory',
        label: t.nav.inventory,
        icon: <Boxes className="w-4 h-4" />,
        visible: effectiveIsOwner || effectivePerms.inventoryView,
      },
      {
        id: 'raw_materials',
        label: t.nav.raw_materials,
        icon: <Wheat className="w-4 h-4" />,
        count: lowRawCount > 0 ? lowRawCount : undefined,
        visible: effectiveIsOwner || effectivePerms.rawMaterialView,
      },
      {
        id: 'production',
        label: t.nav.production,
        icon: <Flame className="w-4 h-4" />,
        count: pendingProdCount > 0 ? pendingProdCount : undefined,
        visible: effectiveIsOwner || effectivePerms.productionView,
      },
      {
        id: 'packing',
        label: t.nav.packing,
        icon: <PackageCheck className="w-4 h-4" />,
        count: effectiveIsOwner && pendingPackCount > 0 ? pendingPackCount : undefined,
        visible: effectiveIsOwner || effectivePerms.packingView,
      },
      {
        id: 'selling',
        label: t.nav.selling,
        icon: <ShoppingBag className="w-4 h-4" />,
        visible: effectiveIsOwner || effectivePerms.salesView,
      },
      {
        id: 'sales_feri',
        label: t.nav.sales_feri,
        icon: <Truck className="w-4 h-4" />,
        count: activeFeriCount > 0 ? activeFeriCount : undefined,
        visible: effectiveIsOwner || effectivePerms.feriView,
      },
      {
        id: 'customers_ledger',
        label: t.nav.customers_ledger,
        icon: <BookOpen className="w-4 h-4" />,
        visible: effectiveIsOwner || effectivePerms.customersView,
      },
      {
        id: 'payments_due',
        label: t.nav.payments_due,
        icon: <IndianRupee className="w-4 h-4" />,
        visible: effectiveIsOwner || effectivePerms.paymentsView,
      },
      {
        id: 'role_management',
        label: t.nav.role_management,
        icon: <ShieldCheck className="w-4 h-4" />,
        visible: effectiveIsOwner || effectivePerms.canManageRoles,
      },
      {
        id: 'roles_settings',
        label: t.nav.roles_settings,
        icon: <Settings className="w-4 h-4" />,
        visible: effectiveIsOwner || effectivePerms.canManageRoles,
      },
    ];

    const visibleModules = moduleItems
      .filter((i) => i.visible)
      .map(({ id, label, icon, count }) => ({ id, label, icon, count }));
    const showDashboard = effectiveIsOwner || visibleModules.length > 1;
    if (!showDashboard) {
      return visibleModules;
    }

    return [
      { id: 'overview', label: t.nav.overview, icon: <LayoutDashboard className="w-4 h-4" /> },
      ...visibleModules,
    ];
  }, [
    effectiveBaseType,
    effectiveIsOwner,
    effectivePerms,
    lowRawCount,
    pendingProdCount,
    pendingPackCount,
    activeFeriCount,
    lang,
  ]);

  useEffect(() => {
    if (!navItems.some((n) => n.id === section)) {
      setSection(navItems[0]?.id || 'overview');
    }
  }, [navItems, section]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileNavOpen]);

  if (!authReady || setupLoading || !user || !activeBusinessId) {
    return (
      <AuthGate
        user={user}
        authReady={authReady && !setupLoading}
        ownedBusinesses={ownedBusinesses}
        setupError={setupError}
        onWorkspaceReady={(bizId) => setActiveBusinessId(bizId)}
      />
    );
  }

  const membershipRevoked =
    metaResolved.biz &&
    metaResolved.member &&
    (!business || !myMember || myMember.status !== 'active');

  if (!business || !myMember || myMember.status !== 'active') {
    return (
      <div className="min-h-screen bg-[#F6F5F1] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E7E4DC] rounded-2xl px-6 py-6 max-w-sm w-full text-center space-y-3 shadow-xs">
          <div className="text-base font-display font-bold text-stone-900">
            {membershipRevoked ? 'Workspace Access Removed' : 'Opening your work screen...'}
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">
            {membershipRevoked
              ? 'This account is no longer an active member of this business. Please ask your business owner or sign in with an active account.'
              : 'Loading your assigned role and live namkeen workspace.'}
          </p>
          {setupError && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {setupError}
            </div>
          )}
          <div className="pt-1 flex flex-col gap-2">
            {membershipRevoked && (
              <button
                type="button"
                onClick={async () => {
                  await switchActiveBusiness(user.uid, '');
                  setActiveBusinessId('');
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800"
              >
                Continue to Account Setup
              </button>
            )}
            <button
              type="button"
              onClick={() => signOutAccount()}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-700 border border-[#E7E4DC] rounded-xl hover:bg-[#FAF9F6]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const displayBusinessName = 'MS Namkeen';
  const currentNav = navItems.find((n) => n.id === section) || navItems[0];
  const todayLabel = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date());

  return (
    <div className="min-h-screen bg-[#F7F5F9] flex overflow-x-clip">
      {/* MS Namkeen Royal Plum Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-[100dvh] bg-gradient-to-b from-[#2B0854] via-[#220644] to-[#170330] text-[#F7F3FC] border-r border-purple-950/80">
        <div className="h-16 px-5 flex items-center border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo variant="bare" size="sm" />
            <div className="min-w-0">
              <span className="font-display font-bold text-base text-white truncate tracking-tight block leading-tight">
                {displayBusinessName}
              </span>
              <span className="text-[11px] text-amber-300/85 truncate block leading-tight">
                {t.brandSubtitle}
              </span>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto touch-scroll">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  active
                    ? 'bg-gradient-to-r from-[#D97706] to-[#B45309] text-white shadow-sm'
                    : 'text-purple-100/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono tabular-nums text-[11px] font-semibold ${
                      active ? 'text-white' : 'text-amber-300'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 bg-[#15032C]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {myMember.displayName}
              </div>
              <div className="text-xs text-purple-200/75 mt-0.5 truncate">
                {effectiveRoleName}
              </div>
            </div>
            <LanguageToggle dark />
          </div>
          <button
            type="button"
            onClick={() => signOutAccount()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-purple-100 border border-white/15 rounded-xl hover:bg-white/10 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.signOut}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#120224]/65 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-gradient-to-b from-[#2B0854] via-[#220644] to-[#170330] text-[#F7F3FC] h-full flex flex-col z-10 shadow-2xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandLogo variant="bare" size="sm" />
                <span className="font-display font-bold text-sm text-white truncate">
                  {displayBusinessName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-purple-200 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto touch-scroll">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-xl ${
                    section === item.id
                      ? 'bg-gradient-to-r from-[#D97706] to-[#B45309] text-white'
                      : 'text-purple-100/80 hover:bg-white/10'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span className="font-mono tabular-nums text-xs">{item.count}</span>
                  )}
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-3 bg-[#15032C] pb-safe">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{myMember.displayName}</div>
                  <div className="text-xs text-purple-200/75 mt-0.5 truncate">{effectiveRoleName}</div>
                </div>
                <LanguageToggle dark />
              </div>
              <button
                type="button"
                onClick={() => signOutAccount()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-purple-100 border border-white/15 rounded-xl hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
                {t.signOut}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-[54px] lg:h-16 bg-white/95 backdrop-blur-md border-b border-[#E6DFEF] px-3.5 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            {navItems.length > 1 ? (
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center text-[#2B0854] hover:bg-[#FAF8FC] rounded-xl active:bg-purple-100/70 transition-colors"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
            ) : (
              <BrandLogo size="sm" className="lg:hidden" />
            )}
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 min-w-0">
                <h1 className="text-[15px] sm:text-lg font-display font-bold text-stone-900 truncate leading-tight">
                  {currentNav.label}
                </h1>
                <span className="hidden md:inline text-xs text-stone-400 whitespace-nowrap shrink-0">
                  · {todayLabel}
                </span>
              </div>
              <div className="lg:hidden text-[11px] text-stone-500 truncate leading-tight">
                {displayBusinessName} · {effectiveRoleName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle />

            {(effectiveIsOwner || effectivePerms.salesWrite) && section !== 'selling' && (
              <button
                type="button"
                onClick={() => setSection('selling')}
                className="min-h-[40px] sm:min-h-[42px] px-3 sm:px-3.5 py-1.5 rounded-xl bg-[#D97706] hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 shadow-xs"
                title={t.quickSellTitle}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>{t.sell}</span>
              </button>
            )}

            {actualIsOwner && roles.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="hidden sm:inline text-xs text-stone-500 whitespace-nowrap">
                  {t.previewRole}
                </label>
                <select
                  value={previewRoleId}
                  onChange={(e) => setPreviewRoleId(e.target.value)}
                  aria-label="Preview Role"
                  className="max-w-[120px] sm:max-w-none min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-xl text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600"
                >
                  <option value="">{t.ownerFull}</option>
                  {roles
                    .filter((r) => r.baseType !== 'owner')
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {navItems.length === 1 && (
              <button
                type="button"
                onClick={() => signOutAccount()}
                className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-700 hover:text-stone-900 rounded-xl border border-[#DCD8CE] bg-[#FAF9F6]"
                aria-label="Sign out"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        <main
          key={section}
          className={`flex-1 p-3.5 sm:p-6 max-w-[1360px] w-full mx-auto panel-enter ${
            navItems.length > 1 ? 'pb-20 lg:pb-6' : 'pb-6'
          }`}
        >
          {section === 'overview' && (
            <DashboardOverview
              roleName={effectiveRoleName}
              businessName={displayBusinessName}
              permissions={effectivePerms}
              products={products}
              rawMaterials={rawMaterials}
              productionOrders={productionOrders}
              packingOrders={packingOrders}
              feriTrips={feriTrips}
              customers={customers}
              sales={sales}
              packTypes={packTypes}
              onNavigate={setSection}
            />
          )}

          {section === 'inventory' && (
            <InventoryView
              bizId={business.id}
              permissions={effectivePerms}
              products={products}
              packTypes={packTypes}
            />
          )}

          {section === 'raw_materials' && (
            <RawMaterialsView
              bizId={business.id}
              uid={user.uid}
              permissions={effectivePerms}
              rawMaterials={rawMaterials}
              logs={rawLogs}
            />
          )}

          {section === 'production' && (
            <ProductionView
              bizId={business.id}
              uid={user.uid}
              isOwner={effectiveIsOwner}
              permissions={effectivePerms}
              products={products}
              rawMaterials={rawMaterials}
              customers={customers}
              orders={productionOrders}
            />
          )}

          {section === 'packing' && (
            <PackingView
              bizId={business.id}
              uid={user.uid}
              isOwner={effectiveIsOwner}
              permissions={effectivePerms}
              products={products}
              productionOrders={productionOrders}
              orders={packingOrders}
              packTypes={packTypes}
            />
          )}

          {section === 'selling' && (
            <SellingView
              bizId={business.id}
              uid={user.uid}
              businessName={displayBusinessName}
              permissions={effectivePerms}
              products={products}
              customers={customers}
              sales={sales}
              packTypes={packTypes}
            />
          )}

          {section === 'sales_feri' && (
            <FeriView
              bizId={business.id}
              uid={user.uid}
              businessName={displayBusinessName}
              permissions={effectivePerms}
              products={products}
              customers={customers}
              feriTrips={feriTrips}
              packTypes={packTypes}
            />
          )}

          {section === 'customers_ledger' && (
            <CustomersLedgerView
              bizId={business.id}
              uid={user.uid}
              permissions={effectivePerms}
              customers={customers}
              products={products}
              ledgerEntries={ledgerEntries}
            />
          )}

          {section === 'payments_due' && (
            <PaymentsDueView
              bizId={business.id}
              uid={user.uid}
              permissions={effectivePerms}
              customers={customers}
              sales={sales}
              ledgerEntries={ledgerEntries}
            />
          )}

          {section === 'role_management' && (
            <RoleManagementView
              business={business}
              uid={user.uid}
              roles={roles}
              members={members}
              invites={bizInvites}
            />
          )}

          {section === 'roles_settings' && (
            <RolesAndSettingsView
              business={business}
              roles={roles}
              allDataBackup={{
                products,
                rawMaterials,
                productionOrders,
                packingOrders,
                feriTrips,
                customers,
                sales,
                ledgerEntries,
              }}
            />
          )}
        </main>

        {/* Fixed Compact Mobile Bottom Tab Bar */}
        {navItems.length > 1 && (
          <nav
            aria-label="Mobile sections"
            className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E6DFEF] shadow-[0_-4px_18px_rgba(37,8,71,0.06)] pb-safe"
          >
            <div className="h-[54px] px-1 flex items-stretch justify-around">
              {(navItems.length > 4 ? navItems.slice(0, 4) : navItems).map((item) => {
                const active = section === item.id;
                const shortLabelMap = t.navShort;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`relative flex-1 min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold transition-colors ${
                      active ? 'text-[#2B0854]' : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    {active && (
                      <span className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2.5px] rounded-full bg-[#D97706]" />
                    )}
                    <span className="relative">
                      {item.icon}
                      {item.count !== undefined && (
                        <span className="absolute -top-1.5 -right-2.5 px-1 rounded-full bg-[#D97706] text-white text-[9px] leading-tight font-mono tabular-nums">
                          {item.count}
                        </span>
                      )}
                    </span>
                    <span className="truncate max-w-full">{shortLabelMap[item.id]}</span>
                  </button>
                );
              })}

              {navItems.length > 4 && (
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  className={`relative flex-1 min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold transition-colors ${
                    !navItems.slice(0, 4).some((n) => n.id === section)
                      ? 'text-[#B45309]'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {!navItems.slice(0, 4).some((n) => n.id === section) && (
                    <span className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2.5px] rounded-full bg-[#D97706]" />
                  )}
                  <Menu className="w-4 h-4" />
                  <span>{t.more}</span>
                </button>
              )}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AppShell />
      </LanguageProvider>
    </ErrorBoundary>
  );
}
