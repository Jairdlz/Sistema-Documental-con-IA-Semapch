import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "../../../../lib/supabase/server";

const recoverySchema = z.object({ email: z.string().trim().email() });

export async function POST(request: Request) {
  const parsed = recoverySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Ingresa un correo válido." }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email);
  if (error) {
    return NextResponse.json({ message: error.message }, { status: error.status ?? 502 });
  }
  return NextResponse.json({ message: "Se envió un correo para restablecer la contraseña." });
}
