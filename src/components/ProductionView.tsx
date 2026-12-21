import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  Flame,
  LayoutGrid,
  Play,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  createProductionOrder,
  deleteProductionOrder,
  deleteProductionOrdersBulk,
  updateProductionOrderStatus,
} from '../lib/businessService';
import { useLanguage } from '../lib/i18n';
import {
  Customer,
  KG_PER_KATA,
  PermissionMap,
  Product,
  ProductionOrder,
  RawMaterial,
  RawMaterialUsageItem,
  TimestampLike,
  besanKgToKata,
  formatBesanKata,
  formatKata,
  kataToBesanKg,
} from '../types/business';
import { BottomSheetModal } from './BottomSheetModal';

interface ProductionViewProps {
  bizId: string;
  uid: string;
  isOwner: boolean;
  permissions: PermissionMap;
  products: Product[];
  rawMaterials: RawMaterial[];
  customers: Customer[];
  orders: ProductionOrder[];
}

function parseTimestamp(ts: TimestampLike): Date {
  if (!ts) return new Date();
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? new Date() : ts;
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
  if (typeof ts === 'object' && 'toDate' in ts && typeof ts.toDate === 'function') {
    return ts.toDate();
  }
  if (typeof ts === 'object' && 'seconds' in ts && typeof (ts as { seconds?: unknown }).seconds === 'number') {
    return new Date((ts as { seconds: number }).seconds * 1000);
  }
  return new Date();
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateHeading(dateKey: string): string {
  const today = new Date();
  const todayKey = toLocalDateKey(today);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterday);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const tomorrowKey = toLocalDateKey(tomorrow);

  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const shortDate = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);

  if (dateKey === todayKey) return `Today · ${shortDate}`;
  if (dateKey === yesterdayKey) return `Yesterday · ${shortDate}`;
  if (dateKey === tomorrowKey) return `Tomorrow · ${shortDate}`;
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

function formatEntryDateTime(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

const KATA_PRESETS = [0.5, 1, 1.5, 2, 3, 4];

export const ProductionView: React.FC<ProductionViewProps> = ({
  bizId,
  uid,
  isOwner,
  permissions,
  products,
  rawMaterials,
  customers,
  orders,
}) => {
  const { t, lang } = useLanguage();
  const [filter, setFilter] = useState<'active' | 'completed' | 'all'>('active');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [selectedDateKey, setSelectedDateKey] = useState<string>('');
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [targetKata, setTargetKata] = useState('1');
  const [orderType, setOrderType] = useState<'regular' | 'customer_order'>('regular');
  const [customerId, setCustomerId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [actionOrder, setActionOrder] = useState<ProductionOrder | null>(null);
  const [actionMode, setActionMode] = useState<'update' | 'complete'>('complete');
  const [producedOutputKg, setProducedOutputKg] = useState('20');
  const [completeNotes, setCompleteNotes] = useState('');
  const [usedItems, setUsedItems] = useState<Record<string, string>>({});

  // Two-tap inline delete confirms (no window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearCompleted, setConfirmClearCompleted] = useState(false);
  const [clearing, setClearing] = useState(false);

  const besanMaterial = useMemo(
    () => rawMaterials.find((rm) => rm.name.toLowerCase().includes('besan') || rm.name.toLowerCase().includes('gram flour')),
    [rawMaterials],
  );

  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === 'completed'),
    [orders],
  );

  const visibleOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filter === 'active' && o.status === 'completed') return false;
      if (filter === 'completed' && o.status !== 'completed') return false;
      if (selectedDateKey) {
        const key = toLocalDateKey(parseTimestamp(o.createdAt));
        if (key !== selectedDateKey) return false;
      }
      return true;
    });
  }, [orders, filter, selectedDateKey]);

  const dateGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        dateKey: string;
        label: string;
        items: Array<{ order: ProductionOrder; createdDate: Date }>;
        totalTargetKata: number;
        totalProducedKata: number;
        totalBesanKg: number;
        completedCount: number;
      }
    >();

    for (const order of visibleOrders) {
      const createdDate = parseTimestamp(order.createdAt);
      const dateKey = toLocalDateKey(createdDate);
      let group = map.get(dateKey);
      if (!group) {
        const baseHeading = formatDateHeading(dateKey);
        const localizedHeading = baseHeading
          .replace(/^Today/, t.today)
          .replace(/^Yesterday/, t.yesterday)
          .replace(/^Tomorrow/, t.tomorrow);
        group = {
          dateKey,
          label: localizedHeading,
          items: [],
          totalTargetKata: 0,
          totalProducedKata: 0,
          totalBesanKg: 0,
          completedCount: 0,
        };
        map.set(dateKey, group);
      }
      group.items.push({ order, createdDate });
      group.totalTargetKata = Number((group.totalTargetKata + besanKgToKata(order.targetKg)).toFixed(2));
      group.totalProducedKata = Number((group.totalProducedKata + besanKgToKata(order.producedKg)).toFixed(2));
      const effectiveBesan = order.producedKg > 0 ? order.producedKg : order.targetKg;
      group.totalBesanKg = Number((group.totalBesanKg + effectiveBesan).toFixed(1));
      if (order.status === 'completed') group.completedCount += 1;
    }

    return Array.from(map.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [visibleOrders, lang]);

  const totalTargetKataAll = useMemo(
    () => Number(visibleOrders.reduce((s, o) => s + besanKgToKata(o.targetKg), 0).toFixed(2)),
    [visibleOrders],
  );
  const totalProducedKataAll = useMemo(
    () => Number(visibleOrders.reduce((s, o) => s + besanKgToKata(o.producedKg), 0).toFixed(2)),
    [visibleOrders],
  );
  const totalActiveKata = useMemo(
    () =>
      Number(
        orders
          .filter((o) => o.status !== 'completed')
          .reduce((s, o) => s + besanKgToKata(o.targetKg), 0)
          .toFixed(2),
      ),
    [orders],
  );

  const isDateExpanded = (dateKey: string, idx: number) => {
    if (dateKey in collapsedDates) return !collapsedDates[dateKey];
    return idx === 0;
  };

  const toggleDateExpanded = (dateKey: string, currentlyExpanded: boolean) => {
    setCollapsedDates((prev) => ({
      ...prev,
      [dateKey]: currentlyExpanded,
    }));
  };

  const setAllDatesExpanded = (expand: boolean) => {
    const next: Record<string, boolean> = {};
    for (const g of dateGroups) {
      next[g.dateKey] = !expand;
    }
    setCollapsedDates(next);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === (productId || products[0]?.id));
    if (!prod) return;
    const cust = customers.find((c) => c.id === customerId);
    const kataNum = Math.max(0.25, Number(targetKata) || 1);
    const besanKg = kataToBesanKg(kataNum);
    setSaving(true);
    try {
      await createProductionOrder(bizId, uid, {
        productId: prod.id,
        productName: prod.name,
        targetKg: besanKg,
        orderType,
        customerId: orderType === 'customer_order' ? cust?.id || '' : '',
        customerName: orderType === 'customer_order' ? cust?.name || '' : '',
        notes,
      });
      setCreateOpen(false);
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const handleStart = async (order: ProductionOrder) => {
    const prod = products.find((p) => p.id === order.productId);
    await updateProductionOrderStatus(bizId, uid, order, prod, rawMaterials, {
      status: 'in_progress',
      producedKg: order.producedKg,
      rawMaterialsUsed: order.rawMaterialsUsed,
      notes: order.notes,
    });
  };

  const openActionModal = (order: ProductionOrder, mode: 'update' | 'complete') => {
    setActionOrder(order);
    setActionMode(mode);
    const initialKg =
      mode === 'complete'
        ? order.producedKg > 0
          ? order.producedKg
          : order.targetKg
        : order.producedKg;
    setProducedOutputKg(String(initialKg));
    setCompleteNotes(order.notes);

    const initialMap: Record<string, string> = {};
    for (const u of order.rawMaterialsUsed) {
      initialMap[u.materialId] = String(u.quantity);
    }
    // Prefill Besan deduction from PLANNED Kata (1 kato = 20 kg besan)
    // so variable actual output (±kg) doesn't distort besan usage.
    if (besanMaterial && !initialMap[besanMaterial.id] && order.targetKg > 0) {
      initialMap[besanMaterial.id] = String(order.targetKg);
    }
    setUsedItems(initialMap);
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionOrder) return;
    const prod = products.find((p) => p.id === actionOrder.productId);
    const rawMaterialsUsed: RawMaterialUsageItem[] = rawMaterials
      .map((rm) => ({
        materialId: rm.id,
        materialName: rm.name,
        quantity: Number(usedItems[rm.id]) || 0,
        unit: rm.unit,
      }))
      .filter((x) => x.quantity > 0);

    const parsedOutputKg =
      actionMode === 'complete'
        ? Math.max(0.5, Number(producedOutputKg) || actionOrder.targetKg)
        : Math.max(0, Number(producedOutputKg) || 0);

    setSaving(true);
    try {
      await updateProductionOrderStatus(bizId, uid, actionOrder, prod, rawMaterials, {
        status: actionMode === 'complete' ? 'completed' : 'in_progress',
        producedKg: Number(parsedOutputKg.toFixed(1)),
        rawMaterialsUsed,
        notes: completeNotes,
      });
      setActionOrder(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSingleDelete = async (orderId: string) => {
    if (confirmDeleteId !== orderId) {
      setConfirmDeleteId(orderId);
      return;
    }
    await deleteProductionOrder(bizId, orderId);
    setConfirmDeleteId(null);
  };

  const handleClearCompleted = async () => {
    if (completedOrders.length === 0) return;
    setClearing(true);
    try {
      await deleteProductionOrdersBulk(
        bizId,
        completedOrders.map((o) => o.id),
      );
      setConfirmClearCompleted(false);
    } finally {
      setClearing(false);
    }
  };

  const parsedTargetKata = Math.max(0, Number(targetKata) || 0);
  const parsedOutputKg = Math.max(0, Number(producedOutputKg) || 0);

  const renderRedNote = (noteText: string) => (
    <div className="bg-red-50 border border-red-300 text-red-900 rounded-xl px-3.5 py-2.5 flex items-start gap-2.5">
      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
      <div className="text-xs leading-relaxed min-w-0">
        <span className="font-bold text-red-700 mr-1.5">{t.noteLabel}:</span>
        <span className="font-semibold text-red-950 break-words">{noteText}</span>
      </div>
    </div>
  );

  const renderVarianceLine = (targetKg: number, actualKg: number) => {
    const diff = Number((actualKg - targetKg).toFixed(1));
    if (diff === 0) {
      return (
        <span className="text-xs font-semibold text-emerald-700 font-mono tabular-nums">
          ✓ {t.production.exactTarget} ({actualKg} kg)
        </span>
      );
    }
    if (diff < 0) {
      return (
        <span className="text-xs font-semibold text-amber-800 font-mono tabular-nums">
          ↓ {t.production.lessBy} {Math.abs(diff)} kg ({actualKg} / {targetKg} kg)
        </span>
      );
    }
    return (
      <span className="text-xs font-semibold text-[#2B0854] font-mono tabular-nums">
        ↑ {t.production.extraBy} +{diff} kg ({actualKg} / {targetKg} kg)
      </span>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* MS Namkeen Kata Production Banner */}
      <div className="bg-gradient-to-br from-[#2B0854] via-[#220644] to-[#16032E] text-white rounded-2xl p-4 sm:p-6 grid grid-cols-2 md:grid-cols-4 gap-4 items-center shadow-[0_8px_24px_rgba(37,8,71,0.14)]">
        <div className="col-span-2">
          <div className="text-xs font-medium text-[#F5D042]">{t.production.kicker}</div>
          <h2 className="mt-1 text-lg sm:text-2xl font-display font-bold text-white">
            {t.production.title}
          </h2>
          <p className="mt-1 text-xs text-purple-100/80 leading-relaxed">
            {t.production.subtitle}
          </p>
        </div>

        <div className="border-t border-white/10 pt-3 md:border-t-0 md:pt-0 md:border-l md:pl-5">
          <div className="text-xs text-purple-200/75">{t.production.activeQueue}</div>
          <div className="mt-1 text-xl sm:text-2xl font-display font-bold font-mono tabular-nums text-white">
            {formatKata(totalActiveKata)}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#F5D042]">
            {kataToBesanKg(totalActiveKata)} {t.production.besanNeeded}
          </div>
        </div>

        <div className="border-t border-white/10 pt-3 md:border-t-0 md:pt-0 md:border-l md:pl-5">
          <div className="text-xs text-purple-200/75">{t.production.besanAvailable}</div>
          <div className="mt-1 text-xl sm:text-2xl font-display font-bold font-mono tabular-nums text-white">
            {besanMaterial ? `${besanMaterial.currentStock} kg` : '—'}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-purple-200/80">
            {besanMaterial
              ? `≈ ${formatKata(besanKgToKata(besanMaterial.currentStock))}`
              : t.production.addBesanHint}
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-[#EDE8F4] rounded-xl shrink-0">
            {(['active', 'completed', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab
                    ? 'bg-white text-[#2B0854] shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab === 'active' ? t.queue : tab === 'completed' ? t.completed : t.all}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E6DFEF] rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors ${
                viewMode === 'cards' ? 'bg-[#2B0854] text-white' : 'text-stone-500 hover:text-stone-800'
              }`}
              title="Task Cards"
              aria-label="Card view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors ${
                viewMode === 'table' ? 'bg-[#2B0854] text-white' : 'text-stone-500 hover:text-stone-800'
              }`}
              title="Table View"
              aria-label="Table view"
            >
              <Table2 className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 bg-white border border-[#E6DFEF] rounded-xl px-2.5 min-h-[42px]">
            <Calendar className="w-3.5 h-3.5 text-[#2B0854] shrink-0" />
            <input
              type="date"
              value={selectedDateKey}
              onChange={(e) => setSelectedDateKey(e.target.value)}
              aria-label="Filter by date"
              className="text-xs font-mono text-stone-800 bg-transparent focus:outline-none py-1"
            />
            {selectedDateKey && (
              <button
                type="button"
                onClick={() => setSelectedDateKey('')}
                className="text-[11px] font-semibold text-amber-700 hover:underline pl-1"
              >
                All
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {permissions.productionDelete && completedOrders.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearCompleted(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-xl hover:bg-red-50 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.production.removeOld} ({completedOrders.length})
            </button>
          )}

          {permissions.productionWrite && (
            <button
              type="button"
              onClick={() => {
                setProductId(products[0]?.id || '');
                setTargetKata('1');
                setOrderType('regular');
                setCustomerId('');
                setNotes('');
                setCreateOpen(true);
              }}
              disabled={products.length === 0}
              className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              {isOwner ? t.production.assignBatch : t.production.addBatch}
            </button>
          )}
        </div>
      </div>

      {/* Inline Bulk Clear Confirmation */}
      {confirmClearCompleted && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-red-900">
            <strong>Delete all {completedOrders.length} completed production entries?</strong> This removes old records cleanly. Product stock is not changed.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClearCompleted(false)}
              className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold bg-white border border-red-200 text-stone-700 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={clearing}
              onClick={handleClearCompleted}
              className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold bg-red-700 text-white rounded-xl hover:bg-red-800 disabled:opacity-60"
            >
              {clearing ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </div>
        </div>
      )}

      {/* Date-Wise Summary Strip */}
      {visibleOrders.length > 0 && (
        <div className="bg-white border border-[#E6DFEF] rounded-2xl p-3.5 sm:px-5 sm:py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
            <div>
              <span className="text-stone-500">Total Entries: </span>
              <span className="font-mono tabular-nums font-bold text-stone-900">
                {visibleOrders.length}
              </span>
              <span className="text-stone-400 ml-1">
                ({dateGroups.length} {dateGroups.length === 1 ? 'date' : 'dates'})
              </span>
            </div>
            <div>
              <span className="text-stone-500">Planned: </span>
              <span className="font-mono tabular-nums font-bold text-[#2B0854]">
                {formatKata(totalTargetKataAll)}
              </span>
              <span className="text-stone-400 font-mono ml-1">
                ({kataToBesanKg(totalTargetKataAll)} kg besan)
              </span>
            </div>
            <div>
              <span className="text-stone-500">Done: </span>
              <span className="font-mono tabular-nums font-bold text-emerald-700">
                {formatKata(totalProducedKataAll)}
              </span>
            </div>
          </div>

          {dateGroups.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAllDatesExpanded(true)}
                className="min-h-[36px] px-3 py-1 text-[11px] font-semibold border border-[#DCD4E6] rounded-lg text-stone-700 hover:bg-[#FAF8FC]"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={() => setAllDatesExpanded(false)}
                className="min-h-[36px] px-3 py-1 text-[11px] font-semibold border border-[#DCD4E6] rounded-lg text-stone-700 hover:bg-[#FAF8FC]"
              >
                Summary Only
              </button>
            </div>
          )}
        </div>
      )}

      {visibleOrders.length === 0 ? (
        <div className="bg-white border border-[#E6DFEF] rounded-2xl p-10 text-center text-xs text-stone-500">
          {selectedDateKey
            ? `No production batches found for ${formatDateHeading(selectedDateKey)}.`
            : 'No production batches in this queue. Tap "Assign Kata Batch" to add one.'}
        </div>
      ) : viewMode === 'cards' ? (
        <div className="space-y-4">
          {dateGroups.map((group, idx) => {
            const expanded = isDateExpanded(group.dateKey, idx);
            return (
              <div
                key={group.dateKey}
                className="bg-white border border-[#E6DFEF] rounded-2xl overflow-hidden"
              >
                {/* One-Row Date Summary Header */}
                <button
                  type="button"
                  onClick={() => toggleDateExpanded(group.dateKey, expanded)}
                  className="w-full min-h-[54px] px-4 sm:px-5 py-3 bg-[#FAF8FC] hover:bg-[#F3EEF9] transition-colors flex flex-wrap items-center justify-between gap-2 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
                    )}
                    <Calendar className="w-4 h-4 text-[#2B0854] shrink-0" />
                    <span className="text-xs sm:text-sm font-display font-bold text-stone-900 truncate">
                      {group.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-stone-700">
                    <span className="font-bold text-[#2B0854]">
                      {group.items.length} {group.items.length === 1 ? 'entry' : 'entries'}
                    </span>
                    <span aria-hidden="true" className="text-stone-300">·</span>
                    <span>
                      {formatKata(group.totalTargetKata)} ({kataToBesanKg(group.totalTargetKata)} kg besan)
                    </span>
                    {group.totalProducedKata > 0 && (
                      <>
                        <span aria-hidden="true" className="text-stone-300">·</span>
                        <span className="text-emerald-700 font-bold">
                          Done {formatKata(group.totalProducedKata)}
                        </span>
                      </>
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="p-3.5 sm:p-5 border-t border-[#ECE7F2] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-[#FDFCFE]">
                    {group.items.map(({ order, createdDate }) => {
                      const canEdit =
                        permissions.productionWrite && (isOwner || order.status !== 'completed');
                      const targetKataVal = besanKgToKata(order.targetKg);
                      const producedKataVal = besanKgToKata(order.producedKg);
                      const isConfirming = confirmDeleteId === order.id;

                      return (
                        <div
                          key={order.id}
                          className="bg-white border border-[#E6DFEF] rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_2px_8px_rgba(37,8,71,0.04)] hover:border-[#C9B9DE] transition-colors"
                        >
                          <div>
                            <div className="p-4 sm:p-5 bg-[#FAF8FC] border-b border-[#ECE7F2] flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-[11px] font-medium text-stone-500 truncate">
                                  {formatEntryDateTime(createdDate)} ·{' '}
                                  {order.orderType === 'customer_order'
                                    ? `Order · ${order.customerName || 'Custom'}`
                                    : 'Regular Batch'}
                                </div>
                                <h3 className="mt-1 text-xl font-display font-bold text-stone-900 flex items-center gap-2">
                                  <Flame className="w-5 h-5 text-amber-600 shrink-0" />
                                  <span className="truncate">{order.productName}</span>
                                </h3>
                              </div>
                              <span
                                className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                                  order.status === 'completed'
                                    ? 'text-emerald-700'
                                    : order.status === 'in_progress'
                                      ? 'text-amber-700'
                                      : 'text-[#2B0854]'
                                }`}
                              >
                                {order.status === 'completed'
                                  ? 'Completed'
                                  : order.status === 'in_progress'
                                    ? 'Cooking'
                                    : 'Assigned'}
                              </span>
                            </div>

                            <div className="px-4 sm:px-5 py-4 grid grid-cols-2 divide-x divide-[#ECE7F2] text-xs">
                              <div className="pr-3">
                                <div className="text-stone-500">Batch Size</div>
                                <div className="mt-1 font-display font-bold text-xl text-[#2B0854] font-mono tabular-nums">
                                  {formatKata(targetKataVal)}
                                </div>
                                <div className="mt-0.5 text-[11px] font-mono text-stone-500">
                                  {order.targetKg} kg besan
                                </div>
                              </div>
                              <div className="pl-3">
                                <div className="text-stone-500">Done Kata</div>
                                <div className="mt-1 font-display font-bold text-xl text-emerald-700 font-mono tabular-nums">
                                  {producedKataVal > 0 ? formatKata(producedKataVal) : 'Pending'}
                                </div>
                                <div className="mt-0.5 text-[11px] font-mono text-stone-500">
                                  {producedKataVal > 0 ? `${order.producedKg} kg besan` : 'Not logged'}
                                </div>
                              </div>
                            </div>

                            {order.producedKg > 0 && order.targetKg > 0 && (
                              <div className="px-4 sm:px-5 pb-3 space-y-1.5">
                                <div className="h-1.5 w-full bg-[#EFEAF5] rounded-full overflow-hidden">
                                  <div
                                    style={{
                                      width: `${Math.min(100, Math.round((order.producedKg / order.targetKg) * 100))}%`,
                                    }}
                                    className={`h-full transition-all ${
                                      order.status === 'completed' ? 'bg-emerald-700' : 'bg-[#D97706]'
                                    }`}
                                  />
                                </div>
                                {renderVarianceLine(order.targetKg, order.producedKg)}
                              </div>
                            )}

                            {order.notes && (
                              <div className="px-4 sm:px-5 pb-3">
                                {renderRedNote(order.notes)}
                              </div>
                            )}

                            {order.rawMaterialsUsed.length > 0 && (
                              <div className="px-4 sm:px-5 pb-4 text-[11px] font-mono text-stone-500">
                                {t.production.usedPrefix}{' '}
                                {order.rawMaterialsUsed
                                  .map((u) => `${u.materialName} (${u.quantity}${u.unit})`)
                                  .join(', ')}
                              </div>
                            )}
                          </div>

                          <div className="px-4 sm:px-5 py-3 bg-[#FAF8FC] border-t border-[#ECE7F2] flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 flex-1">
                              {canEdit && order.status === 'assigned' && (
                                <button
                                  type="button"
                                  onClick={() => handleStart(order)}
                                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-[#DCD4E6] rounded-xl hover:bg-stone-50 whitespace-nowrap shrink-0"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                  {t.start}
                                </button>
                              )}
                              {canEdit && order.status !== 'completed' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openActionModal(order, 'update')}
                                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-[#DCD4E6] rounded-xl hover:bg-stone-50 whitespace-nowrap shrink-0"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    {t.update}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openActionModal(order, 'complete')}
                                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800 whitespace-nowrap shrink-0"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {t.complete}
                                  </button>
                                </>
                              )}
                              {order.status === 'completed' && (
                                <div className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5 py-2">
                                  <CheckCircle2 className="w-4 h-4" />
                                  {t.doneLabel}
                                </div>
                              )}
                            </div>
                            {permissions.productionDelete && (
                              <button
                                type="button"
                                onClick={() => handleSingleDelete(order.id)}
                                onBlur={() => setConfirmDeleteId(null)}
                                className={`min-h-[44px] px-2.5 flex items-center justify-center gap-1 rounded-xl shrink-0 text-xs font-semibold transition-colors ${
                                  isConfirming
                                    ? 'bg-red-700 text-white'
                                    : 'min-w-[44px] text-stone-400 hover:text-red-700 hover:bg-red-50'
                                }`}
                                title={isConfirming ? 'Tap again to delete' : 'Delete batch'}
                                aria-label="Delete batch"
                              >
                                <Trash2 className="w-4 h-4" />
                                {isConfirming && <span>Sure?</span>}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-[#E6DFEF] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6DFEF] bg-[#FAF8FC] text-xs font-medium text-stone-500">
                  <th className="py-3 px-4">Date &amp; Item</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3 text-right">Batch Kata</th>
                  <th className="py-3 px-3 text-right">Besan Used</th>
                  <th className="py-3 px-3 text-right">Done Kata</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE7F2] text-sm">
                {dateGroups.map((group, idx) => {
                  const expanded = isDateExpanded(group.dateKey, idx);
                  return (
                    <React.Fragment key={group.dateKey}>
                      <tr
                        onClick={() => toggleDateExpanded(group.dateKey, expanded)}
                        className="bg-[#FAF8FC] hover:bg-[#F3EEF9] cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 font-display font-bold text-stone-900">
                          <div className="flex items-center gap-2">
                            {expanded ? (
                              <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
                            )}
                            <Calendar className="w-3.5 h-3.5 text-[#2B0854] shrink-0" />
                            <span className="text-xs sm:text-sm">{group.label}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs font-mono font-semibold text-stone-800">
                          {group.items.length} {group.items.length === 1 ? 'entry' : 'entries'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-bold text-[#2B0854]">
                          {formatKata(group.totalTargetKata)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-stone-600">
                          {group.totalBesanKg} kg
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-bold text-emerald-700">
                          {formatKata(group.totalProducedKata)}
                        </td>
                        <td className="py-3 px-3 text-xs text-stone-600">
                          {group.completedCount}/{group.items.length} done
                        </td>
                        <td className="py-3 px-4 text-right text-xs font-semibold text-[#2B0854]">
                          {expanded ? 'Hide' : 'View'}
                        </td>
                      </tr>

                      {expanded &&
                        group.items.map(({ order, createdDate }) => {
                          const canEdit =
                            permissions.productionWrite &&
                            (isOwner || order.status !== 'completed');
                          const isConfirming = confirmDeleteId === order.id;
                          return (
                            <tr key={order.id} className="hover:bg-[#FAF8FC]">
                              <td className="py-3 pl-9 pr-4">
                                <div className="font-semibold text-stone-900">
                                  {order.productName}
                                </div>
                                <div className="text-[11px] font-mono text-stone-500">
                                  {formatEntryDateTime(createdDate)}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-xs text-stone-600">
                                {order.orderType === 'customer_order'
                                  ? `Order: ${order.customerName || 'Custom'}`
                                  : 'Regular'}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#2B0854]">
                                {formatBesanKata(order.targetKg)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-stone-600">
                                {order.producedKg > 0 ? order.producedKg : order.targetKg} kg
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                                {order.producedKg > 0 ? formatBesanKata(order.producedKg) : '—'}
                              </td>
                              <td className="py-3 px-3 text-xs font-semibold">
                                {order.status === 'completed' ? (
                                  <span className="text-emerald-700">Done</span>
                                ) : order.status === 'in_progress' ? (
                                  <span className="text-amber-700">Cooking</span>
                                ) : (
                                  <span className="text-stone-700">Assigned</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {canEdit && order.status === 'assigned' && (
                                    <button
                                      type="button"
                                      onClick={() => handleStart(order)}
                                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold border border-[#DCD4E6] rounded-lg hover:bg-[#FAF8FC]"
                                    >
                                      Start
                                    </button>
                                  )}
                                  {canEdit && order.status !== 'completed' && (
                                    <button
                                      type="button"
                                      onClick={() => openActionModal(order, 'complete')}
                                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800"
                                    >
                                      Complete
                                    </button>
                                  )}
                                  {permissions.productionDelete && (
                                    <button
                                      type="button"
                                      onClick={() => handleSingleDelete(order.id)}
                                      onBlur={() => setConfirmDeleteId(null)}
                                      className={`min-h-[38px] px-2.5 inline-flex items-center justify-center gap-1 rounded-lg text-xs font-semibold ${
                                        isConfirming
                                          ? 'bg-red-700 text-white'
                                          : 'min-w-[38px] text-stone-400 hover:text-red-700 hover:bg-red-50'
                                      }`}
                                      aria-label="Delete batch"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      {isConfirming && 'Sure?'}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Assign New Kata Batch */}
      <BottomSheetModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        maxWidthClass="max-w-md"
        title={isOwner ? 'Assign Production Batch (Kata)' : 'Add Production Task (Kata)'}
        subtitle={`1 Kato = ${KG_PER_KATA} kg besan · 0.5 Kato = 10 kg besan`}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700">Namkeen Item</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">
              Select Kata (1 Kato = 20 kg Besan)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {KATA_PRESETS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTargetKata(String(k))}
                  className={`min-h-[46px] px-2 py-2 rounded-xl border text-center transition-colors ${
                    Number(targetKata) === k
                      ? 'bg-[#2B0854] text-white border-[#2B0854]'
                      : 'bg-[#FAF8FC] text-stone-800 border-[#DCD4E6] hover:border-[#2B0854]'
                  }`}
                >
                  <div className="text-xs font-bold font-mono">{formatKata(k)}</div>
                  <div
                    className={`text-[10px] font-mono ${
                      Number(targetKata) === k ? 'text-[#F5D042]' : 'text-stone-500'
                    }`}
                  >
                    {kataToBesanKg(k)} kg besan
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">Custom Kata</label>
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setTargetKata(String(Math.max(0.5, Number(((Number(targetKata) || 1) - 0.5).toFixed(2)))))
                }
                className="min-h-[44px] min-w-[52px] px-3 text-xs font-mono font-bold bg-[#FAF8FC] border border-[#DCD4E6] rounded-xl text-stone-800"
              >
                -0.5
              </button>
              <input
                type="number"
                min="0.25"
                step="0.25"
                required
                value={targetKata}
                onChange={(e) => setTargetKata(e.target.value)}
                className="flex-1 min-h-[44px] px-3 py-2 text-center text-base font-mono font-bold border border-[#DCD4E6] rounded-xl"
              />
              <button
                type="button"
                onClick={() =>
                  setTargetKata(String(Number(((Number(targetKata) || 0) + 0.5).toFixed(2))))
                }
                className="min-h-[44px] min-w-[52px] px-3 text-xs font-mono font-bold bg-[#FAF8FC] border border-[#DCD4E6] rounded-xl text-stone-800"
              >
                +0.5
              </button>
            </div>
            <div className="mt-1.5 text-xs font-mono font-semibold text-[#2B0854]">
              = {formatKata(parsedTargetKata)} uses {kataToBesanKg(parsedTargetKata)} kg besan
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">Order Type</label>
            <select
              value={orderType}
              onChange={(e) => setOrderType(e.target.value as 'regular' | 'customer_order')}
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white"
            >
              <option value="regular">Regular Production</option>
              <option value="customer_order">Customer Ordered</option>
            </select>
          </div>

          {orderType === 'customer_order' && customers.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-stone-700">Select Customer</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white"
              >
                <option value="">-- Choose Customer --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-red-700">
              {t.production.instructions}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.production.instructionsPlaceholder}
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm bg-red-50/50 border border-red-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E6DFEF] rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700"
            >
              {saving ? 'Saving...' : 'Save Kata Batch'}
            </button>
          </div>
        </form>
      </BottomSheetModal>

      {/* Modal: Update or Complete Kata Batch with Flexible Output (±kg) */}
      <BottomSheetModal
        open={Boolean(actionOrder)}
        onClose={() => setActionOrder(null)}
        maxWidthClass="max-w-lg"
        title={
          actionOrder
            ? `${actionMode === 'complete' ? t.production.completeBatch : t.production.updateProgress} · ${actionOrder.productName}`
            : ''
        }
        subtitle={
          actionOrder
            ? `${t.production.batchSize}: ${formatBesanKata(actionOrder.targetKg)} (${actionOrder.targetKg} kg besan).`
            : ''
        }
      >
        {actionOrder && (
          <form onSubmit={handleActionSubmit} className="space-y-4">
            {actionOrder.notes && !isOwner && renderRedNote(actionOrder.notes)}

            <div>
              <label className="block text-xs font-medium text-stone-700">
                {t.production.actualOutputKg}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setProducedOutputKg(
                      String(Math.max(0, Number(((Number(producedOutputKg) || 0) - 1).toFixed(1)))),
                    )
                  }
                  className="min-h-[44px] min-w-[48px] px-2 text-xs font-mono font-bold bg-[#FAF8FC] border border-[#DCD4E6] rounded-xl text-stone-800"
                >
                  -1
                </button>
                <input
                  type="number"
                  min={actionMode === 'complete' ? '0.5' : '0'}
                  step="0.5"
                  required
                  value={producedOutputKg}
                  onChange={(e) => setProducedOutputKg(e.target.value)}
                  className="flex-1 min-h-[44px] px-3 py-2 text-center text-base font-mono font-bold border border-[#DCD4E6] rounded-xl"
                />
                <button
                  type="button"
                  onClick={() =>
                    setProducedOutputKg(
                      String(Number(((Number(producedOutputKg) || 0) + 1).toFixed(1))),
                    )
                  }
                  className="min-h-[44px] min-w-[48px] px-2 text-xs font-mono font-bold bg-[#FAF8FC] border border-[#DCD4E6] rounded-xl text-stone-800"
                >
                  +1
                </button>
                <button
                  type="button"
                  onClick={() => setProducedOutputKg(String(actionOrder.targetKg))}
                  className="min-h-[44px] px-3 text-xs font-semibold bg-amber-50 border border-amber-300 text-amber-900 rounded-xl whitespace-nowrap shrink-0"
                >
                  Full
                </button>
              </div>

              {/* Quick Less / More Output Adjustment Buttons (±3, ±5, ±7 kg) */}
              <div className="mt-2 grid grid-cols-6 gap-1.5">
                {[-7, -5, -3, +3, +5, +7].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() =>
                      setProducedOutputKg(
                        String(
                          Math.max(0, Number(((Number(producedOutputKg) || 0) + delta).toFixed(1))),
                        ),
                      )
                    }
                    className={`min-h-[38px] text-[11px] font-mono font-bold rounded-lg border transition-colors ${
                      delta < 0
                        ? 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
                        : 'bg-[#F5F0FA] border-[#DCD4E6] text-[#2B0854] hover:bg-[#EDE4F6]'
                    }`}
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#FAF8FC] border border-[#ECE7F2] rounded-xl px-3 py-2">
                {renderVarianceLine(actionOrder.targetKg, parsedOutputKg)}
                <span className="text-[11px] font-mono text-stone-500">
                  ≈ {formatKata(besanKgToKata(parsedOutputKg))}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-stone-500">
                {t.production.actualOutputHint}
              </p>
            </div>

            <div className="border-t border-[#ECE7F2] pt-3">
              <div className="text-xs font-semibold text-stone-700 mb-2">
                {t.production.rawMaterialsUsed}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {rawMaterials
                  .filter((rm) => rm.category !== 'packaging')
                  .map((rm) => (
                    <div
                      key={rm.id}
                      className="flex items-center justify-between gap-2 border border-[#E6DFEF] rounded-xl px-3 py-2 bg-[#FAF8FC]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-stone-800 truncate">{rm.name}</div>
                        <div className="text-[11px] text-stone-500 font-mono">
                          Avail: {rm.currentStock} {rm.unit}
                        </div>
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        placeholder="0"
                        value={usedItems[rm.id] || ''}
                        onChange={(e) =>
                          setUsedItems((prev) => ({ ...prev, [rm.id]: e.target.value }))
                        }
                        className="w-20 min-h-[40px] px-2 py-1 text-right text-xs font-mono bg-white border border-[#DCD4E6] rounded-lg"
                      />
                    </div>
                  ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-red-700">
                {actionMode === 'complete'
                  ? t.production.completionNote
                  : t.production.progressNote}
              </label>
              <input
                type="text"
                value={completeNotes}
                onChange={(e) => setCompleteNotes(e.target.value)}
                placeholder={t.optionalNote}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm bg-red-50/50 border border-red-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionOrder(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E6DFEF] rounded-xl"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className={`min-h-[44px] px-4 py-2 text-xs font-semibold text-white rounded-xl ${
                  actionMode === 'complete'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-[#2B0854] hover:bg-[#3A0E6E]'
                }`}
              >
                {saving
                  ? t.saving
                  : actionMode === 'complete'
                    ? t.production.markCompleted
                    : t.production.saveProgress}
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>
    </div>
  );
};
