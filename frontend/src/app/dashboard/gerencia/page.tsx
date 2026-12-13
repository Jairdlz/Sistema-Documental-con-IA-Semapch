"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, MessageCircle, RefreshCw, Send } from "lucide-react";
import DashboardShell from "../../../components/layout/DashboardShell";
import { api } from "../../../services/api";
import BandejaAprobacionGerencia from "../../../components/expedientes/BandejaAprobacionGerencia";

interface DashboardMetrics {
  total: number;
  atendidos: number;
  enProceso: number;
  vencidos: number;
  tasaSinCorreccionIA: number;
  totalAnalisisIA: number;
  promedioDuracionSegundos: number;
  medianaDuracionSegundos: number;
  estados: Array<{ estado: string; cantidad: number }>;
  porCategoria: Array<{ nombre: string; cantidad: number }>;
  porArea: Array<{ nombre: string; cantidad: number }>;
  porMes: Array<{ mes: string; cantidad: number }>;
}

function messageOf(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message ?? error.message : error instanceof Error ? error.message : "Error inesperado.";
}

function durationLabel(seconds: number) {
  if (!seconds) return "Sin datos";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  return `${days} d ${hours} h`;
}

export default function GerenciaPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [filtros, setFiltros] = useState({ desde: "", hasta: "" });
  const [pregunta, setPregunta] = useState("");
  const [respuesta, setRespuesta] = useState("");
  const [cargando, setCargando] = useState(false);
  const [preguntando, setPreguntando] = useState(false);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const params = Object.fromEntries(Object.entries(filtros).filter(([, value]) => value));
      const { data } = await api.get<DashboardMetrics>("/reportes/dashboard", { params });
      setMetrics(data);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setCargando(false);
    }
  }, [filtros]);

  useEffect(() => { void cargar(); }, [cargar]);

  async function descargar(formato: "excel" | "pdf" | "spss.csv") {
    setError("");
    try {
      const params = Object.fromEntries(Object.entries(filtros).filter(([, value]) => value));
      const { data } = await api.get(`/reportes/${formato}`, { params, responseType: "blob" });
      const url = URL.createObjectURL(new Blob([data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `semapach-${formato === "spss.csv" ? "spss.csv" : `reporte.${formato === "excel" ? "xlsx" : "pdf"}`}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  async function consultar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPreguntando(true);
    setError("");
    try {
      const { data } = await api.post<{ respuesta: string }>("/ia/asistente-consulta", { pregunta });
      setRespuesta(data.respuesta);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setPreguntando(false);
    }
  }

  const resumen = metrics ? [
    ["Expedientes", metrics.total],
    ["En proceso", metrics.enProceso],
    ["Atendidos", metrics.atendidos],
    ["Fuera de plazo", metrics.vencidos],
    ["Sin corrección IA", `${metrics.tasaSinCorreccionIA.toFixed(1)}%`],
    ["Duración promedio", durationLabel(metrics.promedioDuracionSegundos)],
    ["Duración mediana", durationLabel(metrics.medianaDuracionSegundos)],
    ["Análisis IA", metrics.totalAnalisisIA],
  ] : [];

  return <DashboardShell title="Gerencia" role="GERENCIA">
    <BandejaAprobacionGerencia />
    <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
      <label className="text-sm font-medium">Desde<input type="date" value={filtros.desde} onChange={(event) => setFiltros({ ...filtros, desde: event.target.value })} className="mt-1 block rounded-lg border p-2" /></label>
      <label className="text-sm font-medium">Hasta<input type="date" value={filtros.hasta} onChange={(event) => setFiltros({ ...filtros, hasta: event.target.value })} className="mt-1 block rounded-lg border p-2" /></label>
      <button onClick={() => void cargar()} disabled={cargando} className="inline-flex items-center gap-2 rounded-lg bg-semapach-navy px-4 py-2.5 text-sm font-semibold text-white"><RefreshCw size={16} className={cargando ? "animate-spin" : ""} />Actualizar</button>
    </div>
    {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {cargando && !metrics ? <p className="rounded-xl border bg-white p-6 text-sm text-slate-500">Cargando indicadores...</p> : <>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {resumen.map(([label, value]) => <div key={String(label)} className="rounded-xl border bg-white p-5"><p className="text-sm text-slate-500">{String(label)}</p><b className="text-2xl">{String(value)}</b></div>)}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-xl border bg-white p-5"><h2 className="mb-4 font-bold">Expedientes por estado</h2><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={metrics?.estados ?? []}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="estado" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="cantidad" fill="#0284C7" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
        <section className="rounded-xl border bg-white p-5"><h2 className="mb-4 font-bold">Distribución por área</h2><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={metrics?.porArea ?? []}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="nombre" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="cantidad" fill="#059669" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
        <section className="rounded-xl border bg-white p-5"><h2 className="mb-4 font-bold">Categorías TUPA</h2><div className="space-y-2">{(metrics?.porCategoria ?? []).map((item) => <div key={item.nombre} className="flex justify-between rounded-lg bg-slate-50 p-3 text-sm"><span>{item.nombre}</span><b>{item.cantidad}</b></div>)}</div></section>
        <section className="rounded-xl border bg-white p-5"><h2 className="mb-4 font-bold">Reportes y datos de tesis</h2><div className="grid gap-2 sm:grid-cols-3">
          <button onClick={() => void descargar("excel")} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 py-3 text-sm font-semibold text-white"><Download size={17} />Excel</button>
          <button onClick={() => void descargar("pdf")} className="inline-flex items-center justify-center gap-2 rounded-lg bg-semapach-navy px-3 py-3 text-sm font-semibold text-white"><Download size={17} />PDF</button>
          <button onClick={() => void descargar("spss.csv")} className="inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-semibold"><Download size={17} />CSV SPSS</button>
        </div></section>
      </div>
      <section className="mt-6 rounded-xl border bg-white p-5">
        <div className="mb-3 flex items-center gap-2"><MessageCircle className="text-sky-700" /><div><h2 className="font-bold">Asistente de consultas</h2><p className="text-sm text-slate-500">Responde con los indicadores y expedientes del sistema; no sustituye la revisión oficial.</p></div></div>
        <form onSubmit={consultar} className="flex flex-col gap-2 sm:flex-row">
          <input required minLength={3} maxLength={1000} value={pregunta} onChange={(event) => setPregunta(event.target.value)} placeholder="Ej.: ¿Cuántos expedientes están vencidos?" className="min-w-0 flex-1 rounded-lg border p-3" />
          <button disabled={preguntando} className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-700 px-4 py-3 font-semibold text-white"><Send size={16} />{preguntando ? "Consultando..." : "Consultar"}</button>
        </form>
        {respuesta && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-6">{respuesta}</p>}
      </section>
    </>}
  </DashboardShell>;
}
