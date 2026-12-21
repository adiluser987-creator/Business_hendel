import { MS_LOGO_SRC } from '../components/BrandLogo';
import {
  MasterPackType,
  Sale,
  TimestampLike,
  formatCurrency,
  getStockPackMeta,
} from '../types/business';

export interface BillData {
  billNo: string;
  businessName: string;
  dateLabel: string;
  channelLabel: string;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;
  items: Array<{
    name: string;
    packLabel: string;
    qtyText: string;
    rate: number;
    total: number;
  }>;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: Sale['paymentStatus'];
  totalCustomerDue?: number;
  notes?: string;
}

function parseTs(ts: TimestampLike): Date {
  if (!ts) return new Date();
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? new Date() : ts;
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
  if (typeof ts === 'object' && 'toDate' in ts && typeof ts.toDate === 'function') {
    return ts.toDate();
  }
  if (typeof ts === 'object' && 'seconds' in ts && typeof (ts as { seconds?: unknown }).seconds === 'number') {
    return new Date((ts as { seconds: number }).seconds * 1000);
  }
  return new Date();
}

export function buildBillDataFromSale(
  sale: Sale,
  businessName: string,
  packTypes: MasterPackType[],
  customerPhone?: string,
  customerAddress?: string,
  totalCustomerDue?: number,
): BillData {
  const dt = parseTs(sale.createdAt);
  const dateLabel = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(dt);

  const channelLabel =
    sale.saleChannel === 'feri'
      ? 'Feri Route Sale'
      : sale.saleChannel === 'customer_order'
        ? 'Customer Order'
        : 'Counter / Direct Sale';

  const shortId = sale.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();

  return {
    billNo: `MS-${shortId}`,
    businessName: businessName || 'MS Namkeen',
    dateLabel,
    channelLabel,
    customerName: sale.customerName || 'Walk-in Customer',
    customerPhone: customerPhone || sale.customerPhone || '',
    customerAddress,
    items: sale.items.map((item) => {
      const meta = getStockPackMeta(item.packType, packTypes);
      const packLabel = item.packLabel || meta.shortLabel;
      const unit = meta.isLoose ? 'kg' : 'pkt';
      return {
        name: item.productName,
        packLabel,
        qtyText: `${item.quantity} ${unit}`,
        rate: item.unitPrice,
        total: item.lineTotal,
      };
    }),
    totalAmount: sale.totalAmount,
    paidAmount: sale.paidAmount,
    dueAmount: sale.dueAmount,
    paymentStatus: sale.paymentStatus,
    totalCustomerDue,
    notes: sale.notes,
  };
}

export function sanitizePhoneForWhatsApp(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function buildBillWhatsAppText(bill: BillData): string {
  const lines: string[] = [
    `*${bill.businessName}*`,
    `Bill No: ${bill.billNo}`,
    `Date: ${bill.dateLabel}`,
    `Customer: ${bill.customerName}`,
    '',
    '*Items:*',
  ];
  bill.items.forEach((it, idx) => {
    lines.push(
      `${idx + 1}. ${it.name} (${it.packLabel}) — ${it.qtyText} × ₹${it.rate} = *${formatCurrency(it.total)}*`,
    );
  });
  lines.push('');
  lines.push(`*Total Bill: ${formatCurrency(bill.totalAmount)}*`);
  lines.push(`Paid: ${formatCurrency(bill.paidAmount)}`);
  if (bill.dueAmount > 0) {
    lines.push(`*Pending Due (This Bill): ${formatCurrency(bill.dueAmount)}*`);
  }
  if (bill.totalCustomerDue !== undefined && bill.totalCustomerDue > bill.dueAmount) {
    lines.push(`Total Account Due: ${formatCurrency(bill.totalCustomerDue)}`);
  }
  if (bill.notes) {
    lines.push(`Note: ${bill.notes}`);
  }
  lines.push('');
  lines.push('Thank you for your business!');
  return lines.join('\n');
}

export function buildWhatsAppBillUrl(phone: string, text: string): string {
  const cleanPhone = sanitizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(text);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateBillPng(
  bill: BillData,
): Promise<{ dataUrl: string; blob: Blob; filename: string }> {
  const W = 800;
  const headerH = 152;
  const customerH = 112;
  const tableHeaderH = 44;
  const rowH = 56;
  const itemsH = Math.max(1, bill.items.length) * rowH;
  const totalsH =
    bill.totalCustomerDue !== undefined && bill.totalCustomerDue > bill.dueAmount ? 186 : 150;
  const noteH = bill.notes ? 52 : 0;
  const footerH = 78;
  const H = headerH + customerH + tableHeaderH + itemsH + 34 + totalsH + noteH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas to generate bill image.');
  }

  // Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Royal Plum Header
  const headerGrad = ctx.createLinearGradient(0, 0, W, headerH);
  headerGrad.addColorStop(0, '#2B0854');
  headerGrad.addColorStop(0.6, '#220644');
  headerGrad.addColorStop(1, '#16032E');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, W, headerH);

  // Golden accent stripe at bottom of header
  ctx.fillStyle = '#F5D042';
  ctx.fillRect(0, headerH - 5, W, 5);

  // Logo
  const logoImg = await loadImage(MS_LOGO_SRC);
  if (logoImg) {
    const targetH = 68;
    const aspect = logoImg.width > 0 && logoImg.height > 0 ? logoImg.width / logoImg.height : 1.8;
    const targetW = Math.min(148, targetH * aspect);
    ctx.drawImage(logoImg, 40, 38, targetW, targetH);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 30px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(bill.businessName, 40 + targetW + 20, 68);
    ctx.fillStyle = '#F5D042';
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(bill.channelLabel, 40 + targetW + 20, 94);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 34px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(bill.businessName, 40, 74);
    ctx.fillStyle = '#F5D042';
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(bill.channelLabel, 40, 100);
  }

  // Right header: Bill No & Date
  ctx.textAlign = 'right';
  ctx.fillStyle = '#E9D5FF';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('INVOICE / BILL', W - 40, 52);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText(bill.billNo, W - 40, 82);
  ctx.fillStyle = '#E9D5FF';
  ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(bill.dateLabel, W - 40, 106);

  // Customer Details Card
  ctx.textAlign = 'left';
  let y = headerH + 22;
  ctx.fillStyle = '#FAF8FC';
  ctx.strokeStyle = '#E6DFEF';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 36, y, W - 72, 74, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#6B5B7B';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('BILLED TO', 56, y + 25);

  ctx.fillStyle = '#1C1917';
  ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(bill.customerName.slice(0, 32), 56, y + 53);

  ctx.textAlign = 'right';
  if (bill.customerPhone) {
    ctx.fillStyle = '#2B0854';
    ctx.font = '700 17px "JetBrains Mono", monospace';
    ctx.fillText(`+91 ${bill.customerPhone.replace(/^\+?91/, '').trim()}`, W - 56, y + 40);
  }
  if (bill.customerAddress) {
    ctx.fillStyle = '#57534E';
    ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(bill.customerAddress.slice(0, 36), W - 56, y + 60);
  }

  // Table Header
  y += customerH - 12;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#2B0854';
  drawRoundedRect(ctx, 36, y, W - 72, tableHeaderH, 10);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Item & Packet', 54, y + 27);
  ctx.textAlign = 'center';
  ctx.fillText('Qty', 450, y + 27);
  ctx.textAlign = 'right';
  ctx.fillText('Rate', 600, y + 27);
  ctx.fillText('Amount', W - 54, y + 27);

  // Item Rows
  y += tableHeaderH;
  bill.items.forEach((it, idx) => {
    const rowTop = y + idx * rowH;
    if (idx % 2 === 1) {
      ctx.fillStyle = '#FAF9FC';
      ctx.fillRect(36, rowTop, W - 72, rowH);
    }
    ctx.strokeStyle = '#ECE7F2';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(36, rowTop + rowH);
    ctx.lineTo(W - 36, rowTop + rowH);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1C1917';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(it.name.slice(0, 28), 54, rowTop + 26);

    ctx.fillStyle = '#6B5B7B';
    ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(it.packLabel.slice(0, 32), 54, rowTop + 44);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#292524';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText(it.qtyText, 450, rowTop + 34);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#57534E';
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText(`₹${it.rate.toFixed(0)}`, 600, rowTop + 34);

    ctx.fillStyle = '#1C1917';
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText(formatCurrency(it.total), W - 54, rowTop + 34);
  });

  // Totals Card
  y += itemsH + 22;
  const totalsCardH = totalsH - 12;
  ctx.fillStyle = '#FAF8FC';
  ctx.strokeStyle = '#DFD5EC';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 36, y, W - 72, totalsCardH, 14);
  ctx.fill();
  ctx.stroke();

  // Status Indicator on Left side of totals box
  const statusColor =
    bill.paymentStatus === 'paid'
      ? '#047857'
      : bill.paymentStatus === 'partial'
        ? '#B45309'
        : '#B91C1C';
  const statusLabel =
    bill.paymentStatus === 'paid'
      ? 'PAID IN FULL'
      : bill.paymentStatus === 'partial'
        ? 'PARTIAL PAID'
        : 'PENDING DUE';

  ctx.textAlign = 'left';
  ctx.fillStyle = statusColor;
  ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(statusLabel, 58, y + 40);
  ctx.fillStyle = '#78716C';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${bill.items.length} item${bill.items.length === 1 ? '' : 's'} billed`, 58, y + 62);

  // Amounts on Right side
  ctx.textAlign = 'right';
  ctx.fillStyle = '#57534E';
  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Grand Total', 560, y + 38);
  ctx.fillStyle = '#1C1917';
  ctx.font = '800 26px "JetBrains Mono", monospace';
  ctx.fillText(formatCurrency(bill.totalAmount), W - 56, y + 40);

  ctx.fillStyle = '#047857';
  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Paid Amount', 560, y + 74);
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText(formatCurrency(bill.paidAmount), W - 56, y + 75);

  ctx.strokeStyle = '#DFD5EC';
  ctx.beginPath();
  ctx.moveTo(410, y + 92);
  ctx.lineTo(W - 56, y + 92);
  ctx.stroke();

  ctx.fillStyle = bill.dueAmount > 0 ? '#B91C1C' : '#047857';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Due (This Bill)', 560, y + 118);
  ctx.font = '800 20px "JetBrains Mono", monospace';
  ctx.fillText(formatCurrency(bill.dueAmount), W - 56, y + 120);

  if (bill.totalCustomerDue !== undefined && bill.totalCustomerDue > bill.dueAmount) {
    ctx.fillStyle = '#7C2D12';
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Total Account Due', 560, y + 150);
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText(formatCurrency(bill.totalCustomerDue), W - 56, y + 151);
  }

  y += totalsCardH + 18;
  if (bill.notes) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#57534E';
    ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Note: ${bill.notes.slice(0, 86)}`, 42, y + 18);
    y += noteH;
  }

  // Footer
  ctx.strokeStyle = '#ECE7F2';
  ctx.beginPath();
  ctx.moveTo(36, H - 62);
  ctx.lineTo(W - 36, H - 62);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#2B0854';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Thank you for your business! — ${bill.businessName}`, W / 2, H - 30);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Could not export bill image.'));
    }, 'image/png');
  });

  const safeCustomer = bill.customerName.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 24) || 'Customer';
  return {
    dataUrl,
    blob,
    filename: `${bill.businessName.replace(/\s+/g, '_')}_Bill_${safeCustomer}_${bill.billNo}.png`,
  };
}
