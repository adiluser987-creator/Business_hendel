import { createClient, type User as SupabaseUser } from '@supabase/supabase-js';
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
  formatBesanKata,
  getStockPackMeta,
  resolvePackingOrderCountKey,
  sanitizePackKeyId,
} from '../types/business';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './backendConfig';
import { getSupabaseClient } from './supabaseClient';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function toAppUser(u: SupabaseUser | null): AppUser | null {
  if (!u) return null;
  const meta = (u.user_metadata || {}) as Record<string, unknown>;
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    u.email?.split('@')[0] ||
    'Team User';
  return {
    uid: u.id,
    email: u.email ?? null,
    displayName,
  };
}

// Local immediate refresh bus so UI updates instantaneously on mutations even before Realtime arrives
const tableRefreshListeners = new Map<string, Set<() => void>>();

function registerTableListener(table: string, fn: () => void): () => void {
  let set = tableRefreshListeners.get(table);
  if (!set) {
    set = new Set();
    tableRefreshListeners.set(table, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
  };
}

function emitTablesChanged(tables: string[]) {
  for (const table of tables) {
    const set = tableRefreshListeners.get(table);
    if (set) {
      set.forEach((fn) => fn());
    }
  }
}

function throwIfError(error: { message: string } | null, context: string): void {
  if (error) {
    throw new Error(`${context}: ${error.message}`);
  }
}

// ---------------- Row Mappers (snake_case DB -> camelCase App) ----------------
type Row = Record<string, any>;

function mapUserProfile(r: Row): UserProfile {
  return {
    uid: r.uid,
    displayName: r.display_name,
    activeBusinessId: r.active_business_id || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapBusiness(r: Row): Business {
  return {
    id: r.id,
    name: r.name,
    ownerId: r.owner_id,
    currency: r.currency || 'INR',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapRole(r: Row): RoleDefinition {
  return {
    id: r.id,
    name: r.name,
    baseType: r.base_type,
    description: r.description || '',
    permissions: r.permissions,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapMember(r: Row): BusinessMember {
  return {
    uid: r.uid,
    displayName: r.display_name,
    email: r.email,
    roleId: r.role_id,
    roleName: r.role_name,
    baseType: r.base_type,
    permissions: r.permissions,
    status: r.status,
    inviteId: r.invite_id || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapInvite(r: Row): BusinessInvite {
  return {
    id: r.id,
    email: r.email,
    displayName: r.display_name,
    businessId: r.business_id,
    businessName: r.business_name,
    roleId: r.role_id,
    roleName: r.role_name,
    baseType: r.base_type,
    permissions: r.permissions,
    status: r.status,
    invitedBy: r.invited_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapRawMaterial(r: Row): RawMaterial {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    unit: r.unit,
    currentStock: Number(r.current_stock || 0),
    minThreshold: Number(r.min_threshold || 0),
    costPerUnit: Number(r.cost_per_unit || 0),
    supplierName: r.supplier_name || '',
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapRawMaterialLog(r: Row): RawMaterialLog {
  return {
    id: r.id,
    materialId: r.material_id,
    materialName: r.material_name,
    type: r.type,
    quantity: Number(r.quantity || 0),
    unit: r.unit,
    note: r.note || '',
    recordedBy: r.recorded_by,
    createdAt: r.created_at,
  };
}

function mapProduct(r: Row): Product {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    looseStockKg: Number(r.loose_stock_kg || 0),
    defaultPricePerKg: Number(r.default_price_per_kg || 0),
    packedCounts: r.packed_counts || {
      plain05kg: 0,
      plain1kg: 0,
      named05kg: 0,
      named1kg: 0,
      other05kg: 0,
      other1kg: 0,
    },
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapProductionOrder(r: Row): ProductionOrder {
  return {
    id: r.id,
    productId: r.product_id,
    productName: r.product_name,
    targetKg: Number(r.target_kg || 0),
    producedKg: Number(r.produced_kg || 0),
    orderType: r.order_type,
    customerId: r.customer_id || '',
    customerName: r.customer_name || '',
    rawMaterialsUsed: r.raw_materials_used || [],
    status: r.status,
    notes: r.notes || '',
    assignedBy: r.assigned_by,
    completedBy: r.completed_by || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapPackingOrder(r: Row): PackingOrder {
  return {
    id: r.id,
    productId: r.product_id,
    productName: r.product_name,
    brandType: r.brand_type,
    customBrandName: r.custom_brand_name || '',
    packSizeKg: Number(r.pack_size_kg) === 0.5 ? 0.5 : 1,
    targetPackets: Number(r.target_packets || 0),
    packedPackets: Number(r.packed_packets || 0),
    totalKgRequired: Number(r.total_kg_required || 0),
    status: r.status,
    notes: r.notes || '',
    assignedBy: r.assigned_by,
    completedBy: r.completed_by || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapCustomer(r: Row): Customer {
  return {
    id: r.id,
    name: r.name,
    phone: r.phone || '',
    address: r.address || '',
    routeArea: r.route_area || '',
    customPrices: r.custom_prices || {},
    totalBilled: Number(r.total_billed || 0),
    totalPaid: Number(r.total_paid || 0),
    pendingDue: Number(r.pending_due || 0),
    notes: r.notes || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapFeriTrip(r: Row): FeriTrip {
  return {
    id: r.id,
    tripDate: r.trip_date,
    driverName: r.driver_name,
    routeArea: r.route_area,
    status: r.status,
    loadedItems: r.loaded_items || [],
    totalLoadedValue: Number(r.total_loaded_value || 0),
    totalSoldValue: Number(r.total_sold_value || 0),
    cashCollected: Number(r.cash_collected || 0),
    creditGiven: Number(r.credit_given || 0),
    notes: r.notes || '',
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapSale(r: Row): Sale {
  return {
    id: r.id,
    saleChannel: r.sale_channel,
    feriTripId: r.feri_trip_id || '',
    customerId: r.customer_id || '',
    customerName: r.customer_name,
    items: r.items || [],
    totalAmount: Number(r.total_amount || 0),
    paidAmount: Number(r.paid_amount || 0),
    dueAmount: Number(r.due_amount || 0),
    paymentStatus: r.payment_status,
    notes: r.notes || '',
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapLedgerEntry(r: Row): LedgerEntry {
  return {
    id: r.id,
    customerId: r.customer_id,
    customerName: r.customer_name,
    entryType: r.entry_type,
    saleId: r.sale_id || '',
    amount: Number(r.amount || 0),
    paymentMode: r.payment_mode,
    referenceNote: r.reference_note || '',
    entryDate: r.entry_date,
    createdBy: r.created_by,
    createdAt: r.created_at,
  };
}

function mapMasterPackType(r: Row): MasterPackType {
  return {
    id: r.id,
    name: r.name,
    color: r.color || '#D97706',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ---------------- Master Packet Types (with graceful local fallback) ----------------
function getPackTypesStorageKey(bizId: string): string {
  return `ms_namkeen_pack_types_${bizId}`;
}

function readLocalPackTypes(bizId: string): MasterPackType[] {
  try {
    const raw = window.localStorage.getItem(getPackTypesStorageKey(bizId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalPackTypes(bizId: string, items: MasterPackType[]) {
  try {
    window.localStorage.setItem(getPackTypesStorageKey(bizId), JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function isMissingPackTypesTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = (err.code || '').toUpperCase();
  const msg = (err.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    (msg.includes('pack_types') && msg.includes('does not exist'))
  );
}

export async function saveMasterPackTypeSb(
  bizId: string,
  input: { id?: string; name: string; color: string },
): Promise<MasterPackType> {
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error('Packet name is required.');
  const cleanColor = input.color || '#D97706';
  const id = input.id || `pt_${sanitizePackKeyId(cleanName)}_${Math.random().toString(36).slice(2, 6)}`;
  const ts = nowIso();
  const item: MasterPackType = { id, name: cleanName, color: cleanColor, createdAt: ts, updatedAt: ts };

  const supabase = getSupabaseClient();
  const { error } = input.id
    ? await supabase
        .from('pack_types')
        .update({ name: cleanName, color: cleanColor, updated_at: ts })
        .eq('id', input.id)
        .eq('business_id', bizId)
    : await supabase.from('pack_types').insert({
        id,
        business_id: bizId,
        name: cleanName,
        color: cleanColor,
        created_at: ts,
        updated_at: ts,
      });

  if (error) {
    if (isMissingPackTypesTableError(error)) {
      const current = readLocalPackTypes(bizId);
      const next = input.id
        ? current.map((p) => (p.id === input.id ? { ...p, name: cleanName, color: cleanColor, updatedAt: ts } : p))
        : [...current, item];
      writeLocalPackTypes(bizId, next);
      emitTablesChanged(['pack_types']);
      return item;
    }
    throwIfError(error, 'Save packet type');
  }

  // Keep local cache fresh as well
  const current = readLocalPackTypes(bizId);
  const next = input.id
    ? current.map((p) => (p.id === input.id ? { ...p, name: cleanName, color: cleanColor, updatedAt: ts } : p))
    : [...current.filter((p) => p.id !== id), item];
  writeLocalPackTypes(bizId, next);

  emitTablesChanged(['pack_types']);
  return item;
}

export async function deleteMasterPackTypeSb(bizId: string, packTypeId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('pack_types')
    .delete()
    .eq('id', packTypeId)
    .eq('business_id', bizId);

  if (error && !isMissingPackTypesTableError(error)) {
    throwIfError(error, 'Delete packet type');
  }

  const next = readLocalPackTypes(bizId).filter((p) => p.id !== packTypeId);
  writeLocalPackTypes(bizId, next);
  emitTablesChanged(['pack_types']);
}

// ---------------- Auth ----------------
function formatSupabaseAuthError(err: { message?: string } | null, fallback: string): string {
  const raw = (err?.message || '').trim();
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email / Staff ID or password / PIN. Double-check your details, or use Email Code (OTP) / Forgot Password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email is not verified yet. Tap "Email Code (OTP)" to sign in with a 6-digit code, or click the verification link sent to your email.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many login emails sent in a short time. Please wait a minute or sign in with your password / Staff PIN.';
  }
  if (lower.includes('token has expired') || lower.includes('otp_expired') || lower.includes('invalid')) {
    if (lower.includes('otp') || lower.includes('token')) {
      return 'That 6-digit code is incorrect or expired. Please request a fresh code.';
    }
  }
  return raw ? `${fallback}: ${raw}` : fallback;
}

export function subscribeSupabaseAuth(
  callback: (user: AppUser | null) => void,
  onPasswordRecovery?: () => void,
): () => void {
  const supabase = getSupabaseClient();
  let active = true;

  supabase.auth
    .getSession()
    .then(({ data }) => {
      if (active) callback(toAppUser(data.session?.user ?? null));
    })
    .catch(() => {
      if (active) callback(null);
    });

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    if (!active) return;
    if (event === 'PASSWORD_RECOVERY' && onPasswordRecovery) {
      onPasswordRecovery();
    }
    callback(toAppUser(session?.user ?? null));
  });

  return () => {
    active = false;
    subscription.unsubscribe();
  };
}

export async function signInWithGoogleSupabase(): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });
  throwIfError(error, 'Google Sign-In');
}

export async function signInWithEmailSupabase(email: string, password: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Please enter your login ID / email and password / PIN.');
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (error) {
    throw new Error(formatSupabaseAuthError(error, 'Sign-In'));
  }
}

export async function sendEmailOtpSupabase(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: cleanEmail,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) {
    const lower = error.message.toLowerCase();
    if (lower.includes('signups not allowed') || lower.includes('user not found')) {
      throw new Error('No approved account found for this email. Ask your business owner to add you first.');
    }
    throw new Error(formatSupabaseAuthError(error, 'Send Email Code'));
  }
}

export async function verifyEmailOtpSupabase(email: string, token: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.trim().replace(/\s+/g, '');
  if (!cleanEmail || cleanToken.length < 6) {
    throw new Error('Enter the 6-digit code sent to your email.');
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: 'email',
  });
  if (error) {
    throw new Error(formatSupabaseAuthError(error, 'Verify Code'));
  }
}

export async function sendPasswordResetSupabase(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Enter your registered email address first.');
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo: window.location.origin,
  });
  if (error) {
    throw new Error(formatSupabaseAuthError(error, 'Reset Password'));
  }
}

export async function updatePasswordSupabase(newPassword: string): Promise<void> {
  if (!newPassword || newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (error) {
    throw new Error(formatSupabaseAuthError(error, 'Update Password'));
  }
}

export async function signUpWithEmailSupabase(
  email: string,
  password: string,
  displayName: string,
): Promise<{ needsEmailConfirmation: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = displayName.trim() || cleanEmail.split('@')[0] || 'Team User';
  if (!cleanEmail || password.length < 6) {
    throw new Error('Please enter a valid email and a password with at least 6 characters.');
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo: window.location.origin,
      data: {
        full_name: cleanName,
      },
    },
  });
  throwIfError(error, 'Create Account');
  return { needsEmailConfirmation: !data.session };
}

export async function signOutSupabase(): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signOut();
  throwIfError(error, 'Sign Out');
}

// ---------------- Profiles, Workspaces & Invites ----------------
export async function ensureUserProfileSb(user: AppUser): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  const { data: existing, error: selErr } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('uid', user.uid)
    .maybeSingle();
  throwIfError(selErr, 'Load user profile');
  if (existing) return mapUserProfile(existing);

  const ts = nowIso();
  const row = {
    uid: user.uid,
    display_name: user.displayName || user.email?.split('@')[0] || 'Team User',
    email: (user.email || '').toLowerCase(),
    phone: '',
    active_business_id: '',
    created_at: ts,
    updated_at: ts,
  };
  const { data: created, error: insErr } = await supabase
    .from('user_profiles')
    .insert(row)
    .select('*')
    .single();
  throwIfError(insErr, 'Create user profile');
  return mapUserProfile(created);
}

export async function findPendingInvitesSb(email: string): Promise<BusinessInvite[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('business_invites')
    .select('*')
    .eq('email', cleanEmail)
    .eq('status', 'pending')
    .limit(10);
  throwIfError(error, 'Find invites');
  return (data || []).map(mapInvite);
}

export async function findOwnedBusinessesSb(uid: string): Promise<Business[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('businesses')
    .select('*')
    .eq('owner_id', uid)
    .limit(10);
  throwIfError(error, 'Find owned businesses');
  return (data || []).map(mapBusiness);
}

export async function findMemberBusinessIdsSb(uid: string): Promise<string[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('business_members')
    .select('business_id')
    .eq('uid', uid)
    .eq('status', 'active')
    .limit(10);
  throwIfError(error, 'Find member businesses');
  return (data || []).map((r: Row) => String(r.business_id)).filter(Boolean);
}

export async function acceptInviteSb(user: AppUser, invite: BusinessInvite): Promise<void> {
  const supabase = getSupabaseClient();
  const ts = nowIso();

  const { data: existingMember, error: selMemErr } = await supabase
    .from('business_members')
    .select('uid, status')
    .eq('business_id', invite.businessId)
    .eq('uid', user.uid)
    .maybeSingle();
  throwIfError(selMemErr, 'Check membership');

  if (existingMember && existingMember.status === 'disabled') {
    throw new Error('Your access to this business was disabled by the owner.');
  }

  if (!existingMember) {
    const { error: memErr } = await supabase.from('business_members').insert({
      business_id: invite.businessId,
      uid: user.uid,
      display_name: user.displayName || invite.displayName,
      email: (user.email || invite.email).toLowerCase(),
      role_id: invite.roleId,
      role_name: invite.roleName,
      base_type: invite.baseType,
      permissions: invite.permissions,
      status: 'active',
      invite_id: invite.id,
      created_at: ts,
      updated_at: ts,
    });
    throwIfError(memErr, 'Create membership');
  }

  const { error: invErr } = await supabase
    .from('business_invites')
    .update({ status: 'accepted', updated_at: ts })
    .eq('id', invite.id);
  throwIfError(invErr, 'Mark invite accepted');

  const { error: profErr } = await supabase
    .from('user_profiles')
    .update({ active_business_id: invite.businessId, updated_at: ts })
    .eq('uid', user.uid);
  throwIfError(profErr, 'Update active business');

  emitTablesChanged(['business_members', 'business_invites']);
}

export async function switchActiveBusinessSb(uid: string, businessId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('user_profiles')
    .update({ active_business_id: businessId, updated_at: nowIso() })
    .eq('uid', uid);
  throwIfError(error, 'Switch business');
}

export async function createBusinessWorkspaceSb(
  user: AppUser,
  businessName: string,
  includeStarterData: boolean,
): Promise<string> {
  const supabase = getSupabaseClient();
  const businessId = makeId('biz');
  const ts = nowIso();

  const { error: bizErr } = await supabase.from('businesses').insert({
    id: businessId,
    name: businessName.trim(),
    owner_id: user.uid,
    currency: 'INR',
    created_at: ts,
    updated_at: ts,
  });
  throwIfError(bizErr, 'Create business');

  const { error: memErr } = await supabase.from('business_members').insert({
    business_id: businessId,
    uid: user.uid,
    display_name: user.displayName || user.email?.split('@')[0] || 'Owner',
    email: (user.email || '').toLowerCase(),
    role_id: `role_owner_${businessId}`,
    role_name: 'Owner',
    base_type: 'owner',
    permissions: FULL_OWNER_PERMISSIONS,
    status: 'active',
    invite_id: '',
    created_at: ts,
    updated_at: ts,
  });
  throwIfError(memErr, 'Create owner member');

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
    business_id: string;
    name: string;
    base_type: BaseRoleType;
    description: string;
    permissions: PermissionMap;
    created_at: string;
    updated_at: string;
  }> = [
    {
      id: `role_owner_${businessId}`,
      business_id: businessId,
      name: 'Owner',
      base_type: 'owner',
      description: 'Full access to add, edit, delete, assign work, and manage custom roles.',
      permissions: FULL_OWNER_PERMISSIONS,
      created_at: ts,
      updated_at: ts,
    },
    {
      id: `role_production_${businessId}`,
      business_id: businessId,
      name: 'Production Manager',
      base_type: 'production',
      description:
        'Production only: sees Owner production targets, logs kacho mall used, and completes batches (no delete).',
      permissions: PRODUCTION_MANAGER_PERMISSIONS,
      created_at: ts,
      updated_at: ts,
    },
    {
      id: `role_packing_${businessId}`,
      business_id: businessId,
      name: 'Packing Manager',
      base_type: 'packing',
      description:
        'Packing only: sees Owner packing instructions (0.5kg/1kg Plain, Named, Other) and completes packing (no delete).',
      permissions: PACKING_MANAGER_PERMISSIONS,
      created_at: ts,
      updated_at: ts,
    },
    {
      id: `role_feri_sales_${businessId}`,
      business_id: businessId,
      name: 'Feri Route Sales',
      base_type: 'custom',
      description: 'Custom role for Feri loading, route selling, loose home sales, and due collection.',
      permissions: feriPerms,
      created_at: ts,
      updated_at: ts,
    },
  ];

  const { error: rolesErr } = await supabase.from('business_roles').insert(rolesToSeed);
  throwIfError(rolesErr, 'Seed roles');

  const { error: profErr } = await supabase
    .from('user_profiles')
    .update({ active_business_id: businessId, updated_at: ts })
    .eq('uid', user.uid);
  throwIfError(profErr, 'Set active business');

  if (includeStarterData) {
    const prodIds = {
      kali: `prod_kali_${businessId}`,
      sev: `prod_sev_${businessId}`,
      fafdi: `prod_fafdi_${businessId}`,
      gathiya: `prod_gathiya_${businessId}`,
    };

    const { error: prodErr } = await supabase.from('products').insert([
      {
        id: prodIds.kali,
        business_id: businessId,
        name: 'Kali',
        category: 'standard',
        loose_stock_kg: 45,
        default_price_per_kg: 220,
        packed_counts: { plain05kg: 20, plain1kg: 15, named05kg: 24, named1kg: 12, other05kg: 10, other1kg: 8 },
        created_at: ts,
        updated_at: ts,
      },
      {
        id: prodIds.sev,
        business_id: businessId,
        name: 'Sev',
        category: 'standard',
        loose_stock_kg: 60,
        default_price_per_kg: 200,
        packed_counts: { plain05kg: 20, plain1kg: 15, named05kg: 24, named1kg: 12, other05kg: 10, other1kg: 8 },
        created_at: ts,
        updated_at: ts,
      },
      {
        id: prodIds.fafdi,
        business_id: businessId,
        name: 'Fafdi',
        category: 'standard',
        loose_stock_kg: 35,
        default_price_per_kg: 240,
        packed_counts: { plain05kg: 20, plain1kg: 15, named05kg: 24, named1kg: 12, other05kg: 10, other1kg: 8 },
        created_at: ts,
        updated_at: ts,
      },
      {
        id: prodIds.gathiya,
        business_id: businessId,
        name: 'Gathiya',
        category: 'standard',
        loose_stock_kg: 50,
        default_price_per_kg: 210,
        packed_counts: { plain05kg: 20, plain1kg: 15, named05kg: 24, named1kg: 12, other05kg: 10, other1kg: 8 },
        created_at: ts,
        updated_at: ts,
      },
    ]);
    throwIfError(prodErr, 'Seed starter products');

    const { error: rmErr } = await supabase.from('raw_materials').insert([
      {
        id: `rm_besan_${businessId}`,
        business_id: businessId,
        name: 'Besan (Gram Flour)',
        category: 'ingredient',
        unit: 'kg',
        current_stock: 250,
        min_threshold: 50,
        cost_per_unit: 88,
        supplier_name: 'Local Wholesale Mandi',
        created_by: user.uid,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: `rm_oil_${businessId}`,
        business_id: businessId,
        name: 'Groundnut Oil',
        category: 'ingredient',
        unit: 'liter',
        current_stock: 120,
        min_threshold: 30,
        cost_per_unit: 175,
        supplier_name: 'Local Wholesale Mandi',
        created_by: user.uid,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: `rm_spices_${businessId}`,
        business_id: businessId,
        name: 'Ajwain, Pepper & Hing Mix',
        category: 'ingredient',
        unit: 'kg',
        current_stock: 22,
        min_threshold: 8,
        cost_per_unit: 340,
        supplier_name: 'Local Wholesale Mandi',
        created_by: user.uid,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: `rm_salt_${businessId}`,
        business_id: businessId,
        name: 'Iodized Salt',
        category: 'ingredient',
        unit: 'kg',
        current_stock: 60,
        min_threshold: 15,
        cost_per_unit: 22,
        supplier_name: 'Local Wholesale Mandi',
        created_by: user.uid,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: `rm_pouch05_${businessId}`,
        business_id: businessId,
        name: '0.5kg Packing Pouches',
        category: 'packaging',
        unit: 'pcs',
        current_stock: 600,
        min_threshold: 150,
        cost_per_unit: 2.5,
        supplier_name: 'Local Wholesale Mandi',
        created_by: user.uid,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: `rm_pouch1_${businessId}`,
        business_id: businessId,
        name: '1kg Packing Pouches',
        category: 'packaging',
        unit: 'pcs',
        current_stock: 450,
        min_threshold: 120,
        cost_per_unit: 3.5,
        supplier_name: 'Local Wholesale Mandi',
        created_by: user.uid,
        created_at: ts,
        updated_at: ts,
      },
    ]);
    throwIfError(rmErr, 'Seed starter raw materials');

    const { error: custErr } = await supabase.from('customers').insert([
      {
        id: `cust_patel_${businessId}`,
        business_id: businessId,
        name: 'Patel Kirana Store',
        phone: '9825011223',
        address: 'Main Bazaar Road',
        route_area: 'City East Route',
        custom_prices: { [prodIds.kali]: 210, [prodIds.sev]: 190, [prodIds.fafdi]: 230, [prodIds.gathiya]: 200 },
        total_billed: 0,
        total_paid: 0,
        pending_due: 0,
        notes: 'Regular wholesale shop rate',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: `cust_mahavir_${businessId}`,
        business_id: businessId,
        name: 'Mahavir Provision',
        phone: '9898044556',
        address: 'Station Chowk',
        route_area: 'Station Route',
        custom_prices: { [prodIds.kali]: 215, [prodIds.sev]: 195, [prodIds.fafdi]: 235, [prodIds.gathiya]: 205 },
        total_billed: 0,
        total_paid: 0,
        pending_due: 0,
        notes: 'Prefers Named 1kg & 0.5kg packets',
        created_at: ts,
        updated_at: ts,
      },
    ]);
    throwIfError(custErr, 'Seed starter customers');

    const { error: poErr } = await supabase.from('production_orders').insert({
      id: `po_initial_sev_${businessId}`,
      business_id: businessId,
      product_id: prodIds.sev,
      product_name: 'Sev',
      target_kg: 40,
      produced_kg: 0,
      order_type: 'regular',
      customer_id: '',
      customer_name: '',
      raw_materials_used: [],
      status: 'assigned',
      notes: 'Morning fresh batch for Feri & 1kg packing',
      assigned_by: user.uid,
      completed_by: '',
      created_at: ts,
      updated_at: ts,
    });
    throwIfError(poErr, 'Seed starter production order');

    const { error: pkErr } = await supabase.from('packing_orders').insert({
      id: `pk_initial_gathiya_${businessId}`,
      business_id: businessId,
      product_id: prodIds.gathiya,
      product_name: 'Gathiya',
      brand_type: 'named',
      custom_brand_name: 'House Brand',
      pack_size_kg: 0.5,
      target_packets: 40,
      packed_packets: 0,
      total_kg_required: 20,
      status: 'assigned',
      notes: 'Pack crisp 0.5kg pouches for City East Feri',
      assigned_by: user.uid,
      completed_by: '',
      created_at: ts,
      updated_at: ts,
    });
    throwIfError(pkErr, 'Seed starter packing order');
  }

  return businessId;
}

// ---------------- Raw Materials ----------------
export async function saveRawMaterialSb(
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
  const supabase = getSupabaseClient();
  const ts = nowIso();
  if (input.id) {
    const { error } = await supabase
      .from('raw_materials')
      .update({
        name: input.name.trim(),
        category: input.category,
        unit: input.unit,
        current_stock: Math.max(0, input.currentStock),
        min_threshold: Math.max(0, input.minThreshold),
        cost_per_unit: Math.max(0, input.costPerUnit),
        supplier_name: input.supplierName.trim(),
        updated_at: ts,
      })
      .eq('id', input.id)
      .eq('business_id', bizId);
    throwIfError(error, 'Update raw material');
  } else {
    const { error } = await supabase.from('raw_materials').insert({
      id: makeId('rm'),
      business_id: bizId,
      name: input.name.trim(),
      category: input.category,
      unit: input.unit,
      current_stock: Math.max(0, input.currentStock),
      min_threshold: Math.max(0, input.minThreshold),
      cost_per_unit: Math.max(0, input.costPerUnit),
      supplier_name: input.supplierName.trim(),
      created_by: uid,
      created_at: ts,
      updated_at: ts,
    });
    throwIfError(error, 'Create raw material');
  }
  emitTablesChanged(['raw_materials']);
}

export async function logRawMaterialMovementSb(
  bizId: string,
  uid: string,
  material: RawMaterial,
  type: 'purchase' | 'usage' | 'adjustment',
  quantity: number,
  note: string,
): Promise<void> {
  const supabase = getSupabaseClient();
  const ts = nowIso();
  const delta = type === 'usage' ? -Math.abs(quantity) : Math.abs(quantity);
  const nextStock = Math.max(0, Number((material.currentStock + delta).toFixed(2)));

  const { error: rmErr } = await supabase
    .from('raw_materials')
    .update({ current_stock: nextStock, updated_at: ts })
    .eq('id', material.id)
    .eq('business_id', bizId);
  throwIfError(rmErr, 'Update raw material stock');

  const { error: logErr } = await supabase.from('raw_material_logs').insert({
    id: makeId('rmlog'),
    business_id: bizId,
    material_id: material.id,
    material_name: material.name,
    type,
    quantity: Math.abs(quantity),
    unit: material.unit,
    note: note.trim(),
    recorded_by: uid,
    created_at: ts,
  });
  throwIfError(logErr, 'Insert raw material log');

  emitTablesChanged(['raw_materials', 'raw_material_logs']);
}

export async function deleteRawMaterialSb(bizId: string, materialId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('raw_materials')
    .delete()
    .eq('id', materialId)
    .eq('business_id', bizId);
  throwIfError(error, 'Delete raw material');
  emitTablesChanged(['raw_materials']);
}

// ---------------- Products & Inventory ----------------
export async function saveProductSb(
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
  const supabase = getSupabaseClient();
  const ts = nowIso();
  const prodId = input.id || makeId('prod');
  if (input.id) {
    const patch: Record<string, any> = {
      name: input.name.trim(),
      category: input.category,
      loose_stock_kg: Math.max(0, Number(input.looseStockKg.toFixed(2))),
      default_price_per_kg: Math.max(0, input.defaultPricePerKg),
      updated_at: ts,
    };
    if (input.packedCounts) patch.packed_counts = input.packedCounts;
    const { error } = await supabase
      .from('products')
      .update(patch)
      .eq('id', input.id)
      .eq('business_id', bizId);
    throwIfError(error, 'Update product');
  } else {
    const { error } = await supabase.from('products').insert({
      id: prodId,
      business_id: bizId,
      name: input.name.trim(),
      category: input.category,
      loose_stock_kg: Math.max(0, Number(input.looseStockKg.toFixed(2))),
      default_price_per_kg: Math.max(0, input.defaultPricePerKg),
      packed_counts: input.packedCounts || {
        plain05kg: 0,
        plain1kg: 0,
        named05kg: 0,
        named1kg: 0,
        other05kg: 0,
        other1kg: 0,
      },
      created_at: ts,
      updated_at: ts,
    });
    throwIfError(error, 'Create product');
  }
  emitTablesChanged(['products']);
  return prodId;
}

export async function deleteProductSb(bizId: string, productId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', productId)
    .eq('business_id', bizId);
  throwIfError(error, 'Delete product');
  emitTablesChanged(['products']);
}

// ---------------- Production Orders ----------------
export async function createProductionOrderSb(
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
  const supabase = getSupabaseClient();
  const orderId = makeId('po');
  const ts = nowIso();
  const { error } = await supabase.from('production_orders').insert({
    id: orderId,
    business_id: bizId,
    product_id: input.productId,
    product_name: input.productName,
    target_kg: Math.max(0.5, input.targetKg),
    produced_kg: 0,
    order_type: input.orderType,
    customer_id: input.customerId || '',
    customer_name: input.customerName || '',
    raw_materials_used: [],
    status: 'assigned',
    notes: input.notes.trim(),
    assigned_by: uid,
    completed_by: '',
    created_at: ts,
    updated_at: ts,
  });
  throwIfError(error, 'Create production order');
  emitTablesChanged(['production_orders']);
  return orderId;
}

export async function updateProductionOrderStatusSb(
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
  const supabase = getSupabaseClient();
  const ts = nowIso();
  const wasCompleted = order.status === 'completed';
  const isNowCompleted = updates.status === 'completed';

  const { error: poErr } = await supabase
    .from('production_orders')
    .update({
      produced_kg: Math.max(0, updates.producedKg),
      raw_materials_used: updates.rawMaterialsUsed.slice(0, 15),
      status: updates.status,
      notes: updates.notes.trim(),
      completed_by: isNowCompleted ? uid : order.completedBy,
      updated_at: ts,
    })
    .eq('id', order.id)
    .eq('business_id', bizId);
  throwIfError(poErr, 'Update production order');

  if (!wasCompleted && isNowCompleted) {
    if (product && updates.producedKg > 0) {
      const { error: prodErr } = await supabase
        .from('products')
        .update({
          loose_stock_kg: Number((product.looseStockKg + updates.producedKg).toFixed(2)),
          updated_at: ts,
        })
        .eq('id', product.id)
        .eq('business_id', bizId);
      throwIfError(prodErr, 'Credit produced stock');
    }

    for (const used of updates.rawMaterialsUsed) {
      if (used.quantity <= 0) continue;
      const rm = rawMaterialsList.find((m) => m.id === used.materialId);
      if (rm) {
        const { error: rmErr } = await supabase
          .from('raw_materials')
          .update({
            current_stock: Math.max(0, Number((rm.currentStock - used.quantity).toFixed(2))),
            updated_at: ts,
          })
          .eq('id', rm.id)
          .eq('business_id', bizId);
        throwIfError(rmErr, 'Deduct raw material');

        const { error: logErr } = await supabase.from('raw_material_logs').insert({
          id: makeId('rmlog'),
          business_id: bizId,
          material_id: rm.id,
          material_name: rm.name,
          type: 'usage',
          quantity: used.quantity,
          unit: rm.unit,
          note: `Used in ${order.productName} production (${formatBesanKata(updates.producedKg)} / ${updates.producedKg} kg besan)`,
          recorded_by: uid,
          created_at: ts,
        });
        throwIfError(logErr, 'Log raw material usage');
      }
    }
  }

  emitTablesChanged(['production_orders', 'products', 'raw_materials', 'raw_material_logs']);
}

export async function deleteProductionOrderSb(bizId: string, orderId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('production_orders')
    .delete()
    .eq('id', orderId)
    .eq('business_id', bizId);
  throwIfError(error, 'Delete production order');
  emitTablesChanged(['production_orders']);
}

export async function deleteProductionOrdersBulkSb(bizId: string, orderIds: string[]): Promise<void> {
  if (orderIds.length === 0) return;
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('production_orders')
    .delete()
    .in('id', orderIds)
    .eq('business_id', bizId);
  throwIfError(error, 'Delete old production orders');
  emitTablesChanged(['production_orders']);
}

// ---------------- Packing Orders ----------------
export async function createPackingOrderSb(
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
  const supabase = getSupabaseClient();
  const orderId = makeId('pk');
  const ts = nowIso();
  const totalKgRequired = Number((input.targetPackets * input.packSizeKg).toFixed(2));
  const { error } = await supabase.from('packing_orders').insert({
    id: orderId,
    business_id: bizId,
    product_id: input.productId,
    product_name: input.productName,
    brand_type: input.brandType,
    custom_brand_name: input.customBrandName.trim(),
    pack_size_kg: input.packSizeKg,
    target_packets: Math.max(1, Math.round(input.targetPackets)),
    packed_packets: 0,
    total_kg_required: totalKgRequired,
    status: 'assigned',
    notes: input.notes.trim(),
    assigned_by: uid,
    completed_by: '',
    created_at: ts,
    updated_at: ts,
  });
  throwIfError(error, 'Create packing order');
  emitTablesChanged(['packing_orders']);
  return orderId;
}

export async function updatePackingOrderStatusSb(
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
  const supabase = getSupabaseClient();
  const ts = nowIso();
  const wasCompleted = order.status === 'completed';
  const isNowCompleted = updates.status === 'completed';

  const { error: pkErr } = await supabase
    .from('packing_orders')
    .update({
      packed_packets: Math.max(0, Math.round(updates.packedPackets)),
      status: updates.status,
      notes: updates.notes.trim(),
      completed_by: isNowCompleted ? uid : order.completedBy,
      updated_at: ts,
    })
    .eq('id', order.id)
    .eq('business_id', bizId);
  throwIfError(pkErr, 'Update packing order');

  if (!wasCompleted && isNowCompleted && product && updates.packedPackets > 0) {
    const kgUsed = Number((updates.packedPackets * order.packSizeKg).toFixed(2));
    const variantKey = resolvePackingOrderCountKey(order, packTypes);
    const nextCounts = {
      ...product.packedCounts,
      [variantKey]: (Number(product.packedCounts[variantKey]) || 0) + Math.round(updates.packedPackets),
    };
    const { error: prodErr } = await supabase
      .from('products')
      .update({
        loose_stock_kg: Math.max(0, Number((product.looseStockKg - kgUsed).toFixed(2))),
        packed_counts: nextCounts,
        updated_at: ts,
      })
      .eq('id', product.id)
      .eq('business_id', bizId);
    throwIfError(prodErr, 'Update packed inventory');
  }

  emitTablesChanged(['packing_orders', 'products']);
}

export async function deletePackingOrderSb(bizId: string, orderId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('packing_orders')
    .delete()
    .eq('id', orderId)
    .eq('business_id', bizId);
  throwIfError(error, 'Delete packing order');
  emitTablesChanged(['packing_orders']);
}

export async function deletePackingOrdersBulkSb(bizId: string, orderIds: string[]): Promise<void> {
  if (orderIds.length === 0) return;
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('packing_orders')
    .delete()
    .in('id', orderIds)
    .eq('business_id', bizId);
  throwIfError(error, 'Delete old packing orders');
  emitTablesChanged(['packing_orders']);
}

// ---------------- Customers ----------------
export async function saveCustomerSb(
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
  const supabase = getSupabaseClient();
  const ts = nowIso();
  const customerId = input.id || makeId('cust');
  if (input.id) {
    const { error } = await supabase
      .from('customers')
      .update({
        name: input.name.trim(),
        phone: input.phone.trim(),
        address: input.address.trim(),
        route_area: input.routeArea.trim(),
        custom_prices: input.customPrices,
        notes: input.notes.trim(),
        updated_at: ts,
      })
      .eq('id', input.id)
      .eq('business_id', bizId);
    throwIfError(error, 'Update customer');
  } else {
    const { error } = await supabase.from('customers').insert({
      id: customerId,
      business_id: bizId,
      name: input.name.trim(),
      phone: input.phone.trim(),
      address: input.address.trim(),
      route_area: input.routeArea.trim(),
      custom_prices: input.customPrices,
      total_billed: 0,
      total_paid: 0,
      pending_due: 0,
      notes: input.notes.trim(),
      created_at: ts,
      updated_at: ts,
    });
    throwIfError(error, 'Create customer');
  }
  emitTablesChanged(['customers']);
  return customerId;
}

export async function deleteCustomerSb(bizId: string, customerId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('customers')
    .delete()
    .eq('id', customerId)
    .eq('business_id', bizId);
  throwIfError(error, 'Delete customer');
  emitTablesChanged(['customers']);
}

// ---------------- Stock Delta Helper ----------------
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
export async function createFeriTripSb(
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
  const supabase = getSupabaseClient();
  const tripId = makeId('feri');
  const ts = nowIso();
  const totalLoadedValue = Number(
    input.loadedItems.reduce((sum, item) => sum + item.loadedQty * item.unitPrice, 0).toFixed(2),
  );

  const productMap = new Map<string, { looseStockKg: number; packedCounts: Product['packedCounts'] }>();
  for (const item of input.loadedItems) {
    const prod = products.find((p) => p.id === item.productId);
    if (prod && item.loadedQty > 0) {
      applyStockChange(productMap, prod, item.packType, -item.loadedQty);
    }
  }

  for (const [productId, stock] of productMap.entries()) {
    const { error: prodErr } = await supabase
      .from('products')
      .update({
        loose_stock_kg: stock.looseStockKg,
        packed_counts: stock.packedCounts,
        updated_at: ts,
      })
      .eq('id', productId)
      .eq('business_id', bizId);
    throwIfError(prodErr, 'Deduct feri loaded stock');
  }

  const { error: tripErr } = await supabase.from('feri_trips').insert({
    id: tripId,
    business_id: bizId,
    trip_date: input.tripDate,
    driver_name: input.driverName.trim(),
    route_area: input.routeArea.trim(),
    status: 'on_route',
    loaded_items: input.loadedItems.slice(0, 30),
    total_loaded_value: totalLoadedValue,
    total_sold_value: 0,
    cash_collected: 0,
    credit_given: 0,
    notes: input.notes.trim(),
    created_by: uid,
    created_at: ts,
    updated_at: ts,
  });
  throwIfError(tripErr, 'Create feri trip');

  emitTablesChanged(['products', 'feri_trips']);
  return tripId;
}

export async function settleFeriTripSb(
  bizId: string,
  trip: FeriTrip,
  products: Product[],
  updatedItems: FeriLoadItem[],
  cashCollected: number,
  creditGiven: number,
  notes: string,
): Promise<void> {
  const supabase = getSupabaseClient();
  const ts = nowIso();
  const totalSoldValue = Number(
    updatedItems.reduce((sum, item) => sum + item.soldQty * item.unitPrice, 0).toFixed(2),
  );

  const productMap = new Map<string, { looseStockKg: number; packedCounts: Product['packedCounts'] }>();
  for (const item of updatedItems) {
    const prod = products.find((p) => p.id === item.productId);
    if (prod && item.returnedQty > 0) {
      applyStockChange(productMap, prod, item.packType, item.returnedQty);
    }
  }

  for (const [productId, stock] of productMap.entries()) {
    const { error: prodErr } = await supabase
      .from('products')
      .update({
        loose_stock_kg: stock.looseStockKg,
        packed_counts: stock.packedCounts,
        updated_at: ts,
      })
      .eq('id', productId)
      .eq('business_id', bizId);
    throwIfError(prodErr, 'Return leftover feri stock');
  }

  const { error: tripErr } = await supabase
    .from('feri_trips')
    .update({
      status: 'returned_settled',
      loaded_items: updatedItems.slice(0, 30),
      total_sold_value: totalSoldValue,
      cash_collected: Math.max(0, cashCollected),
      credit_given: Math.max(0, creditGiven),
      notes: notes.trim(),
      updated_at: ts,
    })
    .eq('id', trip.id)
    .eq('business_id', bizId);
  throwIfError(tripErr, 'Settle feri trip');

  emitTablesChanged(['products', 'feri_trips']);
}

export async function deleteFeriTripSb(bizId: string, tripId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('feri_trips')
    .delete()
    .eq('id', tripId)
    .eq('business_id', bizId);
  throwIfError(error, 'Delete feri trip');
  emitTablesChanged(['feri_trips']);
}

// ---------------- Sales & Customer Ledger ----------------
export async function recordSaleSb(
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
  const supabase = getSupabaseClient();
  const ts = nowIso();
  const today = ts.slice(0, 10);
  const saleId = makeId('sale');
  const totalAmount = Number(input.items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
  const paidAmount = Math.min(totalAmount, Math.max(0, Number(input.paidAmount.toFixed(2))));
  const dueAmount = Math.max(0, Number((totalAmount - paidAmount).toFixed(2)));
  const paymentStatus: Sale['paymentStatus'] =
    dueAmount <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'pending';

  if (input.deductFromWarehouse) {
    const productMap = new Map<string, { looseStockKg: number; packedCounts: Product['packedCounts'] }>();
    for (const item of input.items) {
      const prod = products.find((p) => p.id === item.productId);
      if (prod && item.quantity > 0) {
        applyStockChange(productMap, prod, item.packType, -item.quantity);
      }
    }
    for (const [productId, stock] of productMap.entries()) {
      const { error: prodErr } = await supabase
        .from('products')
        .update({
          loose_stock_kg: stock.looseStockKg,
          packed_counts: stock.packedCounts,
          updated_at: ts,
        })
        .eq('id', productId)
        .eq('business_id', bizId);
      throwIfError(prodErr, 'Deduct warehouse stock');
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
    const { error: feriErr } = await supabase
      .from('feri_trips')
      .update({
        loaded_items: updatedLoaded,
        total_sold_value: nextSoldVal,
        cash_collected: Number((input.activeFeriTrip.cashCollected + paidAmount).toFixed(2)),
        credit_given: Number((input.activeFeriTrip.creditGiven + dueAmount).toFixed(2)),
        updated_at: ts,
      })
      .eq('id', input.activeFeriTrip.id)
      .eq('business_id', bizId);
    throwIfError(feriErr, 'Update feri trip sale');
  }

  const { error: saleErr } = await supabase.from('sales').insert({
    id: saleId,
    business_id: bizId,
    sale_channel: input.saleChannel,
    feri_trip_id: input.feriTripId || '',
    customer_id: customer?.id || '',
    customer_name: customer?.name || input.customerName.trim() || 'Walk-in Customer',
    items: input.items.slice(0, 30),
    total_amount: totalAmount,
    paid_amount: paidAmount,
    due_amount: dueAmount,
    payment_status: paymentStatus,
    notes: input.notes.trim(),
    created_by: uid,
    created_at: ts,
    updated_at: ts,
  });
  throwIfError(saleErr, 'Create sale');

  if (customer) {
    const nextBilled = Number((customer.totalBilled + totalAmount).toFixed(2));
    const nextPaid = Number((customer.totalPaid + paidAmount).toFixed(2));
    const nextDue = Number((nextBilled - nextPaid).toFixed(2));

    const { error: custErr } = await supabase
      .from('customers')
      .update({
        total_billed: nextBilled,
        total_paid: nextPaid,
        pending_due: nextDue,
        updated_at: ts,
      })
      .eq('id', customer.id)
      .eq('business_id', bizId);
    throwIfError(custErr, 'Update customer balance');

    const ledgerRows: Array<Record<string, any>> = [
      {
        id: makeId('led'),
        business_id: bizId,
        customer_id: customer.id,
        customer_name: customer.name,
        entry_type: 'sale_debit',
        sale_id: saleId,
        amount: totalAmount,
        payment_mode: 'credit_bill',
        reference_note: `${input.saleChannel.replace('_', ' ')} bill (${input.items.length} item${input.items.length > 1 ? 's' : ''})`,
        entry_date: today,
        created_by: uid,
        created_at: ts,
      },
    ];
    if (paidAmount > 0) {
      ledgerRows.push({
        id: makeId('led'),
        business_id: bizId,
        customer_id: customer.id,
        customer_name: customer.name,
        entry_type: 'payment_credit',
        sale_id: saleId,
        amount: paidAmount,
        payment_mode: input.paymentMode === 'credit_bill' ? 'cash' : input.paymentMode,
        reference_note: 'Payment received on sale',
        entry_date: today,
        created_by: uid,
        created_at: ts,
      });
    }
    const { error: ledErr } = await supabase.from('ledger_entries').insert(ledgerRows);
    throwIfError(ledErr, 'Insert ledger entries');
  }

  emitTablesChanged(['products', 'feri_trips', 'sales', 'customers', 'ledger_entries']);
  return saleId;
}

export async function collectCustomerPaymentSb(
  bizId: string,
  uid: string,
  customer: Customer,
  amount: number,
  paymentMode: 'cash' | 'upi' | 'bank',
  entryDate: string,
  referenceNote: string,
  linkedSale?: Sale,
): Promise<void> {
  const supabase = getSupabaseClient();
  const ts = nowIso();
  const cleanAmount = Math.max(0.01, Number(amount.toFixed(2)));
  const nextPaid = Number((customer.totalPaid + cleanAmount).toFixed(2));
  const nextDue = Number((customer.totalBilled - nextPaid).toFixed(2));

  const { error: custErr } = await supabase
    .from('customers')
    .update({
      total_paid: nextPaid,
      pending_due: nextDue,
      updated_at: ts,
    })
    .eq('id', customer.id)
    .eq('business_id', bizId);
  throwIfError(custErr, 'Update customer payment');

  const { error: ledErr } = await supabase.from('ledger_entries').insert({
    id: makeId('led'),
    business_id: bizId,
    customer_id: customer.id,
    customer_name: customer.name,
    entry_type: 'payment_credit',
    sale_id: linkedSale?.id || '',
    amount: cleanAmount,
    payment_mode: paymentMode,
    reference_note: referenceNote.trim() || 'Due payment collected',
    entry_date: entryDate,
    created_by: uid,
    created_at: ts,
  });
  throwIfError(ledErr, 'Insert payment ledger entry');

  if (linkedSale) {
    const nextSalePaid = Math.min(linkedSale.totalAmount, Number((linkedSale.paidAmount + cleanAmount).toFixed(2)));
    const nextSaleDue = Math.max(0, Number((linkedSale.totalAmount - nextSalePaid).toFixed(2)));
    const nextStatus: Sale['paymentStatus'] =
      nextSaleDue <= 0 ? 'paid' : nextSalePaid > 0 ? 'partial' : 'pending';
    const { error: saleErr } = await supabase
      .from('sales')
      .update({
        paid_amount: nextSalePaid,
        due_amount: nextSaleDue,
        payment_status: nextStatus,
        updated_at: ts,
      })
      .eq('id', linkedSale.id)
      .eq('business_id', bizId);
    throwIfError(saleErr, 'Update linked sale payment');
  }

  emitTablesChanged(['customers', 'ledger_entries', 'sales']);
}

export async function deleteSaleRecordSb(bizId: string, saleId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('sales')
    .delete()
    .eq('id', saleId)
    .eq('business_id', bizId);
  throwIfError(error, 'Delete sale');
  emitTablesChanged(['sales']);
}

// ---------------- Roles & Team Invites ----------------
export async function saveRoleDefinitionSb(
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
  const supabase = getSupabaseClient();
  const ts = nowIso();
  const roleId = input.id || makeId('role');

  if (input.id) {
    const { error: roleErr } = await supabase
      .from('business_roles')
      .update({
        name: input.name.trim(),
        base_type: input.baseType,
        description: input.description.trim(),
        permissions: input.permissions,
        updated_at: ts,
      })
      .eq('id', input.id)
      .eq('business_id', bizId);
    throwIfError(roleErr, 'Update role');

    for (const m of members) {
      if (m.roleId === input.id) {
        const { error: memErr } = await supabase
          .from('business_members')
          .update({
            role_name: input.name.trim(),
            base_type: input.baseType,
            permissions: input.permissions,
            updated_at: ts,
          })
          .eq('business_id', bizId)
          .eq('uid', m.uid);
        throwIfError(memErr, 'Sync member role permissions');
      }
    }
  } else {
    const { error: roleErr } = await supabase.from('business_roles').insert({
      id: roleId,
      business_id: bizId,
      name: input.name.trim(),
      base_type: input.baseType,
      description: input.description.trim(),
      permissions: input.permissions,
      created_at: ts,
      updated_at: ts,
    });
    throwIfError(roleErr, 'Create role');
  }

  emitTablesChanged(['business_roles', 'business_members']);
  return roleId;
}

export async function createTeamInviteSb(
  bizId: string,
  bizName: string,
  uid: string,
  role: RoleDefinition,
  email: string,
  displayName: string,
): Promise<void> {
  const supabase = getSupabaseClient();
  const ts = nowIso();
  const { error } = await supabase.from('business_invites').insert({
    id: makeId('inv'),
    email: email.trim().toLowerCase(),
    display_name: displayName.trim(),
    business_id: bizId,
    business_name: bizName,
    role_id: role.id,
    role_name: role.name,
    base_type: role.baseType,
    permissions: role.permissions,
    status: 'pending',
    invited_by: uid,
    created_at: ts,
    updated_at: ts,
  });
  throwIfError(error, 'Create invite');
  emitTablesChanged(['business_invites']);
}

export async function createWorkerAccountSb(
  bizId: string,
  bizName: string,
  ownerUid: string,
  role: RoleDefinition,
  email: string,
  password: string,
  displayName: string,
): Promise<{ status: 'active' | 'pending_email_confirm' | 'invite_only'; message: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = displayName.trim() || cleanEmail.split('@')[0] || 'Team Worker';
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid worker email or Staff ID.');
  }
  if (!password || password.length < 6) {
    throw new Error('Password / PIN must be at least 6 characters.');
  }

  const ownerSupabase = getSupabaseClient();
  const ts = nowIso();
  const invId = makeId('inv');

  // If this worker already exists in this business, reactivate & update role immediately
  const { data: existingInBiz } = await ownerSupabase
    .from('business_members')
    .select('*')
    .eq('business_id', bizId)
    .eq('email', cleanEmail)
    .maybeSingle();

  if (existingInBiz) {
    const { error: updErr } = await ownerSupabase
      .from('business_members')
      .update({
        display_name: cleanName,
        role_id: role.id,
        role_name: role.name,
        base_type: role.baseType,
        permissions: role.permissions,
        status: 'active',
        updated_at: ts,
      })
      .eq('business_id', bizId)
      .eq('uid', existingInBiz.uid);
    throwIfError(updErr, 'Update existing worker');
    emitTablesChanged(['business_members']);
    return {
      status: 'active',
      message: `${cleanName} is already on your team—role updated to ${role.name}. They can sign in with their existing password / PIN.`,
    };
  }

  // Ephemeral isolated client so Owner's active session is never overwritten
  const tempClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'nf_worker_provision_tmp',
    },
  });

  const { data, error } = await tempClient.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo: window.location.origin,
      data: {
        full_name: cleanName,
      },
    },
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('already registered') || msg.includes('already exists') || msg.includes('user already')) {
      // Remove any stale pending invites for this email in this business first
      await ownerSupabase
        .from('business_invites')
        .delete()
        .eq('business_id', bizId)
        .eq('email', cleanEmail);

      const { error: invErr } = await ownerSupabase.from('business_invites').insert({
        id: invId,
        email: cleanEmail,
        display_name: cleanName,
        business_id: bizId,
        business_name: bizName,
        role_id: role.id,
        role_name: role.name,
        base_type: role.baseType,
        permissions: role.permissions,
        status: 'pending',
        invited_by: ownerUid,
        created_at: ts,
        updated_at: ts,
      });
      throwIfError(invErr, 'Assign existing account to role');
      emitTablesChanged(['business_invites']);
      return {
        status: 'invite_only',
        message: `${cleanName} already had a registered login. Role "${role.name}" is assigned—they will enter their work screen directly on sign-in with their existing password / PIN (or Email OTP).`,
      };
    }
    if (msg.includes('rate limit')) {
      throw new Error(
        'Supabase email limit reached (2 verification emails/hour on free tier). Turn OFF "Confirm email" in Supabase -> Authentication -> Providers -> Email so you can create unlimited Staff PIN & password logins instantly.',
      );
    }
    throw new Error(`Create Worker Login: ${error.message}`);
  }

  const workerUid = data.user?.id;
  if (!workerUid) {
    throw new Error('Worker account could not be provisioned. Please check Supabase Auth settings.');
  }

  const { error: memErr } = await ownerSupabase.from('business_members').upsert({
    business_id: bizId,
    uid: workerUid,
    display_name: cleanName,
    email: cleanEmail,
    role_id: role.id,
    role_name: role.name,
    base_type: role.baseType,
    permissions: role.permissions,
    status: 'active',
    invite_id: invId,
    created_at: ts,
    updated_at: ts,
  });
  throwIfError(memErr, 'Add worker to business');

  // Record invite as accepted immediately because membership row already exists
  const { error: invErr } = await ownerSupabase.from('business_invites').insert({
    id: invId,
    email: cleanEmail,
    display_name: cleanName,
    business_id: bizId,
    business_name: bizName,
    role_id: role.id,
    role_name: role.name,
    base_type: role.baseType,
    permissions: role.permissions,
    status: 'accepted',
    invited_by: ownerUid,
    created_at: ts,
    updated_at: ts,
  });
  throwIfError(invErr, 'Record worker assignment');

  const hasSession = Boolean(data.session);
  if (hasSession) {
    await tempClient.from('user_profiles').upsert({
      uid: workerUid,
      display_name: cleanName,
      email: cleanEmail,
      phone: '',
      active_business_id: bizId,
      created_at: ts,
      updated_at: ts,
    });
    await tempClient.auth.signOut();
    emitTablesChanged(['business_members', 'business_invites']);
    return {
      status: 'active',
      message: `${cleanName} is active right now! Share their login details below so they open ${role.name} directly.`,
    };
  }

  emitTablesChanged(['business_members', 'business_invites']);
  return {
    status: 'pending_email_confirm',
    message: `${cleanName} added! Note: Supabase "Confirm email" is currently ON. Turn it OFF once in Supabase -> Authentication -> Providers -> Email (uncheck Confirm email -> Save) so Staff PIN and password logins work instantly without email confirmation.`,
  };
}

export async function updateMemberRoleSb(
  bizId: string,
  member: BusinessMember,
  newRole: RoleDefinition,
  status: 'active' | 'disabled',
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('business_members')
    .update({
      role_id: newRole.id,
      role_name: newRole.name,
      base_type: newRole.baseType,
      permissions: newRole.permissions,
      status,
      updated_at: nowIso(),
    })
    .eq('business_id', bizId)
    .eq('uid', member.uid);
  throwIfError(error, 'Update member role');
  emitTablesChanged(['business_members']);
}

export async function removeBusinessMemberSb(
  bizId: string,
  ownerId: string,
  member: BusinessMember,
): Promise<void> {
  if (member.uid === ownerId) {
    throw new Error('The business owner cannot be removed.');
  }
  const supabase = getSupabaseClient();

  try {
    const { error: rpcErr } = await supabase.rpc('delete_worker_account', {
      target_biz_id: bizId,
      target_uid: member.uid,
    });
    if (!rpcErr) {
      emitTablesChanged(['business_members', 'business_invites']);
      return;
    }
  } catch {
    // Fallback below if delete_worker_account RPC is not yet installed in SQL Editor
  }

  const { error: memErr } = await supabase
    .from('business_members')
    .delete()
    .eq('business_id', bizId)
    .eq('uid', member.uid);
  throwIfError(memErr, 'Remove team member');

  if (member.email) {
    await supabase
      .from('business_invites')
      .delete()
      .eq('business_id', bizId)
      .eq('email', member.email.toLowerCase());
  }

  emitTablesChanged(['business_members', 'business_invites']);
}

export async function deleteRoleDefinitionSb(bizId: string, roleId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('business_roles')
    .delete()
    .eq('business_id', bizId)
    .eq('id', roleId);
  throwIfError(error, 'Delete role');
  emitTablesChanged(['business_roles']);
}

export async function deleteInviteSb(inviteId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('business_invites').delete().eq('id', inviteId);
  throwIfError(error, 'Delete invite');
  emitTablesChanged(['business_invites']);
}

// ---------------- Live Table Subscriptions ----------------
function subscribeTable<T>(
  table: string,
  fetcher: () => Promise<T>,
  onData: (data: T) => void,
  channelKey: string,
  filter?: string,
): () => void {
  const supabase = getSupabaseClient();
  let disposed = false;

  const runFetch = () => {
    fetcher()
      .then((res) => {
        if (!disposed) onData(res);
      })
      .catch((err) => {
        console.error(`Supabase load error (${table}):`, err);
      });
  };

  runFetch();
  const unregLocal = registerTableListener(table, runFetch);

  const channel = supabase
    .channel(`rt_${channelKey}_${Math.random().toString(36).slice(2, 7)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table,
        ...(filter ? { filter } : {}),
      },
      () => runFetch(),
    )
    .subscribe();

  return () => {
    disposed = true;
    unregLocal();
    supabase.removeChannel(channel);
  };
}

export function subscribeSupabaseWorkspaceMeta(
  bizId: string,
  uid: string,
  callbacks: {
    onBusiness: (b: Business | null) => void;
    onMember: (m: BusinessMember | null) => void;
    onRoles: (r: RoleDefinition[]) => void;
  },
): () => void {
  const supabase = getSupabaseClient();

  const unsubBiz = subscribeTable(
    'businesses',
    async () => {
      const { data, error } = await supabase.from('businesses').select('*').eq('id', bizId).maybeSingle();
      if (error) throw error;
      return data ? mapBusiness(data) : null;
    },
    callbacks.onBusiness,
    `biz_${bizId}`,
    `id=eq.${bizId}`,
  );

  const unsubMember = subscribeTable(
    'business_members',
    async () => {
      const { data, error } = await supabase
        .from('business_members')
        .select('*')
        .eq('business_id', bizId)
        .eq('uid', uid)
        .maybeSingle();
      if (error) throw error;
      return data ? mapMember(data) : null;
    },
    callbacks.onMember,
    `mem_${bizId}_${uid}`,
    `business_id=eq.${bizId}`,
  );

  const unsubRoles = subscribeTable(
    'business_roles',
    async () => {
      const { data, error } = await supabase
        .from('business_roles')
        .select('*')
        .eq('business_id', bizId)
        .limit(30);
      if (error) throw error;
      return (data || []).map(mapRole);
    },
    callbacks.onRoles,
    `roles_${bizId}`,
    `business_id=eq.${bizId}`,
  );

  return () => {
    unsubBiz();
    unsubMember();
    unsubRoles();
  };
}

export function subscribeSupabaseWorkspaceOwnerData(
  bizId: string,
  callbacks: {
    onMembers: (m: BusinessMember[]) => void;
    onInvites: (i: BusinessInvite[]) => void;
  },
): () => void {
  const supabase = getSupabaseClient();

  const unsubMembers = subscribeTable(
    'business_members',
    async () => {
      const { data, error } = await supabase
        .from('business_members')
        .select('*')
        .eq('business_id', bizId)
        .eq('status', 'active')
        .limit(50);
      if (error) throw error;
      return (data || []).map(mapMember);
    },
    callbacks.onMembers,
    `allmem_${bizId}`,
    `business_id=eq.${bizId}`,
  );

  const unsubInvites = subscribeTable(
    'business_invites',
    async () => {
      const { data, error } = await supabase
        .from('business_invites')
        .select('*')
        .eq('business_id', bizId)
        .limit(50);
      if (error) throw error;
      return (data || []).map(mapInvite);
    },
    callbacks.onInvites,
    `inv_${bizId}`,
    `business_id=eq.${bizId}`,
  );

  return () => {
    unsubMembers();
    unsubInvites();
  };
}

export function subscribeSupabaseWorkspaceCollections(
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
  const supabase = getSupabaseClient();
  const unsubs: Array<() => void> = [];

  if (
    actualIsOwner ||
    actualPerms.inventoryView ||
    actualPerms.productionView ||
    actualPerms.packingView ||
    actualPerms.salesView ||
    actualPerms.feriView
  ) {
    unsubs.push(
      subscribeTable(
        'products',
        async () => {
          const { data, error } = await supabase
            .from('products')
            .select('*')
            .eq('business_id', bizId)
            .order('name', { ascending: true })
            .limit(100);
          if (error) throw error;
          return (data || []).map(mapProduct);
        },
        callbacks.onProducts,
        `prod_${bizId}`,
        `business_id=eq.${bizId}`,
      ),
    );
  }

  if (actualIsOwner || actualPerms.rawMaterialView || actualPerms.productionView) {
    unsubs.push(
      subscribeTable(
        'raw_materials',
        async () => {
          const { data, error } = await supabase
            .from('raw_materials')
            .select('*')
            .eq('business_id', bizId)
            .order('name', { ascending: true })
            .limit(100);
          if (error) throw error;
          return (data || []).map(mapRawMaterial);
        },
        callbacks.onRawMaterials,
        `rm_${bizId}`,
        `business_id=eq.${bizId}`,
      ),
    );
  }

  if (actualIsOwner || actualPerms.rawMaterialView) {
    unsubs.push(
      subscribeTable(
        'raw_material_logs',
        async () => {
          const { data, error } = await supabase
            .from('raw_material_logs')
            .select('*')
            .eq('business_id', bizId)
            .order('created_at', { ascending: false })
            .limit(60);
          if (error) throw error;
          return (data || []).map(mapRawMaterialLog);
        },
        callbacks.onRawLogs,
        `rmlog_${bizId}`,
        `business_id=eq.${bizId}`,
      ),
    );
  }

  if (actualIsOwner || actualPerms.productionView || actualPerms.packingView) {
    unsubs.push(
      subscribeTable(
        'production_orders',
        async () => {
          const { data, error } = await supabase
            .from('production_orders')
            .select('*')
            .eq('business_id', bizId)
            .order('created_at', { ascending: false })
            .limit(80);
          if (error) throw error;
          return (data || []).map(mapProductionOrder);
        },
        callbacks.onProductionOrders,
        `po_${bizId}`,
        `business_id=eq.${bizId}`,
      ),
    );
  }

  if (actualIsOwner || actualPerms.packingView) {
    unsubs.push(
      subscribeTable(
        'packing_orders',
        async () => {
          const { data, error } = await supabase
            .from('packing_orders')
            .select('*')
            .eq('business_id', bizId)
            .order('created_at', { ascending: false })
            .limit(80);
          if (error) throw error;
          return (data || []).map(mapPackingOrder);
        },
        callbacks.onPackingOrders,
        `pk_${bizId}`,
        `business_id=eq.${bizId}`,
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
      subscribeTable(
        'customers',
        async () => {
          const { data, error } = await supabase
            .from('customers')
            .select('*')
            .eq('business_id', bizId)
            .order('name', { ascending: true })
            .limit(150);
          if (error) throw error;
          return (data || []).map(mapCustomer);
        },
        callbacks.onCustomers,
        `cust_${bizId}`,
        `business_id=eq.${bizId}`,
      ),
    );
  }

  if (actualIsOwner || actualPerms.feriView) {
    unsubs.push(
      subscribeTable(
        'feri_trips',
        async () => {
          const { data, error } = await supabase
            .from('feri_trips')
            .select('*')
            .eq('business_id', bizId)
            .order('created_at', { ascending: false })
            .limit(50);
          if (error) throw error;
          return (data || []).map(mapFeriTrip);
        },
        callbacks.onFeriTrips,
        `feri_${bizId}`,
        `business_id=eq.${bizId}`,
      ),
    );
  }

  if (actualIsOwner || actualPerms.salesView || actualPerms.feriView || actualPerms.paymentsView) {
    unsubs.push(
      subscribeTable(
        'sales',
        async () => {
          const { data, error } = await supabase
            .from('sales')
            .select('*')
            .eq('business_id', bizId)
            .order('created_at', { ascending: false })
            .limit(100);
          if (error) throw error;
          return (data || []).map(mapSale);
        },
        callbacks.onSales,
        `sales_${bizId}`,
        `business_id=eq.${bizId}`,
      ),
    );
  }

  if (actualIsOwner || actualPerms.customersView || actualPerms.paymentsView) {
    unsubs.push(
      subscribeTable(
        'ledger_entries',
        async () => {
          const { data, error } = await supabase
            .from('ledger_entries')
            .select('*')
            .eq('business_id', bizId)
            .order('created_at', { ascending: false })
            .limit(150);
          if (error) throw error;
          return (data || []).map(mapLedgerEntry);
        },
        callbacks.onLedgerEntries,
        `led_${bizId}`,
        `business_id=eq.${bizId}`,
      ),
    );
  }

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export function subscribeSupabasePackTypes(
  bizId: string,
  onPackTypes: (items: MasterPackType[]) => void,
): () => void {
  const supabase = getSupabaseClient();
  let disposed = false;

  const fetchPackTypes = async () => {
    const { data, error } = await supabase
      .from('pack_types')
      .select('*')
      .eq('business_id', bizId)
      .order('created_at', { ascending: true })
      .limit(60);

    if (error) {
      if (isMissingPackTypesTableError(error)) {
        return readLocalPackTypes(bizId);
      }
      throw error;
    }

    const mapped = (data || []).map(mapMasterPackType);
    writeLocalPackTypes(bizId, mapped);
    return mapped;
  };

  const runFetch = () => {
    fetchPackTypes()
      .then((res) => {
        if (!disposed) onPackTypes(res);
      })
      .catch(() => {
        if (!disposed) onPackTypes(readLocalPackTypes(bizId));
      });
  };

  // Emit cached immediately for instant render
  const cached = readLocalPackTypes(bizId);
  if (cached.length > 0) onPackTypes(cached);

  runFetch();
  const unregLocal = registerTableListener('pack_types', runFetch);

  const channel = supabase
    .channel(`rt_pack_types_${bizId}_${Math.random().toString(36).slice(2, 7)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'pack_types',
        filter: `business_id=eq.${bizId}`,
      },
      () => runFetch(),
    )
    .subscribe();

  return () => {
    disposed = true;
    unregLocal();
    supabase.removeChannel(channel);
  };
}
