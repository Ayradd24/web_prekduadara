"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { API_BASE_URL, getAuthHeaders } from "@/lib/api";
import { formatRupiah } from "@/lib/transactionHelpers";
import type { Transaction } from "@/context/TransactionContext";
import {
  Banknote,
  List,
  Loader2,
  Plus,
  QrCode,
  Trash2,
  Wallet,
  X,
} from "lucide-react";

export interface DrawerExpense {
  id: string;
  description: string;
  amount: number;
  createdAt?: string;
  cashier?: string;
}

interface RawDrawerExpense {
  id?: string | number;
  description?: string | null;
  keterangan?: string | null;
  note?: string | null;
  notes?: string | null;
  amount?: number | string | null;
  nominal?: number | string | null;
  created_at?: string | null;
  createdAt?: string | null;
  date?: string | null;
  waktu?: string | null;
  cashier?: string | null;
  created_by?: string | null;
}

interface CashSummaryCardProps {
  periodTransactions: Transaction[];
  selectedPeriod: string;
  periodLabel: string;
  appliedCustomRange: { start: string; end: string };
  syncTrigger?: number;
  onNotify?: (msg: string) => void;
}

function toLocalDateStr(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getDateBoundsForPeriod(
  selectedPeriod: string,
  appliedCustomRange: { start: string; end: string }
): { startStr: string; endStr: string; startDate: Date; endDate: Date } {
  const now = new Date();
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  );
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );

  if (selectedPeriod === "Hari Ini") {
    const todayStr = toLocalDateStr(now);
    return {
      startStr: todayStr,
      endStr: todayStr,
      startDate: startOfToday,
      endDate: endOfToday,
    };
  }

  if (selectedPeriod === "7 Hari") {
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return {
      startStr: toLocalDateStr(sevenDaysAgo),
      endStr: toLocalDateStr(now),
      startDate: sevenDaysAgo,
      endDate: endOfToday,
    };
  }

  if (selectedPeriod === "Bulan Ini") {
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
    return {
      startStr: toLocalDateStr(firstOfMonth),
      endStr: toLocalDateStr(now),
      startDate: firstOfMonth,
      endDate: endOfToday,
    };
  }

  if (selectedPeriod === "Kuartal") {
    const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const firstOfQuarter = new Date(
      now.getFullYear(),
      quarterStartMonth,
      1,
      0,
      0,
      0
    );
    return {
      startStr: toLocalDateStr(firstOfQuarter),
      endStr: toLocalDateStr(now),
      startDate: firstOfQuarter,
      endDate: endOfToday,
    };
  }

  if (selectedPeriod === "Kustom") {
    const [sY, sM, sD] = appliedCustomRange.start.split("-").map(Number);
    const [eY, eM, eD] = appliedCustomRange.end.split("-").map(Number);
    if (sY && sM && sD && eY && eM && eD) {
      return {
        startStr: appliedCustomRange.start,
        endStr: appliedCustomRange.end,
        startDate: new Date(sY, sM - 1, sD, 0, 0, 0, 0),
        endDate: new Date(eY, eM - 1, eD, 23, 59, 59, 999),
      };
    }
  }

  const todayStr = toLocalDateStr(now);
  return {
    startStr: todayStr,
    endStr: todayStr,
    startDate: startOfToday,
    endDate: endOfToday,
  };
}

function formatExpenseTimestamp(raw?: string): string {
  if (!raw) return "-";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const datePart = d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timePart = d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${datePart}, ${timePart} WIB`;
}

function mapRawExpense(row: RawDrawerExpense, fallbackIdx: number): DrawerExpense {
  const desc = String(
    row.description ?? row.keterangan ?? row.note ?? row.notes ?? ""
  ).trim();
  const amountVal = Number(row.amount ?? row.nominal) || 0;
  const created =
    row.created_at ?? row.createdAt ?? row.date ?? row.waktu ?? undefined;
  const cashier = row.cashier ?? row.created_by ?? undefined;

  return {
    id:
      row.id !== undefined && row.id !== null
        ? String(row.id)
        : `exp-${fallbackIdx}`,
    description: desc || "Pengeluaran laci",
    amount: amountVal,
    createdAt: created ? String(created) : undefined,
    cashier: cashier ? String(cashier) : undefined,
  };
}

export default function CashSummaryCard({
  periodTransactions,
  selectedPeriod,
  periodLabel,
  appliedCustomRange,
  syncTrigger = 0,
  onNotify,
}: CashSummaryCardProps) {
  const [expenses, setExpenses] = useState<DrawerExpense[]>([]);
  const [isLoadingExpenses, setIsLoadingExpenses] = useState<boolean>(true);

  // Modal Tambah Pengeluaran (+ Catat)
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [formDescription, setFormDescription] = useState<string>("");
  const [formAmount, setFormAmount] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Modal Daftar Rincian Pengeluaran (Rincian)
  const [showListModal, setShowListModal] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Hitung Pendapatan Tunai & QRIS berdasarkan transaksi sesuai filter periode aktif
  const cashMetrics = useMemo(() => {
    let tunaiOmset = 0;
    let tunaiCount = 0;
    let qrisOmset = 0;
    let qrisCount = 0;

    periodTransactions.forEach((tx) => {
      const method = String(tx.paymentMethod || "").toLowerCase();
      if (method.includes("qris")) {
        qrisOmset += tx.total;
        qrisCount += 1;
      } else {
        tunaiOmset += tx.total;
        tunaiCount += 1;
      }
    });

    return { tunaiOmset, tunaiCount, qrisOmset, qrisCount };
  }, [periodTransactions]);

  // Ambil daftar pengeluaran laci sesuai filter waktu aktif
  const fetchDrawerExpenses = useCallback(async () => {
    setIsLoadingExpenses(true);
    try {
      const { startStr, endStr, startDate, endDate } = getDateBoundsForPeriod(
        selectedPeriod,
        appliedCustomRange
      );

      const params = new URLSearchParams();
      params.set("startDate", startStr);
      params.set("endDate", endStr);

      const res = await fetch(
        `${API_BASE_URL}/api/drawer-expenses?${params.toString()}`,
        {
          cache: "no-store",
          headers: getAuthHeaders(),
        }
      );

      if (!res.ok) {
        setExpenses([]);
        return;
      }

      const json = await res.json();
      const rawList: RawDrawerExpense[] = Array.isArray(json)
        ? json
        : Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.expenses)
            ? json.expenses
            : [];

      const mapped = rawList.map(mapRawExpense);

      // Pastikan item yang tampil konsisten dengan rentang waktu filter aktif
      const filteredByPeriod = mapped.filter((item) => {
        if (!item.createdAt) return true;
        const d = new Date(item.createdAt);
        if (Number.isNaN(d.getTime())) return true;
        return d >= startDate && d <= endDate;
      });

      filteredByPeriod.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });

      setExpenses(filteredByPeriod);
    } catch {
      setExpenses([]);
    } finally {
      setIsLoadingExpenses(false);
    }
  }, [selectedPeriod, appliedCustomRange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchDrawerExpenses();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchDrawerExpenses, syncTrigger]);

  const totalDrawerExpenses = useMemo(
    () => expenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [expenses]
  );

  const estimatedDrawerCash = cashMetrics.tunaiOmset - totalDrawerExpenses;

  // Submit Catat Pengeluaran Laci (POST /api/drawer-expenses)
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDesc = formDescription.trim();
    const numericAmount = Number(formAmount.replace(/\D/g, ""));

    if (!cleanDesc) {
      onNotify?.("Keterangan pengeluaran laci wajib diisi!");
      return;
    }
    if (!numericAmount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      onNotify?.("Nominal pengeluaran harus lebih besar dari Rp 0!");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/drawer-expenses`, {
        method: "POST",
        cache: "no-store",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          description: cleanDesc,
          keterangan: cleanDesc,
          amount: numericAmount,
          nominal: numericAmount,
        }),
      });

      let json: { success?: boolean; message?: string } | null = null;
      try {
        json = (await res.json()) as { success?: boolean; message?: string };
      } catch {
        json = null;
      }

      if (res.status === 401 || res.status === 403) {
        onNotify?.(
          json?.message || "Sesi login tidak valid. Silakan login ulang."
        );
        return;
      }

      if (!res.ok || (json && json.success === false)) {
        onNotify?.(
          json?.message || "Gagal menyimpan catatan pengeluaran laci ke server!"
        );
        return;
      }

      setFormDescription("");
      setFormAmount("");
      setShowAddModal(false);
      await fetchDrawerExpenses();
      onNotify?.(
        `Pengeluaran laci "${cleanDesc}" (${formatRupiah(numericAmount)}) berhasil dicatat!`
      );
    } catch {
      onNotify?.("Tidak dapat terhubung ke server untuk mencatat pengeluaran.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Hapus Pengeluaran Laci (DELETE /api/drawer-expenses/:id)
  const handleDeleteExpense = async (item: DrawerExpense) => {
    if (deletingId) return;
    setDeletingId(item.id);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/drawer-expenses/${encodeURIComponent(item.id)}`,
        {
          method: "DELETE",
          cache: "no-store",
          headers: getAuthHeaders(),
        }
      );

      let json: { success?: boolean; message?: string } | null = null;
      try {
        json = (await res.json()) as { success?: boolean; message?: string };
      } catch {
        json = null;
      }

      if (res.status === 401 || res.status === 403) {
        onNotify?.(
          json?.message || "Sesi login tidak valid. Silakan login ulang."
        );
        return;
      }

      if (!res.ok || (json && json.success === false)) {
        onNotify?.(
          json?.message || "Gagal menghapus catatan pengeluaran laci!"
        );
        return;
      }

      await fetchDrawerExpenses();
      onNotify?.(`Catatan pengeluaran "${item.description}" berhasil dihapus.`);
    } catch {
      onNotify?.("Gagal menghubungi server untuk menghapus pengeluaran laci.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      {/* KARTU RINGKASAN KAS (3 KOLOM DALAM SATU KARTU) */}
      <section className="bg-[#FEFCF8] rounded-2xl border border-[#E6DFD2] shadow-[0_1px_2px_rgba(20,48,32,0.03)] overflow-hidden print:break-inside-avoid">
        {/* Header Bar Ringkas */}
        <div className="px-5 py-3 bg-[#F7F3EA]/80 border-b border-[#EDE7DA] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#194528] shrink-0" />
            <h2 className="font-display text-sm font-bold text-[#143020] tracking-tight">
              Ringkasan Kas &amp; Laci Kasir
            </h2>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-[#E6F4EC] text-[#14532D] border border-[#B2DEC2] text-[11px] font-semibold whitespace-nowrap">
            Periode: {periodLabel}
          </span>
        </div>

        {/* 3 Kolom Sejajar dalam Satu Kartu */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#EDE7DA]">
          {/* KOLOM 1: PENDAPATAN TUNAI + ESTIMASI UANG FISIK DI LACI */}
          <div className="p-5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#1D3526] uppercase tracking-[0.06em]">
                  Pendapatan Tunai
                </span>
                <span className="w-8 h-8 rounded-full bg-[#E6F4EC] text-[#14532D] flex items-center justify-center shrink-0">
                  <Banknote size={15} strokeWidth={1.9} />
                </span>
              </div>

              <div className="mt-2">
                <div className="font-sans text-2xl font-extrabold text-[#143020] tracking-tight leading-none tabular-nums">
                  {formatRupiah(cashMetrics.tunaiOmset)}
                </div>
                <p className="text-xs text-[#4A564D] font-medium mt-1.5">
                  {cashMetrics.tunaiCount} transaksi metode Tunai / Cash
                </p>
              </div>
            </div>

            {/* Indikator Estimasi Uang Fisik di Laci */}
            <div className="pt-3 border-t border-[#EDE7DA]">
              <div className="px-3 py-2 rounded-xl bg-[#F4F8F5] border border-[#CBE2D2] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-[#14532D] leading-tight">
                    Estimasi Uang Fisik di Laci
                  </div>
                  <div className="text-[10px] text-[#4A564D] font-medium mt-0.5">
                    Tunai − Pengeluaran Laci
                  </div>
                </div>
                <span
                  className={`font-sans text-sm font-extrabold whitespace-nowrap tabular-nums ${
                    estimatedDrawerCash < 0
                      ? "text-[#DC2626]"
                      : "text-[#14532D]"
                  }`}
                >
                  {formatRupiah(estimatedDrawerCash)}
                </span>
              </div>
            </div>
          </div>

          {/* KOLOM 2: PENDAPATAN QRIS */}
          <div className="p-5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#1D3526] uppercase tracking-[0.06em]">
                  Pendapatan QRIS
                </span>
                <span className="w-8 h-8 rounded-full bg-[#E6F4EC] text-[#14532D] flex items-center justify-center shrink-0">
                  <QrCode size={15} strokeWidth={1.9} />
                </span>
              </div>

              <div className="mt-2">
                <div className="font-sans text-2xl font-extrabold text-[#143020] tracking-tight leading-none tabular-nums">
                  {formatRupiah(cashMetrics.qrisOmset)}
                </div>
                <p className="text-xs text-[#4A564D] font-medium mt-1.5">
                  {cashMetrics.qrisCount} transaksi non-tunai (QRIS)
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EDE7DA]">
              <div className="px-3 py-2 rounded-xl bg-[#FAF6EC] border border-[#E6DFD2] flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#2A3A2E]">
                  Masuk ke rekening / e-wallet
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#E6F4EC] text-[#14532D] border border-[#B2DEC2] text-[10px] font-bold whitespace-nowrap">
                  Non-Tunai
                </span>
              </div>
            </div>
          </div>

          {/* KOLOM 3: PENGELUARAN LACI + AKSI CATAT & RINCIAN */}
          <div className="p-5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#1D3526] uppercase tracking-[0.06em]">
                  Pengeluaran Laci
                </span>
                <span className="w-8 h-8 rounded-full bg-[#FBEBD7] text-[#DF7B17] flex items-center justify-center shrink-0">
                  <Wallet size={15} strokeWidth={1.9} />
                </span>
              </div>

              <div className="mt-2">
                <div className="font-sans text-2xl font-extrabold text-[#DF7B17] tracking-tight leading-none tabular-nums">
                  {isLoadingExpenses ? "..." : formatRupiah(totalDrawerExpenses)}
                </div>
                <p className="text-xs text-[#4A564D] font-medium mt-1.5">
                  {isLoadingExpenses
                    ? "Memuat catatan kas keluar..."
                    : `${expenses.length} catatan kas keluar / belanja dadakan`}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EDE7DA] print:hidden flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="flex-1 h-9 px-3 rounded-xl bg-[#194528] hover:bg-[#12331D] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer whitespace-nowrap"
              >
                <Plus size={14} />
                <span>Catat</span>
              </button>
              <button
                type="button"
                onClick={() => setShowListModal(true)}
                className="flex-1 h-9 px-3 rounded-xl border border-[#1E4A2D] bg-[#FEFCF8] hover:bg-[#ECF5EE] text-[#143020] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <List size={14} />
                <span>Rincian ({expenses.length})</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* MODAL 1: CATAT PENGELUARAN LACI BARU */}
      {showAddModal && (
        <div
          className="print:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isSubmitting && setShowAddModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-neutral-200 w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#194528] text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet size={16} className="text-[#F3A712]" />
                <h3 className="font-display text-sm font-bold tracking-wide">
                  Catat Pengeluaran Laci
                </h3>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
                title="Tutup"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAddExpense} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#143020] mb-1.5">
                  Keterangan Pengeluaran <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  placeholder="Contoh: Beli es batu, gas LPG 3kg, plastik kresek..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full border border-[#D8D0C0] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#143020] placeholder:text-[#8E877B] bg-white focus:outline-none focus:border-[#DF7B17]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#143020]">
                    Nominal (Rp) <span className="text-red-600">*</span>
                  </label>
                  {formAmount && Number(formAmount.replace(/\D/g, "")) > 0 && (
                    <span className="text-[11px] font-semibold text-[#14532D] tabular-nums">
                      {formatRupiah(Number(formAmount.replace(/\D/g, "")))}
                    </span>
                  )}
                </div>
                <div className="flex items-center border border-[#D8D0C0] rounded-xl bg-white px-3.5 py-2.5 focus-within:border-[#DF7B17]">
                  <span className="text-xs font-semibold text-[#4A564D] mr-2 shrink-0">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="25.000"
                    value={formAmount}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "");
                      if (!digits) {
                        setFormAmount("");
                      } else {
                        setFormAmount(
                          parseInt(digits, 10).toLocaleString("id-ID")
                        );
                      }
                    }}
                    className="w-full text-xs sm:text-sm font-bold text-[#143020] outline-none bg-transparent tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-neutral-300 hover:bg-gray-50 text-[#143020] rounded-xl text-xs font-semibold transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-[#194528] hover:bg-[#12331D] disabled:opacity-60 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  {isSubmitting && (
                    <Loader2 size={13} className="animate-spin" />
                  )}
                  <span>{isSubmitting ? "Menyimpan..." : "Simpan"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: RIWAYAT PENGELUARAN LACI (RINCIAN) */}
      {showListModal && (
        <div
          className="print:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowListModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-neutral-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#194528] text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold">
                  Riwayat Pengeluaran Laci ({periodLabel})
                </h3>
                <p className="text-[11px] text-emerald-100 font-medium">
                  Total kas keluar: {formatRupiah(totalDrawerExpenses)} (
                  {expenses.length} catatan)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowListModal(false)}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
                title="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {isLoadingExpenses ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-[#5A635C]">
                  <Loader2 size={20} className="animate-spin text-[#194528]" />
                  <span>Memuat riwayat pengeluaran laci...</span>
                </div>
              ) : expenses.length === 0 ? (
                <div className="py-10 text-center space-y-2.5">
                  <p className="text-xs sm:text-sm font-medium text-[#5A635C]">
                    Belum ada catatan pengeluaran laci pada periode{" "}
                    <strong className="text-[#143020]">{periodLabel}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowListModal(false);
                      setShowAddModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#194528] hover:bg-[#12331D] text-white text-xs font-semibold transition cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Catat Pengeluaran Pertama</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-y border-[#E6DFD2] bg-[#F5F0E6] text-[#4E5A50] font-bold uppercase text-[11px] tracking-wider">
                        <th className="py-2.5 px-3 whitespace-nowrap">WAKTU</th>
                        <th className="py-2.5 px-3">KETERANGAN</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          NOMINAL
                        </th>
                        <th className="py-2.5 px-3 text-center whitespace-nowrap w-[64px]">
                          AKSI
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDE7DA] text-[#143020]">
                      {expenses.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-[#FAF5E9]/70 transition-colors"
                        >
                          <td className="py-3 px-3 font-mono text-[11px] text-[#4A564D] whitespace-nowrap">
                            {formatExpenseTimestamp(item.createdAt)}
                          </td>
                          <td className="py-3 px-3 font-semibold text-[#143020] break-words">
                            <div>{item.description}</div>
                            {item.cashier && (
                              <div className="text-[10px] font-medium text-[#667067] mt-0.5">
                                Dicatat oleh: {item.cashier}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-[#DF7B17] whitespace-nowrap tabular-nums">
                            {formatRupiah(item.amount)}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDeleteExpense(item)}
                              title="Hapus catatan pengeluaran"
                              aria-label={`Hapus ${item.description}`}
                              className="p-1.5 rounded-lg border border-neutral-300 hover:border-red-400 hover:bg-red-50 text-neutral-700 hover:text-red-600 disabled:opacity-40 transition cursor-pointer"
                            >
                              {deletingId === item.id ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Trash2 size={13} />
                              )}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-[#E0D8C9] bg-[#F5F0E6]/90 font-bold text-[#143020]">
                        <td colSpan={2} className="py-2.5 px-3 text-xs uppercase">
                          Total Pengeluaran Laci ({expenses.length} catatan)
                        </td>
                        <td className="py-2.5 px-3 text-right text-[#DF7B17] whitespace-nowrap tabular-nums">
                          {formatRupiah(totalDrawerExpenses)}
                        </td>
                        <td className="py-2.5 px-3"></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#FAF8F3] border-t border-[#EDE7DA] flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowListModal(false);
                  setShowAddModal(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#194528] hover:bg-[#12331D] text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus size={13} />
                <span>Catat Pengeluaran</span>
              </button>
              <button
                type="button"
                onClick={() => setShowListModal(false)}
                className="px-4 py-2 border border-neutral-300 bg-white hover:bg-gray-50 text-[#143020] rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
