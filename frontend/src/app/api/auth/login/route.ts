import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "../../../../lib/supabase/server";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Ingresa un correo y contraseña válidos." }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.session) {
    return NextResponse.json(
      { message: error?.message ?? "No se pudo iniciar sesión." },
      { status: error?.status && error.status >= 400 ? error.status : 401 },
    );
  }

  return NextResponse.json({ authenticated: true });
}
