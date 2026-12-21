import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  User,
} from 'lucide-react';
import {
  createProductionOrder,
  deleteSaleRecord,
  recordSale,
} from '../lib/businessService';
import { BillData, buildBillDataFromSale } from '../lib/billGenerator';
import {
  Customer,
  LEGACY_PACK_TYPE_META,
  MasterPackType,
  PermissionMap,
  Product,
  Sale,
  SaleLineItem,
  StockPackType,
  buildAllPackTypeOptions,
  formatBesanKata,
  formatCurrency,
  getStockPackMeta,
} from '../types/business';
import { BillShareModal } from './BillShareModal';

interface SellingViewProps {
  bizId: string;
  uid: string;
  businessName: string;
  permissions: PermissionMap;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  packTypes: MasterPackType[];
}

function getCustomerPackPrice(
  product: Product,
  packType: StockPackType,
  packTypes: MasterPackType[],
  customer?: Customer,
): number {
  const ratePerKg =
    (customer && customer.customPrices[product.id] > 0
      ? customer.customPrices[product.id]
      : product.defaultPricePerKg) || 0;
  const meta = getStockPackMeta(packType, packTypes);
  return Number((ratePerKg * meta.weightKg).toFixed(2));
}

function getProductStockForPack(
  product: Product | undefined,
  packType: StockPackType,
  packTypes: MasterPackType[],
): { qty: number; unit: string } {
  if (!product) return { qty: 0, unit: 'pkt' };
  const meta = getStockPackMeta(packType, packTypes);
  if (meta.isLoose) {
    return { qty: product.looseStockKg, unit: 'kg' };
  }
  const key = meta.countKey || packType;
  return { qty: Number(product.packedCounts[key]) || 0, unit: 'pkt' };
}

export const SellingView: React.FC<SellingViewProps> = ({
  bizId,
  uid,
  businessName,
  permissions,
  products,
  customers,
  sales,
  packTypes,
}) => {
  const [tab, setTab] = useState<'new_bill' | 'history'>('new_bill');

  // Billing State
  const [saleCustomerId, setSaleCustomerId] = useState('');
  const [walkinName, setWalkinName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selProdId, setSelProdId] = useState('');
  const [selPackType, setSelPackType] = useState<StockPackType>('loose_kg');
  const [selQty, setSelQty] = useState('1');
  const [customRate, setCustomRate] = useState('');
  const [saleLines, setSaleLines] = useState<SaleLineItem[]>([]);
  const [paidInput, setPaidInput] = useState('');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'upi' | 'bank' | 'credit_bill'>('cash');
  const [saleNotes, setSaleNotes] = useState('');
  const [alsoCreateProdOrder, setAlsoCreateProdOrder] = useState(false);

  // History / Search / Delete
  const [historySearch, setHistorySearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // WhatsApp Bill Modal
  const [activeBill, setActiveBill] = useState<BillData | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === (selProdId || products[0]?.id)),
    [products, selProdId],
  );

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === saleCustomerId),
    [customers, saleCustomerId],
  );

  // Build available pack options: Loose + Master Packet Types + any non-zero legacy pack on selected product
  const packOptions = useMemo(() => {
    const base = buildAllPackTypeOptions(packTypes);
    if (selectedProduct) {
      const legacyKeys = [
        'plain_05kg',
        'plain_1kg',
        'named_05kg',
        'named_1kg',
        'other_05kg',
        'other_1kg',
      ];
      for (const lk of legacyKeys) {
        const meta = LEGACY_PACK_TYPE_META[lk];
        if (!meta?.countKey) continue;
        const count = Number(selectedProduct.packedCounts[meta.countKey]) || 0;
        if (count > 0 && !base.some((o) => o.value === lk)) {
          base.push({
            value: lk,
            label: `${meta.label} (Old Stock: ${count})`,
            shortLabel: meta.shortLabel,
            weightKg: meta.weightKg,
            color: meta.color || '#64748B',
          });
        }
      }
    }
    return base;
  }, [packTypes, selectedProduct]);

  const activePackMeta = useMemo(
    () => getStockPackMeta(selPackType, packTypes),
    [selPackType, packTypes],
  );

  const suggestedRate = selectedProduct
    ? getCustomerPackPrice(selectedProduct, selPackType, packTypes, selectedCustomer)
    : 0;

  const activeStock = getProductStockForPack(selectedProduct, selPackType, packTypes);

  const saleTotal = useMemo(
    () => Number(saleLines.reduce((sum, l) => sum + l.lineTotal, 0).toFixed(2)),
    [saleLines],
  );

  const effectivePaid = paidInput === '' ? saleTotal : Math.max(0, Number(paidInput) || 0);
  const effectiveDue = Math.max(0, Number((saleTotal - effectivePaid).toFixed(2)));
  const totalBillKg = useMemo(
    () =>
      Number(
        saleLines.reduce((sum, l) => sum + l.quantity * l.packSizeKg, 0).toFixed(2),
      ),
    [saleLines],
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const handleCustomerChange = (newCustId: string) => {
    setSaleCustomerId(newCustId);
    const cust = customers.find((c) => c.id === newCustId);
    setCustomerPhone(cust?.phone || '');
    setSaleLines((prev) =>
      prev.map((line) => {
        const prod = products.find((p) => p.id === line.productId);
        if (!prod) return line;
        const nextPrice = getCustomerPackPrice(prod, line.packType, packTypes, cust);
        return {
          ...line,
          unitPrice: nextPrice,
          lineTotal: Number((line.quantity * nextPrice).toFixed(2)),
        };
      }),
    );
  };

  const handleAddLine = () => {
    if (!selectedProduct) return;
    const stepMin = activePackMeta.isLoose ? 0.5 : 1;
    const qty = Math.max(stepMin, Number(selQty) || stepMin);
    const rate = Number(customRate) > 0 ? Number(customRate) : suggestedRate;
    const lineTotal = Number((qty * rate).toFixed(2));

    setSaleLines((prev) => {
      const idx = prev.findIndex(
        (l) => l.productId === selectedProduct.id && l.packType === selPackType && l.unitPrice === rate,
      );
      if (idx >= 0) {
        return prev.map((l, i) => {
          if (i !== idx) return l;
          const nextQty = Number((l.quantity + qty).toFixed(2));
          return {
            ...l,
            quantity: nextQty,
            lineTotal: Number((nextQty * l.unitPrice).toFixed(2)),
          };
        });
      }
      return [
        ...prev,
        {
          productId: selectedProduct.id,
          productName: selectedProduct.name,
          packType: selPackType,
          packLabel: activePackMeta.shortLabel,
          packSizeKg: activePackMeta.weightKg,
          quantity: qty,
          unitPrice: rate,
          lineTotal,
        },
      ];
    });
    setCustomRate('');
    setSelQty('1');
  };

  const updateLineQty = (idx: number, nextQty: number) => {
    setSaleLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const meta = getStockPackMeta(l.packType, packTypes);
        const minQ = meta.isLoose ? 0.5 : 1;
        const clamped = Math.max(minQ, Number(nextQty.toFixed(2)));
        return {
          ...l,
          quantity: clamped,
          lineTotal: Number((clamped * l.unitPrice).toFixed(2)),
        };
      }),
    );
  };

  const updateLineRate = (idx: number, nextRate: number) => {
    const clean = Math.max(0, nextRate);
    setSaleLines((prev) =>
      prev.map((l, i) =>
        i === idx
          ? {
              ...l,
              unitPrice: clean,
              lineTotal: Number((l.quantity * clean).toFixed(2)),
            }
          : l,
      ),
    );
  };

  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saleLines.length === 0) return;
    const cust = selectedCustomer;
    const finalName = cust ? cust.name : walkinName.trim() || 'Walk-in Customer';
    const finalPhone = customerPhone.trim() || cust?.phone || '';
    const paidAmount = Math.min(saleTotal, effectivePaid);
    const dueAmount = Math.max(0, Number((saleTotal - paidAmount).toFixed(2)));
    const channel: Sale['saleChannel'] = alsoCreateProdOrder ? 'customer_order' : 'home_loose';
    const paymentStatus: Sale['paymentStatus'] =
      dueAmount <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'pending';

    setBusy(true);
    try {
      const saleId = await recordSale(bizId, uid, products, cust, {
        saleChannel: channel,
        customerName: finalName,
        items: saleLines,
        paidAmount,
        paymentMode,
        notes: saleNotes,
        deductFromWarehouse: !alsoCreateProdOrder,
      });

      if (alsoCreateProdOrder) {
        for (const line of saleLines) {
          const batchKg = Number((line.quantity * line.packSizeKg).toFixed(2));
          await createProductionOrder(bizId, uid, {
            productId: line.productId,
            productName: line.productName,
            targetKg: batchKg,
            orderType: 'customer_order',
            customerId: cust?.id || '',
            customerName: finalName,
            notes: `Auto-created from Customer Bill: ${saleNotes || 'Fresh batch'}`,
          });
        }
      }

      const createdSale: Sale = {
        id: saleId,
        saleChannel: channel,
        feriTripId: '',
        customerId: cust?.id || '',
        customerName: finalName,
        customerPhone: finalPhone,
        items: saleLines,
        totalAmount: saleTotal,
        paidAmount,
        dueAmount,
        paymentStatus,
        notes: saleNotes,
        createdBy: uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const totalCustDue = cust
        ? Number(((cust.pendingDue || 0) + dueAmount).toFixed(2))
        : dueAmount > 0
          ? dueAmount
          : undefined;

      setActiveBill(
        buildBillDataFromSale(
          createdSale,
          businessName,
          packTypes,
          finalPhone,
          cust?.address,
          totalCustDue,
        ),
      );

      setSaleLines([]);
      setPaidInput('');
      setSaleNotes('');
      setAlsoCreateProdOrder(false);
      showToast('Bill saved! Ready to share on WhatsApp.');
    } finally {
      setBusy(false);
    }
  };

  const openBillFromHistory = (sale: Sale) => {
    const cust = customers.find((c) => c.id === sale.customerId);
    const phone = cust?.phone || sale.customerPhone || '';
    setActiveBill(
      buildBillDataFromSale(
        sale,
        businessName,
        packTypes,
        phone,
        cust?.address,
        cust ? cust.pendingDue : undefined,
      ),
    );
  };

  const handleDeleteSale = async (saleId: string) => {
    if (confirmDeleteId !== saleId) {
      setConfirmDeleteId(saleId);
      return;
    }
    setBusy(true);
    try {
      await deleteSaleRecord(bizId, saleId);
      setConfirmDeleteId(null);
      showToast('Sale entry deleted.');
    } finally {
      setBusy(false);
    }
  };

  const filteredSales = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return sales;
    return sales.filter((s) => {
      const cust = customers.find((c) => c.id === s.customerId);
      const hay = [
        s.customerName,
        cust?.phone || '',
        s.saleChannel,
        s.notes,
        ...s.items.map((i) => i.productName),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [sales, historySearch, customers]);

  const totalSalesSum = useMemo(
    () => sales.reduce((sum, s) => sum + s.totalAmount, 0),
    [sales],
  );
  const totalDueSum = useMemo(
    () => sales.reduce((sum, s) => sum + s.dueAmount, 0),
    [sales],
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#EFEBF5] rounded-xl overflow-x-auto max-w-full self-start">
          <button
            type="button"
            onClick={() => setTab('new_bill')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'new_bill'
                ? 'bg-white text-[#2B0854] shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Quick Sell / New Bill
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'history'
                ? 'bg-white text-[#2B0854] shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Sales History ({sales.length})
          </button>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-stone-600">
          <span>
            Billed:{' '}
            <strong className="text-stone-900">{formatCurrency(totalSalesSum)}</strong>
          </span>
          {totalDueSum > 0 && (
            <span>
              Pending:{' '}
              <strong className="text-red-700">{formatCurrency(totalDueSum)}</strong>
            </span>
          )}
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* TAB 1: QUICK SELL & WHATSAPP BILLING */}
      {tab === 'new_bill' && (
        <form
          onSubmit={handleSubmitSale}
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start"
        >
          {/* Left 8 Cols: Customer + Item Selector + Cart */}
          <div className="lg:col-span-8 space-y-4">
            {/* Step 1: Customer & WhatsApp Phone */}
            <div className="bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-display font-bold text-[#2B0854] flex items-center gap-2">
                  <User className="w-4 h-4 text-[#D97706]" />
                  1. Customer Details
                </h3>
                {selectedCustomer && selectedCustomer.pendingDue > 0 && (
                  <span className="text-xs font-mono tabular-nums font-semibold text-red-700">
                    Old Due: {formatCurrency(selectedCustomer.pendingDue)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className={saleCustomerId ? 'sm:col-span-2' : 'sm:col-span-1'}>
                  <label className="block text-xs font-medium text-stone-700">
                    Select Customer
                  </label>
                  <select
                    value={saleCustomerId}
                    onChange={(e) => handleCustomerChange(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
                  >
                    <option value="">Walk-in / Direct Cash Customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.phone ? ` · ${c.phone}` : ''}
                        {c.pendingDue > 0 ? ` (Due: ${formatCurrency(c.pendingDue)})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {!saleCustomerId && (
                  <div>
                    <label className="block text-xs font-medium text-stone-700">
                      Customer Name
                    </label>
                    <input
                      type="text"
                      value={walkinName}
                      onChange={(e) => setWalkinName(e.target.value)}
                      placeholder="Customer name"
                      className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    WhatsApp Number
                  </label>
                  <div className="relative mt-1">
                    <Phone className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-mono border border-[#DCD4E6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Step 2: Add Namkeen Item */}
            <div className="bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-display font-bold text-[#2B0854] flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#D97706]" />
                  2. Add Namkeen to Bill
                </h3>
                {selectedProduct && (
                  <span className="text-xs font-mono tabular-nums text-stone-600">
                    In Stock:{' '}
                    <strong className={activeStock.qty > 0 ? 'text-emerald-700' : 'text-amber-700'}>
                      {activeStock.qty} {activeStock.unit}
                    </strong>
                  </span>
                )}
              </div>

              {products.length === 0 ? (
                <p className="text-xs text-stone-500 py-4 text-center">
                  Add namkeen items in Inventory first to start billing.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700">Item</label>
                      <select
                        value={selProdId || products[0]?.id || ''}
                        onChange={(e) => setSelProdId(e.target.value)}
                        className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (Loose: {p.looseStockKg} kg · ₹{p.defaultPricePerKg}/kg)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700">
                        Packet / Size
                      </label>
                      <select
                        value={selPackType}
                        onChange={(e) => setSelPackType(e.target.value)}
                        className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
                      >
                        {packOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Quick Pack Chips for fast thumb selection */}
                  <div className="flex flex-wrap gap-1.5">
                    {packOptions.slice(0, 9).map((opt) => {
                      const active = selPackType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSelPackType(opt.value)}
                          className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl border inline-flex items-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-[#2B0854] text-white border-[#2B0854]'
                              : 'bg-[#FAF8FC] text-stone-800 border-[#E6DFEF] hover:border-[#2B0854]/40'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                            style={{ backgroundColor: opt.color }}
                          />
                          <span>{opt.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-5">
                      <label className="block text-xs font-medium text-stone-700">
                        Quantity ({activePackMeta.isLoose ? 'kg' : 'packets'})
                      </label>
                      <div className="mt-1 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const step = activePackMeta.isLoose ? 0.5 : 1;
                            const next = Math.max(step, (Number(selQty) || step) - step);
                            setSelQty(String(next));
                          }}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#DCD4E6] bg-[#FAF8FC] hover:bg-purple-50 text-stone-800"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={activePackMeta.isLoose ? '0.5' : '1'}
                          step={activePackMeta.isLoose ? '0.5' : '1'}
                          value={selQty}
                          onChange={(e) => setSelQty(e.target.value)}
                          className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-sm text-center font-mono font-bold border border-[#DCD4E6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const step = activePackMeta.isLoose ? 0.5 : 1;
                            const next = Number(((Number(selQty) || 0) + step).toFixed(2));
                            setSelQty(String(next));
                          }}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#DCD4E6] bg-[#FAF8FC] hover:bg-purple-50 text-stone-800"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium text-stone-700">
                        Rate ({activePackMeta.isLoose ? '₹/kg' : '₹/pkt'})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={customRate}
                        onChange={(e) => setCustomRate(e.target.value)}
                        placeholder={`Auto: ₹${suggestedRate}`}
                        className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD4E6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        onClick={handleAddLine}
                        className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold bg-[#2B0854] hover:bg-[#3A0E6E] text-white rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-4 h-4 text-[#F5D042]" />
                        Add to Bill
                      </button>
                    </div>
                  </div>

                  {/* Quick Qty Presets */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-stone-500 mr-1">Quick qty:</span>
                    {(activePackMeta.isLoose ? [0.5, 1, 2, 5, 10] : [1, 2, 5, 10, 20]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setSelQty(String(q))}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#E6DFEF] bg-[#FAF8FC] hover:bg-purple-50 font-mono font-semibold text-stone-800"
                      >
                        {q}
                        {activePackMeta.isLoose ? 'kg' : ''}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Step 3: Current Bill Cart */}
            <div className="bg-white border border-[#E6DFEF] rounded-2xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3 border-b border-[#ECE7F2] flex items-center justify-between gap-2">
                <h3 className="text-sm font-display font-bold text-stone-900">
                  Bill Items ({saleLines.length})
                </h3>
                {saleLines.length > 0 && (
                  <span className="text-xs font-mono tabular-nums text-stone-500">
                    Total Weight: <strong className="text-stone-900">{totalBillKg} kg</strong>
                  </span>
                )}
              </div>

              {saleLines.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-stone-500">
                  No items added to this bill yet. Pick an item above and tap &quot;Add to Bill&quot;.
                </div>
              ) : (
                <div className="divide-y divide-[#ECE7F2]">
                  {saleLines.map((line, i) => {
                    const meta = getStockPackMeta(line.packType, packTypes);
                    return (
                      <div
                        key={`${line.productId}-${line.packType}-${i}`}
                        className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-black/15"
                            style={{ backgroundColor: meta.color }}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-stone-900 truncate">
                              {line.productName}
                            </div>
                            <div className="text-xs text-stone-500">
                              {line.packLabel || meta.shortLabel}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateLineQty(i, line.quantity - (meta.isLoose ? 0.5 : 1))
                              }
                              className="min-h-[36px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#DCD4E6] bg-[#FAF8FC] text-stone-800"
                              aria-label="Decrease"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              min={meta.isLoose ? '0.5' : '1'}
                              step={meta.isLoose ? '0.5' : '1'}
                              value={line.quantity}
                              onChange={(e) => updateLineQty(i, Number(e.target.value) || 1)}
                              className="w-14 min-h-[36px] px-1 text-center text-xs font-mono font-bold border border-[#DCD4E6] rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateLineQty(i, line.quantity + (meta.isLoose ? 0.5 : 1))
                              }
                              className="min-h-[36px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#DCD4E6] bg-[#FAF8FC] text-stone-800"
                              aria-label="Increase"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1 text-xs text-stone-500">
                            <span>₹</span>
                            <input
                              type="number"
                              min="0"
                              value={line.unitPrice}
                              onChange={(e) => updateLineRate(i, Number(e.target.value) || 0)}
                              className="w-16 min-h-[36px] px-1.5 text-right text-xs font-mono border border-[#DCD4E6] rounded-lg text-stone-900"
                            />
                          </div>

                          <div className="min-w-[78px] text-right font-mono tabular-nums text-sm font-bold text-stone-900">
                            {formatCurrency(line.lineTotal)}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setSaleLines((prev) => prev.filter((_, idx) => idx !== i))
                            }
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-stone-400 hover:text-red-700 hover:bg-red-50"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right 4 Cols: Sticky Bill Summary & Save/WhatsApp */}
          <div className="lg:col-span-4 bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-5 space-y-4 lg:sticky lg:top-20 shadow-[0_6px_24px_rgba(43,8,84,0.06)]">
            <div className="border-b border-[#ECE7F2] pb-3.5">
              <div className="text-xs font-medium text-stone-500">Grand Total</div>
              <div className="mt-0.5 text-3xl font-display font-bold font-mono tabular-nums text-[#2B0854]">
                {formatCurrency(saleTotal)}
              </div>
              {selectedCustomer && (
                <div className="mt-1 text-xs text-stone-600">
                  {selectedCustomer.name}
                  {customerPhone ? ` · +91 ${customerPhone.replace(/^\+?91/, '')}` : ''}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-medium text-stone-700">Paid Today (₹)</label>
                {saleTotal > 0 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPaidInput(String(saleTotal));
                        setPaymentMode('cash');
                      }}
                      className="min-h-[30px] px-2 text-[11px] font-semibold bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 hover:bg-emerald-100"
                    >
                      Cash
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaidInput(String(saleTotal));
                        setPaymentMode('upi');
                      }}
                      className="min-h-[30px] px-2 text-[11px] font-semibold bg-purple-50 border border-purple-200 rounded-lg text-[#2B0854] hover:bg-purple-100"
                    >
                      UPI
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaidInput('0');
                        setPaymentMode('credit_bill');
                      }}
                      className="min-h-[30px] px-2 text-[11px] font-semibold bg-amber-50 border border-amber-200 rounded-lg text-amber-900 hover:bg-amber-100"
                    >
                      Credit
                    </button>
                  </div>
                )}
              </div>
              <input
                type="number"
                min="0"
                step="1"
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                placeholder={`Full: ${saleTotal}`}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono font-bold border border-[#DCD4E6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
              />
              <div className="mt-1.5 flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-stone-500">Pending Due</span>
                <span className={effectiveDue > 0 ? 'font-bold text-red-700' : 'font-semibold text-emerald-700'}>
                  {formatCurrency(effectiveDue)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) =>
                  setPaymentMode(e.target.value as 'cash' | 'upi' | 'bank' | 'credit_bill')
                }
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI / Online</option>
                <option value="bank">Bank Transfer</option>
                <option value="credit_bill">Full Credit (Khata)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Bill Note</label>
              <input
                type="text"
                value={saleNotes}
                onChange={(e) => setSaleNotes(e.target.value)}
                placeholder="Optional note on bill"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-stone-600 cursor-pointer py-1">
              <input
                type="checkbox"
                checked={alsoCreateProdOrder}
                onChange={(e) => setAlsoCreateProdOrder(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-stone-300 text-[#2B0854]"
              />
              <span>
                Also send to Production Queue as fresh batch
                {totalBillKg > 0 ? ` (${formatBesanKata(totalBillKg)})` : ''}
              </span>
            </label>

            {permissions.salesWrite ? (
              <button
                type="submit"
                disabled={busy || saleLines.length === 0}
                className="w-full min-h-[48px] px-4 py-3 text-sm font-semibold bg-[#D97706] hover:bg-amber-700 text-white rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 shadow-sm"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>
                  {busy ? 'Saving Bill...' : 'Save Bill & Share on WhatsApp'}
                </span>
              </button>
            ) : (
              <div className="text-xs text-stone-500 text-center py-2">
                View-only access for billing.
              </div>
            )}
          </div>
        </form>
      )}

      {/* TAB 2: SALES HISTORY */}
      {tab === 'history' && (
        <div className="space-y-3.5">
          <div className="relative sm:max-w-sm">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search customer, phone, item..."
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-white border border-[#E6DFEF] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2B0854]"
            />
          </div>

          <div className="bg-white border border-[#E6DFEF] rounded-2xl overflow-hidden">
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#ECE7F2]">
              {filteredSales.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-stone-500">
                  No sales recorded yet.
                </div>
              ) : (
                filteredSales.map((sale) => {
                  const cust = customers.find((c) => c.id === sale.customerId);
                  return (
                    <div key={sale.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-stone-900 truncate">
                            {sale.customerName}
                          </div>
                          <div className="text-xs text-stone-500 capitalize">
                            {sale.saleChannel.replace('_', ' ')}
                            {cust?.phone ? ` · ${cust.phone}` : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono tabular-nums font-bold text-sm text-stone-900">
                            {formatCurrency(sale.totalAmount)}
                          </div>
                          <div
                            className={`text-[11px] font-semibold capitalize ${
                              sale.paymentStatus === 'paid'
                                ? 'text-emerald-700'
                                : sale.paymentStatus === 'partial'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {sale.paymentStatus}
                          </div>
                        </div>
                      </div>

                      <div className="text-xs text-stone-600 leading-relaxed">
                        {sale.items
                          .map((i) => {
                            const meta = getStockPackMeta(i.packType, packTypes);
                            return `${i.productName} · ${i.packLabel || meta.shortLabel} (${i.quantity} ${meta.isLoose ? 'kg' : 'pkt'})`;
                          })
                          .join(', ')}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0ECF6]">
                        <div className="text-xs font-mono tabular-nums space-x-3">
                          <span className="text-emerald-700">
                            Paid {formatCurrency(sale.paidAmount)}
                          </span>
                          {sale.dueAmount > 0 && (
                            <span className="text-red-700 font-semibold">
                              Due {formatCurrency(sale.dueAmount)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openBillFromHistory(sale)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Bill
                          </button>
                          {permissions.salesDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSale(sale.id)}
                              className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center ${
                                confirmDeleteId === sale.id
                                  ? 'bg-red-700 text-white'
                                  : 'text-stone-400 hover:text-red-700 hover:bg-red-50'
                              }`}
                            >
                              {confirmDeleteId === sale.id ? 'Confirm?' : <Trash2 className="w-4 h-4" />}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6DFEF] bg-[#FAF8FC] text-xs font-medium text-stone-500">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-3">Channel</th>
                    <th className="py-3 px-3">Items</th>
                    <th className="py-3 px-3 text-right">Total</th>
                    <th className="py-3 px-3 text-right">Paid</th>
                    <th className="py-3 px-3 text-right">Due</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE7F2] text-sm">
                  {filteredSales.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-xs text-stone-500">
                        No sales recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredSales.map((sale) => {
                      const cust = customers.find((c) => c.id === sale.customerId);
                      return (
                        <tr key={sale.id} className="hover:bg-[#FAF8FC]">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-stone-900">{sale.customerName}</div>
                            {cust?.phone && (
                              <div className="text-[11px] font-mono text-stone-500">{cust.phone}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs text-stone-600 capitalize">
                            {sale.saleChannel.replace('_', ' ')}
                          </td>
                          <td className="py-3 px-3 text-xs text-stone-600">
                            {sale.items
                              .map((i) => {
                                const meta = getStockPackMeta(i.packType, packTypes);
                                return `${i.productName} (${i.packLabel || meta.shortLabel} × ${i.quantity})`;
                              })
                              .join(', ')}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                            {formatCurrency(sale.totalAmount)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                            {formatCurrency(sale.paidAmount)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700">
                            {formatCurrency(sale.dueAmount)}
                          </td>
                          <td className="py-3 px-3 text-xs font-semibold capitalize">
                            <span
                              className={
                                sale.paymentStatus === 'paid'
                                  ? 'text-emerald-700'
                                  : sale.paymentStatus === 'partial'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                              }
                            >
                              {sale.paymentStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openBillFromHistory(sale)}
                                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                Bill
                              </button>
                              {permissions.salesDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSale(sale.id)}
                                  className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center ${
                                    confirmDeleteId === sale.id
                                      ? 'bg-red-700 text-white'
                                      : 'text-stone-400 hover:text-red-700 hover:bg-red-50'
                                  }`}
                                  title="Delete sale"
                                >
                                  {confirmDeleteId === sale.id ? 'Confirm?' : <Trash2 className="w-3.5 h-3.5" />}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Bill Image Modal */}
      <BillShareModal bill={activeBill} onClose={() => setActiveBill(null)} />
    </div>
  );
};
