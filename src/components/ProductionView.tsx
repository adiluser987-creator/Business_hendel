import React, { useState } from 'react';
import { CheckCircle2, Flame, LayoutGrid, Play, Plus, Table2, Trash2 } from 'lucide-react';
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
} from '../types/business';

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
  const [createOpen, setCreateOpen] = useState(false);
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [targetKg, setTargetKg] = useState('30');
  const [orderType, setOrderType] = useState<'regular' | 'customer_order'>('regular');
  const [customerId, setCustomerId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [completeOrder, setCompleteOrder] = useState<ProductionOrder | null>(null);
  const [producedKg, setProducedKg] = useState('0');
  const [completeNotes, setCompleteNotes] = useState('');
  const [usedItems, setUsedItems] = useState<Record<string, string>>({});

  const visibleOrders = orders.filter((o) => {
    if (filter === 'active') return o.status !== 'completed';
    if (filter === 'completed') return o.status === 'completed';
    return true;
  });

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

  const openCompleteModal = (order: ProductionOrder) => {
    setCompleteOrder(order);
    setProducedKg(String(order.producedKg > 0 ? order.producedKg : order.targetKg));
    setCompleteNotes(order.notes);
    const initialMap: Record<string, string> = {};
    for (const u of order.rawMaterialsUsed) {
      initialMap[u.materialId] = String(u.quantity);
    }
    setUsedItems(initialMap);
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeOrder) return;
    const prod = products.find((p) => p.id === completeOrder.productId);
    const rawMaterialsUsed: RawMaterialUsageItem[] = rawMaterials
      .map((rm) => ({
        materialId: rm.id,
        materialName: rm.name,
        quantity: Number(usedItems[rm.id]) || 0,
        unit: rm.unit,
      }))
      .filter((x) => x.quantity > 0);

    setSaving(true);
    try {
      await updateProductionOrderStatus(bizId, uid, completeOrder, prod, rawMaterials, {
        status: 'completed',
        producedKg: Number(producedKg) || completeOrder.targetKg,
        rawMaterialsUsed,
        notes: completeNotes,
      });
      setCompleteOrder(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-[#EAE7DF] rounded-xl">
            {(['active', 'completed', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab === 'active' ? 'Assigned by Owner' : tab}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E7E4DC] rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`p-1.5 rounded-lg ${viewMode === 'cards' ? 'bg-[#181614] text-white' : 'text-stone-500'}`}
              title="Task Cards"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg ${viewMode === 'table' ? 'bg-[#181614] text-white' : 'text-stone-500'}`}
              title="Table View"
            >
              <Table2 className="w-3.5 h-3.5" />
            </button>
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
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {isOwner ? 'Assign Production Batch' : 'Add Production Batch'}
          </button>
        )}
      </div>

      {viewMode === 'cards' ? (
        visibleOrders.length === 0 ? (
          <div className="bg-white border border-[#E7E4DC] rounded-2xl p-12 text-center text-xs text-stone-500">
            No production tasks in this queue.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleOrders.map((order) => {
              const canEdit =
                permissions.productionWrite && (isOwner || order.status !== 'completed');
              return (
                <div
                  key={order.id}
                  className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_2px_8px_rgba(24,22,20,0.04)] hover:border-stone-300 transition-colors"
                >
                  <div>
                    <div className="p-5 bg-[#FAF8F4] border-b border-[#E7E4DC] flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-medium text-stone-500">
                          {order.orderType === 'customer_order'
                            ? `Customer Order · ${order.customerName || 'Custom'}`
                            : 'Regular Kitchen Batch'}
                        </div>
                        <h3 className="mt-1 text-xl font-display font-bold text-stone-900 flex items-center gap-2">
                          <Flame className="w-5 h-5 text-amber-600 shrink-0" />
                          <span>{order.productName}</span>
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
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

                    <div className="px-5 py-4 grid grid-cols-2 divide-x divide-[#ECE9E1] text-xs">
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

                    {order.notes && (
                      <p className="px-5 pb-3 text-xs text-stone-600 leading-relaxed">
                        Note: {order.notes}
                      </p>
                    )}

                    {order.rawMaterialsUsed.length > 0 && (
                      <div className="px-5 pb-4 text-[11px] font-mono text-stone-500">
                        Kacho Mall:{' '}
                        {order.rawMaterialsUsed
                          .map((u) => `${u.materialName} (${u.quantity}${u.unit})`)
                          .join(', ')}
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3.5 bg-[#FAF9F6] border-t border-[#ECE9E1] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1">
                      {canEdit && order.status === 'assigned' && (
                        <button
                          type="button"
                          onClick={() => handleStart(order)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-[#DCD8CE] rounded-xl hover:bg-stone-50 whitespace-nowrap shrink-0"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Start Cooking
                        </button>
                      )}
                      {canEdit && order.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => openCompleteModal(order)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800 whitespace-nowrap shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Complete
                        </button>
                      )}
                    </div>
                    {permissions.productionDelete && (
                      <button
                        type="button"
                        onClick={() => deleteProductionOrder(bizId, order.id)}
                        className="p-2 text-stone-400 hover:text-red-700 rounded-lg hover:bg-red-50"
                        title="Delete batch"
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
                  <th className="py-3 px-4">Namkeen Item</th>
                  <th className="py-3 px-3">Order Type</th>
                  <th className="py-3 px-3 text-right">Target (kg)</th>
                  <th className="py-3 px-3 text-right">Produced (kg)</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Instructions</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1] text-sm">
                {visibleOrders.map((order) => {
                  const canEdit =
                    permissions.productionWrite && (isOwner || order.status !== 'completed');
                  return (
                    <tr key={order.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 font-semibold text-stone-900">{order.productName}</td>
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
                              className="px-2.5 py-1.5 text-xs font-semibold border border-[#DCD8CE] rounded-lg hover:bg-[#FAF9F6]"
                            >
                              Start
                            </button>
                          )}
                          {canEdit && order.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => openCompleteModal(order)}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800"
                            >
                              Complete
                            </button>
                          )}
                          {permissions.productionDelete && (
                            <button
                              type="button"
                              onClick={() => deleteProductionOrder(bizId, order.id)}
                              className="p-1.5 text-stone-400 hover:text-red-700 rounded-lg hover:bg-red-50"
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

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E7E4DC] rounded-2xl max-w-md w-full p-6">
            <h3 className="text-base font-display font-bold text-stone-900">
              {isOwner ? 'Assign Production Order' : 'Add Production Batch'}
            </h3>
            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">Namkeen Item</label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Current Loose: {p.looseStockKg} kg)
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
                    className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Order Source</label>
                  <select
                    value={orderType}
                    onChange={(e) => setOrderType(e.target.value as 'regular' | 'customer_order')}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                  >
                    <option value="regular">Regular Production</option>
                    <option value="customer_order">Customer Ordered</option>
                  </select>
                </div>
              </div>
              {orderType === 'customer_order' && (
                <div>
                  <label className="block text-xs font-medium text-stone-700">Select Customer</label>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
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
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800"
                >
                  {saving ? 'Assigning...' : 'Save Production Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {completeOrder && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E7E4DC] rounded-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-display font-bold text-stone-900">
              Complete Production · {completeOrder.productName}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Target set by Owner: <span className="font-mono">{completeOrder.targetKg} kg</span>. Completing
              adds produced weight to Loose Bulk Stock and deducts raw materials used.
            </p>
            <form onSubmit={handleCompleteSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Actual Produced Weight (kg)
                </label>
                <input
                  type="number"
                  min="0.5"
                  step="0.5"
                  required
                  value={producedKg}
                  onChange={(e) => setProducedKg(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                />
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
                          className="w-20 px-2 py-1 text-xs font-mono bg-white border border-[#DCD8CE] rounded-lg"
                        />
                      </div>
                    ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700">Completion Note</label>
                <input
                  type="text"
                  value={completeNotes}
                  onChange={(e) => setCompleteNotes(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCompleteOrder(null)}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800"
                >
                  {saving ? 'Completing...' : 'Mark Batch Completed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
