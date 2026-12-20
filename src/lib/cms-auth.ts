import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type CmsAuthState = {
  authenticated: boolean;
  authorized: boolean;
  verificationFailed: boolean;
};

export async function getCmsAuthState(): Promise<CmsAuthState> {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) {
    return {
      authenticated: false,
      authorized: false,
      verificationFailed: false,
    };
  }

  const { data: allowed, error: permissionError } = await supabase.rpc(
    "cms_admin_can_manage_content",
  );

  return {
    authenticated: true,
    authorized: !permissionError && allowed === true,
    verificationFailed: Boolean(permissionError),
  };
}

export async function requireCmsApiAccess(): Promise<NextResponse | null> {
  const state = await getCmsAuthState();

  if (!state.authenticated) {
    return NextResponse.json(
      { error: "Sesi login diperlukan untuk mengakses CMS." },
      { status: 401 },
    );
  }

  if (state.verificationFailed) {
    return NextResponse.json(
      { error: "Hak akses Administrator System belum dapat diverifikasi." },
      { status: 503 },
    );
  }

  if (!state.authorized) {
    return NextResponse.json(
      { error: "Akses CMS hanya tersedia untuk Administrator System." },
      { status: 403 },
    );
  }

  return null;
}
