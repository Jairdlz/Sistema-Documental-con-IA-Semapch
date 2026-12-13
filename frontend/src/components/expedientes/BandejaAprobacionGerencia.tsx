"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Check, RefreshCw } from "lucide-react";
import { api } from "../../services/api";
import VisorDocumento from "./VisorDocumento";

interface AprobacionPendiente {
  id: string;
  codigoExpediente: string;
  solicitanteNombre: string;
  asunto: string;
  fechaIngreso: string;
  areaActual: { nombre: string };
  analisisIA: {
    categoriaFinal: { nombre: string } | null;
    categoriaSugerida: { nombre: string } | null;
  } | null;
}

function messageOf(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message ?? error.message
    : error instanceof Error ? error.message : "Ocurrió un error inesperado.";
}

export default function BandejaAprobacionGerencia() {
  const [items, setItems] = useState<AprobacionPendiente[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get<{ items: AprobacionPendiente[] }>("/expedientes", {
        params: { page: 1, limit: 100, estado: "PENDIENTE_APROBACION" },
      });
      setItems(data.items);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function aprobar(item: AprobacionPendiente) {
    setApprovingId(item.id);
    setError("");
    setNotice("");
    try {
      await api.patch(`/expedientes/${item.id}/aprobar`);
      setNotice(`${item.codigoExpediente} aprobado y cerrado.`);
      await load();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setApprovingId("");
    }
  }

  return <section className="mb-6 rounded-xl border bg-white p-5 shadow-sm">
    <div className="mb-4 flex items-center justify-between gap-3">
      <div>
        <h2 className="font-bold text-semapach-navy">Aprobación final de Gerencia</h2>
        <p className="text-sm text-slate-500">Revisa el documento y la derivación técnica antes de cerrar el expediente.</p>
      </div>
      <button type="button" onClick={() => void load()} disabled={loading} aria-label="Actualizar aprobaciones" className="rounded-lg border p-2 disabled:opacity-50">
        <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
      </button>
    </div>
    {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    {loading ? <p className="text-sm text-slate-500">Cargando expedientes...</p> : items.length === 0
      ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No hay expedientes pendientes de aprobación.</p>
      : <div className="space-y-4">
        {items.map((item) => <article key={item.id} className="rounded-lg border p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <b>{item.codigoExpediente} · {item.solicitanteNombre}</b>
              <p className="text-sm">{item.asunto}</p>
              <p className="mt-1 text-xs text-slate-500">Área: {item.areaActual.nombre} · {item.analisisIA?.categoriaFinal?.nombre ?? item.analisisIA?.categoriaSugerida?.nombre ?? "Sin categoría"} · Ingreso {new Date(item.fechaIngreso).toLocaleDateString("es-PE")}</p>
            </div>
            <button type="button" onClick={() => void aprobar(item)} disabled={Boolean(approvingId)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
              <Check size={16} />{approvingId === item.id ? "Aprobando..." : "Aprobar y cerrar"}
            </button>
          </div>
          <VisorDocumento expedienteId={item.id} />
        </article>)}
      </div>}
  </section>;
}
