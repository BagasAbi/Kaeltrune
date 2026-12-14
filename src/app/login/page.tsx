"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Coffee, Lock, Mail, AlertCircle, Loader2, Info } from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";

export default function LoginPage() {
  const router = useRouter();
  const { user, pengguna, loading, authError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!loading && user && pengguna) {
      if (pengguna.peran === "kasir") {
        router.replace("/penjualan");
      } else {
        router.replace("/");
      }
    }
  }, [loading, user, pengguna, router]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      setErrorMsg("Konfigurasi Supabase belum diisi di file .env.local.");
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMsg(
          error.message === "Invalid login credentials"
            ? "Email atau kata sandi salah."
            : error.message
        );
      }
    } catch {
      setErrorMsg("Terjadi kesalahan koneksi saat mencoba masuk.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-cafe-100 via-cafe-50 to-amber-50 p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-cafe-200/70 p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-cafe-800 flex items-center justify-center shadow-md mb-3">
            <Coffee className="w-7 h-7 text-cafe-100" />
          </div>
          <h1 className="text-2xl font-bold text-stone-900">CafeOps Monitor</h1>
          <p className="text-sm text-stone-500 mt-1">
            Masuk untuk mengelola penjualan &amp; stok bahan baku
          </p>
        </div>

        {!configured && (
          <div className="mb-5 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex gap-2.5">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <p className="font-semibold">Supabase belum dikonfigurasi</p>
              <p className="mt-0.5">
                Salin <code className="font-mono bg-amber-100 px-1 rounded">.env.example</code> ke{" "}
                <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code> lalu isi{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> dan{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
              </p>
            </div>
          </div>
        )}

        {(errorMsg || authError) && (
          <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg ?? authError}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="kasir@cafe.id"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-300 focus:border-cafe-600 focus:ring-2 focus:ring-cafe-200 outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              Kata Sandi
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-300 focus:border-cafe-600 focus:ring-2 focus:ring-cafe-200 outline-none text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || loading}
            className="w-full py-3 rounded-xl bg-cafe-800 hover:bg-cafe-900 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <span>Masuk ke Aplikasi</span>
            )}
          </button>
        </form>

        <p className="text-center text-xs text-stone-400 mt-6">
          Pendaftaran publik dinonaktifkan. Hubungi Owner untuk pembuatan akun.
        </p>
      </div>
    </div>
  );
}
