// lib/paymentSplit.ts
//
// Analytics helpers: how much money came in by each payment method, how much is
// still owed on credit bills, and how much is held as advance deposits.
//
// Rules
//  - A completed bill's amount goes to its payment method. A split bill is divided
//    between its two methods.
//  - A bill paid in stages (deposit, then balance) counts each stage by its method.
//  - A credit bill only counts as money received once it is PAID.
//  - An advance order's deposit counts as money received while the order is
//    pending; the unpaid balance is shown as pending.
//    When the advance is completed, its final invoice carries the full total.

import { readOrderMeta } from './orderMeta';
import { addStage, PAYMENT_METHODS, type MethodAmounts, type MethodCode } from './paymentMethods';

export interface PaymentParts {
  cash: number;
  byMethod: MethodAmounts;
}

const n = (v: any): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const r2 = (x: number) => Math.round(x * 100) / 100;
const up = (v: any) => String(v ?? '').toUpperCase();

export const orderTotal = (o: any): number =>
  n(o?.grand_total ?? o?.grandTotal ?? o?.total ?? o?.total_amount);

export const orderKey = (o: any): string =>
  String(o?.invoice_no ?? o?.invoiceNo ?? o?.id ?? '');

export function isAdvanceRow(o: any): boolean {
  return (
    o?.is_advance === true ||
    up(o?.order_type) === 'ADVANCE' ||
    orderKey(o).toUpperCase().startsWith('DEP-')
  );
}

export function isCreditRow(o: any): boolean {
  return Boolean(
    o?.is_credit ||
      up(o?.payment_mode ?? o?.paymentMode) === 'CREDIT' ||
      up(o?.payment_method) === 'CREDIT' ||
      o?.credit_status,
  );
}

export function isCompletedRow(o: any): boolean {
  return up(o?.status) === 'COMPLETED' || String(o?.credit_status || '').toLowerCase() === 'paid';
}

/**
 * Completing an advance creates a second (final invoice) row that references the
 * advance. Drop the completed advance row so the sale is not counted twice.
 */
export function dedupeAdvance<T = any>(list: T[], all: any[] = list as any[]): T[] {
  // A completed advance keeps the same number but changes prefix (DEP-123 -> INV-123),
  // so compare on the number without its DEP-/INV- prefix.
  const stem = (k: string) => k.replace(/^(DEP|INV)-/i, '').toUpperCase();
  const referenced = new Set<string>();
  for (const o of all) {
    const ref = String((o as any)?.reference_number ?? '');
    if (ref) referenced.add(stem(ref));
  }
  return list.filter((o: any) => {
    if (!isAdvanceRow(o) || !isCompletedRow(o)) return true;
    return !referenced.has(stem(orderKey(o)));
  });
}

/**
 * Divide an amount between payment methods. `amount` defaults to the bill total; pass
 * the deposit for a pending advance. Works on raw DB rows and mapped orders.
 */
export function allocatePayment(order: any, amount?: number): PaymentParts {
  const total = amount !== undefined ? amount : orderTotal(order);
  const meta = readOrderMeta(order);

  const splitCash = n(order?.splitCash ?? order?.split_cash) || meta.splitCash;
  const splitQr = n(order?.splitGpay ?? order?.split_gpay) || meta.splitGpay;
  const billMode = up(
    order?.deposit_payment_mode || order?.payment_mode || order?.payment_method || order?.paymentMode || 'CASH',
  );
  const settleMode = up(order?.settle_mode || meta.settle?.mode);
  const billPair = order?.split_methods || meta.splitMethods;

  const parts: MethodAmounts = {};

  if (amount === undefined && settleMode) {
    // paid in stages: the balance by the settlement method, the rest by the earlier one
    const stc = n(order?.settle_cash) || meta.settle?.cash || 0;
    const stq = n(order?.settle_gpay) || meta.settle?.gpay || 0;
    const settled = Math.min(total, n(order?.settle_amount) || meta.settle?.amount || stc + stq);
    addStage(parts, settleMode, settled, stc, stq, order?.settle_methods || meta.settle?.methods);

    const earlier = r2(total - settled);
    if (earlier > 0) {
      const advMode = up(order?.advance_mode) || meta.advanceMode;
      if (advMode) {
        addStage(parts, advMode, earlier, n(order?.advance_cash) || meta.advanceCash, n(order?.advance_gpay) || meta.advanceGpay, order?.advance_methods || meta.advanceMethods);
      } else {
        addStage(parts, billMode, earlier, splitCash, splitQr, billPair);
      }
    }
  } else if (billMode === 'SPLIT' || splitCash + splitQr > 0) {
    addStage(parts, 'SPLIT', total, splitCash, splitQr, billPair);
  } else {
    addStage(parts, billMode, total);
  }

  // never report more than was actually paid
  const known = Object.values(parts).reduce((a, v) => a + v, 0);
  if (known > total + 0.009 && total > 0) {
    for (const k of Object.keys(parts) as MethodCode[]) parts[k] = r2((parts[k] as number) * (total / known));
  }

  return { cash: parts.CASH || 0, byMethod: parts };
}

export interface MethodTotal {
  code: MethodCode;
  label: string;
  amount: number;
  bills: number;
}

export interface CashflowSummary {
  /** one entry per payment method, in list order */
  methods: MethodTotal[];
  /** bills paid with more than one method */
  splitBills: number;
  splitAmount: number;
  credit: { outstanding: number; outstandingBills: number; collected: number; collectedBills: number };
  advance: { pending: number; pendingBills: number; deposits: number; depositBills: number };
}

/**
 * `orders` = every order in scope (any status). Cancelled rows are ignored.
 */
export function summarizeCashflow(orders: any[]): CashflowSummary {
  const t: CashflowSummary = {
    methods: PAYMENT_METHODS.map((m) => ({ code: m.code, label: m.label, amount: 0, bills: 0 })),
    splitBills: 0, splitAmount: 0,
    credit: { outstanding: 0, outstandingBills: 0, collected: 0, collectedBills: 0 },
    advance: { pending: 0, pendingBills: 0, deposits: 0, depositBills: 0 },
  };

  const add = (p: PaymentParts) => {
    let used = 0;
    let sum = 0;
    for (const m of t.methods) {
      const v = p.byMethod[m.code] || 0;
      if (v <= 0) continue;
      m.amount += v;
      m.bills++;
      used++;
      sum += v;
    }
    if (used > 1) {
      t.splitBills++;
      t.splitAmount += sum;
    }
  };

  for (const o of orders) {
    if (up(o?.status) === 'CANCELLED' || up(o?.status) === 'CANCELED') continue;
    const total = orderTotal(o);
    const completed = isCompletedRow(o);

    if (isAdvanceRow(o) && !completed) {
      // pending advance: the deposit is money received, the rest is still owed
      const paid = Math.min(total, n(o?.amount_paid ?? o?.deposit_amount ?? o?.cash_received));
      if (paid > 0) {
        add(allocatePayment(o, paid));
        t.advance.deposits += paid;
        t.advance.depositBills++;
      }
      const bal = r2(Math.max(0, total - paid));
      if (bal > 0) {
        t.advance.pending += bal;
        t.advance.pendingBills++;
      }
      continue;
    }

    if (isCreditRow(o) && !completed) {
      // unpaid credit: nothing received yet
      const paid = n(o?.amount_paid);
      const bal = r2(Math.max(0, total - paid));
      if (bal > 0) {
        t.credit.outstanding += bal;
        t.credit.outstandingBills++;
      }
      continue;
    }

    if (completed) {
      if (isCreditRow(o)) {
        t.credit.collected += total;
        t.credit.collectedBills++;
      }
      add(allocatePayment(o));
    }
  }

  for (const m of t.methods) m.amount = r2(m.amount);
  t.splitAmount = r2(t.splitAmount);
  t.credit.outstanding = r2(t.credit.outstanding);
  t.credit.collected = r2(t.credit.collected);
  t.advance.pending = r2(t.advance.pending);
  t.advance.deposits = r2(t.advance.deposits);
  return t;
}

/** Backwards-compatible: payment totals of completed bills only. */
export function sumPayments(orders: any[]) {
  const s = summarizeCashflow(orders.filter((o) => isCompletedRow(o)));
  return { ...s };
}
