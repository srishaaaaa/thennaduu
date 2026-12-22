"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, History, Minus, Pencil, Plus, Search, Trash2, Undo2, X } from "lucide-react";
import { loadBillForEdit, saveBillEdit } from "@/app/pos/actions";
import { editTotals, type AdjustmentLine, type BillAdjustment, type EditableBill, type EditItem } from "@/lib/orderEdit";
import { METHOD_CODES, methodLabel, type MethodCode, type SplitPair } from "@/lib/paymentMethods";
import { isValidPhone, localPhone, PHONE_MAX_DIGITS } from "@/lib/phone";
import SplitMethodPicker from "./SplitMethodPicker";
import PaymentMethodSelect from "./PaymentMethodSelect";

export interface EditCatalogItem {
  productId: string;
  name: string;
  price: number;
  barcode?: string;
  stock?: number;
}

type Row = EditItem & { key: string };
type Tab = "edit" | "return" | "exchange";

const field =
  "w-full min-w-0 h-8 px-2.5 rounded-lg border border-black/15 bg-white text-xs font-semibold text-black outline-none focus:border-brand disabled:bg-black/5 disabled:text-black/50";
const label = "block text-[10px] font-black tracking-wider text-black uppercase mb-1";
const money = (v: number) => `RM ${v.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (v: string) => Number(v) || 0;
const r2 = (v: number) => Math.round(v * 100) / 100;
const REASONS = ["Wrong size", "Defect / damage", "Changed mind", "Alteration issue"];
// Others and Split are not offered for new payments, unless the bill already uses one
const BASE_METHODS: MethodCode[] = METHOD_CODES.filter((m) => m !== "OTHER");

function Section({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-black/10 bg-white p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-[10px] font-black tracking-wider text-black uppercase">{title}</h4>
        {right}
      </div>
      {children}
    </section>
  );
}

function Stepper({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  const btn = "w-7 h-7 rounded-md flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed";
  return (
    <div className={`inline-flex items-center rounded-lg border ${value > 0 ? "border-brand bg-brand-soft" : "border-black/15 bg-white"} p-0.5`}>
      <button type="button" aria-label="One less" disabled={value <= 0} onClick={() => onChange(value - 1)} className={`${btn} hover:bg-black/5`}>
        <Minus className="w-3.5 h-3.5" />
      </button>
      <span className="w-7 text-center text-xs font-black tabular-nums">{value}</span>
      <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)} className={`${btn} hover:bg-black/5`}>
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

/** Search the catalog or type a manual item; used for adding to a bill and for exchange items. */
function ProductPicker({
  catalog,
  onPick,
  onError,
}: {
  catalog: EditCatalogItem[];
  onPick: (item: Omit<Row, "key">) => void;
  onError: (msg: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [manual, setManual] = useState({ name: "", qty: "1", price: "" });
  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return catalog.filter((c) => c.name.toLowerCase().includes(q) || (c.barcode || "").toLowerCase().includes(q)).slice(0, 8);
  }, [search, catalog]);

  return (
    <div>
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-black/40" />
        <input className={`${field} pl-9`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or barcode" />
      </div>
      {search.trim() && (
        <div className="mt-1 rounded-lg border border-black/10 max-h-48 overflow-y-auto">
          {results.map((c) => (
            <button
              key={`${c.productId}:${c.name}`}
              type="button"
              onClick={() => {
                onPick({ product_id: c.productId, name: c.name, quantity: 1, base_price: c.price });
                setSearch("");
              }}
              className="w-full text-left px-3 py-2 border-t border-black/5 first:border-t-0 hover:bg-brand-soft flex justify-between gap-3 cursor-pointer"
            >
              <span className="text-xs font-bold truncate">{c.name}</span>
              <span className="text-[11px] font-semibold text-black/50 shrink-0">{money(c.price)}{c.stock !== undefined ? ` · stock ${c.stock}` : ""}</span>
            </button>
          ))}
          {results.length === 0 && <p className="px-3 py-2 text-[11px] font-semibold text-black/50">No match. Add it as a manual item below.</p>}
        </div>
      )}
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_52px_80px_auto] gap-1.5">
        <input className={field} value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} placeholder="Manual item name" />
        <input type="number" min="1" className={`${field} text-center`} value={manual.qty} onChange={(e) => setManual({ ...manual, qty: e.target.value })} aria-label="Quantity" />
        <input type="number" min="0" className={`${field} text-right`} value={manual.price} onChange={(e) => setManual({ ...manual, price: e.target.value })} placeholder="Price" />
        <button
          type="button"
          onClick={() => {
            if (!manual.name.trim() || num(manual.price) <= 0) return onError("Give the item a name and a price.");
            onError("");
            onPick({ product_id: null, name: manual.name.trim(), quantity: Math.max(1, num(manual.qty)), base_price: num(manual.price) });
            setManual({ name: "", qty: "1", price: "" });
          }}
          className="h-8 px-3 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </div>
    </div>
  );
}

const addRow = (cur: Row[], item: Omit<Row, "key">): Row[] => {
  const same = cur.find((r) => r.product_id === item.product_id && r.name === item.name && r.base_price === item.base_price);
  if (same) return cur.map((r) => (r === same ? { ...r, quantity: r.quantity + item.quantity } : r));
  return [...cur, { ...item, key: `n${Date.now()}${Math.random().toString(36).slice(2, 6)}` }];
};

/** Edit a saved bill from Order History, or take items back (return) or swap them (exchange). */
export default function EditBillModal({
  orderId,
  catalog,
  onClose,
  onSaved,
}: {
  orderId: string;
  catalog: EditCatalogItem[];
  onClose: () => void;
  onSaved: (message?: string) => void;
}) {
  const [bill, setBill] = useState<EditableBill | null>(null);
  const [tab, setTab] = useState<Tab>("edit");
  // Edit tab
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [delivery, setDelivery] = useState("");
  const [discount, setDiscount] = useState("");
  const [discountType, setDiscountType] = useState<"FIXED" | "PERCENT">("FIXED");
  const [isGst, setIsGst] = useState(false);
  const [taxMode, setTaxMode] = useState<"exclusive" | "inclusive">("inclusive");
  const [gstPct, setGstPct] = useState("6");
  const [mode, setMode] = useState<MethodCode | "SPLIT">("CASH");
  const [pair, setPair] = useState<SplitPair>(["CASH", "QR"]);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  // Return and Exchange tabs
  const [back, setBack] = useState<Record<number, number>>({});
  const [given, setGiven] = useState<Row[]>([]);
  const [reason, setReason] = useState("");
  const [method, setMethod] = useState<MethodCode>("CASH");

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    loadBillForEdit(orderId).then((res) => {
      if (!live) return;
      if (!res.bill) return setError(res.error || "Could not open this bill.");
      const b = res.bill;
      setBill(b);
      setName(b.customerName);
      setPhone(b.phone);
      setRows(b.items.map((i, n) => ({ ...i, key: `r${n}` })));
      setDelivery(b.deliveryFee ? String(b.deliveryFee) : "");
      setDiscount(b.discountValue ? String(b.discountValue) : "");
      setDiscountType(b.discountType);
      setIsGst(b.isGst);
      setTaxMode(b.taxMode);
      setGstPct(String(b.gstPercentage || 6));
      setMode(b.mode);
      setPair(b.splitMethods);
      setFirst(b.mode === "SPLIT" ? String(b.splitFirst) : "");
      setSecond(b.mode === "SPLIT" ? String(b.splitSecond) : "");
      setMethod(BASE_METHODS.includes(b.mode as MethodCode) ? (b.mode as MethodCode) : "CASH");
    });
    return () => {
      live = false;
    };
  }, [orderId]);

  const switchTab = (t: Tab) => {
    setTab(t);
    setError("");
    setBack({});
    setGiven([]);
    setReason("");
  };

  const locked = Boolean(bill?.locked);

  // ---- Edit tab ----
  const totals = bill
    ? editTotals({ isGst, gstPercentage: num(gstPct), taxMode, couponDiscount: bill.couponDiscount, discountType }, rows, num(delivery), num(discount))
    : null;
  const total = bill ? (locked ? bill.total : totals!.grandTotal) : 0;
  const splitDiff = r2(total - num(first) - num(second));
  const payOptions: (MethodCode | "SPLIT")[] = [...BASE_METHODS];
  if (bill && (bill.mode === "OTHER" || bill.mode === "SPLIT")) payOptions.push(bill.mode);
  const updateRow = (key: string, patch: Partial<EditItem>) => setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  // ---- Return / Exchange ----
  const original = bill?.items ?? [];
  const soldCount = original.reduce((s, it) => s + it.quantity, 0);
  const backCount = Object.values(back).reduce((s, n) => s + n, 0);
  const returned: AdjustmentLine[] = original
    .map((it, i) => ({ name: it.name, quantity: back[i] || 0, price: it.base_price }))
    .filter((l) => l.quantity > 0);
  const kept: EditItem[] = original.map((it, i) => ({ ...it, quantity: it.quantity - (back[i] || 0) })).filter((it) => it.quantity > 0);
  const swapItems: EditItem[] =
    tab === "exchange"
      ? given.reduce<Row[]>((acc, g) => addRow(acc, g), kept.map((k, i) => ({ ...k, key: `k${i}` }))).map(({ key: _k, ...it }) => it)
      : kept;
  const adjTotals = bill
    ? editTotals(
        { isGst: bill.isGst, gstPercentage: bill.gstPercentage, taxMode: bill.taxMode, couponDiscount: bill.couponDiscount, discountType: bill.discountType },
        swapItems,
        bill.deliveryFee,
        bill.discountValue,
      )
    : null;
  const newTotal = adjTotals?.grandTotal ?? 0;
  const difference = bill ? r2(newTotal - bill.total) : 0;
  const backValue = r2(returned.reduce((s, l) => s + l.price * l.quantity, 0));
  const givenValue = r2(given.reduce((s, g) => s + g.base_price * g.quantity, 0));

  const saveEdit = async () => {
    if (!bill) return;
    if (!locked) {
      if (rows.length === 0) return setError("A bill needs at least one item.");
      if (rows.some((r) => r.quantity <= 0 || r.base_price < 0)) return setError("Check the quantities and prices.");
      if (mode === "SPLIT" && Math.abs(splitDiff) > 0.004) return setError("The two split amounts must add up to the bill total.");
    }
    if (phone.trim() && !isValidPhone(phone)) return setError("Enter a valid Malaysian phone number, or leave it blank.");
    setSaving(true);
    setError("");
    const res = await saveBillEdit({
      orderId: bill.id,
      customerName: name.trim(),
      phone: phone.trim() ? localPhone(phone) : "",
      address: bill.address,
      items: rows.map(({ key: _key, ...item }) => item),
      deliveryFee: num(delivery),
      manualDiscount: num(discount),
      discountType,
      isGst,
      gstPercentage: num(gstPct),
      taxMode,
      mode,
      splitFirst: num(first),
      splitSecond: num(second),
      splitMethods: pair,
      remarks: bill.remarks,
      referenceNumber: bill.referenceNumber,
    });
    setSaving(false);
    if (res.error) return setError(res.error);
    onSaved("Bill updated");
  };

  const saveAdjustment = async () => {
    if (!bill || locked) return;
    const kind = tab === "exchange" ? "EXCHANGE" : "RETURN";
    if (backCount === 0) return setError(kind === "RETURN" ? "Choose the items the customer is returning." : "Choose the items coming back.");
    if (kind === "EXCHANGE" && given.length === 0) return setError("Add the items going out in exchange.");
    if (kind === "EXCHANGE" && given.some((g) => g.quantity <= 0 || g.base_price < 0)) return setError("Check the exchange quantities and prices.");
    // a split bill keeps its two parts adding up: the change goes on the second method first
    let sFirst = bill.splitFirst;
    let sSecond = bill.splitSecond;
    if (bill.mode === "SPLIT") {
      sSecond = Math.max(0, r2(bill.splitSecond + difference));
      sFirst = r2(newTotal - sSecond);
      if (sFirst < 0) {
        sFirst = 0;
        sSecond = newTotal;
      }
    }
    const adjustment: BillAdjustment = {
      kind,
      returned,
      given: kind === "EXCHANGE" ? given.map((g) => ({ name: g.name, quantity: g.quantity, price: g.base_price })) : [],
      before: bill.total,
      after: newTotal,
      difference,
      method: Math.abs(difference) > 0.004 ? method : "NONE",
      reason: reason.trim(),
    };
    setSaving(true);
    setError("");
    const res = await saveBillEdit({
      orderId: bill.id,
      customerName: bill.customerName,
      phone: bill.phone,
      address: bill.address,
      items: swapItems,
      deliveryFee: bill.deliveryFee,
      manualDiscount: bill.discountValue,
      discountType: bill.discountType,
      isGst: bill.isGst,
      gstPercentage: bill.gstPercentage,
      taxMode: bill.taxMode,
      mode: bill.mode,
      splitFirst: sFirst,
      splitSecond: sSecond,
      splitMethods: bill.splitMethods,
      remarks: bill.remarks,
      referenceNumber: bill.referenceNumber,
      adjustment,
    });
    setSaving(false);
    if (res.error) return setError(res.error);
    const amt = Math.abs(difference);
    onSaved(
      kind === "RETURN"
        ? `Return saved · refund ${money(amt)} by ${methodLabel(method)}`
        : amt <= 0.004
          ? "Exchange saved · even swap"
          : difference > 0
            ? `Exchange saved · collect ${money(amt)} by ${methodLabel(method)}`
            : `Exchange saved · refund ${money(amt)} by ${methodLabel(method)}`,
    );
  };

  const sum = (text: string, value: string, strong = false) => (
    <div className={`flex justify-between gap-3 text-xs ${strong ? "font-black text-[13px] pt-1.5 mt-1 border-t border-black/10" : "font-bold text-black/70"}`}>
      <span>{text}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );

  const tabs: { id: Tab; text: string; icon: React.ReactNode; hint: string }[] = [
    { id: "edit", text: "Edit", icon: <Pencil className="w-4 h-4" />, hint: "Fix details, items or payment" },
    { id: "return", text: "Return", icon: <Undo2 className="w-4 h-4" />, hint: "Take items back and refund" },
    { id: "exchange", text: "Exchange", icon: <ArrowLeftRight className="w-4 h-4" />, hint: "Swap items, settle the difference" },
  ];

  const billDate = bill?.createdAt ? new Date(bill.createdAt) : null;

  /** The bill's items with a stepper for how many come back */
  const comingBack = (title: string) => (
    <Section
      title={title}
      right={
        original.length > 0 && (
          <button
            type="button"
            onClick={() => setBack(backCount === soldCount ? {} : Object.fromEntries(original.map((it, i) => [i, it.quantity])))}
            className="text-[10px] font-black uppercase text-brand hover:underline cursor-pointer"
          >
            {backCount > 0 && backCount === soldCount ? "Clear" : "Select all"}
          </button>
        )
      }
    >
      <div className="divide-y divide-black/5">
        {original.map((it, i) => (
          <div key={i} className="flex items-center gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold truncate" title={it.name}>{it.name}</p>
              <p className="text-[11px] font-semibold text-black/50 tabular-nums">
                {money(it.base_price)} × {it.quantity} sold
              </p>
            </div>
            <Stepper value={back[i] || 0} max={it.quantity} onChange={(v) => setBack((cur) => ({ ...cur, [i]: v }))} />
          </div>
        ))}
        {original.length === 0 && <p className="py-3 text-xs font-semibold text-black/50">This bill has no items.</p>}
      </div>
    </Section>
  );

  const reasonBox = (
    <Section title="Reason (optional)">
      <div className="flex flex-wrap gap-1.5 mb-2">
        {REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setReason(reason === r ? "" : r)}
            className={`h-7 px-2.5 rounded-full border text-[11px] font-bold cursor-pointer ${reason === r ? "border-brand bg-brand text-white" : "border-black/15 bg-white hover:bg-black/5"}`}
          >
            {r}
          </button>
        ))}
      </div>
      <input className={field} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Or type a note" />
    </Section>
  );

  const history = bill && bill.adjustments.length > 0 && (
    <Section title="Return & exchange history" right={<History className="w-3.5 h-3.5 text-black/40" />}>
      <div className="space-y-2">
        {[...bill.adjustments].reverse().map((a, n) => {
          const amt = Math.abs(a.difference);
          return (
            <div key={n} className="rounded-lg border border-black/10 bg-[#FAFAFA] p-2">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${a.kind === "RETURN" ? "bg-rose-100 text-rose-800" : "bg-sky-100 text-sky-800"}`}>
                  {a.kind === "RETURN" ? "Return" : "Exchange"}
                </span>
                <span className="text-[10px] font-semibold text-black/50">
                  {a.at ? new Date(a.at).toLocaleString("en-MY", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                </span>
              </div>
              <p className="mt-1 text-[11px] font-semibold text-black/70">
                Back: {a.returned.map((l) => `${l.name} ×${l.quantity}`).join(", ") || "—"}
              </p>
              {a.given.length > 0 && (
                <p className="text-[11px] font-semibold text-black/70">Out: {a.given.map((l) => `${l.name} ×${l.quantity}`).join(", ")}</p>
              )}
              <p className="mt-0.5 text-[11px] font-black tabular-nums">
                {amt <= 0.004 ? "Even swap" : a.difference > 0 ? `Collected ${money(amt)}` : `Refunded ${money(amt)}`}
                {a.method !== "NONE" && amt > 0.004 ? ` · ${methodLabel(a.method)}` : ""}
                {a.reason ? <span className="font-semibold text-black/50"> · {a.reason}</span> : null}
              </p>
            </div>
          );
        })}
      </div>
    </Section>
  );

  /** Bill total before/after and the money to settle */
  const settleBox = (kind: "return" | "exchange") => {
    const amt = Math.abs(difference);
    const even = amt <= 0.004;
    const collect = difference > 0.004;
    const ready = backCount > 0 && (kind === "return" || given.length > 0);
    return (
      <Section title={kind === "return" ? "Refund" : "Settle difference"}>
        <div className="space-y-1">
          {sum("Bill total now", money(bill!.total))}
          {sum("Items coming back", `- ${money(backValue)}`)}
          {kind === "exchange" && sum("Items going out", `+ ${money(givenValue)}`)}
          {sum("New bill total", money(newTotal), true)}
        </div>
        {(bill!.isGst || bill!.discountValue > 0 || bill!.couponDiscount > 0) && (
          <p className="mt-1 text-[10px] font-semibold text-black/50">SST and discounts are worked out again on the new total, as on the original bill.</p>
        )}
        <div
          className={`mt-3 rounded-xl px-3 py-3 text-center ${
            !ready ? "bg-black/5 text-black/50" : even ? "bg-emerald-50 text-emerald-800" : collect ? "bg-amber-50 text-amber-900" : "bg-brand-soft text-black"
          }`}
        >
          <p className="text-[10px] font-black uppercase tracking-wider">
            {!ready ? (kind === "return" ? "Choose items to return" : "Choose items both ways") : even ? "Even exchange" : collect ? "Collect from customer" : "Refund to customer"}
          </p>
          <p className="text-2xl font-black tabular-nums mt-0.5">{ready && !even ? money(amt) : "RM 0.00"}</p>
        </div>
        {ready && !even && (
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-black/70">{collect ? "Collected by" : "Refunded by"}</span>
            <PaymentMethodSelect size="sm" widthClass="w-44" value={method} options={BASE_METHODS} onChange={setMethod} />
          </div>
        )}
        <p className="mt-2 text-[10px] font-semibold text-black/50">
          Returned stock goes back to inventory{kind === "exchange" ? " and exchange items come out of it" : ""}. The invoice number and date stay the same.
        </p>
      </Section>
    );
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-2 sm:p-4">
      <div className="w-full max-w-5xl max-h-[94dvh] bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="shrink-0 px-4 pt-3 pb-3 border-b border-black/10 bg-white">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-black tracking-wider text-black/50 uppercase">Bill</p>
              <h3 className="text-base font-black text-black truncate">{bill?.invoiceNo || "…"}</h3>
              {bill && (
                <p className="text-[11px] font-semibold text-black/60 truncate">
                  {bill.customerName || "Counter Customer"}
                  {billDate && !isNaN(billDate.getTime()) ? ` · ${billDate.toLocaleDateString("en-MY", { day: "2-digit", month: "short", year: "numeric" })}` : ""}
                  {` · ${soldCount} ${soldCount === 1 ? "item" : "items"}`}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {bill && (
                <div className="text-right">
                  <p className="text-[10px] font-black tracking-wider text-black/50 uppercase">Total</p>
                  <p className="text-base font-black tabular-nums">{money(bill.total)}</p>
                </div>
              )}
              <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-xl border border-black/10 flex items-center justify-center cursor-pointer hover:bg-black/5">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div role="tablist" className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-black/5 p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => switchTab(t.id)}
                className={`rounded-lg px-2 py-1.5 flex flex-col items-center sm:flex-row sm:justify-center sm:gap-2 cursor-pointer transition-colors ${
                  tab === t.id ? "bg-white shadow-sm text-brand" : "text-black/60 hover:text-black"
                }`}
              >
                {t.icon}
                <span className="text-xs font-black">{t.text}</span>
                <span className={`hidden md:inline text-[10px] font-semibold ${tab === t.id ? "text-black/50" : "text-black/40"}`}>· {t.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-y-auto min-h-0 flex-1 p-3 space-y-2.5 bg-[#FAFAFA]">
          {error && <p className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">{error}</p>}
          {!bill ? (
            !error && <p className="p-6 text-center text-xs font-bold text-black/50">Loading bill…</p>
          ) : tab !== "edit" && locked ? (
            <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs font-bold text-amber-800">
                This bill was paid in stages (credit or advance), so it cannot be returned or exchanged here.
              </p>
              <div className="min-w-0 space-y-2.5">{history}</div>
            </div>
          ) : tab === "return" ? (
            <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
              <div className="min-w-0 space-y-2.5">
                {comingBack("Items coming back")}
                {reasonBox}
              </div>
              <div className="min-w-0 space-y-2.5">
                {settleBox("return")}
                {history}
              </div>
            </div>
          ) : tab === "exchange" ? (
            <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
              <div className="min-w-0 space-y-2.5">
                {comingBack("1 · Coming back")}
                <Section title="2 · Going out">
                  <ProductPicker catalog={catalog} onError={setError} onPick={(it) => setGiven((cur) => addRow(cur, it))} />
                  {given.length > 0 && (
                    <div className="mt-2 divide-y divide-black/5 border-t border-black/5">
                      {given.map((g) => (
                        <div key={g.key} className="grid grid-cols-[minmax(0,1fr)_52px_80px_32px] gap-1.5 items-center py-1.5">
                          <p className="text-xs font-bold truncate" title={g.name}>{g.name}</p>
                          <input
                            type="number"
                            min="1"
                            aria-label="Quantity"
                            className={`${field} text-center`}
                            value={g.quantity || ""}
                            onChange={(e) => setGiven((cur) => cur.map((x) => (x.key === g.key ? { ...x, quantity: Math.max(0, num(e.target.value)) } : x)))}
                          />
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label="Price"
                            className={`${field} text-right`}
                            value={g.base_price || ""}
                            placeholder="0"
                            onChange={(e) => setGiven((cur) => cur.map((x) => (x.key === g.key ? { ...x, base_price: Math.max(0, num(e.target.value)) } : x)))}
                          />
                          <button
                            type="button"
                            aria-label="Remove item"
                            onClick={() => setGiven((cur) => cur.filter((x) => x.key !== g.key))}
                            className="w-8 h-8 rounded-lg border border-rose-100 text-rose-500 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
                {reasonBox}
              </div>
              <div className="min-w-0 space-y-2.5">
                {settleBox("exchange")}
                {history}
              </div>
            </div>
          ) : (
            <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
              <div className="min-w-0 space-y-2.5">
                <Section title="Customer">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div><label className={label}>Name</label><input className={field} value={name} onChange={(e) => setName(e.target.value)} /></div>
                    <div><label className={label}>Phone</label><input className={field} inputMode="tel" maxLength={PHONE_MAX_DIGITS + 4} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
                  </div>
                </Section>

                {locked ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
                    This bill was paid in stages (credit or advance), so its items, charges and payment are locked.
                  </p>
                ) : (
                  <Section title="Add product">
                    <ProductPicker catalog={catalog} onError={setError} onPick={(it) => setRows((cur) => addRow(cur, it))} />
                  </Section>
                )}

                <Section title="Items on this bill">
                  <div className="grid grid-cols-[minmax(0,1fr)_56px_84px_32px] gap-1.5 text-[10px] font-black uppercase text-black/50 mb-1">
                    <span>Item</span><span className="text-center">Qty</span><span className="text-right">Price (RM)</span><span />
                  </div>
                  {rows.map((r) => (
                    <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_56px_84px_32px] gap-1.5 items-center py-1 border-t border-black/5">
                      {r.product_id || locked ? (
                        <p className="text-xs font-bold truncate" title={r.name}>{r.name}</p>
                      ) : (
                        <input className={field} value={r.name} onChange={(e) => updateRow(r.key, { name: e.target.value })} />
                      )}
                      <input type="number" min="1" disabled={locked} aria-label="Quantity" className={`${field} text-center`} value={r.quantity || ""} onChange={(e) => updateRow(r.key, { quantity: Math.max(0, num(e.target.value)) })} />
                      <input type="number" min="0" step="0.01" disabled={locked} aria-label="Price" className={`${field} text-right`} value={r.base_price || ""} placeholder="0" onChange={(e) => updateRow(r.key, { base_price: Math.max(0, num(e.target.value)) })} />
                      <button type="button" disabled={locked} aria-label="Remove item" onClick={() => setRows((cur) => cur.filter((x) => x.key !== r.key))} className="w-8 h-8 rounded-lg border border-rose-100 text-rose-500 hover:bg-rose-50 flex items-center justify-center cursor-pointer disabled:opacity-40">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {rows.length === 0 && <p className="py-3 text-xs font-semibold text-black/50">No items. Add at least one above.</p>}
                </Section>

                {!locked && (
                  <Section title="Payment">
                    <PaymentMethodSelect size="sm" widthClass="w-full sm:w-64" value={mode} options={payOptions} onChange={setMode} />
                    {mode === "SPLIT" && (
                      <div className="mt-2 space-y-2">
                        <SplitMethodPicker value={pair} onChange={setPair} />
                        <div className="grid grid-cols-2 gap-2">
                          <input type="number" min="0" step="0.01" className={`${field} text-right`} value={first} placeholder={`${methodLabel(pair[0])} RM`} onChange={(e) => { setFirst(e.target.value); setSecond(String(Math.max(0, r2(total - num(e.target.value))))); }} />
                          <input type="number" min="0" step="0.01" className={`${field} text-right`} value={second} placeholder={`${methodLabel(pair[1])} RM`} onChange={(e) => setSecond(e.target.value)} />
                        </div>
                        <p className={`text-[11px] font-black ${Math.abs(splitDiff) <= 0.004 ? "text-emerald-700" : "text-amber-700"}`}>
                          {Math.abs(splitDiff) <= 0.004 ? "Matches the total" : splitDiff > 0 ? `Still to collect ${money(splitDiff)}` : `Over the total by ${money(-splitDiff)}`}
                        </p>
                      </div>
                    )}
                  </Section>
                )}
              </div>

              <div className="min-w-0 space-y-2.5">
                {!locked && (
                  <Section title="Charges">
                    <div className="grid grid-cols-2 gap-2">
                      <div><label className={label}>Delivery (RM)</label><input type="number" min="0" className={`${field} text-right`} value={delivery} onChange={(e) => setDelivery(e.target.value)} placeholder="0" /></div>
                      <div>
                        <label className={label}>Manual discount</label>
                        <div className="flex gap-1.5">
                          <div className="w-[68px] shrink-0">
                            <select aria-label="Discount type" className={`${field} cursor-pointer`} value={discountType} onChange={(e) => setDiscountType(e.target.value as "FIXED" | "PERCENT")}>
                              <option value="FIXED">RM</option>
                              <option value="PERCENT">%</option>
                            </select>
                          </div>
                          <input type="number" min="0" max={discountType === "PERCENT" ? 100 : undefined} className={`${field} text-right`} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
                        </div>
                      </div>
                    </div>
                    {bill.couponDiscount > 0 && <p className="mt-1.5 text-[10px] font-semibold text-black/50">Coupon discount of {money(bill.couponDiscount)} stays as billed.</p>}
                    <div className="mt-2 grid grid-cols-2 rounded-xl border border-black/10 bg-white p-1 gap-1">
                      {([[false, "Non-SST bill"], [true, "SST invoice"]] as [boolean, string][]).map(([on, text]) => (
                        <button key={text} type="button" onClick={() => setIsGst(on)} className={`h-8 rounded-lg text-[10px] font-black uppercase cursor-pointer ${isGst === on ? "bg-brand text-white" : "text-black hover:bg-black/5"}`}>{text}</button>
                      ))}
                    </div>
                    {isGst && (
                      <div className="mt-2 space-y-2 rounded-xl border border-black/10 bg-[#FAFAFA] p-2">
                        <div className="grid grid-cols-2 rounded-lg border border-black/10 bg-white p-1 gap-1">
                          {([["exclusive", "Exclusive (+SST)"], ["inclusive", "Inclusive (tax incl.)"]] as ["exclusive" | "inclusive", string][]).map(([m, text]) => (
                            <button key={m} type="button" onClick={() => setTaxMode(m)} className={`h-8 rounded-md text-[10px] font-black uppercase cursor-pointer ${taxMode === m ? "bg-brand text-white" : "text-black hover:bg-black/5"}`}>{text}</button>
                          ))}
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <label className={`${label} mb-0`}>SST rate</label>
                          <div className="flex items-center gap-1.5">
                            <input type="number" min="0" max="100" step="0.01" className={`${field} w-20 text-right`} value={gstPct} onChange={(e) => setGstPct(e.target.value)} />
                            <span className="text-xs font-black">%</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </Section>
                )}

                <Section title="Bill total">
                  <div className="space-y-1">
                    {!locked && totals && (
                      <>
                        {sum("Subtotal", money(totals.subtotal))}
                        {totals.manualDiscount > 0 && sum("Discount", `- ${money(totals.manualDiscount)}`)}
                        {totals.couponDiscount > 0 && sum("Coupon (kept as billed)", `- ${money(totals.couponDiscount)}`)}
                        {totals.gstAmount > 0 && sum(`SST @ ${totals.gstPercent}% (${totals.taxMode === "exclusive" ? "added" : "included"})`, money(totals.gstAmount))}
                        {totals.deliveryFee > 0 && sum("Delivery", money(totals.deliveryFee))}
                      </>
                    )}
                    {sum("Bill total", money(total), true)}
                    {!locked && Math.abs(total - bill.total) > 0.004 && (
                      <p className="text-[11px] font-black text-amber-700">
                        Was {money(bill.total)}: {total > bill.total ? `collect ${money(total - bill.total)}` : `return ${money(bill.total - total)}`}
                      </p>
                    )}
                  </div>
                  <p className="mt-1.5 text-[10px] font-semibold text-black/50">Stock is adjusted for quantity changes. The invoice number, date and status stay the same.</p>
                </Section>
                {history}
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 px-4 py-2.5 border-t border-black/10 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg border border-black/15 text-xs font-bold cursor-pointer hover:bg-black/5">Cancel</button>
          {tab === "edit" ? (
            <button type="button" onClick={() => void saveEdit()} disabled={!bill || saving} className="h-9 px-5 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-black disabled:opacity-50 cursor-pointer">
              {saving ? "Saving…" : "Save changes"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void saveAdjustment()}
              disabled={!bill || saving || locked || backCount === 0 || (tab === "exchange" && given.length === 0)}
              className="h-9 px-5 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-black disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
            >
              {tab === "return" ? <Undo2 className="w-3.5 h-3.5" /> : <ArrowLeftRight className="w-3.5 h-3.5" />}
              {saving
                ? "Saving…"
                : tab === "return"
                  ? backCount > 0
                    ? `Return & refund ${money(Math.max(0, -difference))}`
                    : "Process return"
                  : "Complete exchange"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
