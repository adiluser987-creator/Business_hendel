import React, { useState } from 'react';
import { Edit2, LayoutGrid, Plus, Search, Table2, Trash2 } from 'lucide-react';
import { deleteProduct, saveProduct } from '../lib/businessService';
import {
  MasterPackType,
  PackedCounts,
  PermissionMap,
  Product,
  formatCurrency,
  getMasterPackCountKey,
  getPackedTotalKg,
} from '../types/business';
import { BottomSheetModal } from './BottomSheetModal';

interface InventoryViewProps {
  bizId: string;
  permissions: PermissionMap;
  products: Product[];
  packTypes: MasterPackType[];
}

const LEGACY_KEYS: Array<{ key: string; label: string; sizeKg: number; color: string }> = [
  { key: 'plain05kg', label: 'Plain 0.5kg', sizeKg: 0.5, color: '#64748B' },
  { key: 'plain1kg', label: 'Plain 1kg', sizeKg: 1, color: '#64748B' },
  { key: 'named05kg', label: 'Named 0.5kg', sizeKg: 0.5, color: '#D97706' },
  { key: 'named1kg', label: 'Named 1kg', sizeKg: 1, color: '#D97706' },
  { key: 'other05kg', label: 'Other 0.5kg', sizeKg: 0.5, color: '#2B0854' },
  { key: 'other1kg', label: 'Other 1kg', sizeKg: 1, color: '#2B0854' },
];

function createEmptyCounts(): PackedCounts {
  return {
    plain05kg: 0,
    plain1kg: 0,
    named05kg: 0,
    named1kg: 0,
    other05kg: 0,
    other1kg: 0,
  };
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  bizId,
  permissions,
  products,
  packTypes,
}) => {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'standard' | 'custom_order'>('standard');
  const [looseStockKg, setLooseStockKg] = useState('0');
  const [defaultPricePerKg, setDefaultPricePerKg] = useState('200');
  const [packedCounts, setPackedCounts] = useState<PackedCounts>(createEmptyCounts());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('standard');
    setLooseStockKg('0');
    setDefaultPricePerKg('200');
    setPackedCounts(createEmptyCounts());
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setCategory(p.category);
    setLooseStockKg(String(p.looseStockKg));
    setDefaultPricePerKg(String(p.defaultPricePerKg));
    setPackedCounts({ ...createEmptyCounts(), ...p.packedCounts });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await saveProduct(bizId, {
        id: editing?.id,
        name,
        category,
        looseStockKg: Number(looseStockKg) || 0,
        defaultPricePerKg: Number(defaultPricePerKg) || 0,
        packedCounts,
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (confirmDeleteId !== productId) {
      setConfirmDeleteId(productId);
      return;
    }
    setSaving(true);
    try {
      await deleteProduct(bizId, productId);
      setConfirmDeleteId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative sm:max-w-xs w-full">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Kali, Sev, Fafdi, Gathiya..."
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-white border border-[#E6DFEF] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EFEBF5] rounded-xl self-start">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'cards' ? 'bg-white text-[#2B0854] shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Stock Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'table' ? 'bg-white text-[#2B0854] shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Matrix Table
            </button>
          </div>
        </div>

        {permissions.inventoryWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 text-[#F5D042]" />
            Add Namkeen Item
          </button>
        )}
      </div>

      {viewMode === 'cards' ? (
        filtered.length === 0 ? (
          <div className="bg-white border border-[#E6DFEF] rounded-2xl p-10 text-center text-xs text-stone-500">
            No namkeen stock items found. Add Kali, Sev, Fafdi, Gathiya or custom items to begin.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((p) => {
              const packedKg = getPackedTotalKg(p.packedCounts);
              const totalKg = p.looseStockKg + packedKg;
              const looseRatio = totalKg > 0 ? Math.round((p.looseStockKg / totalKg) * 100) : 0;
              const nonZeroLegacy = LEGACY_KEYS.filter(
                (lk) => (Number(p.packedCounts[lk.key]) || 0) > 0,
              );

              return (
                <div
                  key={p.id}
                  className="bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-5 space-y-4 shadow-[0_1px_3px_rgba(43,8,84,0.04)] hover:border-[#C7B7DC] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <h3 className="text-lg font-display font-bold text-stone-900 truncate">
                        {p.name}
                      </h3>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {p.category === 'custom_order' ? 'Customer Order' : 'Standard'} · Base{' '}
                        <span className="font-mono text-stone-800 font-semibold">
                          {formatCurrency(p.defaultPricePerKg)}/kg
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right mr-1">
                        <div className="text-base sm:text-lg font-display font-bold font-mono tabular-nums text-[#2B0854]">
                          {totalKg.toFixed(1)} kg
                        </div>
                        <div className="text-[11px] text-stone-400">Total Stock</div>
                      </div>
                      {permissions.inventoryWrite && (
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="min-h-[42px] min-w-[42px] flex items-center justify-center text-stone-600 hover:text-[#2B0854] rounded-xl hover:bg-[#FAF8FC] border border-[#E6DFEF]"
                          title="Edit stock"
                          aria-label={`Edit ${p.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {permissions.inventoryDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          className={`min-h-[42px] px-2.5 flex items-center justify-center text-xs font-semibold rounded-xl border transition-colors ${
                            confirmDeleteId === p.id
                              ? 'bg-red-700 text-white border-red-700'
                              : 'text-stone-400 hover:text-red-700 hover:bg-red-50 border-[#E6DFEF]'
                          }`}
                          title="Delete item"
                          aria-label={`Delete ${p.name}`}
                        >
                          {confirmDeleteId === p.id ? 'Confirm?' : <Trash2 className="w-4 h-4" />}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Loose vs Packed split gauge */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-amber-700 font-semibold font-mono tabular-nums">
                        Loose: {p.looseStockKg.toFixed(1)} kg
                      </span>
                      <span className="text-[#2B0854] font-mono tabular-nums font-medium">
                        Packed: {packedKg.toFixed(1)} kg
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-[#EFEBF5] rounded-full overflow-hidden flex">
                      <div style={{ width: `${looseRatio}%` }} className="bg-[#D97706] h-full" />
                      <div style={{ width: `${100 - looseRatio}%` }} className="bg-[#2B0854] h-full" />
                    </div>
                  </div>

                  {/* Dynamic Master Packet Matrix */}
                  {packTypes.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-3 border-t border-[#ECE7F2] text-xs">
                      {packTypes.map((pt) => {
                        const c05 = Number(p.packedCounts[getMasterPackCountKey(pt.id, 0.5)]) || 0;
                        const c1 = Number(p.packedCounts[getMasterPackCountKey(pt.id, 1)]) || 0;
                        return (
                          <div
                            key={pt.id}
                            className="rounded-xl px-2.5 py-2 bg-[#FAF8FC] border border-[#E6DFEF]"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                                style={{ backgroundColor: pt.color }}
                              />
                              <span className="text-[11px] font-semibold text-stone-800 truncate">
                                {pt.name}
                              </span>
                            </div>
                            <div className="mt-1.5 space-y-0.5 font-mono tabular-nums text-stone-900">
                              <div className="flex justify-between">
                                <span className="text-stone-500">0.5kg</span>
                                <span className="font-bold">{c05}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-stone-500">1kg</span>
                                <span className="font-bold">{c1}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {packTypes.length === 0 && nonZeroLegacy.length === 0 && (
                    <div className="pt-3 border-t border-[#ECE7F2] text-xs text-stone-400">
                      Add Master Packet Types inside Packing to track 0.5kg &amp; 1kg pouches.
                    </div>
                  )}

                  {nonZeroLegacy.length > 0 && (
                    <div className="pt-2.5 border-t border-dashed border-[#E6DFEF] text-[11px] text-stone-500 flex flex-wrap gap-x-3 gap-y-1">
                      <span className="font-semibold text-stone-400">Old Stock:</span>
                      {nonZeroLegacy.map((lk) => (
                        <span key={lk.key} className="font-mono tabular-nums">
                          {lk.label}: <strong className="text-stone-700">{p.packedCounts[lk.key]}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="bg-white border border-[#E6DFEF] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6DFEF] bg-[#FAF8FC] text-xs font-medium text-stone-500">
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-3 text-right">Rate/kg</th>
                  <th className="py-3 px-3 text-right">Loose (kg)</th>
                  {packTypes.map((pt) => (
                    <React.Fragment key={pt.id}>
                      <th className="py-3 px-2.5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: pt.color }}
                          />
                          {pt.name} 0.5
                        </span>
                      </th>
                      <th className="py-3 px-2.5 text-right whitespace-nowrap">
                        {pt.name} 1
                      </th>
                    </React.Fragment>
                  ))}
                  <th className="py-3 px-3 text-right">Packed kg</th>
                  <th className="py-3 px-3 text-right">Total kg</th>
                  {(permissions.inventoryWrite || permissions.inventoryDelete) && (
                    <th className="py-3 px-4 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE7F2] text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6 + packTypes.length * 2}
                      className="py-10 text-center text-xs text-stone-500"
                    >
                      No namkeen stock items found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => {
                    const packedKg = getPackedTotalKg(p.packedCounts);
                    const totalKg = p.looseStockKg + packedKg;
                    return (
                      <tr key={p.id} className="hover:bg-[#FAF8FC]">
                        <td className="py-3 px-4 font-semibold text-stone-900">{p.name}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-700">
                          {formatCurrency(p.defaultPricePerKg)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-amber-700">
                          {p.looseStockKg.toFixed(1)}
                        </td>
                        {packTypes.map((pt) => (
                          <React.Fragment key={pt.id}>
                            <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                              {Number(p.packedCounts[getMasterPackCountKey(pt.id, 0.5)]) || 0}
                            </td>
                            <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                              {Number(p.packedCounts[getMasterPackCountKey(pt.id, 1)]) || 0}
                            </td>
                          </React.Fragment>
                        ))}
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#2B0854]">
                          {packedKg.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-stone-900">
                          {totalKg.toFixed(1)} kg
                        </td>
                        {(permissions.inventoryWrite || permissions.inventoryDelete) && (
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              {permissions.inventoryWrite && (
                                <button
                                  type="button"
                                  onClick={() => openEdit(p)}
                                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-stone-500 hover:text-[#2B0854] rounded-lg hover:bg-purple-50"
                                  title="Edit stock"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                              )}
                              {permissions.inventoryDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(p.id)}
                                  className={`min-h-[38px] px-2 inline-flex items-center justify-center text-xs font-semibold rounded-lg ${
                                    confirmDeleteId === p.id
                                      ? 'bg-red-700 text-white'
                                      : 'text-stone-400 hover:text-red-700 hover:bg-red-50'
                                  }`}
                                  title="Delete item"
                                >
                                  {confirmDeleteId === p.id ? 'Confirm?' : <Trash2 className="w-4 h-4" />}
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
      )}

      <BottomSheetModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Namkeen Product'}
        subtitle="Set loose bulk stock, base rate per kg, and Master Packet counts"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">Product Name</label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Kali, Sev, Fafdi"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'standard' | 'custom_order')}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white"
              >
                <option value="standard">Standard Namkeen</option>
                <option value="custom_order">Customer Ordered Item</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">
                Loose Bulk Stock (kg)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={looseStockKg}
                onChange={(e) => setLooseStockKg(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD4E6] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Base Price / kg (₹)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={defaultPricePerKg}
                onChange={(e) => setDefaultPricePerKg(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD4E6] rounded-xl"
              />
            </div>
          </div>

          <div className="border-t border-[#ECE7F2] pt-3">
            <div className="text-xs font-semibold text-stone-700 mb-2">
              Master Packet Stock Counts (packets)
            </div>
            {packTypes.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#FAF8FC] border border-[#E6DFEF] text-xs text-stone-500">
                No Master Packet Types configured yet. Open <strong>Packing → Master Packets</strong> to add packet names and colors.
              </div>
            ) : (
              <div className="space-y-2.5">
                {packTypes.map((pt) => {
                  const k05 = getMasterPackCountKey(pt.id, 0.5);
                  const k1 = getMasterPackCountKey(pt.id, 1);
                  return (
                    <div
                      key={pt.id}
                      className="p-3 rounded-xl bg-[#FAF8FC] border border-[#E6DFEF] space-y-2"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-stone-900">
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-black/15"
                          style={{ backgroundColor: pt.color }}
                        />
                        <span>{pt.name}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-stone-500">0.5 kg packets</label>
                          <input
                            type="number"
                            min="0"
                            value={Number(packedCounts[k05]) || 0}
                            onChange={(e) =>
                              setPackedCounts((prev) => ({
                                ...prev,
                                [k05]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="mt-0.5 w-full min-h-[42px] px-2.5 py-1.5 text-sm font-mono bg-white border border-[#DCD4E6] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-stone-500">1 kg packets</label>
                          <input
                            type="number"
                            min="0"
                            value={Number(packedCounts[k1]) || 0}
                            onChange={(e) =>
                              setPackedCounts((prev) => ({
                                ...prev,
                                [k1]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="mt-0.5 w-full min-h-[42px] px-2.5 py-1.5 text-sm font-mono bg-white border border-[#DCD4E6] rounded-lg"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E6DFEF] rounded-xl hover:bg-[#FAF8FC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Item'}
            </button>
          </div>
        </form>
      </BottomSheetModal>
    </div>
  );
};
