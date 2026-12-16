import type { Timestamp } from 'firebase/firestore';

export type TimestampLike = Timestamp | string | Date | null | undefined;

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export type BaseRoleType = 'owner' | 'production' | 'packing' | 'custom';

export interface PermissionMap {
  canManageRoles: boolean;
  rawMaterialView: boolean;
  rawMaterialWrite: boolean;
  rawMaterialDelete: boolean;
  productionView: boolean;
  productionWrite: boolean;
  productionDelete: boolean;
  packingView: boolean;
  packingWrite: boolean;
  packingDelete: boolean;
  inventoryView: boolean;
  inventoryWrite: boolean;
  inventoryDelete: boolean;
  salesView: boolean;
  salesWrite: boolean;
  salesDelete: boolean;
  feriView: boolean;
  feriWrite: boolean;
  feriDelete: boolean;
  customersView: boolean;
  customersWrite: boolean;
  customersDelete: boolean;
  paymentsView: boolean;
  paymentsWrite: boolean;
  paymentsDelete: boolean;
}

export type PermissionKey = keyof PermissionMap;

export const FULL_OWNER_PERMISSIONS: PermissionMap = {
  canManageRoles: true,
  rawMaterialView: true,
  rawMaterialWrite: true,
  rawMaterialDelete: true,
  productionView: true,
  productionWrite: true,
  productionDelete: true,
  packingView: true,
  packingWrite: true,
  packingDelete: true,
  inventoryView: true,
  inventoryWrite: true,
  inventoryDelete: true,
  salesView: true,
  salesWrite: true,
  salesDelete: true,
  feriView: true,
  feriWrite: true,
  feriDelete: true,
  customersView: true,
  customersWrite: true,
  customersDelete: true,
  paymentsView: true,
  paymentsWrite: true,
  paymentsDelete: true,
};

export const PRODUCTION_MANAGER_PERMISSIONS: PermissionMap = {
  canManageRoles: false,
  rawMaterialView: false,
  rawMaterialWrite: false,
  rawMaterialDelete: false,
  productionView: true,
  productionWrite: true,
  productionDelete: false,
  packingView: false,
  packingWrite: false,
  packingDelete: false,
  inventoryView: false,
  inventoryWrite: false,
  inventoryDelete: false,
  salesView: false,
  salesWrite: false,
  salesDelete: false,
  feriView: false,
  feriWrite: false,
  feriDelete: false,
  customersView: false,
  customersWrite: false,
  customersDelete: false,
  paymentsView: false,
  paymentsWrite: false,
  paymentsDelete: false,
};

export const PACKING_MANAGER_PERMISSIONS: PermissionMap = {
  canManageRoles: false,
  rawMaterialView: false,
  rawMaterialWrite: false,
  rawMaterialDelete: false,
  productionView: false,
  productionWrite: false,
  productionDelete: false,
  packingView: true,
  packingWrite: true,
  packingDelete: false,
  inventoryView: false,
  inventoryWrite: false,
  inventoryDelete: false,
  salesView: false,
  salesWrite: false,
  salesDelete: false,
  feriView: false,
  feriWrite: false,
  feriDelete: false,
  customersView: false,
  customersWrite: false,
  customersDelete: false,
  paymentsView: false,
  paymentsWrite: false,
  paymentsDelete: false,
};

export const EMPTY_CUSTOM_PERMISSIONS: PermissionMap = {
  canManageRoles: false,
  rawMaterialView: false,
  rawMaterialWrite: false,
  rawMaterialDelete: false,
  productionView: false,
  productionWrite: false,
  productionDelete: false,
  packingView: false,
  packingWrite: false,
  packingDelete: false,
  inventoryView: true,
  inventoryWrite: false,
  inventoryDelete: false,
  salesView: false,
  salesWrite: false,
  salesDelete: false,
  feriView: false,
  feriWrite: false,
  feriDelete: false,
  customersView: false,
  customersWrite: false,
  customersDelete: false,
  paymentsView: false,
  paymentsWrite: false,
  paymentsDelete: false,
};

export interface UserProfile {
  uid: string;
  displayName: string;
  activeBusinessId: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface Business {
  id: string;
  name: string;
  ownerId: string;
  currency: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface RoleDefinition {
  id: string;
  name: string;
  baseType: BaseRoleType;
  description: string;
  permissions: PermissionMap;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface BusinessMember {
  uid: string;
  displayName: string;
  email: string;
  roleId: string;
  roleName: string;
  baseType: BaseRoleType;
  permissions: PermissionMap;
  status: 'active' | 'disabled';
  inviteId: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface BusinessInvite {
  id: string;
  email: string;
  displayName: string;
  businessId: string;
  businessName: string;
  roleId: string;
  roleName: string;
  baseType: BaseRoleType;
  permissions: PermissionMap;
  status: 'pending' | 'accepted';
  invitedBy: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export type RawMaterialCategory = 'ingredient' | 'packaging' | 'fuel';
export type RawMaterialUnit = 'kg' | 'liter' | 'pcs';

export interface RawMaterial {
  id: string;
  name: string;
  category: RawMaterialCategory;
  unit: RawMaterialUnit;
  currentStock: number;
  minThreshold: number;
  costPerUnit: number;
  supplierName: string;
  createdBy: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface RawMaterialLog {
  id: string;
  materialId: string;
  materialName: string;
  type: 'purchase' | 'usage' | 'adjustment';
  quantity: number;
  unit: RawMaterialUnit;
  note: string;
  recordedBy: string;
  createdAt: TimestampLike;
}

export interface PackedCounts {
  plain05kg: number;
  plain1kg: number;
  named05kg: number;
  named1kg: number;
  other05kg: number;
  other1kg: number;
}

export type PackVariantKey = keyof PackedCounts;

export type StockPackType =
  | 'plain_05kg'
  | 'plain_1kg'
  | 'named_05kg'
  | 'named_1kg'
  | 'other_05kg'
  | 'other_1kg'
  | 'loose_kg';

export const PACK_TYPE_META: Record<
  StockPackType,
  { label: string; shortLabel: string; weightKg: number; countKey?: PackVariantKey }
> = {
  plain_05kg: { label: 'Plain Pack (0.5 kg)', shortLabel: 'Plain 0.5kg', weightKg: 0.5, countKey: 'plain05kg' },
  plain_1kg: { label: 'Plain Pack (1 kg)', shortLabel: 'Plain 1kg', weightKg: 1, countKey: 'plain1kg' },
  named_05kg: { label: 'Named Pack (0.5 kg)', shortLabel: 'Named 0.5kg', weightKg: 0.5, countKey: 'named05kg' },
  named_1kg: { label: 'Named Pack (1 kg)', shortLabel: 'Named 1kg', weightKg: 1, countKey: 'named1kg' },
  other_05kg: { label: 'Other Name Pack (0.5 kg)', shortLabel: 'Other 0.5kg', weightKg: 0.5, countKey: 'other05kg' },
  other_1kg: { label: 'Other Name Pack (1 kg)', shortLabel: 'Other 1kg', weightKg: 1, countKey: 'other1kg' },
  loose_kg: { label: 'Loose Pack (kg)', shortLabel: 'Loose (kg)', weightKg: 1 },
};

export interface Product {
  id: string;
  name: string;
  category: 'standard' | 'custom_order';
  looseStockKg: number;
  defaultPricePerKg: number;
  packedCounts: PackedCounts;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface RawMaterialUsageItem {
  materialId: string;
  materialName: string;
  quantity: number;
  unit: RawMaterialUnit;
}

export interface ProductionOrder {
  id: string;
  productId: string;
  productName: string;
  targetKg: number;
  producedKg: number;
  orderType: 'regular' | 'customer_order';
  customerId: string;
  customerName: string;
  rawMaterialsUsed: RawMaterialUsageItem[];
  status: 'assigned' | 'in_progress' | 'completed';
  notes: string;
  assignedBy: string;
  completedBy: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export type BrandPackType = 'plain' | 'named' | 'other_name';

export interface PackingOrder {
  id: string;
  productId: string;
  productName: string;
  brandType: BrandPackType;
  customBrandName: string;
  packSizeKg: 0.5 | 1;
  targetPackets: number;
  packedPackets: number;
  totalKgRequired: number;
  status: 'assigned' | 'in_progress' | 'completed';
  notes: string;
  assignedBy: string;
  completedBy: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  routeArea: string;
  customPrices: Record<string, number>;
  totalBilled: number;
  totalPaid: number;
  pendingDue: number;
  notes: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface FeriLoadItem {
  itemKey: string;
  productId: string;
  productName: string;
  packType: StockPackType;
  packSizeKg: number;
  loadedQty: number;
  soldQty: number;
  returnedQty: number;
  unitPrice: number;
}

export interface FeriTrip {
  id: string;
  tripDate: string;
  driverName: string;
  routeArea: string;
  status: 'loaded' | 'on_route' | 'returned_settled';
  loadedItems: FeriLoadItem[];
  totalLoadedValue: number;
  totalSoldValue: number;
  cashCollected: number;
  creditGiven: number;
  notes: string;
  createdBy: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface SaleLineItem {
  productId: string;
  productName: string;
  packType: StockPackType;
  packSizeKg: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  saleChannel: 'feri' | 'home_loose' | 'customer_order';
  feriTripId: string;
  customerId: string;
  customerName: string;
  items: SaleLineItem[];
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: 'paid' | 'partial' | 'pending';
  notes: string;
  createdBy: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface LedgerEntry {
  id: string;
  customerId: string;
  customerName: string;
  entryType: 'sale_debit' | 'payment_credit' | 'opening_balance';
  saleId: string;
  amount: number;
  paymentMode: 'cash' | 'upi' | 'bank' | 'credit_bill';
  referenceNote: string;
  entryDate: string;
  createdBy: string;
  createdAt: TimestampLike;
}

export type AppSection =
  | 'overview'
  | 'inventory'
  | 'raw_materials'
  | 'production'
  | 'packing'
  | 'sales_feri'
  | 'customers_ledger'
  | 'payments_due'
  | 'role_management'
  | 'roles_settings';

export function getPackedTotalKg(counts: PackedCounts): number {
  return (
    counts.plain05kg * 0.5 +
    counts.plain1kg * 1 +
    counts.named05kg * 0.5 +
    counts.named1kg * 1 +
    counts.other05kg * 0.5 +
    counts.other1kg * 1
  );
}

export function getPackVariantKey(brandType: BrandPackType, sizeKg: 0.5 | 1): PackVariantKey {
  if (brandType === 'plain') return sizeKg === 0.5 ? 'plain05kg' : 'plain1kg';
  if (brandType === 'named') return sizeKg === 0.5 ? 'named05kg' : 'named1kg';
  return sizeKg === 0.5 ? 'other05kg' : 'other1kg';
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount || 0);
}
