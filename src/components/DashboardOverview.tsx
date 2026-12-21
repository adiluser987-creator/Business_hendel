import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Flame,
  IndianRupee,
  Lightbulb,
  Package,
  PackageCheck,
  Scale,
  ShoppingBag,
  TrendingUp,
  Truck,
  Wheat,
} from 'lucide-react';
import {
  AppSection,
  Customer,
  FeriTrip,
  MasterPackType,
  PackingOrder,
  PermissionMap,
  Product,
  ProductionOrder,
  RawMaterial,
  Sale,
  formatBesanKata,
  formatCurrency,
  getMasterPackCountKey,
  getPackedTotalKg,
  getTotalPacketCount,
} from '../types/business';
import { useLanguage } from '../lib/i18n';
import { BottomSheetModal } from './BottomSheetModal';
import { BrandLogo } from './BrandLogo';
import { PackVisual } from './PackVisual';

interface DashboardOverviewProps {
  roleName: string;
  businessName: string;
  permissions: PermissionMap;
  products: Product[];
  rawMaterials: RawMaterial[];
  productionOrders: ProductionOrder[];
  packingOrders: PackingOrder[];
  feriTrips: FeriTrip[];
  customers: Customer[];
  sales: Sale[];
  packTypes: MasterPackType[];
  onNavigate: (section: AppSection) => void;
}

interface ActionSuggestion {
  id: string;
  priority: 'high' | 'medium' | 'info';
  title: string;
  detail: string;
  actionLabel: string;
  target: AppSection;
}

const LEGACY_BREAKDOWN = [
  { key: 'plain05kg', label: 'Plain Pack · 0.5 kg', sizeKg: 0.5, color: '#64748B' },
  { key: 'plain1kg', label: 'Plain Pack · 1 kg', sizeKg: 1, color: '#64748B' },
  { key: 'named05kg', label: 'Named Pack · 0.5 kg', sizeKg: 0.5, color: '#D97706' },
  { key: 'named1kg', label: 'Named Pack · 1 kg', sizeKg: 1, color: '#D97706' },
  { key: 'other05kg', label: 'Other Name · 0.5 kg', sizeKg: 0.5, color: '#2B0854' },
  { key: 'other1kg', label: 'Other Name · 1 kg', sizeKg: 1, color: '#2B0854' },
];

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  roleName,
  businessName,
  permissions,
  products,
  rawMaterials,
  productionOrders,
  packingOrders,
  feriTrips,
  customers,
  sales,
  packTypes,
  onNavigate,
}) => {
  const { t } = useLanguage();
  const [detailProductId, setDetailProductId] = useState<string | null>(null);
  const detailProduct = products.find((p) => p.id === detailProductId) || null;

  const totalLooseKg = products.reduce((sum, p) => sum + p.looseStockKg, 0);
  const totalPackedKg = products.reduce((sum, p) => sum + getPackedTotalKg(p.packedCounts), 0);
  const totalStockKg = totalLooseKg + totalPackedKg;
  const totalPackets = products.reduce((sum, p) => sum + getTotalPacketCount(p.packedCounts), 0);
  const estStockValue = products.reduce(
    (sum, p) => sum + (p.looseStockKg + getPackedTotalKg(p.packedCounts)) * p.defaultPricePerKg,
    0,
  );

  const lowRawMaterials = rawMaterials.filter((m) => m.currentStock <= m.minThreshold);
  const totalRawValue = rawMaterials.reduce(
    (sum, m) => sum + m.currentStock * m.costPerUnit,
    0,
  );

  const pendingProduction = productionOrders.filter((o) => o.status !== 'completed');
  const pendingPacking = packingOrders.filter((o) => o.status !== 'completed');
  const activeFeris = feriTrips.filter((t) => t.status !== 'returned_settled');
  const dueCustomers = customers
    .filter((c) => c.pendingDue > 0)
    .sort((a, b) => b.pendingDue - a.pendingDue);
  const totalPendingDue = dueCustomers.reduce((sum, c) => sum + c.pendingDue, 0);

  // Sales Breakdown
  const feriSalesVal = sales
    .filter((s) => s.saleChannel === 'feri')
    .reduce((sum, s) => sum + s.totalAmount, 0);
  const homeLooseVal = sales
    .filter((s) => s.saleChannel === 'home_loose')
    .reduce((sum, s) => sum + s.totalAmount, 0);
  const customOrderVal = sales
    .filter((s) => s.saleChannel === 'customer_order')
    .reduce((sum, s) => sum + s.totalAmount, 0);
  const totalSalesVal = feriSalesVal + homeLooseVal + customOrderVal;
  const totalPaidSales = sales.reduce((sum, s) => sum + s.paidAmount, 0);
  const collectionPct = totalSalesVal > 0 ? Math.round((totalPaidSales / totalSalesVal) * 100) : 100;

  // Smart Operational Suggestions
  const suggestions: ActionSuggestion[] = [];
  if (permissions.rawMaterialView && lowRawMaterials.length > 0) {
    suggestions.push({
      id: 'sug_low_rm',
      priority: 'high',
      title: `Restock ${lowRawMaterials.map((m) => m.name).slice(0, 2).join(' & ')}`,
      detail: `${lowRawMaterials.length} raw material item${lowRawMaterials.length > 1 ? 's are' : ' is'} at or below minimum threshold.`,
      actionLabel: 'Open Raw Materials',
      target: 'raw_materials',
    });
  }
  const highLooseItem = [...products].sort((a, b) => b.looseStockKg - a.looseStockKg)[0];
  if (permissions.packingView && highLooseItem && highLooseItem.looseStockKg >= 25 && pendingPacking.length === 0) {
    suggestions.push({
      id: 'sug_pack_loose',
      priority: 'medium',
      title: `Pack ${highLooseItem.name} (${highLooseItem.looseStockKg.toFixed(1)} kg loose ready)`,
      detail: `Convert bulk ${highLooseItem.name} into 0.5kg or 1kg packets for upcoming Feri loads.`,
      actionLabel: 'Assign Packing',
      target: 'packing',
    });
  }
  if (permissions.paymentsView && dueCustomers.length > 0) {
    suggestions.push({
      id: 'sug_collect_dues',
      priority: 'medium',
      title: `Follow up on ${formatCurrency(totalPendingDue)} pending dues`,
      detail: `Top due: ${dueCustomers[0].name} owes ${formatCurrency(dueCustomers[0].pendingDue)}.`,
      actionLabel: 'Collect Payments',
      target: 'payments_due',
    });
  }
  if (permissions.feriView && activeFeris.length > 0) {
    suggestions.push({
      id: 'sug_settle_feri',
      priority: 'info',
      title: `${activeFeris.length} Feri trip${activeFeris.length > 1 ? 's' : ''} currently on route`,
      detail: `Reconcile sold packets and return unsold leftovers once ${activeFeris[0].driverName} returns.`,
      actionLabel: 'Check Feri',
      target: 'sales_feri',
    });
  }
  if (permissions.productionView && pendingProduction.length > 0) {
    suggestions.push({
      id: 'sug_prod_queue',
      priority: 'info',
      title: `${pendingProduction.length} production batch${pendingProduction.length > 1 ? 'es' : ''} waiting`,
      detail: `Next batch: ${pendingProduction[0].productName} (${formatBesanKata(pendingProduction[0].targetKg)} · ${pendingProduction[0].targetKg} kg besan).`,
      actionLabel: 'Open Production',
      target: 'production',
    });
  }

  const maxProductKg = Math.max(
    1,
    ...products.map((p) => p.looseStockKg + getPackedTotalKg(p.packedCounts)),
  );

  const resolvePackVisual = (pk: PackingOrder) => {
    const matched = packTypes.find(
      (pt) =>
        (pk.packTypeId && pt.id === pk.packTypeId) ||
        (pk.customBrandName &&
          pt.name.toLowerCase() === pk.customBrandName.trim().toLowerCase()),
    );
    return {
      color: pk.packColor || matched?.color,
      name: matched?.name || pk.customBrandName || 'Packet',
    };
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* MS Namkeen Royal Plum Command Banner */}
      <div className="bg-gradient-to-br from-[#2B0854] via-[#220644] to-[#16032E] text-white rounded-2xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5 shadow-[0_12px_32px_rgba(37,8,71,0.16)] border border-purple-900/50">
        <div className="flex items-center gap-4 max-w-2xl">
          <BrandLogo variant="bare" size="lg" className="hidden sm:flex shrink-0" />
          <div>
            <div className="text-xs font-medium text-[#F5D042]">
              {businessName} · {t.dashboard.viewPrefix}: {roleName}
            </div>
            <h2 className="mt-1 text-xl sm:text-3xl font-display font-bold text-white tracking-tight">
              {t.dashboard.title}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-purple-100/80 leading-relaxed">
              {t.dashboard.subtitle}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          {permissions.salesWrite && (
            <button
              type="button"
              onClick={() => onNavigate('selling')}
              className="col-span-2 sm:col-span-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold bg-[#D97706] hover:bg-amber-600 text-white rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              <ShoppingBag className="w-4 h-4" />
              {t.dashboard.quickSell}
            </button>
          )}
          {permissions.productionWrite && (
            <button
              type="button"
              onClick={() => onNavigate('production')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold bg-white/10 text-white border border-white/20 rounded-xl hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
            >
              <Flame className="w-4 h-4 text-[#F5D042]" />
              {t.dashboard.kataBtn} ({pendingProduction.length})
            </button>
          )}
          {permissions.packingWrite && (
            <button
              type="button"
              onClick={() => onNavigate('packing')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold bg-white text-[#2B0854] rounded-xl hover:bg-purple-50 transition-colors whitespace-nowrap shrink-0"
            >
              <PackageCheck className="w-4 h-4 text-[#2B0854]" />
              {t.dashboard.packingBtn} ({pendingPacking.length})
            </button>
          )}
          {permissions.feriWrite && (
            <button
              type="button"
              onClick={() => onNavigate('sales_feri')}
              className="col-span-2 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold bg-white/10 text-white border border-white/20 rounded-xl hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
            >
              <Truck className="w-4 h-4 text-emerald-300" />
              {t.dashboard.feriBtn} ({activeFeris.length})
            </button>
          )}
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-stone-500">
            <span className="truncate">Total Namkeen</span>
            <Scale className="w-4 h-4 text-amber-700 shrink-0" />
          </div>
          <div className="mt-2 text-lg sm:text-2xl font-display font-bold font-mono tabular-nums text-stone-900">
            {totalStockKg.toFixed(1)} kg
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-stone-500 font-mono tabular-nums">
            {totalLooseKg.toFixed(1)} kg loose · {totalPackets} pkts
          </div>
          <div className="mt-1 text-[11px] text-stone-400 font-mono tabular-nums truncate">
            Val: {formatCurrency(estStockValue)}
          </div>
        </div>

        <div className="bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-stone-500">
            <span className="truncate">{permissions.salesView ? 'Sales Revenue' : 'Ready Packets'}</span>
            <TrendingUp className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          {permissions.salesView ? (
            <>
              <div className="mt-2 text-lg sm:text-2xl font-display font-bold font-mono tabular-nums text-stone-900 truncate">
                {formatCurrency(totalSalesVal)}
              </div>
              <div className="mt-1 text-[11px] sm:text-xs text-stone-500 font-mono tabular-nums">
                {sales.length} bills · {collectionPct}% paid
              </div>
              <div className="mt-1 text-[11px] text-emerald-700 font-mono tabular-nums truncate">
                Paid: {formatCurrency(totalPaidSales)}
              </div>
            </>
          ) : (
            <>
              <div className="mt-2 text-lg sm:text-2xl font-display font-bold font-mono tabular-nums text-stone-900">
                {totalPackets} pkts
              </div>
              <div className="mt-1 text-[11px] sm:text-xs text-stone-500">
                {totalPackedKg.toFixed(1)} kg packed
              </div>
            </>
          )}
        </div>

        <div className="bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-stone-500">
            <span className="truncate">Kacho Mall</span>
            {lowRawMaterials.length > 0 ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            ) : (
              <Wheat className="w-4 h-4 text-stone-400 shrink-0" />
            )}
          </div>
          <div className="mt-2 text-lg sm:text-2xl font-display font-bold font-mono tabular-nums text-stone-900">
            {rawMaterials.length} items
          </div>
          <div className="mt-1 text-[11px] sm:text-xs font-medium">
            {lowRawMaterials.length > 0 ? (
              <span className="text-amber-700">{lowRawMaterials.length} low stock alert</span>
            ) : (
              <span className="text-emerald-700">Stock nominal</span>
            )}
          </div>
          <div className="mt-1 text-[11px] text-stone-400 font-mono tabular-nums truncate">
            Cost: {formatCurrency(totalRawValue)}
          </div>
        </div>

        <div className="bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-stone-500">
            <span className="truncate">
              {permissions.paymentsView ? 'Pending Dues' : 'Pending Tasks'}
            </span>
            <IndianRupee className="w-4 h-4 text-red-700 shrink-0" />
          </div>
          {permissions.paymentsView ? (
            <>
              <div className="mt-2 text-lg sm:text-2xl font-display font-bold font-mono tabular-nums text-red-700 truncate">
                {formatCurrency(totalPendingDue)}
              </div>
              <div className="mt-1 text-[11px] sm:text-xs text-stone-500">
                {dueCustomers.length} open account{dueCustomers.length === 1 ? '' : 's'}
              </div>
              <div className="mt-1 text-[11px] text-stone-400">
                Tap Dues to collect
              </div>
            </>
          ) : (
            <>
              <div className="mt-2 text-lg sm:text-2xl font-display font-bold font-mono tabular-nums text-stone-900">
                {pendingProduction.length + pendingPacking.length}
              </div>
              <div className="mt-1 text-[11px] sm:text-xs text-stone-500">
                Waiting completion
              </div>
            </>
          )}
        </div>
      </div>

      {/* Product Stock Cards */}
      <div className="bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 border-b border-[#ECE7F2] pb-3">
          <div className="min-w-0">
            <h3 className="text-sm font-display font-bold text-stone-900">
              Namkeen Stock by Item
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Tap any item card to see loose kg &amp; exact 0.5kg / 1kg packet details
            </p>
          </div>
          {permissions.inventoryView && (
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="min-h-[40px] px-2.5 -mr-2 text-xs font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg hover:bg-amber-50/60"
            >
              Inventory
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {products.length === 0 ? (
          <p className="py-8 text-center text-xs text-stone-500">
            No products added yet. Add Kali, Sev, Fafdi, or Gathiya in Inventory.
          </p>
        ) : (
          <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {products.map((p) => {
              const packedKg = getPackedTotalKg(p.packedCounts);
              const totalKg = p.looseStockKg + packedKg;
              const packetCount = getTotalPacketCount(p.packedCounts);

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setDetailProductId(p.id)}
                  className="text-left p-3.5 sm:p-4 rounded-xl border border-[#E6DFEF] bg-[#FAF8FC] hover:border-[#3C0D73] hover:bg-purple-50/50 active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3C0D73]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-display font-bold text-stone-900 truncate">
                      {p.name}
                    </span>
                    <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                  </div>
                  <div className="mt-2 text-lg sm:text-xl font-display font-bold font-mono tabular-nums text-[#2B0854]">
                    {totalKg.toFixed(1)} kg
                  </div>
                  <div className="mt-1 text-[11px] text-stone-500 font-mono tabular-nums truncate">
                    {p.looseStockKg.toFixed(1)} kg loose · {packetCount} pkts
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#ECE7F2] pb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-display font-bold text-stone-900">
                Stock Composition by Namkeen Item
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Loose bulk (amber) vs Packed 0.5kg/1kg stock (royal plum) in kg
              </p>
            </div>
            {permissions.inventoryView && (
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="min-h-[44px] px-2 -mr-2 text-xs font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg hover:bg-amber-50/60"
              >
                Full Matrix
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {products.length === 0 ? (
            <p className="py-10 text-center text-xs text-stone-500">
              Add Kali, Sev, Fafdi, or Gathiya in Inventory to visualize stock distribution.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {products.map((p) => {
                const packedKg = getPackedTotalKg(p.packedCounts);
                const totalKg = p.looseStockKg + packedKg;
                const looseWidth = (p.looseStockKg / maxProductKg) * 100;
                const packedWidth = (packedKg / maxProductKg) * 100;

                return (
                  <div key={p.id} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs">
                      <span className="font-semibold text-stone-900">{p.name}</span>
                      <span className="font-mono tabular-nums text-[11px] sm:text-xs text-stone-600">
                        {p.looseStockKg.toFixed(1)}L + {packedKg.toFixed(1)}P ={' '}
                        <strong className="text-stone-900">{totalKg.toFixed(1)} kg</strong>
                      </span>
                    </div>
                    <div className="h-3 w-full bg-[#EFEBF5] rounded-full overflow-hidden flex">
                      <div
                        style={{ width: `${looseWidth}%` }}
                        className="bg-[#D97706] h-full transition-all"
                        title={`Loose: ${p.looseStockKg} kg`}
                      />
                      <div
                        style={{ width: `${packedWidth}%` }}
                        className="bg-[#2B0854] h-full transition-all"
                        title={`Packed: ${packedKg} kg`}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-stone-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#D97706]" />
                  Loose Bulk (Packing &amp; Direct Sales)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#2B0854]" />
                  Packed Pouches (Master Packets)
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between border-b border-[#ECE7F2] pb-3">
            <div className="flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-display font-bold text-stone-900">
                Smart Operational Suggestions
              </h3>
            </div>
            <span className="text-[11px] font-mono text-stone-400">Live Rules</span>
          </div>

          {suggestions.length === 0 ? (
            <p className="py-10 text-center text-xs text-stone-500">
              Operations look balanced! Assign new Kata batches, packing, or Feri loads anytime.
            </p>
          ) : (
            <div className="divide-y divide-[#ECE7F2] mt-1">
              {suggestions.map((sug) => (
                <div
                  key={sug.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-stone-900 flex items-center gap-2">
                      <span
                        className={
                          sug.priority === 'high'
                            ? 'text-red-700'
                            : sug.priority === 'medium'
                              ? 'text-amber-700'
                              : 'text-[#2B0854]'
                        }
                      >
                        {sug.priority === 'high'
                          ? 'Urgent'
                          : sug.priority === 'medium'
                            ? 'Recommended'
                            : 'Active'}
                      </span>
                      <span aria-hidden="true" className="text-stone-300">·</span>
                      <span className="truncate">{sug.title}</span>
                    </div>
                    <p className="mt-1 text-xs text-stone-500 leading-relaxed">{sug.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(sug.target)}
                    className="self-start min-h-[40px] px-3.5 py-2 text-xs font-semibold border border-[#DCD4E6] text-stone-800 rounded-xl hover:bg-[#FAF8FC] whitespace-nowrap shrink-0"
                  >
                    {sug.actionLabel}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Sales Channel Breakdown + Active Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {permissions.salesView && (
          <div className="bg-white border border-[#E6DFEF] rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-[#ECE7F2] pb-3">
              <h3 className="text-sm font-display font-bold text-stone-900">
                Sales by Channel
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('selling')}
                className="min-h-[40px] px-2 -mr-2 inline-flex items-center text-xs font-semibold text-amber-700 hover:text-amber-800 rounded-lg hover:bg-amber-50/60 whitespace-nowrap shrink-0"
              >
                Open Selling
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-stone-600">Feri Route Sales</span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {formatCurrency(feriSalesVal)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-600">Direct / Counter Sales</span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {formatCurrency(homeLooseVal)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-600">Customer Custom Orders</span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {formatCurrency(customOrderVal)}
                </span>
              </div>
              <div className="pt-2 border-t border-[#ECE7F2] flex items-center justify-between font-semibold">
                <span className="text-stone-800">Total Billed</span>
                <span className="font-mono tabular-nums text-[#2B0854]">
                  {formatCurrency(totalSalesVal)}
                </span>
              </div>
            </div>
          </div>
        )}

        {permissions.productionView && (
          <div className="bg-white border border-[#E6DFEF] rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-[#ECE7F2] pb-3">
              <h3 className="text-sm font-display font-bold text-stone-900">
                Production Queue (Kata)
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('production')}
                className="min-h-[40px] px-2 -mr-2 inline-flex items-center text-xs font-semibold text-amber-700 hover:text-amber-800 rounded-lg hover:bg-amber-50/60 whitespace-nowrap shrink-0"
              >
                View All
              </button>
            </div>
            {pendingProduction.length === 0 ? (
              <p className="py-8 text-center text-xs text-stone-500">
                No pending production batches.
              </p>
            ) : (
              <div className="divide-y divide-[#ECE7F2] mt-1">
                {pendingProduction.slice(0, 4).map((po) => (
                  <div key={po.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-stone-900">{po.productName}</div>
                      <div className="text-stone-500">
                        {po.orderType === 'customer_order' ? po.customerName || 'Custom' : 'Regular'} ·{' '}
                        {po.status === 'in_progress' ? 'In Progress' : 'Assigned'}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-[#2B0854]">{formatBesanKata(po.targetKg)}</div>
                      <div className="text-[11px] text-stone-500">{po.targetKg} kg besan</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {permissions.packingView && (
          <div className="bg-white border border-[#E6DFEF] rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-[#ECE7F2] pb-3">
              <h3 className="text-sm font-display font-bold text-stone-900">
                Packing Queue
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('packing')}
                className="min-h-[40px] px-2 -mr-2 inline-flex items-center text-xs font-semibold text-amber-700 hover:text-amber-800 rounded-lg hover:bg-amber-50/60 whitespace-nowrap shrink-0"
              >
                View All
              </button>
            </div>
            {pendingPacking.length === 0 ? (
              <p className="py-8 text-center text-xs text-stone-500">
                No pending packing tasks.
              </p>
            ) : (
              <div className="divide-y divide-[#ECE7F2] mt-1">
                {pendingPacking.slice(0, 4).map((pk) => {
                  const visual = resolvePackVisual(pk);
                  return (
                    <div key={pk.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <PackVisual
                          color={visual.color}
                          packName={visual.name}
                          brandType={pk.brandType}
                          packSizeKg={pk.packSizeKg}
                          customBrandName={pk.customBrandName}
                          productName={pk.productName}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-stone-900 truncate">
                            {pk.productName}
                          </div>
                          <div className="text-stone-500 truncate">
                            {visual.name} · {pk.packSizeKg}kg
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono tabular-nums font-bold text-stone-900">
                          {pk.targetPackets} pkts
                        </div>
                        <div className="text-[11px] font-mono text-stone-500">
                          {pk.totalKgRequired} kg
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {permissions.paymentsView && !permissions.packingView && !permissions.productionView && (
          <div className="bg-white border border-[#E6DFEF] rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-[#ECE7F2] pb-3">
              <h3 className="text-sm font-display font-bold text-stone-900">
                Top Pending Dues
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('payments_due')}
                className="min-h-[40px] px-2 -mr-2 inline-flex items-center text-xs font-semibold text-amber-700 hover:text-amber-800 rounded-lg hover:bg-amber-50/60 whitespace-nowrap shrink-0"
              >
                Collect
              </button>
            </div>
            {dueCustomers.length === 0 ? (
              <p className="py-8 text-center text-xs text-stone-500">All customer dues settled.</p>
            ) : (
              <div className="divide-y divide-[#ECE7F2] mt-1">
                {dueCustomers.slice(0, 4).map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-stone-900">{c.name}</span>
                    <span className="font-mono tabular-nums font-semibold text-red-700">
                      {formatCurrency(c.pendingDue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Receivables Watchlist */}
      {permissions.paymentsView && dueCustomers.length > 0 && (
        <div className="bg-white border border-[#E6DFEF] rounded-2xl p-5">
          <div className="flex items-center justify-between border-b border-[#ECE7F2] pb-3">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-stone-500" />
              <h3 className="text-sm font-display font-bold text-stone-900">
                Receivables Watchlist
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('payments_due')}
              className="min-h-[40px] px-2 -mr-2 inline-flex items-center text-xs font-semibold text-amber-700 hover:text-amber-800 rounded-lg hover:bg-amber-50/60 whitespace-nowrap shrink-0"
            >
              Manage All Dues
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {dueCustomers.slice(0, 4).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onNavigate('payments_due')}
                className="min-h-[44px] text-left p-3.5 rounded-xl border border-[#ECE7F2] hover:border-amber-400 bg-[#FAF8FC] transition-colors"
              >
                <div className="text-xs font-semibold text-stone-900 truncate">{c.name}</div>
                <div className="text-[11px] text-stone-500 truncate mt-0.5">
                  {c.routeArea || 'Direct'}
                </div>
                <div className="mt-2 text-sm font-mono tabular-nums font-bold text-red-700">
                  {formatCurrency(c.pendingDue)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Modal: Product Pack & Weight Details */}
      <BottomSheetModal
        open={Boolean(detailProduct)}
        onClose={() => setDetailProductId(null)}
        title={detailProduct ? `${detailProduct.name} · Stock Breakdown` : 'Product Stock'}
        subtitle={
          detailProduct
            ? `Base Rate: ${formatCurrency(detailProduct.defaultPricePerKg)}/kg`
            : undefined
        }
      >
        {detailProduct && (() => {
          const c = detailProduct.packedCounts;
          const packedKg = getPackedTotalKg(c);
          const totalKg = detailProduct.looseStockKg + packedKg;
          const totalPkts = getTotalPacketCount(c);
          const estVal = totalKg * detailProduct.defaultPricePerKg;

          const masterRows = packTypes.flatMap((pt) => {
            const c05 = Number(c[getMasterPackCountKey(pt.id, 0.5)]) || 0;
            const c1 = Number(c[getMasterPackCountKey(pt.id, 1)]) || 0;
            return [
              { label: `${pt.name} · 0.5 kg`, color: pt.color, pkts: c05, kg: c05 * 0.5 },
              { label: `${pt.name} · 1 kg`, color: pt.color, pkts: c1, kg: c1 * 1 },
            ];
          });

          const legacyRows = LEGACY_BREAKDOWN.filter((lr) => (Number(c[lr.key]) || 0) > 0).map(
            (lr) => {
              const pkts = Number(c[lr.key]) || 0;
              return { label: `${lr.label} (Old)`, color: lr.color, pkts, kg: pkts * lr.sizeKg };
            },
          );

          const allRows = [...masterRows, ...legacyRows];

          return (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5 bg-[#FAF8FC] border border-[#E6DFEF] rounded-xl p-3.5 text-center">
                <div>
                  <div className="text-[11px] text-stone-500">Total Weight</div>
                  <div className="text-base font-display font-bold font-mono tabular-nums text-[#2B0854]">
                    {totalKg.toFixed(1)} kg
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-stone-500">Loose Bulk</div>
                  <div className="text-base font-display font-bold font-mono tabular-nums text-amber-700">
                    {detailProduct.looseStockKg.toFixed(1)} kg
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-stone-500">Packed ({totalPkts})</div>
                  <div className="text-base font-display font-bold font-mono tabular-nums text-stone-900">
                    {packedKg.toFixed(1)} kg
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-stone-700 mb-2">
                  Pack-by-Pack Breakdown
                </div>
                <div className="border border-[#E6DFEF] rounded-xl divide-y divide-[#ECE7F2]">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-amber-50/50">
                    <div>
                      <div className="font-semibold text-stone-900">
                        Loose Bulk (Ready to Pack / Direct Sell)
                      </div>
                      <div className="text-[11px] text-stone-500">Unpacked batch stock</div>
                    </div>
                    <div className="text-right font-mono tabular-nums font-bold text-amber-800">
                      {detailProduct.looseStockKg.toFixed(1)} kg
                    </div>
                  </div>
                  {allRows.length === 0 ? (
                    <div className="px-3.5 py-4 text-xs text-stone-400 text-center">
                      No Master Packet Types configured yet.
                    </div>
                  ) : (
                    allRows.map((row) => (
                      <div
                        key={row.label}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                            style={{ backgroundColor: row.color }}
                          />
                          <span className="font-semibold text-stone-900">{row.label}</span>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <div className="font-bold text-stone-900">{row.kg.toFixed(1)} kg</div>
                          <div className="text-[11px] text-stone-500">{row.pkts} pkts</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs px-1 text-stone-600">
                <span>Estimated Stock Value</span>
                <span className="font-mono tabular-nums font-bold text-stone-900">
                  {formatCurrency(estVal)}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                {permissions.salesWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailProductId(null);
                      onNavigate('selling');
                    }}
                    className="flex-1 min-h-[44px] px-4 py-2.5 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700"
                  >
                    Quick Sell Item
                  </button>
                )}
                {permissions.packingWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailProductId(null);
                      onNavigate('packing');
                    }}
                    className="flex-1 min-h-[44px] px-4 py-2.5 text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E]"
                  >
                    Assign Packing
                  </button>
                )}
                {permissions.inventoryView && (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailProductId(null);
                      onNavigate('inventory');
                    }}
                    className="flex-1 min-h-[44px] px-4 py-2.5 text-xs font-semibold border border-[#DCD4E6] text-stone-800 rounded-xl hover:bg-[#FAF8FC]"
                  >
                    Edit Stock
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </BottomSheetModal>
    </div>
  );
};
