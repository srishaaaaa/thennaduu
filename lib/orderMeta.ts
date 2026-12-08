// lib/orderMeta.ts
//
// The `orders` table has no dedicated columns for SST %, the manual/coupon discount
// split, or how a credit bill was finally settled. Those are kept inside the existing
// `split_details` jsonb column so no schema change is needed:
//
//   split_details = {
//     cash, gpay, split_methods,        // SPLIT at billing: two amounts and their methods
//     gst_percentage,                   // e.g. 5
//     manual_discount, coupon_discount, // rupee amounts
//     settle: { mode: <method code>|'SPLIT', cash, gpay, amount, at }  // credit settlement
//   }

// `gpay` fields below hold the non-cash part of a payment (the method is in `mode`).
import type { SettleMode, SplitPair } from './paymentMethods';
export type { SettleMode };

export interface SettlementInfo {
  mode: SettleMode;
  cash: number;
  gpay: number;
  amount: number;
  at?: string;
  /** the two methods when mode is SPLIT */
  methods?: SplitPair;
}

export interface OrderMeta {
  gstPercentage: number;
  manualDiscount: number | null;
  couponDiscount: number | null;
  splitCash: number;
  splitGpay: number;
  splitMethods: SplitPair | null;
  advanceMethods: SplitPair | null;
  advancePaid: number;
  advanceMode: string;
  advanceCash: number;
  advanceGpay: number;
  taxMode: string;
  settle: SettlementInfo | null;
  /** How a UPI payment arrived (Counter QR, WhatsApp payment link, ...) */
  upiVia: string;
  loyaltyDiscount: number;
  /** member discount / fee details printed on the bill */
  membership: Record<string, any> | null;
}

function parseDetails(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw);
      return p && typeof p === 'object' ? p : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? raw : {};
}

const num = (v: any): number | null => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function readOrderMeta(row: any): OrderMeta {
  const d = parseDetails(row?.split_details);
  const s = d.settle && typeof d.settle === 'object' ? d.settle : null;
  return {
    gstPercentage: num(d.gst_percentage) ?? 0,
    manualDiscount: num(d.manual_discount),
    couponDiscount: num(d.coupon_discount),
    splitCash: num(d.cash) ?? num(row?.split_cash) ?? 0,
    splitGpay: num(d.gpay) ?? num(row?.split_gpay) ?? 0,
    splitMethods: d.split_methods ?? null,
    advanceMethods: d.advance_methods ?? null,
    advancePaid: num(d.advance_paid) ?? 0,
    advanceMode: String(d.advance_mode || '').toUpperCase(),
    advanceCash: num(d.advance_cash) ?? 0,
    advanceGpay: num(d.advance_gpay) ?? 0,
    taxMode: String(d.tax_mode || '').toLowerCase(),
    upiVia: String(d.upi_via || ''),
    loyaltyDiscount: num(d.loyalty_discount) ?? 0,
    membership: d.membership && typeof d.membership === 'object' ? d.membership : null,
    settle: s
      ? {
          mode: (String(s.mode || 'CASH').toUpperCase() as SettleMode),
          cash: num(s.cash) ?? 0,
          gpay: num(s.gpay) ?? 0,
          amount: num(s.amount) ?? 0,
          at: s.at,
          methods: s.methods,
        }
      : null,
  };
}

export function buildSplitDetails(input: {
  existing?: any;
  cash?: number;
  gpay?: number;
  gstPercentage?: number;
  manualDiscount?: number;
  couponDiscount?: number;
  advancePaid?: number;
  advanceMode?: string;
  advanceCash?: number;
  advanceGpay?: number;
  splitMethods?: SplitPair;
  advanceMethods?: SplitPair;
  taxMode?: string;
  settle?: SettlementInfo;
  upiVia?: string;
  loyaltyDiscount?: number;
  membership?: Record<string, any> | null;
}): Record<string, any> {
  const base = { ...parseDetails(input.existing) };
  if (input.cash !== undefined) base.cash = Number(input.cash) || 0;
  if (input.gpay !== undefined) base.gpay = Number(input.gpay) || 0;
  if (input.gstPercentage !== undefined) base.gst_percentage = Number(input.gstPercentage) || 0;
  if (input.manualDiscount !== undefined) base.manual_discount = Number(input.manualDiscount) || 0;
  if (input.couponDiscount !== undefined) base.coupon_discount = Number(input.couponDiscount) || 0;
  if (input.advancePaid !== undefined) base.advance_paid = Number(input.advancePaid) || 0;
  if (input.advanceMode !== undefined) base.advance_mode = String(input.advanceMode).toUpperCase();
  if (input.advanceCash !== undefined) base.advance_cash = Number(input.advanceCash) || 0;
  if (input.advanceGpay !== undefined) base.advance_gpay = Number(input.advanceGpay) || 0;
  if (input.splitMethods) base.split_methods = input.splitMethods;
  if (input.advanceMethods) base.advance_methods = input.advanceMethods;
  if (input.taxMode) base.tax_mode = String(input.taxMode).toLowerCase();
  if (input.settle) base.settle = input.settle;
  if (input.upiVia) base.upi_via = String(input.upiVia);
  if (input.loyaltyDiscount) base.loyalty_discount = Number(input.loyaltyDiscount) || 0;
  if (input.membership) base.membership = input.membership;
  return base;
}

/**
 * Fields to spread onto a mapped order so every viewer (invoice page, thermal,
 * WhatsApp, lists) sees the same split-up.
 */
export function metaToOrderFields(row: any) {
  const m = readOrderMeta(row);
  const out: Record<string, any> = {
    split_cash: m.splitCash,
    split_gpay: m.splitGpay,
    split_methods: m.splitMethods,
    settle_methods: m.settle?.methods ?? null,
    advance_methods: m.advanceMethods,
    settle_mode: m.settle?.mode ?? null,
    settle_cash: m.settle?.cash ?? 0,
    settle_gpay: m.settle?.gpay ?? 0,
    settle_amount: m.settle?.amount ?? 0,
    advance_paid_earlier: m.advancePaid,
    advance_mode: m.advanceMode,
    advance_cash: m.advanceCash,
    advance_gpay: m.advanceGpay,
    upi_via: m.upiVia || null,
    loyaltyDiscount: m.loyaltyDiscount,
    membershipFee: Number(m.membership?.membership_fee) || 0,
    member_no: m.membership?.member_no ?? null,
    member_plan: m.membership?.member_plan ?? null,
    member_event: m.membership?.member_event ?? null,
  };
  if (m.taxMode) {
    out.tax_mode = m.taxMode;
    out.taxMode = m.taxMode;
  }
  if (m.manualDiscount !== null || m.couponDiscount !== null) {
    out.manualDiscount = m.manualDiscount ?? 0;
    out.couponDiscount = m.couponDiscount ?? 0;
    out.manual_discount_amount = m.manualDiscount ?? 0;
    out.coupon_discount_amount = m.couponDiscount ?? 0;
  }
  return { fields: out, gstPercentage: m.gstPercentage };
}

/**
 * Best guess of the SST % for old bills that never stored it. SST is inclusive, so the
 * taxable value is total - delivery - gst, and the rate is gst / taxable. The result is
 * snapped to the common slabs (5, 6, 8, 10) when it is within 0.6 of one.
 */
export function estimateGstPercent(gstAmount: number, total: number, row?: any): number {
  const gst = Number(gstAmount) || 0;
  const delivery = Number(row?.delivery_charge ?? row?.delivery_fee ?? row?.deliveryFee ?? 0) || 0;
  const taxable = (Number(total) || 0) - delivery - gst;
  if (gst <= 0 || taxable <= 0) return 0;
  const pct = (gst / taxable) * 100;
  const slab = [5, 6, 8, 10].find((x) => Math.abs(x - pct) <= 0.6);
  return slab ?? Math.round(pct);
}
