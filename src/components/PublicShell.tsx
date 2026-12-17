"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { RazorbillLogo } from "./RazorbillLogo";

const PRIMARY_NAV = [
  { href: "/solutions", label: "Solutions" },
  { href: "/services", label: "Services" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/about", label: "About" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

const MORE_ITEMS = [
  {
    href: "/riv-login",
    label: "RIV Login",
    desc: "RIV SignIn / SignUp — Studio leads, delivery & ledger",
  },
  {
    href: "/platform",
    label: "Platform Core",
    desc: "Studio accounts, storage vaults & backups",
  },
];

export { RazorbillLogo };

export function PublicShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMoreOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMoreOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <div className="min-h-screen bg-white text-obsidian flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-obsidian focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      {/* Minimalist Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-hairline bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="shrink-0 flex items-center">
            <RazorbillLogo
              surface="light"
              variant="wordmark"
              className="h-9 w-auto"
            />
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
            {PRIMARY_NAV.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-sm transition ${
                    active
                      ? "font-semibold text-obsidian"
                      : "text-slate hover:text-obsidian"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <Link
              href="/book-consultation"
              className="inline-flex items-center gap-1.5 rounded-full bg-obsidian px-5 py-2 text-xs font-medium text-white transition hover:bg-charcoal"
            >
              Book a Consultation
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            {/* Last header feature: "More" dropdown */}
            <div ref={moreRef} className="relative">
              <button
                type="button"
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                aria-controls="header-more-menu"
                onClick={() => setMoreOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-full border px-4 py-2 text-xs font-medium transition ${
                  moreOpen
                    ? "border-obsidian bg-alabaster text-obsidian"
                    : "border-hairline bg-white text-charcoal hover:border-obsidian hover:text-obsidian"
                }`}
              >
                More
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    moreOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {moreOpen && (
                <div
                  id="header-more-menu"
                  role="menu"
                  aria-label="More options"
                  className="absolute right-0 mt-3 w-72 overflow-hidden rounded-2xl border border-hairline bg-white shadow-monolith"
                >
                  <div className="border-b border-hairline bg-obsidian px-4 py-3 text-white">
                    <div className="flex items-center gap-2">
                      <RazorbillLogo
                        surface="dark"
                        variant="mark"
                        className="h-4 w-auto"
                        alt="Razorbill Emblem"
                      />
                      <span className="text-[11px] font-medium text-zinc-200">
                        Private gallery infrastructure for studios
                      </span>
                    </div>
                  </div>
                  <div className="p-2">
                    {MORE_ITEMS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        onClick={() => setMoreOpen(false)}
                        className="block rounded-xl px-3 py-2.5 transition hover:bg-alabaster"
                      >
                        <p className="text-sm font-semibold text-obsidian">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-xs text-ash">{item.desc}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            className="rounded-lg border border-hairline p-2 text-obsidian md:hidden"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle Menu"
            aria-expanded={mobileOpen}
            aria-controls="public-mobile-nav"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <nav
            id="public-mobile-nav"
            aria-label="Mobile navigation"
            className="border-t border-hairline bg-white px-4 py-5 md:hidden"
          >
            <div className="flex flex-col space-y-3">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className={`text-sm ${
                  pathname === "/" ? "font-semibold text-obsidian" : "text-ash"
                }`}
              >
                Home
              </Link>
              {PRIMARY_NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`text-sm ${
                    pathname === item.href
                      ? "font-semibold text-obsidian"
                      : "text-ash"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
              <div className="border-t border-hairline pt-3">
                <p className="mb-2 text-xs font-medium uppercase tracking-wider text-slate">
                  More
                </p>
                <div className="flex flex-col space-y-2.5">
                  {MORE_ITEMS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className="text-sm text-obsidian"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
              <Link
                href="/book-consultation"
                onClick={() => setMobileOpen(false)}
                className="mt-2 inline-flex items-center justify-center rounded-full bg-obsidian px-5 py-2.5 text-xs font-medium text-white"
              >
                Book a Consultation
              </Link>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1">{children}</main>

      {/* Clean Minimalist Footer */}
      <footer className="border-t border-zinc-800 bg-obsidian text-zinc-400">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <RazorbillLogo
                surface="dark"
                variant="wordmark"
                className="h-11 w-auto"
              />
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-zinc-400">
                Custom studio websites backed by private cloud photo storage.
                Built for growing and established photography studios.
              </p>
              <div className="mt-6">
                <Link
                  href="/book-consultation"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-medium text-obsidian transition hover:bg-zinc-200"
                >
                  Request a Custom Solution
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="md:col-span-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                Explore
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link href="/" className="hover:text-white">
                    Home
                  </Link>
                </li>
                <li>
                  <Link href="/about" className="hover:text-white">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link href="/services" className="hover:text-white">
                    Services
                  </Link>
                </li>
                <li>
                  <Link href="/solutions" className="hover:text-white">
                    Solutions
                  </Link>
                </li>
                <li>
                  <Link href="/how-it-works" className="hover:text-white">
                    How It Works
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                Support
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link href="/book-consultation" className="hover:text-white">
                    Book a Consultation
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-white">
                    Contact Us
                  </Link>
                </li>
                <li>
                  <Link href="/faq" className="hover:text-white">
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-white">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-white">
                    Terms &amp; Conditions
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                RIV SignIn / SignUp
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link href="/riv-login" className="hover:text-white">
                    RIV Login
                  </Link>
                </li>
                <li>
                  <Link href="/ops" className="hover:text-white">
                    Studio Leads &amp; Consultation
                  </Link>
                </li>
                <li>
                  <Link href="/ops/projects" className="hover:text-white">
                    Project Delivery
                  </Link>
                </li>
                <li>
                  <Link href="/ops/ledger" className="hover:text-white">
                    Ledger &amp; Tickets
                  </Link>
                </li>
                <li>
                  <Link href="/platform" className="hover:text-white">
                    Platform Core
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-zinc-800 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center">
            <span>© 2026 Razorbill. Built for photography studios.</span>
            <span>Private Cloud Storage · Custom Studio Websites</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
