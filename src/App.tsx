import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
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
  Truck,
  Wheat,
  X,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { CustomersLedgerView } from './components/CustomersLedgerView';
import { DashboardOverview } from './components/DashboardOverview';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InventoryView } from './components/InventoryView';
import { PackingView } from './components/PackingView';
import { PaymentsDueView } from './components/PaymentsDueView';
import { ProductionView } from './components/ProductionView';
import { RawMaterialsView } from './components/RawMaterialsView';
import { RolesAndSettingsView } from './components/RolesAndSettingsView';
import { SalesAndFeriView } from './components/SalesAndFeriView';
import {
  ensureUserProfile,
  findOwnedBusinesses,
  findPendingInvites,
  switchActiveBusiness,
} from './lib/businessService';
import { OperationType, auth, db, handleFirestoreError, testConnection } from './lib/firebase';
import {
  AppSection,
  Business,
  BusinessInvite,
  BusinessMember,
  Customer,
  EMPTY_CUSTOM_PERMISSIONS,
  FeriTrip,
  LedgerEntry,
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
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeBusinessId, setActiveBusinessId] = useState('');
  const [pendingInvites, setPendingInvites] = useState<BusinessInvite[]>([]);
  const [ownedBusinesses, setOwnedBusinesses] = useState<Business[]>([]);
  const [setupLoading, setSetupLoading] = useState(false);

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

  const [section, setSection] = useState<AppSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [previewRoleId, setPreviewRoleId] = useState<string>('');

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setActiveBusinessId('');
        setBusiness(null);
        setMyMember(null);
        setAuthReady(true);
        return;
      }
      setSetupLoading(true);
      try {
        const [profile, invites, owned] = await Promise.all([
          ensureUserProfile(u),
          findPendingInvites(u.email || ''),
          findOwnedBusinesses(u.uid),
        ]);
        setPendingInvites(invites);
        setOwnedBusinesses(owned);
        if (profile.activeBusinessId) {
          setActiveBusinessId(profile.activeBusinessId);
        } else if (owned.length > 0 && invites.length === 0) {
          await switchActiveBusiness(u.uid, owned[0].id);
          setActiveBusinessId(owned[0].id);
        }
      } finally {
        setSetupLoading(false);
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !activeBusinessId) return;

    const unsubBiz = onSnapshot(
      doc(db, 'businesses', activeBusinessId),
      (snap) => {
        if (snap.exists()) {
          setBusiness({ id: snap.id, ...(snap.data() as Omit<Business, 'id'>) });
        } else {
          setBusiness(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `businesses/${activeBusinessId}`),
    );

    const unsubMember = onSnapshot(
      doc(db, 'businesses', activeBusinessId, 'members', user.uid),
      (snap) => {
        if (snap.exists()) {
          setMyMember(snap.data() as BusinessMember);
        } else {
          setMyMember(null);
        }
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.GET,
          `businesses/${activeBusinessId}/members/${user.uid}`,
        ),
    );

    const unsubRoles = onSnapshot(
      query(collection(db, 'businesses', activeBusinessId, 'roles'), limit(30)),
      (snap) => {
        setRoles(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoleDefinition, 'id'>) })));
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `businesses/${activeBusinessId}/roles`),
    );

    return () => {
      unsubBiz();
      unsubMember();
      unsubRoles();
    };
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
  const effectiveRoleName = previewRole ? previewRole.name : myMember?.roleName || 'Owner';

  useEffect(() => {
    if (!authReady || !user || !activeBusinessId || !actualIsOwner) {
      setMembers([]);
      setBizInvites([]);
      return;
    }

    const unsubMembers = onSnapshot(
      query(collection(db, 'businesses', activeBusinessId, 'members'), limit(50)),
      (snap) => setMembers(snap.docs.map((d) => d.data() as BusinessMember)),
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `businesses/${activeBusinessId}/members`),
    );

    const unsubInvites = onSnapshot(
      query(
        collection(db, 'invites'),
        where('businessId', '==', activeBusinessId),
        limit(50),
      ),
      (snap) =>
        setBizInvites(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessInvite, 'id'>) })),
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, 'invites'),
    );

    return () => {
      unsubMembers();
      unsubInvites();
    };
  }, [authReady, user, activeBusinessId, actualIsOwner]);

  useEffect(() => {
    if (!authReady || !user || !activeBusinessId || !myMember) return;
    const unsubs: Array<() => void> = [];

    const canReadProducts =
      actualIsOwner ||
      actualPerms.inventoryView ||
      actualPerms.productionView ||
      actualPerms.packingView ||
      actualPerms.salesView ||
      actualPerms.feriView;

    if (canReadProducts) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'businesses', activeBusinessId, 'products'), orderBy('name'), limit(100)),
          (snap) =>
            setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))),
          (err) =>
            handleFirestoreError(err, OperationType.LIST, `businesses/${activeBusinessId}/products`),
        ),
      );
    }

    if (actualIsOwner || actualPerms.rawMaterialView) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'businesses', activeBusinessId, 'rawMaterials'), orderBy('name'), limit(100)),
          (snap) =>
            setRawMaterials(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RawMaterial, 'id'>) })),
            ),
          (err) =>
            handleFirestoreError(
              err,
              OperationType.LIST,
              `businesses/${activeBusinessId}/rawMaterials`,
            ),
        ),
      );
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'businesses', activeBusinessId, 'rawMaterialLogs'),
            orderBy('createdAt', 'desc'),
            limit(60),
          ),
          (snap) =>
            setRawLogs(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RawMaterialLog, 'id'>) })),
            ),
          (err) =>
            handleFirestoreError(
              err,
              OperationType.LIST,
              `businesses/${activeBusinessId}/rawMaterialLogs`,
            ),
        ),
      );
    }

    if (actualIsOwner || actualPerms.productionView) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'businesses', activeBusinessId, 'productionOrders'),
            orderBy('createdAt', 'desc'),
            limit(80),
          ),
          (snap) =>
            setProductionOrders(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductionOrder, 'id'>) })),
            ),
          (err) =>
            handleFirestoreError(
              err,
              OperationType.LIST,
              `businesses/${activeBusinessId}/productionOrders`,
            ),
        ),
      );
    }

    if (actualIsOwner || actualPerms.packingView) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'businesses', activeBusinessId, 'packingOrders'),
            orderBy('createdAt', 'desc'),
            limit(80),
          ),
          (snap) =>
            setPackingOrders(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PackingOrder, 'id'>) })),
            ),
          (err) =>
            handleFirestoreError(
              err,
              OperationType.LIST,
              `businesses/${activeBusinessId}/packingOrders`,
            ),
        ),
      );
    }

    if (
      actualIsOwner ||
      actualPerms.customersView ||
      actualPerms.salesView ||
      actualPerms.feriView ||
      actualPerms.paymentsView
    ) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'businesses', activeBusinessId, 'customers'), orderBy('name'), limit(150)),
          (snap) =>
            setCustomers(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })),
            ),
          (err) =>
            handleFirestoreError(err, OperationType.LIST, `businesses/${activeBusinessId}/customers`),
        ),
      );
    }

    if (actualIsOwner || actualPerms.feriView) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'businesses', activeBusinessId, 'feriTrips'),
            orderBy('createdAt', 'desc'),
            limit(50),
          ),
          (snap) =>
            setFeriTrips(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeriTrip, 'id'>) })),
            ),
          (err) =>
            handleFirestoreError(err, OperationType.LIST, `businesses/${activeBusinessId}/feriTrips`),
        ),
      );
    }

    if (actualIsOwner || actualPerms.salesView || actualPerms.feriView || actualPerms.paymentsView) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'businesses', activeBusinessId, 'sales'),
            orderBy('createdAt', 'desc'),
            limit(100),
          ),
          (snap) =>
            setSales(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) }))),
          (err) =>
            handleFirestoreError(err, OperationType.LIST, `businesses/${activeBusinessId}/sales`),
        ),
      );
    }

    if (actualIsOwner || actualPerms.customersView || actualPerms.paymentsView) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'businesses', activeBusinessId, 'ledgerEntries'),
            orderBy('createdAt', 'desc'),
            limit(150),
          ),
          (snap) =>
            setLedgerEntries(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerEntry, 'id'>) })),
            ),
          (err) =>
            handleFirestoreError(
              err,
              OperationType.LIST,
              `businesses/${activeBusinessId}/ledgerEntries`,
            ),
        ),
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, user, activeBusinessId, myMember, actualIsOwner, actualPerms]);

  const pendingProdCount = productionOrders.filter((o) => o.status !== 'completed').length;
  const pendingPackCount = packingOrders.filter((o) => o.status !== 'completed').length;
  const lowRawCount = rawMaterials.filter((m) => m.currentStock <= m.minThreshold).length;
  const activeFeriCount = feriTrips.filter((t) => t.status !== 'returned_settled').length;

  const navItems = useMemo(() => {
    const items: Array<{
      id: AppSection;
      label: string;
      icon: React.ReactNode;
      count?: number;
      visible: boolean;
    }> = [
      { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, visible: true },
      {
        id: 'inventory',
        label: 'Inventory & Stock',
        icon: <Boxes className="w-4 h-4" />,
        visible: effectiveIsOwner || effectivePerms.inventoryView,
      },
      {
        id: 'raw_materials',
        label: 'Raw Materials',
        icon: <Wheat className="w-4 h-4" />,
        count: lowRawCount > 0 ? lowRawCount : undefined,
        visible: effectiveIsOwner || effectivePerms.rawMaterialView,
      },
      {
        id: 'production',
        label: 'Production',
        icon: <Flame className="w-4 h-4" />,
        count: pendingProdCount > 0 ? pendingProdCount : undefined,
        visible: effectiveIsOwner || effectivePerms.productionView,
      },
      {
        id: 'packing',
        label: 'Packing',
        icon: <PackageCheck className="w-4 h-4" />,
        count: pendingPackCount > 0 ? pendingPackCount : undefined,
        visible: effectiveIsOwner || effectivePerms.packingView,
      },
      {
        id: 'sales_feri',
        label: 'Feri & Selling',
        icon: <Truck className="w-4 h-4" />,
        count: activeFeriCount > 0 ? activeFeriCount : undefined,
        visible: effectiveIsOwner || effectivePerms.feriView || effectivePerms.salesView,
      },
      {
        id: 'customers_ledger',
        label: 'Customers & Ledger',
        icon: <BookOpen className="w-4 h-4" />,
        visible: effectiveIsOwner || effectivePerms.customersView,
      },
      {
        id: 'payments_due',
        label: 'Pending & Dues',
        icon: <IndianRupee className="w-4 h-4" />,
        visible: effectiveIsOwner || effectivePerms.paymentsView,
      },
      {
        id: 'roles_settings',
        label: 'Roles & Backup',
        icon: <Settings className="w-4 h-4" />,
        visible: effectiveIsOwner || effectivePerms.canManageRoles,
      },
    ];
    return items.filter((i) => i.visible);
  }, [effectiveIsOwner, effectivePerms, lowRawCount, pendingProdCount, pendingPackCount, activeFeriCount]);

  useEffect(() => {
    if (!navItems.some((n) => n.id === section)) {
      setSection(navItems[0]?.id || 'overview');
    }
  }, [navItems, section]);

  if (!authReady || setupLoading || !user || !activeBusinessId || !business || !myMember) {
    return (
      <AuthGate
        user={user}
        authReady={authReady && !setupLoading}
        pendingInvites={pendingInvites}
        ownedBusinesses={ownedBusinesses}
        onWorkspaceReady={(bizId) => setActiveBusinessId(bizId)}
      />
    );
  }

  const currentNav = navItems.find((n) => n.id === section) || navItems[0];
  const todayLabel = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date());

  return (
    <div className="min-h-screen bg-[#F6F5F1] flex">
      {/* Espresso Charcoal Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#181614] text-[#F5F3EE] border-r border-stone-800/80">
        <div className="h-16 px-5 flex items-center border-b border-stone-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#B45309] text-white flex items-center justify-center font-display font-bold text-sm shrink-0 shadow-sm">
              NF
            </div>
            <span className="font-display font-bold text-base text-white truncate tracking-tight">
              {business.name}
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  active
                    ? 'bg-gradient-to-r from-[#D97706] to-[#B45309] text-white shadow-sm'
                    : 'text-stone-300 hover:bg-stone-800/75 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono tabular-nums text-[11px] font-semibold ${
                      active ? 'text-white' : 'text-amber-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-stone-800/80 space-y-3 bg-[#141210]">
          <div>
            <div className="text-xs font-semibold text-white truncate">
              {myMember.displayName}
            </div>
            <div className="text-xs text-stone-400 mt-0.5">
              {effectiveRoleName}
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-stone-200 border border-stone-700/80 rounded-xl hover:bg-stone-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-stone-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 bg-[#181614] text-[#F5F3EE] h-full flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-stone-800">
              <span className="font-display font-bold text-base text-white truncate">
                {business.name}
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-xl ${
                    section === item.id
                      ? 'bg-gradient-to-r from-[#D97706] to-[#B45309] text-white'
                      : 'text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span className="font-mono text-xs">{item.count}</span>
                  )}
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-stone-800">
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-stone-200 border border-stone-700 rounded-xl"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-[#E7E4DC] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-stone-600 hover:text-stone-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="text-base sm:text-lg font-display font-bold text-stone-900 truncate">
                {currentNav.label}
              </h1>
              <span className="hidden md:inline text-xs text-stone-400 whitespace-nowrap shrink-0">
                · {todayLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {actualIsOwner && roles.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="hidden sm:inline text-xs text-stone-500">
                  Preview Role:
                </label>
                <select
                  value={previewRoleId}
                  onChange={(e) => setPreviewRoleId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-xl text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600"
                >
                  <option value="">Owner (Full Access)</option>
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
          </div>
        </header>

        <main key={section} className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto panel-enter">
          {section === 'overview' && (
            <DashboardOverview
              roleName={effectiveRoleName}
              businessName={business.name}
              permissions={effectivePerms}
              products={products}
              rawMaterials={rawMaterials}
              productionOrders={productionOrders}
              packingOrders={packingOrders}
              feriTrips={feriTrips}
              customers={customers}
              sales={sales}
              onNavigate={setSection}
            />
          )}

          {section === 'inventory' && (
            <InventoryView
              bizId={business.id}
              permissions={effectivePerms}
              products={products}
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
              orders={packingOrders}
            />
          )}

          {section === 'sales_feri' && (
            <SalesAndFeriView
              bizId={business.id}
              uid={user.uid}
              permissions={effectivePerms}
              products={products}
              customers={customers}
              feriTrips={feriTrips}
              sales={sales}
            />
          )}

          {section === 'customers_ledger' && (
            <CustomersLedgerView
              bizId={business.id}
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

          {section === 'roles_settings' && (
            <RolesAndSettingsView
              business={business}
              uid={user.uid}
              roles={roles}
              members={members}
              invites={bizInvites}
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
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
