'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import Sidebar from '@/components/Sidebar';
import { useAuth } from '@/context/AuthContext';
import { useTransactions, Transaction } from '@/context/TransactionContext';
import { API_BASE_URL, getAuthHeaders } from '@/lib/api';
import {
  formatRupiah,
  formatSignedRupiah,
  getOrderType,
  getPackagingFee,
  getRoundingAmount,
  getTotalSubLabel,
  getTransactionNotes,
  isTakeawayOrder,
  printTransactionReceipt,
} from '@/lib/transactionHelpers';
import {
  Printer,
  RotateCcw,
  Eye,
  CheckCircle2,
  X,
  ChevronDown,
  User,
  Search,
  CreditCard,
  BarChart2,
  Coins,
  Calendar,
} from 'lucide-react';

const ITEMS_PER_PAGE = 20;

export default function DashboardPage() {
  const { user } = useAuth();
  const {
    transactions,
    filteredTransactions,
    isLoading,
    searchQuery,
    setSearchQuery,
    filterPayment,
    setFilterPayment,
    filterTerminal,
    setFilterTerminal,
    filterStatus,
    setFilterStatus,
    resetFilters,
  } = useTransactions();

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [filterPeriod, setFilterPeriod] = useState<string>('Hari Ini');
  const [registeredCashiers, setRegisteredCashiers] = useState<string[]>([]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadCashiers = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/cashiers`, {
          cache: 'no-store',
          headers: getAuthHeaders(),
        });
        const json = await res.json();
        if (active && res.ok && json.success && Array.isArray(json.data)) {
          const names = (json.data as Array<{ name?: string }>)
            .map((row) => String(row.name || '').trim())
            .filter(Boolean);
          setRegisteredCashiers(names);
        }
      } catch {
        // fallback ke nama kasir dari riwayat transaksi
      }
    };
    void loadCashiers();
    return () => {
      active = false;
    };
  }, []);

  // Daftar nama kasir unik: gabungan data kasir terdaftar (/api/cashiers) & riwayat transaksi
  const cashierOptions = useMemo(() => {
    const seen = new Map<string, string>();
    const addName = (raw?: string) => {
      const clean = raw?.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, clean);
      }
    };
    registeredCashiers.forEach(addName);
    transactions.forEach((tx) => addName(tx.cashier));
    return Array.from(seen.values());
  }, [registeredCashiers, transactions]);

  // Statistik KPI Ringkasan diambil real-time dari data backend/transaksi (Hari Ini)
  const dashboardStats = useMemo(() => {
    let totalCount = 0;
    let totalOmset = 0;
    let tunaiCount = 0;
    let tunaiOmset = 0;
    let qrisCount = 0;
    let qrisOmset = 0;
    let successCount = 0;

    transactions.forEach((tx) => {
      // Hanya menghitung transaksi Hari Ini agar reset ke 0 saat berganti hari
      if (tx.isToday) {
        totalCount++;
        if (tx.status === 'Berhasil') {
          successCount++;
          totalOmset += tx.total;

          if (tx.paymentMethod === 'Tunai') {
            tunaiCount++;
            tunaiOmset += tx.total;
          } else if (tx.paymentMethod === 'QRIS') {
            qrisCount++;
            qrisOmset += tx.total;
          }
        }
      }
    });

    const successRate =
      totalCount > 0
        ? `${((successCount / totalCount) * 100).toFixed(1)}%`
        : '100%';

    return {
      totalCount,
      totalOmset,
      successCount,
      successRate,
      tunaiCount,
      tunaiOmset,
      qrisCount,
      qrisOmset,
    };
  }, [transactions]);

  // Transaksi yang difilter (default hanya menampilkan Hari Ini)
  const displayedTransactions = useMemo(() => {
    return filteredTransactions.filter((tx) => {
      if (filterPeriod === 'Hari Ini') {
        return tx.isToday;
      }
      return true;
    });
  }, [filteredTransactions, filterPeriod]);

  // Pagination Slice
  const totalPages = Math.max(1, Math.ceil(displayedTransactions.length / ITEMS_PER_PAGE));
  const activePage = Math.min(currentPage, totalPages);

  const paginatedTransactions = useMemo(() => {
    const start = (activePage - 1) * ITEMS_PER_PAGE;
    return displayedTransactions.slice(start, start + ITEMS_PER_PAGE);
  }, [displayedTransactions, activePage]);

  // Akumulasi total nominal dari transaksi yang sedang difilter
  const displayedTotalNominal = useMemo(() => {
    return displayedTransactions.reduce(
      (acc, tx) => (tx.status === 'Berhasil' ? acc + tx.total : acc),
      0
    );
  }, [displayedTransactions]);

  // Handler Reset seluruh filter
  const handleResetAllFilters = () => {
    resetFilters();
    setFilterPeriod('Hari Ini');
    setCurrentPage(1);
  };

  // Handler Cetak Struk Web / Printer Thermal
  const handlePrintReceipt = (tx: Transaction) => {
    const opened = printTransactionReceipt(tx);
    if (opened) {
      showToast(`Membuka tampilan cetak struk ${tx.id}...`);
    } else {
      showToast(`Izinkan pop-up browser untuk mencetak struk ${tx.id}.`);
    }
  };

  // Fungsi Export CSV kompatibel Microsoft Excel (UTF-8 BOM)
  const handleExportExcel = () => {
    const headers = [
      'ID Transaksi',
      'Waktu',
      'Kasir',
      'Tipe Pesanan',
      'Menu/Item',
      'Catatan',
      'Metode Bayar',
      'Subtotal',
      'Biaya Bungkus',
      'Pembulatan',
      'Total',
      'Status',
    ];

    const rows = displayedTransactions.map((tx) => [
      tx.id,
      `${tx.time} WIB (${tx.date})`,
      `${tx.cashier} (${tx.terminal})`,
      getOrderType(tx),
      `${tx.itemsSummary} (${tx.totalItems} item)`,
      getTransactionNotes(tx) ?? '-',
      tx.paymentMethod,
      formatRupiah(tx.subtotal),
      formatRupiah(getPackagingFee(tx)),
      formatSignedRupiah(getRoundingAmount(tx)),
      formatRupiah(tx.total),
      tx.status,
    ]);

    const csvContent =
      '\uFEFF' +
      [
        headers.join(','),
        ...rows.map((row) =>
          row.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(',')
        ),
      ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Laporan_Transaksi_PrekDuaDara.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('Laporan transaksi berhasil diunduh!');
  };

  return (
    <div className="min-h-screen print:min-h-0 bg-[#FAF6EC] print:bg-white flex font-sans items-stretch text-[#143020]">
      {/* Notifikasi Toast Modern (Pojok Kanan Bawah) */}
      {toastMessage && (
        <div className="print:hidden fixed bottom-6 right-6 z-50 bg-[#102B1B] text-[#F4EFE4] border border-[#285038] px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 text-xs sm:text-sm font-semibold transition-all">
          <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
            <CheckCircle2 size={15} />
          </div>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Modal Preview Struk Kasir Thermal */}
      {selectedTx && (
        <div
          className="print:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedTx(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-neutral-200 w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="bg-[#2D452B] text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Printer size={16} className="text-[#F3A712]" />
                <h3 className="font-display text-sm font-bold tracking-wide">
                  Preview Struk Thermal (80mm)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="p-1 rounded-lg text-gray-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
                title="Tutup"
              >
                <X size={16} />
              </button>
            </div>

            {/* Kertas Struk Thermal */}
            <div className="p-5 bg-[#FAF8F3] max-h-[75vh] overflow-y-auto">
              <div className="bg-white border border-neutral-200 rounded-xl p-5 shadow-xs font-mono text-xs text-black">
                {/* Brand Header Struk */}
                <div className="text-center border-b border-dashed border-neutral-300 pb-3.5 mb-3.5">
                  <div className="font-display font-bold text-base text-black tracking-wide">
                    PREKDUADARA
                  </div>
                  <div className="text-[11px] text-neutral-700 mt-0.5 font-sans font-medium">
                    Spesial Ayam Geprek &amp; Geprek Bakar
                  </div>
                  <div className="text-[11px] text-neutral-700 font-sans font-medium">
                    Gerai Utama • Telp: 0812-8899-7766
                  </div>
                </div>

                {/* Metadata Struk */}
                <div className="space-y-1.5 border-b border-dashed border-neutral-300 pb-3.5 mb-3.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-neutral-800">ID Struk:</span>
                    <span className="font-bold text-black">{selectedTx.id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-800">Waktu:</span>
                    <span className="font-semibold text-black">
                      {selectedTx.date}, {selectedTx.time} WIB
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-800">Kasir:</span>
                    <span className="font-bold text-black">
                      {selectedTx.cashier}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-neutral-800">Tipe Pesanan:</span>
                    <span
                      className={`font-sans font-bold px-2 py-0.5 rounded text-[10px] border ${
                        isTakeawayOrder(selectedTx)
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-[#ECF5EE] text-[#194528] border-[#C6DFCD]'
                      }`}
                    >
                      {getOrderType(selectedTx)}
                    </span>
                  </div>
                </div>

                {/* Ringkasan Item Pesanan (Per Menu Diturunkan ke Bawah) */}
                <div className="border-b border-dashed border-neutral-300 pb-3.5 mb-3.5">
                  <div className="text-[10px] font-bold text-neutral-700 uppercase tracking-wider mb-2">
                    RINCIAN PESANAN ({selectedTx.totalItems} ITEM)
                  </div>
                  <div className="space-y-2">
                    {selectedTx.items && selectedTx.items.length > 0
                      ? selectedTx.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex items-start justify-between gap-2 text-xs leading-relaxed"
                          >
                            <div className="font-bold text-black">
                              <span>
                                {item.quantity}x {item.name}
                              </span>
                              {item.sambal && (
                                <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-[#DC2626] text-[10px] font-sans font-semibold">
                                  🌶️ {item.sambal}
                                </span>
                              )}
                            </div>
                            <span className="font-semibold text-neutral-950 whitespace-nowrap tabular-nums">
                              {formatRupiah(item.subtotal)}
                            </span>
                          </div>
                        ))
                      : selectedTx.itemsSummary
                          .split(/,\s*(?=\d+x|[A-Z])/g)
                          .map((item, idx) => (
                            <div
                              key={idx}
                              className="font-bold text-black text-xs leading-relaxed"
                            >
                              {item.trim()}
                            </div>
                          ))}
                  </div>
                </div>

                {/* Box Highlight Catatan Pesanan */}
                {getTransactionNotes(selectedTx) && (
                  <div className="mb-3.5 p-2.5 rounded-lg bg-[#FFF8EB] border border-[#F0D4A2] font-sans">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#B86A14] mb-0.5">
                      Catatan Pesanan
                    </div>
                    <p className="text-xs text-[#4A2D0B] font-medium leading-relaxed break-words">
                      Catatan: {getTransactionNotes(selectedTx)}
                    </p>
                  </div>
                )}

                {/* Kalkulasi Harga */}
                <div className="space-y-1.5 border-b border-dashed border-neutral-300 pb-3.5 mb-3.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-neutral-800">Subtotal:</span>
                    <span className="font-semibold text-black tabular-nums">
                      {formatRupiah(selectedTx.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-800">Biaya Bungkus:</span>
                    <span className="font-semibold text-black tabular-nums">
                      {formatRupiah(getPackagingFee(selectedTx))}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-800">Pembulatan:</span>
                    <span className="font-semibold text-black tabular-nums">
                      {formatSignedRupiah(getRoundingAmount(selectedTx))}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs font-bold text-black pt-1.5 mt-1 border-t border-neutral-200">
                    <span>TOTAL AKHIR:</span>
                    <span className="text-[#EA8E18] tabular-nums">
                      {formatRupiah(selectedTx.total)}
                    </span>
                  </div>
                </div>

                {/* Metode & Status */}
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between items-center">
                    <span className="text-neutral-800">Metode Bayar:</span>
                    <span className="font-bold text-black">
                      {selectedTx.paymentMethod}
                    </span>
                  </div>
                  {selectedTx.paymentMethod === 'Tunai' && (
                    <>
                      <div className="flex justify-between items-center">
                        <span className="text-neutral-600">Uang Pelanggan:</span>
                        <span className="font-semibold text-neutral-800 tabular-nums">
                          {formatRupiah(selectedTx.cashReceived ?? selectedTx.total)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-neutral-600">Kembalian:</span>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          {formatRupiah(selectedTx.changeAmount ?? 0)}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-neutral-800">Status Transaksi:</span>
                    <span
                      className={`font-bold px-2 py-0.5 rounded text-[10px] ${selectedTx.status === 'Berhasil'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                    >
                      {selectedTx.status}
                    </span>
                  </div>
                </div>

                {/* Footer Struk */}
                <div className="text-center text-[10px] text-neutral-700 font-sans mt-4 pt-3 border-t border-dashed border-neutral-200 space-y-1">
                  <div className="font-semibold text-neutral-900">
                    Harga menu sudah termasuk pajak
                  </div>
                  <div>Matur nuwun sampun mampir! Pedasnya bikin nagih.</div>
                </div>
              </div>
            </div>

            {/* Action Buttons Modal */}
            <div className="px-5 py-3.5 bg-white border-t border-neutral-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="px-4 py-2 border border-neutral-400 hover:bg-gray-50 text-black rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  handlePrintReceipt(selectedTx);
                  setSelectedTx(null);
                }}
                className="px-4 py-2 bg-[#2D452B] hover:bg-[#1E3A1C] text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
              >
                Cetak Struk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. SIDEBAR NAVIGASI (KIRI) */}
      <div className="print:hidden shrink-0">
        <Sidebar />
      </div>

      {/* 2. KONTEN UTAMA (KANAN) */}
      <main className="flex-1 flex flex-col gap-5 px-5 sm:px-8 lg:px-10 py-6 sm:py-7 print:p-0 overflow-x-hidden max-w-full print:overflow-visible">
        {/* Editorial Top Header Bar (Sejajar 1 Baris dengan Aksi Kanan) */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-2xl sm:text-[1.85rem] xl:text-[2.1rem] font-bold text-[#143020] tracking-tight leading-tight">
            Ringkasan &amp; Daftar Transaksi Kasir
          </h1>

          {/* Aksi Header: Cetak Laporan, Export Excel, Online Sync, Profil Admin */}
          <div className="print:hidden flex items-center gap-2.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-4 rounded-full border border-[#1E4A2D] bg-[#FEFCF8] hover:bg-[#ECF5EE] text-[#143020] text-xs font-semibold cursor-pointer transition whitespace-nowrap shrink-0"
            >
              Cetak Laporan
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="h-9 px-4 rounded-full bg-[#194528] hover:bg-[#12331D] text-white text-xs font-semibold shadow-2xs cursor-pointer transition whitespace-nowrap shrink-0"
            >
              Export Excel
            </button>

            {/* Online Sync Pill */}
            <div className="h-9 flex items-center gap-2 px-3.5 bg-[#E6F4EC] border border-[#B2DEC2] text-[#14532D] text-[11px] font-semibold tracking-wide rounded-full shrink-0 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse shrink-0" />
              <span>ONLINE SYNC</span>
            </div>

            {/* User Profile: Admin / Owner */}
            <div className="flex items-center gap-2.5 pl-2.5 shrink-0">
              <div className="text-right">
                <div className="text-xs font-bold text-[#143020] leading-tight whitespace-nowrap">
                  {user?.name || 'Admin'}
                </div>
                <div className="text-[11px] text-[#C87B28] font-medium leading-tight mt-0.5 whitespace-nowrap">
                  {user?.role || 'Owner'}
                </div>
              </div>
              <div className="w-9 h-9 rounded-full bg-[#EE9B2B] text-white font-semibold text-xs flex items-center justify-center shadow-2xs shrink-0">
                <User size={16} strokeWidth={2} />
              </div>
            </div>
          </div>

          <div className="hidden print:block text-right text-xs text-neutral-950">
            <div className="font-display font-bold text-black">
              Laporan Transaksi Kasir PrekDuaDara
            </div>
            <div>
              Terminal: {filterTerminal} | Pembayaran: {filterPayment} | Status: {filterStatus}
            </div>
          </div>
        </header>

        {/* 4 KARTU RINGKASAN SERAGAM (REAL-TIME DARI BACKEND MARIADB) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4 gap-4 print:gap-3">
          {/* Card 1: Total Transaksi Hari Ini */}
          <div className="bg-[#FEFCF8] p-5 print:p-3.5 print:break-inside-avoid print:shadow-none print:min-h-0 rounded-2xl border border-[#E6DFD2] shadow-[0_1px_2px_rgba(20,48,32,0.03)] flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-bold text-[#1D3526] uppercase tracking-[0.06em] leading-snug">
                Total Transaksi Hari Ini
              </p>
              <span className="w-8 h-8 rounded-full bg-[#FBEBD7] text-[#DF7B17] flex items-center justify-center shrink-0 print:hidden">
                <CreditCard size={15} strokeWidth={1.85} />
              </span>
            </div>
            <h2 className="font-sans text-[1.75rem] print:text-lg font-extrabold text-[#DF7B17] mt-2.5 leading-none whitespace-nowrap tabular-nums">
              {dashboardStats.totalCount}
            </h2>
            <p className="text-xs text-[#D67617] font-semibold mt-2">
              {dashboardStats.tunaiCount} Tunai • {dashboardStats.qrisCount} QRIS
            </p>
          </div>

          {/* Card 2: Total Omset Bruto */}
          <div className="bg-[#FEFCF8] p-5 print:p-3.5 print:break-inside-avoid print:shadow-none print:min-h-0 rounded-2xl border border-[#E6DFD2] shadow-[0_1px_2px_rgba(20,48,32,0.03)] flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-bold text-[#1D3526] uppercase tracking-[0.06em] leading-snug">
                Total Omset Bruto
              </p>
              <span className="w-8 h-8 rounded-full bg-[#FBEBD7] text-[#DF7B17] flex items-center justify-center shrink-0 print:hidden">
                <BarChart2 size={15} strokeWidth={1.85} />
              </span>
            </div>
            <h2 className="font-sans text-[1.75rem] print:text-lg font-extrabold text-[#DF7B17] mt-2.5 leading-none whitespace-nowrap tabular-nums">
              {formatRupiah(dashboardStats.totalOmset)}
            </h2>
            <p className="text-xs text-[#2B3B2F] font-medium mt-2">
              Tunai: {formatRupiah(dashboardStats.tunaiOmset)} | QRIS: {formatRupiah(dashboardStats.qrisOmset)}
            </p>
          </div>

          {/* Card 3: Pembayaran QRIS Digital */}
          <div className="bg-[#FEFCF8] p-5 print:p-3.5 print:break-inside-avoid print:shadow-none print:min-h-0 rounded-2xl border border-[#E6DFD2] shadow-[0_1px_2px_rgba(20,48,32,0.03)] flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-bold text-[#1D3526] uppercase tracking-[0.06em] leading-snug">
                Pembayaran QRIS Digital
              </p>
              <span className="w-8 h-8 rounded-full bg-[#FBEBD7] text-[#DF7B17] flex items-center justify-center shrink-0 print:hidden">
                <Coins size={15} strokeWidth={1.85} />
              </span>
            </div>
            <h2 className="font-sans text-[1.75rem] print:text-lg font-extrabold text-[#DF7B17] mt-2.5 leading-none whitespace-nowrap tabular-nums">
              {formatRupiah(dashboardStats.qrisOmset)}
            </h2>
            <p className="text-xs text-[#2B3B2F] font-medium mt-2">
              {dashboardStats.qrisCount} Transaksi Non-Tunai
            </p>
          </div>

          {/* Card 4: Transaksi Berhasil */}
          <div className="bg-[#FEFCF8] p-5 print:p-3.5 print:break-inside-avoid print:shadow-none print:min-h-0 rounded-2xl border border-[#E6DFD2] shadow-[0_1px_2px_rgba(20,48,32,0.03)] flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-bold text-[#1D3526] uppercase tracking-[0.06em] leading-snug">
                Transaksi Berhasil
              </p>
              <span className="w-8 h-8 rounded-full bg-[#FBEBD7] text-[#DF7B17] flex items-center justify-center shrink-0 print:hidden">
                <CheckCircle2 size={15} strokeWidth={1.85} />
              </span>
            </div>
            <h2 className="font-sans text-[1.75rem] print:text-lg font-extrabold text-[#DF7B17] mt-2.5 leading-none whitespace-nowrap tabular-nums">
              {dashboardStats.successCount}
            </h2>
            <p className="text-xs text-[#D67617] font-semibold mt-2">
              {dashboardStats.successRate} success rate
            </p>
          </div>
        </section>

        {/* FILTER BAR TERPISAH DI ATAS KARTU TABEL */}
        <div className="print:hidden flex flex-wrap lg:flex-nowrap items-center gap-2.5 w-full">
          <div className="relative flex-1 min-w-[240px]">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E877B]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari ID struk, kasir, atau nama menu..."
              className="w-full border border-[#E0D8C9] rounded-xl pl-9 pr-4 py-2.5 text-xs sm:text-sm font-medium text-[#143020] placeholder:text-[#8E877B] focus:outline-none focus:border-[#DF7B17] bg-[#FEFCF8] transition"
            />
          </div>

          <div className="relative inline-flex items-center shrink-0">
            <select
              value={filterTerminal}
              onChange={(e) => {
                setFilterTerminal(e.target.value);
                setCurrentPage(1);
              }}
              className={`appearance-none w-[142px] shrink-0 truncate bg-[#FEFCF8] border rounded-full pl-4 pr-8 py-2.5 text-xs font-semibold text-[#143020] cursor-pointer focus:outline-none focus:border-[#DF7B17] transition ${
                filterTerminal !== 'Semua'
                  ? 'border-[#DF9132]'
                  : 'border-[#E0D8C9] hover:border-[#CBBFA9]'
              }`}
            >
              <option value="Semua">Semua Kasir</option>
              {cashierOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-3 text-[#4F5B51]"
            />
          </div>

          <div className="relative inline-flex items-center shrink-0">
            <select
              value={filterPayment}
              onChange={(e) => {
                setFilterPayment(e.target.value);
                setCurrentPage(1);
              }}
              className={`appearance-none w-[174px] shrink-0 truncate bg-[#FEFCF8] border rounded-full pl-4 pr-8 py-2.5 text-xs font-semibold text-[#143020] cursor-pointer focus:outline-none focus:border-[#DF7B17] transition ${
                filterPayment !== 'Semua'
                  ? 'border-[#DF9132]'
                  : 'border-[#E0D8C9] hover:border-[#CBBFA9]'
              }`}
            >
              <option value="Semua">Semua Pembayaran</option>
              <option value="Tunai">Tunai (Cash)</option>
              <option value="QRIS">QRIS</option>
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-3 text-[#4F5B51]"
            />
          </div>

          <div className="relative inline-flex items-center shrink-0">
            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setCurrentPage(1);
              }}
              className={`appearance-none w-[142px] shrink-0 truncate bg-[#FEFCF8] border rounded-full pl-4 pr-8 py-2.5 text-xs font-semibold text-[#143020] cursor-pointer focus:outline-none focus:border-[#DF7B17] transition ${
                filterStatus !== 'Semua'
                  ? 'border-[#DF9132]'
                  : 'border-[#E0D8C9] hover:border-[#CBBFA9]'
              }`}
            >
              <option value="Semua">Semua Status</option>
              <option value="Berhasil">Berhasil</option>
              <option value="Batal">Batal</option>
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-3 text-[#4F5B51]"
            />
          </div>

          <div className="relative inline-flex items-center shrink-0">
            <select
              value={filterPeriod}
              onChange={(e) => {
                setFilterPeriod(e.target.value);
                setCurrentPage(1);
              }}
              className={`appearance-none w-[136px] shrink-0 truncate bg-[#FEFCF8] border rounded-full pl-4 pr-8 py-2.5 text-xs font-semibold text-[#143020] cursor-pointer focus:outline-none focus:border-[#DF7B17] transition ${
                filterPeriod !== 'Hari Ini'
                  ? 'border-[#DF9132]'
                  : 'border-[#E0D8C9] hover:border-[#CBBFA9]'
              }`}
            >
              <option value="Hari Ini">Hari Ini</option>
              <option value="Semua">Semua Riwayat</option>
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-3 text-[#4F5B51]"
            />
          </div>

          <button
            type="button"
            onClick={handleResetAllFilters}
            title="Reset Filter"
            aria-label="Reset Filter"
            className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl border border-[#E0D8C9] bg-[#FEFCF8] hover:border-[#DF9132] hover:text-[#DF7B17] text-[#143020] transition cursor-pointer"
          >
            <RotateCcw size={15} />
          </button>
        </div>

        {/* KARTU TABEL DAFTAR TRANSAKSI */}
        <section className="bg-[#FEFCF8] rounded-2xl p-5 sm:p-6 print:p-3 border border-[#E6DFD2] shadow-[0_1px_2px_rgba(20,48,32,0.03)] print:shadow-none flex-1 flex flex-col gap-4 min-h-[390px] print:min-h-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#143020] tracking-tight">
              Daftar Transaksi
            </h2>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto print:overflow-visible flex-1">
            <table className="w-full min-w-full print:text-[9px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-y border-[#E6DFD2] bg-[#F5F0E6] text-[#4E5A50] font-bold uppercase text-[11px] print:text-[9px] tracking-wider">
                  <th className="py-2.5 pl-3.5 pr-2 w-[100px] whitespace-nowrap print:px-1.5 print:py-2 text-left">
                    ID STRUK
                  </th>
                  <th className="py-2.5 px-2 w-[95px] whitespace-nowrap print:px-1.5 print:py-2 text-left">
                    WAKTU
                  </th>
                  <th className="py-2.5 px-2 w-[115px] whitespace-nowrap print:px-1.5 print:py-2 text-left">
                    KASIR
                  </th>
                  <th className="py-2.5 px-2.5 min-w-[170px] print:px-1.5 print:py-2 text-left">
                    RINGKASAN ITEM
                  </th>
                  <th className="py-2.5 px-2 w-[90px] text-right whitespace-nowrap print:px-1.5 print:py-2">
                    SUBTOTAL
                  </th>
                  <th className="py-2.5 px-2 w-[95px] text-right whitespace-nowrap print:px-1.5 print:py-2">
                    TOTAL AKHIR
                  </th>
                  <th className="py-2.5 px-2 w-[75px] text-center whitespace-nowrap print:px-1.5 print:py-2">
                    METODE
                  </th>
                  <th className="py-2.5 px-2 w-[80px] text-center whitespace-nowrap print:px-1.5 print:py-2">
                    STATUS
                  </th>
                  <th className="py-2.5 pl-2 pr-3.5 w-[70px] text-center whitespace-nowrap print:hidden">
                    AKSI
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE7DA] text-[#143020]">
                {isLoading ? (
                  <tr>
                    <td colSpan={9} className="h-[240px] text-center text-[#5A635C] font-medium align-middle">
                      Memuat data transaksi...
                    </td>
                  </tr>
                ) : paginatedTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="h-[240px] text-center align-middle">
                      <div className="flex flex-col items-center justify-center gap-2.5 text-[#5A635C]">
                        <Calendar size={26} strokeWidth={1.6} className="text-[#B5AEA0]" />
                        <span className="text-sm font-medium">
                          {filterPeriod === 'Hari Ini'
                            ? 'Belum ada transaksi hari ini.'
                            : 'Tidak ada transaksi yang cocok dengan filter.'}
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#FAF5E9]/70 transition-colors">
                      <td className="py-3 pl-3.5 pr-2 text-left font-mono font-bold text-[#143020] whitespace-nowrap">
                        {tx.id}
                      </td>
                      <td className="py-3 px-2 text-left whitespace-nowrap">
                        <div className="font-mono font-bold text-[#143020]">{tx.time} WIB</div>
                        <div className="text-[11px] text-[#667067] font-medium">{tx.date}</div>
                      </td>
                      <td className="py-3 px-2 text-left whitespace-nowrap">
                        <div className="font-semibold text-[#143020]">{tx.cashier}</div>
                      </td>
                      <td className="py-3 px-2.5 text-left">
                        <div className="font-semibold text-[#143020] leading-snug break-words max-w-[260px]" title={tx.itemsSummary}>
                          {tx.itemsSummary}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                              isTakeawayOrder(tx)
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-[#ECF5EE] border-[#C6DFCD] text-[#194528]'
                            }`}
                          >
                            {getOrderType(tx)}
                          </span>
                          <span className="text-[11px] text-[#22613A] font-medium">
                            {tx.totalItems} item total
                          </span>
                          {tx.sambalSummary && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-[#DC2626] text-[10px] font-semibold">
                              🌶️ {tx.sambalSummary}
                            </span>
                          )}
                        </div>
                        {getTransactionNotes(tx) && (
                          <div className="mt-1 text-[11px] text-[#7A4A10] bg-[#FEF6E7] border border-[#F2DCB6] rounded-md px-2 py-0.5 leading-snug max-w-[260px] break-words">
                            <span className="font-semibold">Catatan:</span>{' '}
                            {getTransactionNotes(tx)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right font-medium text-[#2A3A2E] whitespace-nowrap tabular-nums">
                        {formatRupiah(tx.subtotal)}
                      </td>
                      <td className="py-3 px-2 text-right whitespace-nowrap tabular-nums">
                        <div className="font-bold text-[#143020]">
                          {formatRupiah(tx.total)}
                        </div>
                        <div className="text-xs text-stone-400 font-normal leading-tight mt-0.5">
                          {getTotalSubLabel(tx)}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center whitespace-nowrap">
                        <span
                          className={`inline-block font-semibold text-[11px] px-2.5 py-0.5 rounded-full border ${tx.paymentMethod === 'QRIS'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-[#FFF4E5] text-[#B86A14] border-[#F0D4B0]'
                            }`}
                        >
                          {tx.paymentMethod}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-center whitespace-nowrap">
                        <span
                          className={`inline-block font-semibold text-[11px] px-2.5 py-0.5 rounded-full border ${tx.status === 'Berhasil'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3 pl-2 pr-3.5 text-center whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handlePrintReceipt(tx)}
                            className="p-1.5 rounded-lg border border-[#E0D8C9] bg-[#FAF6EC] hover:border-[#DF9132] hover:text-[#DF7B17] text-[#143020] cursor-pointer transition"
                            title="Cetak Struk"
                          >
                            <Printer size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="p-1.5 rounded-lg border border-[#E0D8C9] bg-[#FAF6EC] hover:border-[#DF9132] hover:text-[#DF7B17] text-[#143020] cursor-pointer transition"
                            title="Lihat Detail"
                          >
                            <Eye size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {displayedTransactions.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-[#E0D8C9] bg-[#F5F0E6]/90 font-semibold text-[#143020]">
                    <td
                      colSpan={5}
                      className="py-2.5 pl-3.5 pr-2 text-left text-xs uppercase tracking-wider text-[#2A3A2E]"
                    >
                      Total Rekapitulasi ({displayedTransactions.length} transaksi)
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-[#DF7B17] whitespace-nowrap tabular-nums">
                      {formatRupiah(displayedTotalNominal)}
                    </td>
                    <td
                      colSpan={2}
                      className="py-2.5 px-2 text-center text-[11px] font-semibold text-[#22613A] whitespace-nowrap"
                    >
                      Transaksi Selesai
                    </td>
                    <td className="py-2.5 pl-2 pr-3.5 print:hidden"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Pagination Bar */}
          <div className="print:hidden pt-3 border-t border-[#EDE7DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#5A635C] font-medium">
            <div>
              Menampilkan{' '}
              <strong className="text-[#143020] font-semibold">
                {paginatedTransactions.length}
              </strong>{' '}
              dari{' '}
              <strong className="text-[#143020] font-semibold">
                {displayedTransactions.length}
              </strong>{' '}
              transaksi
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={activePage <= 1}
                onClick={() => setCurrentPage(Math.max(1, activePage - 1))}
                className="px-3.5 py-1.5 border border-[#DDD4C4] rounded-lg text-[#143020] font-medium hover:bg-[#F5F0E6] disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              >
                Sebelumnya
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`w-8 h-8 rounded-lg font-semibold transition cursor-pointer ${activePage === page
                    ? 'bg-[#102B1B] text-[#F4EFE4]'
                    : 'border border-[#DDD4C4] text-[#143020] hover:bg-[#F5F0E6]'
                    }`}
                >
                  {page}
                </button>
              ))}
              <button
                type="button"
                disabled={activePage >= totalPages}
                onClick={() => setCurrentPage(Math.min(totalPages, activePage + 1))}
                className="px-3.5 py-1.5 border border-[#DDD4C4] rounded-lg text-[#143020] font-semibold hover:bg-[#F5F0E6] disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
              >
                Selanjutnya
              </button>
            </div>
          </div>
        </section>

        {/* FOOTER SYSTEM */}
        <footer className="print:hidden pt-2 pb-2 border-t border-[#E6DFD2] flex items-center justify-between text-xs text-[#6B726A] font-medium">
          <span className="font-display font-bold text-[#DF7B17]">PrekDuaDara</span>
          <span>&copy; 2026 PrekDuaDara. All rights reserved.</span>
        </footer>
      </main>
    </div>
  );
}
