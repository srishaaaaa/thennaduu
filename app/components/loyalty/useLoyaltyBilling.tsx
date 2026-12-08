"use client";

// Loyalty and membership on the billing screen: member discount, automatic points,
// free gifts, joining or renewing a membership on a bill.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { listBillOffersAction, loyaltyLookupAction, loyaltyRegisterAction, loyaltySettleAction, recordOffersGivenAction } from "@/app/pos/loyalty-actions";
import { attachMemberToOrderAction, enrollFromBillingAction, membershipOverviewAction } from "@/app/pos/membership-actions";
import { unwrap } from "@/lib/actionResult";
import { pointsValue, redeemCap } from "@/lib/loyalty/engine";
import { offerEntitlements } from "@/lib/loyalty/gifts";
import type { GiftOffer, LoyaltyLookup } from "@/lib/loyalty/types";
import { EMPTY_OVERVIEW, eligibleAmount, liveOffer, memberDiscount, type MemberMessage, type Overview } from "@/lib/membershipTypes";
import { isValidPhone, localPhone } from "@/lib/phone";
import MembershipBillingBox, { type PendingEnroll } from "./MembershipBillingBox";
import { applyResult, type BillRow } from "./MembershipPanel";

export const FREE_GIFT = "FREE GIFT";

type Line = { id: string; name: string; desc?: string; price: number; qty: number; product_id?: string | null };
type Lookup = LoyaltyLookup & { products: { id: string; name: string; category: string }[] };
type Applied = { memberNo: string; plan: string; pct: number; offerPct: number; fixed?: number; phone: string };

export interface LoyaltyBillingInput<T extends Line> {
  /** false until someone is signed in */
  ready: boolean;
  /** false for credit sales and advance orders: points and membership fees apply to paid sales only */
  paid: boolean;
  phone: string;
  name: string;
  items: T[];
  setItems: React.Dispatch<React.SetStateAction<T[]>>;
  subtotal: number;
  discountType: "fixed" | "percent";
  discountValue: number;
  setDiscountType: (t: "fixed" | "percent") => void;
  setDiscountValue: (v: number) => void;
  /** amount of an applied coupon (0 when none) */
  couponDiscount: number;
  clearCoupon: () => void;
  catalog: { productId: string; name: string; category: string }[];
  bills: BillRow[];
}

const money = (v: number) => `RM${v.toLocaleString("en-MY", { maximumFractionDigits: 2 })}`;

export function useLoyaltyBilling<T extends Line>(p: LoyaltyBillingInput<T>) {
  const phone = isValidPhone(p.phone) ? localPhone(p.phone) : "";

  const [mship, setMship] = useState<Overview>(EMPTY_OVERVIEW);
  const [offers, setOffers] = useState<GiftOffer[]>([]);
  const [member, setMember] = useState<Lookup | null>(null);
  const [claimed, setClaimed] = useState<string[]>([]);
  const [addedOffers, setAddedOffers] = useState<string[]>([]);
  const [enrolling, setEnrolling] = useState(false);
  const [applied, setApplied] = useState<Applied | null>(null);
  const [removedFor, setRemovedFor] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingEnroll | null>(null);

  const refresh = useCallback(() => {
    membershipOverviewAction().then(setMship).catch((e) => console.error("Membership load failed:", e));
    listBillOffersAction().then(setOffers).catch(() => setOffers([]));
  }, []);
  useEffect(() => {
    if (p.ready) refresh();
  }, [p.ready, refresh]);

  const wanted = useRef("");
  const lookup = useCallback((n: string) => {
    wanted.current = n;
    if (!n) return setMember(null);
    loyaltyLookupAction(n)
      .then((m) => wanted.current === n && setMember(m))
      .catch(() => wanted.current === n && setMember(null));
  }, []);
  useEffect(() => {
    setClaimed([]);
    lookup(phone);
  }, [phone, lookup]);

  /* ---------------- member discount (uses the manual discount slot) */
  const categoryOf = useMemo(() => new Map(p.catalog.map((c) => [c.name.trim().toLowerCase(), c.category])), [p.catalog]);
  const currentMember = phone ? mship.members.find((x) => x.phone === phone) : undefined;
  const eligible = currentMember
    ? eligibleAmount(currentMember, p.items.map((i) => ({ name: i.name, price: i.price, qty: i.qty })), (n) => categoryOf.get(n.trim().toLowerCase()) ?? "")
    : { amount: p.subtotal, restricted: false };
  const found = currentMember ? memberDiscount(currentMember, p.subtotal) : null;
  const slotFor = (d: { total: number }) =>
    eligible.restricted ? { type: "fixed" as const, value: Math.round(eligible.amount * d.total) / 100 } : { type: "percent" as const, value: d.total };
  const want = found && !(eligible.restricted && eligible.amount <= 0) ? { ...slotFor(found), d: found } : null;
  const slotIsMine =
    !!applied && p.couponDiscount === 0 &&
    (applied.fixed !== undefined ? p.discountType === "fixed" && p.discountValue === applied.fixed : p.discountType === "percent" && p.discountValue === applied.pct);
  const memberDiscountOn = slotIsMine && applied!.phone === phone;

  useEffect(() => {
    if (applied) {
      if (!slotIsMine) {
        // the cashier changed the discount by hand: ours is off, and stays off for this customer
        setApplied(null);
        setRemovedFor(phone);
        return;
      }
      if (applied.phone !== phone || !want) {
        p.setDiscountValue(0);
        setApplied(null);
        return;
      }
      if (want.value !== p.discountValue || want.type !== p.discountType) {
        p.setDiscountType(want.type);
        p.setDiscountValue(want.value);
        setApplied({ ...applied, pct: want.d.total, offerPct: want.d.offerPct, fixed: want.type === "fixed" ? want.value : undefined });
      }
      return;
    }
    if (currentMember && want && p.subtotal > 0 && p.discountValue === 0 && p.couponDiscount === 0 && removedFor !== phone) {
      p.setDiscountType(want.type);
      p.setDiscountValue(want.value);
      setApplied({ memberNo: currentMember.memberNo, plan: currentMember.planName, pct: want.d.total, offerPct: want.d.offerPct, fixed: want.type === "fixed" ? want.value : undefined, phone: currentMember.phone });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, p.subtotal, p.items, p.discountValue, p.discountType, p.couponDiscount, want?.value, want?.type, want?.d.total, currentMember?.id, applied, removedFor]);

  /* ---------------- loyalty points (chosen automatically) and free gifts */
  const customer = member?.enabled ? member.customer : null;
  const manualDiscount = p.discountType === "percent" ? (p.subtotal * p.discountValue) / 100 : p.discountValue;
  const otherDiscount = Math.min(p.subtotal, manualDiscount + p.couponDiscount);
  const reserved = customer ? member!.vouchers.filter((v) => claimed.includes(v.id)).reduce((a, v) => a + (v.pointsCost || 0), 0) : 0;
  const cap = (() => {
    if (!customer || !p.paid) return null;
    const prods = member!.products;
    return redeemCap({
      cfg: member!.config,
      items: p.items
        .filter((i) => i.name && i.price > 0)
        .map((i) => ({ productId: prods.find((x) => x.name.toLowerCase() === i.name.toLowerCase())?.id ?? null, name: i.name, price: i.price, qty: i.qty })),
      catOf: (id) => prods.find((x) => x.id === id)?.category ?? "",
      subtotal: p.subtotal,
      remaining: Math.max(0, p.subtotal - otherDiscount),
      available: customer.available - reserved,
      couponApplied: p.couponDiscount > 0,
      manualApplied: p.couponDiscount === 0 && p.discountValue > 0,
      rewardApplied: claimed.length > 0,
    });
  })();
  const points = cap && cap.maxPoints > 0 && cap.maxPoints >= cap.minPoints ? cap.maxPoints : 0;
  const loyaltyDiscount = customer && points > 0 ? Math.min(pointsValue(points, member!.config), Math.max(0, p.subtotal - otherDiscount)) : 0;

  const entitled = offers.length
    ? offerEntitlements(
        offers,
        p.items
          .filter((i) => i.name && i.price > 0)
          .map((i) => ({ productId: p.catalog.find((c) => c.name.toLowerCase() === i.name.toLowerCase())?.productId ?? null, name: i.name, price: i.price, qty: i.qty })),
        Math.max(0, p.subtotal - otherDiscount - loyaltyDiscount),
        Date.now(),
        !!customer,
      )
    : [];

  /* ---------------- membership joined / renewed on this bill */
  const enroll = p.paid && pending && pending.phone === phone ? pending : null;
  const membershipFee = enroll ? enroll.fee : 0;

  // a gift line removed from the bill can be added again
  const giftLines = p.items.filter((i) => i.desc === FREE_GIFT).length;
  useEffect(() => {
    if (giftLines === 0) {
      setClaimed([]);
      setAddedOffers([]);
    }
  }, [giftLines]);

  const addGift = (productId: string, qty: number) => {
    const prod = p.catalog.find((c) => c.productId === productId) ?? member?.products.find((x) => x.id === productId);
    if (!prod) return false;
    p.setItems((prev) => [
      ...prev.filter((x) => x.name || x.price),
      { id: `gift-${Date.now()}-${Math.random()}`, name: prod.name, desc: FREE_GIFT, price: 0, qty, product_id: productId } as T,
    ]);
    return true;
  };

  const addToLoyalty = async () => {
    if (enrolling) return;
    setEnrolling(true);
    try {
      await unwrap(loyaltyRegisterAction({ phone, name: p.name }));
      lookup(phone);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Could not add the customer.");
    } finally {
      setEnrolling(false);
    }
  };

  /** A message when the bill can't be completed as it stands, else null. */
  const problem = (): string | null => {
    if (customer && points + reserved > customer.available) {
      return `This bill uses ${points + reserved} loyalty points (discount + gifts) but the customer has only ${customer.available}.`;
    }
    const keys = new Set(entitled.map((e) => e.key));
    if (addedOffers.some((k) => !keys.has(k))) {
      return "This bill no longer qualifies for the free gift offer that was added. Remove the free item or restore the bill.";
    }
    return null;
  };

  /** What to save on the bill. */
  const billFields = {
    loyaltyDiscount,
    membershipFee,
    membership:
      memberDiscountOn || enroll
        ? {
            member_no: memberDiscountOn ? applied!.memberNo : null,
            member_plan: memberDiscountOn ? applied!.plan : null,
            membership_fee: membershipFee,
            member_event: enroll ? (enroll.kind === "upgrade" ? `Upgraded to ${enroll.planName}` : `${enroll.planName} ${enroll.kind === "activate" ? "activated" : "renewed"}`) : null,
            member_offer: memberDiscountOn && currentMember ? liveOffer(currentMember) || null : null,
            member_offer_amount: memberDiscountOn ? Math.round(eligible.amount * applied!.offerPct) / 100 : 0,
          }
        : null,
  };

  /** After the bill is saved: take and give points, mark gifts claimed, set up the membership. */
  const afterSave = async (invoiceNo: string, customerName: string) => {
    const notes: string[] = [];
    let used = 0;
    let earned = 0;
    let message: MemberMessage | null = null;
    if (addedOffers.length > 0) {
      await recordOffersGivenAction(entitled.filter((e) => addedOffers.includes(e.key)).map((e) => ({ offerId: e.key.replace(/^offer:/, ""), qty: e.qty }))).catch(() => {});
    }
    if (customer && p.paid) {
      const settled = await loyaltySettleAction({ orderId: invoiceNo, phone, pointsUsed: points, voucherIds: claimed }).catch(() => null);
      if (settled) {
        used = settled.used;
        earned = settled.earned;
        notes.push(`Loyalty: earned ${settled.earned} points, balance ${settled.balance}`);
      } else {
        notes.push("Loyalty points could not be updated for this bill");
      }
    }
    if (enroll) {
      try {
        const r = await unwrap(enrollFromBillingAction({ kind: enroll.kind, planId: enroll.planId, phone, name: (customerName || enroll.name).trim(), source: enroll.source }));
        setMship((d) => applyResult(d, r));
        await attachMemberToOrderAction(invoiceNo, r.member.memberNo).catch(() => {});
        message = r.message ?? null;
        notes.push(`Membership: ${r.label}, ${r.member.memberNo}`);
      } catch (e) {
        alert(`The bill was saved, but the membership could not be set up: ${e instanceof Error ? e.message : "unknown error"}. You can do it from the Membership screen.`);
      }
    }
    return { used, earned, note: notes.join(" · "), message };
  };

  const reset = () => {
    setPending(null);
    setApplied(null);
    setRemovedFor(null);
    setClaimed([]);
    setAddedOffers([]);
    setMember(null);
    wanted.current = "";
    refresh();
  };

  /* ---------------- what billing shows under the customer details */
  const panel = (
    <div className="space-y-2.5">
      {phone && (
        <MembershipBillingBox
          phone={phone}
          name={p.name}
          members={mship.members}
          plans={mship.plans}
          basis={mship.settings.basis}
          countCurrent={mship.settings.countCurrentBill}
          eligibleAmount={eligible.amount}
          restricted={eligible.restricted}
          bills={p.bills}
          billSubtotal={p.subtotal}
          billDiscount={otherDiscount + loyaltyDiscount}
          applied={memberDiscountOn}
          pending={pending}
          onPending={setPending}
          onApply={(m, d) => {
            const slot = slotFor(d);
            p.clearCoupon();
            p.setDiscountType(slot.type);
            p.setDiscountValue(slot.value);
            setRemovedFor(null);
            setApplied({ memberNo: m.memberNo, plan: m.planName, pct: d.total, offerPct: d.offerPct, fixed: slot.type === "fixed" ? slot.value : undefined, phone: m.phone });
          }}
          onRemove={() => {
            p.setDiscountValue(0);
            setApplied(null);
            setRemovedFor(phone);
          }}
          onRegistered={(r) => setMship((d) => applyResult(d, r))}
        />
      )}
      {pending && !p.paid && (
        <p className="text-[11px] font-bold text-amber-700">The membership fee is not added to credit sales or advance orders.</p>
      )}

      {phone && member?.enabled && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-2">
          {!member.customer ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-semibold text-emerald-900">Not in the loyalty programme yet.</span>
              <button type="button" onClick={() => void addToLoyalty()} disabled={enrolling} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider hover:bg-emerald-700 disabled:opacity-60 cursor-pointer">
                {enrolling ? "Adding…" : "Add to loyalty"}
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900">Loyalty · {member.customer.name || member.customer.phone}</span>
                <span className="text-xs font-black text-emerald-800">{member.customer.available} pts</span>
              </div>
              {points > 0 ? (
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800" title="Points are chosen automatically for the bill amount">
                  <Lock className="h-3.5 w-3.5" /> {points} points = {money(loyaltyDiscount)} off this bill
                </p>
              ) : (
                <p className="text-[10px] font-semibold text-emerald-900/70">{p.paid ? cap?.reason || "No points on this bill" : "Points apply to paid sales only"}</p>
              )}
              {p.paid && member.vouchers.length > 0 && (
                <div className="space-y-1.5 border-t border-emerald-200 pt-2">
                  <span className="block text-[10px] font-black uppercase tracking-wider text-emerald-900">Free gifts unlocked</span>
                  {member.vouchers.map((v) => {
                    const added = claimed.includes(v.id);
                    const short = (v.pointsCost || 0) > member.customer!.available - points - reserved;
                    return (
                      <div key={v.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold">{v.name} × {v.giftQty}{v.pointsCost > 0 && <span className="text-emerald-800/70"> · uses {v.pointsCost} pts</span>}</span>
                        <button type="button" disabled={added || short || !v.productId} onClick={() => { if (v.productId && addGift(v.productId, v.giftQty)) setClaimed((c) => [...c, v.id]); }} className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer">
                          {added ? "Added" : "Add to bill"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {entitled.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1.5">
          <span className="block text-[10px] font-black uppercase tracking-wider text-amber-900">Free gift offers on this bill</span>
          {entitled.map((e) => {
            const added = addedOffers.includes(e.key);
            return (
              <div key={e.key} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold">{e.name} × {e.qty}</span>
                <button type="button" disabled={added} onClick={() => { if (addGift(e.productId, e.qty)) setAddedOffers((c) => [...c, e.key]); }} className="px-2.5 py-1 rounded bg-amber-600 text-white text-[10px] font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer">
                  {added ? "Added" : "Add to bill"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return { mship, setMship, panel, loyaltyDiscount, membershipFee, billFields, problem, afterSave, reset };
}
