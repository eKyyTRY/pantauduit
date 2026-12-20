import { NextResponse } from "next/server";
import { authorizeCron } from "@/lib/cron-auth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(request: Request) {
  const auth = authorizeCron(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({
      ok: true,
      persisted: false,
      note: "Mode lokal: snapshot harian dihitung di browser saat data berubah. Konfigurasikan Supabase untuk snapshot terjadwal.",
    });
  }

  const { error } = await admin.rpc("create_daily_snapshots");
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, persisted: true });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
