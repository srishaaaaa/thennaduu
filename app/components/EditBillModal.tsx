"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { loadBillForEdit, saveBillEdit } from "@/app/pos/actions";
import { editTotals, type EditableBill, type EditItem } from "@/lib/orderEdit";
import { METHOD_CODES, methodLabel, type MethodCode, type SplitPair } from "@/lib/paymentMethods";
import { isValidPhone, localPhone, PHONE_MAX_DIGITS } from "@/lib/phone";
import SplitMethodPicker from "./SplitMethodPicker";

export interface EditCatalogItem {
  productId: string;
  name: string;
  price: number;
  barcode?: string;
  stock?: number;
}

type Row = EditItem & { key: string };

const field =
  "w-full min-w-0 h-8 px-2.5 rounded-lg border border-black/15 bg-white text-xs font-semibold text-black outline-none focus:border-brand disabled:bg-black/5 disabled:text-black/50";
const label = "block text-[10px] font-black tracking-wider text-black uppercase mb-1";
const money = (v: number) => `RM${v.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (v: string) => Number(v) || 0;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-black/10 bg-white p-2.5">
      <h4 className="mb-1.5 text-[10px] font-black tracking-wider text-black uppercase">{title}</h4>
      {children}
    </section>
  );
}

/** Edit a saved bill from Order History. The invoice number, date and status stay as they are. */
export default function EditBillModal({
  orderId,
  catalog,
  onClose,
  onSaved,
}: {
  orderId: string;
  catalog: EditCatalogItem[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [bill, setBill] = useState<EditableBill | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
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
  const [remarks, setRemarks] = useState("");
  const [reference, setReference] = useState("");
  const [search, setSearch] = useState("");
  const [manual, setManual] = useState({ name: "", qty: "1", price: "" });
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
      setAddress(b.address);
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
      setRemarks(b.remarks);
      setReference(b.referenceNumber);
    });
    return () => {
      live = false;
    };
  }, [orderId]);

  const locked = Boolean(bill?.locked);
  const totals = bill
    ? editTotals({ isGst, gstPercentage: num(gstPct), taxMode, couponDiscount: bill.couponDiscount, discountType }, rows, num(delivery), num(discount))
    : null;
  const total = bill ? (locked ? bill.total : totals!.grandTotal) : 0;
  const splitDiff = Math.round((total - num(first) - num(second)) * 100) / 100;

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return catalog.filter((c) => c.name.toLowerCase().includes(q) || (c.barcode || "").toLowerCase().includes(q)).slice(0, 8);
  }, [search, catalog]);

  const updateRow = (key: string, patch: Partial<EditItem>) =>
    setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addProduct = (c: EditCatalogItem) => {
    setRows((cur) => {
      const same = cur.find((r) => r.product_id === c.productId && r.name === c.name);
      if (same) return cur.map((r) => (r === same ? { ...r, quantity: r.quantity + 1 } : r));
      return [...cur, { key: `n${Date.now()}`, product_id: c.productId, name: c.name, quantity: 1, base_price: c.price }];
    });
    setSearch("");
  };

  const addManual = () => {
    if (!manual.name.trim() || num(manual.price) <= 0) return setError("Give the item a name and a price.");
    setError("");
    setRows((cur) => [
      ...cur,
      { key: `m${Date.now()}`, product_id: null, name: manual.name.trim(), quantity: Math.max(1, num(manual.qty)), base_price: num(manual.price) },
    ]);
    setManual({ name: "", qty: "1", price: "" });
  };

  const save = async () => {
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
      address: address.trim(),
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
      remarks: remarks.trim(),
      referenceNumber: reference.trim(),
    });
    setSaving(false);
    if (res.error) return setError(res.error);
    onSaved();
  };

  const sum = (text: string, value: string, strong = false) => (
    <div className={`flex justify-between gap-3 text-xs ${strong ? "font-black text-[13px] pt-1.5 mt-1 border-t border-black/10" : "font-bold text-black/70"}`}>
      <span>{text}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-2 sm:p-4">
      <div className="w-full max-w-5xl max-h-[94dvh] bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col">
        <div className="shrink-0 h-14 px-4 border-b border-black/10 flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-base font-black text-black truncate">
            <Pencil className="w-4 h-4 text-brand" /> Edit bill {bill?.invoiceNo}
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 shrink-0 rounded-xl border border-black/10 flex items-center justify-center cursor-pointer hover:bg-black/5">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto min-h-0 flex-1 p-3 space-y-2.5 bg-[#FAFAFA]">
          {error && <p className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">{error}</p>}
          {!bill ? (
            !error && <p className="p-6 text-center text-xs font-bold text-black/50">Loading bill…</p>
          ) : (
            <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
              <div className="min-w-0 space-y-2.5">
                <Section title="Customer">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div><label className={label}>Name</label><input className={field} value={name} onChange={(e) => setName(e.target.value)} /></div>
                    <div><label className={label}>Phone</label><input className={field} inputMode="tel" maxLength={PHONE_MAX_DIGITS + 4} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
                    <div><label className={label}>Address</label><input className={field} value={address} onChange={(e) => setAddress(e.target.value)} /></div>
                  </div>
                </Section>

                {locked ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
                    This bill was paid in stages (credit or advance), so its items, charges and payment are locked.
                  </p>
                ) : (
                  <Section title="Add product">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-black/40" />
                      <input className={`${field} pl-9`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or barcode" />
                    </div>
                    {results.length > 0 && (
                      <div className="mt-1 rounded-lg border border-black/10 max-h-48 overflow-y-auto">
                        {results.map((c) => (
                          <button key={`${c.productId}:${c.name}`} type="button" onClick={() => addProduct(c)} className="w-full text-left px-3 py-2 border-t border-black/5 first:border-t-0 hover:bg-brand-soft flex justify-between gap-3 cursor-pointer">
                            <span className="text-xs font-bold truncate">{c.name}</span>
                            <span className="text-[11px] font-semibold text-black/50 shrink-0">{money(c.price)}{c.stock !== undefined ? ` · stock ${c.stock}` : ""}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="mt-2 grid grid-cols-[minmax(0,1fr)_56px_84px_auto] gap-1.5">
                      <input className={field} value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} placeholder="Manual item name" />
                      <input type="number" min="1" className={`${field} text-center`} value={manual.qty} onChange={(e) => setManual({ ...manual, qty: e.target.value })} aria-label="Quantity" />
                      <input type="number" min="0" className={`${field} text-right`} value={manual.price} onChange={(e) => setManual({ ...manual, price: e.target.value })} placeholder="Price" />
                      <button type="button" onClick={addManual} className="h-8 px-3 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Add</button>
                    </div>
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
              </div>

              <div className="min-w-0 space-y-2.5">
                {!locked && (
                  <>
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
                      {bill.couponDiscount > 0 && (
                        <p className="mt-1.5 text-[10px] font-semibold text-black/50">Coupon discount of {money(bill.couponDiscount)} stays as billed.</p>
                      )}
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

                    <Section title="Payment">
                      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-1.5">
                        {([...METHOD_CODES, "SPLIT"] as (MethodCode | "SPLIT")[]).map((m) => (
                          <button key={m} type="button" onClick={() => setMode(m)} className={`min-h-8 px-1 rounded-lg text-[10px] font-black uppercase border-2 cursor-pointer ${mode === m ? "bg-brand text-white border-brand" : "bg-white text-black border-black/10 hover:border-black/25"}`}>
                            {methodLabel(m)}
                          </button>
                        ))}
                      </div>
                      {mode === "SPLIT" && (
                        <div className="mt-2 space-y-2">
                          <SplitMethodPicker value={pair} onChange={setPair} />
                          <div className="grid grid-cols-2 gap-2">
                            <input type="number" min="0" step="0.01" className={`${field} text-right`} value={first} placeholder={`${methodLabel(pair[0])} RM`} onChange={(e) => { setFirst(e.target.value); setSecond(String(Math.max(0, Math.round((total - num(e.target.value)) * 100) / 100))); }} />
                            <input type="number" min="0" step="0.01" className={`${field} text-right`} value={second} placeholder={`${methodLabel(pair[1])} RM`} onChange={(e) => setSecond(e.target.value)} />
                          </div>
                          <p className={`text-[11px] font-black ${Math.abs(splitDiff) <= 0.004 ? "text-emerald-700" : "text-amber-700"}`}>
                            {Math.abs(splitDiff) <= 0.004 ? "Matches the total" : splitDiff > 0 ? `Still to collect ${money(splitDiff)}` : `Over the total by ${money(-splitDiff)}`}
                          </p>
                        </div>
                      )}
                    </Section>
                  </>
                )}

                <Section title="Notes">
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className={label}>Remarks</label><input className={field} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>
                    <div><label className={label}>Reference number</label><input className={field} value={reference} onChange={(e) => setReference(e.target.value)} /></div>
                  </div>
                </Section>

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
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 px-4 py-2.5 border-t border-black/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg border border-black/15 text-xs font-bold cursor-pointer hover:bg-black/5">Cancel</button>
          <button type="button" onClick={() => void save()} disabled={!bill || saving} className="h-9 px-5 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-black disabled:opacity-50 cursor-pointer">
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
