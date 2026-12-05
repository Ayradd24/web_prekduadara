'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  History,
} from 'lucide-react';

import { useAuth, type User as AuthUser } from '@/context/AuthContext';
import { API_BASE_URL } from '@/lib/api';

// Ikon Line-Art Monitor Grafik (selaras dengan gaya Lucide)
function MonitorChartIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="M7 13v-2" />
      <path d="M11 13V9" />
      <path d="M15 13v-3" />
      <path d="M6.5 9.5l3.5-2.5 3 1.5 4-3" />
    </svg>
  );
}

// Ikon Resmi Google Berwarna
function GoogleLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.665-5.18 3.665-9.15z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.24v3.15C3.26 21.36 7.33 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.24C.45 8.16 0 9.94 0 12s.45 3.84 1.24 5.42l4.04-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.24 6.58l4.04 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  );
}

type AuthMode = 'login' | 'signup' | 'forgot' | 'google-approval';

const OAUTH_STATE_STORAGE_KEY = 'prek_google_oauth_state';
const OAUTH_PENDING_STORAGE_KEY = 'prek_google_oauth_pending';

function clearOAuthStorage() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(OAUTH_STATE_STORAGE_KEY);
  sessionStorage.removeItem(OAUTH_PENDING_STORAGE_KEY);
}

function getOAuthParamsFromLocation() {
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(
    window.location.hash.startsWith('#') ? window.location.hash.slice(1) : ''
  );
  return {
    oauthError: searchParams.get('error') || hashParams.get('error'),
    authCode: searchParams.get('code'),
    accessToken: hashParams.get('access_token'),
    returnedState: searchParams.get('state') || hashParams.get('state'),
  };
}

function generateOAuthState(): string {
  if (typeof window !== 'undefined' && window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function mapApiUser(userObj: {
  id: string | number;
  name: string;
  email: string;
  role?: string;
}): AuthUser {
  const normalizedRole = userObj.role?.toLowerCase();
  const role: AuthUser['role'] =
    normalizedRole === 'owner'
      ? 'Owner'
      : normalizedRole === 'cashier'
        ? 'Kasir'
        : 'Manager';

  return {
    id: String(userObj.id),
    name: userObj.name,
    email: userObj.email,
    role,
  };
}

export default function LoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading } = useAuth();
  const oauthCallbackHandledRef = useRef(false);
  const [isManualLoginSuccess, setIsManualLoginSuccess] = useState(false);

  // Mode Halaman
  const [mode, setMode] = useState<AuthMode>('login');

  // Step untuk Sign Up (1: Form Data, 2: OTP) & Forgot (1: Email, 2: OTP & Sandi Baru)
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');

  // UI States
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleAuthPending, setGoogleAuthPending] = useState(false);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<{
    name: string;
    email: string;
  } | null>(null);
  const [alert, setAlert] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);

  // Jika user sudah memiliki sesi login yang valid, langsung alihkan ke /dashboard
  useEffect(() => {
    if (!isLoading && isAuthenticated && !isManualLoginSuccess) {
      router.replace('/dashboard');
    }
  }, [isLoading, isAuthenticated, isManualLoginSuccess, router]);

  // Timer hitung mundur kirim ulang OTP
  useEffect(() => {
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [countdown]);

  // Tangani restore dari Back-Forward Cache (bfcache) saat user tekan Back dari halaman Google
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      const { oauthError, authCode, accessToken } = getOAuthParamsFromLocation();
      if (oauthError || authCode || accessToken) return;

      const wasRedirectPending =
        sessionStorage.getItem(OAUTH_PENDING_STORAGE_KEY) === '1';

      if (event.persisted || wasRedirectPending) {
        setLoading(false);
        setGoogleAuthPending(false);
        if (wasRedirectPending) {
          clearOAuthStorage();
          setAlert({
            type: 'error',
            text: 'Login dengan Google dibatalkan.',
          });
        }
      }
    };

    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  // Tangani callback redirect kembali dari accounts.google.com
  useEffect(() => {
    if (oauthCallbackHandledRef.current || typeof window === 'undefined') return;

    const { oauthError, authCode, accessToken, returnedState } =
      getOAuthParamsFromLocation();

    if (!oauthError && !authCode && !accessToken) {
      const searchParams = new URLSearchParams(window.location.search);
      const reason = searchParams.get('reason');
      if (reason === 'auth_required') {
        window.history.replaceState(null, '', window.location.pathname);
        queueMicrotask(() => {
          setAlert({
            type: 'error',
            text: 'Silakan login terlebih dahulu untuk mengakses Dashboard.',
          });
        });
      }

      if (sessionStorage.getItem(OAUTH_PENDING_STORAGE_KEY) === '1') {
        clearOAuthStorage();
        queueMicrotask(() => {
          setLoading(false);
          setGoogleAuthPending(false);
          setAlert({
            type: 'error',
            text: 'Login dengan Google dibatalkan.',
          });
        });
      }
      return;
    }

    oauthCallbackHandledRef.current = true;
    const redirectUri = `${window.location.origin}${window.location.pathname}`;
    window.history.replaceState(null, '', window.location.pathname);

    if (oauthError) {
      clearOAuthStorage();
      queueMicrotask(() => {
        setAlert({
          type: 'error',
          text:
            oauthError === 'access_denied'
              ? 'Login dengan Google dibatalkan.'
              : `Autentikasi Google gagal (${oauthError}).`,
        });
      });
      return;
    }

    const expectedState = sessionStorage.getItem(OAUTH_STATE_STORAGE_KEY);
    clearOAuthStorage();

    if (!expectedState || returnedState !== expectedState) {
      queueMicrotask(() => {
        setAlert({
          type: 'error',
          text: 'Sesi OAuth Google tidak valid atau kedaluwarsa. Silakan ulangi login Google.',
        });
      });
      return;
    }

    const exchangeGoogleAuth = async () => {
      setGoogleAuthPending(true);
      setAlert(null);

      try {
        const payload = authCode
          ? { code: authCode, redirectUri }
          : { accessToken };

        const response = await fetch(`${API_BASE_URL}/api/auth/google`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = await response.json();

        if (response.ok && data.success && data.requiresApprovalOtp && data.data?.pendingEmail) {
          setPendingGoogleUser({
            name: data.data.pendingName || data.data.pendingEmail,
            email: data.data.pendingEmail,
          });
          setOtpCode('');
          setDevOtpHint(null);
          setCountdown(60);
          setMode('google-approval');
          setAlert({
            type: 'success',
            text:
              data.message ||
              'Akun Google belum terdaftar. Masukkan kode OTP persetujuan yang dikirimkan ke Admin.',
          });
        } else if (response.ok && data.success && data.data?.user) {
          const userObj = data.data.user;
          const jwtToken = data.data.accessToken || data.data.token || data.token;

          setIsManualLoginSuccess(true);
          login(mapApiUser(userObj), jwtToken);
          setAlert({
            type: 'success',
            text: `Berhasil masuk sebagai ${userObj.name}. Mengalihkan ke dashboard...`,
          });

          setTimeout(() => {
            router.push('/dashboard');
          }, 500);
        } else {
          setAlert({
            type: 'error',
            text: data.message || 'Gagal memverifikasi akun Google Anda.',
          });
        }
      } catch {
        setAlert({
          type: 'error',
          text: 'Gagal terhubung ke backend untuk menyelesaikan login Google.',
        });
      } finally {
        setGoogleAuthPending(false);
      }
    };

    void exchangeGoogleAuth();
  }, [login, router]);

  const switchMode = (target: AuthMode) => {
    setMode(target);
    setSignupStep(1);
    setForgotStep(1);
    if (target !== 'google-approval') {
      setPendingGoogleUser(null);
    }
    setAlert(null);
    setOtpCode('');
    setDevOtpHint(null);
  };

  // ==========================================
  // 1. HANDLER LOGIN ADMIN (PASSWORD)
  // ==========================================
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (response.ok && data.data?.user) {
        const userObj = data.data.user;
        const jwtToken = data.data.accessToken || data.data.token || data.token;

        setIsManualLoginSuccess(true);
        login(mapApiUser(userObj), jwtToken);
        router.push('/dashboard');
      } else {
        setAlert({
          type: 'error',
          text: data.message || 'Login gagal! Periksa email dan password Anda.',
        });
      }
    } catch {
      setAlert({
        type: 'error',
        text: 'Tidak dapat terhubung ke server backend.',
      });
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // 2. CONTINUE WITH GOOGLE (OAUTH REDIRECT KE ACCOUNTS.GOOGLE.COM)
  // ==========================================
  const handleContinueWithGoogle = async () => {
    setAlert(null);
    setGoogleAuthPending(true);

    try {
      let clientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim();
      let oauthMode: 'code' | 'token' = 'code';

      const configRes = await fetch(`${API_BASE_URL}/api/auth/google/config`);
      if (configRes.ok) {
        const configData = await configRes.json();
        if (configData?.data?.clientId) {
          clientId = configData.data.clientId;
        }
        if (configData?.data?.mode === 'token' || configData?.data?.mode === 'code') {
          oauthMode = configData.data.mode;
        }
      }

      if (!clientId) {
        setAlert({
          type: 'error',
          text:
            `Google OAuth belum dikonfigurasi. Isi GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di file .env backend ` +
            `(Authorized redirect URI: ${window.location.origin}/login).`,
        });
        setGoogleAuthPending(false);
        return;
      }

      const state = generateOAuthState();
      sessionStorage.setItem(OAUTH_STATE_STORAGE_KEY, state);
      sessionStorage.setItem(OAUTH_PENDING_STORAGE_KEY, '1');

      const redirectUri = `${window.location.origin}/login`;
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: oauthMode,
        scope: 'openid email profile',
        prompt: 'select_account',
        state,
      });

      window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    } catch {
      clearOAuthStorage();
      setAlert({
        type: 'error',
        text: 'Tidak dapat terhubung ke backend untuk memulai login Google.',
      });
      setGoogleAuthPending(false);
    }
  };

  // ==========================================
  // 2B. VERIFIKASI OTP PERSETUJUAN GOOGLE BARU
  // ==========================================
  const handleGoogleApprovalVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);

    if (!pendingGoogleUser?.email) {
      switchMode('login');
      return;
    }

    if (otpCode.trim().length !== 6) {
      setAlert({ type: 'error', text: 'Masukkan 6 digit kode OTP secara lengkap!' });
      return;
    }

    setGoogleAuthPending(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/google/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pendingGoogleUser.email,
          otpCode,
        }),
      });

      const data = await response.json();

      if (response.ok && data.success && data.data?.user) {
        const userObj = data.data.user;
        const jwtToken = data.data.accessToken || data.data.token || data.token;

        setIsManualLoginSuccess(true);
        login(mapApiUser(userObj), jwtToken);
        setAlert({
          type: 'success',
          text: `Akses disetujui! Masuk sebagai ${userObj.name}...`,
        });

        setTimeout(() => {
          router.push('/dashboard');
        }, 600);
      } else {
        setAlert({
          type: 'error',
          text: data.message || 'Kode OTP persetujuan salah atau kedaluwarsa!',
        });
      }
    } catch {
      setAlert({
        type: 'error',
        text: 'Gagal terhubung ke server untuk memverifikasi OTP Google.',
      });
    } finally {
      setGoogleAuthPending(false);
    }
  };

  // ==========================================
  // 3. HANDLER SIGN UP: STEP 1 (REQUEST OTP)
  // ==========================================
  const handleSignupRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);

    if (password !== confirmPassword) {
      setAlert({ type: 'error', text: 'Konfirmasi kata sandi tidak cocok!' });
      return;
    }

    if (password.length < 6) {
      setAlert({ type: 'error', text: 'Kata sandi minimal 6 karakter!' });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/signup-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSignupStep(2);
        setCountdown(60);
        setOtpCode('');
        setDevOtpHint(null);
        setAlert({
          type: 'success',
          text:
            data.message ||
            'Kode OTP persetujuan telah dikirimkan ke Admin.',
        });
      } else {
        setAlert({
          type: 'error',
          text: data.message || 'Gagal mengirim kode OTP. Periksa email Anda.',
        });
      }
    } catch {
      setAlert({ type: 'error', text: 'Gagal terhubung ke backend untuk mengirim OTP.' });
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // 4. HANDLER SIGN UP: STEP 2 (VERIFY OTP)
  // ==========================================
  const handleSignupVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);

    if (otpCode.trim().length !== 6) {
      setAlert({ type: 'error', text: 'Masukkan 6 digit kode OTP secara lengkap!' });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/signup-verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otpCode }),
      });

      const data = await response.json();

      if (response.ok && data.success && data.data?.user) {
        const userObj = data.data.user;
        const jwtToken = data.data.accessToken || data.data.token || data.token;

        setIsManualLoginSuccess(true);
        login(mapApiUser(userObj), jwtToken);

        setAlert({
          type: 'success',
          text: 'Pendaftaran berhasil diverifikasi! Mengalihkan ke dashboard...',
        });

        setTimeout(() => {
          router.push('/dashboard');
        }, 800);
      } else {
        setAlert({
          type: 'error',
          text: data.message || 'Kode OTP salah atau kedaluwarsa!',
        });
      }
    } catch {
      setAlert({ type: 'error', text: 'Gagal menghubungi server saat verifikasi OTP.' });
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // 5. HANDLER FORGOT PASSWORD (REQUEST OTP)
  // ==========================================
  const handleForgotPasswordRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/forgot-password-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setForgotStep(2);
        setCountdown(60);
        setOtpCode('');
        if (data.data?.devOtp) setDevOtpHint(data.data.devOtp);
        setAlert({
          type: 'success',
          text: data.message || `Kode OTP pemulihan sandi dikirim ke ${email}.`,
        });
      } else {
        setAlert({
          type: 'error',
          text: data.message || 'Email tidak ditemukan di sistem Admin!',
        });
      }
    } catch {
      setAlert({ type: 'error', text: 'Gagal terhubung ke backend untuk meminta reset sandi.' });
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // 6. HANDLER RESET PASSWORD (SAVE NEW PASSWORD)
  // ==========================================
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);

    if (otpCode.trim().length !== 6) {
      setAlert({ type: 'error', text: 'Masukkan 6 digit kode OTP secara lengkap!' });
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setAlert({ type: 'error', text: 'Konfirmasi kata sandi baru tidak cocok!' });
      return;
    }

    if (newPassword.length < 6) {
      setAlert({ type: 'error', text: 'Kata sandi baru minimal 6 karakter!' });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otpCode, newPassword }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setAlert({
          type: 'success',
          text: 'Kata sandi berhasil diubah! Silakan login dengan kata sandi baru.',
        });
        setTimeout(() => {
          switchMode('login');
          setPassword('');
        }, 1200);
      } else {
        setAlert({
          type: 'error',
          text: data.message || 'Gagal mereset kata sandi. Periksa kode OTP Anda.',
        });
      }
    } catch {
      setAlert({ type: 'error', text: 'Gagal menghubungi server saat mereset kata sandi.' });
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // 7. RESEND OTP HANDLER
  // ==========================================
  const handleResendOtp = async () => {
    if (countdown > 0 || loading || googleAuthPending) return;
    setLoading(true);
    setAlert(null);

    const endpoint =
      mode === 'google-approval'
        ? `${API_BASE_URL}/api/auth/google/resend-otp`
        : mode === 'signup'
          ? `${API_BASE_URL}/api/auth/signup-request`
          : `${API_BASE_URL}/api/auth/forgot-password-request`;

    const bodyData =
      mode === 'google-approval'
        ? { email: pendingGoogleUser?.email }
        : mode === 'signup'
          ? { name, email, password }
          : { email };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyData),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setCountdown(60);
        if (data.data?.devOtp) setDevOtpHint(data.data.devOtp);
        setAlert({
          type: 'success',
          text:
            data.message ||
            (mode === 'forgot'
              ? 'Kode OTP baru telah dikirimkan ke email Anda.'
              : 'Kode OTP persetujuan baru telah dikirimkan ke Admin.'),
        });
      } else {
        setAlert({
          type: 'error',
          text: data.message || 'Gagal mengirim ulang kode OTP.',
        });
      }
    } catch {
      setAlert({ type: 'error', text: 'Gagal menghubungkan ke server.' });
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'login-dark-input w-full px-4 py-3 rounded-xl border border-[#EAE4D7]/22 bg-[#211F1B]/95 focus:outline-none focus:border-[#E08A3C] focus:ring-2 focus:ring-[#E08A3C]/20 text-sm text-[#F3EFE6] placeholder:text-[#8E887E] transition';

  const compactInputClass =
    'login-dark-input w-full px-3.5 py-2.5 rounded-xl border border-[#EAE4D7]/22 bg-[#211F1B]/95 focus:outline-none focus:border-[#E08A3C] focus:ring-2 focus:ring-[#E08A3C]/20 text-sm text-[#F3EFE6] placeholder:text-[#8E887E] transition';

  if (!isLoading && isAuthenticated && !isManualLoginSuccess) {
    return (
      <div className="min-h-screen w-full bg-[#FAF6EC] flex items-center justify-center p-4">
        <div className="bg-[#FEFCF8] rounded-2xl px-8 py-6 shadow-sm border border-[#E6DFD2] text-center max-w-sm w-full">
          <div className="w-8 h-8 border-4 border-[#102B1B] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-bold text-[#143020]">Mengalihkan ke Dashboard...</p>
          <p className="text-xs text-[#5A635C] mt-1">
            Sesi login Anda masih aktif.
          </p>
        </div>
      </div>
    );
  }

  return (
    <main className="relative min-h-screen w-full overflow-x-hidden bg-[#12110F] text-[#F6F4EE]">
      {/* ========================================================= */}
      {/* BACKGROUND KULINER AYAM GEPREK + GRADASI GELAP KIRI-KANAN */}
      {/* ========================================================= */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none">
        <Image
          src="/assets/images/login-bg.jpg"
          alt=""
          fill
          priority
          unoptimized
          sizes="100vw"
          className="object-cover object-right lg:object-center"
        />
        {/* Gradasi sangat halus hanya di sisi kiri agar visual kanan tampil persis seperti foto asli */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#130E0B]/75 via-[#130E0B]/15 via-34% to-transparent" />
        {/* Vignette tipis di tepi bawah & atas untuk keterbacaan teks tanpa mengubah warna foto */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E0B09]/70 via-transparent via-28% to-[#0E0B09]/20" />
        {/* Penyeimbang kontras untuk layar kecil */}
        <div className="absolute inset-0 bg-[#12110F]/45 lg:bg-transparent" />
      </div>

      {/* ========================================================= */}
      {/* KONTEN UTAMA 2 KOLOM PENUH LAYAR (PROPORSIONAL DENGAN BG) */}
      {/* ========================================================= */}
      <div className="relative z-10 min-h-screen w-full flex flex-col lg:flex-row px-5 sm:px-8 lg:px-0 py-8 lg:py-0 gap-10 lg:gap-0">
        {/* ========================================================= */}
        {/* KARTU FORM AUTH (SISI KIRI - PROPORSIONAL, TIDAK MEPET) */}
        {/* ========================================================= */}
        <section className="w-full lg:w-[43%] xl:w-[44%] flex items-center justify-center lg:justify-end lg:pr-[3.5vw] xl:pr-[4.5vw] lg:pl-[6vw] lg:py-10">
          <div className="bg-[#292622]/96 backdrop-blur-sm rounded-[20px] px-7 py-8 sm:px-8 sm:py-9 w-full max-w-[385px] shadow-[0_24px_60px_rgba(0,0,0,0.55)] flex flex-col items-center text-center border border-[#EAE4D7]/8">
            <h1 className="font-display text-[1.65rem] font-bold text-[#F3EFE6] tracking-tight mb-4">
              PrekDuaDara
            </h1>

            <div className="w-[86px] h-[86px] relative mb-6 rounded-full overflow-hidden bg-[#1E1C18] ring-2 ring-[#EAE4D7]/15 shadow-md">
              <Image
                src="/logo.png"
                alt="Logo PrekDuaDara"
                fill
                sizes="86px"
                className="object-cover scale-[1.46]"
                priority
              />
            </div>

            {/* Alert Notification Box */}
            {alert && (
              <div
                className={`w-full p-3 mb-4 rounded-xl text-xs font-semibold flex items-start gap-2 text-left transition-all ${
                  alert.type === 'success'
                    ? 'bg-emerald-950/75 text-emerald-200 border border-emerald-500/35'
                    : 'bg-red-950/75 text-red-200 border border-red-500/35'
                }`}
              >
                {alert.type === 'success' ? (
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                )}
                <span className="flex-1 leading-relaxed">{alert.text}</span>
              </div>
            )}

            {/* Dev Simulator Helper Badge */}
            {devOtpHint &&
              ((mode === 'signup' && signupStep === 2) ||
                (mode === 'forgot' && forgotStep === 2)) && (
                <div className="w-full mb-3.5 p-2.5 bg-amber-950/75 border border-amber-500/35 rounded-xl flex items-center justify-between text-xs text-amber-200 font-semibold">
                  <span>Mode Uji Coba:</span>
                  <button
                    type="button"
                    onClick={() => setOtpCode(devOtpHint)}
                    className="bg-[#D97706] hover:bg-[#B45309] text-white px-2.5 py-0.5 rounded text-[11px] font-mono cursor-pointer transition"
                  >
                    {devOtpHint} (Isi Otomatis)
                  </button>
                </div>
              )}

            {/* ========================================================= */}
            {/* MODE 1: LOGIN ADMIN (DENGAN TOMBOL CONTINUE WITH GOOGLE) */}
            {/* ========================================================= */}
            {mode === 'login' && (
              <div className="w-full space-y-3.5">
                <form onSubmit={handleLogin} className="w-full space-y-3.5">
                  <div>
                    <input
                      type="email"
                      placeholder="Masukkan Email Admin"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className={inputClass}
                    />
                  </div>

                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Masukkan Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#A9A296] hover:text-[#F6F7F1] transition cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs text-[#C6C0B4] hover:text-[#F6F4EE] font-medium hover:underline underline-offset-2 transition cursor-pointer"
                    >
                      Lupa sandi?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || googleAuthPending}
                    className="w-full bg-[#244527] hover:bg-[#2D5531] disabled:opacity-60 text-[#F3EFE6] font-semibold py-3 rounded-xl transition duration-200 tracking-wider text-sm shadow-sm cursor-pointer flex items-center justify-center gap-2"
                  >
                    {loading && <RefreshCw size={15} className="animate-spin" />}
                    {loading ? 'MEMPROSES...' : 'LOGIN'}
                  </button>
                </form>

                {/* Garis Pemisah "ATAU" */}
                <div className="flex items-center my-3.5 w-full">
                  <div className="flex-grow border-t border-[#EAE4D7]/12" />
                  <span className="px-3 text-[11px] text-[#9E988D] font-medium uppercase tracking-widest">
                    Atau
                  </span>
                  <div className="flex-grow border-t border-[#EAE4D7]/12" />
                </div>

                {/* TOMBOL CONTINUE WITH GOOGLE (OAUTH KE ACCOUNTS.GOOGLE.COM) */}
                <button
                  type="button"
                  onClick={handleContinueWithGoogle}
                  disabled={loading || googleAuthPending}
                  className="w-full bg-white hover:bg-[#F5F4F0] text-[#1D1B18] font-semibold py-3 rounded-xl transition duration-150 text-sm shadow-xs cursor-pointer flex items-center justify-center gap-3 disabled:opacity-50"
                >
                  {googleAuthPending ? (
                    <RefreshCw size={16} className="animate-spin text-neutral-600 shrink-0" />
                  ) : (
                    <GoogleLogo className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {googleAuthPending ? 'Memproses Google...' : 'Continue with Google'}
                  </span>
                </button>

                {/* Opsi Daftar Admin Baru */}
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="text-xs text-[#B7B1A6] hover:text-[#F3EFE6] font-normal transition cursor-pointer"
                  >
                    Belum punya akun?{' '}
                    <span className="text-[#D97736] hover:text-[#EC8B49] font-semibold hover:underline underline-offset-2">
                      Daftar Akun Baru (OTP)
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* MODE 2: SIGN UP ADMIN (PENDAFTARAN DENGAN OTP) */}
            {/* ========================================================= */}
            {mode === 'signup' && signupStep === 1 && (
              <form onSubmit={handleSignupRequest} className="w-full space-y-3 text-left">
                <div className="flex items-center gap-2 mb-1">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="p-1 rounded-lg hover:bg-[#EAE4D7]/10 text-[#CFC9BD] hover:text-[#F6F7F1] transition cursor-pointer"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <h3 className="font-bold text-[#F6F7F1] text-sm">Daftar Admin Baru (1/2)</h3>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#CFC9BD] uppercase tracking-wide mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    placeholder="Nama Admin / Owner"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className={compactInputClass}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#CFC9BD] uppercase tracking-wide mb-1">
                    Email Gmail
                  </label>
                  <input
                    type="email"
                    placeholder="nama@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className={compactInputClass}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#CFC9BD] uppercase tracking-wide mb-1">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Minimal 6 karakter"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      className={`${compactInputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#A9A296] hover:text-[#F6F7F1] cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#CFC9BD] uppercase tracking-wide mb-1">
                    Konfirmasi Kata Sandi
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Ulangi kata sandi"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className={compactInputClass}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-2 bg-[#D96B1B] hover:bg-[#BF5B14] disabled:opacity-60 text-[#F6F7F1] font-bold py-3 rounded-xl transition duration-200 tracking-wide text-sm shadow-sm cursor-pointer flex items-center justify-center gap-2"
                >
                  {loading && <RefreshCw size={15} className="animate-spin" />}
                  {loading ? 'MENGIRIM OTP...' : 'MINTA OTP PERSETUJUAN ADMIN'}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="text-xs text-[#CFC9BD] hover:text-[#F6F7F1] font-medium cursor-pointer"
                  >
                    Sudah punya akun?{' '}
                    <span className="text-[#86B889] font-bold underline underline-offset-2">
                      Login di sini
                    </span>
                  </button>
                </div>
              </form>
            )}

            {/* SIGN UP STEP 2: VERIFIKASI OTP PERSETUJUAN ADMIN */}
            {mode === 'signup' && signupStep === 2 && (
              <form onSubmit={handleSignupVerify} className="w-full space-y-4 text-center">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#F6F7F1]">
                    Persetujuan Admin
                  </h3>
                  <p className="text-xs text-[#CFC9BD] mt-1 leading-relaxed">
                    Calon akun: <span className="font-bold text-[#F6F7F1]">{email}</span>
                    <br />
                    Masukkan 6 digit kode OTP persetujuan yang dikirimkan ke{' '}
                    <span className="font-bold text-[#F09A3E]">Admin</span>:
                  </p>
                </div>

                {/* 6 Digit Input OTP */}
                <OtpInputBoxes value={otpCode} onChange={setOtpCode} disabled={loading} />

                <div className="flex items-center justify-between text-xs px-1">
                  <button
                    type="button"
                    onClick={() => setSignupStep(1)}
                    className="text-[#B8B1A5] hover:text-[#F6F7F1] font-semibold cursor-pointer flex items-center gap-1"
                  >
                    <ArrowLeft size={13} /> Ganti Email
                  </button>

                  <button
                    type="button"
                    disabled={countdown > 0 || loading}
                    onClick={handleResendOtp}
                    className="text-[#F09A3E] disabled:text-[#7E786E] font-bold hover:underline cursor-pointer disabled:cursor-not-allowed"
                  >
                    {countdown > 0 ? `Kirim ulang (${countdown}s)` : 'Kirim Ulang OTP'}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className="w-full bg-[#1E3F20] hover:bg-[#27522A] border border-[#3E6E41]/40 disabled:opacity-50 text-[#F6F7F1] font-bold py-3 rounded-xl transition duration-200 tracking-wider text-sm shadow-sm cursor-pointer flex items-center justify-center gap-2"
                >
                  {loading && <RefreshCw size={15} className="animate-spin" />}
                  {loading ? 'MEMVERIFIKASI...' : 'VERIFIKASI & BUAT AKUN'}
                </button>
              </form>
            )}

            {/* ========================================================= */}
            {/* MODE 2B: PERSETUJUAN LOGIN GOOGLE PERTAMA KALI (OTP EMAIL UTAMA) */}
            {/* ========================================================= */}
            {mode === 'google-approval' && pendingGoogleUser && (
              <form
                onSubmit={handleGoogleApprovalVerify}
                className="w-full space-y-4 text-center"
              >
                <div className="text-left bg-[#1E1B18]/90 border border-[#E59235]/30 rounded-2xl p-3.5">
                  <p className="text-[11px] font-bold uppercase text-[#F09A3E] tracking-wide">
                    Akun Google Baru Terdeteksi
                  </p>
                  <p className="text-sm font-bold text-[#F6F7F1] mt-0.5 truncate">
                    {pendingGoogleUser.name}
                  </p>
                  <p className="text-xs text-[#CFC9BD] truncate font-mono">
                    {pendingGoogleUser.email}
                  </p>
                </div>

                <div>
                  <h3 className="font-display text-lg font-bold text-[#F6F7F1]">
                    Masukkan OTP Admin
                  </h3>
                  <p className="text-xs text-[#CFC9BD] mt-1 leading-relaxed">
                    Untuk login pertama kali, masukkan 6 digit kode OTP persetujuan yang dikirimkan
                    ke <span className="font-bold text-[#F09A3E]">Admin</span>:
                  </p>
                </div>

                <OtpInputBoxes
                  value={otpCode}
                  onChange={setOtpCode}
                  disabled={googleAuthPending || loading}
                />

                <div className="flex items-center justify-between text-xs px-1">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="text-[#B8B1A5] hover:text-[#F6F7F1] font-semibold cursor-pointer flex items-center gap-1"
                  >
                    <ArrowLeft size={13} /> Kembali ke Login
                  </button>

                  <button
                    type="button"
                    disabled={countdown > 0 || loading || googleAuthPending}
                    onClick={handleResendOtp}
                    className="text-[#F09A3E] disabled:text-[#7E786E] font-bold hover:underline cursor-pointer disabled:cursor-not-allowed"
                  >
                    {countdown > 0 ? `Kirim ulang (${countdown}s)` : 'Kirim Ulang OTP'}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={googleAuthPending || loading || otpCode.length !== 6}
                  className="w-full bg-[#1E3F20] hover:bg-[#27522A] border border-[#3E6E41]/40 disabled:opacity-50 text-[#F6F7F1] font-bold py-3 rounded-xl transition duration-200 tracking-wider text-sm shadow-sm cursor-pointer flex items-center justify-center gap-2"
                >
                  {googleAuthPending && <RefreshCw size={15} className="animate-spin" />}
                  {googleAuthPending ? 'MEMVERIFIKASI...' : 'VERIFIKASI & MASUK'}
                </button>
              </form>
            )}

            {/* ========================================================= */}
            {/* MODE 3: LUPA SANDI DENGAN VERIFIKASI OTP */}
            {/* ========================================================= */}
            {mode === 'forgot' && forgotStep === 1 && (
              <form
                onSubmit={handleForgotPasswordRequest}
                className="w-full space-y-3.5 text-left"
              >
                <div className="flex items-center gap-2 mb-1">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="p-1 rounded-lg hover:bg-[#EAE4D7]/10 text-[#CFC9BD] hover:text-[#F6F7F1] transition cursor-pointer"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <h3 className="font-bold text-[#F6F7F1] text-sm">Lupa Kata Sandi (1/2)</h3>
                </div>

                <p className="text-xs text-[#CFC9BD] mb-1 leading-relaxed">
                  Masukkan email Gmail Admin Anda untuk menerima 6 digit kode OTP pemulihan sandi.
                </p>

                <div>
                  <label className="block text-[11px] font-semibold text-[#CFC9BD] uppercase tracking-wide mb-1">
                    Email Gmail Admin
                  </label>
                  <input
                    type="email"
                    placeholder="nama@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className={compactInputClass}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-2 bg-[#D96B1B] hover:bg-[#BF5B14] disabled:opacity-60 text-[#F6F7F1] font-bold py-3 rounded-xl transition duration-200 tracking-wide text-sm shadow-sm cursor-pointer flex items-center justify-center gap-2"
                >
                  {loading && <RefreshCw size={15} className="animate-spin" />}
                  {loading ? 'MENGIRIM OTP...' : 'KIRIM KODE OTP KE GMAIL'}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="text-xs text-[#CFC9BD] hover:text-[#F6F7F1] font-medium cursor-pointer"
                  >
                    Ingat kata sandi?{' '}
                    <span className="text-[#86B889] font-bold underline underline-offset-2">
                      Login di sini
                    </span>
                  </button>
                </div>
              </form>
            )}

            {mode === 'forgot' && forgotStep === 2 && (
              <form onSubmit={handleResetPassword} className="w-full space-y-3 text-left">
                <div className="flex items-center gap-2 mb-1">
                  <button
                    type="button"
                    onClick={() => setForgotStep(1)}
                    className="p-1 rounded-lg hover:bg-[#EAE4D7]/10 text-[#CFC9BD] hover:text-[#F6F7F1] transition cursor-pointer"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <h3 className="font-bold text-[#F6F7F1] text-sm">Atur Ulang Sandi (2/2)</h3>
                </div>

                <div className="text-center">
                  <p className="text-xs text-[#CFC9BD]">
                    Kode OTP dikirim ke: <span className="font-bold text-[#F6F7F1]">{email}</span>
                  </p>
                  <OtpInputBoxes value={otpCode} onChange={setOtpCode} disabled={loading} />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={countdown > 0 || loading}
                      onClick={handleResendOtp}
                      className="text-[11px] text-[#F09A3E] disabled:text-[#7E786E] font-bold hover:underline cursor-pointer disabled:cursor-not-allowed"
                    >
                      {countdown > 0 ? `Kirim ulang (${countdown}s)` : 'Kirim Ulang OTP'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#CFC9BD] uppercase tracking-wide mb-1">
                    Kata Sandi Baru
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      placeholder="Minimal 6 karakter"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      minLength={6}
                      className={`${compactInputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#A9A296] hover:text-[#F6F7F1] cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#CFC9BD] uppercase tracking-wide mb-1">
                    Konfirmasi Sandi Baru
                  </label>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    placeholder="Ulangi kata sandi baru"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    required
                    className={compactInputClass}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className="w-full mt-2 bg-[#1E3F20] hover:bg-[#27522A] border border-[#3E6E41]/40 disabled:opacity-50 text-[#F6F7F1] font-bold py-3 rounded-xl transition duration-200 tracking-wide text-sm shadow-sm cursor-pointer flex items-center justify-center gap-2"
                >
                  {loading && <RefreshCw size={15} className="animate-spin" />}
                  {loading ? 'MENYIMPAN...' : 'SIMPAN KATA SANDI BARU'}
                </button>
              </form>
            )}
          </div>
        </section>

        {/* ========================================================= */}
        {/* AREA KANAN: BADGE + HEADLINE ATAS, RUANG VISUAL, 3 FITUR BAWAH */}
        {/* ========================================================= */}
        <section className="w-full lg:w-[57%] xl:w-[56%] flex flex-col justify-between gap-10 lg:gap-0 lg:min-h-screen lg:pl-[2.5vw] xl:pl-[3vw] lg:pr-[4vw] xl:pr-[5vw] lg:pt-[12vh] lg:pb-[13.5vh]">
          {/* Blok Kanan Atas: Badge + Headline + Deskripsi Lebih Rapat & Seimbang */}
          <div className="max-w-[540px] mx-auto lg:mx-0 text-center lg:text-left">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-[#1E4222]/95 border border-[#4E7A52]/30 text-[#EDF2EC] text-[11px] font-semibold tracking-[0.06em] uppercase shadow-xs">
              PANEL ADMIN &amp; OWNER
            </span>

            <h2 className="mt-4 lg:mt-5 font-display text-3xl sm:text-4xl lg:text-[2.6rem] xl:text-[3.05rem] font-bold leading-[1.12] text-[#F7F5EF] tracking-tight drop-shadow-[0_2px_14px_rgba(0,0,0,0.65)]">
              Pantau penjualan
              <br className="hidden sm:inline" /> toko dalam satu layar.
            </h2>

            <p className="mt-3.5 text-sm sm:text-[15px] text-[#E6E2DA] font-normal leading-relaxed max-w-[460px] mx-auto lg:mx-0 drop-shadow-[0_1px_10px_rgba(0,0,0,0.8)]">
              Tinggalkan buku tulis. Semua catatan pesanan dari kasir langsung terkumpul rapi dan
              siap dibaca.
            </p>
          </div>

          {/* Blok Kanan Bawah: 3 Kolom Fitur Minimalis Rapat & Sejajar Blok Teks Atas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-3 w-full max-w-[520px] mx-auto lg:mx-0 pt-2">
            <div className="flex flex-col items-center text-center">
              <Lock
                size={28}
                strokeWidth={1.65}
                className="text-[#EA7B2A] mb-2.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
              />
              <p className="text-[13px] xl:text-sm font-bold text-[#F7F5EF] leading-snug drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)] whitespace-nowrap">
                Login Cepat
              </p>
              <p className="text-[11px] xl:text-xs text-[#DDD8CE] font-normal leading-snug mt-0.5 drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)] whitespace-nowrap">
                Aman via Google &amp; OTP
              </p>
            </div>

            <div className="flex flex-col items-center text-center">
              <MonitorChartIcon className="w-7 h-7 text-[#EA7B2A] mb-2.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]" />
              <p className="text-[13px] xl:text-sm font-bold text-[#F7F5EF] leading-snug drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)] whitespace-nowrap">
                Dashboard Real-time
              </p>
              <p className="text-[11px] xl:text-xs text-[#DDD8CE] font-normal leading-snug mt-0.5 drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)] whitespace-nowrap">
                Omset &amp; transaksi kasir
              </p>
            </div>

            <div className="flex flex-col items-center text-center">
              <History
                size={28}
                strokeWidth={1.65}
                className="text-[#EA7B2A] mb-2.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
              />
              <p className="text-[13px] xl:text-sm font-bold text-[#F7F5EF] leading-snug drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)] whitespace-nowrap">
                Data Historis
              </p>
              <p className="text-[11px] xl:text-xs text-[#DDD8CE] font-normal leading-snug mt-0.5 drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)] whitespace-nowrap">
                Analisis tren &amp; prediksi
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

// =========================================================
// KOMPONEN INPUT KODE OTP 6 KOTAK (WARM THEME)
// =========================================================
function OtpInputBoxes({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
}) {
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const handleChange = (index: number, char: string) => {
    const clean = char.replace(/[^0-9]/g, '');
    if (!clean) {
      const next = digits.slice();
      next[index] = '';
      onChange(next.join(''));
      return;
    }
    const next = digits.slice();
    next[index] = clean[clean.length - 1];
    onChange(next.join(''));
    if (index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6);
    if (pasted) {
      onChange(pasted);
      const targetFocus = Math.min(pasted.length, 5);
      inputsRef.current[targetFocus]?.focus();
    }
  };

  return (
    <div className="flex items-center justify-center gap-2 sm:gap-2.5 my-3" onPaste={handlePaste}>
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={(el) => {
            inputsRef.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          value={digits[i] || ''}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          disabled={disabled}
          className="w-10 h-12 sm:w-11 sm:h-13 text-center text-xl font-bold rounded-xl border border-[#EAE4D7]/22 focus:border-[#E59235] focus:ring-2 focus:ring-[#E59235]/30 focus:outline-none transition bg-[#1E1B18]/90 text-[#F6F7F1] shadow-xs disabled:opacity-50"
        />
      ))}
    </div>
  );
}
