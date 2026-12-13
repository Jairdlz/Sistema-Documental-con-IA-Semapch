"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../../context/AuthContext";
import type { RolUsuario } from "../../types";

const dashboardPorRol: Record<RolUsuario, string> = {
  ADMIN: "/dashboard/admin",
  MESA_PARTES: "/dashboard/mesa-partes",
  AREA_TECNICA: "/dashboard/area-tecnica",
  GERENCIA: "/dashboard/gerencia",
};

export default function DashboardPage() {
  const router = useRouter();
  const { usuario, cargando } = useAuth();

  useEffect(() => {
    if (cargando) return;
    router.replace(usuario ? dashboardPorRol[usuario.rol] : "/login");
  }, [cargando, router, usuario]);

  return <main className="grid min-h-screen place-items-center text-slate-600">Cargando panel...</main>;
}
