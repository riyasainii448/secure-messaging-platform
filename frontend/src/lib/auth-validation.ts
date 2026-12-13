import type { FieldErrors, Identifier } from "./auth-api";

export type IdentifierMode = "username" | "phone_number";

export function normalizedUsername(value: string) {
  return value.trim().toLowerCase();
}
export function normalizedPhone(value: string) {
  const compact = value.trim().replace(/[ ()-]/g, "");
  return /^[6-9][0-9]{9}$/.test(compact) ? `+91${compact}` : compact;
}
export function validateIdentity(mode: IdentifierMode, username: string, phone: string, both = false) {
  const errors: FieldErrors = {};
  const identity: Identifier = {};
  if (mode === "username" || both) {
    const value = normalizedUsername(username);
    if (!/^[a-z0-9][a-z0-9_.-]{2,63}$/.test(value)) errors.username = "Use 3–64 letters, numbers, periods, hyphens or underscores; begin with a letter or number.";
    else identity.username = value;
  }
  if (mode === "phone_number" || both) {
    const value = normalizedPhone(phone);
    if (!/^\+[1-9][0-9]{7,14}$/.test(value)) errors.phone_number = "Use an international number beginning with + and 8–15 digits.";
    else identity.phone_number = value;
  }
  return { identity, errors };
}
export function validateOtp(otp: string) {
  return /^[0-9]{6}$/.test(otp) ? undefined : "Enter exactly six digits.";
}
export function validateName(name: string) {
  return name.trim().length >= 1 && name.trim().length <= 100 && !/[\x00-\x1f\x7f]/.test(name)
    ? undefined : "Enter a display name of 1–100 characters on one line.";
}
export function focusField(field: string) {
  requestAnimationFrame(() => document.getElementById(field)?.focus());
}
