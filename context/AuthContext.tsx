'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { API_BASE_URL } from '@/lib/api';
import {
  AUTH_TOKEN_KEY,
  AUTH_USER_KEY,
  isJwtTokenStructurallyValid,
} from '@/lib/authToken';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'Owner' | 'Manager' | 'Kasir';
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (userData: User, token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getCookieSecurityAttr(): string {
  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    return '; Secure';
  }
  return '';
}

function setAuthCookie(token: string) {
  if (typeof document === 'undefined') return;
  document.cookie = `${AUTH_TOKEN_KEY}=${encodeURIComponent(token)}; Path=/; Max-Age=86400; SameSite=Lax${getCookieSecurityAttr()}`;
}

function clearAuthCookie() {
  if (typeof document === 'undefined') return;
  document.cookie = `${AUTH_TOKEN_KEY}=; Path=/; Max-Age=0; SameSite=Lax${getCookieSecurityAttr()}`;
}

function clearPersistedSession() {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
  } catch (e) {
    console.error('Gagal menghapus sesi auth:', e);
  }
  clearAuthCookie();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();

  // 1. Inisialisasi: Pulihkan & validasi sesi dari storage + verifikasi ke backend
  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      let savedToken: string | null = null;
      let parsedUser: User | null = null;

      try {
        savedToken = localStorage.getItem(AUTH_TOKEN_KEY);
        const savedUserRaw = localStorage.getItem(AUTH_USER_KEY);

        if (savedToken && savedUserRaw && isJwtTokenStructurallyValid(savedToken)) {
          parsedUser = JSON.parse(savedUserRaw) as User;
        }
      } catch (e) {
        console.error('Gagal membaca sesi auth dari storage:', e);
      }

      if (!savedToken || !parsedUser || !isJwtTokenStructurallyValid(savedToken)) {
        clearPersistedSession();
        if (!cancelled) {
          setToken(null);
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      setAuthCookie(savedToken);
      if (!cancelled) {
        setToken(savedToken);
        setUser(parsedUser);
        setIsLoading(false);
      }

      // Verifikasi ke backend agar token palsu/kedaluwarsa langsung ditolak
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
          headers: { Authorization: `Bearer ${savedToken}` },
        });
        if (!cancelled && (res.status === 401 || res.status === 403)) {
          clearPersistedSession();
          setToken(null);
          setUser(null);
        }
      } catch {
        // Biarkan sesi lokal tetap jalan bila backend sedang offline sementara
      }
    };

    const timer = setTimeout(() => {
      void restoreSession();
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  // 2. Fungsi Login: Simpan data user & token ke State, LocalStorage, dan Cookie
  const login = useCallback((userData: User, authToken: string) => {
    setUser(userData);
    setToken(authToken);
    try {
      localStorage.setItem(AUTH_TOKEN_KEY, authToken);
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(userData));
    } catch (e) {
      console.error('Gagal menyimpan sesi auth:', e);
    }
    setAuthCookie(authToken);
  }, []);

  // 3. Fungsi Logout: Bersihkan State, LocalStorage, Cookie dan arahkan ke /login
  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    clearPersistedSession();
    router.replace('/login');
  }, [router]);

  const isAuthenticated = Boolean(
    token && user && isJwtTokenStructurallyValid(token)
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isLoading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Hook kustom agar komponen lain mudah mengakses AuthState
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
