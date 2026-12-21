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
  [key: string]: number;
}

export type PackVariantKey = string;

export interface MasterPackType {
  id: string;
  name: string;
  color: string;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export type StockPackType = string;

export const LEGACY_PACK_TYPE_META: Record<
  string,
  { label: string; shortLabel: string; weightKg: number; countKey?: string; color?: string }
> = {
  plain_05kg: { label: 'Plain Pack (0.5 kg)', shortLabel: 'Plain 0.5kg', weightKg: 0.5, countKey: 'plain05kg', color: '#78716C' },
  plain_1kg: { label: 'Plain Pack (1 kg)', shortLabel: 'Plain 1kg', weightKg: 1, countKey: 'plain1kg', color: '#78716C' },
  named_05kg: { label: 'Named Pack (0.5 kg)', shortLabel: 'Named 0.5kg', weightKg: 0.5, countKey: 'named05kg', color: '#D97706' },
  named_1kg: { label: 'Named Pack (1 kg)', shortLabel: 'Named 1kg', weightKg: 1, countKey: 'named1kg', color: '#D97706' },
  other_05kg: { label: 'Other Name Pack (0.5 kg)', shortLabel: 'Other 0.5kg', weightKg: 0.5, countKey: 'other05kg', color: '#2B0854' },
  other_1kg: { label: 'Other Name Pack (1 kg)', shortLabel: 'Other 1kg', weightKg: 1, countKey: 'other1kg', color: '#2B0854' },
  loose_kg: { label: 'Loose Pack (kg)', shortLabel: 'Loose (kg)', weightKg: 1, color: '#D97706' },
};

export const PACK_TYPE_META = LEGACY_PACK_TYPE_META;

export const KG_PER_KATA = 20;

export function besanKgToKata(kg: number): number {
  if (!kg || kg <= 0) return 0;
  return Number((kg / KG_PER_KATA).toFixed(2));
}

export function kataToBesanKg(kata: number): number {
  if (!kata || kata <= 0) return 0;
  return Number((kata * KG_PER_KATA).toFixed(2));
}

export function formatKata(kata: number): string {
  const clean = Number((kata || 0).toFixed(2));
  if (clean === 0.5) return '0.5 kato';
  if (clean === 1) return '1 kato';
  return `${clean} kata`;
}

export function formatBesanKata(kg: number): string {
  return formatKata(besanKgToKata(kg));
}

export function sanitizePackKeyId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'pkt';
}

export function getMasterPackCountKey(packTypeId: string, sizeKg: 0.5 | 1): string {
  const suffix = sizeKg === 0.5 ? '05kg' : '1kg';
  return `m_${packTypeId}_${suffix}`;
}

export function getMasterStockPackType(packTypeId: string, sizeKg: 0.5 | 1): StockPackType {
  const suffix = sizeKg === 0.5 ? '05kg' : '1kg';
  return `m_${packTypeId}_${suffix}`;
}

export function parseMasterPackTypeKey(
  packType: string,
): { packTypeId: string; sizeKg: 0.5 | 1; countKey: string } | null {
  const m = packType.match(/^m_(.+)_(05kg|1kg)$/);
  if (!m) return null;
  return {
    packTypeId: m[1],
    sizeKg: m[2] === '05kg' ? 0.5 : 1,
    countKey: packType,
  };
}

export function getStockPackMeta(
  packType: string,
  packTypes: MasterPackType[] = [],
): {
  label: string;
  shortLabel: string;
  weightKg: number;
  countKey?: string;
  color: string;
  packName: string;
  isLoose: boolean;
  isMaster: boolean;
} {
  if (packType === 'loose_kg') {
    return {
      label: 'Loose (kg)',
      shortLabel: 'Loose (kg)',
      weightKg: 1,
      color: '#D97706',
      packName: 'Loose',
      isLoose: true,
      isMaster: false,
    };
  }
  const parsed = parseMasterPackTypeKey(packType);
  if (parsed) {
    const found = packTypes.find((pt) => pt.id === parsed.packTypeId);
    const packName = found?.name || 'Packet';
    return {
      label: `${packName} (${parsed.sizeKg} kg)`,
      shortLabel: `${packName} ${parsed.sizeKg}kg`,
      weightKg: parsed.sizeKg,
      countKey: parsed.countKey,
      color: found?.color || '#475569',
      packName,
      isLoose: false,
      isMaster: true,
    };
  }
  const legacy = LEGACY_PACK_TYPE_META[packType];
  if (legacy) {
    return {
      label: legacy.label,
      shortLabel: legacy.shortLabel,
      weightKg: legacy.weightKg,
      countKey: legacy.countKey,
      color: legacy.color || '#64748B',
      packName: legacy.shortLabel.replace(/\s*(0\.5kg|1kg)$/i, ''),
      isLoose: false,
      isMaster: false,
    };
  }
  return {
    label: packType,
    shortLabel: packType,
    weightKg: 1,
    countKey: packType,
    color: '#64748B',
    packName: packType,
    isLoose: false,
    isMaster: false,
  };
}

export function buildAllPackTypeOptions(
  packTypes: MasterPackType[],
): Array<{ value: StockPackType; label: string; shortLabel: string; weightKg: number; color: string }> {
  const options: Array<{
    value: StockPackType;
    label: string;
    shortLabel: string;
    weightKg: number;
    color: string;
  }> = [
    { value: 'loose_kg', label: 'Loose (kg)', shortLabel: 'Loose (kg)', weightKg: 1, color: '#D97706' },
  ];
  for (const pt of packTypes) {
    options.push({
      value: getMasterStockPackType(pt.id, 0.5),
      label: `${pt.name} (0.5 kg)`,
      shortLabel: `${pt.name} 0.5kg`,
      weightKg: 0.5,
      color: pt.color,
    });
    options.push({
      value: getMasterStockPackType(pt.id, 1),
      label: `${pt.name} (1 kg)`,
      shortLabel: `${pt.name} 1kg`,
      weightKg: 1,
      color: pt.color,
    });
  }
  return options;
}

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
  packTypeId?: string;
  packColor?: string;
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
  packLabel?: string;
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
  customerPhone?: string;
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
  | 'selling'
  | 'sales_feri'
  | 'customers_ledger'
  | 'payments_due'
  | 'role_management'
  | 'roles_settings';

export function getPackedTotalKg(counts: PackedCounts): number {
  let total = 0;
  for (const [key, val] of Object.entries(counts || {})) {
    const num = Number(val) || 0;
    if (num <= 0) continue;
    if (key.endsWith('05kg')) total += num * 0.5;
    else if (key.endsWith('1kg')) total += num * 1;
  }
  return Number(total.toFixed(2));
}

export function getTotalPacketCount(counts: PackedCounts): number {
  let total = 0;
  for (const val of Object.values(counts || {})) {
    const num = Number(val) || 0;
    if (num > 0) total += Math.round(num);
  }
  return total;
}

export function getPackVariantKey(brandType: BrandPackType, sizeKg: 0.5 | 1): PackVariantKey {
  if (brandType === 'plain') return sizeKg === 0.5 ? 'plain05kg' : 'plain1kg';
  if (brandType === 'named') return sizeKg === 0.5 ? 'named05kg' : 'named1kg';
  return sizeKg === 0.5 ? 'other05kg' : 'other1kg';
}

export function resolvePackingOrderCountKey(
  order: PackingOrder,
  packTypes: MasterPackType[] = [],
): string {
  if (order.packTypeId) {
    return getMasterPackCountKey(order.packTypeId, order.packSizeKg);
  }
  const byName = order.customBrandName?.trim()
    ? packTypes.find((pt) => pt.name.toLowerCase() === order.customBrandName.trim().toLowerCase())
    : undefined;
  if (byName) {
    return getMasterPackCountKey(byName.id, order.packSizeKg);
  }
  return getPackVariantKey(order.brandType, order.packSizeKg);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount || 0);
}
