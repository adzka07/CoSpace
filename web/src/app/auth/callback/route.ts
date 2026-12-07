import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : "/";

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=oauth_failed`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=oauth_failed`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("login_type, verification_status")
    .eq("id", data.user.id)
    .single();

  if (profile?.login_type === "owner") {
    const ownerDest =
      profile.verification_status === "terverifikasi"
        ? "/owner/dashboard"
        : "/owner/verification";
    return NextResponse.redirect(`${origin}${ownerDest}`);
  }

  return NextResponse.redirect(`${origin}${safeNext}`);
}
