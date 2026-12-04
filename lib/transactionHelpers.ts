import type { OrderType, Transaction } from '@/context/TransactionContext';

export function formatRupiah(val: number): string {
  const safeVal = Number.isFinite(val) ? val : 0;
  const absFormatted = Math.abs(safeVal).toLocaleString('id-ID');
  return safeVal < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function formatSignedRupiah(val: number): string {
  const safeVal = Number.isFinite(val) ? val : 0;
  if (safeVal === 0) return 'Rp 0';
  const absFormatted = Math.abs(safeVal).toLocaleString('id-ID');
  return safeVal > 0 ? `+Rp ${absFormatted}` : `-Rp ${absFormatted}`;
}

export function getOrderType(tx: Transaction): OrderType {
  return tx.order_type ?? tx.orderType ?? 'Dine-In';
}

export function getPackagingFee(tx: Transaction): number {
  return tx.packaging_fee ?? tx.packagingFee ?? 0;
}

export function getRoundingAmount(tx: Transaction): number {
  return tx.rounding_amount ?? tx.roundingDiff ?? 0;
}

export function getTransactionNotes(tx: Transaction): string | null {
  if (typeof tx.notes !== 'string') return null;
  const trimmed = tx.notes.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isTakeawayOrder(tx: Transaction): boolean {
  const orderType = getOrderType(tx);
  return orderType === 'Takeaway' || orderType === 'Ojol Delivery';
}

export function getTotalSubLabel(tx: Transaction): string {
  const orderType = getOrderType(tx);
  const isTakeaway = orderType === 'Takeaway' || orderType === 'Ojol Delivery';
  const packagingFee = getPackagingFee(tx);
  const roundingAmount = getRoundingAmount(tx);
  const hasExplicitPackaging = packagingFee > 0;
  const hasExplicitRounding = roundingAmount !== 0;

  // Fallback jika baris lama tidak mengirim packaging_fee / rounding_amount terpisah
  const fallbackPackaging =
    !hasExplicitPackaging && isTakeaway && tx.total > tx.subtotal;
  const remainingDiff = tx.total - tx.subtotal - packagingFee;
  const fallbackRounding =
    !hasExplicitRounding &&
    tx.paymentMethod === 'Tunai' &&
    ((!isTakeaway && tx.total !== tx.subtotal) ||
      (hasExplicitPackaging && remainingDiff !== 0));

  const hasPackaging = hasExplicitPackaging || fallbackPackaging;
  const hasRounding = hasExplicitRounding || fallbackRounding;

  if (hasPackaging && hasRounding) {
    return '+Bungkus • Pembulatan';
  }
  if (hasPackaging) {
    return '+Bungkus';
  }
  if (hasRounding) {
    return 'Pembulatan';
  }
  if (isTakeaway) {
    return orderType;
  }
  return 'Dine-in';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function printTransactionReceipt(tx: Transaction): boolean {
  if (typeof window === 'undefined') return false;

  const orderType = getOrderType(tx);
  const packagingFee = getPackagingFee(tx);
  const roundingAmount = getRoundingAmount(tx);
  const notes = getTransactionNotes(tx);

  const itemsHtml =
    tx.items && tx.items.length > 0
      ? tx.items
          .map(
            (item) => `
        <div class="item-row">
          <div class="item-name">
            ${escapeHtml(`${item.quantity}x ${item.name}`)}
            ${
              item.sambal
                ? `<div class="item-meta">Sambal: ${escapeHtml(item.sambal)}</div>`
                : ''
            }
          </div>
          <div class="item-price">${escapeHtml(formatRupiah(item.subtotal))}</div>
        </div>`
          )
          .join('')
      : tx.itemsSummary
          .split(/,\s*(?=\d+x|[A-Z])/g)
          .map(
            (line) => `
        <div class="item-row">
          <div class="item-name">${escapeHtml(line.trim())}</div>
        </div>`
          )
          .join('');

  const notesHtml = notes
    ? `<div class="notes-box"><strong>Catatan:</strong> ${escapeHtml(notes)}</div>`
    : '';

  const cashDetailsHtml =
    tx.paymentMethod === 'Tunai'
      ? `
      <div class="row muted">
        <span>Uang Pelanggan</span>
        <span>${escapeHtml(formatRupiah(tx.cashReceived ?? tx.total))}</span>
      </div>
      <div class="row muted">
        <span>Kembalian</span>
        <span>${escapeHtml(formatRupiah(tx.changeAmount ?? 0))}</span>
      </div>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Struk ${escapeHtml(tx.id)} - PrekDuaDara</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      color: #111;
      background: #fff;
      width: 300px;
      max-width: 100%;
    }
    .center { text-align: center; }
    .brand { font-size: 16px; font-weight: 800; letter-spacing: 0.04em; }
    .subtitle { font-size: 10px; color: #444; margin-top: 2px; }
    .divider { border-top: 1px dashed #999; margin: 9px 0; }
    .row { display: flex; justify-content: space-between; gap: 8px; margin: 3px 0; }
    .row.muted { color: #555; font-size: 10px; }
    .row.total { font-size: 13px; font-weight: 800; margin-top: 6px; padding-top: 6px; border-top: 1px solid #333; }
    .section-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #444; margin-bottom: 5px; }
    .item-row { display: flex; justify-content: space-between; gap: 8px; margin: 4px 0; align-items: flex-start; }
    .item-name { font-weight: 700; line-height: 1.35; }
    .item-meta { font-weight: 400; font-size: 10px; color: #555; }
    .item-price { white-space: nowrap; font-weight: 600; }
    .notes-box {
      margin: 8px 0;
      padding: 6px 8px;
      background: #fff8eb;
      border: 1px dashed #c87b28;
      border-radius: 4px;
      font-size: 10.5px;
      line-height: 1.4;
      word-break: break-word;
    }
    .badge {
      display: inline-block;
      padding: 1px 6px;
      border: 1px solid #333;
      border-radius: 3px;
      font-weight: 700;
      font-size: 10px;
    }
    .tax-note {
      text-align: center;
      font-size: 10px;
      font-weight: 700;
      margin-top: 8px;
    }
    .footer-note {
      text-align: center;
      font-size: 9.5px;
      color: #555;
      margin-top: 4px;
    }
  </style>
</head>
<body>
  <div class="center">
    <div class="brand">PREKDUADARA</div>
    <div class="subtitle">Spesial Ayam Geprek &amp; Geprek Bakar</div>
    <div class="subtitle">Gerai Utama • Telp: 0812-8899-7766</div>
  </div>

  <div class="divider"></div>

  <div class="row"><span>ID Struk</span><strong>${escapeHtml(tx.id)}</strong></div>
  <div class="row"><span>Waktu</span><span>${escapeHtml(`${tx.date}, ${tx.time} WIB`)}</span></div>
  <div class="row"><span>Kasir</span><strong>${escapeHtml(tx.cashier)}</strong></div>
  <div class="row"><span>Tipe Pesanan</span><span class="badge">${escapeHtml(orderType)}</span></div>

  <div class="divider"></div>

  <div class="section-title">Rincian Pesanan (${tx.totalItems} Item)</div>
  ${itemsHtml}
  ${notesHtml}

  <div class="divider"></div>

  <div class="row"><span>Subtotal</span><span>${escapeHtml(formatRupiah(tx.subtotal))}</span></div>
  <div class="row"><span>Biaya Bungkus</span><span>${escapeHtml(formatRupiah(packagingFee))}</span></div>
  <div class="row"><span>Pembulatan</span><span>${escapeHtml(formatSignedRupiah(roundingAmount))}</span></div>
  <div class="row total"><span>TOTAL AKHIR</span><span>${escapeHtml(formatRupiah(tx.total))}</span></div>

  <div class="divider"></div>

  <div class="row"><span>Metode Bayar</span><strong>${escapeHtml(tx.paymentMethod)}</strong></div>
  ${cashDetailsHtml}
  <div class="row"><span>Status</span><strong>${escapeHtml(tx.status)}</strong></div>

  <div class="divider"></div>

  <div class="tax-note">Harga menu sudah termasuk pajak</div>
  <div class="footer-note">Matur nuwun sampun mampir! Pedasnya bikin nagih.</div>

  <script>
    window.addEventListener('load', function() {
      setTimeout(function() {
        window.focus();
        window.print();
      }, 150);
    });
  </script>
</body>
</html>`;

  const printWindow = window.open('', '_blank', 'width=380,height=660');
  if (!printWindow) {
    return false;
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
}
