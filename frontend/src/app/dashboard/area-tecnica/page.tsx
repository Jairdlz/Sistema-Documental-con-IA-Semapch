"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import axios from "axios";
import { AlertTriangle, ClipboardCheck, Clock3, FileText, RefreshCw } from "lucide-react";
import DashboardShell from "../../../components/layout/DashboardShell";
import { api } from "../../../services/api";
import VisorDocumento from "../../../components/expedientes/VisorDocumento";

interface Expediente {
  id: string;
  codigoExpediente: string;
  solicitanteNombre: string;
  asunto: string;
  estado: string;
  fechaIngreso: string;
  plazoTupa: {
    fechaVencimiento: string | null;
    diasHabilesRestantes: number | null;
    semaforo: "VERDE" | "AMBAR" | "ROJO" | "CERRADO" | "SIN_PLAZO";
  };
  analisisIA: {
    requisitosFaltantes: string[];
    categoriaFinal: { nombre: string; plazoDiasHabiles: number } | null;
    categoriaSugerida: { nombre: string; plazoDiasHabiles: number } | null;
  } | null;
}

function errorText(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message ?? error.message : error instanceof Error ? error.message : "Error inesperado.";
}

export default function AreaTecnicaPage() {
  const [items, setItems] = useState<Expediente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState("");
  const [error, setError] = useState("");
  const [comentarios, setComentarios] = useState<Record<string, string>>({});
  const [informes, setInformes] = useState<Record<string, File | undefined>>({});

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const { data } = await api.get<{ items: Expediente[] }>("/expedientes", { params: { page: 1, limit: 100 } });
      setItems(data.items.filter((item) => ["DERIVADO", "EN_INSPECCION"].includes(item.estado)));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  async function actualizarEstado(id: string, estado: "EN_INSPECCION" | "PENDIENTE_APROBACION", event?: FormEvent) {
    event?.preventDefault();
    setProcesando(id);
    setError("");
    const body = new FormData();
    body.append("estado", estado);
    body.append("comentario", comentarios[id] ?? "");
    if (informes[id]) body.append("informe", informes[id]!);
    try {
      await api.post(`/expedientes/${id}/atender`, body);
      setComentarios((previous) => ({ ...previous, [id]: "" }));
      setInformes((previous) => ({ ...previous, [id]: undefined }));
      await cargar();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setProcesando("");
    }
  }

  const vencidos = items.filter((item) => item.plazoTupa.semaforo === "ROJO").length;
  const inspeccion = items.filter((item) => item.estado === "EN_INSPECCION").length;

  return <DashboardShell title="Área Técnica" role="AREA_TECNICA">
    <div className="mb-6 grid gap-4 sm:grid-cols-3">
      {[[Clock3, "En bandeja", items.length], [AlertTriangle, "Fuera de plazo TUPA", vencidos], [ClipboardCheck, "En inspección", inspeccion]].map(([Icon, label, value]) => {
        const CardIcon = Icon as typeof Clock3;
        return <div key={String(label)} className="rounded-xl border bg-white p-5"><CardIcon className="mb-3 text-sky-600" /><p className="text-sm text-slate-500">{String(label)}</p><b className="text-3xl">{value as number}</b></div>;
      })}
    </div>
    <section className="rounded-xl border bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-bold">Bandeja derivada</h2><p className="text-sm text-slate-500">Actualiza el estado y registra informe técnico antes del cierre.</p></div><button onClick={() => void cargar()} disabled={cargando} className="rounded-lg border p-2" aria-label="Actualizar"><RefreshCw size={17} className={cargando ? "animate-spin" : ""} /></button></div>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {cargando ? <p className="text-sm text-slate-500">Cargando expedientes...</p> : items.length === 0 ? <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">No hay expedientes asignados a tu área.</p> : <div className="space-y-4">
        {items.map((item) => <article key={item.id} className="rounded-xl border p-4">
          <div className="flex flex-wrap justify-between gap-2"><div><b>{item.codigoExpediente} · {item.solicitanteNombre}</b><p className="text-sm">{item.asunto}</p><p className="mt-1 text-xs text-slate-500">Ingreso {new Date(item.fechaIngreso).toLocaleDateString("es-PE")} · {item.analisisIA?.categoriaFinal?.nombre ?? item.analisisIA?.categoriaSugerida?.nombre ?? "Sin categoría"}</p></div><div className="flex flex-wrap gap-2"><span className="h-fit rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800">{item.estado}</span><span className={`h-fit rounded-full px-3 py-1 text-xs font-semibold ${item.plazoTupa.semaforo === "ROJO" ? "bg-red-100 text-red-800" : item.plazoTupa.semaforo === "AMBAR" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>{item.plazoTupa.semaforo === "ROJO" ? `Vencido ${Math.abs(item.plazoTupa.diasHabilesRestantes ?? 0)} días hábiles` : item.plazoTupa.semaforo === "AMBAR" ? `Vence en ${item.plazoTupa.diasHabilesRestantes} días hábiles` : `Plazo: ${item.plazoTupa.diasHabilesRestantes} días hábiles`}</span></div></div>
          {item.analisisIA?.requisitosFaltantes.length ? <p className="mt-2 text-sm text-amber-700">Revisar requisitos: {item.analisisIA.requisitosFaltantes.join(", ")}</p> : null}
          <VisorDocumento expedienteId={item.id} />
          <form onSubmit={(event) => void actualizarEstado(item.id, "PENDIENTE_APROBACION", event)} className="mt-4 grid gap-3 border-t pt-4 md:grid-cols-[1fr_auto]">
            <div className="space-y-2">
              <label className="block text-sm font-medium">Informe de Inspección Técnica de Campo
                <textarea required minLength={5} maxLength={5000} value={comentarios[item.id] ?? ""} onChange={(event) => setComentarios((previous) => ({ ...previous, [item.id]: event.target.value }))} rows={2} className="mt-1 w-full rounded-lg border p-2.5" />
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-600"><FileText size={16} />Adjuntar informe (opcional)
                <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setInformes((previous) => ({ ...previous, [item.id]: event.target.files?.[0] }))} />
              </label>
            </div>
            <div className="flex items-center gap-2 md:flex-col md:items-stretch">
              {item.estado === "DERIVADO" && <button type="button" disabled={Boolean(procesando)} onClick={() => void actualizarEstado(item.id, "EN_INSPECCION")} className="rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50">{procesando === item.id ? "Guardando..." : "Iniciar inspección"}</button>}
              <button type="submit" disabled={Boolean(procesando)} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{procesando === item.id ? "Guardando..." : "Enviar a Gerencia para aprobación"}</button>
            </div>
          </form>
        </article>)}
      </div>}
    </section>
  </DashboardShell>;
}
