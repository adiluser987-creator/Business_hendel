import React, { useState } from 'react';
import { ArrowUpDown, Edit2, Plus, Trash2 } from 'lucide-react';
import {
  deleteRawMaterial,
  logRawMaterialMovement,
  saveRawMaterial,
} from '../lib/businessService';
import {
  PermissionMap,
  RawMaterial,
  RawMaterialCategory,
  RawMaterialLog,
  RawMaterialUnit,
  formatCurrency,
} from '../types/business';

interface RawMaterialsViewProps {
  bizId: string;
  uid: string;
  permissions: PermissionMap;
  rawMaterials: RawMaterial[];
  logs: RawMaterialLog[];
}

export const RawMaterialsView: React.FC<RawMaterialsViewProps> = ({
  bizId,
  uid,
  permissions,
  rawMaterials,
  logs,
}) => {
  const [activeTab, setActiveTab] = useState<'stock' | 'logs'>('stock');
  const [catFilter, setCatFilter] = useState<'all' | RawMaterialCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RawMaterial | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<RawMaterialCategory>('ingredient');
  const [unit, setUnit] = useState<RawMaterialUnit>('kg');
  const [currentStock, setCurrentStock] = useState('0');
  const [minThreshold, setMinThreshold] = useState('10');
  const [costPerUnit, setCostPerUnit] = useState('0');
  const [supplierName, setSupplierName] = useState('');

  const [moveTarget, setMoveTarget] = useState<RawMaterial | null>(null);
  const [moveType, setMoveType] = useState<'purchase' | 'usage' | 'adjustment'>('purchase');
  const [moveQty, setMoveQty] = useState('10');
  const [moveNote, setMoveNote] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredMaterials =
    catFilter === 'all' ? rawMaterials : rawMaterials.filter((m) => m.category === catFilter);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('ingredient');
    setUnit('kg');
    setCurrentStock('0');
    setMinThreshold('10');
    setCostPerUnit('0');
    setSupplierName('');
    setModalOpen(true);
  };

  const openEdit = (rm: RawMaterial) => {
    setEditing(rm);
    setName(rm.name);
    setCategory(rm.category);
    setUnit(rm.unit);
    setCurrentStock(String(rm.currentStock));
    setMinThreshold(String(rm.minThreshold));
    setCostPerUnit(String(rm.costPerUnit));
    setSupplierName(rm.supplierName);
    setModalOpen(true);
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await saveRawMaterial(bizId, uid, {
        id: editing?.id,
        name,
        category,
        unit,
        currentStock: Number(currentStock) || 0,
        minThreshold: Number(minThreshold) || 0,
        costPerUnit: Number(costPerUnit) || 0,
        supplierName,
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleLogMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget) return;
    const qty = Number(moveQty);
    if (!qty || qty <= 0) return;
    setSaving(true);
    try {
      await logRawMaterialMovement(bizId, uid, moveTarget, moveType, qty, moveNote);
      setMoveTarget(null);
      setMoveNote('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-[#EAE7DF] rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('stock')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'stock'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Kacho Mall ({rawMaterials.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'logs'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Movement History ({logs.length})
            </button>
          </div>

          {activeTab === 'stock' && (
            <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E7E4DC] rounded-xl">
              {(['all', 'ingredient', 'packaging', 'fuel'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap shrink-0 ${
                    catFilter === cat
                      ? 'bg-[#181614] text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {permissions.rawMaterialWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Raw Material
          </button>
        )}
      </div>

      {activeTab === 'stock' ? (
        <div className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E4DC] bg-[#FAF9F6] text-xs font-medium text-stone-500">
                  <th className="py-3 px-4">Material Name</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3 text-right">Current Stock</th>
                  <th className="py-3 px-3 text-right">Min Alert</th>
                  <th className="py-3 px-3 text-right">Rate / Unit</th>
                  <th className="py-3 px-3">Supplier</th>
                  <th className="py-3 px-3">Health</th>
                  {permissions.rawMaterialWrite && (
                    <th className="py-3 px-4 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1] text-sm">
                {filteredMaterials.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-stone-500">
                      No raw materials recorded. Add Besan, Groundnut Oil, Spices, or Packing Pouches.
                    </td>
                  </tr>
                ) : (
                  filteredMaterials.map((rm) => {
                    const isLow = rm.currentStock <= rm.minThreshold;
                    return (
                      <tr key={rm.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-4 font-semibold text-stone-900">{rm.name}</td>
                        <td className="py-3 px-3 text-xs text-stone-600 capitalize">
                          {rm.category}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-stone-900">
                          {rm.currentStock} {rm.unit}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-500">
                          {rm.minThreshold} {rm.unit}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-700">
                          {formatCurrency(rm.costPerUnit)}
                        </td>
                        <td className="py-3 px-3 text-xs text-stone-600">
                          {rm.supplierName || '—'}
                        </td>
                        <td className="py-3 px-3 text-xs font-semibold">
                          {isLow ? (
                            <span className="text-amber-700">Low Stock</span>
                          ) : (
                            <span className="text-emerald-700">Nominal</span>
                          )}
                        </td>
                        {permissions.rawMaterialWrite && (
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setMoveTarget(rm);
                                  setMoveType('purchase');
                                  setMoveQty('25');
                                  setMoveNote('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-stone-800 border border-[#DCD8CE] rounded-lg hover:bg-[#FAF9F6] whitespace-nowrap shrink-0"
                              >
                                <ArrowUpDown className="w-3 h-3" />
                                In / Out
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(rm)}
                                className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg hover:bg-stone-100"
                                title="Edit"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              {permissions.rawMaterialDelete && (
                                <button
                                  type="button"
                                  onClick={() => deleteRawMaterial(bizId, rm.id)}
                                  className="p-1.5 text-stone-400 hover:text-red-700 rounded-lg hover:bg-red-50"
                                  title="Delete"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E4DC] bg-[#FAF9F6] text-xs font-medium text-stone-500">
                  <th className="py-3 px-4">Material</th>
                  <th className="py-3 px-3">Movement</th>
                  <th className="py-3 px-3 text-right">Quantity</th>
                  <th className="py-3 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1] text-sm">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-xs text-stone-500">
                      No raw material movements logged yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 font-semibold text-stone-900">{log.materialName}</td>
                      <td className="py-3 px-3 text-xs capitalize">
                        <span
                          className={
                            log.type === 'purchase'
                              ? 'text-emerald-700 font-semibold'
                              : log.type === 'usage'
                                ? 'text-amber-700 font-semibold'
                                : 'text-stone-700 font-semibold'
                          }
                        >
                          {log.type}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-stone-900">
                        {log.type === 'usage' ? '-' : '+'}
                        {log.quantity} {log.unit}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-600">{log.note || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E7E4DC] rounded-2xl max-w-md w-full p-6">
            <h3 className="text-base font-display font-bold text-stone-900">
              {editing ? `Edit ${editing.name}` : 'Add Raw Material (Kacho Mall)'}
            </h3>
            <form onSubmit={handleSaveMaterial} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">Material Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Besan, Groundnut Oil, 1kg Pouches"
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RawMaterialCategory)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                  >
                    <option value="ingredient">Ingredient</option>
                    <option value="packaging">Packaging</option>
                    <option value="fuel">Fuel / Gas</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Unit</label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as RawMaterialUnit)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                  >
                    <option value="kg">kg</option>
                    <option value="liter">liter</option>
                    <option value="pcs">pcs</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Current Stock</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={currentStock}
                    onChange={(e) => setCurrentStock(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Min Alert</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={minThreshold}
                    onChange={(e) => setMinThreshold(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Rate (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={costPerUnit}
                    onChange={(e) => setCostPerUnit(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Supplier Name</label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Optional supplier"
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800"
                >
                  {saving ? 'Saving...' : 'Save Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {moveTarget && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E7E4DC] rounded-2xl max-w-md w-full p-6">
            <h3 className="text-base font-display font-bold text-stone-900">
              Update Stock · {moveTarget.name}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5 font-mono tabular-nums">
              Available: {moveTarget.currentStock} {moveTarget.unit}
            </p>
            <form onSubmit={handleLogMovement} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">Movement Type</label>
                <select
                  value={moveType}
                  onChange={(e) =>
                    setMoveType(e.target.value as 'purchase' | 'usage' | 'adjustment')
                  }
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                >
                  <option value="purchase">Purchase Stock In (+)</option>
                  <option value="usage">Kitchen Usage Out (-)</option>
                  <option value="adjustment">Adjustment (+)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Quantity ({moveTarget.unit})
                </label>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  required
                  value={moveQty}
                  onChange={(e) => setMoveQty(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Note</label>
                <input
                  type="text"
                  value={moveNote}
                  onChange={(e) => setMoveNote(e.target.value)}
                  placeholder="Bill number or batch note"
                  className="mt-1 w-full px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMoveTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700"
                >
                  {saving ? 'Updating...' : 'Apply Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
