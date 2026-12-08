"use server";

// Like the rest of this app, screens decide who sees what; these actions have no server-side sign-in check.

import * as L from "@/lib/loyalty/server";
import type { CustomerInput, SettleInput } from "@/lib/loyalty/server";
import type { GiftOffer, Reward } from "@/lib/loyalty/types";
import { run } from "@/lib/actionResult";

const actorOf = (role: string) => role;

export async function loyaltyStateAction() {
  return L.loadState();
}
export async function loyaltyLedgerAction(from?: number, to?: number) {
  return L.listLedger(from, to);
}
export async function loyaltyConfigAction(raw: unknown, reason: string) {
  const role = "shop";
  return run(() => L.saveConfig(raw, reason, actorOf(role)));
}
export async function loyaltyRegisterAction(input: CustomerInput) {
  const role = "shop";
  return run(() => L.registerCustomer(input, actorOf(role)));
}
export async function loyaltyUpdateAction(id: string, patch: Partial<CustomerInput>) {
  const role = "shop";
  return run(() => L.updateCustomer(id, patch, actorOf(role)));
}
export async function loyaltyStatusAction(id: string, status: "active" | "inactive") {
  const role = "shop";
  return L.setCustomerStatus(id, status, actorOf(role));
}
export async function loyaltyDeleteAction(id: string) {
  const role = "shop";
  return L.deleteCustomer(id, actorOf(role));
}
export async function loyaltyAdjustAction(id: string, points: number, reason: string) {
  const role = "shop";
  return run(() => L.adjustPoints(id, points, reason, actorOf(role)));
}
export async function loyaltyRewardSaveAction(r: Partial<Reward> & { name: string }) {
  return run(() => L.saveReward(r));
}
export async function loyaltyRewardDeleteAction(id: string) {
  return L.deleteReward(id);
}
export async function loyaltyOfferSaveAction(o: Partial<GiftOffer> & { name: string }) {
  return run(() => L.saveOffer(o));
}
export async function loyaltyOfferDeleteAction(id: string) {
  return L.deleteOffer(id);
}
export async function loyaltyVoucherCancelAction(id: string) {
  const role = "shop";
  return L.cancelVoucher(id, actorOf(role));
}
export async function loyaltyMsgOpenAction(id: string) {
  return L.openMessage(id);
}
export async function loyaltyMsgRetryAction(id: string) {
  return L.retryMessage(id);
}

/* ---------- billing (staff) ---------- */
export async function loyaltyLookupAction(phone: string) {
  return L.lookupMember(phone);
}
export async function loyaltySettleAction(input: SettleInput) {
  const role = "shop";
  return L.settleOrder(input, actorOf(role));
}
export async function listBillOffersAction() {
  return L.listLiveOffers();
}
export async function recordOffersGivenAction(given: { offerId: string; qty: number }[]) {
  return L.recordOffersGiven(given);
}
export async function memberPhonesAction() {
  return L.listMemberPhones();
}
export async function suggestCustomersAction(q: string) {
  return L.suggestCustomers(q);
}
