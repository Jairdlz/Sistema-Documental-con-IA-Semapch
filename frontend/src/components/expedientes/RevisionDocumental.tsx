"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Check, FileCheck2, RefreshCw, ScanSearch } from "lucide-react";
import { api } from "../../services/api";

interface Categoria {
  id: string;
  codigoTupa: string;
  nombre: string;
}

interface ExpedienteRevision {
  id: string;
  codigoExpediente: string;
  solicitanteDniRuc: string;
  solicitanteNombre: string;
  codigoSuministro: string | null;
  asunto: string;
  estado: string;
  analisisIA: null | {
    confianzaScore: number;
    datosExtraidosJson: unknown;
    requisitosFaltantes: string[];
    categoriaSugeridaId: string | null;
    categoriaSugerida: Categoria | null;
    categoriaFinal: Categoria | null;
  };
}

function messageOf(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message ?? error.message
    : error instanceof Error ? error.message : "Ocurrió un error inesperado.";
}

function fieldsFromExtraction(value: unknown): Array<[string, string]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>)
    .filter(([key, item]) => key !== "areaDestinoSugerida" && item !== null && item !== undefined)
    .map(([key, item]) => [
      key,
      Array.isArray(item) ? item.join(", ") : typeof item === "object" ? JSON.stringify(item) : String(item),
    ]);
}

export default function RevisionDocumental({ refreshKey = 0 }: { refreshKey?: number }) {
  const [items, setItems] = useState<ExpedienteRevision[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [documentUrl, setDocumentUrl] = useState("");
  const [categoriaFinalId, setCategoriaFinalId] = useState("");
  const [faltantes, setFaltantes] = useState<string[]>([]);
  const [requisitoAdicional, setRequisitoAdicional] = useState("");
  const [loading, setLoading] = useState(true);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selected = useMemo(() => items.find((item) => item.id === selectedId) ?? null, [items, selectedId]);
  const sugeridaId = selected?.analisisIA?.categoriaSugeridaId ?? "";
  const extractedFields = fieldsFromExtraction(selected?.analisisIA?.datosExtraidosJson);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [list, catalog] = await Promise.all([
        api.get<{ items: ExpedienteRevision[] }>("/expedientes", { params: { page: 1, limit: 100 } }),
        api.get<{ categorias: Categoria[] }>("/tupa"),
      ]);
      const pending = list.data.items.filter((item) => ["RECIBIDO", "OBSERVADO"].includes(item.estado) && item.analisisIA);
      setItems(pending);
      setCategorias(catalog.data.categorias);
      setSelectedId((current) => pending.some((item) => item.id === current) ? current : pending[0]?.id ?? "");
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load, refreshKey]);

  useEffect(() => {
    setDocumentUrl("");
    if (!selectedId) {
      setDocumentLoading(false);
      return;
    }
    let active = true;
    setDocumentLoading(true);
    api.get<{ url: string }>(`/expedientes/${selectedId}/signed-url`)
      .then(({ data }) => { if (active) setDocumentUrl(data.url); })
      .catch((cause: unknown) => { if (active) setError(messageOf(cause)); })
      .finally(() => { if (active) setDocumentLoading(false); });
    return () => { active = false; };
  }, [selectedId]);

  useEffect(() => {
    if (!selected) return;
    setCategoriaFinalId(selected.analisisIA?.categoriaFinal?.id ?? sugeridaId);
    setFaltantes(selected.analisisIA?.requisitosFaltantes ?? []);
    setRequisitoAdicional("");
    setNotice("");
  }, [selectedId, selected, sugeridaId]);

  async function revisar(marcarObservado: boolean) {
    if (!selected || !categoriaFinalId) {
      setError("Selecciona una categoría TUPA para revisar.");
      return;
    }
    const requisitosFaltantes = Array.from(new Set([
      ...faltantes,
      ...(requisitoAdicional.trim() ? [requisitoAdicional.trim()] : []),
    ]));
    if (marcarObservado && requisitosFaltantes.length === 0) {
      setError("Indica al menos un requisito faltante para marcar el expediente como observado.");
      return;
    }
    if (!marcarObservado && requisitosFaltantes.length > 0) {
      setError("Resuelve o marca como observado cada requisito faltante antes de derivar.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.patch<{ fueCorregido: boolean; estado: string }>(
        `/expedientes/${selected.id}/validar-ia`,
        { categoriaFinalId, requisitosFaltantes },
      );
      setNotice(data.estado === "OBSERVADO"
        ? `${selected.codigoExpediente} quedó observado.`
        : `${selected.codigoExpediente} fue derivado; corrección IA: ${data.fueCorregido ? "sí" : "no"}.`);
      await load();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setSaving(false);
    }
  }

  return <section className="mt-6 rounded-xl border bg-white p-5 shadow-sm">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="font-bold text-semapach-navy">Validación documental humana</h2>
        <p className="text-sm text-slate-500">Revisa el original y confirma o corrige la sugerencia de Gemini.</p>
      </div>
      <button type="button" onClick={() => void load()} disabled={loading} aria-label="Actualizar expedientes" className="rounded-lg border p-2 disabled:opacity-50">
        <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
      </button>
    </div>
    {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    {loading ? <p className="p-5 text-sm text-slate-500">Cargando expedientes...</p> : items.length === 0
      ? <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">No hay expedientes pendientes de validación humana.</p>
      : <div className="grid gap-5 xl:grid-cols-2">
        <div>
          <label className="block text-sm font-semibold">Expediente pendiente
            <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} className="mt-1 w-full rounded-lg border p-2.5">
              {items.map((item) => <option key={item.id} value={item.id}>{item.codigoExpediente} · {item.estado} · {item.solicitanteNombre}</option>)}
            </select>
          </label>
          {documentUrl
            ? <iframe title={`Documento ${selected?.codigoExpediente ?? ""}`} src={documentUrl} referrerPolicy="no-referrer" className="mt-3 h-[620px] w-full rounded-lg border bg-slate-50" />
            : <div className="mt-3 grid h-[620px] place-items-center rounded-lg border bg-slate-50 text-sm text-slate-500">{documentLoading ? "Cargando documento firmado..." : "No se pudo cargar el documento; vuelve a seleccionar el expediente."}</div>}
        </div>
        {selected?.analisisIA && <div className="space-y-4">
          <div className="rounded-lg border p-4">
            <div className="flex items-start justify-between gap-3">
              <div><h3 className="font-semibold">{selected.codigoExpediente} · {selected.asunto}</h3><p className="mt-1 text-sm text-slate-600">{selected.solicitanteNombre} · DNI/RUC {selected.solicitanteDniRuc}</p>{selected.codigoSuministro && <p className="text-sm text-slate-600">Suministro {selected.codigoSuministro}</p>}</div>
              <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">{selected.estado}</span>
            </div>
            <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm"><b>Sugerencia Gemini:</b> {selected.analisisIA.categoriaSugerida?.codigoTupa} · {selected.analisisIA.categoriaSugerida?.nombre} · confianza {selected.analisisIA.confianzaScore}%</p>
            {extractedFields.length > 0 && <dl className="mt-3 grid gap-2 sm:grid-cols-2">
              {extractedFields.map(([key, value]) => <div key={key} className="rounded bg-slate-50 p-2 text-sm"><dt className="text-xs font-medium text-slate-500">{key}</dt><dd className="break-words">{value}</dd></div>)}
            </dl>}
            {faltantes.length > 0 && <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-900">Gemini detectó requisitos faltantes; verifica cada uno antes de derivar.</p>}
          </div>

          <label className="block text-sm font-semibold">Categoría TUPA validada
            <select value={categoriaFinalId} onChange={(event) => setCategoriaFinalId(event.target.value)} className="mt-1 w-full rounded-lg border p-2.5">
              <option value="">Selecciona una categoría</option>
              {categorias.map((category) => <option key={category.id} value={category.id}>{category.codigoTupa} · {category.nombre}</option>)}
            </select>
          </label>

          {(selected.analisisIA.requisitosFaltantes.length > 0 || faltantes.length > 0) && <fieldset className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <legend className="px-1 text-sm font-semibold text-amber-900">Requisitos que siguen faltando</legend>
            {selected.analisisIA.requisitosFaltantes.map((requirement) => <label key={requirement} className="mt-2 flex items-start gap-2 text-sm">
              <input type="checkbox" checked={faltantes.includes(requirement)} onChange={(event) => setFaltantes((current) => event.target.checked ? [...new Set([...current, requirement])] : current.filter((item) => item !== requirement))} />
              <span>{requirement}</span>
            </label>)}
            {faltantes.filter((item) => !selected.analisisIA?.requisitosFaltantes.includes(item)).map((requirement) => <label key={requirement} className="mt-2 flex items-start gap-2 text-sm">
              <input type="checkbox" checked onChange={() => setFaltantes((current) => current.filter((item) => item !== requirement))} />
              <span>{requirement}</span>
            </label>)}
            <input value={requisitoAdicional} onChange={(event) => setRequisitoAdicional(event.target.value)} maxLength={300} placeholder="Agregar requisito faltante (opcional)" className="mt-3 w-full rounded-lg border p-2 text-sm" />
          </fieldset>}

          <div className="flex flex-wrap gap-2">
            {faltantes.length > 0 || requisitoAdicional.trim()
              ? <button type="button" disabled={saving} onClick={() => void revisar(true)} className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><ScanSearch size={16} />Marcar como Observado</button>
              : categoriaFinalId === sugeridaId
                ? <button type="button" disabled={saving} onClick={() => void revisar(false)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Check size={16} />Confirmar y Derivar</button>
                : <button type="button" disabled={saving} onClick={() => void revisar(false)} className="inline-flex items-center gap-2 rounded-lg bg-semapach-navy px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><FileCheck2 size={16} />Corregir Categoría y Derivar</button>}
          </div>
        </div>}
      </div>}
  </section>;
}
