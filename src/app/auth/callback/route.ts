import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { requestOrigin, safeNextPath } from "@/lib/supabase/auth";

export const dynamic = "force-dynamic";

const EMAIL_OTP_TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = requestOrigin(request);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const typeParam = url.searchParams.get("type");
  const nextParam = safeNextPath(url.searchParams.get("next"));
  const hasRecoveryCookie = (request.headers.get("cookie") ?? "")
    .split(";")
    .some((part) => part.trim() === "pd_recovery=1");

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return clearRecoveryCookie(NextResponse.redirect(new URL("/login", origin)));
  }

  const defaultNext = typeParam === "recovery" || hasRecoveryCookie ? "/reset-password" : "/dashboard";
  const safeNext = nextParam ?? defaultNext;
  const isRecovery = typeParam === "recovery" || hasRecoveryCookie || safeNext.startsWith("/reset-password");
  const errorRedirect = () =>
    clearRecoveryCookie(
      NextResponse.redirect(new URL(isRecovery ? "/forgot-password?error=expired" : "/login?error=auth", origin)),
    );

  if (url.searchParams.get("error") || url.searchParams.get("error_code")) {
    return errorRedirect();
  }

  let verified = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    verified = !error;
  } else if (tokenHash && typeParam && (EMAIL_OTP_TYPES as string[]).includes(typeParam)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: typeParam as EmailOtpType,
    });
    verified = !error;
  }

  if (verified) {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    let destination = safeNext;
    if (userId && !isRecovery) {
      const admin = getSupabaseAdminClient();
      const client = admin ?? supabase;
      await client
        .from("profiles")
        .update({ email_verified_at: new Date().toISOString() })
        .eq("id", userId);
      const { data: profile } = await client
        .from("profiles")
        .select("onboarding_completed_at")
        .eq("id", userId)
        .maybeSingle();
      const onboardingDone = Boolean(profile?.onboarding_completed_at);
      if (!onboardingDone && !safeNext.startsWith("/onboarding")) {
        destination =
          safeNext && safeNext !== "/dashboard"
            ? `/onboarding?next=${encodeURIComponent(safeNext)}`
            : "/onboarding";
      }
    }
    return clearRecoveryCookie(NextResponse.redirect(new URL(destination, origin)));
  }
  return errorRedirect();
}

function clearRecoveryCookie(response: NextResponse): NextResponse {
  response.cookies.set("pd_recovery", "", { path: "/", maxAge: 0 });
  return response;
}
