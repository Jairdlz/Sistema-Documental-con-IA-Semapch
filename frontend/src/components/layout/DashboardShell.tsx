"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Droplets, LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useAuth } from "../../context/AuthContext";

const routeByRole: Record<string, string> = {
  ADMIN: "/dashboard/admin",
  MESA_PARTES: "/dashboard/mesa-partes",
  AREA_TECNICA: "/dashboard/area-tecnica",
  GERENCIA: "/dashboard/gerencia",
};

const roleLabel: Record<string, string> = {
  ADMIN: "Administración",
  MESA_PARTES: "Mesa de Partes",
  AREA_TECNICA: "Área Técnica",
  GERENCIA: "Gerencia",
};

export default function DashboardShell({ title, role, children }: { title: string; role: string; children: ReactNode }) {
  const { usuario, cerrarSesion } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuAbierto, setMenuAbierto] = useState(false);

  async function salir() {
    try {
      await cerrarSesion();
      router.replace("/login");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cerrar la sesión.");
    }
  }

  const destino = routeByRole[role] ?? "/dashboard";
  const sidebar = <aside className="flex h-full flex-col bg-gradient-to-b from-[#06243B] via-[#0B3B60] to-[#0B4E78] p-5 text-white lg:p-6">
    <div className="mb-9 flex items-center gap-3">
      <div className="grid h-11 w-11 place-items-center rounded-xl border border-white/20 bg-white/10 shadow-lg"><Droplets size={23} /></div>
      <div><b className="tracking-wide">SEMAPACH</b><p className="text-xs text-sky-200">Sistema documentario</p></div>
      <button type="button" onClick={() => setMenuAbierto(false)} className="ml-auto rounded-lg p-2 text-sky-100 hover:bg-white/10 lg:hidden" aria-label="Cerrar menú"><X size={20} /></button>
    </div>

    <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300">Espacio de trabajo</p>
    <nav aria-label="Navegación principal">
      <button type="button" onClick={() => { router.push(destino); setMenuAbierto(false); }} className={`relative flex w-full items-center gap-3 overflow-hidden rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${pathname === destino ? "bg-white/15 text-white" : "text-sky-100 hover:bg-white/10"}`}>
        {pathname === destino && <motion.span layoutId="sidebar-active" className="absolute inset-y-2 left-0 w-1 rounded-full bg-sky-300" />}
        <LayoutDashboard size={18} /><span>Panel principal</span>
      </button>
    </nav>

    <div className="mt-auto rounded-2xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs text-sky-200">Sesión institucional</p>
      <p className="mt-1 truncate text-sm font-semibold">{usuario?.nombres} {usuario?.apellidos}</p>
      <p className="mt-1 text-xs text-sky-300">{roleLabel[role] ?? role}</p>
    </div>
  </aside>;

  return <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
    <div className="hidden lg:block">{sidebar}</div>
    <AnimatePresence>
      {menuAbierto && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden" onMouseDown={(event) => { if (event.target === event.currentTarget) setMenuAbierto(false); }}>
        <motion.div initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: "tween", duration: 0.2 }} className="h-full w-[min(85vw,300px)] shadow-2xl">{sidebar}</motion.div>
      </motion.div>}
    </AnimatePresence>
    <main className="min-w-0">
      <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={() => setMenuAbierto(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Abrir menú"><Menu size={21} /></button>
          <div className="min-w-0">
            <p className="hidden text-xs font-medium text-slate-400 sm:block">SEMAPACH <span className="mx-1">/</span> {roleLabel[role] ?? role}</p>
            <h1 className="truncate text-base font-bold text-semapach-navy sm:mt-0.5 sm:text-lg">{title}</h1>
          </div>
        </div>
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="hidden text-right sm:block"><p className="text-sm font-semibold text-slate-700">{usuario?.nombres} {usuario?.apellidos}</p><p className="text-xs text-slate-500">{usuario?.email}</p></div>
          <div className="grid h-9 w-9 place-items-center rounded-full bg-sky-100 text-sm font-bold text-sky-800" aria-label={roleLabel[role] ?? role}>{usuario?.nombres?.[0] ?? "U"}{usuario?.apellidos?.[0] ?? ""}</div>
          <button type="button" onClick={() => void salir()} className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700" title="Cerrar sesión" aria-label="Cerrar sesión"><LogOut size={18} /></button>
        </div>
      </header>
      <div className="p-4 sm:p-6 lg:p-8">{children}</div>
    </main>
  </div>;
}
