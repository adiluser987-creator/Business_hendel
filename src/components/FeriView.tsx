import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  createFeriTrip,
  deleteFeriTrip,
  recordSale,
  settleFeriTrip,
  todayIsoDate,
} from '../lib/businessService';
import { BillData, buildBillDataFromSale } from '../lib/billGenerator';
import {
  Customer,
  FeriLoadItem,
  FeriTrip,
  MasterPackType,
  PermissionMap,
  Product,
  Sale,
  SaleLineItem,
  StockPackType,
  buildAllPackTypeOptions,
  formatCurrency,
  getStockPackMeta,
} from '../types/business';
import { BillShareModal } from './BillShareModal';
import { BottomSheetModal } from './BottomSheetModal';

interface FeriViewProps {
  bizId: string;
  uid: string;
  businessName: string;
  permissions: PermissionMap;
  products: Product[];
  customers: Customer[];
  feriTrips: FeriTrip[];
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

export const FeriView: React.FC<FeriViewProps> = ({
  bizId,
  uid,
  businessName,
  permissions,
  products,
  customers,
  feriTrips,
  packTypes,
}) => {
  const packOptions = useMemo(() => buildAllPackTypeOptions(packTypes), [packTypes]);
  const defaultPackType = packOptions[1]?.value || 'loose_kg';

  // Feri Load Modal
  const [loadOpen, setLoadOpen] = useState(false);
  const [tripDate, setTripDate] = useState(todayIsoDate());
  const [driverName, setDriverName] = useState('');
  const [routeArea, setRouteArea] = useState('');
  const [tripNotes, setTripNotes] = useState('');
  const [loadItems, setLoadItems] = useState<FeriLoadItem[]>([]);
  const [selProdId, setSelProdId] = useState(products[0]?.id || '');
  const [selPackType, setSelPackType] = useState<StockPackType>(defaultPackType);
  const [selLoadQty, setSelLoadQty] = useState('10');

  // Route Sale Modal
  const [saleModalTrip, setSaleModalTrip] = useState<FeriTrip | null>(null);
  const [saleCustomerId, setSaleCustomerId] = useState('');
  const [walkinName, setWalkinName] = useState('Route Cash Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [saleLines, setSaleLines] = useState<SaleLineItem[]>([]);
  const [paidInput, setPaidInput] = useState('');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'upi' | 'bank' | 'credit_bill'>('cash');

  // Settle Modal
  const [settleTrip, setSettleTrip] = useState<FeriTrip | null>(null);
  const [settleItems, setSettleItems] = useState<FeriLoadItem[]>([]);
  const [settleCash, setSettleCash] = useState('0');
  const [settleCredit, setSettleCredit] = useState('0');
  const [settleNotes, setSettleNotes] = useState('');

  // Inline delete confirm
  const [confirmDeleteTripId, setConfirmDeleteTripId] = useState<string | null>(null);

  // WhatsApp Bill Modal
  const [activeBill, setActiveBill] = useState<BillData | null>(null);
  const [busy, setBusy] = useState(false);

  const activeTripsCount = feriTrips.filter((t) => t.status !== 'returned_settled').length;
  const totalLoadedSum = feriTrips.reduce((s, t) => s + t.totalLoadedValue, 0);
  const totalSoldSum = feriTrips.reduce((s, t) => s + t.totalSoldValue, 0);

  const addLoadItem = () => {
    const prod = products.find((p) => p.id === (selProdId || products[0]?.id));
    const qty = Number(selLoadQty);
    if (!prod || !qty || qty <= 0) return;
    const chosenPack = selPackType || defaultPackType;
    const meta = getStockPackMeta(chosenPack, packTypes);
    const unitPrice = getCustomerPackPrice(prod, chosenPack, packTypes);
    const key = `${prod.id}__${chosenPack}`;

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
          packType: chosenPack,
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
    setSaleCustomerId('');
    setWalkinName('Route Cash Customer');
    setCustomerPhone('');
    setSaleLines([]);
    setPaidInput('');
    setPaymentMode('cash');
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

  const addFeriSaleLine = (loaded: FeriLoadItem) => {
    const cust = customers.find((c) => c.id === saleCustomerId);
    const prod = products.find((p) => p.id === loaded.productId);
    const meta = getStockPackMeta(loaded.packType, packTypes);
    const unitPrice = prod
      ? getCustomerPackPrice(prod, loaded.packType, packTypes, cust)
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
          packLabel: meta.shortLabel,
          packSizeKg: loaded.packSizeKg,
          quantity: 1,
          unitPrice,
          lineTotal: unitPrice,
        },
      ];
    });
  };

  const handleSubmitRouteSale = async () => {
    if (!saleModalTrip || saleLines.length === 0) return;
    const cust = customers.find((c) => c.id === saleCustomerId);
    const finalName = cust ? cust.name : walkinName.trim() || 'Route Cash Customer';
    const finalPhone = customerPhone.trim() || cust?.phone || '';
    const total = Number(saleLines.reduce((s, l) => s + l.lineTotal, 0).toFixed(2));
    const paid = paidInput === '' ? total : Math.min(total, Math.max(0, Number(paidInput) || 0));
    const due = Math.max(0, Number((total - paid).toFixed(2)));
    const paymentStatus: Sale['paymentStatus'] =
      due <= 0 ? 'paid' : paid > 0 ? 'partial' : 'pending';

    setBusy(true);
    try {
      const saleId = await recordSale(bizId, uid, products, cust, {
        saleChannel: 'feri',
        feriTripId: saleModalTrip.id,
        activeFeriTrip: saleModalTrip,
        customerName: finalName,
        items: saleLines,
        paidAmount: paid,
        paymentMode,
        notes: `Feri Route: ${saleModalTrip.routeArea} (${saleModalTrip.driverName})`,
        deductFromWarehouse: false,
      });

      const createdSale: Sale = {
        id: saleId,
        saleChannel: 'feri',
        feriTripId: saleModalTrip.id,
        customerId: cust?.id || '',
        customerName: finalName,
        customerPhone: finalPhone,
        items: saleLines,
        totalAmount: total,
        paidAmount: paid,
        dueAmount: due,
        paymentStatus,
        notes: `Feri Route: ${saleModalTrip.routeArea}`,
        createdBy: uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const totalCustDue = cust
        ? Number(((cust.pendingDue || 0) + due).toFixed(2))
        : due > 0
          ? due
          : undefined;

      setSaleModalTrip(null);
      setSaleLines([]);
      setPaidInput('');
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
    } finally {
      setBusy(false);
    }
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

  const handleDeleteTrip = async (tripId: string) => {
    if (confirmDeleteTripId !== tripId) {
      setConfirmDeleteTripId(tripId);
      return;
    }
    setBusy(true);
    try {
      await deleteFeriTrip(bizId, tripId);
      setConfirmDeleteTripId(null);
    } finally {
      setBusy(false);
    }
  };

  const saleTotal = saleLines.reduce((s, l) => s + l.lineTotal, 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="font-semibold text-stone-900 inline-flex items-center gap-1.5">
            <Truck className="w-4 h-4 text-[#2B0854]" />
            <span>{activeTripsCount} active on route</span>
          </div>
          <span className="font-mono tabular-nums text-stone-600">
            Sold: <strong className="text-emerald-700">{formatCurrency(totalSoldSum)}</strong> /{' '}
            {formatCurrency(totalLoadedSum)}
          </span>
        </div>

        {permissions.feriWrite && (
          <button
            type="button"
            onClick={() => {
              setSelProdId(products[0]?.id || '');
              setSelPackType(defaultPackType);
              setLoadItems([]);
              setLoadOpen(true);
            }}
            disabled={products.length === 0}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 text-[#F5D042]" />
            First Load Feri
          </button>
        )}
      </div>

      {/* Trip Cards */}
      {feriTrips.length === 0 ? (
        <div className="bg-white border border-[#E6DFEF] rounded-2xl p-10 sm:p-12 text-center text-xs text-stone-500">
          No Feri trips logged yet. Tap &quot;First Load Feri&quot; to load packets or loose stock onto a route vehicle.
        </div>
      ) : (
        <div className="space-y-4">
          {feriTrips.map((trip) => {
            const soldPct =
              trip.totalLoadedValue > 0
                ? Math.min(100, Math.round((trip.totalSoldValue / trip.totalLoadedValue) * 100))
                : 0;

            return (
              <div key={trip.id} className="bg-white border border-[#E6DFEF] rounded-2xl p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4 border-b border-[#ECE7F2] pb-4">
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
                          ? 'Returned & Settled'
                          : 'On Feri Route'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {permissions.feriWrite && trip.status !== 'returned_settled' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openFeriSale(trip)}
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E] whitespace-nowrap shrink-0"
                        >
                          <ShoppingBag className="w-3.5 h-3.5 text-[#F5D042]" />
                          Route Sale / Bill
                        </button>
                        <button
                          type="button"
                          onClick={() => openSettleModal(trip)}
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800 whitespace-nowrap shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Check &amp; Settle
                        </button>
                      </>
                    )}
                    {permissions.feriDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTrip(trip.id)}
                        className={`min-h-[44px] px-3 inline-flex items-center justify-center text-xs font-semibold rounded-xl transition-colors ${
                          confirmDeleteTripId === trip.id
                            ? 'bg-red-700 text-white'
                            : 'text-stone-400 hover:text-red-700 hover:bg-red-50'
                        }`}
                        title="Delete Feri Trip"
                      >
                        {confirmDeleteTripId === trip.id ? 'Confirm?' : <Trash2 className="w-4 h-4" />}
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
                  <div className="h-2 w-full bg-[#EFEBF5] rounded-full overflow-hidden">
                    <div style={{ width: `${soldPct}%` }} className="h-full bg-emerald-700" />
                  </div>
                </div>

                {/* Mobile Loaded Items Cards */}
                <div className="sm:hidden mt-4 divide-y divide-[#ECE7F2] border border-[#ECE7F2] rounded-xl">
                  {trip.loadedItems.map((item) => {
                    const meta = getStockPackMeta(item.packType, packTypes);
                    return (
                      <div key={item.itemKey} className="p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-stone-900 inline-flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                              style={{ backgroundColor: meta.color }}
                            />
                            {item.productName} · {meta.shortLabel}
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
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden sm:block mt-4 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="text-stone-500 border-b border-[#ECE7F2]">
                        <th className="py-2 pr-3">Item &amp; Pack</th>
                        <th className="py-2 px-3 text-right">Loaded</th>
                        <th className="py-2 px-3 text-right">Sold</th>
                        <th className="py-2 px-3 text-right">Left / Returned</th>
                        <th className="py-2 pl-3 text-right">Est. Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECE7F2]">
                      {trip.loadedItems.map((item) => {
                        const meta = getStockPackMeta(item.packType, packTypes);
                        return (
                          <tr key={item.itemKey}>
                            <td className="py-2.5 pr-3 font-semibold text-stone-800">
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                                  style={{ backgroundColor: meta.color }}
                                />
                                {item.productName} · {meta.shortLabel}
                              </span>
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
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 pt-3 border-t border-[#ECE7F2] flex flex-wrap gap-4 sm:gap-6 text-xs">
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
          })}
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
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD4E6] rounded-xl"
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
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl"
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
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl"
              />
            </div>
          </div>

          <div className="border-t border-[#ECE7F2] pt-3">
            <div className="text-xs font-semibold text-stone-700 mb-2">Add Items to Load</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={selProdId}
                onChange={(e) => setSelProdId(e.target.value)}
                className="min-h-[44px] px-2.5 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={selPackType}
                onChange={(e) => setSelPackType(e.target.value)}
                className="min-h-[44px] px-2.5 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white"
              >
                {packOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={selLoadQty}
                onChange={(e) => setSelLoadQty(e.target.value)}
                placeholder="Qty"
                className="min-h-[44px] px-2.5 py-2 text-sm font-mono border border-[#DCD4E6] rounded-xl"
              />
              <button
                type="button"
                onClick={addLoadItem}
                className="min-h-[44px] px-3 py-2 text-xs font-semibold bg-[#2B0854] text-white rounded-xl hover:bg-[#3A0E6E]"
              >
                Add to Load
              </button>
            </div>

            {loadItems.length > 0 && (
              <div className="mt-3 border border-[#E6DFEF] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[320px]">
                  <thead className="bg-[#FAF8FC] border-b border-[#E6DFEF] text-stone-500">
                    <tr>
                      <th className="py-2 px-3">Item &amp; Pack</th>
                      <th className="py-2 px-3 text-right">Load Qty</th>
                      <th className="py-2 px-3 text-right">Est. Value</th>
                      <th className="py-2 px-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE7F2]">
                    {loadItems.map((li) => {
                      const meta = getStockPackMeta(li.packType, packTypes);
                      return (
                        <tr key={li.itemKey}>
                          <td className="py-2 px-3 font-semibold">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                                style={{ backgroundColor: meta.color }}
                              />
                              {li.productName} · {meta.shortLabel}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {li.loadedQty}
                          </td>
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
                              className="min-h-[34px] px-2 text-red-700 hover:underline rounded-lg"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      );
                    })}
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
              className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLoadOpen(false)}
              className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-stone-600 border border-[#E6DFEF] rounded-xl hover:bg-[#FAF8FC]"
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

      {/* MODAL: RECORD ROUTE SALE */}
      <BottomSheetModal
        open={Boolean(saleModalTrip)}
        onClose={() => setSaleModalTrip(null)}
        maxWidthClass="max-w-2xl"
        title={saleModalTrip ? `Route Sale · ${saleModalTrip.routeArea}` : ''}
        subtitle="Record a sale on this route and instantly generate a WhatsApp bill image."
      >
        {saleModalTrip && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className={saleCustomerId ? 'sm:col-span-2' : ''}>
                <label className="block text-xs font-medium text-stone-700">Customer</label>
                <select
                  value={saleCustomerId}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.pendingDue > 0 ? ` (Due: ${formatCurrency(c.pendingDue)})` : ''}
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
                    className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-stone-700">WhatsApp No.</label>
                <div className="relative mt-1">
                  <Phone className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Mobile"
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-mono border border-[#DCD4E6] rounded-xl"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-stone-700 mb-2">
                Tap Loaded Stock to Add
              </div>
              <div className="flex flex-wrap gap-2">
                {saleModalTrip.loadedItems
                  .filter((li) => li.returnedQty > 0)
                  .map((li) => {
                    const meta = getStockPackMeta(li.packType, packTypes);
                    return (
                      <button
                        key={li.itemKey}
                        type="button"
                        onClick={() => addFeriSaleLine(li)}
                        className="px-3 py-2 min-h-[42px] text-xs font-semibold border border-[#DCD4E6] bg-[#FAF8FC] rounded-xl hover:bg-purple-50 text-left inline-flex items-center gap-1.5"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                          style={{ backgroundColor: meta.color }}
                        />
                        + {li.productName} · {meta.shortLabel} (Left: {li.returnedQty})
                      </button>
                    );
                  })}
              </div>
            </div>

            {saleLines.length > 0 && (
              <div className="border border-[#E6DFEF] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[340px]">
                  <thead className="bg-[#FAF8FC] border-b border-[#E6DFEF] text-stone-500">
                    <tr>
                      <th className="py-2 px-3">Item</th>
                      <th className="py-2 px-2 text-center">Qty</th>
                      <th className="py-2 px-2 text-right">Price</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE7F2]">
                    {saleLines.map((l, idx) => {
                      const meta = getStockPackMeta(l.packType, packTypes);
                      return (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-medium">
                            {l.productName} ({meta.shortLabel})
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
                                        ? {
                                            ...x,
                                            quantity: q,
                                            lineTotal: Number((q * x.unitPrice).toFixed(2)),
                                          }
                                        : x,
                                    ),
                                  );
                                }}
                                className="min-h-[36px] min-w-[32px] flex items-center justify-center border border-[#DCD4E6] rounded-lg bg-[#FAF8FC] font-bold"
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
                                        ? {
                                            ...x,
                                            quantity: q,
                                            lineTotal: Number((q * x.unitPrice).toFixed(2)),
                                          }
                                        : x,
                                    ),
                                  );
                                }}
                                className="w-14 min-h-[36px] px-1 text-center font-mono border border-[#DCD4E6] rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const q = Number((l.quantity + 1).toFixed(2));
                                  setSaleLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? {
                                            ...x,
                                            quantity: q,
                                            lineTotal: Number((q * x.unitPrice).toFixed(2)),
                                          }
                                        : x,
                                    ),
                                  );
                                }}
                                className="min-h-[36px] min-w-[32px] flex items-center justify-center border border-[#DCD4E6] rounded-lg bg-[#FAF8FC] font-bold"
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
                                      ? {
                                          ...x,
                                          unitPrice: pr,
                                          lineTotal: Number((x.quantity * pr).toFixed(2)),
                                        }
                                      : x,
                                  ),
                                );
                              }}
                              className="w-16 min-h-[36px] px-1.5 text-right font-mono border border-[#DCD4E6] rounded-lg"
                            />
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                            {formatCurrency(l.lineTotal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#ECE7F2]">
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
                        className="min-h-[28px] px-2 text-[11px] font-semibold bg-emerald-50 border border-emerald-200 rounded-md text-emerald-800"
                      >
                        Full
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaidInput('0');
                          setPaymentMode('credit_bill');
                        }}
                        className="min-h-[28px] px-2 text-[11px] font-semibold bg-amber-50 border border-amber-200 rounded-md text-amber-900"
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
                  placeholder={`Full: ${saleTotal}`}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD4E6] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) =>
                    setPaymentMode(e.target.value as 'cash' | 'upi' | 'bank' | 'credit_bill')
                  }
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl bg-white"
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
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-stone-600 border border-[#E6DFEF] rounded-xl hover:bg-[#FAF8FC]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || saleLines.length === 0}
                onClick={handleSubmitRouteSale}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-[#D97706] text-white rounded-xl hover:bg-amber-700 disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Route Sale & Bill'}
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
            <div className="sm:hidden divide-y divide-[#ECE7F2] border border-[#E6DFEF] rounded-xl">
              {settleItems.map((si, idx) => {
                const meta = getStockPackMeta(si.packType, packTypes);
                return (
                  <div key={si.itemKey} className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-stone-900">
                        {si.productName} · {meta.shortLabel}
                      </span>
                      <span className="text-[11px] font-mono text-stone-500">
                        Loaded {si.loadedQty} · Ret{' '}
                        <strong className="text-amber-700">{si.returnedQty}</strong>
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
                                ? {
                                    ...x,
                                    soldQty: s,
                                    returnedQty: Math.max(0, Number((x.loadedQty - s).toFixed(2))),
                                  }
                                : x,
                            ),
                          );
                        }}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCD4E6] rounded-lg bg-[#FAF8FC] font-bold"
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
                                ? {
                                    ...x,
                                    soldQty: s,
                                    returnedQty: Math.max(0, Number((x.loadedQty - s).toFixed(2))),
                                  }
                                : x,
                            ),
                          );
                        }}
                        className="flex-1 min-h-[40px] px-2 py-1 text-center font-mono border border-[#DCD4E6] rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const s = Math.min(si.loadedQty, Number((si.soldQty + 1).toFixed(2)));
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
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCD4E6] rounded-lg bg-[#FAF8FC] font-bold"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSettleItems((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, soldQty: x.loadedQty, returnedQty: 0 } : x,
                            ),
                          );
                        }}
                        className="min-h-[40px] px-2.5 text-[11px] font-semibold border border-[#DCD4E6] rounded-lg bg-[#FAF8FC] whitespace-nowrap"
                      >
                        All Sold
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden sm:block border border-[#E6DFEF] rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8FC] border-b border-[#E6DFEF] text-stone-500">
                  <tr>
                    <th className="py-2.5 px-3">Item &amp; Pack</th>
                    <th className="py-2.5 px-3 text-right">Loaded</th>
                    <th className="py-2.5 px-3 text-right">Final Sold</th>
                    <th className="py-2.5 px-3 text-right">Returned to Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE7F2]">
                  {settleItems.map((si, idx) => {
                    const meta = getStockPackMeta(si.packType, packTypes);
                    return (
                      <tr key={si.itemKey}>
                        <td className="py-2.5 px-3 font-semibold">
                          {si.productName} · {meta.shortLabel}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {si.loadedQty}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            min="0"
                            max={si.loadedQty}
                            step="0.5"
                            value={si.soldQty}
                            onChange={(e) => {
                              const s = Math.min(
                                si.loadedQty,
                                Math.max(0, Number(e.target.value) || 0),
                              );
                              setSettleItems((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? {
                                        ...x,
                                        soldQty: s,
                                        returnedQty: Math.max(
                                          0,
                                          Number((x.loadedQty - s).toFixed(2)),
                                        ),
                                      }
                                    : x,
                                ),
                              );
                            }}
                            className="w-20 min-h-[38px] px-2 py-1 text-right font-mono border border-[#DCD4E6] rounded-lg"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 font-bold">
                          {si.returnedQty}
                        </td>
                      </tr>
                    );
                  })}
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
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD4E6] rounded-xl"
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
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#DCD4E6] rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Settlement Notes</label>
              <input
                type="text"
                value={settleNotes}
                onChange={(e) => setSettleNotes(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 py-2 text-sm border border-[#DCD4E6] rounded-xl"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSettleTrip(null)}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-stone-600 border border-[#E6DFEF] rounded-xl hover:bg-[#FAF8FC]"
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

      <BillShareModal bill={activeBill} onClose={() => setActiveBill(null)} />
    </div>
  );
};
