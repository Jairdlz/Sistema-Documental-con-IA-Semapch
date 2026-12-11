"use client";
import { Upload, ScanSearch, FileCheck2 } from "lucide-react";
import DashboardShell from "../../../components/layout/DashboardShell";

export default function MesaPartesPage() {
  return <DashboardShell title="Mesa de Partes" role="MESA_PARTES"><div className="grid gap-4 md:grid-cols-3"><button className="rounded-xl border bg-white p-5 text-left shadow-sm"><Upload className="text-semapach-water" /><b className="mt-3 block">Registrar expediente</b></button><button className="rounded-xl border bg-white p-5 text-left shadow-sm"><ScanSearch className="text-semapach-water" /><b className="mt-3 block">Analizar con IA</b></button><button className="rounded-xl border bg-white p-5 text-left shadow-sm"><FileCheck2 className="text-semapach-water" /><b className="mt-3 block">Revisar y derivar</b></button></div><section className="mt-6 rounded-xl border bg-white p-6"><h2 className="font-bold">Recepción y clasificación humana</h2><p className="mt-3 text-sm text-slate-500">Cargue el documento PDF o imagen, revise la extracción Gemini y confirme o corrija la categoría antes de derivar.</p></section></DashboardShell>;
}
