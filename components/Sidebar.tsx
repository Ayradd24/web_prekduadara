'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Menu, X, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

interface MenuItem {
  name: string;
  href: string;
  icon: React.ReactNode;
  badge?: string;
}

const menuItems: MenuItem[] = [
  {
    name: 'Ringkasan / Dashboard',
    href: '/dashboard',
    icon: (
      <svg
        width={18}
        height={18}
        className="w-[18px] h-[18px] shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
      </svg>
    ),
  },
  {
    name: 'Transaksi & Penjualan',
    href: '/dashboard/transaksi',
    icon: (
      <svg
        width={18}
        height={18}
        className="w-[18px] h-[18px] shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8" />
        <path d="M8 12h8" />
        <path d="M8 16h5" />
      </svg>
    ),
  },
  {
    name: 'Manajemen Menu',
    href: '/dashboard/menu',
    icon: (
      <svg
        width={18}
        height={18}
        className="w-[18px] h-[18px] shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
        <path d="M7 2v20" />
        <path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
      </svg>
    ),
  },
  {
    name: 'Manajemen Stok',
    href: '/dashboard/stok',
    badge: 'AI',
    icon: (
      <svg
        width={18}
        height={18}
        className="w-[18px] h-[18px] shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="5" rx="1.5" />
        <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9" />
        <path d="M10 13h4" />
      </svg>
    ),
  },
  {
    name: 'Manajemen Kasir & Shift',
    href: '/dashboard/kasir-shift',
    icon: (
      <svg
        width={18}
        height={18}
        className="w-[18px] h-[18px] shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="16" rx="2.5" />
        <circle cx="8" cy="11" r="2.5" />
        <path d="M13 9h4" />
        <path d="M13 13h4" />
        <path d="M6 17a3 3 0 0 1 4.5 0" />
      </svg>
    ),
  },
  {
    name: 'Pengaturan Toko',
    href: '/dashboard/pengaturan',
    icon: (
      <svg
        width={18}
        height={18}
        className="w-[18px] h-[18px] shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [mobileOpenPathname, setMobileOpenPathname] = useState<string | null>(
    null
  );
  const isMobileOpen = mobileOpenPathname === pathname;

  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpenPathname(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen]);

  const renderBrandHeader = () => (
    <div className="flex items-center gap-3 px-2 pt-1 pb-5">
      <div className="w-10 h-10 rounded-full overflow-hidden bg-[#FAF6EC] ring-1 ring-[#E2C992]/35 shrink-0 shadow-xs relative">
        <Image
          src="/logo.png"
          alt="Logo PrekDuaDara"
          fill
          sizes="40px"
          className="object-cover scale-[1.28]"
          priority
        />
      </div>
      <span className="font-display font-bold text-lg text-[#D99B4E] tracking-tight truncate">
        PrekDuaDara
      </span>
    </div>
  );

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav className="flex flex-col gap-1.5">
      {menuItems.map((item) => {
        const isActive = pathname === item.href;

        return (
          <Link
            key={item.name}
            href={item.href}
            onClick={onNavigate}
            className={`h-11 px-3.5 rounded-xl text-left text-[13.5px] flex items-center gap-3 transition-all duration-150 cursor-pointer border ${
              isActive
                ? 'bg-gradient-to-b from-[#DFC186] via-[#C6A463] to-[#A68447] text-[#112A1A] font-semibold shadow-sm border-[#EAD4A5]/45'
                : 'bg-transparent text-[#B8C4B8] hover:text-[#F6F2E8] hover:bg-white/[0.06] font-medium border-transparent'
            }`}
          >
            <span
              className={`shrink-0 ${
                isActive ? 'text-[#112A1A]' : 'text-[#A88E56]'
              }`}
            >
              {item.icon}
            </span>
            <span className="truncate flex-1">{item.name}</span>
            {item.badge && (
              <span
                title="Prediksi Stok AI"
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#112A1A] text-[#F1D59C]'
                    : 'bg-[#DF7B17] text-[#112A1A]'
                }`}
              >
                {item.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const renderUserFooter = () => (
    <div className="mt-auto pt-4 border-t border-white/10 flex items-center justify-between gap-2 px-1">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-full bg-[#DF8626] text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
          {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
        </div>
        <div className="overflow-hidden min-w-0">
          <p className="text-xs font-semibold text-[#F4EFE4] truncate leading-tight">
            {user?.name || 'Admin'}
          </p>
          <p className="text-[11px] text-[#98AA9B] truncate leading-tight mt-0.5">
            {user?.role || 'Owner'}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={logout}
        title="Logout Sistem"
        className="px-2 py-1.5 rounded-lg text-[#C69749] hover:text-[#F4C472] hover:bg-white/[0.06] text-xs font-medium transition-colors duration-150 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
      >
        <LogOut size={14} strokeWidth={1.9} />
        <span>Logout</span>
      </button>
    </div>
  );

  return (
    <>
      {/* Tombol Menu Hamburger Mobile (md:hidden) */}
      <button
        type="button"
        onClick={() => setMobileOpenPathname(pathname)}
        aria-label="Buka menu navigasi"
        className="md:hidden print:hidden fixed bottom-5 left-5 z-40 h-11 px-4 rounded-full bg-[#102B1B] hover:bg-[#173B26] text-[#F4EFE4] border border-[#D99B4E]/50 shadow-xl flex items-center gap-2 text-xs font-semibold cursor-pointer transition-colors"
      >
        <Menu size={18} className="text-[#D99B4E] shrink-0" />
        <span>Menu</span>
      </button>

      {/* Mobile Drawer Overlay */}
      {isMobileOpen && (
        <div
          className="md:hidden print:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex"
          onClick={() => setMobileOpenPathname(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Navigasi Utama"
        >
          <aside
            className="w-68 max-w-[85vw] h-full bg-[#102B1B] px-4 py-5 flex flex-col gap-2 text-white shadow-2xl overflow-y-auto select-none border-r border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">{renderBrandHeader()}</div>
              <button
                type="button"
                onClick={() => setMobileOpenPathname(null)}
                aria-label="Tutup menu navigasi"
                className="w-9 h-9 mb-4 rounded-xl bg-white/10 hover:bg-white/15 text-[#F4EFE4] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <X size={17} />
              </button>
            </div>

            {renderNavLinks(() => setMobileOpenPathname(null))}
            {renderUserFooter()}
          </aside>
        </div>
      )}

      {/* Spacer statis agar konten utama di sebelah kanan tetap memiliki ruang yang presisi */}
      <div
        className="w-64 shrink-0 hidden md:block print:hidden"
        aria-hidden="true"
      />

      {/* Sidebar Fixed Full-Height: Paten di sisi kiri layar */}
      <aside className="fixed top-0 bottom-0 left-0 z-40 w-64 bg-[#102B1B] px-4 py-6 flex flex-col text-white shrink-0 hidden md:flex print:hidden select-none border-r border-[#1F422D] overflow-y-auto">
        {renderBrandHeader()}
        {renderNavLinks()}
        {renderUserFooter()}
      </aside>
    </>
  );
}
