import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../../../lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) {
    return NextResponse.json({ message: "No se pudo leer la sesión de Supabase." }, { status: 503 });
  }
  if (!session) return NextResponse.json({ usuario: null });

  const backendBase = (process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api").replace(/\/+$/, "");
  let response: Response;
  try {
    response = await fetch(`${backendBase}/auth/me`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
  } catch (cause) {
    console.error("No se pudo consultar el perfil en el backend:", cause instanceof Error ? cause.message : cause);
    return NextResponse.json({ message: "No se pudo conectar con el backend." }, { status: 502 });
  }

  const body = await response.json() as { usuario?: unknown; message?: string };
  if (response.status === 401) {
    await supabase.auth.signOut();
    return NextResponse.json({ usuario: null });
  }
  if (!response.ok) {
    return NextResponse.json({ message: body.message ?? "No se pudo cargar el perfil." }, { status: response.status });
  }
  return NextResponse.json(body);
}
