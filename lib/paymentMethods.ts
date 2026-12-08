// lib/paymentMethods.ts
//
// The one list of payment methods used by billing, advances, credit settlement,
// expenses, receipts, analytics and exports. Add or rename a method here.
//
// SPLIT (any two of these) and CREDIT (pay later) are billing options on top of
// these, not payment methods of their own.

export const PAYMENT_METHODS = [
  { code: 'CASH', label: 'Cash' },
  { code: 'CREDIT_CARD', label: 'Credit Card' },
  { code: 'DEBIT_CARD', label: 'Debit Card' },
  { code: 'MEMBERSHIP', label: 'Membership' },
  { code: 'EWALLET', label: 'e-Wallet' },
  { code: 'QR', label: 'QR Payment' },
  { code: 'ALIPAY', label: 'Ali Pay' },
  { code: 'WECHAT', label: 'WeChat Pay' },
  { code: 'SHOPEEPAY', label: 'Shopee Pay' },
  { code: 'OTHER', label: 'Others' },
] as const;

export type MethodCode = (typeof PAYMENT_METHODS)[number]['code'];
export type SettleMode = MethodCode | 'SPLIT';
export type PaymentMode = SettleMode | 'CREDIT';

export const METHOD_CODES: readonly MethodCode[] = PAYMENT_METHODS.map((m) => m.code);

/** Codes saved before this list existed. */
const LEGACY: Record<string, MethodCode> = { GPAY: 'QR', UPI: 'QR', CARD: 'CREDIT_CARD', BANK: 'OTHER' };

/** Saved value -> current code. Blank means cash; SPLIT, CREDIT and unknown values pass through. */
export function normalizeMode(value: unknown): PaymentMode {
  const v = String(value ?? '').trim().toUpperCase();
  if (!v) return 'CASH';
  return (LEGACY[v] ?? v) as PaymentMode;
}

export function methodLabel(value: unknown): string {
  const code = normalizeMode(value);
  if (code === 'SPLIT') return 'Split';
  if (code === 'CREDIT') return 'Credit';
  return PAYMENT_METHODS.find((m) => m.code === code)?.label ?? String(value);
}

/** The two methods of a split payment, in the order their amounts are saved. */
export type SplitPair = [MethodCode, MethodCode];
export const DEFAULT_SPLIT: SplitPair = ['CASH', 'QR'];

/** Saved value -> pair; bills saved without one were Cash + QR. */
export function readPair(value: unknown): SplitPair {
  if (Array.isArray(value) && value.length === 2) {
    const [a, b] = value.map((v) => normalizeMode(v) as MethodCode);
    if (METHOD_CODES.includes(a) && METHOD_CODES.includes(b)) return [a, b];
  }
  return DEFAULT_SPLIT;
}

export function splitLabel(pair: unknown): string {
  const [a, b] = readPair(pair);
  return `Split (${methodLabel(a)} + ${methodLabel(b)})`;
}

export type MethodAmounts = Partial<Record<MethodCode, number>>;

/**
 * Add one payment (a bill, a deposit or a settlement) to `into`.
 * A split payment is divided between its two methods: `first` and `second` are their amounts.
 */
export function addStage(
  into: MethodAmounts,
  mode: unknown,
  amount: number,
  first = 0,
  second = 0,
  pair?: unknown,
): MethodAmounts {
  const add = (code: MethodCode, v: number) => {
    if (v > 0) into[code] = Math.round(((into[code] || 0) + v) * 100) / 100;
  };
  const code = normalizeMode(mode);
  if (code === 'SPLIT') {
    const [a, b] = readPair(pair);
    add(a, first);
    add(b, second);
    add(a, amount - first - second); // anything unaccounted for
  } else if (code === 'CREDIT') {
    add('CASH', amount);
  } else {
    add(METHOD_CODES.includes(code) ? code : 'OTHER', amount);
  }
  return into;
}
