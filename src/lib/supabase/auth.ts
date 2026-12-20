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
  if (
    code === "provider_disabled" ||
    message.includes("provider is not enabled") ||
    message.includes("unsupported provider")
  ) {
    return "Masuk dengan Google belum diaktifkan. Gunakan email dan kata sandi.";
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

export function safeNextPath(next: string | null | undefined): string | null {
  if (!next) return null;
  if (!next.startsWith("/") || next.startsWith("//")) return null;
  return next;
}

export function authCallbackUrl(nextPath: string): string {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
}
