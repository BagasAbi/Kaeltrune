"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import type { Pengguna } from "@/types/database";

interface AuthContextValue {
  user: User | null;
  pengguna: Pengguna | null;
  loading: boolean;
  authError: string | null;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [pengguna, setPengguna] = useState<Pengguna | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadPengguna = useCallback(async (userId: string) => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("pengguna")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      setAuthError("Gagal memuat profil pengguna: " + error.message);
      setPengguna(null);
      return null;
    }

    if (!data) {
      setAuthError("Akun Anda belum terdaftar pada tabel pengguna. Hubungi Owner.");
      await supabase.auth.signOut();
      setUser(null);
      setPengguna(null);
      return null;
    }

    if (!data.aktif) {
      setAuthError("Akun Anda berstatus nonaktif. Hubungi Owner.");
      await supabase.auth.signOut();
      setUser(null);
      setPengguna(null);
      return null;
    }

    setAuthError(null);
    setPengguna(data as Pengguna);
    return data as Pengguna;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await loadPengguna(user.id);
  }, [loadPengguna, user]);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    const supabase = getSupabaseClient();
    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        await loadPengguna(currentUser.id);
      } else {
        setPengguna(null);
      }
      if (mounted) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        setLoading(true);
        loadPengguna(currentUser.id).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setPengguna(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadPengguna]);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    setUser(null);
    setPengguna(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        pengguna,
        loading,
        authError,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider");
  }
  return ctx;
}
