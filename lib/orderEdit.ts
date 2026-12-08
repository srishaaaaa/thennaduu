// lib/orderEdit.ts
//
// Editing a saved bill: what can be edited and how its totals are worked out.
// Used by the Edit bill window and again on the server when the bill is saved.

import { calculateBillTotals } from './orderTotals';
import { estimateGstPercent, readOrderMeta } from './orderMeta';
import { METHOD_CODES, normalizeMode, readPair, type MethodCode, type SplitPair } from './paymentMethods';

export interface EditItem {
  product_id: string | null;
  name: string;
  quantity: number;
  base_price: number;
  unit?: string;
  sku?: string | null;
}

export interface EditableBill {
  id: string;
  invoiceNo: string;
  customerName: string;
  phone: string;
  address: string;
  items: EditItem[];
  deliveryFee: number;
  manualDiscount: number;
  couponDiscount: number;
  isGst: boolean;
  gstPercentage: number;
  taxMode: 'exclusive' | 'inclusive';
  total: number;
  mode: MethodCode | 'SPLIT';
  splitFirst: number;
  splitSecond: number;
  splitMethods: SplitPair;
  remarks: string;
  referenceNumber: string;
  /** Credit and advance bills were paid in stages: only customer details and notes may change */
  locked: boolean;
}

export interface BillEdit {
  orderId: string;
  customerName: string;
  phone: string;
  address: string;
  items: EditItem[];
  deliveryFee: number;
  manualDiscount: number;
  mode: MethodCode | 'SPLIT';
  splitFirst: number;
  splitSecond: number;
  splitMethods: SplitPair;
  remarks: string;
  referenceNumber: string;
}

const r2 = (v: unknown) => Math.round((Number(v) || 0) * 100) / 100;

export function storedItems(raw: unknown): EditItem[] {
  let list: any = raw;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch { list = []; }
  }
  if (!Array.isArray(list)) return [];
  return list.map((it: any) => ({
    product_id: it.product_id ? String(it.product_id) : null,
    name: it.name || it.product_name || 'Item',
    quantity: Number(it.quantity ?? it.qty ?? 1) || 0,
    base_price: Number(it.base_price ?? it.price ?? 0) || 0,
    unit: it.unit || 'piece',
    sku: it.sku || null,
  }));
}

export function editTotals(
  bill: Pick<EditableBill, 'isGst' | 'gstPercentage' | 'taxMode' | 'couponDiscount'>,
  items: EditItem[],
  deliveryFee: number,
  manualDiscount: number,
) {
  return calculateBillTotals({
    items: items.map((i) => ({ price: i.base_price, quantity: i.quantity })),
    manualDiscount: r2(manualDiscount),
    couponDiscount: bill.couponDiscount,
    isGst: bill.isGst,
    gstPercentage: bill.isGst ? bill.gstPercentage : 0,
    taxMode: bill.taxMode,
    deliveryFee: r2(deliveryFee),
    status: 'COMPLETED',
  });
}

/** An `orders` row as stored -> what the Edit bill window works with. */
export function toEditableBill(row: any): EditableBill {
  const meta = readOrderMeta(row);
  const items = storedItems(row.items);
  const total = r2(row.total ?? row.grand_total);
  const gstAmount = r2(row.total_gst || row.gst_amount);
  const isGst = Boolean(row.gst_enabled || gstAmount > 0);
  const gstPercentage = isGst ? meta.gstPercentage || estimateGstPercent(gstAmount, total, row) || 6 : 0;
  const deliveryFee = r2(row.delivery_charge ?? row.delivery_fee);
  const couponDiscount = r2(meta.couponDiscount);
  const manualDiscount = r2(meta.manualDiscount ?? r2(row.discount_amount) - couponDiscount);
  const savedMode = normalizeMode(row.payment_mode || row.payment_method);
  const method = savedMode === 'SPLIT' || METHOD_CODES.includes(savedMode as MethodCode) ? (savedMode as MethodCode | 'SPLIT') : 'OTHER';
  const taxMode = calculateBillTotals({
    items: items.map((i) => ({ price: i.base_price, quantity: i.quantity })),
    manualDiscount,
    couponDiscount,
    isGst,
    gstPercentage,
    taxMode: meta.taxMode,
    deliveryFee,
    total,
  }).taxMode;

  return {
    id: String(row.id),
    invoiceNo: row.invoice_no || String(row.id),
    customerName: row.customer_name || '',
    phone: row.phone || '',
    address: row.address || '',
    items,
    deliveryFee,
    manualDiscount,
    couponDiscount,
    isGst,
    gstPercentage,
    taxMode,
    total,
    mode: method,
    splitFirst: meta.splitCash,
    splitSecond: meta.splitGpay,
    splitMethods: readPair(meta.splitMethods),
    remarks: row.notes || row.remarks || '',
    referenceNumber: row.reference_number || '',
    locked: Boolean(
      row.is_credit || savedMode === 'CREDIT' || String(row.payment_method).toUpperCase() === 'CREDIT' ||
      row.is_advance || row.order_type === 'ADVANCE' || meta.advancePaid > 0 || meta.settle ||
      row.loyalty_customer_id || meta.loyaltyDiscount > 0 || meta.membership,
    ),
  };
}
