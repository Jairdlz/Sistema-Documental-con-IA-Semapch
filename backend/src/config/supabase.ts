import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

function validarClaveAdminSupabase(key: string, projectUrl: string) {
  const parts = key.split(".");
  if (parts.length !== 3) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY debe ser el JWT service_role heredado de Supabase; no uses anon, sb_publishable_ ni sb_secret_.");
  }

  try {
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const paddedPayload = payload.padEnd(Math.ceil(payload.length / 4) * 4, "=");
    const claims = JSON.parse(Buffer.from(paddedPayload, "base64").toString("utf8")) as { role?: string; ref?: string };
    const projectRef = new URL(projectUrl).hostname.split(".")[0];
    if (claims.role !== "service_role") {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY debe ser la clave JWT con rol service_role de Supabase.");
    }
    if (claims.ref && claims.ref !== projectRef) {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY y SUPABASE_URL pertenecen a proyectos Supabase distintos.");
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("SUPABASE_SERVICE_ROLE_KEY")) throw error;
    throw new Error("SUPABASE_SERVICE_ROLE_KEY no contiene un JWT service_role válido.");
  }
}

validarClaveAdminSupabase(env.SUPABASE_SERVICE_ROLE_KEY, env.SUPABASE_URL);

export const supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
