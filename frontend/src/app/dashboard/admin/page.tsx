"use client";
import { Users, Database, ShieldCheck, Activity } from "lucide-react";
import DashboardShell from "../../../components/layout/DashboardShell";

export default function AdminPage() {
  const cards = [["Usuarios", "4 activos", Users], ["RDS", "Conectado", Database], ["Auditoría", "Operativa", ShieldCheck], ["API Gemini", "Disponible", Activity]];
  return <DashboardShell title="Administración del sistema" role="ADMIN"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value, Icon]) => <div key={String(label)} className="rounded-xl border bg-white p-5 shadow-sm"><Icon size={22} className="mb-3 text-semapach-water" /><p className="text-sm text-slate-500">{String(label)}</p><b className="mt-1 block text-xl">{String(value)}</b></div>)}</div><div className="mt-6 grid gap-6 xl:grid-cols-2"><section className="rounded-xl border bg-white p-6"><h2 className="font-bold">Usuarios y roles</h2><p className="mt-2 text-sm text-slate-500">Gestión centralizada de cuentas, áreas y permisos RBAC.</p></section><section className="rounded-xl border bg-white p-6"><h2 className="font-bold">Métricas de tesis</h2><p className="mt-2 text-sm text-slate-500">Exportación CSV/Excel de tiempos de proceso y precisión de IA.</p></section></div></DashboardShell>;
}
