"use server";

// Like the rest of this app, screens decide who sees what; these actions have no server-side sign-in check.

import { run } from "@/lib/actionResult";
import * as m from "@/lib/membership";
import type { MemberSettings, PayMethod, PaymentStatus, Source } from "@/lib/membershipTypes";

/* Staff can register, renew, upgrade and switch members on or off, and send the WhatsApp messages.
   Only the admin manages the plans, the settings and promotions. */
export async function membershipOverviewAction() {
  return m.overview();
}
export async function registerMemberAction(i: m.RegisterInput) {
  return run(() => m.registerMember(i));
}
export async function renewMemberAction(id: string, planId: string, payment: PaymentStatus, dueDate?: string | null) {
  return run(() => m.renewMember(id, planId, payment, "manual", dueDate));
}
export async function upgradeMemberAction(id: string, planId: string, payment: PaymentStatus, source: Source = "manual", dueDate?: string | null) {
  return run(() => m.upgradeMember(id, planId, payment, source, dueDate));
}
export async function enrollFromBillingAction(i: m.BillingEnroll) {
  return run(() => m.enrollFromBilling(i));
}
export async function setMemberStatusAction(id: string, active: boolean) {
  return run(() => m.setMemberStatus(id, active));
}
export async function markMemberPaidAction(id: string, method: PayMethod = "CASH", note = "") {
  return run(() => m.markPaid(id, method, note));
}
export async function setFeeDueAction(id: string, dueDate: string) {
  return run(() => m.setFeeDue(id, dueDate));
}
export async function savePlanAction(i: m.PlanInput) {
  return run(() => m.savePlan(i));
}
/** Just the membership settings (for the fee-alert card on the Settings page). */
export async function getMembershipSettingsAction() {
  return m.getSettings();
}
export async function saveMembershipSettingsAction(s: MemberSettings) {
  return run(() => m.saveSettings(s));
}
export async function markMessageAction(id: string, status: "sent" | "failed" | "pending") {
  return run(() => m.markMessage(id, status));
}
export async function markMessagesAction(ids: string[], status: "sent" | "failed" | "pending") {
  return run(() => m.markMessages(ids.slice(0, 500), status));
}
export async function deleteMessagesAction(ids: string[]) {
  return run(() => m.deleteMessages(ids.slice(0, 500)));
}
export async function eligibilityMessageAction(phone: string, name: string, planId: string) {
  return run(() => m.eligibilityMessage(phone, name, planId));
}
export async function queueOfferAction(planId: string, text: string) {
  return run(() => m.queueOffer(planId, text));
}
export async function attachMemberToOrderAction(orderId: string, memberNo: string) {
  return m.attachToOrder(orderId, memberNo);
}
