import { timingSafeEqual } from "node:crypto";

/**
 * Bandingkan dua string rahasia tanpa membocorkan panjang/isi lewat timing.
 */
export function safeEqualText(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
