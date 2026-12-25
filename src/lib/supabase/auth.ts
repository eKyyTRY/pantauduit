import type { User } from "@supabase/supabase-js";

export interface AuthSessionLike {
  name: string;
  email: string;
}

const GENERIC_AUTH_ERROR = "Terjadi kendala autentikasi. Coba lagi.";

export function mapAuthError(error: unknown): string {
  const err = (error ?? {}) as { code?: string; message?: string };
  const code = err.code ?? "";
  const message = (err.message ?? "").toLowerCase();

  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "Email atau kata sandi salah.";
  }
  if (code === "captcha_failed" || message.includes("captcha")) {
    return "Verifikasi keamanan gagal atau kedaluwarsa. Ulangi verifikasi lalu coba lagi.";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Email belum dikonfirmasi. Buka tautan konfirmasi di kotak masuk email Anda.";
  }
  if (code === "user_already_exists" || code === "email_exists" || message.includes("already registered")) {
    return "Pendaftaran tidak dapat diproses. Jika email sudah terdaftar, silakan masuk atau atur ulang kata sandi.";
  }
  if (code === "weak_password" || message.includes("password should be")) {
    return "Kata sandi terlalu lemah. Gunakan minimal 8 karakter dengan huruf dan angka.";
  }
  if (code === "same_password" || message.includes("should be different from the old password")) {
    return "Kata sandi baru harus berbeda dari kata sandi sebelumnya.";
  }
  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    message.includes("rate limit") ||
    message.includes("too many")
  ) {
    return "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.";
  }
  if (
    code === "otp_expired" ||
    code === "flow_state_expired" ||
    code === "flow_state_not_found" ||
    message.includes("expired") ||
    message.includes("invalid token")
  ) {
    return "Tautan sudah kedaluwarsa atau tidak valid. Minta tautan baru.";
  }
  if (message.includes("auth session missing") || code === "session_not_found") {
    return "Sesi Anda sudah berakhir. Silakan masuk kembali.";
  }
  if (message.includes("failed to fetch") || message.includes("network")) {
    return "Tidak dapat terhubung ke layanan autentikasi. Periksa koneksi internet Anda.";
  }
  return GENERIC_AUTH_ERROR;
}

export function sessionFromUser(user: User | null | undefined): AuthSessionLike | null {
  if (!user) return null;
  const email = user.email ?? "";
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    typeof metadata.full_name === "string"
      ? metadata.full_name.trim()
      : typeof metadata.name === "string"
        ? metadata.name.trim()
        : "";
  const name = fullName || (email ? email.split("@")[0] : "Pengguna");
  return { name, email };
}

const SAFE_NEXT_BASE = "http://internal.invalid";
const UNSAFE_NEXT_CHARS = /[\\\u0000-\u001f\u007f]|%5c/i;
const ALLOWED_NEXT_PREFIXES = [
  "/dashboard",
  "/transactions",
  "/statistics",
  "/wallets",
  "/assets",
  "/investments",
  "/saving-goals",
  "/shared",
  "/join",
  "/assistant",
  "/reports",
  "/settings",
  "/checkout",
  "/onboarding",
  "/reset-password",
  "/verify-email",
];

function isAllowedNextPath(pathname: string): boolean {
  return ALLOWED_NEXT_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function safeNextPath(next: string | null | undefined): string | null {
  if (!next) return null;
  if (next.length > 2048) return null;
  if (UNSAFE_NEXT_CHARS.test(next)) return null;
  if (!next.startsWith("/") || next.startsWith("//")) return null;
  try {
    const url = new URL(next, SAFE_NEXT_BASE);
    if (url.origin !== SAFE_NEXT_BASE) return null;
    const normalized = `${url.pathname}${url.search}${url.hash}`;
    if (!normalized.startsWith("/") || normalized.startsWith("//")) return null;
    if (UNSAFE_NEXT_CHARS.test(normalized)) return null;
    if (!isAllowedNextPath(url.pathname)) return null;
    return normalized;
  } catch {
    return null;
  }
}

export function needsEmailVerification(
  authMode: "local" | "supabase",
  emailVerifiedAt: string | null | undefined,
): boolean {
  return authMode === "supabase" && emailVerifiedAt == null;
}

const HOST_PATTERN = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

export function requestOrigin(request: Request): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL ?? process.env.APP_URL ?? "").trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Abaikan nilai env yang tidak valid dan lanjut ke header permintaan.
    }
  }
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim();
  if (!host || !HOST_PATTERN.test(host)) return new URL(request.url).origin;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto === "http" || forwardedProto === "https" ? forwardedProto : "https";
  return `${proto}://${host}`;
}

export function authCallbackUrl(nextPath?: string): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim().replace(/\/+$/, "");
  const origin = configured || window.location.origin;
  if (!nextPath) return `${origin}/auth/callback`;
  return `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
}
