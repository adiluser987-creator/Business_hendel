import React, { useMemo, useState } from 'react';
import {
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
  updateProductionOrderStatus,
} from '../lib/businessService';
import {
  Customer,
  PermissionMap,
  Product,
  ProductionOrder,
  RawMaterial,
  RawMaterialUsageItem,
  TimestampLike,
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
  const [filter, setFilter] = useState<'active' | 'completed' | 'all'>('active');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [selectedDateKey, setSelectedDateKey] = useState<string>('');
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [targetKg, setTargetKg] = useState('30');
  const [orderType, setOrderType] = useState<'regular' | 'customer_order'>('regular');
  const [customerId, setCustomerId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [actionOrder, setActionOrder] = useState<ProductionOrder | null>(null);
  const [actionMode, setActionMode] = useState<'update' | 'complete'>('complete');
  const [producedKg, setProducedKg] = useState('0');
  const [completeNotes, setCompleteNotes] = useState('');
  const [usedItems, setUsedItems] = useState<Record<string, string>>({});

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
        totalTargetKg: number;
        totalProducedKg: number;
        completedCount: number;
      }
    >();

    for (const order of visibleOrders) {
      const createdDate = parseTimestamp(order.createdAt);
      const dateKey = toLocalDateKey(createdDate);
      let group = map.get(dateKey);
      if (!group) {
        group = {
          dateKey,
          label: formatDateHeading(dateKey),
          items: [],
          totalTargetKg: 0,
          totalProducedKg: 0,
          completedCount: 0,
        };
        map.set(dateKey, group);
      }
      group.items.push({ order, createdDate });
      group.totalTargetKg = Number((group.totalTargetKg + order.targetKg).toFixed(2));
      group.totalProducedKg = Number((group.totalProducedKg + order.producedKg).toFixed(2));
      if (order.status === 'completed') group.completedCount += 1;
    }

    return Array.from(map.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [visibleOrders]);

  const totalTargetAll = useMemo(
    () => visibleOrders.reduce((s, o) => s + o.targetKg, 0),
    [visibleOrders],
  );
  const totalProducedAll = useMemo(
    () => visibleOrders.reduce((s, o) => s + o.producedKg, 0),
    [visibleOrders],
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
    setSaving(true);
    try {
      await createProductionOrder(bizId, uid, {
        productId: prod.id,
        productName: prod.name,
        targetKg: Number(targetKg) || 10,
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
    if (mode === 'complete') {
      setProducedKg(String(order.producedKg > 0 ? order.producedKg : order.targetKg));
    } else {
      setProducedKg(String(order.producedKg));
    }
    setCompleteNotes(order.notes);
    const initialMap: Record<string, string> = {};
    for (const u of order.rawMaterialsUsed) {
      initialMap[u.materialId] = String(u.quantity);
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

    const parsedKg =
      actionMode === 'complete'
        ? Number(producedKg) || actionOrder.targetKg
        : Math.max(0, Number(producedKg) || 0);

    setSaving(true);
    try {
      await updateProductionOrderStatus(bizId, uid, actionOrder, prod, rawMaterials, {
        status: actionMode === 'complete' ? 'completed' : 'in_progress',
        producedKg: parsedKg,
        rawMaterialsUsed,
        notes: completeNotes,
      });
      setActionOrder(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-[#EAE7DF] rounded-xl shrink-0">
            {(['active', 'completed', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab === 'active' ? 'Queue' : tab}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E5E1D8] rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors ${
                viewMode === 'cards' ? 'bg-[#181614] text-white' : 'text-stone-500 hover:text-stone-800'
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
                viewMode === 'table' ? 'bg-[#181614] text-white' : 'text-stone-500 hover:text-stone-800'
              }`}
              title="Table View"
              aria-label="Table view"
            >
              <Table2 className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 bg-white border border-[#E5E1D8] rounded-xl px-2.5 min-h-[42px]">
            <Calendar className="w-3.5 h-3.5 text-stone-500 shrink-0" />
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

        {permissions.productionWrite && (
          <button
            type="button"
            onClick={() => {
              setProductId(products[0]?.id || '');
              setTargetKg('30');
              setOrderType('regular');
              setCustomerId('');
              setNotes('');
              setCreateOpen(true);
            }}
            disabled={products.length === 0}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {isOwner ? 'Assign Production Batch' : 'Add Production Task'}
          </button>
        )}
      </div>

      {/* Date-Wise Summary Strip */}
      {visibleOrders.length > 0 && (
        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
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
              <span className="text-stone-500">Target: </span>
              <span className="font-mono tabular-nums font-bold text-stone-900">
                {totalTargetAll.toFixed(1)} kg
              </span>
            </div>
            <div>
              <span className="text-stone-500">Made: </span>
              <span className="font-mono tabular-nums font-bold text-emerald-700">
                {totalProducedAll.toFixed(1)} kg
              </span>
            </div>
          </div>

          {dateGroups.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAllDatesExpanded(true)}
                className="min-h-[34px] px-2.5 py-1 text-[11px] font-semibold border border-[#DCD8CE] rounded-lg text-stone-700 hover:bg-[#FAF9F6]"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={() => setAllDatesExpanded(false)}
                className="min-h-[34px] px-2.5 py-1 text-[11px] font-semibold border border-[#DCD8CE] rounded-lg text-stone-700 hover:bg-[#FAF9F6]"
              >
                Summary Only
              </button>
            </div>
          )}
        </div>
      )}

      {visibleOrders.length === 0 ? (
        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-10 text-center text-xs text-stone-500">
          {selectedDateKey
            ? `No production entries found for ${formatDateHeading(selectedDateKey)}.`
            : 'No production tasks in this queue.'}
        </div>
      ) : viewMode === 'cards' ? (
        <div className="space-y-4">
          {dateGroups.map((group, idx) => {
            const expanded = isDateExpanded(group.dateKey, idx);
            return (
              <div
                key={group.dateKey}
                className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden"
              >
                {/* One Row Date Summary Header */}
                <button
                  type="button"
                  onClick={() => toggleDateExpanded(group.dateKey, expanded)}
                  className="w-full min-h-[54px] px-4 sm:px-5 py-3 bg-[#FAF8F4] hover:bg-[#F4F0E8] transition-colors flex flex-wrap items-center justify-between gap-2 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
                    )}
                    <Calendar className="w-4 h-4 text-amber-700 shrink-0" />
                    <span className="text-xs sm:text-sm font-display font-bold text-stone-900 truncate">
                      {group.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 text-xs font-mono tabular-nums">
                    <span className="px-2.5 py-1 rounded-lg bg-[#181614] text-white text-[11px] font-semibold">
                      {group.items.length} {group.items.length === 1 ? 'entry' : 'entries'}
                    </span>
                    <span className="text-stone-700">
                      Target <strong className="text-stone-900">{group.totalTargetKg} kg</strong>
                    </span>
                    <span className="text-emerald-700">
                      Made <strong>{group.totalProducedKg} kg</strong>
                    </span>
                  </div>
                </button>

                {expanded && (
                  <div className="p-3.5 sm:p-5 border-t border-[#ECE9E1] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-[#FCFBF8]">
                    {group.items.map(({ order, createdDate }) => {
                      const canEdit =
                        permissions.productionWrite && (isOwner || order.status !== 'completed');
                      return (
                        <div
                          key={order.id}
                          className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_2px_8px_rgba(24,22,20,0.04)] hover:border-stone-300 transition-colors"
                        >
                          <div>
                            <div className="p-4 sm:p-5 bg-[#FAF8F4] border-b border-[#E7E4DC] flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-[11px] font-medium text-stone-500 truncate">
                                  {formatEntryDateTime(createdDate)} ·{' '}
                                  {order.orderType === 'customer_order'
                                    ? `Customer · ${order.customerName || 'Custom'}`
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
                                      : 'text-stone-700'
                                }`}
                              >
                                {order.status === 'completed'
                                  ? 'Completed'
                                  : order.status === 'in_progress'
                                    ? 'Cooking Now'
                                    : 'Assigned'}
                              </span>
                            </div>

                            <div className="px-4 sm:px-5 py-4 grid grid-cols-2 divide-x divide-[#ECE9E1] text-xs">
                              <div className="pr-3">
                                <div className="text-stone-500">Target Output</div>
                                <div className="mt-1 font-mono tabular-nums text-lg font-bold text-stone-900">
                                  {order.targetKg} kg
                                </div>
                              </div>
                              <div className="pl-3">
                                <div className="text-stone-500">Actual Made</div>
                                <div className="mt-1 font-mono tabular-nums text-lg font-bold text-emerald-700">
                                  {order.producedKg > 0 ? `${order.producedKg} kg` : 'Pending'}
                                </div>
                              </div>
                            </div>

                            {order.producedKg > 0 && order.targetKg > 0 && (
                              <div className="px-4 sm:px-5 pb-3">
                                <div className="h-1.5 w-full bg-[#EFECE4] rounded-full overflow-hidden">
                                  <div
                                    style={{
                                      width: `${Math.min(100, Math.round((order.producedKg / order.targetKg) * 100))}%`,
                                    }}
                                    className={`h-full transition-all ${
                                      order.status === 'completed' ? 'bg-emerald-700' : 'bg-[#D97706]'
                                    }`}
                                  />
                                </div>
                              </div>
                            )}

                            {order.notes && (
                              <p className="px-4 sm:px-5 pb-3 text-xs text-stone-600 leading-relaxed">
                                Note: {order.notes}
                              </p>
                            )}

                            {order.rawMaterialsUsed.length > 0 && (
                              <div className="px-4 sm:px-5 pb-4 text-[11px] font-mono text-stone-500">
                                Kacho Mall:{' '}
                                {order.rawMaterialsUsed
                                  .map((u) => `${u.materialName} (${u.quantity}${u.unit})`)
                                  .join(', ')}
                              </div>
                            )}
                          </div>

                          <div className="px-4 sm:px-5 py-3.5 bg-[#FAF9F6] border-t border-[#ECE9E1] flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 flex-1">
                              {canEdit && order.status === 'assigned' && (
                                <button
                                  type="button"
                                  onClick={() => handleStart(order)}
                                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-[#DCD8CE] rounded-xl hover:bg-stone-50 whitespace-nowrap shrink-0"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                  Start
                                </button>
                              )}
                              {canEdit && order.status !== 'completed' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openActionModal(order, 'update')}
                                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-[#DCD8CE] rounded-xl hover:bg-stone-50 whitespace-nowrap shrink-0"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Update
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openActionModal(order, 'complete')}
                                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800 whitespace-nowrap shrink-0"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Complete
                                  </button>
                                </>
                              )}
                            </div>
                            {permissions.productionDelete && (
                              <button
                                type="button"
                                onClick={() => deleteProductionOrder(bizId, order.id)}
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-red-700 rounded-xl hover:bg-red-50 shrink-0"
                                title="Delete batch"
                                aria-label="Delete batch"
                              >
                                <Trash2 className="w-4 h-4" />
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
        <div className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E4DC] bg-[#FAF9F6] text-xs font-medium text-stone-500">
                  <th className="py-3 px-4">Date &amp; Namkeen Item</th>
                  <th className="py-3 px-3">Order Type</th>
                  <th className="py-3 px-3 text-right">Target (kg)</th>
                  <th className="py-3 px-3 text-right">Produced (kg)</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Instructions</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1] text-sm">
                {dateGroups.map((group, idx) => {
                  const expanded = isDateExpanded(group.dateKey, idx);
                  return (
                    <React.Fragment key={group.dateKey}>
                      {/* One-Row Date Summary */}
                      <tr
                        onClick={() => toggleDateExpanded(group.dateKey, expanded)}
                        className="bg-[#FAF8F4] hover:bg-[#F4F0E8] cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 font-display font-bold text-stone-900">
                          <div className="flex items-center gap-2">
                            {expanded ? (
                              <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
                            )}
                            <Calendar className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span className="text-xs sm:text-sm">{group.label}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs font-mono font-semibold text-stone-800">
                          Total: {group.items.length}{' '}
                          {group.items.length === 1 ? 'entry' : 'entries'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-bold text-stone-900">
                          {group.totalTargetKg} kg
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-bold text-emerald-700">
                          {group.totalProducedKg} kg
                        </td>
                        <td className="py-3 px-3 text-xs text-stone-600" colSpan={2}>
                          {group.completedCount}/{group.items.length} completed
                        </td>
                        <td className="py-3 px-4 text-right text-xs font-semibold text-amber-700">
                          {expanded ? 'Hide' : 'View'}
                        </td>
                      </tr>

                      {/* Individual Date Entries */}
                      {expanded &&
                        group.items.map(({ order, createdDate }) => {
                          const canEdit =
                            permissions.productionWrite &&
                            (isOwner || order.status !== 'completed');
                          return (
                            <tr key={order.id} className="hover:bg-[#FAF9F6]">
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
                                  ? `Customer: ${order.customerName || 'Custom'}`
                                  : 'Regular Stock'}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                                {order.targetKg} kg
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-700">
                                {order.producedKg > 0 ? `${order.producedKg} kg` : '—'}
                              </td>
                              <td className="py-3 px-3 text-xs font-semibold">
                                {order.status === 'completed' ? (
                                  <span className="text-emerald-700">Completed</span>
                                ) : order.status === 'in_progress' ? (
                                  <span className="text-amber-700">In Progress</span>
                                ) : (
                                  <span className="text-stone-700">Assigned</span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-xs text-stone-600 max-w-xs">
                                {order.notes || '—'}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {canEdit && order.status === 'assigned' && (
                                    <button
                                      type="button"
                                      onClick={() => handleStart(order)}
                                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold border border-[#DCD8CE] rounded-lg hover:bg-[#FAF9F6]"
                                    >
                                      Start
                                    </button>
                                  )}
                                  {canEdit && order.status !== 'completed' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openActionModal(order, 'update')}
                                        className="min-h-[38px] px-3 py-1.5 text-xs font-semibold border border-[#DCD8CE] rounded-lg hover:bg-[#FAF9F6]"
                                      >
                                        Update
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openActionModal(order, 'complete')}
                                        className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800"
                                      >
                                        Complete
                                      </button>
                                    </>
                                  )}
                                  {permissions.productionDelete && (
                                    <button
                                      type="button"
                                      onClick={() => deleteProductionOrder(bizId, order.id)}
                                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-stone-400 hover:text-red-700 rounded-lg hover:bg-red-50"
                                      aria-label="Delete batch"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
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

      <BottomSheetModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        maxWidthClass="max-w-md"
        title={isOwner ? 'Assign Production Order' : 'Add Production Task'}
        subtitle="Set the namkeen item, batch target weight, and cooking instructions."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700">Namkeen Item</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {isOwner ? `${p.name} (Loose: ${p.looseStockKg} kg)` : p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">Target Weight (kg)</label>
              <input
                type="number"
                min="1"
                step="0.5"
                required
                value={targetKg}
                onChange={(e) => setTargetKg(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono font-bold border border-[#DCD8CE] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Order Source</label>
              <select
                value={orderType}
                onChange={(e) => setOrderType(e.target.value as 'regular' | 'customer_order')}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
              >
                <option value="regular">Regular Production</option>
                <option value="customer_order">Customer Ordered</option>
              </select>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {[10, 25, 30, 50, 100].map((kg) => (
              <button
                key={kg}
                type="button"
                onClick={() => setTargetKg(String(kg))}
                className={`min-h-[38px] px-3 py-1 text-xs font-mono font-semibold rounded-xl border transition-colors ${
                  Number(targetKg) === kg
                    ? 'bg-[#181614] text-white border-[#181614]'
                    : 'bg-[#FAF9F6] text-stone-700 border-[#DCD8CE]'
                }`}
              >
                {kg} kg
              </button>
            ))}
          </div>
          {orderType === 'customer_order' && customers.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-stone-700">Select Customer</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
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
            <label className="block text-xs font-medium text-stone-700">Batch Instructions</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Spice level, frying notes, priority..."
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
            />
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800"
            >
              {saving ? 'Saving...' : 'Save Production Task'}
            </button>
          </div>
        </form>
      </BottomSheetModal>

      <BottomSheetModal
        open={Boolean(actionOrder)}
        onClose={() => setActionOrder(null)}
        maxWidthClass="max-w-lg"
        title={
          actionOrder
            ? `${actionMode === 'complete' ? 'Complete Production' : 'Update Progress'} · ${actionOrder.productName}`
            : ''
        }
        subtitle={
          actionOrder
            ? `Target: ${actionOrder.targetKg} kg. ${
                actionMode === 'complete'
                  ? 'Completing adds produced weight to Loose Bulk Stock and deducts raw materials used.'
                  : 'Save partial kg made, kacho mall used so far, and notes without closing the batch.'
              }`
            : ''
        }
      >
        {actionOrder && (
          <form onSubmit={handleActionSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-700">
                {actionMode === 'complete'
                  ? 'Actual Produced Weight (kg)'
                  : 'Produced Weight So Far (kg)'}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setProducedKg(String(Math.max(0, (Number(producedKg) || 0) - 5)))
                  }
                  className="min-h-[44px] min-w-[52px] px-3 text-xs font-mono font-bold bg-[#FAF9F6] border border-[#DCD8CE] rounded-xl text-stone-800"
                >
                  -5
                </button>
                <input
                  type="number"
                  min={actionMode === 'complete' ? '0.5' : '0'}
                  step="0.5"
                  required
                  value={producedKg}
                  onChange={(e) => setProducedKg(e.target.value)}
                  className="flex-1 min-h-[44px] px-3 py-2 text-center text-base font-mono font-bold border border-[#DCD8CE] rounded-xl"
                />
                <button
                  type="button"
                  onClick={() =>
                    setProducedKg(String((Number(producedKg) || 0) + 5))
                  }
                  className="min-h-[44px] min-w-[52px] px-3 text-xs font-mono font-bold bg-[#FAF9F6] border border-[#DCD8CE] rounded-xl text-stone-800"
                >
                  +5
                </button>
                <button
                  type="button"
                  onClick={() => setProducedKg(String(actionOrder.targetKg))}
                  className="min-h-[44px] px-3 text-xs font-semibold bg-amber-50 border border-amber-300 text-amber-900 rounded-xl whitespace-nowrap shrink-0"
                >
                  Target
                </button>
              </div>
            </div>

            <div className="border-t border-[#ECE9E1] pt-3">
              <div className="text-xs font-semibold text-stone-700 mb-2">
                Raw Materials Used (Kacho Mall)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {rawMaterials
                  .filter((rm) => rm.category !== 'packaging')
                  .map((rm) => (
                    <div
                      key={rm.id}
                      className="flex items-center justify-between gap-2 border border-[#E7E4DC] rounded-xl px-3 py-2 bg-[#FAF9F6]"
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
                        className="w-20 min-h-[40px] px-2 py-1 text-right text-xs font-mono bg-white border border-[#DCD8CE] rounded-lg"
                      />
                    </div>
                  ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">
                {actionMode === 'complete' ? 'Completion Note' : 'Progress Note'}
              </label>
              <input
                type="text"
                value={completeNotes}
                onChange={(e) => setCompleteNotes(e.target.value)}
                placeholder="Optional note about batch..."
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionOrder(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className={`min-h-[44px] px-4 py-2 text-xs font-semibold text-white rounded-xl ${
                  actionMode === 'complete'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-[#181614] hover:bg-stone-800'
                }`}
              >
                {saving
                  ? 'Saving...'
                  : actionMode === 'complete'
                    ? 'Mark Batch Completed'
                    : 'Save Progress Update'}
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>
    </div>
  );
};
