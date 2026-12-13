"use client";

import { FormEvent, useState } from "react";
import axios from "axios";
import { ScanSearch, Upload } from "lucide-react";
import DashboardShell from "../../../components/layout/DashboardShell";
import { api } from "../../../services/api";
import RevisionDocumental from "../../../components/expedientes/RevisionDocumental";

const initialForm = { solicitanteTipo: "NATURAL", solicitanteDniRuc: "", solicitanteNombre: "", codigoSuministro: "", asunto: "", folios: "1" };

function messageOf(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message ?? error.message : error instanceof Error ? error.message : "Error inesperado.";
}

export default function MesaPartesPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [form, setForm] = useState(initialForm);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  async function registrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!archivo) {
      setError("Selecciona el documento del expediente.");
      return;
    }
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    body.append("documento", archivo);
    setEnviando(true);
    setError("");
    setMensaje("");
    try {
      const { data } = await api.post<{ expediente: { codigoExpediente: string }; analisis: { confianza: number; categoriaNombre: string } }>("/ia/analizar-documento", body);
      setMensaje(`Se registró ${data.expediente.codigoExpediente}. Clasificación sugerida: ${data.analisis.categoriaNombre} (${data.analisis.confianza}%).`);
      setForm(initialForm);
      setArchivo(null);
      setRefreshKey((current) => current + 1);
      const input = document.getElementById("documento-expediente") as HTMLInputElement | null;
      if (input) input.value = "";
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setEnviando(false);
    }
  }

  return <DashboardShell title="Mesa de Partes" role="MESA_PARTES">
    <section className="rounded-xl border bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-3"><Upload className="text-sky-600" /><div><h2 className="font-bold">Registrar expediente</h2><p className="text-sm text-slate-500">PDF o imagen, máximo 10 MB. Gemini propone una clasificación para revisión humana.</p></div></div>
        <form onSubmit={registrar} className="space-y-3">
          <label className="block text-sm font-medium">Tipo de solicitante
            <select value={form.solicitanteTipo} onChange={(event) => setForm({ ...form, solicitanteTipo: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5">
              <option value="NATURAL">Persona natural</option><option value="JURIDICA">Persona jurídica</option>
            </select>
          </label>
          <label className="block text-sm font-medium">DNI / RUC
            <input required minLength={8} maxLength={20} value={form.solicitanteDniRuc} onChange={(event) => setForm({ ...form, solicitanteDniRuc: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" />
          </label>
          <label className="block text-sm font-medium">Nombre o razón social
            <input required minLength={3} maxLength={250} value={form.solicitanteNombre} onChange={(event) => setForm({ ...form, solicitanteNombre: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" />
          </label>
          <label className="block text-sm font-medium">Código de suministro (opcional)
            <input value={form.codigoSuministro} onChange={(event) => setForm({ ...form, codigoSuministro: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" />
          </label>
          <label className="block text-sm font-medium">Asunto
            <input required minLength={3} maxLength={500} value={form.asunto} onChange={(event) => setForm({ ...form, asunto: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" />
          </label>
          <label className="block text-sm font-medium">Folios
            <input required type="number" min={1} value={form.folios} onChange={(event) => setForm({ ...form, folios: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" />
          </label>
          <label className="block text-sm font-medium">Documento (PDF/JPG/PNG)
            <input id="documento-expediente" type="file" accept="application/pdf,image/jpeg,image/png" required onChange={(event) => setArchivo(event.target.files?.[0] ?? null)} className="mt-1 w-full rounded-lg border p-2.5 text-sm" />
          </label>
          <button disabled={enviando} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-semapach-navy px-4 py-3 font-semibold text-white disabled:opacity-50"><ScanSearch size={18} />{enviando ? "Analizando y registrando..." : "Analizar y registrar"}</button>
        </form>
    </section>
    {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {mensaje && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{mensaje}</p>}
    <RevisionDocumental refreshKey={refreshKey} />
  </DashboardShell>;
}
