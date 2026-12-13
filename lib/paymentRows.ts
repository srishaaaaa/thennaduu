// lib/paymentRows.ts
//
// The "how was this bill paid" lines shown on invoices, thermal receipts and the
// Order Details popup, so every screen shows the same split-up.

import { getOrderTotals } from './orderTotals';
import { addStage, methodLabel, normalizeMode, readPair, splitLabel, PAYMENT_METHODS, type MethodAmounts } from './paymentMethods';

export type PayRow = { label: string; value: string; strong?: boolean; tone?: 'good' | 'bad' };

export function buildPaymentRows(order: any): PayRow[] {
  const totals = getOrderTotals(order);
  const isCredit =
    order.payment_method === "CREDIT" ||
    order.payment_method === "credit" ||
    String(order.payment_mode || "").toUpperCase() === "CREDIT" ||
    Boolean(order.is_credit);

  const isAdvance =
    Boolean(order.is_advance) ||
    String(order.id || "").startsWith("DEP-") ||
    String(order.invoice_no || order.invoice_number || order.invoiceNo || "").startsWith("DEP-");
  // Single derived rule: CREDIT INVOICE until COMPLETED, then INVOICE
  const isSettled =
    String(order.status || "").toUpperCase() === "COMPLETED" ||
    order.credit_status === "paid" ||
    totals.balance === 0;



  // ── Payment summary rows (shared by thermal + A4) ──────────────────────────
  const o: any = order;
  const money = (n: number) => `RM ${Number(n || 0).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const fmtShort = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString("en-MY", { day: "2-digit", month: "short", year: "numeric" }) : "";

  const settleMode: string = o.settle_mode ? normalizeMode(o.settle_mode) : "";
  const settleCash = Number(o.settle_cash) || 0;
  const settleGpay = Number(o.settle_gpay) || 0;
  const settleAmount = Number(o.settle_amount) || 0;
  const billSplitCash = Number(o.split_cash ?? o.splitCash) || 0;
  const billSplitGpay = Number(o.split_gpay ?? o.splitGpay) || 0;
  const billMode: string = normalizeMode(
    (isAdvance ? o.deposit_payment_mode : "") || o.payment_mode || o.payment_method
  );
  const advMode: string = o.advance_mode ? normalizeMode(o.advance_mode) : "";
  const billPair = o.split_methods;
  const settlePair = o.settle_methods;
  const advPair = o.advance_methods;
  const advCash = Number(o.advance_cash) || 0;
  const advGpay = Number(o.advance_gpay) || 0;

  type PayRow = { label: string; value: string; strong?: boolean; tone?: "good" | "bad" };
  const payRows: PayRow[] = [];
  // Totals per method, shown only when more than one method was used
  const receivedRows = (parts: MethodAmounts) => {
    const used = PAYMENT_METHODS.filter((m) => (parts[m.code] || 0) > 0);
    if (used.length < 2) return;
    for (const m of used) payRows.push({ label: `  Received by ${m.label}:`, value: money(parts[m.code] as number) });
  };
  const dueDateStr = fmtShort(o.credit_due_date || o.due_date);
  // "Paid Via" line plus the cash/GPay breakdown when it was a split
  const viaRows = (mode: string, first: number, second: number, label = "Paid Via:", pair?: unknown): PayRow[] => {
    const rows: PayRow[] = [{ label, value: methodLabel(mode || "CASH") }];
    if (mode === "SPLIT") {
      const [a, b] = readPair(pair);
      rows.push({ label: `  ${methodLabel(a)}:`, value: money(first) });
      rows.push({ label: `  ${methodLabel(b)}:`, value: money(second) });
    }
    return rows;
  };

  if (isCredit || isAdvance) {
    const kind = isCredit ? "Credit" : "Advance";
    // Amount received before settlement (at billing for credit, deposit for advance)
    const paidEarlier = isSettled
      ? settleAmount > 0
        ? Math.max(0, Math.round((totals.grandTotal - settleAmount) * 100) / 100)
        : 0
      : totals.paid;
    payRows.push({ label: "Bill Total:", value: money(totals.grandTotal) });
    if (isSettled) {
      if (paidEarlier > 0) {
        payRows.push({ label: isCredit ? "Paid at Billing:" : "Advance Paid:", value: money(paidEarlier) });
        if (isAdvance) payRows.push(...viaRows(billMode, billSplitCash, billSplitGpay, "Advance Paid Via:", billPair));
      }
      if (settleAmount > 0 || settleMode) {
        payRows.push({ label: `${isCredit ? "Credit" : "Balance"} Settled${o.credit_paid_at ? " (" + fmtShort(o.credit_paid_at) + ")" : ""}:`, value: money(settleAmount || totals.grandTotal - paidEarlier) });
        payRows.push(...viaRows(settleMode || "CASH", settleCash, settleGpay, "Balance Paid Via:", settlePair));
      }
      payRows.push({ label: "Total Paid:", value: money(totals.grandTotal), strong: true });
      if (isAdvance) {
        const parts: MethodAmounts = {};
        addStage(parts, billMode, paidEarlier, billSplitCash, billSplitGpay, billPair);
        addStage(parts, settleMode || "CASH", settleAmount, settleCash, settleGpay, settlePair);
        receivedRows(parts);
      }
    } else {
      payRows.push({ label: isCredit ? "Paid So Far:" : "Advance Paid:", value: money(totals.paid), strong: true });
      if (isAdvance && totals.paid > 0) payRows.push(...viaRows(billMode, billSplitCash, billSplitGpay, "Advance Paid Via:", billPair));
    }
    payRows.push({ label: "Balance Due:", value: money(totals.balance), strong: true, tone: totals.balance === 0 ? "good" : "bad" });
    if (!isSettled && dueDateStr) payRows.push({ label: "Due Date:", value: dueDateStr });
    void kind;
  } else if (Number(o.advance_paid_earlier) > 0) {
    // Final invoice of an advance order: show the earlier deposit and how the balance was paid.
    const earlier = Number(o.advance_paid_earlier) || 0;
    const nowPaid = settleAmount > 0 ? settleAmount : Math.max(0, totals.grandTotal - earlier);
    payRows.push({ label: "Bill Total:", value: money(totals.grandTotal) });
    payRows.push({ label: "Advance Paid Earlier:", value: money(earlier) });
    if (advMode) payRows.push(...viaRows(advMode, advCash, advGpay, "Advance Paid Via:", advPair));
    payRows.push({ label: "Balance Paid Now:", value: money(nowPaid) });
    payRows.push(...viaRows(settleMode || billMode, settleCash || billSplitCash, settleGpay || billSplitGpay, "Balance Paid Via:", settlePair || billPair));
    payRows.push({ label: "Total Paid:", value: money(totals.grandTotal), strong: true });
    {
      const parts: MethodAmounts = {};
      addStage(parts, advMode, earlier, advCash, advGpay, advPair);
      addStage(parts, settleMode || billMode, nowPaid, settleCash || billSplitCash, settleGpay || billSplitGpay, settlePair || billPair);
      receivedRows(parts);
    }
    payRows.push({ label: "Balance Due:", value: money(0), strong: true, tone: "good" });
  } else {
    payRows.push({ label: "Paid Via:", value: methodLabel(billMode) });
    if (billMode === "SPLIT") {
      const [a, b] = readPair(billPair);
      payRows.push({ label: `  ${methodLabel(a)}:`, value: money(billSplitCash) });
      payRows.push({ label: `  ${methodLabel(b)}:`, value: money(billSplitGpay) });
    }
    payRows.push({ label: "Amount Paid:", value: money(totals.grandTotal), strong: true });
    payRows.push({ label: "Balance Due:", value: money(0), strong: true, tone: "good" });
  }

  return payRows;
}

// ---------------------------------------------------------------------------------------------
// Combined payment mode of a bill (header / footer / badges).
//   normal bill          -> the method name, or Split
//   credit, unpaid       -> CREDIT
//   credit, settled      -> CREDIT · PAID BY SPLIT (cash / gpay / split used at settlement)
//   advance (open)       -> how the deposit was paid
//   advance / its final invoice, paid in stages -> "<deposit mode> + <balance mode>", e.g. SPLIT + CASH
// ---------------------------------------------------------------------------------------------
const up = (v: any) => String(v ?? '').toUpperCase();

function ctxOf(order: any) {
  const totals = getOrderTotals(order);
  const isCredit =
    up(order?.payment_method) === 'CREDIT' || up(order?.payment_mode) === 'CREDIT' || Boolean(order?.is_credit);
  const isAdvance =
    Boolean(order?.is_advance) ||
    String(order?.id || '').startsWith('DEP-') ||
    String(order?.invoice_no || order?.invoice_number || order?.invoiceNo || '').startsWith('DEP-');
  const isSettled =
    up(order?.status) === 'COMPLETED' || order?.credit_status === 'paid' || totals.balance === 0;
  const settleMode: string = order?.settle_mode ? normalizeMode(order.settle_mode) : '';
  const baseMode: string = normalizeMode((isAdvance ? order?.deposit_payment_mode : '') || order?.payment_mode || order?.payment_method);
  const advMode: string = order?.advance_mode ? normalizeMode(order.advance_mode) : '';
  const hadAdvance = Number(order?.advance_paid_earlier) > 0;
  return { totals, isCredit, isAdvance, isSettled, settleMode, baseMode, advMode, hadAdvance };
}

export function paymentModeLabel(order: any): string {
  if (!order) return methodLabel('CASH');
  const c = ctxOf(order);
  // a split is named with its two methods
  const name = (mode: string, pair: unknown) => (mode === 'SPLIT' ? splitLabel(pair) : methodLabel(mode));
  const settlePair = order.settle_methods || order.split_methods;
  if (c.isCredit) return c.isSettled && c.settleMode ? `CREDIT · PAID BY ${name(c.settleMode, settlePair)}` : 'CREDIT';
  const join = (a: string, b: string) => (a === b ? a : `${a} + ${b}`);
  if (c.hadAdvance) {
    return join(
      name(c.advMode || c.baseMode, order.advance_methods || order.split_methods),
      name(c.settleMode || c.baseMode, settlePair),
    );
  }
  const base = name(c.baseMode, order.split_methods);
  if (c.isAdvance && c.isSettled && c.settleMode) return join(base, name(c.settleMode, order.settle_methods));
  return base;
}

/** Short lines for list cards: how the deposit and (when paid) the balance were paid. */
export function advancePaymentSummary(order: any): string[] {
  if (!order) return [];
  const c = ctxOf(order);
  const money = (n: number) => `RM ${Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  const name = (m: string) => methodLabel(m);
  const parts = (pair: unknown, first: number, second: number) => {
    const [a, b] = readPair(pair);
    return ` (${methodLabel(a)} ${money(first)} + ${methodLabel(b)} ${money(second)})`;
  };
  const lines: string[] = [];

  const depMode = c.hadAdvance ? c.advMode || c.baseMode : c.baseMode;
  const depCash = c.hadAdvance ? Number(order.advance_cash) || 0 : Number(order.split_cash ?? order.splitCash) || 0;
  const depGpay = c.hadAdvance ? Number(order.advance_gpay) || 0 : Number(order.split_gpay ?? order.splitGpay) || 0;
  const depPaid = c.hadAdvance ? Number(order.advance_paid_earlier) || 0 : c.totals.paid;
  if (c.isAdvance || c.hadAdvance) {
    if (!c.isSettled || c.hadAdvance || c.settleMode) {
      let t = `Deposit ${money(c.isSettled && !c.hadAdvance && c.settleMode ? c.totals.grandTotal - (Number(order.settle_amount) || 0) : depPaid)} via ${name(depMode)}`;
      if (depMode === 'SPLIT') t += parts(c.hadAdvance ? order.advance_methods : order.split_methods, depCash, depGpay);
      lines.push(t);
    }
    const sm = c.settleMode;
    if (sm) {
      let t = `Balance ${money(Number(order.settle_amount) || 0)} via ${name(sm)}`;
      if (sm === 'SPLIT') t += parts(order.settle_methods, Number(order.settle_cash) || 0, Number(order.settle_gpay) || 0);
      lines.push(t);
    }
  }
  return lines;
}

/** How a UPI payment arrived (e.g. "Counter QR"), or "" when not recorded. */
export function upiViaOf(order: any): string {
  if (!order) return '';
  if (order.upi_via) return String(order.upi_via);
  try {
    const d = typeof order.split_details === 'string' ? JSON.parse(order.split_details) : order.split_details;
    return d?.upi_via ? String(d.upi_via) : '';
  } catch {
    return '';
  }
}
