"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Coffee,
  LayoutDashboard,
  ShoppingBag,
  Package,
  History,
  UtensilsCrossed,
  Users,
  LogOut,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { LABEL_PERAN } from "@/lib/constants";
import type { Peran } from "@/types/database";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Peran[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    shortLabel: "Beranda",
    icon: LayoutDashboard,
    roles: ["owner", "manager", "kasir"],
  },
  {
    href: "/penjualan",
    label: "Kasir (POS)",
    shortLabel: "Kasir",
    icon: ShoppingBag,
    roles: ["owner", "manager", "kasir"],
  },
  {
    href: "/stok",
    label: "Stok Bahan",
    shortLabel: "Stok",
    icon: Package,
    roles: ["owner", "manager", "kasir"],
  },
  {
    href: "/riwayat",
    label: "Riwayat",
    shortLabel: "Riwayat",
    icon: History,
    roles: ["owner", "manager", "kasir"],
  },
  {
    href: "/menu-resep",
    label: "Menu & Resep",
    shortLabel: "Resep",
    icon: UtensilsCrossed,
    roles: ["owner"],
  },
  {
    href: "/pengguna",
    label: "Pengguna",
    shortLabel: "Akun",
    icon: Users,
    roles: ["owner"],
  },
  {
    href: "/laporan",
    label: "Laporan",
    shortLabel: "Laporan",
    icon: BarChart3,
    roles: ["owner"],
  },
];

export function AppShell({
  children,
  allowedRoles,
  title,
}: {
  children: React.ReactNode;
  allowedRoles?: Peran[];
  title?: string;
}) {
  const { user, pengguna, loading, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && (!user || !pengguna)) {
      router.replace("/login");
    }
  }, [loading, user, pengguna, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cafe-50">
        <div className="flex flex-col items-center gap-3 text-cafe-800">
          <Coffee className="w-10 h-10 animate-pulse text-cafe-600" />
          <p className="text-sm font-medium">Memuat sesi aplikasi...</p>
        </div>
      </div>
    );
  }

  if (!user || !pengguna) {
    return null;
  }

  const hasAccess = !allowedRoles || allowedRoles.includes(pengguna.peran);
  const visibleNavItems = NAV_ITEMS.filter((item) => item.roles.includes(pengguna.peran));

  // Urutan khusus kasir agar Kasir (POS) paling mudah diakses di kiri
  const orderedNavItems =
    pengguna.peran === "kasir"
      ? [
          ...visibleNavItems.filter((i) => i.href === "/penjualan"),
          ...visibleNavItems.filter((i) => i.href !== "/penjualan"),
        ]
      : visibleNavItems;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-cafe-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-cafe-950 text-cafe-50 border-r border-cafe-900">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-cafe-900">
          <div className="w-10 h-10 rounded-xl bg-cafe-600 flex items-center justify-center shrink-0 shadow-sm">
            <Coffee className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-base tracking-tight truncate">CafeOps Monitor</h1>
            <p className="text-xs text-cafe-300 truncate">Inventaris &amp; POS</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {orderedNavItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? "bg-cafe-600 text-white shadow-sm"
                    : "text-cafe-200 hover:bg-cafe-900 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-cafe-900">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{pengguna.nama}</p>
              <span className="inline-block mt-0.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-cafe-800 text-cafe-200">
                {LABEL_PERAN[pengguna.peran]}
              </span>
            </div>
          </div>
          <button
            onClick={() => signOut()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-cafe-900 hover:bg-cafe-800 text-cafe-100 text-xs font-medium transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Top Mobile/Page Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-stone-200 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden w-8 h-8 rounded-lg bg-cafe-700 flex items-center justify-center shrink-0">
              <Coffee className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-stone-900 text-base md:text-lg truncate">
                {title ?? "CafeOps Monitor"}
              </h2>
              <p className="md:hidden text-xs text-stone-500 truncate">
                {pengguna.nama} • {LABEL_PERAN[pengguna.peran]}
              </p>
            </div>
          </div>

          <button
            onClick={() => signOut()}
            className="md:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100 text-xs font-medium"
            title="Keluar"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </header>

        <main className="flex-1 p-4 md:p-6 pb-24 md:pb-8 max-w-7xl w-full mx-auto">
          {hasAccess ? (
            children
          ) : (
            <div className="max-w-md mx-auto mt-10 bg-white border border-rose-200 rounded-2xl p-6 text-center shadow-sm">
              <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto mb-3" />
              <h3 className="font-bold text-stone-900 text-lg">Akses Dibatasi</h3>
              <p className="text-sm text-stone-600 mt-1">
                Peran Anda ({LABEL_PERAN[pengguna.peran]}) tidak memiliki izin untuk membuka halaman ini.
              </p>
              <Link
                href={pengguna.peran === "kasir" ? "/penjualan" : "/"}
                className="inline-flex items-center justify-center mt-4 px-4 py-2 rounded-xl bg-cafe-700 text-white text-sm font-medium hover:bg-cafe-800"
              >
                Kembali ke Halaman Utama
              </Link>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200 pb-safe shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        <div
          className="grid gap-1 px-1 pt-1.5"
          style={{
            gridTemplateColumns: `repeat(${orderedNavItems.length}, minmax(0, 1fr))`,
          }}
        >
          {orderedNavItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-colors ${
                  active ? "text-cafe-700 bg-cafe-50" : "text-stone-500 hover:text-stone-800"
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? "stroke-[2.3]" : ""}`} />
                <span className="text-[10px] font-medium mt-0.5 truncate max-w-full">
                  {item.shortLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
