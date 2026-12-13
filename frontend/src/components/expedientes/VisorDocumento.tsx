"use client";

import { useState } from "react";
import axios from "axios";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { api } from "../../services/api";

function messageOf(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message ?? error.message
    : error instanceof Error ? error.message : "No se pudo cargar el documento.";
}

export default function VisorDocumento({ expedienteId }: { expedienteId: string }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    if (url) {
      setUrl("");
      setError("");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get<{ url: string; expiresIn: number }>(`/expedientes/${expedienteId}/signed-url`);
      setUrl(data.url);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setLoading(false);
    }
  }

  return <div className="mt-3">
    <button type="button" onClick={() => void toggle()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50">
      {loading ? <LoaderCircle size={16} className="animate-spin" /> : url ? <EyeOff size={16} /> : <Eye size={16} />}
      {loading ? "Cargando documento..." : url ? "Cerrar documento" : "Ver documento"}
    </button>
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    {url && <iframe title={`Documento del expediente ${expedienteId}`} src={url} referrerPolicy="no-referrer" className="mt-3 h-[480px] w-full rounded-lg border bg-slate-50" />}
  </div>;
}
