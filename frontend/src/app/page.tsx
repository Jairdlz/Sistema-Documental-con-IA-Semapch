"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";

export default function HomePage() {
  const router = useRouter();
  const { usuario, cargando } = useAuth();

  useEffect(() => {
    if (!cargando) router.replace(usuario ? "/dashboard" : "/login");
  }, [cargando, router, usuario]);

  return <main className="grid min-h-screen place-items-center text-slate-600">Cargando sesión...</main>;
}
