import * as XLSX from 'xlsx';
import type { Transaction } from '@/context/TransactionContext';

const EXCEL_HEADERS = [
  'ID Transaksi',
  'Waktu',
  'Kasir',
  'Menu / Item',
  'Metode Bayar',
  'Subtotal',
  'Total',
  'Status',
] as const;

export interface ExportExcelResult {
  exported: boolean;
  count: number;
  filename?: string;
}

function formatTransactionTime(tx: Transaction): string {
  if (tx.rawCreatedAt) {
    const parsed = new Date(tx.rawCreatedAt);
    if (!Number.isNaN(parsed.getTime())) {
      const datePart = parsed.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const timePart = tx.time
        ? `${tx.time} WIB`
        : `${parsed.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
          })} WIB`;
      return `${datePart}, ${timePart}`;
    }
  }
  return `${tx.date}, ${tx.time} WIB`;
}

function formatTransactionItems(tx: Transaction): string {
  if (Array.isArray(tx.items) && tx.items.length > 0) {
    return tx.items
      .map((item) => {
        const qty = Number(item.quantity) || 1;
        const name = String(item.name || 'Menu').trim();
        const sambal =
          typeof item.sambal === 'string' && item.sambal.trim() !== ''
            ? ` (${item.sambal.trim()})`
            : '';
        return `${qty}x ${name}${sambal}`;
      })
      .join(' | ');
  }

  return (tx.itemsSummary || '-').trim();
}

function buildDefaultFilename(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `Laporan_Transaksi_PrekDuaDara_${yyyy}-${mm}-${dd}.xlsx`;
}

export function exportTransactionsToExcel(
  transactions: Transaction[],
  customFilename?: string
): ExportExcelResult {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return { exported: false, count: 0 };
  }

  const rows: Array<Array<string | number>> = transactions.map((tx) => {
    const subtotalNum = Number(tx.subtotal);
    const totalNum = Number(tx.total);

    return [
      tx.id,
      formatTransactionTime(tx),
      tx.cashier || 'Kasir PrekDuaDara',
      formatTransactionItems(tx),
      tx.paymentMethod,
      Number.isFinite(subtotalNum) ? subtotalNum : 0,
      Number.isFinite(totalNum) ? totalNum : 0,
      tx.status,
    ];
  });

  // Mulai tepat dari sel A1 tanpa kolom kosong di awal
  const sheetData: Array<Array<string | number>> = [
    [...EXCEL_HEADERS],
    ...rows,
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);

  // Format tampilan mata uang Rupiah pada sel angka Subtotal (kolom F) & Total (kolom G)
  // Nilai tetap berupa tipe number (t: 'n') sehingga langsung bisa dihitung dengan SUM di Excel
  const currencyFormat = '"Rp "#,##0';
  for (let rowIdx = 1; rowIdx <= rows.length; rowIdx++) {
    for (const colIdx of [5, 6]) {
      const cellRef = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
      const cell = worksheet[cellRef];
      if (cell && typeof cell.v === 'number') {
        cell.t = 'n';
        cell.z = currencyFormat;
      }
    }
  }

  // Atur lebar kolom otomatis sesuai panjang konten
  worksheet['!cols'] = EXCEL_HEADERS.map((header, colIdx) => {
    let maxLen = header.length;
    for (const row of rows) {
      const value = row[colIdx];
      const displayStr =
        typeof value === 'number'
          ? `Rp ${Math.round(value).toLocaleString('id-ID')}`
          : String(value ?? '');
      if (displayStr.length > maxLen) {
        maxLen = displayStr.length;
      }
    }
    return { wch: Math.min(Math.max(maxLen + 4, 12), 64) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Laporan Transaksi');

  const filename = customFilename || buildDefaultFilename();
  XLSX.writeFile(workbook, filename);

  return {
    exported: true,
    count: transactions.length,
    filename,
  };
}
