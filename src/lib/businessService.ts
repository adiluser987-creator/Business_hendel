import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BaseRoleType,
  Business,
  BusinessInvite,
  BusinessMember,
  Customer,
  EMPTY_CUSTOM_PERMISSIONS,
  FULL_OWNER_PERMISSIONS,
  FeriLoadItem,
  FeriTrip,
  PACKING_MANAGER_PERMISSIONS,
  PACK_TYPE_META,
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
  getPackVariantKey,
} from '../types/business';
import { OperationType, db, handleFirestoreError } from './firebase';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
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
  try {
    const q = query(collection(db, 'businesses'), where('ownerId', '==', uid), limit(10));
    const res = await getDocs(q);
    return res.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Business, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'businesses');
  }
}

export async function acceptInvite(user: User, invite: BusinessInvite): Promise<void> {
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
  user: User,
  businessName: string,
  includeStarterData: boolean,
): Promise<string> {
  const businessId = makeId('biz');
  try {
    // 1. Create the root business document first so subsequent subcollection rules see bizExists(businessId)
    await setDoc(doc(db, 'businesses', businessId), {
      name: businessName.trim(),
      ownerId: user.uid,
      currency: 'INR',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Create the Owner membership document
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

    // 3. Seed the default roles and update the user's activeBusinessId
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
        description: 'Sees Owner production targets, logs raw materials used, and completes batches (no delete).',
        permissions: PRODUCTION_MANAGER_PERMISSIONS,
      },
      {
        id: 'role_packing',
        name: 'Packing Manager',
        baseType: 'packing',
        description: 'Sees Owner packing instructions (0.5kg/1kg Plain, Named, Other) and completes packing (no delete).',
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

    // 4. Seed optional starter Namkeen catalog in its own batch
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

    // Only apply stock deltas on transition into completed so we never double-credit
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
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'productionOrders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/productionOrders/${orderId}`);
  }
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
): Promise<void> {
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
      const variantKey = getPackVariantKey(order.brandType, order.packSizeKg);
      const nextCounts = {
        ...product.packedCounts,
        [variantKey]: product.packedCounts[variantKey] + Math.round(updates.packedPackets),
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
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'packingOrders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/packingOrders/${orderId}`);
  }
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
  try {
    await deleteDoc(doc(db, 'businesses', bizId, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${bizId}/customers/${customerId}`);
  }
}

// Helper to apply stock deductions/additions to a product map in memory before batch write
function applyStockChange(
  productMap: Map<string, { looseStockKg: number; packedCounts: Product['packedCounts'] }>,
  product: Product,
  packType: StockPackType,
  deltaQty: number, // negative = deduct, positive = add back
) {
  const current = productMap.get(product.id) || {
    looseStockKg: product.looseStockKg,
    packedCounts: { ...product.packedCounts },
  };
  if (packType === 'loose_kg') {
    current.looseStockKg = Math.max(0, Number((current.looseStockKg + deltaQty).toFixed(2)));
  } else {
    const key = PACK_TYPE_META[packType].countKey!;
    current.packedCounts[key] = Math.max(0, Math.round(current.packedCounts[key] + deltaQty));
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
  const totalSoldValue = Number(
    updatedItems.reduce((sum, item) => sum + item.soldQty * item.unitPrice, 0).toFixed(2),
  );
  try {
    const batch = writeBatch(db);
    const productMap = new Map<string, { looseStockKg: number; packedCounts: Product['packedCounts'] }>();

    // Return unsold/leftover items back to inventory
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
    deductFromWarehouse: boolean; // false if already deducted on Feri Load
  },
): Promise<string> {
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

    // If linked to an active Feri Trip, increment soldQty on matching loadedItems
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
      // Keep active members synced with role edits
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

export async function updateMemberRole(
  bizId: string,
  member: BusinessMember,
  newRole: RoleDefinition,
  status: 'active' | 'disabled',
): Promise<void> {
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

export async function deleteInvite(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'invites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `invites/${inviteId}`);
  }
}
