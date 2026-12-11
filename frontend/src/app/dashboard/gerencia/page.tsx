"use client";
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download } from "lucide-react";
import DashboardShell from "../../../components/layout/DashboardShell";
import { api } from "../../../services/api";

const datos = [{ name: "Recibidos", valor: 42 }, { name: "Proceso", valor: 28 }, { name: "Atendidos", valor: 36 }, { name: "Vencidos", valor: 4 }];

export default function GerenciaPage() {
  async function descargar(formato: "excel" | "pdf") {
    const { data } = await api.get(`/reportes/${formato}`, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([data]));
    const a = document.createElement("a"); a.href = url; a.download = `reporte-semapach.${formato === "excel" ? "xlsx" : "pdf"}`; a.click(); URL.revokeObjectURL(url);
  }
  return <DashboardShell title="Gerencia" role="GERENCIA"><div className="mb-6 grid gap-4 sm:grid-cols-4">{[["Expedientes", "42"], ["En proceso", "28"], ["Atendidos", "36"], ["Precisión IA", "94%"]].map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-5"><p className="text-sm text-slate-500">{label}</p><b className="text-2xl">{value}</b></div>)}</div><div className="grid gap-6 xl:grid-cols-[2fr_1fr]"><section className="rounded-xl border bg-white p-6"><h2 className="mb-4 font-bold">Estado de trámites</h2><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={datos}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis /><Tooltip /><Bar dataKey="valor" fill="#0284C7" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section><section className="rounded-xl border bg-white p-6"><h2 className="font-bold">Reportes gerenciales</h2><button onClick={() => descargar("excel")} className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white"><Download size={18} /> Exportar Excel</button><button onClick={() => descargar("pdf")} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-semapach-navy px-4 py-3 text-sm font-semibold text-white"><Download size={18} /> Exportar PDF</button></section></div></DashboardShell>;
}
