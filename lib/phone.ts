// lib/phone.ts
//
// Malaysian phone numbers. Stored and typed in local form (0123456789);
// WhatsApp links need the country code (60123456789).

export const PHONE_MAX_DIGITS = 11;

/** Local form: digits only, leading 0, no country code. */
export function localPhone(value: string | null | undefined): string {
  let d = String(value || '').replace(/\D/g, '');
  if (d.startsWith('60')) d = `0${d.slice(2)}`;
  else if (d && !d.startsWith('0') && d.length >= 8 && d.length <= 10) d = `0${d}`;
  return d;
}

export function isValidPhone(value: string | null | undefined): boolean {
  return /^0\d{8,10}$/.test(localPhone(value));
}

/** With the +60 country code, digits only; "" if not a usable number. */
export function intlPhone(value: string | null | undefined): string {
  const d = localPhone(value);
  return isValidPhone(d) ? `6${d}` : '';
}
