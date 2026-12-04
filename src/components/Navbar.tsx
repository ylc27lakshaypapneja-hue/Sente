"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";

export function Navbar() {
  const pathname = usePathname();
  const isRadar = pathname?.startsWith("/radar");

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/70 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-950 text-white font-serif text-base shadow-sm transition group-hover:scale-105">
            先
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-2xl tracking-tight text-zinc-950">
              Sente
            </span>
            <span className="hidden sm:inline font-mono text-[11px] text-zinc-400">
              trysente.com
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-8 text-sm text-zinc-600">
          <Link href="/#how-it-works" className="hover:text-zinc-950 transition">
            How it works
          </Link>
          <Link href="/#pricing" className="hover:text-zinc-950 transition">
            Pricing
          </Link>
          <Link
            href="/radar"
            className={`inline-flex items-center gap-1.5 transition ${
              isRadar ? "text-zinc-950 font-medium" : "hover:text-zinc-950"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Live Roles
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          {!isRadar ? (
            <>
              <Link
                href="/#pricing"
                className="md:hidden text-xs font-medium text-zinc-700 hover:text-zinc-950 transition"
              >
                Pricing
              </Link>
              <Link
                href="/radar"
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-800"
              >
                Open Live Radar
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          ) : (
            <div className="flex items-center gap-2.5">
              <Link
                href="/#pricing"
                className="md:hidden text-xs font-medium text-zinc-700 hover:text-zinc-950 transition"
              >
                Pricing
              </Link>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-mono text-[11px] font-medium text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Live · 200+ Portals
              </span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
