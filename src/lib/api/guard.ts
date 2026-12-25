import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export interface RouteUser {
  id: string;
  email: string;
}

export type RouteAuth =
  | { ok: true; local: boolean; user: RouteUser | null; supabase: SupabaseClient | null }
  | { ok: false; response: NextResponse };

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/**
 * Wajibkan sesi login pada route handler saat Supabase aktif.
 * Mode lokal (tanpa kredensial Supabase) tetap diizinkan tanpa sesi.
 */
export async function requireRouteAuth(): Promise<RouteAuth> {
  if (!isSupabaseConfigured()) {
    return { ok: true, local: true, user: null, supabase: null };
  }
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Layanan autentikasi belum siap. Coba lagi beberapa saat." },
        { status: 503 },
      ),
    };
  }
  try {
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    const claims = claimsData?.claims;
    if (!claimsError && typeof claims?.sub === "string" && claims.sub) {
      return {
        ok: true,
        local: false,
        user: {
          id: claims.sub,
          email: typeof claims.email === "string" ? claims.email : "",
        },
        supabase,
      };
    }
    const { data, error } = await supabase.auth.getUser();
    if (!error && data.user) {
      return {
        ok: true,
        local: false,
        user: { id: data.user.id, email: data.user.email ?? "" },
        supabase,
      };
    }
  } catch {
    // Jatuh ke respons 401 di bawah.
  }
  return {
    ok: false,
    response: NextResponse.json(
      { error: "Sesi Anda sudah berakhir. Silakan masuk kembali." },
      { status: 401 },
    ),
  };
}

export function requestIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim();
  return ip || "local";
}

export function routeClientKey(auth: Extract<RouteAuth, { ok: true }>, request: Request): string {
  if (auth.user) return `user:${auth.user.id}`;
  return `ip:${requestIp(request)}`;
}

export type JsonBodyResult<T> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse };

function tooLarge(maxBytes: number): JsonBodyResult<never> {
  const mb = Math.max(1, Math.round(maxBytes / (1024 * 1024)));
  return {
    ok: false,
    response: NextResponse.json(
      { error: `Ukuran data terlalu besar. Maksimal ${mb} MB.` },
      { status: 413 },
    ),
  };
}

export async function readJsonLimited<T>(request: Request, maxBytes: number): Promise<JsonBodyResult<T>> {
  const headerLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(headerLength) && headerLength > maxBytes) {
    return tooLarge(maxBytes);
  }
  if (!request.body) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 }),
    };
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return tooLarge(maxBytes);
      }
      chunks.push(value);
    }
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 }),
    };
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(combined)) as T;
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 }),
    };
  }
}
