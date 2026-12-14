import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Home,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  createFeriTrip,
  createProductionOrder,
  deleteFeriTrip,
  deleteSaleRecord,
  recordSale,
  settleFeriTrip,
  todayIsoDate,
} from '../lib/businessService';
import {
  Customer,
  FeriLoadItem,
  FeriTrip,
  PACK_TYPE_META,
  PermissionMap,
  Product,
  Sale,
  SaleLineItem,
  StockPackType,
  formatCurrency,
} from '../types/business';
import { BottomSheetModal } from './BottomSheetModal';

interface SalesAndFeriViewProps {
  bizId: string;
  uid: string;
  permissions: PermissionMap;
  products: Product[];
  customers: Customer[];
  feriTrips: FeriTrip[];
  sales: Sale[];
}

function getCustomerPackPrice(
  product: Product,
  packType: StockPackType,
  customer?: Customer,
): number {
  const ratePerKg =
    (customer && customer.customPrices[product.id] > 0
      ? customer.customPrices[product.id]
      : product.defaultPricePerKg) || 0;
  return Number((ratePerKg * PACK_TYPE_META[packType].weightKg).toFixed(2));
}

export const SalesAndFeriView: React.FC<SalesAndFeriViewProps> = ({
  bizId,
  uid,
  permissions,
  products,
  customers,
  feriTrips,
  sales,
}) => {
  const [tab, setTab] = useState<'feri' | 'home_loose' | 'orders_history'>(
    permissions.feriView ? 'feri' : 'home_loose',
  );

  // Feri Load Modal
  const [loadOpen, setLoadOpen] = useState(false);
  const [tripDate, setTripDate] = useState(todayIsoDate());
  const [driverName, setDriverName] = useState('');
  const [routeArea, setRouteArea] = useState('');
  const [tripNotes, setTripNotes] = useState('');
  const [loadItems, setLoadItems] = useState<FeriLoadItem[]>([]);
  const [selProdId, setSelProdId] = useState(products[0]?.id || '');
  const [selPackType, setSelPackType] = useState<StockPackType>('plain_05kg');
  const [selLoadQty, setSelLoadQty] = useState('10');

  // Sale Modal / Home Loose State
  const [saleModalTrip, setSaleModalTrip] = useState<FeriTrip | null>(null);
  const [saleCustomerId, setSaleCustomerId] = useState('');
  const [walkinName, setWalkinName] = useState('Walk-in Customer');
  const [saleLines, setSaleLines] = useState<SaleLineItem[]>([]);
  const [paidInput, setPaidInput] = useState('0');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'upi' | 'bank' | 'credit_bill'>('cash');
  const [saleNotes, setSaleNotes] = useState('');
  const [alsoCreateProdOrder, setAlsoCreateProdOrder] = useState(false);

  const [homeProdId, setHomeProdId] = useState(products[0]?.id || '');
  const [homePackType, setHomePackType] = useState<StockPackType>('loose_kg');
  const [homeKg, setHomeKg] = useState('1');
  const [homeCustomRate, setHomeCustomRate] = useState('');

  // Feri Settle Modal
  const [settleTrip, setSettleTrip] = useState<FeriTrip | null>(null);
  const [settleItems, setSettleItems] = useState<FeriLoadItem[]>([]);
  const [settleCash, setSettleCash] = useState('0');
  const [settleCredit, setSettleCredit] = useState('0');
  const [settleNotes, setSettleNotes] = useState('');

  const [busy, setBusy] = useState(false);

  const addLoadItem = () => {
    const prod = products.find((p) => p.id === (selProdId || products[0]?.id));
    const qty = Number(selLoadQty);
    if (!prod || !qty || qty <= 0) return;
    const meta = PACK_TYPE_META[selPackType];
    const unitPrice = getCustomerPackPrice(prod, selPackType);
    const key = `${prod.id}__${selPackType}`;

    setLoadItems((prev) => {
      const existing = prev.find((i) => i.itemKey === key);
      if (existing) {
        return prev.map((i) =>
          i.itemKey === key
            ? { ...i, loadedQty: i.loadedQty + qty, returnedQty: i.returnedQty + qty }
            : i,
        );
      }
      return [
        ...prev,
        {
          itemKey: key,
          productId: prod.id,
          productName: prod.name,
          packType: selPackType,
          packSizeKg: meta.weightKg,
          loadedQty: qty,
          soldQty: 0,
          returnedQty: qty,
          unitPrice,
        },
      ];
    });
  };

  const handleCreateFeriLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverName.trim() || !routeArea.trim() || loadItems.length === 0) return;
    setBusy(true);
    try {
      await createFeriTrip(bizId, uid, products, {
        tripDate,
        driverName,
        routeArea,
        loadedItems: loadItems,
        notes: tripNotes,
      });
      setLoadOpen(false);
      setLoadItems([]);
      setDriverName('');
      setRouteArea('');
      setTripNotes('');
    } finally {
      setBusy(false);
    }
  };

  const openFeriSale = (trip: FeriTrip) => {
    setSaleModalTrip(trip);
    setSaleCustomerId(customers[0]?.id || '');
    setWalkinName('Route Cash Customer');
    setSaleLines([]);
    setPaidInput('0');
    setPaymentMode('cash');
    setSaleNotes('');
  };

  const addFeriSaleLine = (loaded: FeriLoadItem) => {
    const cust = customers.find((c) => c.id === saleCustomerId);
    const prod = products.find((p) => p.id === loaded.productId);
    const unitPrice = prod
      ? getCustomerPackPrice(prod, loaded.packType, cust)
      : loaded.unitPrice;

    setSaleLines((prev) => {
      const idx = prev.findIndex(
        (l) => l.productId === loaded.productId && l.packType === loaded.packType,
      );
      if (idx >= 0) {
        return prev.map((l, i) =>
          i === idx
            ? {
                ...l,
                quantity: l.quantity + 1,
                lineTotal: Number(((l.quantity + 1) * l.unitPrice).toFixed(2)),
              }
            : l,
        );
      }
      return [
        ...prev,
        {
          productId: loaded.productId,
          productName: loaded.productName,
          packType: loaded.packType,
          packSizeKg: loaded.packSizeKg,
          quantity: 1,
          unitPrice,
          lineTotal: unitPrice,
        },
      ];
    });
  };

  const handleCustomerChange = (newCustId: string) => {
    setSaleCustomerId(newCustId);
    const cust = customers.find((c) => c.id === newCustId);
    setSaleLines((prev) =>
      prev.map((line) => {
        const prod = products.find((p) => p.id === line.productId);
        if (!prod) return line;
        const nextPrice = getCustomerPackPrice(prod, line.packType, cust);
        return {
          ...line,
          unitPrice: nextPrice,
          lineTotal: Number((line.quantity * nextPrice).toFixed(2)),
        };
      }),
    );
  };

  const handleSubmitSale = async (
    channel: 'feri' | 'home_loose' | 'customer_order',
    deductFromWarehouse: boolean,
  ) => {
    if (saleLines.length === 0) return;
    const cust = customers.find((c) => c.id === saleCustomerId);
    const total = Number(saleLines.reduce((s, l) => s + l.lineTotal, 0).toFixed(2));
    const paid = paidInput === '' ? total : Number(paidInput) || 0;

    setBusy(true);
    try {
      await recordSale(bizId, uid, products, cust, {
        saleChannel: channel,
        feriTripId: saleModalTrip?.id,
        activeFeriTrip: saleModalTrip || undefined,
        customerName: cust ? cust.name : walkinName,
        items: saleLines,
        paidAmount: paid,
        paymentMode,
        notes: saleNotes,
        deductFromWarehouse,
      });

      if (channel === 'customer_order' && alsoCreateProdOrder) {
        for (const line of saleLines) {
          await createProductionOrder(bizId, uid, {
            productId: line.productId,
            productName: line.productName,
            targetKg: Number((line.quantity * line.packSizeKg).toFixed(2)),
            orderType: 'customer_order',
            customerId: cust?.id || '',
            customerName: cust?.name || walkinName,
            notes: `Auto-created from Customer Order: ${saleNotes || 'Fresh batch'}`,
          });
        }
      }

      setSaleModalTrip(null);
      setSaleLines([]);
      setPaidInput('0');
      setSaleNotes('');
    } finally {
      setBusy(false);
    }
  };

  const addHomeLooseLine = () => {
    const prod = products.find((p) => p.id === (homeProdId || products[0]?.id));
    const qty = Math.max(homePackType === 'loose_kg' ? 0.5 : 1, Number(homeKg) || 1);
    if (!prod) return;
    const cust = customers.find((c) => c.id === saleCustomerId);
    const meta = PACK_TYPE_META[homePackType];
    const rate =
      Number(homeCustomRate) > 0
        ? Number(homeCustomRate)
        : getCustomerPackPrice(prod, homePackType, cust);

    setSaleLines((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        packType: homePackType,
        packSizeKg: meta.weightKg,
        quantity: qty,
        unitPrice: rate,
        lineTotal: Number((qty * rate).toFixed(2)),
      },
    ]);
    setHomeCustomRate('');
  };

  const openSettleModal = (trip: FeriTrip) => {
    setSettleTrip(trip);
    setSettleItems(trip.loadedItems.map((i) => ({ ...i })));
    setSettleCash(String(trip.cashCollected));
    setSettleCredit(String(trip.creditGiven));
    setSettleNotes(trip.notes);
  };

  const handleSettleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTrip) return;
    setBusy(true);
    try {
      await settleFeriTrip(
        bizId,
        settleTrip,
        products,
        settleItems,
        Number(settleCash) || 0,
        Number(settleCredit) || 0,
        settleNotes,
      );
      setSettleTrip(null);
    } finally {
      setBusy(false);
    }
  };

  const saleTotal = saleLines.reduce((s, l) => s + l.lineTotal, 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EAE7DF] rounded-xl overflow-x-auto max-w-full no-scrollbar">
          {permissions.feriView && (
            <button
              type="button"
              onClick={() => setTab('feri')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                tab === 'feri'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              Feri Load & Route ({feriTrips.length})
            </button>
          )}
          {permissions.salesView && (
            <button
              type="button"
              onClick={() => {
                setTab('home_loose');
                setSaleLines([]);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                tab === 'home_loose'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              Customer Billing &amp; Loose
            </button>
          )}
          {permissions.salesView && (
            <button
              type="button"
              onClick={() => setTab('orders_history')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                tab === 'orders_history'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Sales Ledger ({sales.length})
            </button>
          )}
        </div>

        {tab === 'feri' && permissions.feriWrite && (
          <button
            type="button"
            onClick={() => {
              setSelProdId(products[0]?.id || '');
              setLoadItems([]);
              setLoadOpen(true);
            }}
            disabled={products.length === 0}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            First Load Feri
          </button>
        )}
      </div>

      {/* FERI TRIPS */}
      {tab === 'feri' && (
        <div className="space-y-4">
          {feriTrips.length === 0 ? (
            <div className="bg-white border border-[#E7E4DC] rounded-2xl p-10 sm:p-12 text-center text-xs text-stone-500">
              No Feri trips logged yet. Tap &quot;First Load Feri&quot; to load packets/loose stock onto a vehicle and check what sells on route.
            </div>
          ) : (
            feriTrips.map((trip) => {
              const soldPct =
                trip.totalLoadedValue > 0
                  ? Math.min(100, Math.round((trip.totalSoldValue / trip.totalLoadedValue) * 100))
                  : 0;

              return (
                <div key={trip.id} className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4 border-b border-[#ECE9E1] pb-4">
                    <div>
                      <div className="text-base font-display font-bold text-stone-900">
                        {trip.routeArea} · {trip.driverName}
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5 font-mono">
                        {trip.tripDate} ·{' '}
                        <span
                          className={
                            trip.status === 'returned_settled'
                              ? 'text-emerald-700 font-sans font-semibold'
                              : 'text-amber-700 font-sans font-semibold'
                          }
                        >
                          {trip.status === 'returned_settled'
                            ? '03. Returned & Settled'
                            : '02. On Feri Route'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {permissions.feriWrite && trip.status !== 'returned_settled' && (
                        <>
                          <button
                            type="button"
                            onClick={() => openFeriSale(trip)}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 whitespace-nowrap shrink-0"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            Record Route Sale
                          </button>
                          <button
                            type="button"
                            onClick={() => openSettleModal(trip)}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800 whitespace-nowrap shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Check & Settle
                          </button>
                        </>
                      )}
                      {permissions.feriDelete && (
                        <button
                          type="button"
                          onClick={() => deleteFeriTrip(bizId, trip.id)}
                          className="p-2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-stone-400 hover:text-red-700 rounded-xl hover:bg-red-50"
                          title="Delete Feri Trip"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Sell-Through Progress */}
                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="text-stone-500">Route Sell-Through</span>
                      <span className="font-mono tabular-nums font-semibold text-stone-900 text-right">
                        {soldPct}% ({formatCurrency(trip.totalSoldValue)} /{' '}
                        {formatCurrency(trip.totalLoadedValue)})
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#EAE7DF] rounded-full overflow-hidden">
                      <div style={{ width: `${soldPct}%` }} className="h-full bg-emerald-700" />
                    </div>
                  </div>

                  {/* Mobile Loaded Items Cards */}
                  <div className="sm:hidden mt-4 divide-y divide-[#ECE9E1] border border-[#ECE9E1] rounded-xl">
                    {trip.loadedItems.map((item) => (
                      <div key={item.itemKey} className="p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-stone-900">
                            {item.productName} · {PACK_TYPE_META[item.packType].shortLabel}
                          </span>
                          <span className="text-xs font-mono tabular-nums text-stone-500">
                            {formatCurrency(item.unitPrice)}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                          <div>
                            <span className="text-[10px] text-stone-500 block font-sans">Loaded</span>
                            <span className="font-semibold text-stone-900">{item.loadedQty}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-stone-500 block font-sans">Sold</span>
                            <span className="font-bold text-emerald-700">{item.soldQty}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-stone-500 block font-sans">Leftover</span>
                            <span className="font-semibold text-amber-700">{item.returnedQty}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Loaded Items Table */}
                  <div className="hidden sm:block mt-4 overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="text-stone-500 border-b border-[#ECE9E1]">
                          <th className="py-2 pr-3">Item & Pack</th>
                          <th className="py-2 px-3 text-right">Loaded</th>
                          <th className="py-2 px-3 text-right">Sold</th>
                          <th className="py-2 px-3 text-right">Left / Returned</th>
                          <th className="py-2 pl-3 text-right">Est. Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECE9E1]">
                        {trip.loadedItems.map((item) => (
                          <tr key={item.itemKey}>
                            <td className="py-2.5 pr-3 font-semibold text-stone-800">
                              {item.productName} · {PACK_TYPE_META[item.packType].shortLabel}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {item.loadedQty}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-bold">
                              {item.soldQty}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 font-semibold">
                              {item.returnedQty}
                            </td>
                            <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-stone-600">
                              {formatCurrency(item.unitPrice)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#ECE9E1] flex flex-wrap gap-4 sm:gap-6 text-xs">
                    <div>
                      <span className="text-stone-500">Cash Collected: </span>
                      <span className="font-mono tabular-nums font-bold text-stone-900">
                        {formatCurrency(trip.cashCollected)}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-500">Credit Given: </span>
                      <span className="font-mono tabular-nums font-bold text-amber-700">
                        {formatCurrency(trip.creditGiven)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* HOME LOOSE SELLING (1KG+) & CUSTOM ORDERS */}
      {tab === 'home_loose' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
          <div className="lg:col-span-2 bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div>
              <h3 className="text-base font-display font-bold text-stone-900">
                Customer Billing, Packed Pouches &amp; Home Loose (1 kg+)
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Select a customer to apply their custom rates, add loose kg or packed 0.5kg/1kg pouches, and record cash, UPI, or Khata dues.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Customer (Applies Custom Rate)
                </label>
                <select
                  value={saleCustomerId}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                >
                  <option value="">Walk-in Customer (Base Price)</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.pendingDue > 0 ? `(Due: ${formatCurrency(c.pendingDue)})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              {!saleCustomerId && (
                <div>
                  <label className="block text-xs font-medium text-stone-700">Customer Name</label>
                  <input
                    type="text"
                    value={walkinName}
                    onChange={(e) => setWalkinName(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
                  />
                </div>
              )}
            </div>

            <div className="border-t border-[#ECE9E1] pt-4">
              <div className="text-xs font-semibold text-stone-700 mb-2">
                Add Item to Bill (Loose kg or Packed Pouches)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <select
                  value={homeProdId || products[0]?.id || ''}
                  onChange={(e) => setHomeProdId(e.target.value)}
                  className="sm:col-span-4 min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Loose: {p.looseStockKg} kg · ₹{p.defaultPricePerKg}/kg)
                    </option>
                  ))}
                </select>
                <select
                  value={homePackType}
                  onChange={(e) => setHomePackType(e.target.value as StockPackType)}
                  className="sm:col-span-3 min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                >
                  {(Object.keys(PACK_TYPE_META) as StockPackType[]).map((k) => (
                    <option key={k} value={k}>
                      {PACK_TYPE_META[k].shortLabel}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={homePackType === 'loose_kg' ? '0.5' : '1'}
                  step={homePackType === 'loose_kg' ? '0.5' : '1'}
                  value={homeKg}
                  onChange={(e) => setHomeKg(e.target.value)}
                  placeholder={homePackType === 'loose_kg' ? 'Kg' : 'Packets'}
                  className="sm:col-span-2 min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                />
                <div className="sm:col-span-3 flex gap-2">
                  <input
                    type="number"
                    min="0"
                    value={homeCustomRate}
                    onChange={(e) => setHomeCustomRate(e.target.value)}
                    placeholder={homePackType === 'loose_kg' ? '₹/kg' : '₹/pkt'}
                    className="w-full min-h-[44px] px-2.5 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={addHomeLooseLine}
                    className="px-4 py-2 min-h-[44px] text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {saleLines.length > 0 && (
              <div className="border border-[#E7E4DC] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[340px]">
                  <thead className="bg-[#FAF9F6] border-b border-[#E7E4DC] text-stone-500">
                    <tr>
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3 text-right">Qty / Kg</th>
                      <th className="py-2.5 px-3 text-right">Rate</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                      <th className="py-2.5 px-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE9E1]">
                    {saleLines.map((line, i) => (
                      <tr key={`${line.productId}-${i}`}>
                        <td className="py-2.5 px-3 font-semibold text-stone-900">
                          {line.productName} ({PACK_TYPE_META[line.packType].shortLabel})
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {line.quantity} {line.packType === 'loose_kg' ? 'kg' : 'pkt'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatCurrency(line.unitPrice)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold">
                          {formatCurrency(line.lineTotal)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setSaleLines((prev) => prev.filter((_, idx) => idx !== i))
                            }
                            className="px-2 py-1 text-stone-400 hover:text-red-700"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E7E4DC] rounded-2xl p-4 sm:p-6 space-y-4 h-fit">
            <h3 className="text-sm font-display font-bold text-stone-900">Bill & Payment</h3>
            <div className="flex items-center justify-between border-b border-[#ECE9E1] pb-3">
              <span className="text-xs text-stone-500">Total Bill</span>
              <span className="text-xl font-display font-bold font-mono tabular-nums text-stone-900">
                {formatCurrency(saleTotal)}
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-stone-700">Paid Today (₹)</label>
                {saleTotal > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaidInput(String(saleTotal))}
                      className="min-h-[32px] px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-lg hover:bg-stone-100 text-stone-800"
                    >
                      Full Cash
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaidInput('0');
                        setPaymentMode('credit_bill');
                      }}
                      className="min-h-[32px] px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-lg hover:bg-stone-100 text-amber-800"
                    >
                      All Credit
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
                placeholder={String(saleTotal)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
              />
              <div className="mt-1 text-[11px] text-stone-500 font-mono">
                Pending Due: {formatCurrency(Math.max(0, saleTotal - (Number(paidInput) || 0)))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) =>
                  setPaymentMode(e.target.value as 'cash' | 'upi' | 'bank' | 'credit_bill')
                }
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
                <option value="credit_bill">Full Credit (Khata)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Notes</label>
              <input
                type="text"
                value={saleNotes}
                onChange={(e) => setSaleNotes(e.target.value)}
                placeholder="Home loose pack / special order note"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-stone-600 cursor-pointer py-1">
              <input
                type="checkbox"
                checked={alsoCreateProdOrder}
                onChange={(e) => setAlsoCreateProdOrder(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-stone-300 text-amber-600"
              />
              <span>
                Also send to Production Queue as a fresh Customer-Ordered batch
              </span>
            </label>

            {permissions.salesWrite && (
              <div className="pt-2">
                <button
                  type="button"
                  disabled={busy || saleLines.length === 0}
                  onClick={() =>
                    handleSubmitSale(
                      alsoCreateProdOrder ? 'customer_order' : 'home_loose',
                      !alsoCreateProdOrder,
                    )
                  }
                  className="w-full min-h-[44px] py-2.5 px-4 text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700 disabled:opacity-50"
                >
                  {busy
                    ? 'Recording...'
                    : alsoCreateProdOrder
                      ? 'Save Custom Order & Assign Production'
                      : 'Complete Home Loose Sale'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SALES HISTORY */}
      {tab === 'orders_history' && (
        <div className="bg-white border border-[#E7E4DC] rounded-2xl overflow-hidden">
          {/* Mobile Sales Cards */}
          <div className="md:hidden divide-y divide-[#ECE9E1]">
            {sales.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-stone-500">
                No sales recorded yet.
              </div>
            ) : (
              sales.map((sale) => (
                <div key={sale.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-stone-900 truncate">{sale.customerName}</div>
                      <div className="text-xs text-stone-500 capitalize">
                        {sale.saleChannel.replace('_', ' ')} ·{' '}
                        <span
                          className={
                            sale.paymentStatus === 'paid'
                              ? 'text-emerald-700 font-semibold'
                              : sale.paymentStatus === 'partial'
                                ? 'text-amber-700 font-semibold'
                                : 'text-red-700 font-semibold'
                          }
                        >
                          {sale.paymentStatus}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums font-bold text-sm text-stone-900">
                        {formatCurrency(sale.totalAmount)}
                      </span>
                      {permissions.salesDelete && (
                        <button
                          type="button"
                          onClick={() => deleteSaleRecord(bizId, sale.id)}
                          className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-stone-400 hover:text-red-700 rounded-lg hover:bg-red-50"
                          title="Delete sale"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-stone-600 leading-relaxed">
                    {sale.items
                      .map((i) => `${i.productName} (${i.quantity} ${i.packType === 'loose_kg' ? 'kg' : 'pkt'})`)
                      .join(', ')}
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-1 border-t border-[#F0EDE5]">
                    <span className="text-emerald-700">Paid: {formatCurrency(sale.paidAmount)}</span>
                    <span className="text-amber-700 font-semibold">Due: {formatCurrency(sale.dueAmount)}</span>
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
                  <th className="py-3 px-3">Channel</th>
                  <th className="py-3 px-3">Items</th>
                  <th className="py-3 px-3 text-right">Total</th>
                  <th className="py-3 px-3 text-right">Paid</th>
                  <th className="py-3 px-3 text-right">Due</th>
                  <th className="py-3 px-3">Status</th>
                  {permissions.salesDelete && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1] text-sm">
                {sales.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-stone-500">
                      No sales recorded yet.
                    </td>
                  </tr>
                ) : (
                  sales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 font-semibold text-stone-900">
                        {sale.customerName}
                      </td>
                      <td className="py-3 px-3 text-xs text-stone-600 capitalize">
                        {sale.saleChannel.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-3 text-xs text-stone-600">
                        {sale.items
                          .map((i) => `${i.productName} (${i.quantity} ${i.packType === 'loose_kg' ? 'kg' : 'pkt'})`)
                          .join(', ')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                        {formatCurrency(sale.totalAmount)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                        {formatCurrency(sale.paidAmount)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700">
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
                      {permissions.salesDelete && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => deleteSaleRecord(bizId, sale.id)}
                            className="p-2 text-stone-400 hover:text-red-700 rounded-md hover:bg-red-50"
                            title="Delete sale"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      )}

      {/* MODAL: FIRST LOAD FERI */}
      <BottomSheetModal
        open={loadOpen}
        onClose={() => setLoadOpen(false)}
        maxWidthClass="max-w-2xl"
        title="First Load Feri Vehicle"
        subtitle="Load packed packets or loose stock onto the route vehicle; unsold leftovers return on settlement."
      >
        <form onSubmit={handleCreateFeriLoad} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">Trip Date</label>
              <input
                type="date"
                required
                value={tripDate}
                onChange={(e) => setTripDate(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Driver / Salesman</label>
              <input
                type="text"
                required
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="e.g., Rameshbhai"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Feri Route Area</label>
              <input
                type="text"
                required
                value={routeArea}
                onChange={(e) => setRouteArea(e.target.value)}
                placeholder="e.g., City East Shops"
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>
          </div>

          <div className="border-t border-[#ECE9E1] pt-3">
            <div className="text-xs font-semibold text-stone-700 mb-2">Add Items to Load</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={selProdId}
                onChange={(e) => setSelProdId(e.target.value)}
                className="min-h-[44px] px-2.5 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={selPackType}
                onChange={(e) => setSelPackType(e.target.value as StockPackType)}
                className="min-h-[44px] px-2.5 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
              >
                {(Object.keys(PACK_TYPE_META) as StockPackType[]).map((k) => (
                  <option key={k} value={k}>
                    {PACK_TYPE_META[k].label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                step="0.5"
                value={selLoadQty}
                onChange={(e) => setSelLoadQty(e.target.value)}
                placeholder="Qty"
                className="min-h-[44px] px-2.5 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
              />
              <button
                type="button"
                onClick={addLoadItem}
                className="min-h-[44px] px-3 py-2 text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800"
              >
                Add to Load
              </button>
            </div>

            {loadItems.length > 0 && (
              <div className="mt-3 border border-[#E7E4DC] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[320px]">
                  <thead className="bg-[#FAF9F6] border-b border-[#E7E4DC] text-stone-500">
                    <tr>
                      <th className="py-2 px-3">Item & Pack</th>
                      <th className="py-2 px-3 text-right">Load Qty</th>
                      <th className="py-2 px-3 text-right">Est. Value</th>
                      <th className="py-2 px-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE9E1]">
                    {loadItems.map((li) => (
                      <tr key={li.itemKey}>
                        <td className="py-2 px-3 font-semibold">
                          {li.productName} · {PACK_TYPE_META[li.packType].shortLabel}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{li.loadedQty}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatCurrency(li.loadedQty * li.unitPrice)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setLoadItems((prev) =>
                                prev.filter((x) => x.itemKey !== li.itemKey),
                              )
                            }
                            className="min-h-[36px] px-2.5 py-1 text-red-700 hover:underline rounded-lg"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">Trip Note</label>
            <input
              type="text"
              value={tripNotes}
              onChange={(e) => setTripNotes(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLoadOpen(false)}
              className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl hover:bg-[#FAF9F6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || loadItems.length === 0}
              className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700 disabled:opacity-50"
            >
              {busy ? 'Loading...' : 'Start Feri Trip'}
            </button>
          </div>
        </form>
      </BottomSheetModal>

      {/* MODAL: RECORD ROUTE SALE ON FERI */}
      <BottomSheetModal
        open={Boolean(saleModalTrip)}
        onClose={() => setSaleModalTrip(null)}
        maxWidthClass="max-w-2xl"
        title={saleModalTrip ? `Record Route Sale · ${saleModalTrip.routeArea}` : ''}
        subtitle="Tap loaded items below and adjust quantities with +/- steppers"
      >
        {saleModalTrip && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">Customer</label>
                <select
                  value={saleCustomerId}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              {!saleCustomerId && (
                <div>
                  <label className="block text-xs font-medium text-stone-700">Name</label>
                  <input
                    type="text"
                    value={walkinName}
                    onChange={(e) => setWalkinName(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
                  />
                </div>
              )}
            </div>

            <div>
              <div className="text-xs font-semibold text-stone-700 mb-2">
                Tap Loaded Stock to Add to Customer Bill
              </div>
              <div className="flex flex-wrap gap-2">
                {saleModalTrip.loadedItems
                  .filter((li) => li.returnedQty > 0)
                  .map((li) => (
                    <button
                      key={li.itemKey}
                      type="button"
                      onClick={() => addFeriSaleLine(li)}
                      className="px-3 py-2 min-h-[44px] text-xs font-semibold border border-[#DCD8CE] bg-[#FAF9F6] rounded-xl hover:bg-stone-100 text-left"
                    >
                      + {li.productName} · {PACK_TYPE_META[li.packType].shortLabel} (Left: {li.returnedQty})
                    </button>
                  ))}
              </div>
            </div>

            {saleLines.length > 0 && (
              <div className="border border-[#E7E4DC] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[340px]">
                  <thead className="bg-[#FAF9F6] border-b border-[#E7E4DC] text-stone-500">
                    <tr>
                      <th className="py-2 px-3">Item</th>
                      <th className="py-2 px-2 text-center">Qty</th>
                      <th className="py-2 px-2 text-right">Price</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE9E1]">
                    {saleLines.map((l, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-medium">
                          {l.productName} ({PACK_TYPE_META[l.packType].shortLabel})
                        </td>
                        <td className="py-2 px-2">
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const q = Math.max(0.5, Number((l.quantity - 1).toFixed(2)));
                                setSaleLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? { ...x, quantity: q, lineTotal: Number((q * x.unitPrice).toFixed(2)) }
                                      : x,
                                  ),
                                );
                              }}
                              className="min-h-[38px] min-w-[34px] flex items-center justify-center border border-[#DCD8CE] rounded-lg bg-[#FAF9F6] font-bold text-stone-700"
                              aria-label="Decrease quantity"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min="0.5"
                              step="0.5"
                              value={l.quantity}
                              onChange={(e) => {
                                const q = Math.max(0.5, Number(e.target.value) || 0.5);
                                setSaleLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? { ...x, quantity: q, lineTotal: Number((q * x.unitPrice).toFixed(2)) }
                                      : x,
                                  ),
                                );
                              }}
                              className="w-14 min-h-[38px] px-1 py-1 text-center font-mono border border-[#DCD8CE] rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const q = Number((l.quantity + 1).toFixed(2));
                                setSaleLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? { ...x, quantity: q, lineTotal: Number((q * x.unitPrice).toFixed(2)) }
                                      : x,
                                  ),
                                );
                              }}
                              className="min-h-[38px] min-w-[34px] flex items-center justify-center border border-[#DCD8CE] rounded-lg bg-[#FAF9F6] font-bold text-stone-700"
                              aria-label="Increase quantity"
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right">
                          <input
                            type="number"
                            min="0"
                            value={l.unitPrice}
                            onChange={(e) => {
                              const pr = Math.max(0, Number(e.target.value) || 0);
                              setSaleLines((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? { ...x, unitPrice: pr, lineTotal: Number((x.quantity * pr).toFixed(2)) }
                                    : x,
                                ),
                              );
                            }}
                            className="w-18 min-h-[38px] px-1.5 py-1 text-right font-mono border border-[#DCD8CE] rounded-lg"
                          />
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                          {formatCurrency(l.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#ECE9E1]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-stone-700">
                    Paid Now ({formatCurrency(saleTotal)})
                  </label>
                  {saleTotal > 0 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPaidInput(String(saleTotal))}
                        className="min-h-[30px] px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-md text-stone-800"
                      >
                        Full
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaidInput('0');
                          setPaymentMode('credit_bill');
                        }}
                        className="min-h-[30px] px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F6] border border-[#DCD8CE] rounded-md text-amber-800"
                      >
                        Credit
                      </button>
                    </div>
                  )}
                </div>
                <input
                  type="number"
                  min="0"
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) =>
                    setPaymentMode(e.target.value as 'cash' | 'upi' | 'bank' | 'credit_bill')
                  }
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl bg-white"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="credit_bill">Credit / Due</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaleModalTrip(null)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl hover:bg-[#FAF9F6]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || saleLines.length === 0}
                onClick={() => handleSubmitSale('feri', false)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#181614] text-white rounded-xl hover:bg-stone-800 disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Route Sale'}
              </button>
            </div>
          </div>
        )}
      </BottomSheetModal>

      {/* MODAL: SETTLE FERI TRIP */}
      <BottomSheetModal
        open={Boolean(settleTrip)}
        onClose={() => setSettleTrip(null)}
        maxWidthClass="max-w-2xl"
        title={settleTrip ? `Check What Sold & Settle · ${settleTrip.routeArea}` : ''}
        subtitle="Confirm final sold and returned counts. Unsold leftovers return to Warehouse Stock automatically."
      >
        {settleTrip && (
          <form onSubmit={handleSettleSubmit} className="space-y-4">
            {/* Mobile Settle Cards */}
            <div className="sm:hidden divide-y divide-[#ECE9E1] border border-[#E7E4DC] rounded-xl">
              {settleItems.map((si, idx) => (
                <div key={si.itemKey} className="p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-900">
                      {si.productName} · {PACK_TYPE_META[si.packType].shortLabel}
                    </span>
                    <span className="text-[11px] font-mono text-stone-500">
                      Loaded {si.loadedQty} · Ret <strong className="text-amber-700">{si.returnedQty}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const s = Math.max(0, Number((si.soldQty - 1).toFixed(2)));
                        setSettleItems((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, soldQty: s, returnedQty: Math.max(0, Number((x.loadedQty - s).toFixed(2))) }
                              : x,
                          ),
                        );
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCD8CE] rounded-lg bg-[#FAF9F6] font-bold text-stone-700"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="0"
                      max={si.loadedQty}
                      step="0.5"
                      value={si.soldQty}
                      onChange={(e) => {
                        const s = Math.min(si.loadedQty, Math.max(0, Number(e.target.value) || 0));
                        setSettleItems((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, soldQty: s, returnedQty: Math.max(0, Number((x.loadedQty - s).toFixed(2))) }
                              : x,
                          ),
                        );
                      }}
                      className="flex-1 min-h-[40px] px-2 py-1 text-center font-mono border border-[#DCD8CE] rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const s = Math.min(si.loadedQty, Number((si.soldQty + 1).toFixed(2)));
                        setSettleItems((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, soldQty: s, returnedQty: Math.max(0, Number((x.loadedQty - s).toFixed(2))) }
                              : x,
                          ),
                        );
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCD8CE] rounded-lg bg-[#FAF9F6] font-bold text-stone-700"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const s = si.loadedQty;
                        setSettleItems((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, soldQty: s, returnedQty: 0 } : x,
                          ),
                        );
                      }}
                      className="min-h-[40px] px-2.5 text-[11px] font-semibold border border-[#DCD8CE] rounded-lg bg-[#FAF9F6] text-stone-800 whitespace-nowrap"
                    >
                      All Sold
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Settle Table */}
            <div className="hidden sm:block border border-[#E7E4DC] rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F6] border-b border-[#E7E4DC] text-stone-500">
                  <tr>
                    <th className="py-2.5 px-3">Item & Pack</th>
                    <th className="py-2.5 px-3 text-right">Loaded</th>
                    <th className="py-2.5 px-3 text-right">Final Sold</th>
                    <th className="py-2.5 px-3 text-right">Returned to Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E1]">
                  {settleItems.map((si, idx) => (
                    <tr key={si.itemKey}>
                      <td className="py-2.5 px-3 font-semibold">
                        {si.productName} · {PACK_TYPE_META[si.packType].shortLabel}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{si.loadedQty}</td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          min="0"
                          max={si.loadedQty}
                          step="0.5"
                          value={si.soldQty}
                          onChange={(e) => {
                            const s = Math.min(si.loadedQty, Math.max(0, Number(e.target.value) || 0));
                            setSettleItems((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? {
                                      ...x,
                                      soldQty: s,
                                      returnedQty: Math.max(0, Number((x.loadedQty - s).toFixed(2))),
                                    }
                                  : x,
                              ),
                            );
                          }}
                          className="w-20 min-h-[38px] px-2 py-1 text-right font-mono border border-[#DCD8CE] rounded-lg"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 font-bold">
                        {si.returnedQty}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Total Cash Collected (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={settleCash}
                  onChange={(e) => setSettleCash(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Total Credit Given (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={settleCredit}
                  onChange={(e) => setSettleCredit(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD8CE] rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Settlement Notes</label>
              <input
                type="text"
                value={settleNotes}
                onChange={(e) => setSettleNotes(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD8CE] rounded-xl"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSettleTrip(null)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-stone-600 border border-[#E7E4DC] rounded-xl hover:bg-[#FAF9F6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800"
              >
                {busy ? 'Settling...' : 'Confirm & Return Leftovers'}
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>
    </div>
  );
};
