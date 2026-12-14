import React, { useState } from 'react';
import { BookOpen, Download, Edit2, IndianRupee, Plus, Search, Trash2 } from 'lucide-react';
import {
  collectCustomerPayment,
  deleteCustomer,
  saveCustomer,
  todayIsoDate,
} from '../lib/businessService';
import {
  Customer,
  LedgerEntry,
  PermissionMap,
  Product,
  formatCurrency,
} from '../types/business';
import { BottomSheetModal } from './BottomSheetModal';

interface CustomersLedgerViewProps {
  bizId: string;
  uid: string;
  permissions: PermissionMap;
  customers: Customer[];
  products: Product[];
  ledgerEntries: LedgerEntry[];
}

export const CustomersLedgerView: React.FC<CustomersLedgerViewProps> = ({
  bizId,
  uid,
  permissions,
  customers,
  products,
  ledgerEntries,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [routeArea, setRouteArea] = useState('');
  const [notes, setNotes] = useState('');
  const [customPrices, setCustomPrices] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [collectOpen, setCollectOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<'cash' | 'upi' | 'bank'>('cash');
  const [payDate, setPayDate] = useState(todayIsoDate());
  const [payNote, setPayNote] = useState('');

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || null;

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      c.routeArea.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setAddress('');
    setRouteArea('');
    setNotes('');
    const initPrices: Record<string, string> = {};
    for (const p of products) {
      initPrices[p.id] = String(p.defaultPricePerKg);
    }
    setCustomPrices(initPrices);
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setAddress(c.address);
    setRouteArea(c.routeArea);
    setNotes(c.notes);
    const initPrices: Record<string, string> = {};
    for (const p of products) {
      initPrices[p.id] = String(c.customPrices[p.id] ?? p.defaultPricePerKg);
    }
    setCustomPrices(initPrices);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const numericPrices: Record<string, number> = {};
    for (const [k, v] of Object.entries(customPrices)) {
      const n = Number(v);
      if (n > 0) numericPrices[k] = n;
    }
    setSaving(true);
    try {
      await saveCustomer(bizId, {
        id: editing?.id,
        name,
        phone,
        address,
        routeArea,
        customPrices: numericPrices,
        notes,
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const customerEntries = selectedCustomer
    ? ledgerEntries.filter((e) => e.customerId === selectedCustomer.id)
    : [];

  const openCollectDue = (cust: Customer) => {
    setPayAmount(String(cust.pendingDue));
    setPayMode('cash');
    setPayDate(todayIsoDate());
    setPayNote('');
    setCollectOpen(true);
  };

  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;
    setSaving(true);
    try {
      await collectCustomerPayment(bizId, uid, selectedCustomer, amt, payMode, payDate, payNote);
      setCollectOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const exportCustomerCsv = (cust: Customer) => {
    const entries = ledgerEntries.filter((e) => e.customerId === cust.id);
    const rows = [
      ['Date', 'Type', 'Mode', 'Amount (INR)', 'Note'],
      ...entries.map((e) => [
        e.entryDate,
        e.entryType,
        e.paymentMode,
        String(e.amount),
        e.referenceNote.replace(/,/g, ';'),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cust.name.replace(/\s+/g, '_')}_ledger.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div className="relative sm:max-w-xs w-full">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or route..."
            className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-white border border-[#E7E4DC] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
        </div>

        {permissions.customersWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden">
          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-[#ECE9E1]">
            {filtered.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-stone-500">
                No customers found. Add customers and set their custom namkeen rates.
              </div>
            ) : (
              filtered.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedCustomerId(c.id)}
                  className={`p-4 space-y-2.5 cursor-pointer transition-colors ${
                    selectedCustomer?.id === c.id ? 'bg-amber-50/60' : 'hover:bg-[#FAF9F6]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-stone-900 truncate">{c.name}</div>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {c.routeArea || 'No route'} · {c.phone || 'No phone'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] text-stone-500 uppercase tracking-wider">Pending Due</div>
                      <div className="text-sm font-mono tabular-nums font-bold text-amber-700">
                        {formatCurrency(c.pendingDue)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-[#F0EDE5]">
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-stone-600">Billed {formatCurrency(c.totalBilled)}</span>
                      <span className="text-emerald-700">Paid {formatCurrency(c.totalPaid)}</span>
                    </div>
                    <div
                      className="inline-flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedCustomerId(c.id)}
                        className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-stone-600 hover:text-stone-900 rounded-lg hover:bg-stone-100"
                        title="View Ledger"
                      >
                        <BookOpen className="w-4 h-4" />
                      </button>
                      {permissions.customersWrite && (
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-stone-600 hover:text-stone-900 rounded-lg hover:bg-stone-100"
                          title="Edit Customer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {permissions.customersDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            deleteCustomer(bizId, c.id);
                            if (selectedCustomerId === c.id) setSelectedCustomerId(null);
                          }}
                          className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-stone-400 hover:text-red-700 rounded-lg hover:bg-red-50"
                          title="Delete Customer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E4DC] bg-[#FAF9F6] text-xs font-medium text-stone-500">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-3">Route</th>
                  <th className="py-3 px-3 text-right">Billed</th>
                  <th className="py-3 px-3 text-right">Paid</th>
                  <th className="py-3 px-3 text-right">Pending Due</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1] text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-stone-500">
                      No customers found. Add customers and set their custom namkeen rates.
                    </td>
                  </tr>
                ) : (
                  filtered.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCustomerId(c.id)}
                      className={`cursor-pointer hover:bg-[#FAF9F6] ${
                        selectedCustomer?.id === c.id ? 'bg-amber-50/60' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-stone-900">{c.name}</div>
                        <div className="text-xs text-stone-500">{c.phone || 'No phone'}</div>
                      </td>
                      <td className="py-3 px-3 text-xs text-stone-600">{c.routeArea || '—'}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-700">
                        {formatCurrency(c.totalBilled)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                        {formatCurrency(c.totalPaid)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-amber-700">
                        {formatCurrency(c.pendingDue)}
                      </td>
                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedCustomerId(c.id)}
                            className="p-2 text-stone-500 hover:text-stone-900 rounded-md hover:bg-stone-100"
                            title="View Ledger"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                          </button>
                          {permissions.customersWrite && (
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              className="p-2 text-stone-500 hover:text-stone-900 rounded-md hover:bg-stone-100"
                              title="Edit Customer & Custom Prices"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {permissions.customersDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                deleteCustomer(bizId, c.id);
                                if (selectedCustomerId === c.id) setSelectedCustomerId(null);
                              }}
                              className="p-2 text-stone-400 hover:text-red-700 rounded-md hover:bg-red-50"
                              title="Delete Customer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="hidden lg:block bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-5 h-fit">
          {!selectedCustomer ? (
            <div className="py-8 sm:py-10 text-center text-xs text-stone-500">
              Tap a customer to inspect their custom pricing rates and Debit/Credit Ledger (Khata).
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#ECE9E1] pb-3">
                <div className="min-w-0">
                  <h3 className="text-base font-display font-bold text-stone-900 truncate">
                    {selectedCustomer.name}
                  </h3>
                  <div className="text-xs text-stone-500">
                    {selectedCustomer.routeArea || 'No route'} · {selectedCustomer.phone || 'No phone'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => exportCustomerCsv(selectedCustomer)}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] text-xs font-semibold border border-[#DCD8CE] rounded-xl hover:bg-[#FAF9F6] whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center border-b border-[#ECE9E1] pb-3">
                <div>
                  <div className="text-[11px] text-stone-500">Billed</div>
                  <div className="text-xs font-mono tabular-nums font-bold text-stone-900">
                    {formatCurrency(selectedCustomer.totalBilled)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-stone-500">Paid</div>
                  <div className="text-xs font-mono tabular-nums font-bold text-emerald-700">
                    {formatCurrency(selectedCustomer.totalPaid)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-stone-500">Balance Due</div>
                  <div className="text-xs font-mono tabular-nums font-bold text-amber-700">
                    {formatCurrency(selectedCustomer.pendingDue)}
                  </div>
                </div>
              </div>

              {permissions.paymentsWrite && selectedCustomer.pendingDue > 0 && (
                <button
                  type="button"
                  onClick={() => openCollectDue(selectedCustomer)}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800 transition-colors"
                >
                  <IndianRupee className="w-3.5 h-3.5" />
                  Collect Due ({formatCurrency(selectedCustomer.pendingDue)})
                </button>
              )}

              <div>
                <div className="text-xs font-semibold text-stone-700 mb-1.5">
                  Customer Custom Rates (per kg)
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {products.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-2.5 py-1.5 bg-[#FAF9F6] rounded-lg"
                    >
                      <span className="text-stone-600 truncate pr-1">{p.name}</span>
                      <span className="font-mono tabular-nums font-semibold text-stone-900 shrink-0">
                        {formatCurrency(selectedCustomer.customPrices[p.id] ?? p.defaultPricePerKg)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-stone-700 mb-2">
                  Ledger Entries ({customerEntries.length})
                </div>
                {customerEntries.length === 0 ? (
                  <p className="text-xs text-stone-500 py-4 text-center">
                    No ledger transactions yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECE9E1] max-h-64 overflow-y-auto">
                    {customerEntries.map((entry) => (
                      <div key={entry.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-stone-800">
                            {entry.entryType === 'payment_credit' ? 'Payment Received' : 'Bill Debit'}
                          </div>
                          <div className="text-[11px] text-stone-500 truncate">
                            {entry.entryDate} · {entry.paymentMode} · {entry.referenceNote}
                          </div>
                        </div>
                        <div
                          className={`font-mono tabular-nums font-bold shrink-0 ${
                            entry.entryType === 'payment_credit'
                              ? 'text-emerald-700'
                              : 'text-stone-900'
                          }`}
                        >
                          {entry.entryType === 'payment_credit' ? '-' : '+'}
                          {formatCurrency(entry.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Khata Ledger Sheet */}
      <div className="lg:hidden">
        <BottomSheetModal
          open={Boolean(selectedCustomer)}
          onClose={() => setSelectedCustomerId(null)}
          title={selectedCustomer?.name || 'Customer Khata'}
          subtitle={
            selectedCustomer
              ? `${selectedCustomer.routeArea || 'No route'} · ${selectedCustomer.phone || 'No phone'}`
              : undefined
          }
        >
          {selectedCustomer && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ECE9E1]">
                <div className="grid grid-cols-3 gap-3 flex-1 text-center">
                  <div>
                    <div className="text-[11px] text-stone-500">Billed</div>
                    <div className="text-xs font-mono tabular-nums font-bold text-stone-900">
                      {formatCurrency(selectedCustomer.totalBilled)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-stone-500">Paid</div>
                    <div className="text-xs font-mono tabular-nums font-bold text-emerald-700">
                      {formatCurrency(selectedCustomer.totalPaid)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-stone-500">Due</div>
                    <div className="text-xs font-mono tabular-nums font-bold text-amber-700">
                      {formatCurrency(selectedCustomer.pendingDue)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => exportCustomerCsv(selectedCustomer)}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] text-xs font-semibold border border-[#DCD8CE] rounded-xl hover:bg-[#FAF9F6] whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>

              {permissions.paymentsWrite && selectedCustomer.pendingDue > 0 && (
                <button
                  type="button"
                  onClick={() => openCollectDue(selectedCustomer)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800 transition-colors"
                >
                  <IndianRupee className="w-4 h-4" />
                  Collect Due ({formatCurrency(selectedCustomer.pendingDue)})
                </button>
              )}

              <div>
                <div className="text-xs font-semibold text-stone-700 mb-1.5">
                  Customer Custom Rates (per kg)
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {products.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-2.5 py-2 bg-[#FAF9F6] rounded-lg"
                    >
                      <span className="text-stone-600 truncate pr-1">{p.name}</span>
                      <span className="font-mono tabular-nums font-semibold text-stone-900 shrink-0">
                        {formatCurrency(selectedCustomer.customPrices[p.id] ?? p.defaultPricePerKg)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-stone-700 mb-2">
                  Ledger Entries ({customerEntries.length})
                </div>
                {customerEntries.length === 0 ? (
                  <p className="text-xs text-stone-500 py-4 text-center">
                    No ledger transactions yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECE9E1] max-h-60 overflow-y-auto">
                    {customerEntries.map((entry) => (
                      <div key={entry.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-stone-800">
                            {entry.entryType === 'payment_credit' ? 'Payment Received' : 'Bill Debit'}
                          </div>
                          <div className="text-[11px] text-stone-500 truncate">
                            {entry.entryDate} · {entry.paymentMode} · {entry.referenceNote}
                          </div>
                        </div>
                        <div
                          className={`font-mono tabular-nums font-bold shrink-0 ${
                            entry.entryType === 'payment_credit'
                              ? 'text-emerald-700'
                              : 'text-stone-900'
                          }`}
                        >
                          {entry.entryType === 'payment_credit' ? '-' : '+'}
                          {formatCurrency(entry.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </BottomSheetModal>
      </div>

      <BottomSheetModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Customer & Custom Rates'}
        subtitle="Save route contact info and per-kg custom pricing for each namkeen item"
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">Customer Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">Feri Route Area</label>
              <input
                type="text"
                value={routeArea}
                onChange={(e) => setRouteArea(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
          </div>

          <div className="border-t border-[#ECE9E1] pt-3">
            <div className="text-xs font-semibold text-stone-700 mb-2">
              Custom Rate per kg for This Customer (₹/kg)
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {products.map((p) => (
                <div key={p.id}>
                  <label className="block text-[11px] text-stone-500 truncate">
                    {p.name} (Base: ₹{p.defaultPricePerKg})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={customPrices[p.id] ?? ''}
                    onChange={(e) =>
                      setCustomPrices((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }
                    className="mt-0.5 w-full min-h-[44px] px-2.5 py-1.5 text-sm font-mono border border-[#DCD8CE] rounded-lg"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl hover:bg-[#FAF9F6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800"
            >
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </BottomSheetModal>

      <BottomSheetModal
        open={collectOpen && Boolean(selectedCustomer)}
        onClose={() => setCollectOpen(false)}
        title={selectedCustomer ? `Collect Due · ${selectedCustomer.name}` : 'Collect Due'}
        subtitle={
          selectedCustomer
            ? `Outstanding Balance: ${formatCurrency(selectedCustomer.pendingDue)}`
            : undefined
        }
      >
        {selectedCustomer && (
          <form onSubmit={handleCollectDue} className="space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-stone-700">Amount Received (₹)</label>
                {selectedCustomer.pendingDue > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPayAmount(String(selectedCustomer.pendingDue))}
                      className="min-h-[32px] px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-lg hover:bg-stone-100 text-stone-800"
                    >
                      Full ({formatCurrency(selectedCustomer.pendingDue)})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPayAmount(String(Math.round(selectedCustomer.pendingDue / 2)))
                      }
                      className="min-h-[32px] px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-lg hover:bg-stone-100 text-stone-700"
                    >
                      50%
                    </button>
                  </div>
                )}
              </div>
              <input
                type="number"
                required
                min="1"
                step="0.5"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">Payment Mode</label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as 'cash' | 'upi' | 'bank')}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Date</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Reference Note</label>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="e.g., Cash received at shop"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCollectOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl hover:bg-[#FAF9F6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800"
              >
                {saving ? 'Recording...' : 'Save Payment to Khata'}
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>
    </div>
  );
};
