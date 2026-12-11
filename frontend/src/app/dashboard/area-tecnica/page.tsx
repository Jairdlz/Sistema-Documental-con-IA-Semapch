"use client";
import { AlertTriangle, ClipboardCheck, Clock3 } from "lucide-react";
import DashboardShell from "../../../components/layout/DashboardShell";

export default function AreaTecnicaPage() {
  const estado: [string, string, typeof Clock3][] = [["En inspección", "6", Clock3], ["Vencidos", "2", AlertTriangle], ["Atendidos", "18", ClipboardCheck]];
  return <DashboardShell title="Área Técnica" role="ÁREA TÉCNICA"><div className="grid gap-4 sm:grid-cols-3">{estado.map(([label, value, Icon]) => <div key={label} className="rounded-xl border bg-white p-5"><Icon className="mb-3 text-semapach-water" /><p className="text-sm text-slate-500">{label}</p><b className="text-3xl">{value}</b></div>)}</div><section className="mt-6 rounded-xl border bg-white p-6"><h2 className="font-bold">Bandeja derivada</h2><div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Los expedientes asignados aparecerán aquí con semáforo de plazo TUPA y trazabilidad completa.</div></section></DashboardShell>;
}
