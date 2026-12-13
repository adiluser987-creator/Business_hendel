import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  LayoutGrid,
  Play,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  createPackingOrder,
  deletePackingOrder,
  updatePackingOrderStatus,
} from '../lib/businessService';
import {
  BrandPackType,
  PackingOrder,
  PermissionMap,
  Product,
} from '../types/business';
import { BottomSheetModal } from './BottomSheetModal';
import { PACK_STYLE_CONFIG, PackVisual } from './PackVisual';

interface PackingViewProps {
  bizId: string;
  uid: string;
  isOwner: boolean;
  permissions: PermissionMap;
  products: Product[];
  orders: PackingOrder[];
}

export const PackingView: React.FC<PackingViewProps> = ({
  bizId,
  uid,
  isOwner,
  permissions,
  products,
  orders,
}) => {
  const [filter, setFilter] = useState<'active' | 'completed' | 'all'>('active');
  const [styleFilter, setStyleFilter] = useState<'all' | BrandPackType>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [createOpen, setCreateOpen] = useState(false);
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [brandType, setBrandType] = useState<BrandPackType>('plain');
  const [customBrandName, setCustomBrandName] = useState('');
  const [packSizeKg, setPackSizeKg] = useState<0.5 | 1>(0.5);
  const [targetPackets, setTargetPackets] = useState('40');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [actionOrder, setActionOrder] = useState<PackingOrder | null>(null);
  const [actionMode, setActionMode] = useState<'update' | 'complete'>('complete');
  const [packedPackets, setPackedPackets] = useState('0');
  const [completeNotes, setCompleteNotes] = useState('');

  const activeQueue = orders.filter((o) => o.status !== 'completed');
  const active05Packets = activeQueue
    .filter((o) => o.packSizeKg === 0.5)
    .reduce((sum, o) => sum + o.targetPackets, 0);
  const active1Packets = activeQueue
    .filter((o) => o.packSizeKg === 1)
    .reduce((sum, o) => sum + o.targetPackets, 0);
  const activeLooseNeeded = activeQueue.reduce((sum, o) => sum + o.totalKgRequired, 0);

  const visibleOrders = orders.filter((o) => {
    const matchesStatus =
      filter === 'active'
        ? o.status !== 'completed'
        : filter === 'completed'
          ? o.status === 'completed'
          : true;
    const matchesStyle = styleFilter === 'all' ? true : o.brandType === styleFilter;
    return matchesStatus && matchesStyle;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === (productId || products[0]?.id));
    if (!prod) return;
    setSaving(true);
    try {
      await createPackingOrder(bizId, uid, {
        productId: prod.id,
        productName: prod.name,
        brandType,
        customBrandName: brandType === 'plain' ? '' : customBrandName,
        packSizeKg,
        targetPackets: Number(targetPackets) || 10,
        notes,
      });
      setCreateOpen(false);
      setCustomBrandName('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const handleStart = async (order: PackingOrder) => {
    const prod = products.find((p) => p.id === order.productId);
    await updatePackingOrderStatus(bizId, uid, order, prod, {
      status: 'in_progress',
      packedPackets: order.packedPackets,
      notes: order.notes,
    });
  };

  const openActionModal = (order: PackingOrder, mode: 'update' | 'complete') => {
    setActionOrder(order);
    setActionMode(mode);
    if (mode === 'complete') {
      setPackedPackets(String(order.packedPackets > 0 ? order.packedPackets : order.targetPackets));
    } else {
      setPackedPackets(String(order.packedPackets));
    }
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
      await updatePackingOrderStatus(bizId, uid, actionOrder, prod, {
        status: actionMode === 'complete' ? 'completed' : 'in_progress',
        packedPackets: parsedPackets,
        notes: completeNotes,
      });
      setActionOrder(null);
    } finally {
      setSaving(false);
    }
  };

  const brandLabel = (order: PackingOrder) => {
    if (order.brandType === 'plain') return 'Plain Packing';
    if (order.brandType === 'named') {
      return order.customBrandName ? `Named · ${order.customBrandName}` : 'Named Pack';
    }
    return order.customBrandName ? `Other Name · ${order.customBrandName}` : 'Other Name Pack';
  };

  const selectedModalProduct = products.find((p) => p.id === (productId || products[0]?.id));

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Live Packing Command Strip */}
      <div className="bg-[#181614] text-white rounded-2xl p-4 sm:p-6 grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5 items-center shadow-[0_8px_24px_rgba(24,22,20,0.08)]">
        <div className="col-span-2">
          <div className="text-xs font-medium text-amber-400">
            Visual Packing Board · Owner Instructions
          </div>
          <h2 className="mt-1 text-lg sm:text-2xl font-display font-bold text-white">
            What to Pack &amp; Which Pouch to Use
          </h2>
          <p className="mt-1 text-xs text-stone-300 leading-relaxed">
            Each card shows the namkeen item, pouch style (Plain, Named, or Other Name), and 0.5 kg / 1 kg pack size.
          </p>
        </div>

        <div className="border-t border-stone-800 pt-3 md:border-t-0 md:pt-0 md:border-l md:pl-5">
          <div className="text-xs text-stone-400">Packets Waiting</div>
          <div className="mt-1 text-xl sm:text-2xl font-display font-bold font-mono tabular-nums text-white">
            {active05Packets + active1Packets} pkts
          </div>
          <div className="mt-0.5 text-[11px] sm:text-xs font-mono tabular-nums text-amber-400">
            {active05Packets} × 0.5kg · {active1Packets} × 1kg
          </div>
        </div>

        <div className="border-t border-stone-800 pt-3 md:border-t-0 md:pt-0 md:border-l md:pl-5">
          <div className="text-xs text-stone-400">Namkeen Needed</div>
          <div className="mt-1 text-xl sm:text-2xl font-display font-bold font-mono tabular-nums text-white">
            {activeLooseNeeded.toFixed(1)} kg
          </div>
          <div className="mt-0.5 text-[11px] sm:text-xs text-stone-400 font-mono tabular-nums">
            {activeQueue.length} active task{activeQueue.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto max-w-full no-scrollbar pb-0.5">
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
            {(
              [
                ['all', 'All Packs'],
                ['plain', 'Plain'],
                ['named', 'Named'],
                ['other_name', 'Other Name'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStyleFilter(key)}
                className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  styleFilter === key
                    ? 'bg-[#181614] text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {label}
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
              title="Visual Pack Cards"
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
        </div>

        {permissions.packingWrite && (
          <button
            type="button"
            onClick={() => {
              setProductId(products[0]?.id || '');
              setBrandType('plain');
              setCustomBrandName('');
              setPackSizeKg(0.5);
              setTargetPackets('40');
              setNotes('');
              setCreateOpen(true);
            }}
            disabled={products.length === 0}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap shrink-0 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            {isOwner ? 'Assign Packing Task' : 'Add Packing Task'}
          </button>
        )}
      </div>

      {viewMode === 'cards' ? (
        visibleOrders.length === 0 ? (
          <div className="bg-white border border-[#E7E4DC] rounded-2xl p-10 text-center text-xs text-stone-500">
            No packing tasks match this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
            {visibleOrders.map((order) => {
              const prod = products.find((p) => p.id === order.productId);
              const canEdit =
                permissions.packingWrite && (isOwner || order.status !== 'completed');
              const styleCfg = PACK_STYLE_CONFIG[order.brandType];
              const isOtherDark = order.brandType === 'other_name';
              const isShortLoose = prod ? prod.looseStockKg < order.totalKgRequired : false;

              const headerSurface =
                order.brandType === 'named'
                  ? 'bg-gradient-to-br from-[#FFFBEB] to-[#FEF3C7] text-stone-900 border-b border-amber-200/80'
                  : isOtherDark
                    ? 'bg-[#181614] text-white border-b border-stone-800'
                    : 'bg-[#FAF8F4] text-stone-900 border-b border-[#E7E4DC]';

              return (
                <div
                  key={order.id}
                  className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_2px_8px_rgba(24,22,20,0.04)] hover:border-stone-300 transition-colors"
                >
                  <div>
                    {/* Eye-Catching Pouch Instruction Header */}
                    <div className={`p-4 sm:p-5 flex items-center gap-3.5 sm:gap-4 ${headerSurface}`}>
                      <PackVisual
                        brandType={order.brandType}
                        packSizeKg={order.packSizeKg}
                        customBrandName={order.customBrandName}
                        productName={order.productName}
                        size="lg"
                      />

                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-xs font-medium ${
                            isOtherDark ? 'text-amber-400' : 'text-stone-500'
                          }`}
                        >
                          {order.status === 'completed'
                            ? 'Completed'
                            : order.status === 'in_progress'
                              ? 'Packing Now'
                              : 'Assigned'}{' '}
                          · {styleCfg.title}
                        </div>

                        <h3
                          className={`mt-1 text-xl sm:text-2xl font-display font-bold truncate ${
                            isOtherDark ? 'text-white' : 'text-stone-900'
                          }`}
                        >
                          {order.productName}
                        </h3>

                        <div
                          className={`mt-1 text-sm font-semibold ${
                            isOtherDark ? 'text-stone-200' : 'text-stone-700'
                          }`}
                        >
                          Pack{' '}
                          <span
                            className={`font-mono tabular-nums text-lg font-bold ${
                              isOtherDark ? 'text-amber-400' : 'text-amber-700'
                            }`}
                          >
                            {order.targetPackets} pkts
                          </span>{' '}
                          <span className="font-mono tabular-nums">× {order.packSizeKg} kg</span>
                        </div>

                        {order.customBrandName && (
                          <div
                            className={`mt-1 text-xs truncate ${
                              isOtherDark ? 'text-stone-300' : 'text-stone-600'
                            }`}
                          >
                            Label:{' '}
                            <strong className={isOtherDark ? 'text-white' : 'text-stone-900'}>
                              {order.customBrandName}
                            </strong>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Clean Hairline Packing Metrics */}
                    <div
                      className={`px-4 sm:px-5 py-3.5 grid ${
                        isOwner ? 'grid-cols-3' : 'grid-cols-2'
                      } divide-x divide-[#ECE9E1] text-xs`}
                    >
                      <div className="pr-3">
                        <div className="text-stone-500">Namkeen Needed</div>
                        <div className="mt-1 font-mono tabular-nums text-sm font-bold text-stone-900">
                          {order.totalKgRequired} kg
                        </div>
                      </div>
                      {isOwner && (
                        <div className="px-3">
                          <div className="text-stone-500">Loose Ready</div>
                          <div
                            className={`mt-1 font-mono tabular-nums text-sm font-bold ${
                              isShortLoose && order.status !== 'completed'
                                ? 'text-red-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {prod ? `${prod.looseStockKg.toFixed(1)} kg` : '—'}
                          </div>
                        </div>
                      )}
                      <div className="pl-3">
                        <div className="text-stone-500">Packed Done</div>
                        <div className="mt-1 font-mono tabular-nums text-sm font-bold text-stone-900">
                          {order.packedPackets > 0 ? `${order.packedPackets} pkts` : '0 pkts'}
                        </div>
                      </div>
                    </div>

                    {order.packedPackets > 0 && order.targetPackets > 0 && (
                      <div className="px-4 sm:px-5 pb-3">
                        <div className="h-1.5 w-full bg-[#EFECE4] rounded-full overflow-hidden">
                          <div
                            style={{
                              width: `${Math.min(100, Math.round((order.packedPackets / order.targetPackets) * 100))}%`,
                            }}
                            className={`h-full transition-all ${
                              order.status === 'completed' ? 'bg-emerald-700' : 'bg-[#D97706]'
                            }`}
                          />
                        </div>
                      </div>
                    )}

                    {isOwner && isShortLoose && order.status !== 'completed' && (
                      <div className="mx-4 sm:mx-5 mb-3 flex items-center gap-2 text-xs text-red-700 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Short by {(order.totalKgRequired - (prod?.looseStockKg || 0)).toFixed(1)} kg loose stock
                        </span>
                      </div>
                    )}

                    {order.notes && (
                      <p className="px-4 sm:px-5 pb-4 text-xs text-stone-600 leading-relaxed">
                        Note: {order.notes}
                      </p>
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
                      {order.status === 'completed' && (
                        <div className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5 py-2">
                          <CheckCircle2 className="w-4 h-4" />
                          Packed &amp; Completed
                        </div>
                      )}
                    </div>
                    {permissions.packingDelete && (
                      <button
                        type="button"
                        onClick={() => deletePackingOrder(bizId, order.id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-red-700 rounded-xl hover:bg-red-50 shrink-0"
                        title="Delete packing task"
                        aria-label="Delete packing task"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E4DC] bg-[#FAF9F6] text-xs font-medium text-stone-500">
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-3">Packing Style</th>
                  <th className="py-3 px-3 text-right">Pack Size</th>
                  <th className="py-3 px-3 text-right">Target Pkts</th>
                  <th className="py-3 px-3 text-right">Packed Pkts</th>
                  {isOwner && <th className="py-3 px-3 text-right">Loose Avail</th>}
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1] text-sm">
                {visibleOrders.map((order) => {
                  const prod = products.find((p) => p.id === order.productId);
                  const canEdit =
                    permissions.packingWrite && (isOwner || order.status !== 'completed');
                  return (
                    <tr key={order.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 font-semibold text-stone-900">{order.productName}</td>
                      <td className="py-3 px-3 text-xs text-stone-700">{brandLabel(order)}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">{order.packSizeKg} kg</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                        {order.targetPackets}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-700">
                        {order.packedPackets > 0 ? order.packedPackets : '—'}
                      </td>
                      {isOwner && (
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-amber-700">
                          {prod ? `${prod.looseStockKg.toFixed(1)} kg` : '—'}
                        </td>
                      )}
                      <td className="py-3 px-3 text-xs font-semibold">
                        {order.status === 'completed' ? (
                          <span className="text-emerald-700">Completed</span>
                        ) : order.status === 'in_progress' ? (
                          <span className="text-amber-700">In Progress</span>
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
                          {permissions.packingDelete && (
                            <button
                              type="button"
                              onClick={() => deletePackingOrder(bizId, order.id)}
                              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-stone-400 hover:text-red-700 rounded-lg hover:bg-red-50"
                              aria-label="Delete packing task"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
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
        maxWidthClass="max-w-lg"
        title={isOwner ? 'Assign Visual Packing Instruction' : 'Add Packing Task'}
        subtitle="Choose the namkeen item, pouch style, and packet weight to prepare."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700">1. Namkeen Item</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {isOwner ? `${p.name} (Loose Avail: ${p.looseStockKg.toFixed(1)} kg)` : p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-2">
              2. Choose Packing Style (Pouch)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['plain', 'named', 'other_name'] as const).map((style) => {
                const cfg = PACK_STYLE_CONFIG[style];
                const selected = brandType === style;
                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setBrandType(style)}
                    className={`min-h-[44px] p-2.5 sm:p-3 rounded-xl border text-center flex flex-col items-center gap-2 transition-all ${
                      selected
                        ? 'border-amber-600 bg-amber-50/70 ring-2 ring-amber-500/30'
                        : 'border-[#E7E4DC] bg-[#FAF9F6] hover:border-stone-300'
                    }`}
                  >
                    <PackVisual
                      brandType={style}
                      packSizeKg={packSizeKg}
                      customBrandName={style === brandType ? customBrandName : undefined}
                      productName={selectedModalProduct?.name}
                      size="sm"
                    />
                    <div className="text-[11px] sm:text-xs font-semibold text-stone-900">
                      {cfg.shortTitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                3. Packet Weight
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#EAE7DF] rounded-xl">
                {([0.5, 1] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setPackSizeKg(w)}
                    className={`min-h-[40px] py-2 text-xs font-mono font-bold rounded-lg transition-colors ${
                      packSizeKg === w
                        ? 'bg-[#181614] text-white'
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
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono font-bold border border-[#DCD8CE] rounded-xl"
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
                    ? 'bg-[#181614] text-white border-[#181614]'
                    : 'bg-[#FAF9F6] text-stone-700 border-[#DCD8CE]'
                }`}
              >
                {pkts} pkts
              </button>
            ))}
          </div>

          {brandType !== 'plain' && (
            <div>
              <label className="block text-xs font-medium text-stone-700">
                Printed Brand / Label Name (Shown on Pouch)
              </label>
              <input
                type="text"
                value={customBrandName}
                onChange={(e) => setCustomBrandName(e.target.value)}
                placeholder="e.g., Shreeji Brand or Shop Name"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-stone-700">Instructions</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Heat seal, sticker placement, box count..."
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
            />
          </div>

          {/* Live Worker View Preview */}
          <div className="bg-[#181614] text-white rounded-xl p-3.5 flex items-center gap-3.5">
            <PackVisual
              brandType={brandType}
              packSizeKg={packSizeKg}
              customBrandName={customBrandName}
              productName={selectedModalProduct?.name}
              size="sm"
            />
            <div className="text-xs leading-relaxed min-w-0">
              <div className="text-amber-400 font-medium">Pack Card Preview</div>
              <div className="text-white font-semibold mt-0.5">
                Pack {Number(targetPackets || 0)} × {packSizeKg} kg {PACK_STYLE_CONFIG[brandType].title}{' '}
                of {selectedModalProduct?.name || 'Item'}
              </div>
              <div className="text-stone-400 font-mono">
                Total weight: {(Number(targetPackets || 0) * packSizeKg).toFixed(1)} kg
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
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
              className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700"
            >
              {saving ? 'Saving...' : isOwner ? 'Assign Packing Task' : 'Add Packing Task'}
            </button>
          </div>
        </form>
      </BottomSheetModal>

      <BottomSheetModal
        open={Boolean(actionOrder)}
        onClose={() => setActionOrder(null)}
        maxWidthClass="max-w-md"
        headerSlot={
          actionOrder ? (
            <div className="flex items-center gap-3.5">
              <PackVisual
                brandType={actionOrder.brandType}
                packSizeKg={actionOrder.packSizeKg}
                customBrandName={actionOrder.customBrandName}
                productName={actionOrder.productName}
                size="sm"
              />
              <div className="min-w-0">
                <h3 className="text-base font-display font-bold text-stone-900 truncate">
                  {actionMode === 'complete' ? 'Complete Packing' : 'Update Packing Progress'} ·{' '}
                  {actionOrder.productName}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  {brandLabel(actionOrder)} · {actionOrder.packSizeKg} kg · Target:{' '}
                  <span className="font-mono font-semibold text-stone-800">
                    {actionOrder.targetPackets} pkts
                  </span>
                </p>
              </div>
            </div>
          ) : undefined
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
                  className="min-h-[44px] min-w-[52px] px-3 text-xs font-mono font-bold bg-[#FAF9F6] border border-[#DCD8CE] rounded-xl text-stone-800"
                >
                  -5
                </button>
                <input
                  type="number"
                  min={actionMode === 'complete' ? '1' : '0'}
                  required
                  value={packedPackets}
                  onChange={(e) => setPackedPackets(e.target.value)}
                  className="flex-1 min-h-[44px] px-3 py-2 text-center text-base font-mono font-bold border border-[#DCD8CE] rounded-xl"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPackedPackets(String((Number(packedPackets) || 0) + 5))
                  }
                  className="min-h-[44px] min-w-[52px] px-3 text-xs font-mono font-bold bg-[#FAF9F6] border border-[#DCD8CE] rounded-xl text-stone-800"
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
                {actionMode === 'complete'
                  ? `Converts ${(Number(packedPackets || 0) * actionOrder.packSizeKg).toFixed(1)} kg into Packed Stock.`
                  : `Progress logged: ${(Number(packedPackets || 0) * actionOrder.packSizeKg).toFixed(1)} kg packed so far.`}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Notes</label>
              <input
                type="text"
                value={completeNotes}
                onChange={(e) => setCompleteNotes(e.target.value)}
                placeholder="Seal quality, box count, notes..."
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
