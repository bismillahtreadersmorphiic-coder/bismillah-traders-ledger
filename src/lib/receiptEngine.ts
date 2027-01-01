import { Bill, BrandingConfig, Customer, Language, LedgerStore } from '../types';
import { buildWhatsAppPhoneLink, formatDateShort, formatINR } from './i18n';
import { computeBillSubtotal, computeCustomerBalance } from './storage';

export const SHOP_UPI_ID = 'JKBMERC00177470@JKB';

export function buildOpenAmountUpiLink(branding: BrandingConfig): string {
  return `upi://pay?pa=${SHOP_UPI_ID}&pn=${encodeURIComponent(branding.shopName)}&cu=INR`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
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

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function buildBillWhatsAppCaption(params: {
  bill: Bill;
  customer: Customer;
  branding: BrandingConfig;
  currentPending: number;
  notePrefix?: string;
  language?: Language;
}): string {
  const { bill, customer, branding, currentPending, notePrefix, language = 'en' } = params;
  const sub = computeBillSubtotal(bill.items);
  const viewUrl = `${branding.websiteUrl.replace(/\/$/, '')}/bill/${encodeURIComponent(bill.id)}`;
  const paidAmt = bill.paidAmount ?? 0;
  const isUr = language === 'ur';
  const isFullyPaid = currentPending <= 0;

  if (isFullyPaid) {
    const paidModeLabel =
      bill.paymentMode === 'Cash'
        ? isUr
          ? 'نقد / Cash'
          : 'Cash'
        : bill.paymentMode === 'Scanner'
        ? isUr
          ? 'اسکینر / Scanner'
          : 'Scanner'
        : isUr
        ? 'ادا شدہ'
        : 'Paid';

    if (isUr) {
      return [
        notePrefix ? `*${notePrefix}*` : `*${branding.shopName}* — بل ${bill.id}`,
        `گاہک: ${customer.name} | کل: ${formatINR(sub)}`,
        `ادا شدہ: ${paidModeLabel} | باقی: ${formatINR(0)}`,
        `بل دیکھیں: ${viewUrl} | ${branding.primaryPhone} / ${branding.secondaryPhone}`,
      ].join('\n');
    }

    return [
      notePrefix ? `*${notePrefix}*` : `*${branding.shopName}* — Bill ${bill.id}`,
      `Customer: ${customer.name} | Total: ${formatINR(sub)}`,
      `Paid: ${paidModeLabel} | Pending: ${formatINR(0)}`,
      `View Bill: ${viewUrl} | ${branding.primaryPhone} / ${branding.secondaryPhone}`,
    ].join('\n');
  }

  const upiLink = buildOpenAmountUpiLink(branding);
  const hasPartialPaid = paidAmt > 0 && bill.paymentMode && bill.paymentMode !== 'Udhaar';

  if (isUr) {
    const totalLine = hasPartialPaid
      ? `گاہک: ${customer.name} | کل: ${formatINR(sub)} | ادا: ${formatINR(paidAmt)} (${bill.paymentMode})`
      : `گاہک: ${customer.name} | کل: ${formatINR(sub)}`;
    return [
      notePrefix ? `*${notePrefix}*` : `*${branding.shopName}* — بل ${bill.id}`,
      totalLine,
      `*باقی ادھار: ${formatINR(currentPending)}*`,
      `UPI: ${SHOP_UPI_ID} | ${upiLink}`,
      `بینک: ${branding.bankName} | A/C: ${branding.accountNumber} | IFSC: ${branding.ifscCode}`,
      `بل دیکھیں: ${viewUrl} | فون: ${branding.primaryPhone} / ${branding.secondaryPhone}`,
    ].join('\n');
  }

  const totalLine = hasPartialPaid
    ? `Customer: ${customer.name} | Total: ${formatINR(sub)} | Paid: ${formatINR(paidAmt)} (${bill.paymentMode})`
    : `Customer: ${customer.name} | Total: ${formatINR(sub)}`;
  return [
    notePrefix ? `*${notePrefix}*` : `*${branding.shopName}* — Bill ${bill.id}`,
    totalLine,
    `*Pending Udhaar: ${formatINR(currentPending)}*`,
    `UPI: ${SHOP_UPI_ID} | ${upiLink}`,
    `Bank: ${branding.bankName} | A/C: ${branding.accountNumber} | IFSC: ${branding.ifscCode}`,
    `View Bill: ${viewUrl} | Call: ${branding.primaryPhone} / ${branding.secondaryPhone}`,
  ].join('\n');
}

export function buildEveningSummaryCaption(params: {
  customer: Customer;
  branding: BrandingConfig;
  pendingBalance: number;
  latestBillId?: string;
  language?: Language;
}): string {
  const { customer, branding, pendingBalance, latestBillId, language = 'en' } = params;
  const isUr = language === 'ur';
  const viewUrl = latestBillId
    ? `${branding.websiteUrl.replace(/\/$/, '')}/bill/${encodeURIComponent(latestBillId)}`
    : branding.websiteUrl;

  if (pendingBalance <= 0) {
    if (isUr) {
      return [
        `*${branding.shopName}* — شام کا حساب`,
        `گاہک: ${customer.name} | باقی: ${formatINR(0)} (حساب کلیئر)`,
        `بل دیکھیں: ${viewUrl} | ${branding.primaryPhone} / ${branding.secondaryPhone}`,
      ].join('\n');
    }
    return [
      `*${branding.shopName}* — Evening Summary`,
      `Customer: ${customer.name} | Pending: ${formatINR(0)} (Hisaab Clear)`,
      `View Bill: ${viewUrl} | ${branding.primaryPhone} / ${branding.secondaryPhone}`,
    ].join('\n');
  }

  const upiLink = buildOpenAmountUpiLink(branding);
  if (isUr) {
    return [
      `*${branding.shopName}* — شام کا حساب`,
      `گاہک: ${customer.name} | *باقی ادھار: ${formatINR(pendingBalance)}*`,
      `UPI: ${SHOP_UPI_ID} | ${upiLink}`,
      `بینک: ${branding.bankName} | A/C: ${branding.accountNumber} | IFSC: ${branding.ifscCode}`,
      `بل دیکھیں: ${viewUrl} | فون: ${branding.primaryPhone} / ${branding.secondaryPhone}`,
    ].join('\n');
  }

  return [
    `*${branding.shopName}* — Evening Summary`,
    `Customer: ${customer.name} | *Pending Udhaar: ${formatINR(pendingBalance)}*`,
    `UPI: ${SHOP_UPI_ID} | ${upiLink}`,
    `Bank: ${branding.bankName} | A/C: ${branding.accountNumber} | IFSC: ${branding.ifscCode}`,
    `View Bill: ${viewUrl} | Call: ${branding.primaryPhone} / ${branding.secondaryPhone}`,
  ].join('\n');
}

export async function renderBillReceiptImage(params: {
  bill: Bill;
  customer: Customer;
  branding: BrandingConfig;
  currentPending: number;
  headerBadge?: string;
}): Promise<string> {
  const { bill, customer, branding, currentPending, headerBadge } = params;
  const W = 900;
  const rowH = 54;
  const itemsBlockH = Math.max(bill.items.length, 1) * rowH + 64;
  const H = Math.max(1280, 860 + itemsBlockH);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Solid crisp royal navy background (never transparent)
  ctx.fillStyle = '#0A1F44';
  ctx.fillRect(0, 0, W, H);

  // Subtle gold frame border
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 20);
  ctx.stroke();

  // Inner solid receipt sheet
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 34, 210, W - 68, H - 246, 14);
  ctx.fill();

  const isPaidInFull = currentPending <= 0;

  // Load brand logo & locked scanner QR off-screen (skip QR entirely on already-paid bills)
  const [logoImg, qrImg] = await Promise.all([
    loadImage(branding.logoDataUrl),
    isPaidInFull ? Promise.resolve(null) : loadImage(branding.scannerDataUrl),
  ]);

  // Header Royal Navy Zone with Logo (plus safe BT monogram fallback if logo fails to load)
  if (logoImg) {
    try {
      ctx.save();
      drawRoundedRect(ctx, 44, 42, 134, 134, 16);
      ctx.clip();
      ctx.drawImage(logoImg, 44, 42, 134, 134);
      ctx.restore();
    } catch {
      ctx.fillStyle = '#13387A';
      drawRoundedRect(ctx, 44, 42, 134, 134, 16);
      ctx.fill();
      ctx.fillStyle = '#F3D27A';
      ctx.font = '700 48px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('BT', 111, 126);
      ctx.textAlign = 'left';
    }
  } else {
    ctx.fillStyle = '#13387A';
    drawRoundedRect(ctx, 44, 42, 134, 134, 16);
    ctx.fill();
    ctx.fillStyle = '#F3D27A';
    ctx.font = '700 48px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('BT', 111, 126);
    ctx.textAlign = 'left';
  }
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 44, 42, 134, 134, 16);
  ctx.stroke();

  ctx.fillStyle = '#F3D27A';
  ctx.font = '700 38px Georgia, serif';
  ctx.fillText(branding.shopName, 202, 86);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'italic 18px Georgia, serif';
  ctx.fillText(branding.tagline, 202, 118);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(`Tel / WhatsApp: ${branding.primaryPhone}  |  ${branding.secondaryPhone}`, 202, 152);

  if (headerBadge) {
    ctx.fillStyle = '#D4AF37';
    drawRoundedRect(ctx, W - 260, 46, 214, 38, 8);
    ctx.fill();
    ctx.fillStyle = '#0A1F44';
    ctx.font = '700 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(headerBadge, W - 153, 70);
    ctx.textAlign = 'left';
  } else if (bill.paymentMode) {
    const modeBadge = isPaidInFull
      ? bill.paymentMode === 'Udhaar'
        ? 'PAID IN FULL'
        : `PAID · ${bill.paymentMode.toUpperCase()}`
      : bill.paymentMode === 'Udhaar'
      ? 'MODE: UDHAAR'
      : `MODE: ${bill.paymentMode.toUpperCase()}`;
    ctx.fillStyle = isPaidInFull ? '#10B981' : '#D4AF37';
    drawRoundedRect(ctx, W - 260, 46, 214, 38, 8);
    ctx.fill();
    ctx.fillStyle = isPaidInFull ? '#052E16' : '#0A1F44';
    ctx.font = '700 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(modeBadge, W - 153, 70);
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = '#F3D27A';
    ctx.font = '600 14px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(bill.status === 'SETTLED' ? 'SETTLED / حساب کلیئر' : 'OFFICIAL PHOTO BILL', W - 46, 68);
    ctx.textAlign = 'left';
  }

  // Diagonal light watermark on solid receipt surface
  ctx.save();
  ctx.translate(W / 2, H / 2 + 60);
  ctx.rotate(-0.35);
  ctx.fillStyle = 'rgba(10, 31, 68, 0.035)';
  ctx.font = '700 68px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(branding.shopName.toUpperCase(), 0, 0);
  ctx.restore();

  // Customer & Bill Metadata row
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 24px sans-serif';
  ctx.fillText(customer.name, 64, 260);

  ctx.fillStyle = '#475569';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText(`Mobile: ${customer.phone}`, 64, 288);
  if (customer.addressNote) {
    ctx.font = '500 15px sans-serif';
    ctx.fillText(customer.addressNote, 64, 312);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0A1F44';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText(`Bill ID: ${bill.id}`, W - 64, 258);
  ctx.fillStyle = '#475569';
  ctx.font = '500 16px sans-serif';
  ctx.fillText(`Date: ${formatDateShort(bill.updatedAt)}`, W - 64, 286);
  ctx.fillText(
    bill.dispatchMode === 'EVENING_BATCH' ? 'Mode: Evening Batch' : 'Mode: Direct Dispatch',
    W - 64,
    310
  );
  ctx.textAlign = 'left';

  // Table header
  const tableTop = 342;
  ctx.fillStyle = '#0A1F44';
  drawRoundedRect(ctx, 56, tableTop, W - 112, 46, 6);
  ctx.fill();

  ctx.fillStyle = '#F3D27A';
  ctx.font = '700 16px sans-serif';
  ctx.fillText('#', 74, tableTop + 29);
  ctx.fillText('Item Description', 112, tableTop + 29);
  ctx.textAlign = 'right';
  ctx.fillText('Qty / Unit', 540, tableTop + 29);
  ctx.fillText('Rate', 680, tableTop + 29);
  ctx.fillText('Amount', W - 74, tableTop + 29);
  ctx.textAlign = 'left';

  // Rows
  let ry = tableTop + 46;
  bill.items.forEach((item, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(56, ry, W - 112, rowH);
    }
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(56, ry + rowH);
    ctx.lineTo(W - 56, ry + rowH);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText(String(idx + 1), 74, ry + 33);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(item.name.slice(0, 34), 112, ry + (item.noteTag ? 25 : 33));
    if (item.noteTag) {
      ctx.fillStyle = '#64748B';
      ctx.font = '500 13px sans-serif';
      ctx.fillText(item.noteTag, 112, ry + 43);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 17px "JetBrains Mono", monospace';
    ctx.fillText(`${item.qty} ${item.unit}`, 540, ry + 33);
    ctx.fillText(formatINR(item.rate), 680, ry + 33);
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(formatINR(item.qty * item.rate), W - 74, ry + 33);
    ctx.textAlign = 'left';
    ry += rowH;
  });

  if (bill.items.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = 'italic 17px sans-serif';
    ctx.fillText('All items removed from this bill.', 112, ry + 34);
    ry += rowH;
  }

  // Totals block
  const sub = computeBillSubtotal(bill.items);
  const totTop = ry + 26;
  const hasMode = Boolean(bill.paymentMode);
  const totBoxH = hasMode ? 228 : 174;
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, 430, totTop, W - 486, totBoxH, 10);
  ctx.fill();
  ctx.stroke();

  const drawTotalLine = (label: string, val: string, y: number, bold = false, accent = false) => {
    ctx.fillStyle = accent ? '#0A1F44' : '#475569';
    ctx.font = `${bold ? '700' : '600'} ${bold ? 19 : 17}px sans-serif`;
    ctx.fillText(label, 452, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = accent ? '#9A6F09' : '#0F172A';
    ctx.font = `700 ${bold ? 22 : 18}px "JetBrains Mono", monospace`;
    ctx.fillText(val, W - 78, y);
    ctx.textAlign = 'left';
  };

  drawTotalLine("Today's Items", formatINR(sub), totTop + 34);
  drawTotalLine('Previous Balance', formatINR(bill.previousBalance), totTop + 68);
  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(452, totTop + 82);
  ctx.lineTo(W - 78, totTop + 82);
  ctx.stroke();
  drawTotalLine('Grand Total', formatINR(bill.grandTotal), totTop + 112, true, false);
  if (hasMode) {
    const paidAmt = bill.paidAmount ?? 0;
    const remAmt = bill.udhaarRemaining ?? Math.max(0, sub - paidAmt);
    drawTotalLine(`Paid (${bill.paymentMode})`, formatINR(paidAmt), totTop + 144);
    drawTotalLine('Remaining to Udhaar', formatINR(remAmt), totTop + 174);
    drawTotalLine('Pending Balance', formatINR(currentPending), totTop + 210, true, true);
  } else {
    drawTotalLine('Pending Balance', formatINR(currentPending), totTop + 150, true, true);
  }

  // Left block: Clean PAID IN FULL stamp when ₹0 pending, OR Locked Scanner Vault QR when unpaid
  if (isPaidInFull) {
    ctx.fillStyle = '#ECFDF5';
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 56, totTop, 280, 150, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#065F46';
    ctx.font = '700 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAID IN FULL', 196, totTop + 56);
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillText('₹0 PENDING', 196, totTop + 96);
    ctx.fillStyle = '#047857';
    ctx.font = '600 14px sans-serif';
    ctx.fillText(
      bill.paymentMode ? `Paid via ${bill.paymentMode}  ·  حساب کلیئر` : 'Hisaab Clear  ·  حساب کلیئر',
      196,
      totTop + 126
    );
    ctx.textAlign = 'left';
  } else if (qrImg) {
    try {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0A1F44';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 56, totTop, 176, 176, 10);
      ctx.fill();
      ctx.stroke();
      ctx.drawImage(qrImg, 66, totTop + 8, 156, 156);
      ctx.fillStyle = '#0A1F44';
      ctx.font = '700 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(branding.scannerLocked ? 'LOCKED PAYMENT QR' : 'PAYMENT SCANNER', 144, totTop + 196);
      ctx.textAlign = 'left';
    } catch {
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#0A1F44';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 56, totTop, 280, 112, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0A1F44';
      ctx.font = '700 14px sans-serif';
      ctx.fillText('UPI PAYMENT ID', 74, totTop + 42);
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.fillText(SHOP_UPI_ID, 74, totTop + 74);
    }
  } else {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#0A1F44';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 56, totTop, 280, 112, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0A1F44';
    ctx.font = '700 14px sans-serif';
    ctx.fillText('UPI PAYMENT ID', 74, totTop + 42);
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText(SHOP_UPI_ID, 74, totTop + 74);
  }

  // Footer Box: Clean confirmation when paid, OR Bank + open-amount UPI details when pending > 0
  const bankY = totTop + (hasMode ? 248 : 218);
  if (isPaidInFull) {
    ctx.fillStyle = '#0A1F44';
    drawRoundedRect(ctx, 56, bankY, W - 112, 76, 10);
    ctx.fill();
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#6EE7B7';
    ctx.font = '700 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAID IN FULL  ·  NO PENDING BALANCE  ·  حساب کلیئر', W / 2, bankY + 34);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.fillText(
      `Bill ID: ${bill.id}  |  Pending: ${formatINR(0)}`,
      W / 2,
      bankY + 58
    );
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = '#0A1F44';
    drawRoundedRect(ctx, 56, bankY, W - 112, 92, 10);
    ctx.fill();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#F3D27A';
    ctx.font = '700 14px sans-serif';
    ctx.fillText('BANK & UPI PAYMENT DETAILS (ANY AMOUNT)', 78, bankY + 25);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(
      `${branding.bankName}  |  A/C: ${branding.accountNumber}  |  IFSC: ${branding.ifscCode}`,
      78,
      bankY + 52
    );
    ctx.fillStyle = '#F3D27A';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText(`UPI ID: ${SHOP_UPI_ID}`, 78, bankY + 78);
  }

  // Closing trust note
  ctx.fillStyle = '#475569';
  ctx.font = '500 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `Thank you for your business with ${branding.shopName}  ·  ${branding.primaryPhone}  |  ${branding.secondaryPhone}`,
    W / 2,
    H - 52
  );
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}

export async function renderOccasionWishImage(params: {
  title: string;
  subtitle: string;
  message: string;
  customerName: string;
  pendingBalance?: number;
  branding: BrandingConfig;
  showPaymentInfo?: boolean;
}): Promise<string> {
  const { title, subtitle, message, customerName, pendingBalance, branding, showPaymentInfo } = params;
  const W = 900;
  const H = showPaymentInfo ? 720 : 580;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0A1F44');
  grad.addColorStop(1, '#13387A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 24);
  ctx.stroke();

  const [logoImg, qrImg] = await Promise.all([
    loadImage(branding.logoDataUrl),
    showPaymentInfo ? loadImage(branding.scannerDataUrl) : Promise.resolve(null),
  ]);

  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, W / 2 - 58, 52, 116, 116, 16);
    ctx.clip();
    ctx.drawImage(logoImg, W / 2 - 58, 52, 116, 116);
    ctx.restore();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, W / 2 - 58, 52, 116, 116, 16);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F3D27A';
  ctx.font = '700 26px Georgia, serif';
  ctx.fillText(branding.shopName, W / 2, 206);

  ctx.fillStyle = '#D4AF37';
  ctx.font = '700 40px Georgia, serif';
  ctx.fillText(title, W / 2, 268);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 20px sans-serif';
  ctx.fillText(subtitle, W / 2, 304);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 24px sans-serif';
  ctx.fillText(`Dear ${customerName},`, W / 2, 356);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 19px sans-serif';
  const lines = wrapText(ctx, message, W - 180);
  let y = 392;
  lines.slice(0, 4).forEach((ln) => {
    ctx.fillText(ln, W / 2, y);
    y += 30;
  });

  if (typeof pendingBalance === 'number') {
    ctx.fillStyle = '#F3D27A';
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText(`Pending Balance: ${formatINR(pendingBalance)}`, W / 2, y + 26);
  }

  if (showPaymentInfo && qrImg) {
    const qy = H - 208;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, 68, qy, 132, 132, 10);
    ctx.fill();
    ctx.drawImage(qrImg, 76, qy + 8, 116, 116);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F3D27A';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('BANK PAYMENT DETAILS', 228, qy + 34);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 19px "JetBrains Mono", monospace';
    ctx.fillText(branding.bankName, 228, qy + 66);
    ctx.fillText(`A/C: ${branding.accountNumber}`, 228, qy + 96);
    ctx.fillText(`IFSC: ${branding.ifscCode}`, 228, qy + 124);
    ctx.textAlign = 'center';
  }

  ctx.fillStyle = '#F3D27A';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText(`Call / WhatsApp: ${branding.primaryPhone}  |  ${branding.secondaryPhone}`, W / 2, H - 46);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}

export interface ReportPageImage {
  title: string;
  pageNumber: number;
  dataUrl: string;
}

export async function renderOwnerReportPages(store: LedgerStore): Promise<ReportPageImage[]> {
  const { branding, customers, bills, payments, paymentProofs, complaints, auditLogs } = store;
  const dateLabel = formatDateShort(new Date().toISOString());
  const logoImg = await loadImage(branding.logoDataUrl);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayBills = bills.filter((b) => b.createdAt.slice(0, 10) === todayStr);
  const todayPayments = payments.filter(
    (p) => p.createdAt.slice(0, 10) === todayStr && p.countInTodayCollection !== false
  );
  const totalCreditToday = todayBills.reduce((s, b) => s + computeBillSubtotal(b.items), 0);
  const totalCollectedToday = todayPayments.reduce((s, p) => s + p.amount, 0);
  const totalOutstanding = customers.reduce(
    (s, c) => s + computeCustomerBalance(c.id, bills, payments, c.manualBalanceDelta || 0).pendingBalance,
    0
  );

  const makePage = (
    pageNumber: number,
    title: string,
    drawContent: (ctx: CanvasRenderingContext2D, startY: number) => void
  ): ReportPageImage => {
    const W = 900;
    const H = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#0A1F44';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 18);
    ctx.stroke();

    if (logoImg) {
      ctx.save();
      drawRoundedRect(ctx, 42, 38, 86, 86, 12);
      ctx.clip();
      ctx.drawImage(logoImg, 42, 38, 86, 86);
      ctx.restore();
    }

    ctx.fillStyle = '#F3D27A';
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText(branding.shopName, 146, 72);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(`Owner Evening Report  ·  ${title}`, 146, 104);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#F3D27A';
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText(`Page ${pageNumber} / 5`, W - 46, 68);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 15px sans-serif';
    ctx.fillText(`${dateLabel}  ·  To: ${branding.secondaryPhone}`, W - 46, 98);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, 36, 148, W - 72, H - 216, 14);
    ctx.fill();

    drawContent(ctx, 194);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${branding.shopName}  |  ${branding.primaryPhone}  |  ${branding.secondaryPhone}  |  Confidential Owner Report`,
      W / 2,
      H - 36
    );
    ctx.textAlign = 'left';

    return { title, pageNumber, dataUrl: canvas.toDataURL('image/png') };
  };

  const pages: ReportPageImage[] = [];

  // Page 1: Executive Summary
  pages.push(
    makePage(1, 'Executive Summary', (ctx, y) => {
      const kpis = [
        { label: "Today's Credit Billed", value: formatINR(totalCreditToday) },
        { label: "Today's Collection", value: formatINR(totalCollectedToday) },
        { label: 'Total Outstanding Udhaar', value: formatINR(totalOutstanding) },
        { label: 'Active Approved Customers', value: String(customers.filter((c) => c.status === 'APPROVED').length) },
        { label: 'Pending Approvals', value: String(customers.filter((c) => c.status === 'PENDING_APPROVAL').length) },
        { label: 'Pending Screenshots', value: String(paymentProofs.filter((p) => p.status === 'PENDING').length) },
        { label: 'Open Complaint Slips', value: String(complaints.filter((c) => c.status === 'Open').length) },
        { label: 'Evening Batch Queued Bills', value: String(bills.filter((b) => b.dispatchMode === 'EVENING_BATCH' && !b.eveningDispatched).length) },
      ];
      kpis.forEach((k, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const bx = 66 + col * 392;
        const by = y + row * 126;
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1;
        drawRoundedRect(ctx, bx, by, 372, 106, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#475569';
        ctx.font = '600 16px sans-serif';
        ctx.fillText(k.label, bx + 22, by + 38);
        ctx.fillStyle = '#0A1F44';
        ctx.font = '700 32px "JetBrains Mono", monospace';
        ctx.fillText(k.value, bx + 22, by + 82);
      });
    })
  );

  // Page 2: Per-Customer Udhaar Breakdown
  pages.push(
    makePage(2, 'Per-Customer Udhaar Breakdown', (ctx, y) => {
      ctx.fillStyle = '#0A1F44';
      ctx.fillRect(60, y - 10, 780, 42);
      ctx.fillStyle = '#F3D27A';
      ctx.font = '700 15px sans-serif';
      ctx.fillText('Customer Name', 78, y + 17);
      ctx.fillText('Phone / Tag', 340, y + 17);
      ctx.textAlign = 'right';
      ctx.fillText('Billed', 620, y + 17);
      ctx.fillText('Paid', 720, y + 17);
      ctx.fillText('Pending', 822, y + 17);
      ctx.textAlign = 'left';

      let cy = y + 32;
      customers.slice(0, 14).forEach((c, idx) => {
        const bal = computeCustomerBalance(c.id, bills, payments, c.manualBalanceDelta || 0);
        if (idx % 2 === 1) {
          ctx.fillStyle = '#F1F5F9';
          ctx.fillRect(60, cy, 780, 52);
        }
        ctx.fillStyle = '#0F172A';
        ctx.font = '600 17px sans-serif';
        ctx.fillText(c.name.slice(0, 26), 78, cy + 32);
        ctx.fillStyle = '#475569';
        ctx.font = '500 14px "JetBrains Mono", monospace';
        ctx.fillText(`${c.phone} (${c.patternTag})`, 340, cy + 32);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#0F172A';
        ctx.fillText(formatINR(bal.totalBilled), 620, cy + 32);
        ctx.fillStyle = '#15803D';
        ctx.fillText(formatINR(bal.totalPaid), 720, cy + 32);
        ctx.fillStyle = bal.pendingBalance > 0 ? '#B45309' : '#0A1F44';
        ctx.font = '700 16px "JetBrains Mono", monospace';
        ctx.fillText(formatINR(bal.pendingBalance), 822, cy + 32);
        ctx.textAlign = 'left';
        cy += 52;
      });
    })
  );

  // Page 3: Active Itemized Ledger
  pages.push(
    makePage(3, 'Itemized Billing Ledger', (ctx, y) => {
      let cy = y;
      bills.slice(0, 12).forEach((b) => {
        const cust = customers.find((c) => c.id === b.customerId);
        const sub = computeBillSubtotal(b.items);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(60, cy, 780, 62);
        ctx.strokeStyle = '#E2E8F0';
        ctx.strokeRect(60, cy, 780, 62);
        ctx.fillStyle = '#0A1F44';
        ctx.font = '700 16px "JetBrains Mono", monospace';
        ctx.fillText(`${b.id} · ${cust?.name || b.customerId}`, 76, cy + 25);
        ctx.fillStyle = '#475569';
        ctx.font = '500 14px sans-serif';
        const itemsText = b.items.map((it) => `${it.name} (${it.qty} ${it.unit})`).join(', ');
        ctx.fillText(itemsText.slice(0, 72), 76, cy + 48);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#0A1F44';
        ctx.font = '700 18px "JetBrains Mono", monospace';
        ctx.fillText(formatINR(sub), 824, cy + 36);
        ctx.textAlign = 'left';
        cy += 68;
      });
    })
  );

  // Page 4: Payments Log
  pages.push(
    makePage(4, 'Cash / UPI / Bank Payments Log', (ctx, y) => {
      let cy = y;
      payments.slice(0, 14).forEach((p, idx) => {
        const cust = customers.find((c) => c.id === p.customerId);
        if (idx % 2 === 1) {
          ctx.fillStyle = '#F1F5F9';
          ctx.fillRect(60, cy, 780, 52);
        }
        ctx.fillStyle = '#0F172A';
        ctx.font = '600 16px sans-serif';
        ctx.fillText(cust?.name || p.customerId, 76, cy + 32);
        ctx.fillStyle = '#475569';
        ctx.font = '500 14px sans-serif';
        ctx.fillText(`${p.method} · ${formatDateShort(p.createdAt)} · ${(p.note || '').slice(0, 26)}`, 300, cy + 32);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#15803D';
        ctx.font = '700 17px "JetBrains Mono", monospace';
        ctx.fillText(formatINR(p.amount), 824, cy + 32);
        ctx.textAlign = 'left';
        cy += 52;
      });
    })
  );

  // Page 5: Audit Notes & Complaints
  pages.push(
    makePage(5, 'Audit Notes & Complaint Slips', (ctx, y) => {
      ctx.fillStyle = '#0A1F44';
      ctx.font = '700 18px sans-serif';
      ctx.fillText('Recent Audit Trail', 66, y);
      let cy = y + 26;
      auditLogs.slice(0, 8).forEach((log) => {
        ctx.fillStyle = '#0F172A';
        ctx.font = '600 14px sans-serif';
        ctx.fillText(`[${log.actorRole.toUpperCase()}] ${log.action.slice(0, 68)}`, 66, cy + 16);
        ctx.fillStyle = '#64748B';
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillText(`${formatDateShort(log.timestamp)}${log.reason ? ` · Reason: ${log.reason}` : ''}`, 66, cy + 34);
        cy += 48;
      });

      cy += 24;
      ctx.fillStyle = '#0A1F44';
      ctx.font = '700 18px sans-serif';
      ctx.fillText('Complaint Slips', 66, cy);
      cy += 26;
      complaints.slice(0, 6).forEach((c) => {
        const cust = customers.find((x) => x.id === c.customerId);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(66, cy, 768, 56);
        ctx.strokeStyle = '#CBD5E1';
        ctx.strokeRect(66, cy, 768, 56);
        ctx.fillStyle = '#0F172A';
        ctx.font = '600 15px sans-serif';
        ctx.fillText(`${cust?.name || 'Customer'} (${c.status})`, 82, cy + 22);
        ctx.fillStyle = '#475569';
        ctx.font = '500 13px sans-serif';
        ctx.fillText(c.summary.slice(0, 82), 82, cy + 43);
        cy += 64;
      });
    })
  );

  return pages;
}

export async function dataUrlToPngBlob(dataUrl: string): Promise<Blob> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    throw new Error('Receipt image is empty or invalid.');
  }
  // CSP-safe base64 decoding (never relies on fetch('data:...'))
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx !== -1 && dataUrl.slice(0, commaIdx).includes(';base64')) {
    const base64 = dataUrl.slice(commaIdx + 1);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: 'image/png' });
  }
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return blob.type === 'image/png' ? blob : new Blob([blob], { type: 'image/png' });
}

export async function dataUrlToPngFile(dataUrl: string, filename: string): Promise<File> {
  const safeName = filename.toLowerCase().endsWith('.png') ? filename : `${filename}.png`;
  const blob = await dataUrlToPngBlob(dataUrl);
  return new File([blob], safeName, { type: 'image/png' });
}

function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function isLikelyMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Windows NT|Macintosh|X11|CrOS|Linux x86_64/i.test(ua) && !/Android/i.test(ua)) {
    return false;
  }
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

function openSingleWhatsAppWindow(url: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const link = document.createElement('a');
    link.href = url;
    link.target = 'whatsapp_chat_target';
    link.rel = 'noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

export interface ImageShareResult {
  mode: 'shared' | 'copied' | 'cancelled' | 'fallback';
  message: string;
  whatsappUrl: string;
  whatsappAppUrl: string;
}

export async function shareImageFirstWhatsApp(params: {
  dataUrl: string;
  filename: string;
  phone: string;
}): Promise<ImageShareResult> {
  const { dataUrl, filename, phone } = params;
  const normalizedPhone = normalizeWhatsAppPhone(phone);
  const whatsappUrl = buildWhatsAppPhoneLink(normalizedPhone);
  const whatsappAppUrl = `whatsapp://send?phone=${normalizedPhone}`;
  const safeFilename = filename.toLowerCase().endsWith('.png') ? filename : `${filename}.png`;
  const blob = await dataUrlToPngBlob(dataUrl);

  // Verify real non-blank PNG image before copying or sharing
  if (!blob || blob.size <= 5000) {
    return {
      mode: 'fallback',
      message: 'Receipt image failed to render properly. Please reopen the .img preview and try again.',
      whatsappUrl,
      whatsappAppUrl,
    };
  }

  // 1) Genuine mobile / APK only — NEVER call navigator.share({ files }) on Windows 11 / desktop browsers
  if (
    isLikelyMobileDevice() &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    const file = new File([blob], safeFilename, { type: 'image/png' });
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return {
          mode: 'shared',
          message: 'Receipt image shared.',
          whatsappUrl,
          whatsappAppUrl,
        };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { mode: 'cancelled', message: '', whatsappUrl, whatsappAppUrl };
      }
      // Fall through to clipboard + direct chat redirect
    }
  }

  // 2) Windows 11 / Desktop: Copy PNG to clipboard + reuse single named WhatsApp chat tab (no ?text= wall)
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      openSingleWhatsAppWindow(whatsappUrl);
      return {
        mode: 'copied',
        message: "Receipt copied — paste (Ctrl+V) in customer's WhatsApp chat.",
        whatsappUrl,
        whatsappAppUrl,
      };
    } catch {
      // Clipboard blocked — fall through to PNG download fallback + direct chat redirect
    }
  }

  // 3) Fallback: auto-download PNG so receipt is ready to attach, then open clean customer WhatsApp chat
  downloadDataUrl(dataUrl, safeFilename);
  openSingleWhatsAppWindow(whatsappUrl);
  return {
    mode: 'fallback',
    message: "Receipt downloaded — attach it in customer's WhatsApp chat.",
    whatsappUrl,
    whatsappAppUrl,
  };
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadTextFile(content: string, filename: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  downloadDataUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
