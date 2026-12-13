import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "../../../../lib/supabase/server";

export const dynamic = "force-dynamic";

type RouteContext = { params: { path: string[] } };

async function forward(request: NextRequest, { params }: RouteContext) {
  const backendBase = (process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api").replace(/\/+$/, "");
  const path = params.path.map((segment) => encodeURIComponent(segment)).join("/");
  const target = new URL(`${backendBase}/${path}${request.nextUrl.search}`);
  const supabase = await createServerSupabaseClient();
  const { data: { session } } = await supabase.auth.getSession();
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("cookie");
  headers.delete("content-length");
  if (session?.access_token) headers.set("authorization", `Bearer ${session.access_token}`);
  else headers.delete("authorization");

  const method = request.method.toUpperCase();
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();
  let upstream: Response;
  try {
    upstream = await fetch(target, { method, headers, body, cache: "no-store", redirect: "manual" });
  } catch (error) {
    console.error("No se pudo contactar con el backend SEMAPACH:", error instanceof Error ? error.message : error);
    return NextResponse.json({ message: "No se pudo conectar con el backend. Verifica que esté ejecutándose." }, { status: 502 });
  }

  const responseHeaders = new Headers();
  for (const header of ["content-type", "content-disposition", "cache-control"]) {
    const value = upstream.headers.get(header);
    if (value) responseHeaders.set(header, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export const GET = forward;
export const HEAD = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
