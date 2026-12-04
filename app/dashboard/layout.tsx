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
      <div className="min-h-screen w-full bg-[#FAF6EC] flex items-center justify-center p-4">
        <div className="bg-[#FEFCF8] rounded-2xl px-8 py-6 shadow-sm border border-[#E6DFD2] text-center max-w-sm w-full">
          <div className="w-8 h-8 border-4 border-[#102B1B] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-bold text-[#143020]">Memeriksa sesi login...</p>
          <p className="text-xs text-[#5A635C] mt-1">
            Halaman dashboard hanya dapat diakses setelah login.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
