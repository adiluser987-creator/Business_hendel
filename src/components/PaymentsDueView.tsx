import React, { useState } from 'react';
import { IndianRupee } from 'lucide-react';
import { collectCustomerPayment, todayIsoDate } from '../lib/businessService';
import {
  Customer,
  LedgerEntry,
  PermissionMap,
  Sale,
  formatCurrency,
} from '../types/business';
import { BottomSheetModal } from './BottomSheetModal';

interface PaymentsDueViewProps {
  bizId: string;
  uid: string;
  permissions: PermissionMap;
  customers: Customer[];
  sales: Sale[];
  ledgerEntries: LedgerEntry[];
}

export const PaymentsDueView: React.FC<PaymentsDueViewProps> = ({
  bizId,
  uid,
  permissions,
  customers,
  sales,
  ledgerEntries,
}) => {
  const [collectTarget, setCollectTarget] = useState<Customer | null>(null);
  const [amount, setAmount] = useState('0');
  const [mode, setMode] = useState<'cash' | 'upi' | 'bank'>('cash');
  const [entryDate, setEntryDate] = useState(todayIsoDate());
  const [linkedSaleId, setLinkedSaleId] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const customersWithDue = customers
    .filter((c) => c.pendingDue > 0)
    .sort((a, b) => b.pendingDue - a.pendingDue);

  const totalPending = customersWithDue.reduce((s, c) => s + c.pendingDue, 0);
  const recentPayments = ledgerEntries.filter((e) => e.entryType === 'payment_credit');

  const openCollect = (cust: Customer) => {
    setCollectTarget(cust);
    setAmount(String(cust.pendingDue));
    setMode('cash');
    setEntryDate(todayIsoDate());
    setLinkedSaleId('');
    setNote('');
  };

  const handleCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    const amt = Number(amount);
    if (!amt || amt <= 0) return;
    const linkedSale = sales.find((s) => s.id === linkedSaleId);
    setSaving(true);
    try {
      await collectCustomerPayment(
        bizId,
        uid,
        collectTarget,
        amt,
        mode,
        entryDate,
        note,
        linkedSale,
      );
      setCollectTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const customerDueSales = collectTarget
    ? sales.filter((s) => s.customerId === collectTarget.id && s.dueAmount > 0)
    : [];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-stone-500">Total Pending Receivable</div>
          <div className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-display font-bold font-mono tabular-nums text-red-700">
            {formatCurrency(totalPending)}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            Across {customersWithDue.length} customers with open balance
          </div>
        </div>

        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-stone-500">Total Collected (All Time)</div>
          <div className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-display font-bold font-mono tabular-nums text-emerald-700">
            {formatCurrency(customers.reduce((s, c) => s + c.totalPaid, 0))}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {recentPayments.length} payment receipts recorded
          </div>
        </div>

        <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-stone-500">Unpaid / Partial Bills</div>
          <div className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-display font-bold font-mono tabular-nums text-stone-900">
            {sales.filter((s) => s.dueAmount > 0).length}
          </div>
          <div className="mt-1 text-xs text-stone-500">Open credit invoices</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E7E4DC] bg-[#FAF9F6]">
            <h3 className="text-sm font-display font-bold text-stone-900">Pending & Due Balances</h3>
          </div>

          {/* Mobile Pending Due Cards */}
          <div className="sm:hidden divide-y divide-[#ECE9E1]">
            {customersWithDue.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-stone-500">
                No pending payments due. All customer balances are settled.
              </div>
            ) : (
              customersWithDue.map((c) => (
                <div key={c.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-stone-900 truncate">{c.name}</div>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {c.routeArea || 'No route'} · {c.phone || 'No phone'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] text-stone-500">Due</div>
                      <div className="text-base font-mono tabular-nums font-bold text-red-700">
                        {formatCurrency(c.pendingDue)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-stone-500 font-mono tabular-nums">
                      Billed: {formatCurrency(c.totalBilled)}
                    </span>
                    {permissions.paymentsWrite && (
                      <button
                        type="button"
                        onClick={() => openCollect(c)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800 whitespace-nowrap shrink-0"
                      >
                        <IndianRupee className="w-3.5 h-3.5" />
                        Collect Due
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#ECE9E1] text-xs text-stone-500">
                  <th className="py-2.5 px-4">Customer</th>
                  <th className="py-2.5 px-3 text-right">Billed</th>
                  <th className="py-2.5 px-3 text-right">Due Amount</th>
                  {permissions.paymentsWrite && <th className="py-2.5 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1]">
                {customersWithDue.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-xs text-stone-500">
                      No pending payments due. All customer balances are settled.
                    </td>
                  </tr>
                ) : (
                  customersWithDue.map((c) => (
                    <tr key={c.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-stone-900">{c.name}</div>
                        <div className="text-xs text-stone-500">
                          {c.routeArea || 'No route'} · {c.phone || 'No phone'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-stone-600">
                        {formatCurrency(c.totalBilled)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-red-700">
                        {formatCurrency(c.pendingDue)}
                      </td>
                      {permissions.paymentsWrite && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openCollect(c)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[40px] text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap shrink-0"
                          >
                            <IndianRupee className="w-3.5 h-3.5" />
                            Collect Due
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E7E4DC] bg-[#FAF9F6]">
            <h3 className="text-sm font-display font-bold text-stone-900">Recent Payment Receipts</h3>
          </div>

          {/* Mobile Payment Receipts Cards */}
          <div className="sm:hidden divide-y divide-[#ECE9E1]">
            {recentPayments.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-stone-500">
                No payments collected yet.
              </div>
            ) : (
              recentPayments.slice(0, 15).map((pay) => (
                <div key={pay.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-stone-900 truncate">{pay.customerName}</div>
                    <div className="text-xs text-stone-500 font-mono mt-0.5">
                      {pay.entryDate} · {pay.paymentMode.toUpperCase()}
                    </div>
                    {pay.referenceNote && (
                      <div className="text-xs text-stone-500 truncate">{pay.referenceNote}</div>
                    )}
                  </div>
                  <div className="font-mono tabular-nums font-bold text-sm text-emerald-700 shrink-0">
                    +{formatCurrency(pay.amount)}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#ECE9E1] text-xs text-stone-500">
                  <th className="py-2.5 px-4">Customer</th>
                  <th className="py-2.5 px-3">Date & Mode</th>
                  <th className="py-2.5 px-4 text-right">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1]">
                {recentPayments.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-10 text-center text-xs text-stone-500">
                      No payments collected yet.
                    </td>
                  </tr>
                ) : (
                  recentPayments.slice(0, 15).map((pay) => (
                    <tr key={pay.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-stone-900">{pay.customerName}</div>
                        <div className="text-xs text-stone-500">{pay.referenceNote}</div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-stone-600 uppercase font-mono">
                        {pay.entryDate} · {pay.paymentMode}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                        +{formatCurrency(pay.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <BottomSheetModal
        open={Boolean(collectTarget)}
        onClose={() => setCollectTarget(null)}
        maxWidthClass="max-w-md"
        title={collectTarget ? `Collect Payment · ${collectTarget.name}` : ''}
        subtitle={
          collectTarget
            ? `Pending Balance: ${formatCurrency(collectTarget.pendingDue)}`
            : undefined
        }
      >
        {collectTarget && (
          <form onSubmit={handleCollect} className="space-y-3.5">
            <div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Amount (₹)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">Payment Mode</label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as 'cash' | 'upi' | 'bank')}
                    className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setAmount(String(collectTarget.pendingDue))}
                  className="min-h-[38px] px-2.5 py-1 text-xs font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-lg hover:bg-stone-100 text-stone-800"
                >
                  Full Due ({formatCurrency(collectTarget.pendingDue)})
                </button>
                {collectTarget.pendingDue >= 200 && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(Math.round(collectTarget.pendingDue / 2)))}
                    className="min-h-[38px] px-2.5 py-1 text-xs font-mono font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-lg hover:bg-stone-100 text-stone-700"
                  >
                    50%
                  </button>
                )}
                {[500, 1000].map((quickAmt) =>
                  quickAmt <= collectTarget.pendingDue ? (
                    <button
                      key={quickAmt}
                      type="button"
                      onClick={() => setAmount(String(quickAmt))}
                      className="min-h-[38px] px-2.5 py-1 text-xs font-mono font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-lg hover:bg-stone-100 text-stone-700"
                    >
                      ₹{quickAmt}
                    </button>
                  ) : null,
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Date</label>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
              />
            </div>

            {customerDueSales.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Link to Specific Unpaid Bill (Optional)
                </label>
                <select
                  value={linkedSaleId}
                  onChange={(e) => setLinkedSaleId(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                >
                  <option value="">General Khata Account Payment</option>
                  {customerDueSales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.saleChannel.replace('_', ' ')} — Total {formatCurrency(s.totalAmount)} (Due{' '}
                      {formatCurrency(s.dueAmount)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-stone-700">Reference Note</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Receipt # or UPI ref"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl hover:bg-[#FAF9F6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800"
              >
                {saving ? 'Recording...' : 'Record Payment'}
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>
    </div>
  );
};
