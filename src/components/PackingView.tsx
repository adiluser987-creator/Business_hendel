import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  LayoutGrid,
  Palette,
  Play,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  createPackingOrder,
  deleteMasterPackType,
  deletePackingOrder,
  deletePackingOrdersBulk,
  saveMasterPackType,
  updatePackingOrderStatus,
} from '../lib/businessService';
import {
  MasterPackType,
  PackingOrder,
  PermissionMap,
  Product,
  TimestampLike,
} from '../types/business';
import { BottomSheetModal } from './BottomSheetModal';
import { MASTER_PACK_COLOR_SWATCHES, PackVisual } from './PackVisual';

interface PackingViewProps {
  bizId: string;
  uid: string;
  isOwner: boolean;
  permissions: PermissionMap;
  products: Product[];
  orders: PackingOrder[];
  packTypes: MasterPackType[];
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

export const PackingView: React.FC<PackingViewProps> = ({
  bizId,
  uid,
  isOwner,
  permissions,
  products,
  orders,
  packTypes,
}) => {
  const [filter, setFilter] = useState<'active' | 'completed' | 'all'>('active');
  const [packFilterId, setPackFilterId] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [selectedDateKey, setSelectedDateKey] = useState<string>('');
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  // Completed orders start SMALL/compact; clicking expands them into big cards
  const [expandedCompletedIds, setExpandedCompletedIds] = useState<Record<string, boolean>>({});

  // Master Packet Manager modal
  const [masterOpen, setMasterOpen] = useState(false);
  const [newPackName, setNewPackName] = useState('');
  const [newPackColor, setNewPackColor] = useState(MASTER_PACK_COLOR_SWATCHES[0].hex);
  const [masterSaving, setMasterSaving] = useState(false);
  const [masterError, setMasterError] = useState('');
  const [confirmDeletePackId, setConfirmDeletePackId] = useState<string | null>(null);

  // Create Packing Task modal
  const [createOpen, setCreateOpen] = useState(false);
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [selectedPackTypeId, setSelectedPackTypeId] = useState(packTypes[0]?.id || '');
  const [packSizeKg, setPackSizeKg] = useState<0.5 | 1>(0.5);
  const [targetPackets, setTargetPackets] = useState('40');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Complete / Update modal
  const [actionOrder, setActionOrder] = useState<PackingOrder | null>(null);
  const [actionMode, setActionMode] = useState<'update' | 'complete'>('complete');
  const [packedPackets, setPackedPackets] = useState('0');
  const [completeNotes, setCompleteNotes] = useState('');

  // Delete confirms (inline, never window.confirm)
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [confirmClearCompleted, setConfirmClearCompleted] = useState(false);
  const [clearing, setClearing] = useState(false);

  const resolveOrderPack = (order: PackingOrder): { name: string; color: string; id?: string } => {
    const labelName = order.customBrandName?.trim();
    if (order.packTypeId) {
      const byId = packTypes.find((pt) => pt.id === order.packTypeId);
      if (byId) return { name: byId.name, color: byId.color, id: byId.id };
    }
    if (labelName) {
      const byName = packTypes.find((pt) => pt.name.toLowerCase() === labelName.toLowerCase());
      if (byName) return { name: byName.name, color: byName.color, id: byName.id };
      return { name: labelName, color: order.packColor || '#475569' };
    }
    return {
      name:
        order.brandType === 'plain'
          ? 'Plain Pack'
          : order.brandType === 'named'
            ? 'Named Pack'
            : 'Other Pack',
      color:
        order.brandType === 'plain'
          ? '#64748B'
          : order.brandType === 'named'
            ? '#D97706'
            : '#2B0854',
    };
  };

  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === 'completed'),
    [orders],
  );
  const activeQueue = useMemo(
    () => orders.filter((o) => o.status !== 'completed'),
    [orders],
  );
  const active05Packets = activeQueue
    .filter((o) => o.packSizeKg === 0.5)
    .reduce((sum, o) => sum + o.targetPackets, 0);
  const active1Packets = activeQueue
    .filter((o) => o.packSizeKg === 1)
    .reduce((sum, o) => sum + o.targetPackets, 0);
  const activeLooseNeeded = activeQueue.reduce((sum, o) => sum + o.totalKgRequired, 0);

  const visibleOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filter === 'active' && o.status === 'completed') return false;
      if (filter === 'completed' && o.status !== 'completed') return false;
      if (packFilterId !== 'all') {
        const resolved = resolveOrderPack(o);
        const selectedPt = packTypes.find((pt) => pt.id === packFilterId);
        if (!selectedPt) return false;
        if (resolved.id !== selectedPt.id && resolved.name.toLowerCase() !== selectedPt.name.toLowerCase()) {
          return false;
        }
      }
      if (selectedDateKey) {
        const key = toLocalDateKey(parseTimestamp(o.createdAt));
        if (key !== selectedDateKey) return false;
      }
      return true;
    });
  }, [orders, filter, packFilterId, selectedDateKey, packTypes]);

  const dateGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        dateKey: string;
        label: string;
        items: Array<{ order: PackingOrder; createdDate: Date }>;
        totalTargetPkts: number;
        totalPackedPkts: number;
        totalKg: number;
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
          totalTargetPkts: 0,
          totalPackedPkts: 0,
          totalKg: 0,
          completedCount: 0,
        };
        map.set(dateKey, group);
      }
      group.items.push({ order, createdDate });
      group.totalTargetPkts += order.targetPackets;
      group.totalPackedPkts += order.packedPackets;
      group.totalKg = Number((group.totalKg + order.totalKgRequired).toFixed(1));
      if (order.status === 'completed') group.completedCount += 1;
    }

    return Array.from(map.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [visibleOrders]);

  const isDateExpanded = (dateKey: string, idx: number) => {
    if (dateKey in collapsedDates) return !collapsedDates[dateKey];
    return idx === 0;
  };

  const toggleDateExpanded = (dateKey: string, currentlyExpanded: boolean) => {
    setCollapsedDates((prev) => ({ ...prev, [dateKey]: currentlyExpanded }));
  };

  const setAllDatesExpanded = (expand: boolean) => {
    const next: Record<string, boolean> = {};
    for (const g of dateGroups) next[g.dateKey] = !expand;
    setCollapsedDates(next);
  };

  const handleAddMasterPack = async (e: React.FormEvent) => {
    e.preventDefault();
    setMasterError('');
    if (!newPackName.trim()) {
      setMasterError('Enter a packet name.');
      return;
    }
    setMasterSaving(true);
    try {
      const saved = await saveMasterPackType(bizId, {
        name: newPackName.trim(),
        color: newPackColor,
      });
      setNewPackName('');
      if (!selectedPackTypeId) setSelectedPackTypeId(saved.id);
    } catch (err) {
      setMasterError(err instanceof Error ? err.message : 'Could not save packet.');
    } finally {
      setMasterSaving(false);
    }
  };

  const handleDeleteMasterPack = async (ptId: string) => {
    if (confirmDeletePackId !== ptId) {
      setConfirmDeletePackId(ptId);
      return;
    }
    await deleteMasterPackType(bizId, ptId);
    if (packFilterId === ptId) setPackFilterId('all');
    if (selectedPackTypeId === ptId) {
      setSelectedPackTypeId(packTypes.find((p) => p.id !== ptId)?.id || '');
    }
    setConfirmDeletePackId(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === (productId || products[0]?.id));
    if (!prod) return;
    const chosenPack = packTypes.find((pt) => pt.id === (selectedPackTypeId || packTypes[0]?.id));
    if (!chosenPack) {
      setMasterOpen(true);
      return;
    }
    setSaving(true);
    try {
      await createPackingOrder(bizId, uid, {
        productId: prod.id,
        productName: prod.name,
        brandType: 'named',
        customBrandName: chosenPack.name,
        packSizeKg,
        targetPackets: Math.max(1, Number(targetPackets) || 10),
        notes,
      });
      setCreateOpen(false);
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const handleStart = async (order: PackingOrder) => {
    const prod = products.find((p) => p.id === order.productId);
    await updatePackingOrderStatus(
      bizId,
      uid,
      order,
      prod,
      {
        status: 'in_progress',
        packedPackets: order.packedPackets,
        notes: order.notes,
      },
      packTypes,
    );
  };

  const openActionModal = (order: PackingOrder, mode: 'update' | 'complete') => {
    setActionOrder(order);
    setActionMode(mode);
    setPackedPackets(
      mode === 'complete'
        ? String(order.packedPackets > 0 ? order.packedPackets : order.targetPackets)
        : String(order.packedPackets),
    );
    setCompleteNotes(order.notes);
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionOrder) return;
    const prod = products.find((p) => p.id === actionOrder.productId);
    const parsedPackets =
      actionMode === 'complete'
        ? Number(packedPackets) || actionOrder.targetPackets
        : Math.max(0, Math.round(Number(packedPackets) || 0));
    setSaving(true);
    try {
      await updatePackingOrderStatus(
        bizId,
        uid,
        actionOrder,
        prod,
        {
          status: actionMode === 'complete' ? 'completed' : 'in_progress',
          packedPackets: parsedPackets,
          notes: completeNotes,
        },
        packTypes,
      );
      setActionOrder(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSingleDeleteOrder = async (orderId: string) => {
    if (confirmDeleteOrderId !== orderId) {
      setConfirmDeleteOrderId(orderId);
      return;
    }
    await deletePackingOrder(bizId, orderId);
    setConfirmDeleteOrderId(null);
  };

  const handleClearCompleted = async () => {
    if (completedOrders.length === 0) return;
    setClearing(true);
    try {
      await deletePackingOrdersBulk(
        bizId,
        completedOrders.map((o) => o.id),
      );
      setConfirmClearCompleted(false);
    } finally {
      setClearing(false);
    }
  };

  const selectedModalProduct = products.find((p) => p.id === (productId || products[0]?.id));
  const selectedModalPack =
    packTypes.find((pt) => pt.id === (selectedPackTypeId || packTypes[0]?.id)) || null;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Packing Command Header */}
      <div className="bg-gradient-to-br from-[#2B0854] via-[#220644] to-[#16032E] text-white rounded-2xl p-4 sm:p-6 grid grid-cols-2 md:grid-cols-4 gap-4 items-center shadow-[0_8px_24px_rgba(37,8,71,0.14)]">
        <div className="col-span-2">
          <div className="text-xs font-medium text-[#F5D042]">
            Master Packet System · 0.5 kg &amp; 1 kg
          </div>
          <h2 className="mt-1 text-lg sm:text-2xl font-display font-bold text-white">
            Packing Board &amp; Date Tracker
          </h2>
          <p className="mt-1 text-xs text-purple-100/80 leading-relaxed">
            Create your own packet names and colors in Packet Master. Completed cards stay compact — tap any done card to expand details.
          </p>
        </div>

        <div className="border-t border-white/10 pt-3 md:border-t-0 md:pt-0 md:border-l md:pl-5">
          <div className="text-xs text-purple-200/75">Packets Waiting</div>
          <div className="mt-1 text-xl sm:text-2xl font-display font-bold font-mono tabular-nums text-white">
            {active05Packets + active1Packets} pkts
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#F5D042]">
            {active05Packets} × 0.5kg · {active1Packets} × 1kg
          </div>
        </div>

        <div className="border-t border-white/10 pt-3 md:border-t-0 md:pt-0 md:border-l md:pl-5">
          <div className="text-xs text-purple-200/75">Loose Needed</div>
          <div className="mt-1 text-xl sm:text-2xl font-display font-bold font-mono tabular-nums text-white">
            {activeLooseNeeded.toFixed(1)} kg
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-purple-200/80">
            {packTypes.length} packet type{packTypes.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Empty Master Packet Callout */}
      {packTypes.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-950 leading-relaxed">
            <strong>No packet types added yet.</strong> Add your custom packet names &amp; colors (e.g., Red Special, Classic Gold, Party Green) so you can assign 0.5 kg and 1 kg packing tasks cleanly.
          </div>
          {(isOwner || permissions.packingWrite) && (
            <button
              type="button"
              onClick={() => setMasterOpen(true)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2"
            >
              <Palette className="w-4 h-4 text-[#F5D042]" />
              Add First Packet
            </button>
          )}
        </div>
      )}

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-[#EDE8F4] rounded-xl shrink-0">
            {(['active', 'completed', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab
                    ? 'bg-white text-[#2B0854] shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab === 'active' ? 'Queue' : tab}
              </button>
            ))}
          </div>

          {packTypes.length > 0 && (
            <select
              value={packFilterId}
              onChange={(e) => setPackFilterId(e.target.value)}
              aria-label="Filter by packet type"
              className="min-h-[42px] px-3 py-1.5 text-xs font-semibold bg-white border border-[#E6DFEF] rounded-xl text-stone-800"
            >
              <option value="all">All Packets</option>
              {packTypes.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.name}
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E6DFEF] rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors ${
                viewMode === 'cards' ? 'bg-[#2B0854] text-white' : 'text-stone-500 hover:text-stone-800'
              }`}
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
          {permissions.packingDelete && completedOrders.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearCompleted(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-xl hover:bg-red-50 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Old ({completedOrders.length})
            </button>
          )}

          {(isOwner || permissions.packingWrite) && (
            <button
              type="button"
              onClick={() => setMasterOpen(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#2B0854] bg-white border border-[#DCD4E6] rounded-xl hover:bg-[#FAF8FC] whitespace-nowrap shrink-0"
            >
              <Palette className="w-4 h-4 text-amber-600" />
              Packet Master ({packTypes.length})
            </button>
          )}

          {permissions.packingWrite && (
            <button
              type="button"
              onClick={() => {
                if (packTypes.length === 0) {
                  setMasterOpen(true);
                  return;
                }
                setProductId(products[0]?.id || '');
                setSelectedPackTypeId(packTypes[0]?.id || '');
                setPackSizeKg(0.5);
                setTargetPackets('40');
                setNotes('');
                setCreateOpen(true);
              }}
              disabled={products.length === 0}
              className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Assign Packing
            </button>
          )}
        </div>
      </div>

      {/* Inline Clear Completed Confirmation */}
      {confirmClearCompleted && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-red-900">
            <strong>Remove all {completedOrders.length} completed packing entries?</strong> Product packet inventory counts stay safe.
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
              {clearing ? 'Deleting...' : 'Confirm Clear'}
            </button>
          </div>
        </div>
      )}

      {/* Date Summary Strip */}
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
              <span className="text-stone-500">Packets: </span>
              <span className="font-mono tabular-nums font-bold text-[#2B0854]">
                {visibleOrders.reduce((s, o) => s + o.targetPackets, 0)} pkts
              </span>
            </div>
            <div>
              <span className="text-stone-500">Done: </span>
              <span className="font-mono tabular-nums font-bold text-emerald-700">
                {visibleOrders.reduce((s, o) => s + o.packedPackets, 0)} pkts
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
            ? `No packing entries found for ${formatDateHeading(selectedDateKey)}.`
            : 'No packing tasks match this filter.'}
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
                {/* One-Row Date Tracking Header */}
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
                    <span>{group.totalTargetPkts} pkts</span>
                    <span aria-hidden="true" className="text-stone-300">·</span>
                    <span className="text-emerald-700 font-bold">
                      {group.completedCount}/{group.items.length} done
                    </span>
                  </div>
                </button>

                {expanded && (
                  <div className="p-3.5 sm:p-5 border-t border-[#ECE7F2] space-y-3 bg-[#FDFCFE]">
                    {/* Active / Pending Tasks — Full Big Visual Cards */}
                    {group.items.some(({ order }) => order.status !== 'completed') && (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {group.items
                          .filter(({ order }) => order.status !== 'completed')
                          .map(({ order, createdDate }) => {
                            const prod = products.find((p) => p.id === order.productId);
                            const packInfo = resolveOrderPack(order);
                            const isShortLoose = prod
                              ? prod.looseStockKg < order.totalKgRequired
                              : false;
                            const isConfirming = confirmDeleteOrderId === order.id;

                            return (
                              <div
                                key={order.id}
                                className="bg-white border border-[#E6DFEF] rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_2px_8px_rgba(37,8,71,0.04)] hover:border-[#C9B9DE] transition-colors"
                              >
                                <div>
                                  <div className="p-4 sm:p-5 flex items-center gap-3.5 bg-[#FAF8FC] border-b border-[#ECE7F2]">
                                    <PackVisual
                                      color={packInfo.color}
                                      packName={packInfo.name}
                                      packSizeKg={order.packSizeKg}
                                      productName={order.productName}
                                      size="lg"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="text-[11px] font-medium text-stone-500 truncate">
                                        {formatEntryDateTime(createdDate)} ·{' '}
                                        {order.status === 'in_progress' ? 'Packing Now' : 'Assigned'}
                                      </div>
                                      <h3 className="mt-1 text-xl font-display font-bold text-stone-900 truncate">
                                        {order.productName}
                                      </h3>
                                      <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                                        <span
                                          className="w-2.5 h-2.5 rounded-full shrink-0"
                                          style={{ backgroundColor: packInfo.color }}
                                        />
                                        <span className="truncate">{packInfo.name}</span>
                                        <span aria-hidden="true" className="text-stone-300">·</span>
                                        <span className="font-mono text-[#2B0854] font-bold">
                                          {order.packSizeKg} kg
                                        </span>
                                      </div>
                                      <div className="mt-1 text-sm font-semibold text-stone-800">
                                        Pack{' '}
                                        <span className="font-mono tabular-nums text-lg font-bold text-amber-700">
                                          {order.targetPackets} pkts
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  <div
                                    className={`px-4 sm:px-5 py-3.5 grid ${
                                      isOwner ? 'grid-cols-3' : 'grid-cols-2'
                                    } divide-x divide-[#ECE7F2] text-xs`}
                                  >
                                    <div className="pr-3">
                                      <div className="text-stone-500">Weight</div>
                                      <div className="mt-1 font-mono tabular-nums text-sm font-bold text-stone-900">
                                        {order.totalKgRequired} kg
                                      </div>
                                    </div>
                                    {isOwner && (
                                      <div className="px-3">
                                        <div className="text-stone-500">Loose Ready</div>
                                        <div
                                          className={`mt-1 font-mono tabular-nums text-sm font-bold ${
                                            isShortLoose ? 'text-red-700' : 'text-emerald-700'
                                          }`}
                                        >
                                          {prod ? `${prod.looseStockKg.toFixed(1)} kg` : '—'}
                                        </div>
                                      </div>
                                    )}
                                    <div className="pl-3">
                                      <div className="text-stone-500">Done</div>
                                      <div className="mt-1 font-mono tabular-nums text-sm font-bold text-stone-900">
                                        {order.packedPackets} pkts
                                      </div>
                                    </div>
                                  </div>

                                  {isOwner && isShortLoose && (
                                    <div className="mx-4 sm:mx-5 mb-3 flex items-center gap-2 text-xs text-red-700 font-medium">
                                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                      <span>
                                        Short by {(order.totalKgRequired - (prod?.looseStockKg || 0)).toFixed(1)} kg loose
                                      </span>
                                    </div>
                                  )}

                                  {order.notes && (
                                    <p className="px-4 sm:px-5 pb-3 text-xs text-stone-600 leading-relaxed">
                                      Note: {order.notes}
                                    </p>
                                  )}
                                </div>

                                <div className="px-4 sm:px-5 py-3 bg-[#FAF8FC] border-t border-[#ECE7F2] flex items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2 flex-1">
                                    {permissions.packingWrite && order.status === 'assigned' && (
                                      <button
                                        type="button"
                                        onClick={() => handleStart(order)}
                                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-[#DCD4E6] rounded-xl hover:bg-stone-50 whitespace-nowrap shrink-0"
                                      >
                                        <Play className="w-3.5 h-3.5" />
                                        Start
                                      </button>
                                    )}
                                    {permissions.packingWrite && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => openActionModal(order, 'update')}
                                          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-[#DCD4E6] rounded-xl hover:bg-stone-50 whitespace-nowrap shrink-0"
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
                                  {permissions.packingDelete && (
                                    <button
                                      type="button"
                                      onClick={() => handleSingleDeleteOrder(order.id)}
                                      onBlur={() => setConfirmDeleteOrderId(null)}
                                      className={`min-h-[44px] px-2.5 flex items-center justify-center gap-1 rounded-xl shrink-0 text-xs font-semibold ${
                                        isConfirming
                                          ? 'bg-red-700 text-white'
                                          : 'min-w-[44px] text-stone-400 hover:text-red-700 hover:bg-red-50'
                                      }`}
                                      aria-label="Delete packing task"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                      {isConfirming && 'Sure?'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}

                    {/* Completed Tasks — Compact/Small by default, Click to Expand BIG */}
                    {group.items.some(({ order }) => order.status === 'completed') && (
                      <div className="space-y-2">
                        {group.items
                          .filter(({ order }) => order.status === 'completed')
                          .map(({ order, createdDate }) => {
                            const packInfo = resolveOrderPack(order);
                            const isBig = Boolean(expandedCompletedIds[order.id]);
                            const isConfirming = confirmDeleteOrderId === order.id;

                            if (!isBig) {
                              // Compact Small Done Card
                              return (
                                <button
                                  key={order.id}
                                  type="button"
                                  onClick={() =>
                                    setExpandedCompletedIds((prev) => ({
                                      ...prev,
                                      [order.id]: true,
                                    }))
                                  }
                                  className="w-full min-h-[56px] px-3.5 py-2.5 bg-white hover:bg-[#FAF8FC] border border-[#E6DFEF] rounded-xl flex items-center justify-between gap-3 text-left transition-colors"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span
                                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/10"
                                      style={{ backgroundColor: packInfo.color }}
                                    />
                                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                                    <span className="text-sm font-semibold text-stone-900 truncate">
                                      {order.productName}
                                    </span>
                                    <span className="hidden sm:inline text-xs text-stone-500 truncate">
                                      · {packInfo.name} · {order.packSizeKg} kg
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-3 shrink-0">
                                    <span className="text-xs font-mono tabular-nums font-bold text-emerald-700">
                                      {order.packedPackets} pkts
                                    </span>
                                    <span className="text-[11px] font-medium text-stone-400 hidden sm:inline">
                                      Tap to expand
                                    </span>
                                    <ChevronRight className="w-4 h-4 text-stone-400" />
                                  </div>
                                </button>
                              );
                            }

                            // Expanded BIG Completed Card
                            return (
                              <div
                                key={order.id}
                                className="bg-white border border-[#C9B9DE] rounded-2xl overflow-hidden shadow-[0_6px_18px_rgba(37,8,71,0.08)]"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCompletedIds((prev) => ({
                                      ...prev,
                                      [order.id]: false,
                                    }))
                                  }
                                  className="w-full p-4 sm:p-5 flex items-center justify-between gap-4 bg-[#FAF8FC] hover:bg-[#F3EEF9] text-left border-b border-[#ECE7F2] transition-colors"
                                >
                                  <div className="flex items-center gap-4 min-w-0">
                                    <PackVisual
                                      color={packInfo.color}
                                      packName={packInfo.name}
                                      packSizeKg={order.packSizeKg}
                                      productName={order.productName}
                                      size="lg"
                                    />
                                    <div className="min-w-0">
                                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                                        <CheckCircle2 className="w-4 h-4" />
                                        Completed · {formatEntryDateTime(createdDate)}
                                      </div>
                                      <h3 className="mt-1 text-xl sm:text-2xl font-display font-bold text-stone-900 truncate">
                                        {order.productName}
                                      </h3>
                                      <div className="mt-1 flex items-center gap-2 text-sm text-stone-700 font-medium">
                                        <span
                                          className="w-3 h-3 rounded-full shrink-0"
                                          style={{ backgroundColor: packInfo.color }}
                                        />
                                        <span>{packInfo.name}</span>
                                        <span className="text-stone-300">·</span>
                                        <span className="font-mono font-bold text-[#2B0854]">
                                          {order.packSizeKg} kg pouch
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                  <ChevronDown className="w-5 h-5 text-stone-500 shrink-0" />
                                </button>

                                <div className="p-4 sm:p-5 grid grid-cols-3 divide-x divide-[#ECE7F2] text-xs">
                                  <div className="pr-3">
                                    <div className="text-stone-500">Target</div>
                                    <div className="mt-1 text-base font-mono tabular-nums font-bold text-stone-900">
                                      {order.targetPackets} pkts
                                    </div>
                                  </div>
                                  <div className="px-3">
                                    <div className="text-stone-500">Packed Done</div>
                                    <div className="mt-1 text-base font-mono tabular-nums font-bold text-emerald-700">
                                      {order.packedPackets} pkts
                                    </div>
                                  </div>
                                  <div className="pl-3">
                                    <div className="text-stone-500">Total Weight</div>
                                    <div className="mt-1 text-base font-mono tabular-nums font-bold text-[#2B0854]">
                                      {(order.packedPackets * order.packSizeKg).toFixed(1)} kg
                                    </div>
                                  </div>
                                </div>

                                {(order.notes || permissions.packingDelete) && (
                                  <div className="px-4 sm:px-5 py-3 bg-[#FAF8FC] border-t border-[#ECE7F2] flex items-center justify-between gap-3">
                                    <span className="text-xs text-stone-600 truncate">
                                      {order.notes ? `Note: ${order.notes}` : 'Tap header above to make small again.'}
                                    </span>
                                    {permissions.packingDelete && (
                                      <button
                                        type="button"
                                        onClick={() => handleSingleDeleteOrder(order.id)}
                                        onBlur={() => setConfirmDeleteOrderId(null)}
                                        className={`min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold shrink-0 ${
                                          isConfirming
                                            ? 'bg-red-700 text-white'
                                            : 'text-red-700 bg-white border border-red-200 hover:bg-red-50'
                                        }`}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        {isConfirming ? 'Confirm Delete' : 'Delete'}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    )}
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
                  <th className="py-3 px-3">Packet</th>
                  <th className="py-3 px-3 text-right">Size</th>
                  <th className="py-3 px-3 text-right">Target</th>
                  <th className="py-3 px-3 text-right">Packed</th>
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
                        className="bg-[#FAF8FC] hover:bg-[#F3EEF9] cursor-pointer"
                      >
                        <td className="py-3 px-4 font-display font-bold text-stone-900">
                          <div className="flex items-center gap-2">
                            {expanded ? (
                              <ChevronDown className="w-4 h-4 text-stone-500" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-stone-500" />
                            )}
                            <span className="text-xs sm:text-sm">{group.label}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs font-mono font-semibold text-[#2B0854]">
                          {group.items.length} entries
                        </td>
                        <td className="py-3 px-3 text-right text-xs font-mono text-stone-500">
                          {group.totalKg} kg
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-bold">
                          {group.totalTargetPkts}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-bold text-emerald-700">
                          {group.totalPackedPkts}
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
                          const packInfo = resolveOrderPack(order);
                          const isConfirming = confirmDeleteOrderId === order.id;
                          return (
                            <tr key={order.id} className="hover:bg-[#FAF8FC]">
                              <td className="py-3 pl-9 pr-4">
                                <div className="font-semibold text-stone-900">{order.productName}</div>
                                <div className="text-[11px] font-mono text-stone-500">
                                  {formatEntryDateTime(createdDate)}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-medium text-stone-800">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: packInfo.color }}
                                  />
                                  {packInfo.name}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right font-mono text-xs">{order.packSizeKg} kg</td>
                              <td className="py-3 px-3 text-right font-mono font-semibold">{order.targetPackets}</td>
                              <td className="py-3 px-3 text-right font-mono text-emerald-700 font-semibold">
                                {order.packedPackets > 0 ? order.packedPackets : '—'}
                              </td>
                              <td className="py-3 px-3 text-xs font-semibold">
                                {order.status === 'completed' ? (
                                  <span className="text-emerald-700">Done</span>
                                ) : order.status === 'in_progress' ? (
                                  <span className="text-amber-700">Packing</span>
                                ) : (
                                  <span className="text-stone-700">Assigned</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {permissions.packingWrite && order.status !== 'completed' && (
                                    <button
                                      type="button"
                                      onClick={() => openActionModal(order, 'complete')}
                                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800"
                                    >
                                      Complete
                                    </button>
                                  )}
                                  {permissions.packingDelete && (
                                    <button
                                      type="button"
                                      onClick={() => handleSingleDeleteOrder(order.id)}
                                      onBlur={() => setConfirmDeleteOrderId(null)}
                                      className={`min-h-[38px] px-2.5 inline-flex items-center justify-center gap-1 rounded-lg text-xs font-semibold ${
                                        isConfirming
                                          ? 'bg-red-700 text-white'
                                          : 'min-w-[38px] text-stone-400 hover:text-red-700 hover:bg-red-50'
                                      }`}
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

      {/* Modal: Packet Master (Add / Delete Packet Name + Color) */}
      <BottomSheetModal
        open={masterOpen}
        onClose={() => setMasterOpen(false)}
        maxWidthClass="max-w-lg"
        title="Packet Master"
        subtitle="Add your packet names with colors. Sizes 0.5 kg and 1 kg are available automatically for every packet."
      >
        <div className="space-y-5">
          <form onSubmit={handleAddMasterPack} className="space-y-3.5 p-4 bg-[#FAF8FC] border border-[#E6DFEF] rounded-2xl">
            <div className="flex items-center gap-3.5">
              <PackVisual
                color={newPackColor}
                packName={newPackName || 'PACK'}
                packSizeKg={0.5}
                productName="Sev"
                size="sm"
              />
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-medium text-stone-700">Packet Name</label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={newPackName}
                  onChange={(e) => setNewPackName(e.target.value)}
                  placeholder="e.g., Red Special, MS Gold, Plain"
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#DCD4E6] rounded-xl"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-stone-700">Choose Pouch Color</label>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-600 cursor-pointer">
                  <span>Custom:</span>
                  <input
                    type="color"
                    value={newPackColor}
                    onChange={(e) => setNewPackColor(e.target.value)}
                    className="w-6 h-6 rounded border border-stone-300 cursor-pointer"
                  />
                </label>
              </div>
              <div className="grid grid-cols-6 gap-2">
                {MASTER_PACK_COLOR_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => setNewPackColor(sw.hex)}
                    title={sw.name}
                    aria-label={sw.name}
                    className={`h-9 rounded-xl border-2 transition-transform ${
                      newPackColor.toLowerCase() === sw.hex.toLowerCase()
                        ? 'border-stone-900 scale-105 shadow-xs'
                        : 'border-white shadow-xs'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>

            {masterError && <div className="text-xs text-red-700">{masterError}</div>}

            <button
              type="submit"
              disabled={masterSaving || !newPackName.trim()}
              className="w-full min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] disabled:opacity-50"
            >
              {masterSaving ? 'Saving...' : 'Add Packet Type'}
            </button>
          </form>

          <div>
            <div className="text-xs font-semibold text-stone-700 mb-2">
              Saved Packet Types ({packTypes.length})
            </div>
            {packTypes.length === 0 ? (
              <p className="text-xs text-stone-500 py-4 text-center border border-dashed border-[#DCD4E6] rounded-xl">
                No packets created yet. Add your first packet above.
              </p>
            ) : (
              <div className="divide-y divide-[#ECE7F2] border border-[#E6DFEF] rounded-xl">
                {packTypes.map((pt) => {
                  const isConfirming = confirmDeletePackId === pt.id;
                  return (
                    <div
                      key={pt.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PackVisual
                          color={pt.color}
                          packName={pt.name}
                          packSizeKg={1}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-stone-900 truncate">
                            {pt.name}
                          </div>
                          <div className="text-[11px] font-mono text-stone-500">
                            0.5 kg &amp; 1 kg · {pt.color.toUpperCase()}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteMasterPack(pt.id)}
                        onBlur={() => setConfirmDeletePackId(null)}
                        className={`min-h-[40px] px-3 inline-flex items-center gap-1 rounded-xl text-xs font-semibold shrink-0 ${
                          isConfirming
                            ? 'bg-red-700 text-white'
                            : 'text-stone-400 hover:text-red-700 hover:bg-red-50'
                        }`}
                      >
                        <Trash2 className="w-4 h-4" />
                        {isConfirming && 'Delete?'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </BottomSheetModal>

      {/* Modal: Assign Packing Task */}
      <BottomSheetModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        maxWidthClass="max-w-lg"
        title="Assign Packing Task"
        subtitle="Select the namkeen item, master packet type, and 0.5 kg or 1 kg size."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700">1. Namkeen Item</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {isOwner ? `${p.name} (Loose: ${p.looseStockKg.toFixed(1)} kg)` : p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-stone-700">
                2. Choose Master Packet
              </label>
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  setMasterOpen(true);
                }}
                className="text-[11px] font-semibold text-[#2B0854] hover:underline"
              >
                + Manage Packets
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {packTypes.map((pt) => {
                const selected = (selectedPackTypeId || packTypes[0]?.id) === pt.id;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => setSelectedPackTypeId(pt.id)}
                    className={`min-h-[44px] p-2.5 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-all ${
                      selected
                        ? 'border-[#2B0854] bg-[#F5F0FA] ring-2 ring-[#2B0854]/25'
                        : 'border-[#E6DFEF] bg-[#FAF8FC] hover:border-[#C9B9DE]'
                    }`}
                  >
                    <PackVisual
                      color={pt.color}
                      packName={pt.name}
                      packSizeKg={packSizeKg}
                      productName={selectedModalProduct?.name}
                      size="xs"
                    />
                    <span className="text-xs font-semibold text-stone-900 truncate max-w-full">
                      {pt.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                3. Packet Size
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#EDE8F4] rounded-xl">
                {([0.5, 1] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setPackSizeKg(w)}
                    className={`min-h-[40px] py-2 text-xs font-mono font-bold rounded-lg transition-colors ${
                      packSizeKg === w
                        ? 'bg-[#2B0854] text-white'
                        : 'text-stone-700 hover:text-stone-900'
                    }`}
                  >
                    {w} kg
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">
                4. Target Packets
              </label>
              <input
                type="number"
                min="1"
                required
                value={targetPackets}
                onChange={(e) => setTargetPackets(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono font-bold border border-[#DCD4E6] rounded-xl"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[20, 40, 50, 100].map((pkts) => (
              <button
                key={pkts}
                type="button"
                onClick={() => setTargetPackets(String(pkts))}
                className={`min-h-[38px] px-3 py-1 text-xs font-mono font-semibold rounded-xl border transition-colors ${
                  Number(targetPackets) === pkts
                    ? 'bg-[#2B0854] text-white border-[#2B0854]'
                    : 'bg-[#FAF8FC] text-stone-700 border-[#DCD4E6]'
                }`}
              >
                {pkts} pkts
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">Instructions</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Seal quality, box count, priority..."
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl"
            />
          </div>

          {selectedModalPack && (
            <div className="bg-[#2B0854] text-white rounded-xl p-3.5 flex items-center gap-3.5">
              <PackVisual
                color={selectedModalPack.color}
                packName={selectedModalPack.name}
                packSizeKg={packSizeKg}
                productName={selectedModalProduct?.name}
                size="sm"
              />
              <div className="text-xs leading-relaxed min-w-0">
                <div className="text-[#F5D042] font-medium">Preview</div>
                <div className="font-semibold mt-0.5 truncate">
                  {Number(targetPackets || 0)} × {packSizeKg} kg {selectedModalPack.name} — {selectedModalProduct?.name || 'Item'}
                </div>
                <div className="text-purple-200/80 font-mono">
                  Loose needed: {(Number(targetPackets || 0) * packSizeKg).toFixed(1)} kg
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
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
              {saving ? 'Saving...' : 'Assign Packing Task'}
            </button>
          </div>
        </form>
      </BottomSheetModal>

      {/* Modal: Update or Complete Packing */}
      <BottomSheetModal
        open={Boolean(actionOrder)}
        onClose={() => setActionOrder(null)}
        maxWidthClass="max-w-md"
        headerSlot={
          actionOrder ? (() => {
            const p = resolveOrderPack(actionOrder);
            return (
              <div className="flex items-center gap-3.5">
                <PackVisual
                  color={p.color}
                  packName={p.name}
                  packSizeKg={actionOrder.packSizeKg}
                  productName={actionOrder.productName}
                  size="sm"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-display font-bold text-stone-900 truncate">
                    {actionMode === 'complete' ? 'Complete Packing' : 'Update Progress'} · {actionOrder.productName}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {p.name} · {actionOrder.packSizeKg} kg · Target:{' '}
                    <span className="font-mono font-semibold text-stone-800">
                      {actionOrder.targetPackets} pkts
                    </span>
                  </p>
                </div>
              </div>
            );
          })() : undefined
        }
      >
        {actionOrder && (
          <form onSubmit={handleActionSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-700">
                {actionMode === 'complete' ? 'Actual Packets Packed' : 'Packets Packed So Far'}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPackedPackets(String(Math.max(0, (Number(packedPackets) || 0) - 5)))
                  }
                  className="min-h-[44px] min-w-[52px] px-3 text-xs font-mono font-bold bg-[#FAF8FC] border border-[#DCD4E6] rounded-xl"
                >
                  -5
                </button>
                <input
                  type="number"
                  min={actionMode === 'complete' ? '1' : '0'}
                  required
                  value={packedPackets}
                  onChange={(e) => setPackedPackets(e.target.value)}
                  className="flex-1 min-h-[44px] px-3 py-2 text-center text-base font-mono font-bold border border-[#DCD4E6] rounded-xl"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPackedPackets(String((Number(packedPackets) || 0) + 5))
                  }
                  className="min-h-[44px] min-w-[52px] px-3 text-xs font-mono font-bold bg-[#FAF8FC] border border-[#DCD4E6] rounded-xl"
                >
                  +5
                </button>
                <button
                  type="button"
                  onClick={() => setPackedPackets(String(actionOrder.targetPackets))}
                  className="min-h-[44px] px-3 text-xs font-semibold bg-amber-50 border border-amber-300 text-amber-900 rounded-xl whitespace-nowrap shrink-0"
                >
                  Target
                </button>
              </div>
              <div className="mt-1.5 text-[11px] text-stone-500 font-mono">
                Converts {(Number(packedPackets || 0) * actionOrder.packSizeKg).toFixed(1)} kg into packed stock.
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Notes</label>
              <input
                type="text"
                value={completeNotes}
                onChange={(e) => setCompleteNotes(e.target.value)}
                placeholder="Optional note..."
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionOrder(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E6DFEF] rounded-xl"
              >
                Cancel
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
                  ? 'Saving...'
                  : actionMode === 'complete'
                    ? 'Mark Packing Completed'
                    : 'Save Progress Update'}
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>
    </div>
  );
};
