import React, { useState } from 'react';
import { Edit2, LayoutGrid, Plus, Search, Table2, Trash2 } from 'lucide-react';
import { deleteProduct, saveProduct } from '../lib/businessService';
import {
  PermissionMap,
  Product,
  formatCurrency,
  getPackedTotalKg,
} from '../types/business';
import { BottomSheetModal } from './BottomSheetModal';

interface InventoryViewProps {
  bizId: string;
  permissions: PermissionMap;
  products: Product[];
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  bizId,
  permissions,
  products,
}) => {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'standard' | 'custom_order'>('standard');
  const [looseStockKg, setLooseStockKg] = useState('0');
  const [defaultPricePerKg, setDefaultPricePerKg] = useState('200');
  const [packedCounts, setPackedCounts] = useState<Product['packedCounts']>({
    plain05kg: 0,
    plain1kg: 0,
    named05kg: 0,
    named1kg: 0,
    other05kg: 0,
    other1kg: 0,
  });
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
    setPackedCounts({
      plain05kg: 0,
      plain1kg: 0,
      named05kg: 0,
      named1kg: 0,
      other05kg: 0,
      other1kg: 0,
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setCategory(p.category);
    setLooseStockKg(String(p.looseStockKg));
    setDefaultPricePerKg(String(p.defaultPricePerKg));
    setPackedCounts({ ...p.packedCounts });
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
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-white border border-[#E7E4DC] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EAE7DF] rounded-xl self-start">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'cards' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Stock Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'table' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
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
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Namkeen Item
          </button>
        )}
      </div>

      {viewMode === 'cards' ? (
        filtered.length === 0 ? (
          <div className="bg-white border border-[#E7E4DC] rounded-2xl p-10 text-center text-xs text-stone-500">
            No namkeen stock items found. Add Kali, Sev, Fafdi, Gathiya or custom items to begin.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((p) => {
              const packedKg = getPackedTotalKg(p.packedCounts);
              const totalKg = p.looseStockKg + packedKg;
              const looseRatio = totalKg > 0 ? Math.round((p.looseStockKg / totalKg) * 100) : 0;

              return (
                <div
                  key={p.id}
                  className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-5 space-y-4 shadow-[0_1px_3px_rgba(24,22,20,0.03)] hover:border-stone-300 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <h3 className="text-lg font-display font-bold text-stone-900 truncate">{p.name}</h3>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {p.category === 'custom_order' ? 'Customer Order' : 'Standard'} · Base{' '}
                        <span className="font-mono text-stone-800 font-semibold">
                          {formatCurrency(p.defaultPricePerKg)}/kg
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right mr-1">
                        <div className="text-base sm:text-lg font-display font-bold font-mono tabular-nums text-stone-900">
                          {totalKg.toFixed(1)} kg
                        </div>
                        <div className="text-[11px] text-stone-400">Total Stock</div>
                      </div>
                      {permissions.inventoryWrite && (
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-600 hover:text-stone-900 rounded-xl hover:bg-[#FAF9F6] border border-[#E7E4DC]"
                          title="Edit stock"
                          aria-label={`Edit ${p.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {permissions.inventoryDelete && (
                        <button
                          type="button"
                          onClick={() => deleteProduct(bizId, p.id)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-red-700 rounded-xl hover:bg-red-50 border border-[#E7E4DC]"
                          title="Delete item"
                          aria-label={`Delete ${p.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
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
                      <span className="text-stone-700 font-mono tabular-nums font-medium">
                        Packed: {packedKg.toFixed(1)} kg
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-[#EAE7DF] rounded-full overflow-hidden flex">
                      <div style={{ width: `${looseRatio}%` }} className="bg-[#D97706] h-full" />
                      <div style={{ width: `${100 - looseRatio}%` }} className="bg-[#181614] h-full" />
                    </div>
                  </div>

                  {/* 6-Variant Packing Matrix */}
                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#ECE9E1] text-xs">
                    <div className="rounded-xl px-2.5 py-2 bg-[#FAF8F4] border border-[#E7E4DC]">
                      <div className="text-[11px] font-semibold text-stone-700 truncate">Plain</div>
                      <div className="mt-1.5 space-y-0.5 font-mono tabular-nums text-stone-900">
                        <div className="flex justify-between">
                          <span className="text-stone-500">0.5k</span>
                          <span className="font-bold">{p.packedCounts.plain05kg}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-stone-500">1kg</span>
                          <span className="font-bold">{p.packedCounts.plain1kg}</span>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl px-2.5 py-2 bg-[#FFFBEB] border border-amber-200/80">
                      <div className="text-[11px] font-semibold text-amber-900 truncate">Named</div>
                      <div className="mt-1.5 space-y-0.5 font-mono tabular-nums text-stone-900">
                        <div className="flex justify-between">
                          <span className="text-amber-800/80">0.5k</span>
                          <span className="font-bold">{p.packedCounts.named05kg}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-amber-800/80">1kg</span>
                          <span className="font-bold">{p.packedCounts.named1kg}</span>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl px-2.5 py-2 bg-[#F3F1EC] border border-stone-300/80">
                      <div className="text-[11px] font-semibold text-stone-800 truncate">Other</div>
                      <div className="mt-1.5 space-y-0.5 font-mono tabular-nums text-stone-900">
                        <div className="flex justify-between">
                          <span className="text-stone-600">0.5k</span>
                          <span className="font-bold">{p.packedCounts.other05kg}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-stone-600">1kg</span>
                          <span className="font-bold">{p.packedCounts.other1kg}</span>
                        </div>
                      </div>
                    </div>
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
                  <th className="py-3 px-3 text-right">Rate/kg</th>
                  <th className="py-3 px-3 text-right">Loose (kg)</th>
                  <th className="py-3 px-3 text-right">Plain 0.5</th>
                  <th className="py-3 px-3 text-right">Plain 1</th>
                  <th className="py-3 px-3 text-right">Named 0.5</th>
                  <th className="py-3 px-3 text-right">Named 1</th>
                  <th className="py-3 px-3 text-right">Other 0.5</th>
                  <th className="py-3 px-3 text-right">Other 1</th>
                  <th className="py-3 px-3 text-right">Total kg</th>
                  {(permissions.inventoryWrite || permissions.inventoryDelete) && (
                    <th className="py-3 px-4 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1] text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-xs text-stone-500">
                      No namkeen stock items found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => {
                    const totalKg = p.looseStockKg + getPackedTotalKg(p.packedCounts);
                    return (
                      <tr key={p.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-4 font-semibold text-stone-900">{p.name}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-700">
                          {formatCurrency(p.defaultPricePerKg)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-amber-700">
                          {p.looseStockKg.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{p.packedCounts.plain05kg}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{p.packedCounts.plain1kg}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{p.packedCounts.named05kg}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{p.packedCounts.named1kg}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{p.packedCounts.other05kg}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{p.packedCounts.other1kg}</td>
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
                                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-stone-500 hover:text-stone-900 rounded-lg hover:bg-stone-100"
                                  title="Edit stock"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                              )}
                              {permissions.inventoryDelete && (
                                <button
                                  type="button"
                                  onClick={() => deleteProduct(bizId, p.id)}
                                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-stone-400 hover:text-red-700 rounded-lg hover:bg-red-50"
                                  title="Delete item"
                                >
                                  <Trash2 className="w-4 h-4" />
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
        subtitle="Set loose bulk stock, base rate per kg, and 6-pack inventory counts"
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
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'standard' | 'custom_order')}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
              >
                <option value="standard">Standard Namkeen</option>
                <option value="custom_order">Customer Ordered Item</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">Loose Bulk Stock (kg)</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={looseStockKg}
                onChange={(e) => setLooseStockKg(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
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
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
              />
            </div>
          </div>

          <div className="border-t border-[#ECE9E1] pt-3">
            <div className="text-xs font-semibold text-stone-700 mb-2">
              Packed Stock Counts (packets)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(
                [
                  ['plain05kg', 'Plain 0.5kg'],
                  ['plain1kg', 'Plain 1kg'],
                  ['named05kg', 'Named 0.5kg'],
                  ['named1kg', 'Named 1kg'],
                  ['other05kg', 'Other 0.5kg'],
                  ['other1kg', 'Other 1kg'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="block text-[11px] text-stone-500">{label}</label>
                  <input
                    type="number"
                    min="0"
                    value={packedCounts[key]}
                    onChange={(e) =>
                      setPackedCounts((prev) => ({
                        ...prev,
                        [key]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="mt-0.5 w-full min-h-[44px] px-2.5 py-1.5 text-sm font-mono border border-[#DCD8CE] rounded-lg"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl hover:bg-[#FAF9F6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Item'}
            </button>
          </div>
        </form>
      </BottomSheetModal>
    </div>
  );
};
