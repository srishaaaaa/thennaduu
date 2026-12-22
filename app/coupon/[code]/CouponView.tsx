"use client";

import React, { useState } from "react";
import { Copy, Check, Download, Loader2, MapPin, Phone, AtSign, Scissors } from "lucide-react";
import { normalizeHex, shadeHex, themeCssVars, DEFAULT_CARD_COLOR } from "@/lib/shopTheme";

export type CouponCardData = {
  code: string;
  percentage: number;
  minOrder: number;
  expiry: string | null; // YYYY-MM-DD
  personal: boolean;
  status: "valid" | "expired" | "inactive" | "used_up";
};

type Shop = { name: string; phone: string; address: string; instagram: string; color?: string; tagline?: string };

/**
 * The coupon's palette: the shop's theme colour (Settings → colour theme) as velvet,
 * with antique-gold foil and ivory paper, like a boutique's invitation card.
 */
function couponTheme(color?: string) {
  const brand = normalizeHex(color || "") || DEFAULT_CARD_COLOR;
  return {
    brand,
    vars: {
      ...themeCssVars(brand),
      "--cv-velvet": shadeHex(brand, -0.35),
      "--cv-velvet-deep": shadeHex(brand, -0.62),
      "--cv-night": shadeHex(brand, -0.86),
      "--cv-gold": "#C9A063",
      "--cv-gold-hi": "#F1DFAE",
      "--cv-gold-lo": "#8C6A2F",
      "--cv-ivory": "#FBF6EC",
      "--cv-ink": "#2A1F1A",
    } as React.CSSProperties,
  };
}

const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
const rm = (n: number) => n.toLocaleString("en-MY", { maximumFractionDigits: 0 });

const STATUS_TEXT: Record<Exclude<CouponCardData["status"], "valid">, string> = {
  expired: "This privilege has expired.",
  inactive: "This privilege is no longer active.",
  used_up: "This privilege has reached its usage limit.",
};

// Antique-gold foil for text.
const GOLD_TEXT = "bg-gradient-to-b from-[var(--cv-gold-hi)] via-[var(--cv-gold)] to-[var(--cv-gold-lo)] bg-clip-text text-transparent";
// Theme-colour ink for text on ivory.
const BRAND_TEXT = "bg-gradient-to-b from-brand via-[var(--cv-velvet)] to-[var(--cv-velvet-deep)] bg-clip-text text-transparent";

// Page: deep velvet in the theme colour with a faint damask of gold dots.
const PAGE_BG: React.CSSProperties = {
  backgroundColor: "var(--cv-night)",
  backgroundImage:
    "radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--brand) 35%, transparent) 0%, transparent 60%)," +
    "radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--cv-gold) 14%, transparent) 1px, transparent 1.6px)",
  backgroundSize: "100% 100%, 22px 22px",
};
// Velvet panel with a fine woven sheen.
const VELVET_BG: React.CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(45deg, rgba(255,255,255,0.035) 0 1px, transparent 1px 7px)," +
    "radial-gradient(ellipse at 30% 20%, var(--brand) 0%, var(--cv-velvet) 55%, var(--cv-velvet-deep) 100%)",
};
// Ivory paper with a faint linen weave.
const PAPER_BG: React.CSSProperties = {
  backgroundColor: "var(--cv-ivory)",
  backgroundImage:
    "repeating-linear-gradient(0deg, rgba(120,90,50,0.035) 0 1px, transparent 1px 4px)," +
    "repeating-linear-gradient(90deg, rgba(120,90,50,0.03) 0 1px, transparent 1px 4px)",
};

async function downloadImage(shop: Shop, c: CouponCardData, customerName: string) {
  const { downloadCouponImage } = await import("@/lib/couponImage");
  await downloadCouponImage(shop, c, customerName, couponTheme(shop.color).brand);
}

/** Gold diamonds flanked by hairlines. */
function Ornament({ className = "" }: { className?: string }) {
  const c = "var(--cv-gold)";
  return (
    <div className={`flex items-center gap-2 ${className}`} aria-hidden>
      <span className="h-px flex-1" style={{ background: `linear-gradient(to right, transparent, ${c})` }} />
      <span className="h-1.5 w-1.5 rotate-45" style={{ background: c }} />
      <span className="h-1 w-1 rotate-45 opacity-60" style={{ background: c }} />
      <span className="h-1.5 w-1.5 rotate-45" style={{ background: c }} />
      <span className="h-px flex-1" style={{ background: `linear-gradient(to left, transparent, ${c})` }} />
    </div>
  );
}

/** A tailor's measuring tape in antique gold. */
function MeasuringTape({ className = "" }: { className?: string }) {
  const ticks = Array.from({ length: 41 }, (_, i) => i);
  return (
    <svg viewBox="0 0 400 26" preserveAspectRatio="none" className={className} aria-hidden>
      <defs>
        <linearGradient id="cv-tape" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F3E2B3" />
          <stop offset="1" stopColor="#D2B074" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="400" height="26" rx="2" fill="url(#cv-tape)" />
      {ticks.map((i) => (
        <line key={i} x1={i * 10} y1="0" x2={i * 10} y2={i % 5 === 0 ? 12 : 6} stroke="#5B4321" strokeWidth={i % 5 === 0 ? 1.2 : 0.8} />
      ))}
      {ticks
        .filter((i) => i % 5 === 0 && i > 0 && i < 40)
        .map((i) => (
          <text key={`t${i}`} x={i * 10} y="22" fontSize="7" textAnchor="middle" fill="#5B4321" fontFamily="Georgia, serif">
            {i / 5}
          </text>
        ))}
    </svg>
  );
}

/** Gold L-shaped corner flourishes. */
function Corners({ color = "var(--cv-gold)" }: { color?: string }) {
  const base = "pointer-events-none absolute h-6 w-6";
  const st = { borderColor: color };
  return (
    <>
      <span className={`${base} left-3 top-3 border-l border-t`} style={st} />
      <span className={`${base} right-3 top-3 border-r border-t`} style={st} />
      <span className={`${base} bottom-3 left-3 border-b border-l`} style={st} />
      <span className={`${base} bottom-3 right-3 border-b border-r`} style={st} />
    </>
  );
}

const GOLD_EDGE: React.CSSProperties = {
  background: "linear-gradient(135deg, var(--cv-gold-hi), var(--cv-gold) 35%, var(--cv-gold-lo) 70%, var(--cv-gold-hi))",
};

export default function CouponView({ shop, coupon, customerName }: { shop: Shop; coupon: CouponCardData | null; customerName: string }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const theme = couponTheme(shop.color);

  if (!coupon) {
    return (
      <main style={{ ...theme.vars, ...PAGE_BG }} className="flex min-h-[100dvh] w-full items-center justify-center p-6">
        <div className="rounded-[1.6rem] p-[1.5px] shadow-2xl" style={GOLD_EDGE}>
          <div className="relative max-w-sm rounded-[1.55rem] px-8 py-10 text-center" style={PAPER_BG}>
            <Corners />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.png" alt={`${shop.name} logo`} className="mx-auto mb-5 h-20 w-20 rounded-full bg-white object-contain p-1 ring-2 ring-[var(--cv-gold)] ring-offset-4 ring-offset-[var(--cv-ivory)]" />
            <h1 className={`font-serif text-2xl font-bold ${BRAND_TEXT}`}>Privilege not found</h1>
            <Ornament className="mx-auto my-4 w-36" />
            <p className="text-sm leading-relaxed text-[var(--cv-ink)]/75">Please check the link, or ask {shop.name} to send it again.</p>
          </div>
        </div>
      </main>
    );
  }

  const valid = coupon.status === "valid";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const download = async () => {
    setBusy(true);
    setError("");
    try {
      await downloadImage(shop, coupon, customerName);
    } catch {
      setError("Could not create the coupon image. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const details = [
    { k: "Valid Till", v: coupon.expiry ? fmtDate(coupon.expiry) : "No expiry" },
    { k: "Minimum Bill", v: coupon.minOrder > 0 ? `RM ${rm(coupon.minOrder)}` : "None" },
    { k: "Redeem At", v: "Our boutique" },
  ];

  return (
    <main style={{ ...theme.vars, ...PAGE_BG }} className="relative flex min-h-[100dvh] w-full items-center justify-center overflow-hidden p-3 sm:p-6">
      {/* soft gold glow behind the card */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[460px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--cv-gold)]/10 blur-[130px]" />

      {/* Gold foil edge */}
      <div className="relative w-full max-w-[400px] rounded-[1.75rem] p-[1.5px] shadow-[0_50px_120px_-35px_rgba(0,0,0,0.85)] md:max-w-[940px]" style={GOLD_EDGE}>
        <div className="relative flex flex-col overflow-hidden rounded-[1.7rem] md:flex-row">
          {/* ── Velvet stub: the shop ── */}
          <div className="relative flex shrink-0 flex-col items-center justify-center px-7 pb-7 pt-9 text-center md:w-[36%] md:py-10" style={VELVET_BG}>
            <div className="pointer-events-none absolute inset-3 rounded-[1.2rem] border border-[var(--cv-gold)]/45" />
            <div className="pointer-events-none absolute inset-[18px] rounded-[1rem] border border-dashed border-[var(--cv-gold)]/30" />

            <p className={`relative text-[9px] font-semibold uppercase tracking-[0.55em] ${GOLD_TEXT}`}>Privilege Card</p>

            <div className="relative mt-5">
              <div
                className="absolute -inset-[7px] rounded-full"
                style={{ background: "conic-gradient(from 210deg, var(--cv-gold-hi), var(--cv-gold-lo), var(--cv-gold-hi), var(--cv-gold), var(--cv-gold-hi))" }}
              />
              <div className="absolute -inset-[3px] rounded-full bg-[var(--cv-velvet-deep)]" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon.png"
                alt={`${shop.name} logo`}
                className="relative h-[clamp(4.5rem,13dvh,6.5rem)] w-[clamp(4.5rem,13dvh,6.5rem)] rounded-full bg-white object-contain p-1.5 md:h-28 md:w-28"
              />
            </div>

            <h1
              className="relative mt-5 text-[clamp(2.1rem,5vw,2.9rem)] leading-none text-[var(--cv-ivory)] drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
              style={{ fontFamily: "var(--font-script)" }}
            >
              {shop.name}
            </h1>
            {shop.tagline && (
              <p className={`relative mt-2.5 max-w-[16rem] text-[8.5px] font-semibold uppercase leading-relaxed tracking-[0.3em] ${GOLD_TEXT}`}>{shop.tagline}</p>
            )}
            <Ornament className="relative mt-4 w-40" />

            <MeasuringTape className="relative mt-6 h-5 w-[78%] rounded-sm shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6)] md:mt-8" />
          </div>

          {/* ── Stitch line with scissors: horizontal on phones, vertical on desktop ── */}
          <div className="relative z-10 h-0 shrink-0 md:h-auto md:w-0">
            <span className="absolute left-4 right-4 top-0 -translate-y-1/2 border-t-2 border-dashed border-[var(--cv-gold)] md:bottom-4 md:left-0 md:right-auto md:top-4 md:translate-y-0 md:-translate-x-1/2 md:border-l-2 md:border-t-0" />
            <span className="absolute left-7 top-0 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--cv-ivory)] text-[var(--cv-gold-lo)] ring-1 ring-[var(--cv-gold)] shadow-sm md:left-0 md:top-8 md:-translate-x-1/2">
              <Scissors size={15} className="md:rotate-90" />
            </span>
          </div>

          {/* ── Ivory paper: the offer ── */}
          <div className="relative flex min-w-0 flex-1 flex-col px-6 pb-6 pt-8 text-center md:px-10 md:py-9 md:text-left" style={PAPER_BG}>
            <Corners color="color-mix(in srgb, var(--cv-gold) 80%, transparent)" />

            <div className="flex flex-col items-center gap-1.5 md:flex-row md:items-baseline md:justify-between">
              <p className="text-[9px] font-bold uppercase tracking-[0.5em] text-brand">
                {coupon.personal ? "A Personal Privilege" : "An Exclusive Privilege"}
              </p>
              {customerName && (
                <p className="text-[24px] leading-none text-[var(--cv-velvet)]" style={{ fontFamily: "var(--font-script)" }}>
                  Tailored for {customerName}
                </p>
              )}
            </div>

            <div className="mt-3 flex items-end justify-center gap-3 md:justify-start">
              <span className={`font-serif text-[clamp(4rem,13dvh,6.25rem)] font-bold leading-none tracking-tight [font-variant-numeric:lining-nums] pb-[0.08em] ${BRAND_TEXT}`}>
                {coupon.percentage}%
              </span>
              <span className="pb-4 font-serif text-2xl font-semibold uppercase tracking-[0.3em] text-[var(--cv-ink)] md:text-[28px]">Off</span>
            </div>
            <p className="mt-2 font-serif text-[15px] italic text-[var(--cv-ink)]/70">
              {coupon.minOrder > 0 ? `on your purchase of RM ${rm(coupon.minOrder)} and above` : "on your next outfit with us"}
            </p>

            {/* Code: a stitched label */}
            <button
              type="button"
              onClick={copy}
              className="group relative mt-5 flex w-full items-center justify-between gap-3 rounded-xl bg-white/70 px-4 py-3 text-left shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--cv-gold)_55%,transparent)] transition-colors hover:bg-white"
            >
              <span className="pointer-events-none absolute inset-[5px] rounded-lg border border-dashed border-brand/45" />
              <span className="relative min-w-0 pl-1">
                <span className="block text-[8.5px] font-bold uppercase tracking-[0.4em] text-[var(--cv-gold-lo)]">Privilege Code</span>
                <span className="mt-0.5 block truncate font-mono text-[22px] font-bold tracking-[0.28em] text-[var(--cv-velvet-deep)]">{coupon.code}</span>
              </span>
              <span className="relative mr-1 flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white shadow-sm transition-colors group-hover:bg-[var(--cv-velvet)]">
                {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
              </span>
            </button>

            {/* Details */}
            <div className="mt-4 grid grid-cols-3 divide-x divide-[var(--cv-gold)]/40 border-y border-[var(--cv-gold)]/40 py-2.5">
              {details.map((d) => (
                <div key={d.k} className="px-2 text-center">
                  <p className="text-[8px] font-bold uppercase tracking-[0.3em] text-[var(--cv-gold-lo)]">{d.k}</p>
                  <p className="mt-1 font-serif text-[13px] font-semibold text-[var(--cv-ink)]">{d.v}</p>
                </div>
              ))}
            </div>

            {!valid && (
              <p className="mt-3 rounded-lg border border-brand/30 bg-brand/10 px-3 py-2 text-center text-xs font-semibold text-[var(--cv-velvet)]">
                {STATUS_TEXT[coupon.status as Exclude<CouponCardData["status"], "valid">]}
              </p>
            )}

            <p className="mt-3 text-[11px] leading-relaxed text-[var(--cv-ink)]/60">
              Present this code at our billing counter.{" "}
              {coupon.personal ? "Valid only for the mobile number it was sent to." : "Cannot be combined with other offers."}
            </p>

            <button
              type="button"
              onClick={download}
              disabled={busy || !valid}
              className="relative mt-4 flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl py-3.5 text-[11px] font-bold uppercase tracking-[0.32em] text-[var(--cv-gold-hi)] shadow-[0_14px_30px_-12px_color-mix(in_srgb,var(--brand)_80%,transparent)] ring-1 ring-[var(--cv-gold)]/70 transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-50 md:mt-auto"
              style={VELVET_BG}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              {busy ? "Preparing…" : "Download Privilege"}
            </button>
            {error && <p className="mt-1.5 text-center text-xs font-semibold text-red-700">{error}</p>}

            {/* Contact */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 text-[10.5px] text-[var(--cv-ink)]/65 md:justify-start">
              {shop.address && (
                <span className="flex items-center gap-1.5"><MapPin size={11} className="shrink-0 text-brand" /> {shop.address}</span>
              )}
              {shop.phone && (
                <span className="flex items-center gap-1.5"><Phone size={11} className="shrink-0 text-brand" /> {shop.phone}</span>
              )}
              {shop.instagram && (
                <span className="flex items-center gap-1.5"><AtSign size={11} className="shrink-0 text-brand" /> {shop.instagram}</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
