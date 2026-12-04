'use client';

import React, { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import { API_BASE_URL, getAuthHeaders } from '@/lib/api';

export interface TransactionItem {
  productId?: number | null;
  name: string;
  category?: string;
  sambal?: string | null;
  price: number;
  quantity: number;
  subtotal: number;
}

export type OrderType = 'Dine-In' | 'Takeaway' | 'Ojol Delivery';

export interface Transaction {
  id: string;
  time: string;
  date: string;
  rawCreatedAt?: string;
  isToday?: boolean;
  cashier: string;
  terminal: string;
  itemsSummary: string;
  items?: TransactionItem[];
  sambalSummary?: string;
  totalItems: number;
  order_type: OrderType;
  subtotal: number;
  diskon: number;
  packaging_fee: number;
  rounding_amount: number;
  notes?: string | null;
  total: number;
  cashReceived?: number;
  changeAmount?: number;
  paymentMethod: 'Tunai' | 'QRIS';
  status: 'Berhasil' | 'Batal';
  branch?: string;
  orderType?: OrderType;
  packagingFee?: number;
  roundingDiff?: number;
  addons?: string;
  relativeTime?: string;
}

interface TransactionStats {
  totalCount: number;
  totalOmset: number;
  successCount: number;
  successRate: string;
  tunaiCount: number;
  tunaiOmset: number;
  qrisCount: number;
  qrisOmset: number;
}

interface TransactionContextType {
  transactions: Transaction[];
  filteredTransactions: Transaction[];
  isLoading: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  filterPayment: string;
  setFilterPayment: (p: string) => void;
  filterTerminal: string;
  setFilterTerminal: (t: string) => void;
  filterStatus: string;
  setFilterStatus: (s: string) => void;
  resetFilters: () => void;
  addTransaction: (tx: Omit<Transaction, 'id' | 'time' | 'date'>) => void;
  addSimulatedTransaction: () => void;
  stats: TransactionStats;
  todayStats: TransactionStats;
}

function isDateToday(rawDate?: string): boolean {
  if (!rawDate) return true;
  const d = new Date(rawDate);
  if (isNaN(d.getTime())) return true;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

interface RawTransactionItem {
  productId?: number | string | null;
  name?: string;
  product_name?: string;
  category?: string;
  sambal?: string | null;
  price?: number | string;
  quantity?: number | string;
  subtotal?: number | string;
}

interface RawTransaction {
  id: string;
  time?: string;
  created_at?: string;
  cashier?: string;
  items?: string | RawTransactionItem[];
  itemsSummary?: string;
  sambal?: string | null;
  totalItems?: number | string;
  subtotal?: number | string;
  packagingFee?: number | string;
  packaging_fee?: number | string;
  roundingAmount?: number | string;
  rounding_amount?: number | string;
  roundingDiff?: number | string;
  rounding_diff?: number | string;
  orderType?: string;
  order_type?: string;
  notes?: string | null;
  note?: string | null;
  catatan?: string | null;
  total?: number | string;
  cashReceived?: number | string;
  cash_received?: number | string;
  amount_paid?: number | string;
  changeAmount?: number | string;
  change_amount?: number | string;
  paymentMethod?: string;
}

const TransactionContext = createContext<TransactionContextType | undefined>(undefined);

export function TransactionProvider({ children }: { children: React.ReactNode }) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Ambil transaksi real-time dari database MariaDB
  const fetchTransactionsFromBackend = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/transactions`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        if (json.data.length > 0) {
          const mapped: Transaction[] = (json.data as RawTransaction[]).map((tx) => {
            let terminalName = 'Pos-01 (Rian)';
            if (tx.cashier && tx.cashier.toLowerCase().includes('siti')) {
              terminalName = 'Pos-02 (Siti)';
            } else if (tx.cashier && tx.cashier.toLowerCase().includes('budi')) {
              terminalName = 'Pos-03 (Budi)';
            }

            const isQris = String(tx.paymentMethod).toLowerCase().includes('qris');
            const isToday = isDateToday(tx.created_at);
            const dateStr = tx.created_at
              ? (isToday
                  ? 'Hari ini'
                  : new Date(tx.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }))
              : 'Hari ini';

            // Parse array rincian item (termasuk field sambal) dari backend
            let parsedItems: TransactionItem[] = [];
            try {
              const rawItems: unknown =
                typeof tx.items === 'string' ? JSON.parse(tx.items) : tx.items;
              if (Array.isArray(rawItems)) {
                parsedItems = (rawItems as RawTransactionItem[])
                  .filter((it) => it && (it.name || it.product_name))
                  .map((it) => ({
                    productId: it.productId ? Number(it.productId) : null,
                    name: String(it.name || it.product_name || 'Menu'),
                    category: it.category ? String(it.category) : undefined,
                    sambal:
                      typeof it.sambal === 'string' && it.sambal.trim() !== ''
                        ? it.sambal.trim()
                        : null,
                    price: Number(it.price) || 0,
                    quantity: Number(it.quantity) || 1,
                    subtotal:
                      Number(it.subtotal) ||
                      (Number(it.price) || 0) * (Number(it.quantity) || 1),
                  }));
              }
            } catch {
              parsedItems = [];
            }

            const sambalList = Array.from(
              new Set(
                parsedItems
                  .map((it) => it.sambal)
                  .filter((s): s is string => Boolean(s))
              )
            );
            const topLevelSambal =
              typeof tx.sambal === 'string' && tx.sambal.trim() !== ''
                ? tx.sambal.trim()
                : null;
            if (sambalList.length === 0 && topLevelSambal) {
              sambalList.push(topLevelSambal);
            }
            const sambalSummary = sambalList.join(', ');

            const builtItemsSummary =
              parsedItems.length > 0
                ? parsedItems
                    .map((it) =>
                      it.sambal
                        ? `${it.quantity}x ${it.name} (${it.sambal})`
                        : `${it.quantity}x ${it.name}`
                    )
                    .join(', ')
                : tx.itemsSummary
                  ? topLevelSambal &&
                    !String(tx.itemsSummary)
                      .toLowerCase()
                      .includes(topLevelSambal.toLowerCase())
                    ? `${tx.itemsSummary} (${topLevelSambal})`
                    : String(tx.itemsSummary)
                  : 'Ayam Geprek Bakar + Es Teh';

            const parsedItemsSubtotal = parsedItems.reduce(
              (sum, it) => sum + (Number(it.subtotal) || 0),
              0
            );
            const rawTotalVal = Number(tx.total) || 0;
            const rawOrderType = String(tx.order_type || tx.orderType || '').toLowerCase();
            const resolvedOrderType: OrderType =
              rawOrderType.includes('ojol') ||
              rawOrderType.includes('delivery') ||
              rawOrderType.includes('grab') ||
              rawOrderType.includes('gojek')
                ? 'Ojol Delivery'
                : rawOrderType.includes('takeaway') ||
                    rawOrderType.includes('take_away') ||
                    rawOrderType.includes('take away') ||
                    rawOrderType.includes('bungkus') ||
                    rawOrderType.includes('bawa pulang')
                  ? 'Takeaway'
                  : 'Dine-In';
            const resolvedPackagingFee =
              Number(tx.packaging_fee ?? tx.packagingFee) || 0;
            const resolvedRoundingAmount =
              Number(
                tx.rounding_amount ??
                  tx.roundingAmount ??
                  tx.rounding_diff ??
                  tx.roundingDiff
              ) || 0;
            const rawNotes = tx.notes ?? tx.note ?? tx.catatan;
            const resolvedNotes =
              typeof rawNotes === 'string' && rawNotes.trim() !== ''
                ? rawNotes.trim()
                : null;
            const fallbackDerivedSubtotal =
              rawTotalVal - resolvedPackagingFee - resolvedRoundingAmount;
            const resolvedSubtotal =
              tx.subtotal !== undefined && tx.subtotal !== null && Number(tx.subtotal) > 0
                ? Number(tx.subtotal)
                : parsedItemsSubtotal > 0
                  ? parsedItemsSubtotal
                  : fallbackDerivedSubtotal > 0
                    ? fallbackDerivedSubtotal
                    : rawTotalVal;

            return {
              id: tx.id.startsWith('#') ? tx.id : `#${tx.id}`,
              time: tx.time ? (tx.time.includes(':') ? tx.time : `${tx.time}:00`) : '12:00:00',
              date: dateStr,
              rawCreatedAt: tx.created_at,
              isToday,
              cashier: tx.cashier || 'Kasir PrekDuaDara',
              terminal: terminalName,
              itemsSummary: builtItemsSummary,
              items: parsedItems,
              sambalSummary: sambalSummary || undefined,
              totalItems: Number(tx.totalItems) || 1,
              order_type: resolvedOrderType,
              subtotal: resolvedSubtotal,
              diskon: 0,
              packaging_fee: resolvedPackagingFee,
              rounding_amount: resolvedRoundingAmount,
              notes: resolvedNotes,
              packagingFee: resolvedPackagingFee,
              roundingDiff: resolvedRoundingAmount,
              total: rawTotalVal,
              cashReceived:
                tx.cashReceived !== undefined && tx.cashReceived !== null
                  ? Number(tx.cashReceived)
                  : tx.cash_received !== undefined && tx.cash_received !== null
                    ? Number(tx.cash_received)
                    : isQris
                      ? undefined
                      : rawTotalVal,
              changeAmount:
                tx.changeAmount !== undefined && tx.changeAmount !== null
                  ? Number(tx.changeAmount)
                  : tx.change_amount !== undefined && tx.change_amount !== null
                    ? Number(tx.change_amount)
                    : 0,
              paymentMethod: isQris ? 'QRIS' : 'Tunai',
              status: 'Berhasil',
              branch: 'Gerai Pusat',
              orderType: resolvedOrderType,
              addons: sambalSummary
                ? `Sambal: ${sambalSummary}`
                : `Dilayani oleh ${tx.cashier || 'Kasir'}`,
              relativeTime: 'Tersimpan di DB',
            };
          });
          setTransactions(mapped);
        } else {
          setTransactions([]);
        }
      }
    } catch {
      // Fallback tetap kosong jika server offline
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void fetchTransactionsFromBackend();
    }, 0);
    const interval = setInterval(() => {
      void fetchTransactionsFromBackend();
    }, 15000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [fetchTransactionsFromBackend]);

  // State Filter & Pencarian
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPayment, setFilterPayment] = useState('Semua');
  const [filterTerminal, setFilterTerminal] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState('Semua');

  const resetFilters = () => {
    setSearchQuery('');
    setFilterPayment('Semua');
    setFilterTerminal('Semua');
    setFilterStatus('Semua');
  };

  const addTransaction = (newTx: Omit<Transaction, 'id' | 'time' | 'date'>) => {
    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0];
    const idStr = `#TRX-${now.getFullYear()}${(now.getMonth() + 1).toString().padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const resolvedOrderType: OrderType =
      newTx.order_type ?? newTx.orderType ?? 'Dine-In';
    const resolvedPackagingFee = newTx.packaging_fee ?? newTx.packagingFee ?? 0;
    const resolvedRoundingAmount = newTx.rounding_amount ?? newTx.roundingDiff ?? 0;

    const fullTx: Transaction = {
      ...newTx,
      order_type: resolvedOrderType,
      orderType: resolvedOrderType,
      packaging_fee: resolvedPackagingFee,
      packagingFee: resolvedPackagingFee,
      rounding_amount: resolvedRoundingAmount,
      roundingDiff: resolvedRoundingAmount,
      notes: newTx.notes ?? null,
      id: idStr,
      time: timeStr,
      date: 'Hari ini',
      rawCreatedAt: now.toISOString(),
      isToday: true,
    };

    setTransactions((prev) => [fullTx, ...prev]);
  };

  const addSimulatedTransaction = () => {
    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0];
    const idStr = `#TRX-${now.getFullYear()}${(now.getMonth() + 1).toString().padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const simTx: Transaction = {
      id: idStr,
      time: timeStr,
      date: 'Hari ini',
      rawCreatedAt: now.toISOString(),
      isToday: true,
      cashier: 'Rian Pratama',
      terminal: 'Pos-01 (Rian)',
      itemsSummary: '1x Ayam Geprek Bakar + Es Teh',
      totalItems: 1,
      order_type: 'Dine-In',
      subtotal: 18000,
      diskon: 0,
      packaging_fee: 0,
      rounding_amount: 0,
      notes: null,
      packagingFee: 0,
      roundingDiff: 0,
      total: 18000,
      paymentMethod: 'QRIS',
      status: 'Berhasil',
      branch: 'Gerai Pusat',
      orderType: 'Dine-In',
      addons: '+ Sambal Cobek Bakar Lv 2',
      relativeTime: 'Baru saja',
    };

    setTransactions((prev) => [simTx, ...prev]);
  };

  // Filter Transactions
  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      const normalizedQuery = searchQuery.toLowerCase();
      const matchSearch =
        searchQuery === '' ||
        tx.id.toLowerCase().includes(normalizedQuery) ||
        tx.cashier.toLowerCase().includes(normalizedQuery) ||
        tx.itemsSummary.toLowerCase().includes(normalizedQuery) ||
        (tx.notes ?? '').toLowerCase().includes(normalizedQuery);

      const matchPayment =
        filterPayment === 'Semua' ||
        (filterPayment === 'Tunai' && tx.paymentMethod === 'Tunai') ||
        (filterPayment === 'QRIS' && tx.paymentMethod === 'QRIS');

      const matchTerminal =
        filterTerminal === 'Semua' ||
        tx.terminal.toLowerCase().includes(filterTerminal.toLowerCase()) ||
        tx.cashier.toLowerCase().includes(filterTerminal.toLowerCase());

      const matchStatus =
        filterStatus === 'Semua' || tx.status === filterStatus;

      return matchSearch && matchPayment && matchTerminal && matchStatus;
    });
  }, [transactions, searchQuery, filterPayment, filterTerminal, filterStatus]);

  // Statistik Otomatis Hari Ini (Reset ke 0 saat berganti hari)
  const todayStats = useMemo(() => {
    let totalCount = 0;
    let totalOmset = 0;
    let tunaiCount = 0;
    let tunaiOmset = 0;
    let qrisCount = 0;
    let qrisOmset = 0;
    let successCount = 0;

    transactions.forEach((tx) => {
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
      totalCount > 0 ? `${((successCount / totalCount) * 100).toFixed(1)}%` : '100%';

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

  // Statistik Otomatis Semua Riwayat
  const stats = useMemo(() => {
    const totalCount = transactions.length;
    let totalOmset = 0;
    let tunaiCount = 0;
    let tunaiOmset = 0;
    let qrisCount = 0;
    let qrisOmset = 0;
    let successCount = 0;

    transactions.forEach((tx) => {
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
    });

    const successRate =
      totalCount > 0 ? `${((successCount / totalCount) * 100).toFixed(1)}%` : '100%';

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

  return (
    <TransactionContext.Provider
      value={{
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
        addTransaction,
        addSimulatedTransaction,
        stats,
        todayStats,
      }}
    >
      {children}
    </TransactionContext.Provider>
  );
}

export function useTransactions(): TransactionContextType {
  const context = useContext(TransactionContext);
  if (!context) {
    throw new Error('useTransactions must be used within a TransactionProvider');
  }
  return context;
}
