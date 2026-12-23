export const MIN_PASSWORD = 8;

const COMMON = ["password", "passw0rd", "qwerty", "iloveyou", "welcome", "fluffcy", "letmein", "abc123", "admin"];
const RUNS = ["01234567890123456789", "98765432109876543210", "abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm"];

/** Passwords anyone would guess first: one repeated character, 12345678, qwertyuiop, password1… */
export function isGuessable(password: string): boolean {
  const p = password.toLowerCase();
  if (/^(.)\1*$/.test(p) || RUNS.some((r) => r.includes(p))) return true;
  return COMMON.some((w) => p.startsWith(w) && /^[\d!.?*]*$/.test(p.slice(w.length)));
}
