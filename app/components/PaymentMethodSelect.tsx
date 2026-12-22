"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { methodLabel } from "@/lib/paymentMethods";

/**
 * The one payment-method picker used across the app (billing, advances, credit
 * settlement, bill edits, expenses). Payment methods first, then Split, then
 * Credit under "Pay later" when those are offered. The list floats above the
 * page so it is never cut off inside a popup.
 */
export default function PaymentMethodSelect<T extends string>({
  value,
  options,
  onChange,
  size = "md",
  widthClass = "w-full max-w-[16rem]",
  ariaLabel = "Payment method",
}: {
  value: T;
  options: readonly T[];
  onChange: (mode: T) => void;
  size?: "sm" | "md";
  /** Width of the box; defaults to a compact max width. */
  widthClass?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top: number; maxH: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const methods = options.filter((m) => m !== "CREDIT" && m !== "SPLIT");
  const split = options.filter((m) => m === "SPLIT");
  const later = options.filter((m) => m === "CREDIT");
  const flat = [...methods, ...split, ...later];
  const label = (m: string) => (m === "CREDIT" ? "Credit (pay later)" : m === "SPLIT" ? "Split (two methods)" : methodLabel(m));
  const isCredit = value === ("CREDIT" as T);

  const wantH = () => Math.min(340, 44 + flat.length * 38);
  // The list always opens below the box.
  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - 12;
    const width = Math.max(r.width, 220);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    setPos({ left, width, top: r.bottom + 6, maxH: Math.max(120, below) });
  };

  useLayoutEffect(() => {
    if (open) place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !list.current?.contains(t)) setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (list.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const openMenu = () => {
    // Not enough room below: scroll the box up first so the list fits underneath.
    const r = btn.current?.getBoundingClientRect();
    if (r && window.innerHeight - r.bottom - 12 < wantH()) {
      btn.current?.scrollIntoView({ block: "start", behavior: "instant" as ScrollBehavior });
    }
    setActive(Math.max(0, flat.indexOf(value)));
    setOpen(true);
  };
  const pick = (m: T) => {
    onChange(m);
    setOpen(false);
    btn.current?.focus();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(flat.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(flat[active]);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  const item = (m: T) => {
    const i = flat.indexOf(m);
    const selected = m === value;
    return (
      <button
        key={m}
        type="button"
        role="option"
        aria-selected={selected}
        data-i={i}
        onMouseEnter={() => setActive(i)}
        onClick={() => pick(m)}
        className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-[13px] font-semibold cursor-pointer transition-colors ${
          selected ? "bg-brand text-white" : i === active ? "bg-brand/10 text-[#111111]" : "text-[#111111]"
        }`}
      >
        {label(m)}
        {selected && <Check className="w-4 h-4 shrink-0" />}
      </button>
    );
  };

  const heading = (text: string) => (
    <p className="px-3 pt-2 pb-1 text-[9px] font-black uppercase tracking-[0.18em] text-black/45">{text}</p>
  );
  const divider = <div className="my-1.5 border-t border-black/10" />;

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKey}
        className={`${widthClass} flex items-center justify-between gap-3 border font-bold cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-brand/25 ${
          size === "sm" ? "h-8 rounded-lg px-3 text-xs" : "h-10 rounded-lg px-3.5 text-sm"
        } ${
          isCredit
            ? "bg-amber-50 border-amber-300 text-amber-900"
            : `bg-white text-[#111111] ${open ? "border-brand" : "border-black/15 hover:border-brand"}`
        }`}
      >
        <span className="truncate">{label(value)}</span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-black/50 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={list}
            role="listbox"
            aria-label={ariaLabel}
            onKeyDown={onKey}
            style={{ position: "fixed", left: pos.left, width: pos.width, top: pos.top, maxHeight: Math.min(340, pos.maxH) }}
            className="z-[1000] overflow-y-auto rounded-xl border border-black/10 bg-white p-1.5 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.3)]"
          >
            {(split.length > 0 || later.length > 0) && heading("Pay now")}
            {methods.map(item)}
            {split.length > 0 && (
              <>
                {divider}
                {split.map(item)}
              </>
            )}
            {later.length > 0 && (
              <>
                {divider}
                {heading("Pay later")}
                {later.map(item)}
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
