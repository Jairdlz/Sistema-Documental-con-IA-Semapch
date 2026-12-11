"use client";

import { Droplets, LogOut, Menu } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

export default function DashboardShell({ title, role, children }: { title: string; role: string; children: ReactNode }) {
  const { usuario, cerrarSesion } = useAuth();
  const router = useRouter();
  function salir() { cerrarSesion(); router.push("/login"); }
  return <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
    <aside className="hidden bg-semapach-navy p-6 text-white lg:block">
      <div className="mb-10 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-lg bg-white text-semapach-navy"><Droplets size={22} /></div><div><b>SEMAPACH</b><p className="text-xs text-sky-200">{role}</p></div></div>
      <nav className="space-y-2 text-sm"><button className="w-full rounded-lg bg-white/10 px-4 py-3 text-left">Dashboard</button><button className="w-full rounded-lg px-4 py-3 text-left text-sky-100">Expedientes</button><button className="w-full rounded-lg px-4 py-3 text-left text-sky-100">Reportes</button></nav>
    </aside>
    <main><header className="flex h-16 items-center justify-between border-b bg-white px-5 lg:px-8"><div className="flex items-center gap-3"><Menu className="lg:hidden" /><h1 className="font-bold text-semapach-navy">{title}</h1></div><div className="flex items-center gap-4 text-sm"><span className="hidden sm:inline">{usuario?.nombres} {usuario?.apellidos}</span><button onClick={salir} className="rounded-lg border p-2" title="Cerrar sesión"><LogOut size={18} /></button></div></header><div className="p-5 lg:p-8">{children}</div></main>
  </div>;
}
