'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login?reason=auth_required');
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen w-full bg-gradient-to-br from-[#F7B733] to-[#FC4A1A] flex items-center justify-center p-4">
        <div className="bg-[#FAF9F6] rounded-3xl px-8 py-6 shadow-xl border border-white/60 text-center max-w-sm w-full">
          <div className="w-8 h-8 border-4 border-[#1E3F20] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-bold text-black">Memeriksa sesi login...</p>
          <p className="text-xs text-neutral-600 mt-1">
            Halaman dashboard hanya dapat diakses setelah login.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
