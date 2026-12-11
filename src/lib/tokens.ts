import { randomBytes } from "crypto";

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** Cryptographically-random URL-safe token. */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}

export function expiresIn(ms: number): Date {
  return new Date(Date.now() + ms);
}

export function isExpired(when: Date | string): boolean {
  return new Date(when).getTime() < Date.now();
}
