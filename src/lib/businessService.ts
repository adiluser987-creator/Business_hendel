import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AppUser,
  BaseRoleType,
  Business,
  BusinessInvite,
  BusinessMember,
  Customer,
  EMPTY_CUSTOM_PERMISSIONS,
  FULL_OWNER_PERMISSIONS,
  FeriLoadItem,
  FeriTrip,
  LedgerEntry,
  MasterPackType,
  PACKING_MANAGER_PERMISSIONS,
  PRODUCTION_MANAGER_PERMISSIONS,
  PackingOrder,
  PermissionMap,
  Product,
  ProductionOrder,
  RawMaterial,
  RawMaterialCategory,
  RawMaterialLog,
  RawMaterialUnit,
  RawMaterialUsageItem,
  RoleDefinition,
  Sale,
  SaleLineItem,
  StockPackType,
  UserProfile,
  getStockPackMeta,
  resolvePackingOrderCountKey,
  sanitizePackKeyId,
} from '../types/business';
import { isSupabaseMode } from './backendConfig';
import { OperationType, auth, db, googleProvider, handleFirestoreError, testConnection } from './firebase';
import {
  acceptInviteSb,
  collectCustomerPaymentSb,
  createBusinessWorkspaceSb,
  createFeriTripSb,
  createPackingOrderSb,
  createProductionOrderSb,
  createTeamInviteSb,
  createWorkerAccountSb,
  deleteCustomerSb,
  deleteFeriTripSb,
  deleteInviteSb,
  deleteMasterPackTypeSb,
  deletePackingOrderSb,
  deletePackingOrdersBulkSb,
  deleteProductSb,
  deleteProductionOrderSb,
  deleteProductionOrdersBulkSb,
  deleteRawMaterialSb,
  deleteRoleDefinitionSb,
  deleteSaleRecordSb,
  ensureUserProfileSb,
  findMemberBusinessIdsSb,
  findOwnedBusinessesSb,
  findPendingInvitesSb,
  logRawMaterialMovementSb,
  removeBusinessMemberSb,
  recordSaleSb,
  saveCustomerSb,
  saveMasterPackTypeSb,
  saveProductSb,
  saveRawMaterialSb,
  saveRoleDefinitionSb,
  sendEmailOtpSupabase,
  sendPasswordResetSupabase,
  settleFeriTripSb,
  signInWithEmailSupabase,
  signInWithGoogleSupabase,
  signOutSupabase,
  signUpWithEmailSupabase,
  subscribeSupabaseAuth,
  subscribeSupabasePackTypes,
  subscribeSupabaseWorkspaceCollections,
  subscribeSupabaseWorkspaceMeta,
  subscribeSupabaseWorkspaceOwnerData,
  switchActiveBusinessSb,
  updateMemberRoleSb,
  updatePackingOrderStatusSb,
  updatePasswordSupabase,
  updateProductionOrderStatusSb,
  verifyEmailOtpSupabase,
} from './supabaseService';
import { sendPasswordResetEmail, updatePassword } from 'firebase/auth';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

// ---------------- Auth Unified Switch ----------------
export function subscribeToAuth(
  callback: (user: AppUser | null) => void,
  onPasswordRecovery?: () => void,
): () => void {
  if (isSupabaseMode()) {
    return subscribeSupabaseAuth(callback, onPasswordRecovery);
  }
  testConnection();
  return onAuthStateChanged(auth, (u) => {
    if (!u) {
      callback(null);
      return;
    }
    callback({
      uid: u.uid,
      email: u.email,
      displayName: u.displayName,
    });
  });
}

export async function signInWithGoogleAccount(): Promise<void> {
  if (isSupabaseMode()) {
    return signInWithGoogleSupabase();
  }
  await signInWithPopup(auth, googleProvider);
}

export async function signInWithEmailAccount(email: string, password: string): Promise<void> {
  if (isSupabaseMode()) {
    return signInWithEmailSupabase(email, password);
  }
  await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
}

export async function sendEmailOtpCode(email: string): Promise<void> {
  if (isSupabaseMode()) {
    return sendEmailOtpSupabase(email);
  }
  throw new Error('Email OTP sign-in is only available when using Supabase.');
}

export async function verifyEmailOtpCode(email: string, code: string): Promise<void> {
  if (isSupabaseMode()) {
    return verifyEmailOtpSupabase(email, code);
  }
  throw new Error('Email OTP verification is only available when using Supabase.');
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (isSupabaseMode()) {
    return sendPasswordResetSupabase(email);
  }
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function updateAccountPassword(newPassword: string): Promise<void> {
  if (isSupabaseMode()) {
    return updatePasswordSupabase(newPassword);
  }
  if (!auth.currentUser) throw new Error('Not signed in.');
  await updatePassword(auth.currentUser, newPassword);
}

export async function signUpWithEmailAccount(
  email: string,
  password: string,
  displayName: string,
): Promise<{ needsEmailConfirmation: boolean }> {
  if (isSupabaseMode()) {
    return signUpWithEmailSupabase(email, password, displayName);
  }
  const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  if (displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() });
  }
  return { needsEmailConfirmation: false };
}

export async function signOutAccount(): Promise<void> {
  if (isSupabaseMode()) {
    return signOutSupabase();
  }
  await signOut(auth);
}

// ---------------- Workspace Subscriptions Unified Switch ----------------
export function subscribeToWorkspaceMeta(
  bizId: string,
  uid: string,
  callbacks: {
    onBusiness: (b: Business | null) => void;
    onMember: (m: BusinessMember | null) => void;
    onRoles: (r: RoleDefinition[]) => void;
  },
): () => void {
  if (isSupabaseMode()) {
    return subscribeSupabaseWorkspaceMeta(bizId, uid, callbacks);
  }

  const unsubBiz = onSnapshot(
    doc(db, 'businesses', bizId),
    (snap) => {
      if (snap.exists()) {
        callbacks.onBusiness({ id: snap.id, ...(snap.data() as Omit<Business, 'id'>) });
      } else {
        callbacks.onBusiness(null);
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, `businesses/${bizId}`),
  );

  const unsubMember = onSnapshot(
    doc(db, 'businesses', bizId, 'members', uid),
    (snap) => {
      if (snap.exists()) {
        callbacks.onMember(snap.data() as BusinessMember);
      } else {
        callbacks.onMember(null);
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, `businesses/${bizId}/members/${uid}`),
  );

  const unsubRoles = onSnapshot(
    query(collection(db, 'businesses', bizId, 'roles'), limit(30)),
    (snap) => {
      callbacks.onRoles(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoleDefinition, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/roles`),
  );

  return () => {
    unsubBiz();
    unsubMember();
    unsubRoles();
  };
}

export function subscribeToWorkspaceOwnerData(
  bizId: string,
  callbacks: {
    onMembers: (m: BusinessMember[]) => void;
    onInvites: (i: BusinessInvite[]) => void;
  },
): () => void {
  if (isSupabaseMode()) {
    return subscribeSupabaseWorkspaceOwnerData(bizId, callbacks);
  }

  const unsubMembers = onSnapshot(
    query(collection(db, 'businesses', bizId, 'members'), limit(50)),
    (snap) =>
      callbacks.onMembers(
        snap.docs
          .map((d) => d.data() as BusinessMember)
          .filter((m) => m.status === 'active'),
      ),
    (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/members`),
  );

  const unsubInvites = onSnapshot(
    query(collection(db, 'invites'), where('businessId', '==', bizId), limit(50)),
    (snap) =>
      callbacks.onInvites(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessInvite, 'id'>) })),
      ),
    (err) => handleFirestoreError(err, OperationType.LIST, 'invites'),
  );

  return () => {
    unsubMembers();
    unsubInvites();
  };
}

export function subscribeToWorkspaceCollections(
  bizId: string,
  actualIsOwner: boolean,
  actualPerms: PermissionMap,
  callbacks: {
    onProducts: (items: Product[]) => void;
    onRawMaterials: (items: RawMaterial[]) => void;
    onRawLogs: (items: RawMaterialLog[]) => void;
    onProductionOrders: (items: ProductionOrder[]) => void;
    onPackingOrders: (items: PackingOrder[]) => void;
    onCustomers: (items: Customer[]) => void;
    onFeriTrips: (items: FeriTrip[]) => void;
    onSales: (items: Sale[]) => void;
    onLedgerEntries: (items: LedgerEntry[]) => void;
  },
): () => void {
  if (isSupabaseMode()) {
    return subscribeSupabaseWorkspaceCollections(bizId, actualIsOwner, actualPerms, callbacks);
  }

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
        query(collection(db, 'businesses', bizId, 'products'), orderBy('name'), limit(100)),
        (snap) =>
          callbacks.onProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/products`),
      ),
    );
  }

  if (actualIsOwner || actualPerms.rawMaterialView || actualPerms.productionView) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'businesses', bizId, 'rawMaterials'), orderBy('name'), limit(100)),
        (snap) =>
          callbacks.onRawMaterials(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RawMaterial, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/rawMaterials`),
      ),
    );
  }

  if (actualIsOwner || actualPerms.rawMaterialView) {
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'businesses', bizId, 'rawMaterialLogs'),
          orderBy('createdAt', 'desc'),
          limit(60),
        ),
        (snap) =>
          callbacks.onRawLogs(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RawMaterialLog, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/rawMaterialLogs`),
      ),
    );
  }

  if (actualIsOwner || actualPerms.productionView || actualPerms.packingView) {
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'businesses', bizId, 'productionOrders'),
          orderBy('createdAt', 'desc'),
          limit(80),
        ),
        (snap) =>
          callbacks.onProductionOrders(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductionOrder, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/productionOrders`),
      ),
    );
  }

  if (actualIsOwner || actualPerms.packingView) {
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'businesses', bizId, 'packingOrders'),
          orderBy('createdAt', 'desc'),
          limit(80),
        ),
        (snap) =>
          callbacks.onPackingOrders(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PackingOrder, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/packingOrders`),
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
        query(collection(db, 'businesses', bizId, 'customers'), orderBy('name'), limit(150)),
        (snap) =>
          callbacks.onCustomers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/customers`),
      ),
    );
  }

  if (actualIsOwner || actualPerms.feriView) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'businesses', bizId, 'feriTrips'), orderBy('createdAt', 'desc'), limit(50)),
        (snap) =>
          callbacks.onFeriTrips(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeriTrip, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/feriTrips`),
      ),
    );
  }

  if (actualIsOwner || actualPerms.salesView || actualPerms.feriView || actualPerms.paymentsView) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'businesses', bizId, 'sales'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => callbacks.onSales(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/sales`),
      ),
    );
  }

  if (actualIsOwner || actualPerms.customersView || actualPerms.paymentsView) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'businesses', bizId, 'ledgerEntries'), orderBy('createdAt', 'desc'), limit(150)),
        (snap) =>
          callbacks.onLedgerEntries(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerEntry, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/ledgerEntries`),
      ),
    );
  }

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

// ---------------- Profiles, Workspaces & Invites ----------------
export async function ensureUserProfile(user: AppUser): Promise<UserProfile> {
  if (isSupabaseMode()) return ensureUserProfileSb(user);
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const batch = writeBatch(db);
    const profileData = {
      uid: user.uid,
      displayName: user.displayName || user.email?.split('@')[0] || 'Team User',
      activeBusinessId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'users', user.uid), profileData);
    batch.set(doc(db, 'users', user.uid, 'private', 'info'), {
      email: (user.email || '').toLowerCase(),
      phone: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    const created = await getDoc(doc(db, 'users', user.uid));
    return created.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} | ${privatePath}`);
  }
}

export async function findPendingInvites(email: string): Promise<BusinessInvite[]> {
  if (isSupabaseMode()) return findPendingInvitesSb(email);
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];
  try {
    const q = query(
      collection(db, 'invites'),
      where('email', '==', cleanEmail),
      where('status', '==', 'pending'),
      limit(10),
    );
    const res = await getDocs(q);
    return res.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessInvite, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'invites');
  }
}

export async function findOwnedBusinesses(uid: string): Promise<Business[]> {
  if (isSupabaseMode()) return findOwnedBusinessesSb(uid);
  try {
    const q = query(collection(db, 'businesses'), where('ownerId', '==', uid), limit(10));
    const res = await getDocs(q);
    return res.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Business, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'businesses');
  }
}

export async function findMemberBusinessIds(uid: string): Promise<string[]> {
  if (isSupabaseMode()) return findMemberBusinessIdsSb(uid);
  return [];
}

export async function acceptInvite(user: AppUser, invite: BusinessInvite): Promise<void> {
  if (isSupabaseMode()) return acceptInviteSb(user, invite);
  const bizId = invite.businessId;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', bizId, 'members', user.uid), {
      uid: user.uid,
      displayName: user.displayName || invite.displayName,
      email: (user.email || invite.email).toLowerCase(),
      roleId: invite.roleId,
      roleName: invite.roleName,
      baseType: invite.baseType,
      permissions: invite.permissions,
      status: 'active',
      inviteId: invite.id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'invites', invite.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', user.uid), {
      activeBusinessId: bizId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${bizId}/members/${user.uid}`);
  }
}

export async function switchActiveBusiness(uid: string, businessId: string): Promise<void> {
  if (isSupabaseMode()) return switchActiveBusinessSb(uid, businessId);
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeBusinessId: businessId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function createBusinessWorkspace(
  user: AppUser,
  businessName: string,
  includeStarterData: boolean,
): Promise<string> {
  if (isSupabaseMode()) return createBusinessWorkspaceSb(user, businessName, includeStarterData);
  const businessId = makeId('biz');
  try {
    await setDoc(doc(db, 'businesses', businessId), {
      name: businessName.trim(),
      ownerId: user.uid,
      currency: 'INR',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'businesses', businessId, 'members', user.uid), {
      uid: user.uid,
      displayName: user.displayName || user.email?.split('@')[0] || 'Owner',
      email: (user.email || '').toLowerCase(),
      roleId: 'role_owner',
      roleName: 'Owner',
      baseType: 'owner',
      permissions: FULL_OWNER_PERMISSIONS,
      status: 'active',
      inviteId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const rolesBatch = writeBatch(db);

    const feriPerms: PermissionMap = {
      ...EMPTY_CUSTOM_PERMISSIONS,
      inventoryView: true,
      feriView: true,
      feriWrite: true,
      salesView: true,
      salesWrite: true,
      customersView: true,
      paymentsView: true,
      paymentsWrite: true,
    };

    const rolesToSeed: Array<{
      id: string;
      name: string;
      baseType: BaseRoleType;
      description: string;
      permissions: PermissionMap;
    }> = [
      {
        id: 'role_owner',
        name: 'Owner',
        baseType: 'owner',
        description: 'Full access to add, edit, delete, assign work, and manage custom roles.',
        permissions: FULL_OWNER_PERMISSIONS,
      },
      {
        id: 'role_production',
        name: 'Production Manager',
        baseType: 'production',
        description:
          'Production only: sees Owner production targets, logs kacho mall used, and completes batches (no delete).',
        permissions: PRODUCTION_MANAGER_PERMISSIONS,
      },
      {
        id: 'role_packing',
        name: 'Packing Manager',
        baseType: 'packing',
        description:
          'Packing only: sees Owner packing instructions (0.5kg/1kg Plain, Named, Other) and completes packing (no delete).',
        permissions: PACKING_MANAGER_PERMISSIONS,
      },
      {
        id: 'role_feri_sales',
        name: 'Feri Route Sales',
        baseType: 'custom',
        description: 'Custom role for Feri loading, route selling, loose home sales, and due collection.',
        permissions: feriPerms,
      },
    ];

    for (const r of rolesToSeed) {
      rolesBatch.set(doc(db, 'businesses', businessId, 'roles', r.id), {
        name: r.name,
        baseType: r.baseType,
        description: r.description,
        permissions: r.permissions,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    rolesBatch.update(doc(db, 'users', user.uid), {
      activeBusinessId: businessId,
      updatedAt: serverTimestamp(),
    });

    await rolesBatch.commit();

    if (includeStarterData) {
      const batch = writeBatch(db);
      const products: Array<{ id: string; name: string; looseStockKg: number; price: number }> = [
        { id: 'prod_kali', name: 'Kali', looseStockKg: 45, price: 220 },
        { id: 'prod_sev', name: 'Sev', looseStockKg: 60, price: 200 },
        { id: 'prod_fafdi', name: 'Fafdi', looseStockKg: 35, price: 240 },
        { id: 'prod_gathiya', name: 'Gathiya', looseStockKg: 50, price: 210 },
      ];
      for (const p of products) {
        batch.set(doc(db, 'businesses', businessId, 'products', p.id), {
          name: p.name,
          category: 'standard',
          looseStockKg: p.looseStockKg,
          defaultPricePerKg: p.price,
          packedCounts: {
            plain05kg: 20,
            plain1kg: 15,
            named05kg: 24,
            named1kg: 12,
            other05kg: 10,
            other1kg: 8,
          },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const rawMaterials: Array<{
        id: string;
        name: string;
        category: RawMaterialCategory;
        unit: RawMaterialUnit;
        stock: number;
        min: number;
        cost: number;
      }> = [
        { id: 'rm_besan', name: 'Besan (Gram Flour)', category: 'ingredient', unit: 'kg', stock: 250, min: 50, cost: 88 },
        { id: 'rm_groundnut_oil', name: 'Groundnut Oil', category: 'ingredient', unit: 'liter', stock: 120, min: 30, cost: 175 },
        { id: 'rm_spices', name: 'Ajwain, Pepper & Hing Mix', category: 'ingredient', unit: 'kg', stock: 22, min: 8, cost: 340 },
        { id: 'rm_salt', name: 'Iodized Salt', category: 'ingredient', unit: 'kg', stock: 60, min: 15, cost: 22 },
        { id: 'rm_pouch_05', name: '0.5kg Packing Pouches', category: 'packaging', unit: 'pcs', stock: 600, min: 150, cost: 2.5 },
        { id: 'rm_pouch_1', name: '1kg Packing Pouches', category: 'packaging', unit: 'pcs', stock: 450, min: 120, cost: 3.5 },
      ];
      for (const rm of rawMaterials) {
        batch.set(doc(db, 'businesses', businessId, 'rawMaterials', rm.id), {
          name: rm.name,
          category: rm.category,
          unit: rm.unit,
          currentStock: rm.stock,
          minThreshold: rm.min,
          costPerUnit: rm.cost,
          supplierName: 'Local Wholesale Mandi',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'businesses', businessId, 'customers', 'cust_patel'), {
        name: 'Patel Kirana Store',
        phone: '9825011223',
        address: 'Main Bazaar Road',
        routeArea: 'City East Route',
        customPrices: { prod_kali: 210, prod_sev: 190, prod_fafdi: 230, prod_gathiya: 200 },
        totalBilled: 0,
        totalPaid: 0,
        pendingDue: 0,
        notes: 'Regular wholesale shop rate',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'businesses', businessId, 'customers', 'cust_mahavir'), {
        name: 'Mahavir Provision',
        phone: '9898044556',
        address: 'Station Chowk',
        routeArea: 'Station Route',
        customPrices: { prod_kali: 215, prod_sev: 195, prod_fafdi: 235, prod_gathiya: 205 },
        totalBilled: 0,
        totalPaid: 0,
        pendingDue: 0,
        notes: 'Prefers Named 1kg & 0.5kg packets',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'businesses', businessId, 'productionOrders', 'po_initial_sev'), {
        productId: 'prod_sev',
        productName: 'Sev',
        targetKg: 40,
        producedKg: 0,
        orderType: 'regular',
        customerId: '',
        customerName: '',
        rawMaterialsUsed: [],
        status: 'assigned',
        notes: 'Morning fresh batch for Feri & 1kg packing',
        assignedBy: user.uid,
        completedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'businesses', businessId, 'packingOrders', 'pk_initial_gathiya'), {
        productId: 'prod_gathiya',
        productName: 'Gathiya',
        brandType: 'named',
        customBrandName: 'House Brand',
        packSizeKg: 0.5,
        targetPackets: 40,
        packedPackets: 0,
        totalKgRequired: 20,
        status: 'assigned',
        notes: 'Pack crisp 0.5kg pouches for City East Feri',
        assignedBy: user.uid,
        completedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
    }

    return businessId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${businessId}`);
  }
}

// ---------------- Raw Materials ----------------
export async function saveRawMaterial(
  bizId: string,
  uid: string,
  input: {
    id?: string;
    name: string;
    category: RawMaterialCategory;
    unit: RawMaterialUnit;
    currentStock: number;
    minThreshold: number;
    costPerUnit: number;
    supplierName: string;
  },
): Promise<void> {
  if (isSupabaseMode()) return saveRawMaterialSb(bizId, uid, input);
  const matId = input.id || makeId('rm');
  const path = `businesses/${bizId}/rawMaterials/${matId}`;
  try {
    if (input.id) {
      await updateDoc(doc(db, 'businesses', bizId, 'rawMaterials', input.id), {
        name: input.name.trim(),
        category: input.category,
        unit: input.unit,
        currentStock: Math.max(0, input.currentStock),
        minThreshold: Math.max(0, input.minThreshold),
        costPerUnit: Math.max(0, input.costPerUnit),
        supplierName: input.supplierName.trim(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'businesses', bizId, 'rawMaterials', matId), {
        name: input.name.trim(),
        category: input.category,
        unit: input.unit,
        currentStock: Math.max(0, input.currentStock),
        minThreshold: Math.max(0, input.minThreshold),
        costPerUnit: Math.max(0, input.costPerUnit),
        supplierName: input.supplierName.trim(),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function logRawMaterialMovement(
  bizId: string,
  uid: string,
  material: RawMaterial,
  type: 'purchase' | 'usage' | 'adjustment',
  quantity: number,
  note: string,
): Promise<void> {
  if (isSupabaseMode()) return logRawMaterialMovementSb(bizId, uid, material, type, quantity, note);
  const logId = makeId('rmlog');
  const delta = type === 'usage' ? -Math.abs(quantity) : Math.abs(quantity);
  const nextStock = Math.max(0, Number((material.currentStock + delta).toFixed(2)));
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', bizId, 'rawMaterials', material.id), {
      currentStock: nextStock,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'businesses', bizId, 'rawMaterialLogs', logId), {
      materialId: material.id,
      materialName: material.name,
      type,
      quantity: Math.abs(quantity),
      unit: material.unit,
      note: note.trim(),
      recordedBy: uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${bizId}/rawMaterialLogs/${logId}`);
  }
}

export async function deleteRawMaterial(bizId: string, materialId: string): Promise<void> {
  if (isSupabaseMode()) return deleteRawMaterialSb(bizId, materialId);
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'rawMaterials', materialId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/rawMaterials/${materialId}`);
  }
}

// ---------------- Products & Inventory ----------------
export async function saveProduct(
  bizId: string,
  input: {
    id?: string;
    name: string;
    category: 'standard' | 'custom_order';
    looseStockKg: number;
    defaultPricePerKg: number;
    packedCounts?: Product['packedCounts'];
  },
): Promise<string> {
  if (isSupabaseMode()) return saveProductSb(bizId, input);
  const prodId = input.id || makeId('prod');
  try {
    if (input.id) {
      await updateDoc(doc(db, 'businesses', bizId, 'products', input.id), {
        name: input.name.trim(),
        category: input.category,
        looseStockKg: Math.max(0, Number(input.looseStockKg.toFixed(2))),
        defaultPricePerKg: Math.max(0, input.defaultPricePerKg),
        ...(input.packedCounts ? { packedCounts: input.packedCounts } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'businesses', bizId, 'products', prodId), {
        name: input.name.trim(),
        category: input.category,
        looseStockKg: Math.max(0, Number(input.looseStockKg.toFixed(2))),
        defaultPricePerKg: Math.max(0, input.defaultPricePerKg),
        packedCounts: input.packedCounts || {
          plain05kg: 0,
          plain1kg: 0,
          named05kg: 0,
          named1kg: 0,
          other05kg: 0,
          other1kg: 0,
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return prodId;
  } catch (error) {
    handleFirestoreError(
      error,
      input.id ? OperationType.UPDATE : OperationType.CREATE,
      `businesses/${bizId}/products/${prodId}`,
    );
  }
}

export async function deleteProduct(bizId: string, productId: string): Promise<void> {
  if (isSupabaseMode()) return deleteProductSb(bizId, productId);
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/products/${productId}`);
  }
}

// ---------------- Production Orders ----------------
export async function createProductionOrder(
  bizId: string,
  uid: string,
  input: {
    productId: string;
    productName: string;
    targetKg: number;
    orderType: 'regular' | 'customer_order';
    customerId: string;
    customerName: string;
    notes: string;
  },
): Promise<string> {
  if (isSupabaseMode()) return createProductionOrderSb(bizId, uid, input);
  const orderId = makeId('po');
  try {
    await setDoc(doc(db, 'businesses', bizId, 'productionOrders', orderId), {
      productId: input.productId,
      productName: input.productName,
      targetKg: Math.max(0.5, input.targetKg),
      producedKg: 0,
      orderType: input.orderType,
      customerId: input.customerId || '',
      customerName: input.customerName || '',
      rawMaterialsUsed: [],
      status: 'assigned',
      notes: input.notes.trim(),
      assignedBy: uid,
      completedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `businesses/${bizId}/productionOrders/${orderId}`);
  }
}

export async function updateProductionOrderStatus(
  bizId: string,
  uid: string,
  order: ProductionOrder,
  product: Product | undefined,
  rawMaterialsList: RawMaterial[],
  updates: {
    status: 'assigned' | 'in_progress' | 'completed';
    producedKg: number;
    rawMaterialsUsed: RawMaterialUsageItem[];
    notes: string;
  },
): Promise<void> {
  if (isSupabaseMode()) {
    return updateProductionOrderStatusSb(bizId, uid, order, product, rawMaterialsList, updates);
  }
  try {
    const batch = writeBatch(db);
    const wasCompleted = order.status === 'completed';
    const isNowCompleted = updates.status === 'completed';

    batch.update(doc(db, 'businesses', bizId, 'productionOrders', order.id), {
      producedKg: Math.max(0, updates.producedKg),
      rawMaterialsUsed: updates.rawMaterialsUsed.slice(0, 15),
      status: updates.status,
      notes: updates.notes.trim(),
      completedBy: isNowCompleted ? uid : order.completedBy,
      updatedAt: serverTimestamp(),
    });

    if (!wasCompleted && isNowCompleted) {
      if (product && updates.producedKg > 0) {
        batch.update(doc(db, 'businesses', bizId, 'products', product.id), {
          looseStockKg: Number((product.looseStockKg + updates.producedKg).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }
      for (const used of updates.rawMaterialsUsed) {
        if (used.quantity <= 0) continue;
        const rm = rawMaterialsList.find((m) => m.id === used.materialId);
        if (rm) {
          batch.update(doc(db, 'businesses', bizId, 'rawMaterials', rm.id), {
            currentStock: Math.max(0, Number((rm.currentStock - used.quantity).toFixed(2))),
            updatedAt: serverTimestamp(),
          });
          const logId = makeId('rmlog');
          batch.set(doc(db, 'businesses', bizId, 'rawMaterialLogs', logId), {
            materialId: rm.id,
            materialName: rm.name,
            type: 'usage',
            quantity: used.quantity,
            unit: rm.unit,
            note: `Used in ${order.productName} production (${updates.producedKg} kg)`,
            recordedBy: uid,
            createdAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `businesses/${bizId}/productionOrders/${order.id}`);
  }
}

export async function deleteProductionOrder(bizId: string, orderId: string): Promise<void> {
  if (isSupabaseMode()) return deleteProductionOrderSb(bizId, orderId);
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'productionOrders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/productionOrders/${orderId}`);
  }
}

export async function deleteProductionOrdersBulk(bizId: string, orderIds: string[]): Promise<void> {
  if (orderIds.length === 0) return;
  if (isSupabaseMode()) return deleteProductionOrdersBulkSb(bizId, orderIds);
  const batch = writeBatch(db);
  for (const id of orderIds) {
    batch.delete(doc(db, 'businesses', bizId, 'productionOrders', id));
  }
  await batch.commit();
}

// ---------------- Master Packet Types ----------------
export function subscribeToPackTypes(
  bizId: string,
  onPackTypes: (items: MasterPackType[]) => void,
): () => void {
  if (isSupabaseMode()) {
    return subscribeSupabasePackTypes(bizId, onPackTypes);
  }
  const key = `ms_namkeen_pack_types_${bizId}`;
  const load = () => {
    try {
      const raw = window.localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      onPackTypes(Array.isArray(parsed) ? parsed : []);
    } catch {
      onPackTypes([]);
    }
  };
  load();
  window.addEventListener('storage', load);
  return () => window.removeEventListener('storage', load);
}

export async function saveMasterPackType(
  bizId: string,
  input: { id?: string; name: string; color: string },
): Promise<MasterPackType> {
  if (isSupabaseMode()) return saveMasterPackTypeSb(bizId, input);
  const key = `ms_namkeen_pack_types_${bizId}`;
  const id = input.id || `pt_${sanitizePackKeyId(input.name)}_${Math.random().toString(36).slice(2, 6)}`;
  const item: MasterPackType = { id, name: input.name.trim(), color: input.color || '#D97706' };
  const raw = window.localStorage.getItem(key);
  const current: MasterPackType[] = raw ? JSON.parse(raw) : [];
  const next = input.id ? current.map((p) => (p.id === input.id ? item : p)) : [...current, item];
  window.localStorage.setItem(key, JSON.stringify(next));
  return item;
}

export async function deleteMasterPackType(bizId: string, packTypeId: string): Promise<void> {
  if (isSupabaseMode()) return deleteMasterPackTypeSb(bizId, packTypeId);
  const key = `ms_namkeen_pack_types_${bizId}`;
  const raw = window.localStorage.getItem(key);
  const current: MasterPackType[] = raw ? JSON.parse(raw) : [];
  window.localStorage.setItem(key, JSON.stringify(current.filter((p) => p.id !== packTypeId)));
}

// ---------------- Packing Orders ----------------
export async function createPackingOrder(
  bizId: string,
  uid: string,
  input: {
    productId: string;
    productName: string;
    brandType: 'plain' | 'named' | 'other_name';
    customBrandName: string;
    packSizeKg: 0.5 | 1;
    targetPackets: number;
    notes: string;
  },
): Promise<string> {
  if (isSupabaseMode()) return createPackingOrderSb(bizId, uid, input);
  const orderId = makeId('pk');
  const totalKgRequired = Number((input.targetPackets * input.packSizeKg).toFixed(2));
  try {
    await setDoc(doc(db, 'businesses', bizId, 'packingOrders', orderId), {
      productId: input.productId,
      productName: input.productName,
      brandType: input.brandType,
      customBrandName: input.customBrandName.trim(),
      packSizeKg: input.packSizeKg,
      targetPackets: Math.max(1, Math.round(input.targetPackets)),
      packedPackets: 0,
      totalKgRequired,
      status: 'assigned',
      notes: input.notes.trim(),
      assignedBy: uid,
      completedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `businesses/${bizId}/packingOrders/${orderId}`);
  }
}

export async function updatePackingOrderStatus(
  bizId: string,
  uid: string,
  order: PackingOrder,
  product: Product | undefined,
  updates: {
    status: 'assigned' | 'in_progress' | 'completed';
    packedPackets: number;
    notes: string;
  },
  packTypes: MasterPackType[] = [],
): Promise<void> {
  if (isSupabaseMode()) {
    return updatePackingOrderStatusSb(bizId, uid, order, product, updates, packTypes);
  }
  try {
    const batch = writeBatch(db);
    const wasCompleted = order.status === 'completed';
    const isNowCompleted = updates.status === 'completed';

    batch.update(doc(db, 'businesses', bizId, 'packingOrders', order.id), {
      packedPackets: Math.max(0, Math.round(updates.packedPackets)),
      status: updates.status,
      notes: updates.notes.trim(),
      completedBy: isNowCompleted ? uid : order.completedBy,
      updatedAt: serverTimestamp(),
    });

    if (!wasCompleted && isNowCompleted && product && updates.packedPackets > 0) {
      const kgUsed = Number((updates.packedPackets * order.packSizeKg).toFixed(2));
      const variantKey = resolvePackingOrderCountKey(order, packTypes);
      const nextCounts = {
        ...product.packedCounts,
        [variantKey]: (Number(product.packedCounts[variantKey]) || 0) + Math.round(updates.packedPackets),
      };
      batch.update(doc(db, 'businesses', bizId, 'products', product.id), {
        looseStockKg: Math.max(0, Number((product.looseStockKg - kgUsed).toFixed(2))),
        packedCounts: nextCounts,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `businesses/${bizId}/packingOrders/${order.id}`);
  }
}

export async function deletePackingOrder(bizId: string, orderId: string): Promise<void> {
  if (isSupabaseMode()) return deletePackingOrderSb(bizId, orderId);
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'packingOrders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/packingOrders/${orderId}`);
  }
}

export async function deletePackingOrdersBulk(bizId: string, orderIds: string[]): Promise<void> {
  if (orderIds.length === 0) return;
  if (isSupabaseMode()) return deletePackingOrdersBulkSb(bizId, orderIds);
  const batch = writeBatch(db);
  for (const id of orderIds) {
    batch.delete(doc(db, 'businesses', bizId, 'packingOrders', id));
  }
  await batch.commit();
}

// ---------------- Customers & Custom Pricing ----------------
export async function saveCustomer(
  bizId: string,
  input: {
    id?: string;
    name: string;
    phone: string;
    address: string;
    routeArea: string;
    customPrices: Record<string, number>;
    notes: string;
  },
): Promise<string> {
  if (isSupabaseMode()) return saveCustomerSb(bizId, input);
  const customerId = input.id || makeId('cust');
  try {
    if (input.id) {
      await updateDoc(doc(db, 'businesses', bizId, 'customers', input.id), {
        name: input.name.trim(),
        phone: input.phone.trim(),
        address: input.address.trim(),
        routeArea: input.routeArea.trim(),
        customPrices: input.customPrices,
        notes: input.notes.trim(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'businesses', bizId, 'customers', customerId), {
        name: input.name.trim(),
        phone: input.phone.trim(),
        address: input.address.trim(),
        routeArea: input.routeArea.trim(),
        customPrices: input.customPrices,
        totalBilled: 0,
        totalPaid: 0,
        pendingDue: 0,
        notes: input.notes.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return customerId;
  } catch (error) {
    handleFirestoreError(
      error,
      input.id ? OperationType.UPDATE : OperationType.CREATE,
      `businesses/${bizId}/customers/${customerId}`,
    );
  }
}

export async function deleteCustomer(bizId: string, customerId: string): Promise<void> {
  if (isSupabaseMode()) return deleteCustomerSb(bizId, customerId);
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/customers/${customerId}`);
  }
}

function applyStockChange(
  productMap: Map<string, { looseStockKg: number; packedCounts: Product['packedCounts'] }>,
  product: Product,
  packType: StockPackType,
  deltaQty: number,
) {
  const current = productMap.get(product.id) || {
    looseStockKg: product.looseStockKg,
    packedCounts: { ...product.packedCounts },
  };
  if (packType === 'loose_kg') {
    current.looseStockKg = Math.max(0, Number((current.looseStockKg + deltaQty).toFixed(2)));
  } else {
    const meta = getStockPackMeta(packType);
    const key = meta.countKey || packType;
    const prevCount = Number(current.packedCounts[key]) || 0;
    current.packedCounts[key] = Math.max(0, Math.round(prevCount + deltaQty));
  }
  productMap.set(product.id, current);
}

// ---------------- Feri Trips ----------------
export async function createFeriTrip(
  bizId: string,
  uid: string,
  products: Product[],
  input: {
    tripDate: string;
    driverName: string;
    routeArea: string;
    loadedItems: FeriLoadItem[];
    notes: string;
  },
): Promise<string> {
  if (isSupabaseMode()) return createFeriTripSb(bizId, uid, products, input);
  const tripId = makeId('feri');
  const totalLoadedValue = Number(
    input.loadedItems.reduce((sum, item) => sum + item.loadedQty * item.unitPrice, 0).toFixed(2),
  );
  try {
    const batch = writeBatch(db);
    const productMap = new Map<string, { looseStockKg: number; packedCounts: Product['packedCounts'] }>();

    for (const item of input.loadedItems) {
      const prod = products.find((p) => p.id === item.productId);
      if (prod && item.loadedQty > 0) {
        applyStockChange(productMap, prod, item.packType, -item.loadedQty);
      }
    }

    for (const [productId, stock] of productMap.entries()) {
      batch.update(doc(db, 'businesses', bizId, 'products', productId), {
        looseStockKg: stock.looseStockKg,
        packedCounts: stock.packedCounts,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'businesses', bizId, 'feriTrips', tripId), {
      tripDate: input.tripDate,
      driverName: input.driverName.trim(),
      routeArea: input.routeArea.trim(),
      status: 'on_route',
      loadedItems: input.loadedItems.slice(0, 30),
      totalLoadedValue,
      totalSoldValue: 0,
      cashCollected: 0,
      creditGiven: 0,
      notes: input.notes.trim(),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return tripId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `businesses/${bizId}/feriTrips/${tripId}`);
  }
}

export async function settleFeriTrip(
  bizId: string,
  trip: FeriTrip,
  products: Product[],
  updatedItems: FeriLoadItem[],
  cashCollected: number,
  creditGiven: number,
  notes: string,
): Promise<void> {
  if (isSupabaseMode()) {
    return settleFeriTripSb(bizId, trip, products, updatedItems, cashCollected, creditGiven, notes);
  }
  const totalSoldValue = Number(
    updatedItems.reduce((sum, item) => sum + item.soldQty * item.unitPrice, 0).toFixed(2),
  );
  try {
    const batch = writeBatch(db);
    const productMap = new Map<string, { looseStockKg: number; packedCounts: Product['packedCounts'] }>();

    for (const item of updatedItems) {
      const prod = products.find((p) => p.id === item.productId);
      if (prod && item.returnedQty > 0) {
        applyStockChange(productMap, prod, item.packType, item.returnedQty);
      }
    }

    for (const [productId, stock] of productMap.entries()) {
      batch.update(doc(db, 'businesses', bizId, 'products', productId), {
        looseStockKg: stock.looseStockKg,
        packedCounts: stock.packedCounts,
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'businesses', bizId, 'feriTrips', trip.id), {
      status: 'returned_settled',
      loadedItems: updatedItems.slice(0, 30),
      totalSoldValue,
      cashCollected: Math.max(0, cashCollected),
      creditGiven: Math.max(0, creditGiven),
      notes: notes.trim(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `businesses/${bizId}/feriTrips/${trip.id}`);
  }
}

export async function deleteFeriTrip(bizId: string, tripId: string): Promise<void> {
  if (isSupabaseMode()) return deleteFeriTripSb(bizId, tripId);
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'feriTrips', tripId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/feriTrips/${tripId}`);
  }
}

// ---------------- Sales & Customer Ledger ----------------
export async function recordSale(
  bizId: string,
  uid: string,
  products: Product[],
  customer: Customer | undefined,
  input: {
    saleChannel: 'feri' | 'home_loose' | 'customer_order';
    feriTripId?: string;
    activeFeriTrip?: FeriTrip;
    customerName: string;
    items: SaleLineItem[];
    paidAmount: number;
    paymentMode: 'cash' | 'upi' | 'bank' | 'credit_bill';
    notes: string;
    deductFromWarehouse: boolean;
  },
): Promise<string> {
  if (isSupabaseMode()) return recordSaleSb(bizId, uid, products, customer, input);
  const saleId = makeId('sale');
  const totalAmount = Number(input.items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
  const paidAmount = Math.min(totalAmount, Math.max(0, Number(input.paidAmount.toFixed(2))));
  const dueAmount = Math.max(0, Number((totalAmount - paidAmount).toFixed(2)));
  const paymentStatus: Sale['paymentStatus'] =
    dueAmount <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'pending';

  try {
    const batch = writeBatch(db);

    if (input.deductFromWarehouse) {
      const productMap = new Map<string, { looseStockKg: number; packedCounts: Product['packedCounts'] }>();
      for (const item of input.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod && item.quantity > 0) {
          applyStockChange(productMap, prod, item.packType, -item.quantity);
        }
      }
      for (const [productId, stock] of productMap.entries()) {
        batch.update(doc(db, 'businesses', bizId, 'products', productId), {
          looseStockKg: stock.looseStockKg,
          packedCounts: stock.packedCounts,
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (input.activeFeriTrip && input.activeFeriTrip.status !== 'returned_settled') {
      const updatedLoaded = input.activeFeriTrip.loadedItems.map((li) => {
        const soldMatch = input.items.find(
          (si) => si.productId === li.productId && si.packType === li.packType,
        );
        if (!soldMatch) return li;
        const nextSold = Math.min(li.loadedQty, li.soldQty + soldMatch.quantity);
        return {
          ...li,
          soldQty: nextSold,
          returnedQty: Math.max(0, Number((li.loadedQty - nextSold).toFixed(2))),
        };
      });
      const nextSoldVal = Number(
        updatedLoaded.reduce((s, x) => s + x.soldQty * x.unitPrice, 0).toFixed(2),
      );
      batch.update(doc(db, 'businesses', bizId, 'feriTrips', input.activeFeriTrip.id), {
        loadedItems: updatedLoaded,
        totalSoldValue: nextSoldVal,
        cashCollected: Number((input.activeFeriTrip.cashCollected + paidAmount).toFixed(2)),
        creditGiven: Number((input.activeFeriTrip.creditGiven + dueAmount).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'businesses', bizId, 'sales', saleId), {
      saleChannel: input.saleChannel,
      feriTripId: input.feriTripId || '',
      customerId: customer?.id || '',
      customerName: customer?.name || input.customerName.trim() || 'Walk-in Customer',
      items: input.items.slice(0, 30),
      totalAmount,
      paidAmount,
      dueAmount,
      paymentStatus,
      notes: input.notes.trim(),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (customer) {
      const nextBilled = Number((customer.totalBilled + totalAmount).toFixed(2));
      const nextPaid = Number((customer.totalPaid + paidAmount).toFixed(2));
      const nextDue = Number((nextBilled - nextPaid).toFixed(2));

      batch.update(doc(db, 'businesses', bizId, 'customers', customer.id), {
        totalBilled: nextBilled,
        totalPaid: nextPaid,
        pendingDue: nextDue,
        updatedAt: serverTimestamp(),
      });

      const debitId = makeId('led');
      batch.set(doc(db, 'businesses', bizId, 'ledgerEntries', debitId), {
        customerId: customer.id,
        customerName: customer.name,
        entryType: 'sale_debit',
        saleId,
        amount: totalAmount,
        paymentMode: 'credit_bill',
        referenceNote: `${input.saleChannel.replace('_', ' ')} bill (${input.items.length} item${input.items.length > 1 ? 's' : ''})`,
        entryDate: todayIsoDate(),
        createdBy: uid,
        createdAt: serverTimestamp(),
      });

      if (paidAmount > 0) {
        const creditId = makeId('led');
        batch.set(doc(db, 'businesses', bizId, 'ledgerEntries', creditId), {
          customerId: customer.id,
          customerName: customer.name,
          entryType: 'payment_credit',
          saleId,
          amount: paidAmount,
          paymentMode: input.paymentMode === 'credit_bill' ? 'cash' : input.paymentMode,
          referenceNote: 'Payment received on sale',
          entryDate: todayIsoDate(),
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return saleId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${bizId}/sales/${saleId}`);
  }
}

export async function collectCustomerPayment(
  bizId: string,
  uid: string,
  customer: Customer,
  amount: number,
  paymentMode: 'cash' | 'upi' | 'bank',
  entryDate: string,
  referenceNote: string,
  linkedSale?: Sale,
): Promise<void> {
  if (isSupabaseMode()) {
    return collectCustomerPaymentSb(bizId, uid, customer, amount, paymentMode, entryDate, referenceNote, linkedSale);
  }
  const cleanAmount = Math.max(0.01, Number(amount.toFixed(2)));
  const entryId = makeId('led');
  try {
    const batch = writeBatch(db);
    const nextPaid = Number((customer.totalPaid + cleanAmount).toFixed(2));
    const nextDue = Number((customer.totalBilled - nextPaid).toFixed(2));

    batch.update(doc(db, 'businesses', bizId, 'customers', customer.id), {
      totalPaid: nextPaid,
      pendingDue: nextDue,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', bizId, 'ledgerEntries', entryId), {
      customerId: customer.id,
      customerName: customer.name,
      entryType: 'payment_credit',
      saleId: linkedSale?.id || '',
      amount: cleanAmount,
      paymentMode,
      referenceNote: referenceNote.trim() || 'Due payment collected',
      entryDate,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });

    if (linkedSale) {
      const nextSalePaid = Math.min(linkedSale.totalAmount, Number((linkedSale.paidAmount + cleanAmount).toFixed(2)));
      const nextSaleDue = Math.max(0, Number((linkedSale.totalAmount - nextSalePaid).toFixed(2)));
      const nextStatus: Sale['paymentStatus'] =
        nextSaleDue <= 0 ? 'paid' : nextSalePaid > 0 ? 'partial' : 'pending';
      batch.update(doc(db, 'businesses', bizId, 'sales', linkedSale.id), {
        paidAmount: nextSalePaid,
        dueAmount: nextSaleDue,
        paymentStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${bizId}/ledgerEntries/${entryId}`);
  }
}

export async function deleteSaleRecord(bizId: string, saleId: string): Promise<void> {
  if (isSupabaseMode()) return deleteSaleRecordSb(bizId, saleId);
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'sales', saleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/sales/${saleId}`);
  }
}

// ---------------- Roles & Team Invites ----------------
export async function saveRoleDefinition(
  bizId: string,
  members: BusinessMember[],
  input: {
    id?: string;
    name: string;
    baseType: BaseRoleType;
    description: string;
    permissions: PermissionMap;
  },
): Promise<string> {
  if (isSupabaseMode()) return saveRoleDefinitionSb(bizId, members, input);
  const roleId = input.id || makeId('role');
  try {
    const batch = writeBatch(db);
    if (input.id) {
      batch.update(doc(db, 'businesses', bizId, 'roles', input.id), {
        name: input.name.trim(),
        baseType: input.baseType,
        description: input.description.trim(),
        permissions: input.permissions,
        updatedAt: serverTimestamp(),
      });
      for (const m of members) {
        if (m.roleId === input.id) {
          batch.update(doc(db, 'businesses', bizId, 'members', m.uid), {
            roleName: input.name.trim(),
            baseType: input.baseType,
            permissions: input.permissions,
            updatedAt: serverTimestamp(),
          });
        }
      }
    } else {
      batch.set(doc(db, 'businesses', bizId, 'roles', roleId), {
        name: input.name.trim(),
        baseType: input.baseType,
        description: input.description.trim(),
        permissions: input.permissions,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return roleId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${bizId}/roles/${roleId}`);
  }
}

export async function createTeamInvite(
  bizId: string,
  bizName: string,
  uid: string,
  role: RoleDefinition,
  email: string,
  displayName: string,
): Promise<void> {
  if (isSupabaseMode()) return createTeamInviteSb(bizId, bizName, uid, role, email, displayName);
  const inviteId = makeId('inv');
  try {
    await setDoc(doc(db, 'invites', inviteId), {
      email: email.trim().toLowerCase(),
      displayName: displayName.trim(),
      businessId: bizId,
      businessName: bizName,
      roleId: role.id,
      roleName: role.name,
      baseType: role.baseType,
      permissions: role.permissions,
      status: 'pending',
      invitedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `invites/${inviteId}`);
  }
}

export async function createWorkerAccount(
  bizId: string,
  bizName: string,
  ownerUid: string,
  role: RoleDefinition,
  email: string,
  password: string,
  displayName: string,
): Promise<{ status: 'active' | 'pending_email_confirm' | 'invite_only'; message: string }> {
  if (isSupabaseMode()) {
    return createWorkerAccountSb(bizId, bizName, ownerUid, role, email, password, displayName);
  }
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = displayName.trim() || cleanEmail.split('@')[0] || 'Team Worker';
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid worker email address.');
  }
  if (!password || password.length < 6) {
    throw new Error('Worker password must be at least 6 characters.');
  }

  const secondaryName = 'worker_provision';
  const secondaryApp =
    getApps().find((a) => a.name === secondaryName) || initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  const secondaryDb = getFirestore(secondaryApp, firebaseConfig.firestoreDatabaseId);
  const invId = makeId('inv');

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
    await updateProfile(cred.user, { displayName: cleanName });

    await setDoc(doc(secondaryDb, 'users', cred.user.uid), {
      uid: cred.user.uid,
      displayName: cleanName,
      activeBusinessId: bizId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'businesses', bizId, 'members', cred.user.uid), {
      uid: cred.user.uid,
      displayName: cleanName,
      email: cleanEmail,
      roleId: role.id,
      roleName: role.name,
      baseType: role.baseType,
      permissions: role.permissions,
      status: 'active',
      inviteId: invId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'invites', invId), {
      email: cleanEmail,
      displayName: cleanName,
      businessId: bizId,
      businessName: bizName,
      roleId: role.id,
      roleName: role.name,
      baseType: role.baseType,
      permissions: role.permissions,
      status: 'accepted',
      invitedBy: ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await signOut(secondaryAuth);
    return {
      status: 'active',
      message: `${cleanName} is ready! Give them ${cleanEmail} and the password you set—they will go straight to their ${role.name} page.`,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      await createTeamInvite(bizId, bizName, ownerUid, role, cleanEmail, cleanName);
      return {
        status: 'invite_only',
        message: `${cleanEmail} already had an account. Role "${role.name}" is assigned—they will open their work screen directly on next sign-in with their existing password.`,
      };
    }
    throw err;
  }
}

export async function updateMemberRole(
  bizId: string,
  member: BusinessMember,
  newRole: RoleDefinition,
  status: 'active' | 'disabled',
): Promise<void> {
  if (isSupabaseMode()) return updateMemberRoleSb(bizId, member, newRole, status);
  try {
    await updateDoc(doc(db, 'businesses', bizId, 'members', member.uid), {
      roleId: newRole.id,
      roleName: newRole.name,
      baseType: newRole.baseType,
      permissions: newRole.permissions,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `businesses/${bizId}/members/${member.uid}`);
  }
}

export async function removeBusinessMember(
  bizId: string,
  ownerId: string,
  member: BusinessMember,
): Promise<void> {
  if (isSupabaseMode()) return removeBusinessMemberSb(bizId, ownerId, member);
  if (member.uid === ownerId) {
    throw new Error('The business owner cannot be removed.');
  }
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'businesses', bizId, 'members', member.uid));
    if (member.email) {
      const invRes = await getDocs(
        query(
          collection(db, 'invites'),
          where('businessId', '==', bizId),
          where('email', '==', member.email.toLowerCase()),
          limit(10),
        ),
      );
      invRes.docs.forEach((d) => batch.delete(d.ref));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/members/${member.uid}`);
  }
}

export async function deleteRoleDefinition(bizId: string, roleId: string): Promise<void> {
  if (isSupabaseMode()) return deleteRoleDefinitionSb(bizId, roleId);
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'roles', roleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/roles/${roleId}`);
  }
}

export async function deleteInvite(inviteId: string): Promise<void> {
  if (isSupabaseMode()) return deleteInviteSb(inviteId);
  try {
    await deleteDoc(doc(db, 'invites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `invites/${inviteId}`);
  }
}
