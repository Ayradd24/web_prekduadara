"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import Sidebar from "@/components/Sidebar";
import TimeWheelPicker from "@/components/TimeWheelPicker";
import { useAuth } from "@/context/AuthContext";
import { API_BASE_URL, getAuthHeaders } from "@/lib/api";
import { isCurrentlyWibAfternoonBreak } from "@/lib/dateTimeWib";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Info,
  Mail,
  Phone,
  QrCode,
  RefreshCw,
  User,
  X,
} from "lucide-react";

type SingleBranchName = "Gerai Utama";

type RoundingOption =
  | "Tanpa Pembulatan"
  | "Kelipatan Rp 100 terdekat"
  | "Kelipatan Rp 500 terdekat"
  | "Kelipatan Rp 1.000 terdekat";

interface BranchStoreSettings {
  outletId: string;
  namaWarung: string;
  slogan: string;
  alamat: string;
  whatsapp: string;
  emailResto: string;
  nib: string;
  logoUrl: string;
  jamBukaWeekday: string;
  jamTutupWeekday: string;
  jamBukaWeekend: string;
  jamTutupWeekend: string;
  autoCloseKasir: boolean;
  istirahatSore: boolean;
  pajakPersen: number;
  biayaKemasan: string;
  aturanPembulatan: RoundingOption;
  cetakLogo: boolean;
  cetakAlamat: boolean;
  nomorAntrianBesar: boolean;
  kodeQrisDinamis: boolean;
  cetakDetailPedas: boolean;
  jumlahSalinanStruk: "1x (Pelanggan)" | "2x (Pelanggan & Dapur)";
  pesanFooter: string;
  autoPrintLunas: boolean;
  channelTunai: boolean;
  channelQris: boolean;
  kapasitasMeja: number;
}

const ROUNDING_OPTIONS: RoundingOption[] = [
  "Tanpa Pembulatan",
  "Kelipatan Rp 100 terdekat",
  "Kelipatan Rp 500 terdekat",
  "Kelipatan Rp 1.000 terdekat",
];

const STORAGE_KEY = "prekduadara_store_settings_v1";

function parseBackendBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "yes", "on", "aktif"].includes(normalized)) return true;
    if (["false", "0", "no", "off", "nonaktif", ""].includes(normalized)) {
      return false;
    }
  }
  return fallback;
}

function pickString(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim() !== "") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

function sanitizePajakPersen(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.min(100, Math.max(0, Number(value.toFixed(2))));
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replace(",", ".");
    if (cleaned === "") return fallback;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) {
      return Math.min(100, Math.max(0, Number(parsed.toFixed(2))));
    }
  }
  return fallback;
}

interface OperationalStatusMeta {
  isOnBreak: boolean;
  label?: string;
}

function extractOperationalStatus(
  d: Record<string, unknown>,
  istirahatSore: boolean
): OperationalStatusMeta {
  const rawBreak =
    d.isOnBreak ?? d.is_on_break ?? d.sedangIstirahat ?? d.sedang_istirahat;
  const rawStatusLabel = pickString(
    d.operationalStatus ??
      d.operational_status ??
      d.storeStatus ??
      d.store_status,
    ""
  );
  const labelIndicatesBreak =
    rawStatusLabel.toLowerCase().includes("istirahat") ||
    rawStatusLabel.toLowerCase().includes("break");
  const isOnBreak =
    rawBreak !== undefined
      ? parseBackendBoolean(rawBreak, false)
      : labelIndicatesBreak ||
        (istirahatSore && isCurrentlyWibAfternoonBreak());

  return {
    isOnBreak,
    label: rawStatusLabel || undefined,
  };
}

function mergeBackendSettings(
  base: BranchStoreSettings,
  d: Record<string, unknown>
): BranchStoreSettings {
  return {
    ...base,
    namaWarung: pickString(d.namaWarung ?? d.nama_warung, base.namaWarung),
    slogan: pickString(d.slogan, base.slogan),
    alamat: pickString(d.alamat, base.alamat),
    whatsapp: pickString(d.whatsapp, base.whatsapp),
    emailResto: pickString(d.emailResto ?? d.email_resto, base.emailResto),
    nib: pickString(d.nib, base.nib),
    jamBukaWeekday: pickString(
      d.jamBukaWeekday ?? d.jam_buka_weekday,
      base.jamBukaWeekday
    ),
    jamTutupWeekday: pickString(
      d.jamTutupWeekday ?? d.jam_tutup_weekday,
      base.jamTutupWeekday
    ),
    jamBukaWeekend: pickString(
      d.jamBukaWeekend ?? d.jam_buka_weekend,
      base.jamBukaWeekend
    ),
    jamTutupWeekend: pickString(
      d.jamTutupWeekend ?? d.jam_tutup_weekend,
      base.jamTutupWeekend
    ),
    autoCloseKasir: parseBackendBoolean(
      d.autoCloseKasir ?? d.auto_close_kasir,
      base.autoCloseKasir
    ),
    istirahatSore: parseBackendBoolean(
      d.istirahatSore ?? d.istirahat_sore,
      base.istirahatSore
    ),
    pajakPersen: sanitizePajakPersen(
      d.pajakPersen ?? d.pajak_persen,
      base.pajakPersen
    ),
    biayaKemasan: pickString(
      d.biayaKemasan ?? d.biaya_kemasan,
      base.biayaKemasan
    ),
    aturanPembulatan:
      ((d.aturanPembulatan ?? d.aturan_pembulatan) as RoundingOption) ||
      base.aturanPembulatan,
    cetakLogo: parseBackendBoolean(d.cetakLogo ?? d.cetak_logo, base.cetakLogo),
    cetakAlamat: parseBackendBoolean(
      d.cetakAlamat ?? d.cetak_alamat,
      base.cetakAlamat
    ),
    nomorAntrianBesar: parseBackendBoolean(
      d.nomorAntrianBesar ?? d.nomor_antrian_besar,
      base.nomorAntrianBesar
    ),
    kodeQrisDinamis: parseBackendBoolean(
      d.kodeQrisDinamis ?? d.kode_qris_dinamis,
      base.kodeQrisDinamis
    ),
    cetakDetailPedas: parseBackendBoolean(
      d.cetakDetailPedas ?? d.cetak_detail_pedas,
      base.cetakDetailPedas
    ),
    pesanFooter: pickString(d.pesanFooter ?? d.pesan_footer, base.pesanFooter),
    autoPrintLunas: parseBackendBoolean(
      d.autoPrintLunas ?? d.auto_print_lunas,
      base.autoPrintLunas
    ),
    channelTunai: parseBackendBoolean(
      d.channelTunai ?? d.channel_tunai,
      base.channelTunai
    ),
    channelQris: parseBackendBoolean(
      d.channelQris ?? d.channel_qris,
      base.channelQris
    ),
  };
}

function buildSettingsPayload(config: BranchStoreSettings) {
  const validatedPajakPersen = sanitizePajakPersen(config.pajakPersen, 0);
  return {
    namaWarung: config.namaWarung,
    slogan: config.slogan,
    alamat: config.alamat,
    whatsapp: config.whatsapp,
    emailResto: config.emailResto,
    nib: config.nib,
    jamBukaWeekday: config.jamBukaWeekday,
    jamTutupWeekday: config.jamTutupWeekday,
    jamBukaWeekend: config.jamBukaWeekend,
    jamTutupWeekend: config.jamTutupWeekend,
    autoCloseKasir: config.autoCloseKasir,
    istirahatSore: config.istirahatSore,
    pajakPersen: validatedPajakPersen,
    pajak_persen: validatedPajakPersen,
    biayaKemasan: config.biayaKemasan,
    aturanPembulatan: config.aturanPembulatan,
    cetakLogo: config.cetakLogo,
    cetakAlamat: config.cetakAlamat,
    nomorAntrianBesar: config.nomorAntrianBesar,
    kodeQrisDinamis: config.kodeQrisDinamis,
    pesanFooter: config.pesanFooter,
    autoPrintLunas: config.autoPrintLunas,
    channelTunai: config.channelTunai,
    channelQris: config.channelQris,
    channelEdc: false,
    channelOjol: false,
  };
}

const DEFAULT_BRANCH_SETTINGS: Record<SingleBranchName, BranchStoreSettings> = {
  "Gerai Utama": {
    outletId: "OUT-001",
    namaWarung: "Ayam Geprek PrekDuaDara",
    slogan: "Spesial Ayam Geprek Cobek & Sambal Uleg Asli",
    alamat: "Jl. Jend. Sudirman No. 45, Malang (Samping Gerbang UM/Matos)",
    whatsapp: "0812-8899-7766",
    emailResto: "halo@prekduadara.id",
    nib: "9120003491824",
    logoUrl: "/logo.png",
    jamBukaWeekday: "09:00 WIB",
    jamTutupWeekday: "22:00 WIB",
    jamBukaWeekend: "09:00 WIB",
    jamTutupWeekend: "23:00 WIB",
    autoCloseKasir: true,
    istirahatSore: false,
    pajakPersen: 0,
    biayaKemasan: "2.000",
    aturanPembulatan: "Kelipatan Rp 500 terdekat",
    cetakLogo: true,
    cetakAlamat: true,
    nomorAntrianBesar: true,
    kodeQrisDinamis: true,
    cetakDetailPedas: true,
    jumlahSalinanStruk: "1x (Pelanggan)",
    pesanFooter:
      "Matur nuwun sampun mampir! Pedasnya bikin nagih. Follow IG @prekduadara.id",
    autoPrintLunas: true,
    channelTunai: true,
    channelQris: true,
    kapasitasMeja: 24,
  },
};

export default function PengaturanTokoPage() {
  const { user } = useAuth();
  // Gerai utama yang sedang dikonfigurasi
  const activeBranchKey: SingleBranchName = "Gerai Utama";

  // State Konfigurasi Semua Cabang & Snapshot Tersimpan
  const [configsByBranch, setConfigsByBranch] = useState<
    Record<SingleBranchName, BranchStoreSettings>
  >(DEFAULT_BRANCH_SETTINGS);
  const [savedConfigsByBranch, setSavedConfigsByBranch] = useState<
    Record<SingleBranchName, BranchStoreSettings>
  >(DEFAULT_BRANCH_SETTINGS);

  // Ref Input File Logo & State UI Interaktif
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [isScanningDevices, setIsScanningDevices] = useState(false);
  const [toastMsg, setToastMsg] = useState<{
    text: string;
    type: "success" | "info" | "warning";
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (text: string, type: "success" | "info" | "warning" = "success") => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToastMsg({ text, type });
      toastTimerRef.current = setTimeout(() => {
        setToastMsg(null);
      }, 3400);
    },
    []
  );

  // Bersihkan timer toast & scan perangkat saat komponen unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      if (scanTimerRef.current) {
        clearTimeout(scanTimerRef.current);
      }
    };
  }, []);

  // State Scroll untuk Floating Action Buttons yang selalu mengikuti layar sampai paling bawah
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [backendStatusMeta, setBackendStatusMeta] =
    useState<OperationalStatusMeta | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      const scrollPos = window.scrollY || document.documentElement.scrollTop;
      setIsScrolled(scrollPos > 120);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Muat dari localStorage dan backend MariaDB saat halaman pertama kali dibuka / di-refresh
  useEffect(() => {
    let isCancelled = false;

    const loadInitialSettings = async () => {
      await Promise.resolve();
      if (isCancelled) return;

      let baseConfig: BranchStoreSettings = {
        ...DEFAULT_BRANCH_SETTINGS["Gerai Utama"],
      };

      try {
        const local = localStorage.getItem(STORAGE_KEY);
        if (local) {
          const parsed = JSON.parse(local);
          if (parsed && typeof parsed === "object") {
            const savedOutlet =
              parsed["Gerai Utama"] || parsed["Cabang Sudirman Utama"] || {};
            const cleanSavedOutlet = { ...savedOutlet };
            delete cleanSavedOutlet.pajakPersen;
            delete cleanSavedOutlet.pajakTipe;
            baseConfig = {
              ...DEFAULT_BRANCH_SETTINGS["Gerai Utama"],
              ...cleanSavedOutlet,
            };
            const localMerged: Record<SingleBranchName, BranchStoreSettings> = {
              "Gerai Utama": baseConfig,
            };
            setConfigsByBranch(localMerged);
            setSavedConfigsByBranch(localMerged);
          }
        }
      } catch { }

      try {
        const res = await fetch(`${API_BASE_URL}/api/settings`, {
          cache: "no-store",
          headers: getAuthHeaders(),
        });
        if (res.ok && !isCancelled) {
          const json = await res.json();
          if (json.success && json.data && typeof json.data === "object") {
            const syncedConfig = mergeBackendSettings(
              baseConfig,
              json.data as Record<string, unknown>
            );
            setBackendStatusMeta(
              extractOperationalStatus(
                json.data as Record<string, unknown>,
                syncedConfig.istirahatSore
              )
            );
            const syncedState: Record<SingleBranchName, BranchStoreSettings> = {
              "Gerai Utama": syncedConfig,
            };
            setConfigsByBranch(syncedState);
            setSavedConfigsByBranch(syncedState);
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(syncedState));
            } catch { }
          }
        }
      } catch (e) {
        console.warn("Gagal memuat pengaturan dari backend:", e);
      }
    };
    void loadInitialSettings();
    return () => {
      isCancelled = true;
    };
  }, []);

  // Konfigurasi cabang aktif saat ini
  const currentConfig = configsByBranch[activeBranchKey];

  // Helper update field pada cabang aktif
  const updateField = <K extends keyof BranchStoreSettings>(
    field: K,
    value: BranchStoreSettings[K]
  ) => {
    setConfigsByBranch((prev) => ({
      ...prev,
      [activeBranchKey]: {
        ...prev[activeBranchKey],
        [field]: value,
      },
    }));
  };

  // Deteksi apakah ada perubahan yang belum disimpan
  const hasUnsavedChanges = useMemo(() => {
    return (
      JSON.stringify(configsByBranch[activeBranchKey]) !==
      JSON.stringify(savedConfigsByBranch[activeBranchKey])
    );
  }, [configsByBranch, savedConfigsByBranch, activeBranchKey]);

  // Hitung jumlah channel pembayaran yang aktif di Section E
  const activeChannelCount = useMemo(() => {
    return [
      currentConfig.channelTunai,
      currentConfig.channelQris,
    ].filter(Boolean).length;
  }, [currentConfig.channelTunai, currentConfig.channelQris]);

  // Kalkulasi Dinamis Struk Thermal 80mm (Section D)
  const receiptSimulation = useMemo(() => {
    const subtotal = 60000; // 38.000 + 12.000 + 10.000

    let finalTotal = subtotal;
    if (currentConfig.aturanPembulatan === "Kelipatan Rp 100 terdekat") {
      finalTotal = Math.round(subtotal / 100) * 100;
    } else if (currentConfig.aturanPembulatan === "Kelipatan Rp 500 terdekat") {
      finalTotal = Math.round(subtotal / 500) * 500;
    } else if (
      currentConfig.aturanPembulatan === "Kelipatan Rp 1.000 terdekat"
    ) {
      finalTotal = Math.round(subtotal / 1000) * 1000;
    }

    return {
      subtotal,
      finalTotal,
    };
  }, [currentConfig.aturanPembulatan]);

  // Handler Unggah Logo Baru (Section A)
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      showToast("Ukuran file logo maksimal 2MB!", "warning");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        updateField("logoUrl", reader.result);
        showToast(`Logo "${file.name}" berhasil dimuat ke pratinjau.`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Helper simpan konfigurasi langsung ke endpoint backend /api/settings & sinkron ke localStorage
  const persistSettingsToBackend = async (
    nextConfig: BranchStoreSettings,
    successMessage: string,
    syncCurrentForm = true
  ): Promise<boolean> => {
    try {
      setIsSaving(true);
      const payload = buildSettingsPayload(nextConfig);

      const res = await fetch(`${API_BASE_URL}/api/settings`, {
        method: "PUT",
        cache: "no-store",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload),
      });

      let json: {
        success?: boolean;
        message?: string;
        data?: Record<string, unknown>;
      } | null = null;
      try {
        json = (await res.json()) as {
          success?: boolean;
          message?: string;
          data?: Record<string, unknown>;
        };
      } catch {
        json = null;
      }

      if (res.status === 401 || res.status === 403) {
        showToast(
          json?.message ||
            "Sesi login tidak valid. Silakan login ulang agar pengaturan tersimpan ke database.",
          "warning"
        );
        return false;
      }

      if (!res.ok || (json && json.success === false)) {
        showToast(
          json?.message || "Gagal menyimpan pengaturan ke database backend!",
          "warning"
        );
        return false;
      }

      const persistedConfig =
        json?.data && typeof json.data === "object"
          ? mergeBackendSettings(nextConfig, json.data)
          : nextConfig;
      if (json?.data && typeof json.data === "object") {
        setBackendStatusMeta(
          extractOperationalStatus(json.data, persistedConfig.istirahatSore)
        );
      } else {
        setBackendStatusMeta({
          isOnBreak:
            persistedConfig.istirahatSore && isCurrentlyWibAfternoonBreak(),
        });
      }
      const nextState: Record<SingleBranchName, BranchStoreSettings> = {
        [activeBranchKey]: persistedConfig,
      };

      if (syncCurrentForm) {
        setConfigsByBranch(nextState);
      }
      setSavedConfigsByBranch(nextState);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch { }
      showToast(successMessage);
      return true;
    } catch (e) {
      console.warn("Gagal sinkronisasi pengaturan ke backend:", e);
      showToast(
        "Tidak dapat terhubung ke server backend untuk menyimpan pengaturan.",
        "warning"
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Handler Simpan Konfigurasi ke Backend & localStorage
  const handleSave = async () => {
    await persistSettingsToBackend(
      currentConfig,
      "Perubahan konfigurasi toko berhasil disimpan ke database!"
    );
  };

  // Handler Toggle Auto-Close Kasir saat Toko Tutup (langsung simpan ke backend tanpa menimpa draf lain)
  const handleToggleAutoCloseKasir = async () => {
    const prevValue = currentConfig.autoCloseKasir;
    const nextValue = !prevValue;
    const nextSavedConfig: BranchStoreSettings = {
      ...savedConfigsByBranch[activeBranchKey],
      autoCloseKasir: nextValue,
    };
    updateField("autoCloseKasir", nextValue);

    const saved = await persistSettingsToBackend(
      nextSavedConfig,
      nextValue
        ? "Auto-Close Kasir diaktifkan dan tersimpan ke database!"
        : "Auto-Close Kasir dinonaktifkan dan tersimpan ke database!",
      false
    );
    if (!saved) {
      updateField("autoCloseKasir", prevValue);
    }
  };

  // Handler Toggle Istirahat / Pergantian Shift Sore (langsung simpan ke backend tanpa menimpa draf lain)
  const handleToggleIstirahatSore = async (checked: boolean) => {
    const prevValue = currentConfig.istirahatSore;
    const nextSavedConfig: BranchStoreSettings = {
      ...savedConfigsByBranch[activeBranchKey],
      istirahatSore: checked,
    };
    updateField("istirahatSore", checked);

    const saved = await persistSettingsToBackend(
      nextSavedConfig,
      checked
        ? "Jadwal istirahat sore diaktifkan dan tersimpan ke database!"
        : "Jadwal istirahat sore dinonaktifkan dan tersimpan ke database!",
      false
    );
    if (!saved) {
      updateField("istirahatSore", prevValue);
    }
  };

  // Handler Konfirmasi Reset ke Data Terakhir Disimpan
  const handleConfirmResetSaved = () => {
    setConfigsByBranch(savedConfigsByBranch);
    setShowResetModal(false);
    showToast(
      "Konfigurasi toko berhasil dikembalikan ke data yang terakhir disimpan."
    );
  };

  // Handler Toggle Channel Pembayaran (Minimal 1 channel wajib aktif)
  const handleToggleChannel = (field: "channelTunai" | "channelQris") => {
    const currentVal = currentConfig[field];
    if (currentVal && activeChannelCount <= 1) {
      showToast(
        "Minimal 1 metode pembayaran harus tetap aktif untuk operasional kasir!",
        "warning"
      );
      return;
    }
    updateField(field, !currentVal);
  };

  // Handler Pindai Ulang Perangkat (Section F)
  const handleRescanDevices = () => {
    if (isScanningDevices) return;
    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
    }
    setIsScanningDevices(true);
    showToast("Memindai ulang perangkat di jaringan lokal...");
    scanTimerRef.current = setTimeout(() => {
      setIsScanningDevices(false);
      showToast(
        "Pemindaian selesai: 2 Printer Thermal & 1 Cash Drawer terhubung."
      );
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-[#FAF6EC] flex font-sans items-stretch text-[#143020]">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 text-xs sm:text-sm font-semibold text-white border transition-all ${toastMsg.type === "success"
            ? "bg-[#102B1B] border-[#285038]"
            : toastMsg.type === "warning"
              ? "bg-amber-600 border-amber-500"
              : "bg-slate-800 border-slate-700"
            }`}
        >
          <div className="w-6 h-6 rounded-full bg-white/15 flex items-center justify-center shrink-0">
            {toastMsg.type === "warning" ? (
              <AlertTriangle size={14} />
            ) : (
              <CheckCircle2 size={15} className="text-emerald-300" />
            )}
          </div>
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Modal Konfirmasi Reset ke Data Terakhir Disimpan */}
      {showResetModal && (
        <div
          onClick={() => setShowResetModal(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-neutral-200 animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-black">
                    Reset ke Data Terakhir Disimpan?
                  </h3>
                  <p className="text-xs text-neutral-800 font-medium mt-0.5">
                    PrekDuaDara (<span className="font-mono">{currentConfig.outletId || "OUT-001"}</span>)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="text-neutral-700 hover:text-black p-1 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-neutral-800 leading-relaxed font-medium mb-6">
              Seluruh perubahan konfigurasi yang belum disimpan akan dibatalkan
              dan dikembalikan ke data yang terakhir Anda simpan di database.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2.5 rounded-xl border border-neutral-400 bg-white hover:bg-gray-50 text-xs font-semibold text-black transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmResetSaved}
                className="px-4 py-2.5 rounded-xl bg-[#EA8E18] hover:bg-[#d67f12] text-xs font-semibold text-white transition shadow-xs cursor-pointer"
              >
                Ya, Kembalikan Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. SIDEBAR KIRI (KONSISTEN DENGAN SEMUA LAMAN DASHBOARD) */}
      <div className="shrink-0">
        <Sidebar />
      </div>

      {/* 2. AREA KONTEN UTAMA */}
      <main className="flex-1 flex flex-col gap-5 px-5 sm:px-8 lg:px-10 py-6 sm:py-7 overflow-x-hidden max-w-full">
        {/* FLOATING ACTION BUTTONS (MURNI HANYA DUA TOMBOL, SELALU MENGIKUTI SCROLL SAMPAI PALING DASAR HALAMAN) */}
        <div
          className={`fixed top-4 sm:top-5 right-4 sm:right-6 lg:right-10 z-50 flex items-center gap-2.5 transition-all duration-300 ${isScrolled
            ? "opacity-100 pointer-events-auto translate-y-0"
            : "opacity-0 pointer-events-none -translate-y-3"
            }`}
        >
          <button
            type="button"
            onClick={() => setShowResetModal(true)}
            className="h-9 px-4 bg-[#FEFCF8] border border-[#1E4A2D] hover:bg-[#ECF5EE] rounded-full text-xs font-semibold text-[#143020] transition shadow-lg cursor-pointer"
          >
            Reset ke Data Terakhir
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="h-9 flex items-center gap-2 px-4 bg-[#194528] hover:bg-[#12331D] disabled:opacity-60 rounded-full text-xs font-semibold text-white transition shadow-lg cursor-pointer"
          >
            {isSaving && <RefreshCw size={14} className="animate-spin" />}
            <span>{isSaving ? "Menyimpan..." : "Simpan Perubahan"}</span>
          </button>
        </div>

        {/* TOP EDITORIAL HEADER BAR (SERAGAM DENGAN RINGKASAN, STOK & KASIR) */}
        <header className="flex flex-col gap-3.5">
          {/* Baris 1: Judul + Status Simpan di Kiri & ONLINE SYNC + Admin/Owner di Kanan Atas */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-display text-2xl sm:text-[1.85rem] xl:text-[2.1rem] font-bold text-[#143020] tracking-tight leading-tight">
                Pengaturan &amp; Konfigurasi Toko
              </h1>
              {hasUnsavedChanges ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FBEBD7] border border-[#F0D4B0] text-[#B86A14] text-[11px] font-semibold whitespace-nowrap">
                  <Clock size={12} className="shrink-0" />
                  <span>Belum Disimpan</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F4EC] border border-[#B2DEC2] text-[#14532D] text-[11px] font-semibold whitespace-nowrap">
                  <CheckCircle2 size={12} className="shrink-0" />
                  <span>Tersimpan</span>
                </span>
              )}
            </div>

            <div className="print:hidden flex items-center gap-2.5 flex-wrap shrink-0">
              {/* Online Sync Pill */}
              <div className="h-9 flex items-center gap-2 px-3.5 bg-[#E6F4EC] border border-[#B2DEC2] text-[#14532D] text-[11px] font-semibold tracking-wide rounded-full shrink-0 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse shrink-0" />
                <span>ONLINE SYNC</span>
              </div>

              {/* User Profile: Admin / Owner */}
              <div className="flex items-center gap-2.5 pl-2.5 shrink-0">
                <div className="text-right">
                  <div className="text-xs font-bold text-[#143020] leading-tight whitespace-nowrap">
                    {user?.name || "Admin"}
                  </div>
                  <div className="text-[11px] text-[#C87B28] font-medium leading-tight mt-0.5 whitespace-nowrap">
                    {user?.role || "Owner"}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-full bg-[#EE9B2B] text-white font-semibold text-xs flex items-center justify-center shadow-2xs shrink-0">
                  <User size={16} strokeWidth={2} />
                </div>
              </div>
            </div>
          </div>

          {/* Baris 2: Tombol Reset & Simpan Perubahan */}
          <div className="print:hidden flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => setShowResetModal(true)}
              className="h-9 px-4 bg-[#FEFCF8] border border-[#1E4A2D] hover:bg-[#ECF5EE] rounded-full text-xs font-semibold text-[#143020] transition cursor-pointer whitespace-nowrap"
            >
              Reset ke Data Terakhir
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="h-9 flex items-center gap-1.5 px-4 bg-[#194528] hover:bg-[#12331D] disabled:opacity-60 rounded-full text-xs font-semibold text-white transition shadow-2xs cursor-pointer whitespace-nowrap"
            >
              {isSaving && <RefreshCw size={13} className="animate-spin" />}
              <span>{isSaving ? "Menyimpan..." : "Simpan Perubahan"}</span>
            </button>
          </div>
        </header>

        {/* A. Profil Gerai & Identitas Restoran */}
        <section className="bg-[#FEFCF8] rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,48,32,0.03)] border border-[#E6DFD2]">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-6 pb-4 border-b border-[#EDE7DA]">
            <div className="flex items-center gap-3.5">
              <span className="w-8 h-8 rounded-xl bg-[#FBEBD7] border border-[#F0D4B0] text-[#B86A14] font-display font-bold text-sm flex items-center justify-center shrink-0">
                A
              </span>
              <h3 className="font-display font-bold text-base text-[#143020]">
                Profil Gerai &amp; Identitas Restoran
              </h3>
            </div>
            <span className="font-mono text-xs font-bold text-[#143020] bg-[#F4EFE4] px-3.5 py-1.5 rounded-lg border border-[#E6DFD2]">
              ID: {currentConfig.outletId}
            </span>
          </div>

          <div className="flex flex-col md:flex-row gap-8 items-stretch">
            {/* Logo Upload Box */}
            <div className="w-full md:w-64 shrink-0 bg-[#F8F9FA] border-2 border-dashed border-neutral-300 rounded-2xl p-6 flex flex-col items-center justify-center">
              <div className="w-28 h-28 rounded-2xl bg-white border border-neutral-200 shadow-sm flex items-center justify-center p-2.5 mb-3.5 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentConfig.logoUrl || "/logo.png"}
                  alt="Logo PrekDuaDara"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <p className="text-[13px] font-semibold text-black text-center">
                Logo Struk &amp; Layar Display
              </p>
              <p className="text-xs text-neutral-800 font-medium text-center mt-1 mb-4">
                Format PNG / SVG (maks. 2MB)
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="bg-[#0D8A52] hover:bg-[#097343] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xs transition cursor-pointer"
              >
                Unggah File Baru
              </button>
            </div>

            {/* Form Fields */}
            <div className="flex-1 flex flex-col gap-4">
              <div>
                <label className="block text-xs font-semibold text-black mb-1.5">
                  Nama Warung / Outlet
                </label>
                <input
                  type="text"
                  value={currentConfig.namaWarung}
                  onChange={(e) => updateField("namaWarung", e.target.value)}
                  className="w-full border border-neutral-300 px-3.5 py-2 rounded-xl text-xs font-medium text-black bg-white focus:outline-none focus:border-[#D97706]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-black mb-1.5">
                  Slogan / Tagline Brand
                </label>
                <input
                  type="text"
                  value={currentConfig.slogan}
                  onChange={(e) => updateField("slogan", e.target.value)}
                  className="w-full border border-neutral-300 px-3.5 py-2 rounded-xl text-xs font-medium text-black bg-white focus:outline-none focus:border-[#D97706]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-black mb-1.5">
                  Alamat Lengkap Gerai
                </label>
                <textarea
                  rows={2}
                  value={currentConfig.alamat}
                  onChange={(e) => updateField("alamat", e.target.value)}
                  className="w-full border border-neutral-300 px-3.5 py-2 rounded-xl text-xs font-medium text-black bg-white resize-none focus:outline-none focus:border-[#D97706]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-black mb-1.5">
                    WhatsApp / CS Warung
                  </label>
                  <div className="flex items-center border border-neutral-300 rounded-xl bg-white px-3.5 py-2 gap-2.5 focus-within:border-[#D97706]">
                    <Phone size={14} className="text-neutral-800 shrink-0" />
                    <input
                      type="text"
                      value={currentConfig.whatsapp}
                      onChange={(e) => updateField("whatsapp", e.target.value)}
                      className="w-full text-xs font-medium text-black outline-none bg-transparent"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-black mb-1.5">
                    Email Restoran
                  </label>
                  <div className="flex items-center border border-neutral-300 rounded-xl bg-white px-3.5 py-2 gap-2.5 focus-within:border-[#D97706]">
                    <Mail size={14} className="text-neutral-800 shrink-0" />
                    <input
                      type="text"
                      value={currentConfig.emailResto}
                      onChange={(e) =>
                        updateField("emailResto", e.target.value)
                      }
                      className="w-full text-xs font-medium text-black outline-none bg-transparent"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-black mb-1.5">
                  Nomor Izin Berusaha (NIB) / NPWP Restoran
                </label>
                <input
                  type="text"
                  value={currentConfig.nib}
                  onChange={(e) => updateField("nib", e.target.value)}
                  className="w-full border border-neutral-300 px-3.5 py-2 rounded-xl text-xs font-mono font-medium text-black bg-white focus:outline-none focus:border-[#D97706]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* B. Jam Buka & Jadwal Operasional */}
        <section className="bg-[#FEFCF8] rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,48,32,0.03)] border border-[#E6DFD2]">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-6 pb-4 border-b border-[#EDE7DA]">
            <div className="flex items-center gap-3.5">
              <span className="w-8 h-8 rounded-xl bg-[#FBEBD7] border border-[#F0D4B0] text-[#B86A14] font-display font-bold text-sm flex items-center justify-center shrink-0">
                B
              </span>
              <h3 className="font-display font-bold text-base text-[#143020]">
                Jam Buka &amp; Jadwal Operasional
              </h3>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {currentConfig.istirahatSore &&
              (backendStatusMeta?.isOnBreak ||
                isCurrentlyWibAfternoonBreak()) ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B86A14] bg-[#FBEBD7] px-3.5 py-1.5 rounded-full border border-[#F0D4B0]">
                  <span className="w-2 h-2 rounded-full bg-[#DF7B17] animate-pulse" />
                  <span>
                    {backendStatusMeta?.label || "Sedang Istirahat Sore"}
                  </span>
                </span>
              ) : (
                <span className="text-xs font-semibold text-[#14532D] bg-[#E6F4EC] px-3.5 py-1.5 rounded-full border border-[#B2DEC2]">
                  {backendStatusMeta?.label || "7 Hari Buka"}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-5">
            {/* Weekday */}
            <div className="p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200">
              <div className="flex justify-between items-center mb-3.5">
                <span className="text-[13px] font-semibold text-black">
                  Senin s/d Jumat (Weekday)
                </span>
                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200">
                  Aktif
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <span className="block text-xs font-medium text-neutral-800 mb-1.5">
                    Jam Buka Kasir
                  </span>
                  <TimeWheelPicker
                    value={currentConfig.jamBukaWeekday}
                    onChange={(val) => updateField("jamBukaWeekday", val)}
                    suffix="WIB"
                    ariaLabel="Jam Buka Kasir Weekday"
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-neutral-800 mb-1.5">
                    Jam Tutup / Closing
                  </span>
                  <TimeWheelPicker
                    value={currentConfig.jamTutupWeekday}
                    onChange={(val) => updateField("jamTutupWeekday", val)}
                    suffix="WIB"
                    ariaLabel="Jam Tutup Kasir Weekday"
                  />
                </div>
              </div>
            </div>

            {/* Weekend */}
            <div className="p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200">
              <div className="flex justify-between items-center mb-3.5">
                <span className="text-[13px] font-semibold text-black">
                  Sabtu &amp; Minggu (Weekend)
                </span>
                <span className="text-xs font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-md border border-amber-200">
                  Peak Hours
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <span className="block text-xs font-medium text-neutral-800 mb-1.5">
                    Jam Buka Kasir
                  </span>
                  <TimeWheelPicker
                    value={currentConfig.jamBukaWeekend}
                    onChange={(val) => updateField("jamBukaWeekend", val)}
                    suffix="WIB"
                    ariaLabel="Jam Buka Kasir Weekend"
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-neutral-800 mb-1.5">
                    Jam Tutup / Closing
                  </span>
                  <TimeWheelPicker
                    value={currentConfig.jamTutupWeekend}
                    onChange={(val) => updateField("jamTutupWeekend", val)}
                    suffix="WIB"
                    ariaLabel="Jam Tutup Kasir Weekend"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Sub-options row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 sm:p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200 flex items-center justify-between gap-4">
              <div>
                <p className="text-[13px] font-semibold text-black">
                  Auto-Close Kasir saat Toko Tutup
                </p>
                <p className="text-xs text-neutral-800 mt-1 font-medium leading-relaxed">
                  Laci kasir otomatis terkunci dan minta rekap Z-Report
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={currentConfig.autoCloseKasir}
                aria-label="Auto-Close Kasir saat Toko Tutup"
                disabled={isSaving}
                onClick={() => void handleToggleAutoCloseKasir()}
                className={`w-11 h-6 inline-flex items-center rounded-full p-1 cursor-pointer disabled:opacity-60 transition-colors shrink-0 ${currentConfig.autoCloseKasir ? "bg-[#0D8A52]" : "bg-gray-300"
                  }`}
              >
                <span
                  className={`bg-white w-4 h-4 rounded-full shadow-xs transform transition-transform ${currentConfig.autoCloseKasir
                    ? "translate-x-5"
                    : "translate-x-0"
                    }`}
                />
              </button>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={currentConfig.istirahatSore}
                  disabled={isSaving}
                  onChange={(e) =>
                    void handleToggleIstirahatSore(e.target.checked)
                  }
                  className="mt-1 w-4 h-4 accent-[#0D8A52] rounded cursor-pointer disabled:opacity-60"
                />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-[13px] font-semibold text-black">
                      Istirahat / Pergantian Shift Sore
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        currentConfig.istirahatSore
                          ? backendStatusMeta?.isOnBreak ||
                            isCurrentlyWibAfternoonBreak()
                            ? "bg-amber-50 text-[#B45309] border-amber-300"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-neutral-100 text-neutral-600 border-neutral-300"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          currentConfig.istirahatSore
                            ? backendStatusMeta?.isOnBreak ||
                              isCurrentlyWibAfternoonBreak()
                              ? "bg-[#DF7B17] animate-pulse"
                              : "bg-emerald-600"
                            : "bg-neutral-400"
                        }`}
                      />
                      <span>
                        {currentConfig.istirahatSore
                          ? backendStatusMeta?.isOnBreak ||
                            isCurrentlyWibAfternoonBreak()
                            ? "Sedang Istirahat"
                            : "Aktif"
                          : "Nonaktif"}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-neutral-800 mt-1 font-medium leading-relaxed">
                    Jeda istirahat sambel &amp; hitung cash drawer (15:00 -
                    15:30 WIB)
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-black bg-white px-3 py-1.5 rounded-lg border border-neutral-200 shrink-0">
                15:00 - 15:30
              </span>
            </div>
          </div>
        </section>

        {/* C. Finansial & Biaya Pembungkusan */}
        <section className="bg-[#FEFCF8] rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,48,32,0.03)] border border-[#E6DFD2]">
          <div className="flex justify-between items-center mb-6 pb-4 border-b border-[#EDE7DA]">
            <div className="flex items-center gap-3.5">
              <span className="w-8 h-8 rounded-xl bg-[#FBEBD7] border border-[#F0D4B0] text-[#B86A14] font-display font-bold text-sm flex items-center justify-center shrink-0">
                C
              </span>
              <h3 className="font-display font-bold text-base text-[#143020]">
                Finansial &amp; Biaya Pembungkusan
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Col 1: Biaya Kemasan Box / Bungkus */}
            <div className="p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200">
              <div className="flex justify-between items-start gap-2 mb-2">
                <label className="text-[13px] font-semibold text-black leading-snug">
                  Biaya Kemasan Box / Bungkus
                </label>
                <span className="text-xs font-semibold text-neutral-800 bg-white px-2 py-0.5 rounded border border-neutral-200 shrink-0">
                  Takeaway
                </span>
              </div>
              <span className="block text-xs text-neutral-800 font-medium mb-2">
                Biaya per porsi (paper lunch box)
              </span>
              <div className="flex items-center bg-white border border-neutral-300 rounded-xl px-3.5 py-2 gap-2">
                <span className="text-xs font-semibold text-neutral-800">Rp</span>
                <input
                  type="text"
                  value={currentConfig.biayaKemasan}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "");
                    if (!digits) {
                      updateField("biayaKemasan", "");
                    } else {
                      const formatted = parseInt(digits, 10).toLocaleString(
                        "id-ID"
                      );
                      updateField("biayaKemasan", formatted);
                    }
                  }}
                  onBlur={() => {
                    if (!currentConfig.biayaKemasan.trim()) {
                      updateField("biayaKemasan", "0");
                    }
                  }}
                  className="w-full text-xs font-semibold text-black outline-none bg-transparent tabular-nums"
                />
              </div>
              <p className="text-xs text-neutral-800 font-medium leading-relaxed mt-3">
                Otomatis ditambahkan saat kasir memilih mode{" "}
                <strong className="font-semibold text-black">Bungkus (Takeaway)</strong>{" "}
                atau pesanan ojol.
              </p>
            </div>

            {/* Col 3: Pembulatan Tunai */}
            <div className="p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200">
              <label className="block text-[13px] font-semibold text-black mb-2">
                Pembulatan Tunai
              </label>
              <span className="block text-xs text-neutral-800 font-medium mb-2">
                Aturan pembulatan kembalian kasir
              </span>
              <select
                value={currentConfig.aturanPembulatan}
                onChange={(e) =>
                  updateField(
                    "aturanPembulatan",
                    e.target.value as RoundingOption
                  )
                }
                className="w-full border border-neutral-400 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white text-black outline-none focus:border-[#D97706] cursor-pointer"
              >
                {ROUNDING_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <div className="flex items-start gap-2 mt-3 text-xs text-neutral-800 font-medium">
                <Info size={14} className="text-neutral-800 shrink-0 mt-0.5" />
                <span>Mencegah selisih koin receh saat jam ramai.</span>
              </div>
            </div>
          </div>
        </section>

        {/* D. Template Struk Kasir & Thermal Printer */}
        <section className="bg-[#FEFCF8] rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,48,32,0.03)] border border-[#E6DFD2]">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-6 pb-4 border-b border-[#EDE7DA]">
            <div className="flex items-center gap-3.5">
              <span className="w-8 h-8 rounded-xl bg-[#FBEBD7] border border-[#F0D4B0] text-[#B86A14] font-display font-bold text-sm flex items-center justify-center shrink-0">
                D
              </span>
              <h3 className="font-display font-bold text-base text-[#143020]">
                Template Struk Kasir &amp; Thermal Printer
              </h3>
            </div>
            <span className="text-xs font-semibold text-[#143020] bg-[#F4EFE4] px-3.5 py-1.5 rounded-full border border-[#E6DFD2]">
              Lebar Kertas: 80mm
            </span>
          </div>

          <div className="flex flex-col lg:flex-row gap-8 items-stretch">
            {/* Left Config Controls */}
            <div className="flex-1 flex flex-col justify-between gap-4 w-full">
              <div className="space-y-4">
                <div>
                  <label className="block text-[13px] font-semibold text-black mb-3">
                    Pilihan Elemen Header Nota
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#F8F9FA] border border-neutral-200 text-xs text-black cursor-pointer hover:bg-gray-100/70 transition">
                      <input
                        type="checkbox"
                        checked={currentConfig.cetakLogo}
                        onChange={(e) =>
                          updateField("cetakLogo", e.target.checked)
                        }
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                      <span className="font-semibold">Cetak Logo PrekDuaDara</span>
                    </label>

                    <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#F8F9FA] border border-neutral-200 text-xs text-black cursor-pointer hover:bg-gray-100/70 transition">
                      <input
                        type="checkbox"
                        checked={currentConfig.cetakAlamat}
                        onChange={(e) =>
                          updateField("cetakAlamat", e.target.checked)
                        }
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                      <span className="font-semibold">
                        Cetak Alamat &amp; WhatsApp
                      </span>
                    </label>

                    <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#F8F9FA] border border-neutral-200 text-xs text-black cursor-pointer hover:bg-gray-100/70 transition">
                      <input
                        type="checkbox"
                        checked={currentConfig.nomorAntrianBesar}
                        onChange={(e) =>
                          updateField("nomorAntrianBesar", e.target.checked)
                        }
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                      <span className="font-semibold">
                        Nomor Antrian Besar (Dapur)
                      </span>
                    </label>

                    <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#F8F9FA] border border-neutral-200 text-xs text-black cursor-pointer hover:bg-gray-100/70 transition">
                      <input
                        type="checkbox"
                        checked={currentConfig.kodeQrisDinamis}
                        onChange={(e) =>
                          updateField("kodeQrisDinamis", e.target.checked)
                        }
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                      <span className="font-semibold">Kode QRIS Dinamis</span>
                    </label>
                    <label className="sm:col-span-2 flex items-center gap-3 p-3.5 rounded-xl bg-[#F8F9FA] border border-neutral-200 text-xs text-black cursor-pointer hover:bg-gray-100/70 transition">
                      <input
                        type="checkbox"
                        checked={currentConfig.cetakDetailPedas ?? true}
                        onChange={(e) =>
                          updateField("cetakDetailPedas", e.target.checked)
                        }
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                      <span className="font-semibold">
                        Detail Level Pedas &amp; Sambal
                      </span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-black mb-2">
                    Pesan Footer Struk (Catatan Penutup)
                  </label>
                  <textarea
                    rows={2}
                    value={currentConfig.pesanFooter}
                    onChange={(e) => updateField("pesanFooter", e.target.value)}
                    className="w-full border border-neutral-300 px-3.5 py-2 rounded-xl text-xs font-medium text-black bg-white resize-none focus:outline-none focus:border-[#D97706]"
                  />
                  <p className="text-xs text-neutral-800 font-medium mt-1.5">
                    Tercetak di bagian paling bawah struk setelah total
                    pembayaran.
                  </p>
                </div>

                <div className="p-4 sm:p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[13px] font-semibold text-black">
                      Auto-Print Setelah Pembayaran Lunas
                    </p>
                    <p className="text-xs text-neutral-800 font-medium mt-1">
                      Langsung mengirim perintah cetak tanpa konfirmasi kasir
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateField("autoPrintLunas", !currentConfig.autoPrintLunas)
                    }
                    className={`w-11 h-6 inline-flex items-center rounded-full p-1 cursor-pointer transition-colors shrink-0 ${currentConfig.autoPrintLunas
                      ? "bg-[#0D8A52]"
                      : "bg-gray-300"
                      }`}
                  >
                    <span
                      className={`bg-white w-4 h-4 rounded-full shadow-xs transform transition-transform ${currentConfig.autoPrintLunas
                        ? "translate-x-5"
                        : "translate-x-0"
                        }`}
                    />
                  </button>
                </div>

                <div className="bg-[#F8F9FA] border border-neutral-200 rounded-xl p-3.5 w-full">
                  <label className="block text-[13px] font-semibold text-black mb-2">
                    Jumlah Salinan Cetak
                  </label>
                  <select
                    value={currentConfig.jumlahSalinanStruk ?? "1x (Pelanggan)"}
                    onChange={(e) =>
                      updateField(
                        "jumlahSalinanStruk",
                        e.target.value as BranchStoreSettings["jumlahSalinanStruk"]
                      )
                    }
                    className="w-full border border-neutral-400 px-3 py-2 rounded-xl text-xs font-semibold text-black bg-white focus:outline-none focus:border-[#D97706]"
                  >
                    <option value="1x (Pelanggan)">1x (Pelanggan)</option>
                    <option value="2x (Pelanggan & Dapur)">
                      2x (Pelanggan &amp; Dapur)
                    </option>
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8F9FA] border border-neutral-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-black">
                  Uji Perangkat Printer (ESC/POS 80mm)
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      showToast(
                        `Mengirim sinyal Tes Cetak Thermal (${activeBranchKey})...`
                      )
                    }
                    className="px-3.5 py-2 bg-white border border-neutral-400 hover:bg-gray-50 rounded-xl text-xs font-semibold text-black hover:text-black transition cursor-pointer shadow-2xs"
                  >
                    Tes Cetak Thermal
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      showToast("Menguji pemotong kertas (Auto-Cutter)...")
                    }
                    className="px-3.5 py-2 bg-white border border-neutral-400 hover:bg-gray-50 rounded-xl text-xs font-semibold text-black hover:text-black transition cursor-pointer shadow-2xs"
                  >
                    Uji Auto-Cutter
                  </button>
                </div>
              </div>
            </div>

            {/* Right Receipt Preview */}
            <div className="w-full lg:w-80 shrink-0 bg-[#F8F9FA] border border-neutral-200 rounded-2xl p-5 flex flex-col items-center">
              <p className="text-xs font-semibold text-center text-neutral-700 tracking-wider uppercase mb-3">
                SIMULASI CETAK KERTAS (80MM)
              </p>
              <div
                className="w-64 bg-white border border-neutral-300 shadow-md p-5 pb-8 relative flex flex-col font-mono text-[10.5px] text-black rounded-t-md"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 6px 100%, #F8F9FA 5px, transparent 6px)",
                  backgroundSize: "12px 12px",
                  backgroundPosition: "bottom",
                  backgroundRepeat: "repeat-x",
                }}
              >
                <div className="text-center mb-2.5">
                  {currentConfig.cetakLogo && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={currentConfig.logoUrl || "/logo.png"}
                      alt="Logo"
                      className="w-8 h-8 rounded-full mx-auto mb-1.5 object-contain"
                    />
                  )}
                  <h4 className="font-bold text-xs tracking-wide uppercase leading-snug">
                    {currentConfig.namaWarung || "PREKDUADARA"}
                  </h4>
                  {currentConfig.cetakAlamat && (
                    <>
                      <p className="text-[9.5px] text-neutral-700 mt-0.5 leading-snug">
                        {currentConfig.alamat}
                      </p>
                      <p className="text-[9.5px] text-neutral-700 mt-0.5">
                        WA: {currentConfig.whatsapp}
                      </p>
                    </>
                  )}
                </div>

                {/* Nomor Antrian Besar (Dapur) */}
                {currentConfig.nomorAntrianBesar && (
                  <div className="my-1.5 py-1.5 px-2 border-y-2 border-gray-900 text-center bg-gray-50">
                    <div className="text-[8.5px] font-bold tracking-widest uppercase text-neutral-700">
                      NOMOR ANTRIAN DAPUR
                    </div>
                    <div className="text-base font-bold tracking-wider text-black leading-tight">
                      ANTRIAN #014
                    </div>
                  </div>
                )}

                <div className="border-t border-dashed border-neutral-300 my-2"></div>

                <div className="flex justify-between font-bold text-[10px]">
                  <span>KASIR: RIAN</span>
                  <span>MEJA: 04</span>
                </div>
                <div className="flex justify-between text-[9.5px] text-neutral-700">
                  <span>#INV-2605-008</span>
                  <span>14:22 WIB</span>
                </div>

                <div className="border-t border-dashed border-neutral-300 my-2"></div>

                <div className="mb-1.5">
                  <div className="flex justify-between font-bold">
                    <span>2x Paket Geprek Ekstra</span>
                    <span>38.000</span>
                  </div>
                  {currentConfig.cetakDetailPedas && (
                    <p className="text-[9px] text-neutral-700">
                      Lvl 5 • Sambal Korek
                    </p>
                  )}
                </div>

                <div className="flex justify-between mb-1.5 font-bold">
                  <span>1x Kulit Crispy Ori</span>
                  <span>12.000</span>
                </div>

                <div className="flex justify-between mb-1 font-bold">
                  <span>2x Es Teh Manis Jumbo</span>
                  <span>10.000</span>
                </div>

                <div className="border-t border-dashed border-neutral-300 my-2"></div>

                <div className="flex justify-between text-[10px] text-neutral-950 mb-1">
                  <span>Subtotal</span>
                  <span>
                    {receiptSimulation.subtotal.toLocaleString("id-ID")}
                  </span>
                </div>

                <div className="flex justify-between font-bold text-xs mt-1 pt-1 border-t border-neutral-300">
                  <span>TOTAL BAYAR</span>
                  <span>
                    Rp {receiptSimulation.finalTotal.toLocaleString("id-ID")}
                  </span>
                </div>
                <div className="flex justify-between text-[9.5px] text-neutral-700 mt-0.5">
                  <span>QRIS (ShopeePay)</span>
                  <span>
                    {receiptSimulation.finalTotal.toLocaleString("id-ID")}
                  </span>
                </div>
                <div className="flex justify-between text-[9.5px] text-neutral-700">
                  <span>Kembali</span>
                  <span>0</span>
                </div>

                {/* Kode QRIS Dinamis */}
                {currentConfig.kodeQrisDinamis && (
                  <div className="mt-2.5 pt-2 border-t border-dashed border-neutral-300 flex flex-col items-center text-center">
                    <div className="p-1.5 bg-white border border-neutral-300 rounded-md">
                      <QrCode size={42} className="text-black" />
                    </div>
                    <span className="text-[8.5px] font-bold text-neutral-700 mt-1 uppercase tracking-wider">
                      SCAN QRIS DINAMIS • LUNAS OTOMATIS
                    </span>
                  </div>
                )}

                <div className="border-t border-dashed border-neutral-300 my-2.5"></div>

                <div className="text-center text-[9px] text-neutral-700 leading-snug space-y-1">
                  <p className="font-semibold text-neutral-900">
                    Harga menu sudah termasuk pajak
                  </p>
                  <p>{currentConfig.pesanFooter}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* E. Metode Pembayaran Kasir (Tunai & QRIS) */}
        <section className="bg-[#FEFCF8] rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,48,32,0.03)] border border-[#E6DFD2]">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-6 pb-4 border-b border-[#EDE7DA]">
            <div className="flex items-center gap-3.5">
              <span className="w-8 h-8 rounded-xl bg-[#FBEBD7] border border-[#F0D4B0] text-[#B86A14] font-display font-bold text-sm flex items-center justify-center shrink-0">
                E
              </span>
              <h3 className="font-display font-bold text-base text-[#143020]">
                Metode Pembayaran Kasir (Tunai &amp; QRIS)
              </h3>
            </div>
            <span
              className={`text-xs font-semibold px-3.5 py-1.5 rounded-full border ${activeChannelCount === 2
                ? "text-[#14532D] bg-[#E6F4EC] border-[#B2DEC2]"
                : "text-[#B86A14] bg-[#FBEBD7] border-[#F0D4B0]"
                }`}
            >
              {activeChannelCount === 2
                ? "Semua Channel Aktif"
                : `${activeChannelCount} dari 2 Channel Aktif`}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-4 sm:p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <Banknote
                  size={18}
                  className="text-emerald-700 mt-0.5 shrink-0"
                />
                <div>
                  <p className="font-semibold text-[13px] text-black">
                    Tunai / Uang Cash
                  </p>
                  <p className="text-xs text-neutral-800 font-medium mt-0.5">
                    Laci kasir otomatis terbuka saat bayar
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleChannel("channelTunai")}
                className={`w-11 h-6 inline-flex items-center rounded-full p-1 cursor-pointer transition-colors shrink-0 ${currentConfig.channelTunai ? "bg-[#0D8A52]" : "bg-gray-300"
                  }`}
              >
                <span
                  className={`bg-white w-4 h-4 rounded-full shadow-xs transform transition-transform ${currentConfig.channelTunai
                    ? "translate-x-5"
                    : "translate-x-0"
                    }`}
                />
              </button>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <QrCode size={18} className="text-blue-700 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-[13px] text-black">
                    QRIS Dinamis (BCA / ShopeePay)
                  </p>
                  <p className="text-xs text-neutral-800 font-medium mt-0.5">
                    Auto-detect nominal &amp; notifikasi instan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleChannel("channelQris")}
                className={`w-11 h-6 inline-flex items-center rounded-full p-1 cursor-pointer transition-colors shrink-0 ${currentConfig.channelQris ? "bg-[#0D8A52]" : "bg-gray-300"
                  }`}
              >
                <span
                  className={`bg-white w-4 h-4 rounded-full shadow-xs transform transition-transform ${currentConfig.channelQris
                    ? "translate-x-5"
                    : "translate-x-0"
                    }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* F. Perangkat Keras Kasir & Tata Letak Meja */}
        <section className="bg-[#FEFCF8] rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,48,32,0.03)] border border-[#E6DFD2]">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-6 pb-4 border-b border-[#EDE7DA]">
            <div className="flex items-center gap-3.5">
              <span className="w-8 h-8 rounded-xl bg-[#FBEBD7] border border-[#F0D4B0] text-[#B86A14] font-display font-bold text-sm flex items-center justify-center shrink-0">
                F
              </span>
              <h3 className="font-display font-bold text-base text-[#143020]">
                Perangkat Keras Kasir &amp; Tata Letak Meja
              </h3>
            </div>
            <button
              type="button"
              onClick={handleRescanDevices}
              disabled={isScanningDevices}
              className="text-xs font-semibold text-[#143020] bg-[#FEFCF8] hover:bg-[#ECF5EE] disabled:opacity-60 border border-[#1E4A2D] px-4 py-2 rounded-full flex items-center gap-2 transition cursor-pointer"
            >
              {isScanningDevices && (
                <RefreshCw size={13} className="animate-spin text-[#EA8E18]" />
              )}
              <span>
                {isScanningDevices
                  ? "Memindai Perangkat..."
                  : "Pindai Ulang Perangkat"}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200">
              <p className="text-xs font-medium text-neutral-800 mb-1">
                Printer Kasir Utama
              </p>
              <p className="font-semibold text-[13px] text-black">
                Epson TM-T82X (LAN)
              </p>
              <p className="text-xs font-mono font-medium text-emerald-700 mt-1.5 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                IP: 192.168.1.201 • Port 9100
              </p>
            </div>

            <div className="p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200">
              <p className="text-xs font-medium text-neutral-800 mb-1">
                Printer Dapur / Cobek
              </p>
              <p className="font-semibold text-[13px] text-black">
                Thermal Kitchen 80mm
              </p>
              <p className="text-xs font-mono font-medium text-emerald-700 mt-1.5 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                IP: 192.168.1.202 • Auto-Buzzer
              </p>
            </div>

            <div className="p-5 rounded-xl bg-[#F8F9FA] border border-neutral-200">
              <p className="text-xs font-medium text-neutral-800 mb-1.5">
                Kapasitas Meja Dine-In
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={
                    currentConfig.kapasitasMeja === 0
                      ? ""
                      : currentConfig.kapasitasMeja
                  }
                  onChange={(e) => {
                    const num = Math.max(
                      0,
                      Math.min(200, parseInt(e.target.value, 10) || 0)
                    );
                    updateField("kapasitasMeja", num);
                  }}
                  onBlur={() => {
                    if (currentConfig.kapasitasMeja < 1) {
                      updateField("kapasitasMeja", 1);
                    }
                  }}
                  className="w-20 border border-neutral-300 bg-white px-2.5 py-2 rounded-lg font-bold text-xs text-black text-center tabular-nums focus:outline-none focus:border-[#D97706]"
                />
                <span className="font-semibold text-[13px] text-black">
                  Meja
                </span>
              </div>
              <p className="text-xs font-medium text-neutral-800 mt-1.5">
                Zona Dalam AC &amp; Area Luar Terbuka
              </p>
            </div>
          </div>
        </section>

        {/* BOTTOM SAVE BAR */}
        <section className="bg-[#FEFCF8] rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(20,48,32,0.03)] border border-[#E6DFD2] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3 text-xs font-semibold text-[#143020]">
            <Info size={16} className="text-[#194528] shrink-0" />
            <span>
              Simpan perubahan agar langsung diterapkan ke kasir.
            </span>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-center">
            {hasUnsavedChanges ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FBEBD7] border border-[#F0D4B0] text-[#B86A14] text-xs font-semibold whitespace-nowrap">
                <Clock size={13} className="shrink-0" />
                <span>Ada Perubahan Belum Disimpan</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E6F4EC] border border-[#B2DEC2] text-[#14532D] text-xs font-semibold whitespace-nowrap">
                <CheckCircle2 size={13} className="shrink-0" />
                <span>Tersimpan</span>
              </span>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-2 text-xs font-semibold text-white bg-[#194528] hover:bg-[#12331D] disabled:opacity-60 px-5 py-2.5 rounded-full transition cursor-pointer shadow-2xs"
            >
              {isSaving && <RefreshCw size={15} className="animate-spin" />}
              <span>{isSaving ? "Menyimpan..." : "Simpan Konfigurasi Lengkap"}</span>
            </button>
          </div>
        </section>

        {/* FOOTER SYSTEM */}
        <footer className="pt-2 pb-2 border-t border-[#E6DFD2] flex items-center justify-between text-xs text-[#6B726A] font-medium">
          <span className="font-display font-bold text-[#DF7B17]">
            PrekDuaDara
          </span>
          <span>&copy; 2026 PrekDuaDara. All rights reserved.</span>
        </footer>
      </main>
    </div>
  );
}
