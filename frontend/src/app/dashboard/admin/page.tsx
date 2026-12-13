"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Activity, Check, ClipboardCheck, Copy, Database, Users, X, Plus, FileText } from "lucide-react";
import axios from "axios";
import { motion } from "framer-motion";
import { toast } from "sonner";
import DashboardShell from "../../../components/layout/DashboardShell";
import { api } from "../../../services/api";
import RevisionDocumental from "../../../components/expedientes/RevisionDocumental";

interface SolicitudAcceso {
  id: string;
  dni: string;
  nombres: string;
  apellidos: string;
  emailInstitucional: string;
  rolSolicitado: "MESA_PARTES" | "AREA_TECNICA" | "GERENCIA";
  motivo: string;
  estado: "PENDIENTE" | "APROBADA" | "RECHAZADA";
  createdAt: string;
  areaSolicitada: { id: string; nombre: string; siglas: string };
}

interface CredencialesTemporales {
  usuario: { nombres: string; apellidos: string; email: string };
  passwordTemporal: string;
}

interface UsuarioAdmin {
  id: string;
  dni: string;
  nombres: string;
  apellidos: string;
  email: string;
  rol: "ADMIN" | "MESA_PARTES" | "AREA_TECNICA" | "GERENCIA";
  activo: boolean;
  areaId: string;
  area: { nombre: string };
}

interface AreaAdmin {
  id: string;
  nombre: string;
  siglas: string;
}

interface CategoriaAdmin {
  id: string;
  codigoTupa: string;
  nombre: string;
  descripcion: string;
  requisitos: string[];
  plazoDiasHabiles: number;
  areaDestinoDefaultId: string;
  activo: boolean;
}

interface AdminSummary {
  usuarios: number;
  expedientes: number;
  solicitudesPendientes: number;
  categoriasActivas: number;
  totalAnalisisIA: number;
  tasaSinCorreccionIA: number;
  promedioInferenciaMs: number;
  reportesGenerados: number;
  estados: Array<{ estado: string; cantidad: number }>;
  enProceso: number;
  atendidos: number;
}

interface AuditEntry {
  id: string;
  accion: string;
  entidad: string;
  detalle: string;
  createdAt: string;
  usuario: { nombres: string; apellidos: string; email: string };
}

interface AdminDashboardData {
  resumen: AdminSummary;
  usuarios: UsuarioAdmin[];
  solicitudes: SolicitudAcceso[];
  categoriasTupa: CategoriaAdmin[];
  areas: AreaAdmin[];
  auditoria: AuditEntry[];
}

const nombreRol: Record<SolicitudAcceso["rolSolicitado"], string> = {
  MESA_PARTES: "Mesa de Partes",
  AREA_TECNICA: "Área Técnica",
  GERENCIA: "Gerencia",
};

function mensajeError(error: unknown) {
  if (axios.isAxiosError<{ message?: string; detail?: string }>(error)) {
    const message = error.response?.data?.message ?? error.message;
    const detail = error.response?.data?.detail;
    return detail && message === "Error interno del servidor" ? `${message}: ${detail}` : message;
  }
  return error instanceof Error ? error.message : "Ocurrió un error inesperado.";
}

export default function AdminPage() {
  const [solicitudes, setSolicitudes] = useState<SolicitudAcceso[]>([]);
  const [cargando, setCargando] = useState(true);
  const [procesandoId, setProcesandoId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [observacion, setObservacion] = useState("");
  const [rechazandoId, setRechazandoId] = useState("");
  const [credenciales, setCredenciales] = useState<CredencialesTemporales | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [resumen, setResumen] = useState<AdminSummary | null>(null);
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [areas, setAreas] = useState<AreaAdmin[]>([]);
  const [categorias, setCategorias] = useState<CategoriaAdmin[]>([]);
  const [auditoria, setAuditoria] = useState<AuditEntry[]>([]);
  const [errorAdmin, setErrorAdmin] = useState<string | null>(null);
  const [creandoUsuario, setCreandoUsuario] = useState(false);
  const [importandoMuestra, setImportandoMuestra] = useState(false);
  const [usuarioNuevo, setUsuarioNuevo] = useState({ dni: "", nombres: "", apellidos: "", email: "", password: "", rol: "MESA_PARTES", areaId: "" });
  const [categoriaNueva, setCategoriaNueva] = useState({ codigoTupa: "", nombre: "", descripcion: "", requisitos: "", plazoDiasHabiles: "15", areaDestinoDefaultId: "" });
  const [categoriaEditandoId, setCategoriaEditandoId] = useState("");

  const cargarAdministracion = useCallback(async () => {
    setCargando(true);
    try {
      const { data } = await api.get<AdminDashboardData>("/admin/dashboard-data");
      setResumen(data.resumen);
      setUsuarios(data.usuarios);
      setSolicitudes(data.solicitudes);
      setCategorias(data.categoriasTupa);
      setAreas(data.areas);
      setAuditoria(data.auditoria);
      if (data.areas[0]) {
        setUsuarioNuevo((previous) => previous.areaId ? previous : { ...previous, areaId: data.areas[0].id });
        setCategoriaNueva((previous) => previous.areaDestinoDefaultId ? previous : { ...previous, areaDestinoDefaultId: data.areas[0].id });
      }
      setError(null);
      setErrorAdmin(null);
    } catch (cause: unknown) {
      setErrorAdmin(mensajeError(cause));
    } finally {
      setCargando(false);
    }
  }, []);
  useEffect(() => { void cargarAdministracion(); }, [cargarAdministracion]);

  async function crearUsuario(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creandoUsuario) return;
    setCreandoUsuario(true);
    setErrorAdmin(null);
    try {
      const { data } = await api.post<{ message: string }>("/admin/usuarios", { ...usuarioNuevo, activo: true });
      setUsuarioNuevo((previous) => ({ ...previous, dni: "", nombres: "", apellidos: "", email: "", password: "" }));
      toast.success(data.message);
      await cargarAdministracion();
    } catch (cause: unknown) {
      const message = mensajeError(cause);
      setErrorAdmin(message);
      toast.error(message);
    } finally {
      setCreandoUsuario(false);
    }
  }

  async function toggleUsuario(usuario: UsuarioAdmin) {
    setErrorAdmin(null);
    try {
      await api.patch(`/usuarios/${usuario.id}`, { activo: !usuario.activo });
      await cargarAdministracion();
    } catch (cause: unknown) {
      setErrorAdmin(mensajeError(cause));
    }
  }

  async function guardarCategoria(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorAdmin(null);
    try {
      const payload = {
        ...categoriaNueva,
        plazoDiasHabiles: Number(categoriaNueva.plazoDiasHabiles),
        requisitos: categoriaNueva.requisitos.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      };
      if (categoriaEditandoId) await api.patch(`/tupa/${categoriaEditandoId}`, payload);
      else await api.post("/tupa", payload);
      setCategoriaEditandoId("");
      setCategoriaNueva((previous) => ({ ...previous, codigoTupa: "", nombre: "", descripcion: "", requisitos: "" }));
      await cargarAdministracion();
    } catch (cause: unknown) {
      setErrorAdmin(mensajeError(cause));
    }
  }

  async function desactivarCategoria(categoria: CategoriaAdmin) {
    setErrorAdmin(null);
    try {
      await api.delete(`/tupa/${categoria.id}`);
      await cargarAdministracion();
    } catch (cause: unknown) {
      setErrorAdmin(mensajeError(cause));
    }
  }

  async function importarMuestra() {
    setImportandoMuestra(true);
    setErrorAdmin(null);
    try {
      const { data } = await api.post<{ message: string; cleanupWarnings: number }>("/admin/importar-muestra");
      toast.success(data.message);
      if (data.cleanupWarnings > 0) {
        toast.warning(`La importación terminó, pero quedaron ${data.cleanupWarnings} archivos previos por limpiar en Storage.`);
      }
      await cargarAdministracion();
    } catch (cause: unknown) {
      const message = mensajeError(cause);
      setErrorAdmin(message);
      toast.error(message);
    } finally {
      setImportandoMuestra(false);
    }
  }

  async function aprobar(id: string) {
    setProcesandoId(id);
    setError(null);
    try {
      const { data } = await api.post<CredencialesTemporales>(`/admin/solicitudes/${id}/aprobar`);
      setCredenciales(data);
      setCopiado(false);
      await cargarAdministracion();
    } catch (cause: unknown) {
      setError(mensajeError(cause));
    } finally {
      setProcesandoId("");
    }
  }

  async function rechazar(id: string) {
    if (observacion.trim().length < 3) {
      setError("Escribe una observación de al menos 3 caracteres para rechazar la solicitud.");
      return;
    }
    setProcesandoId(id);
    setError(null);
    try {
      await api.post(`/admin/solicitudes/${id}/rechazar`, { observacionAdmin: observacion });
      setObservacion("");
      setRechazandoId("");
      await cargarAdministracion();
    } catch (cause: unknown) {
      setError(mensajeError(cause));
    } finally {
      setProcesandoId("");
    }
  }

  async function copiarCredenciales() {
    if (!credenciales) return;
    try {
      await navigator.clipboard.writeText(`Correo: ${credenciales.usuario.email}\nContraseña temporal: ${credenciales.passwordTemporal}`);
      setCopiado(true);
    } catch {
      setError("No se pudo copiar. Selecciona y copia las credenciales manualmente.");
    }
  }

  const cards = [
    { label: "Usuarios activos", value: String(resumen?.usuarios ?? usuarios.filter((item) => item.activo).length), Icon: Users, color: "text-sky-600" },
    { label: "Solicitudes pendientes", value: String(resumen?.solicitudesPendientes ?? solicitudes.length), Icon: ClipboardCheck, color: "text-amber-600" },
    { label: "Expedientes", value: String(resumen?.expedientes ?? 0), Icon: FileText, color: "text-indigo-600" },
    { label: "Clasificación IA sin corrección", value: `${(resumen?.tasaSinCorreccionIA ?? 0).toFixed(1)}%`, Icon: Activity, color: "text-emerald-600" },
  ];

  return <DashboardShell title="Administración del sistema" role="ADMIN">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, value, Icon, color }) => <motion.div key={label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border bg-white p-5 shadow-sm transition hover:shadow-md">
        <Icon size={22} className={`mb-3 ${color}`} />
        <p className="text-sm text-slate-500">{label}</p>
        <b className="mt-1 block text-xl">{value}</b>
      </motion.div>)}
    </div>

    <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-5 shadow-sm">
      <div>
        <h2 className="font-bold text-semapach-navy">Datos de investigación</h2>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">Importa o reinicia la muestra de prueba. Solo reemplaza expedientes previamente marcados como muestra y conserva registros reales.</p>
      </div>
      <button type="button" onClick={() => void importarMuestra()} disabled={importandoMuestra} className="rounded-lg bg-semapach-navy px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
        {importandoMuestra ? "Importando muestra..." : "Importar Muestra de 32 Expedientes"}
      </button>
    </section>
    <RevisionDocumental />

    <section className="mt-6 rounded-xl border bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-semapach-navy">Solicitudes de acceso</h2>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">{solicitudes.length} pendientes</span>
          </div>
          <p className="mt-1 text-sm text-slate-500">Revisa la identidad y el rol antes de crear cuentas en Supabase Auth.</p>
        </div>
        <button type="button" onClick={() => void cargarAdministracion()} disabled={cargando} className="rounded-lg border px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          {cargando ? "Actualizando..." : "Actualizar"}
        </button>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {cargando ? <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">Cargando solicitudes...</p>
        : solicitudes.length === 0 ? <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">No hay solicitudes pendientes.</p>
          : <div className="space-y-4">
            {solicitudes.map((solicitud) => <article key={solicitud.id} className="rounded-xl border border-slate-200 p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-900">{solicitud.nombres} {solicitud.apellidos}</h3>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Pendiente</span>
                  </div>
                  <p className="mt-1 break-all text-sm text-slate-600">{solicitud.emailInstitucional} · DNI {solicitud.dni}</p>
                  <p className="mt-1 text-sm text-slate-600">{solicitud.areaSolicitada.nombre} ({solicitud.areaSolicitada.siglas}) · {nombreRol[solicitud.rolSolicitado]}</p>
                  <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{solicitud.motivo}</p>
                  <p className="mt-2 text-xs text-slate-400">Recibida: {new Date(solicitud.createdAt).toLocaleString("es-PE")}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-start gap-2">
                  <button type="button" onClick={() => void aprobar(solicitud.id)} disabled={Boolean(procesandoId)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                    <Check size={16} />{procesandoId === solicitud.id ? "Procesando..." : "Aprobar"}
                  </button>
                  <button type="button" onClick={() => {
                    setRechazandoId(rechazandoId === solicitud.id ? "" : solicitud.id);
                    setObservacion("");
                    setError(null);
                  }} disabled={Boolean(procesandoId)} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                    <X size={16} />Rechazar
                  </button>
                </div>
              </div>
              {rechazandoId === solicitud.id && <div className="mt-4 border-t pt-4">
                <label className="block text-sm font-medium text-slate-700">Observación para el rechazo
                  <textarea value={observacion} onChange={(event) => setObservacion(event.target.value)} maxLength={1000} rows={2} className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
                </label>
                <button type="button" onClick={() => void rechazar(solicitud.id)} disabled={Boolean(procesandoId)} className="mt-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                  Confirmar rechazo
                </button>
              </div>}
            </article>)}
          </div>}
    </section>

    {errorAdmin && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorAdmin}</p>}

    <div className="mt-6 grid gap-6 xl:grid-cols-2">
      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h2 className="font-bold text-semapach-navy">Directorio de usuarios</h2>
        <p className="mb-4 mt-1 text-sm text-slate-500">Crea cuentas de personal y gestiona su acceso.</p>
        <form onSubmit={crearUsuario} className="mb-5 grid gap-2 sm:grid-cols-2">
          <input required minLength={8} maxLength={8} pattern="[0-9]{8}" placeholder="DNI" value={usuarioNuevo.dni} onChange={(event) => setUsuarioNuevo({ ...usuarioNuevo, dni: event.target.value })} className="rounded-lg border p-2.5 text-sm" />
          <input required minLength={2} placeholder="Nombres" value={usuarioNuevo.nombres} onChange={(event) => setUsuarioNuevo({ ...usuarioNuevo, nombres: event.target.value })} className="rounded-lg border p-2.5 text-sm" />
          <input required minLength={2} placeholder="Apellidos" value={usuarioNuevo.apellidos} onChange={(event) => setUsuarioNuevo({ ...usuarioNuevo, apellidos: event.target.value })} className="rounded-lg border p-2.5 text-sm" />
          <input required type="email" placeholder="Correo institucional" value={usuarioNuevo.email} onChange={(event) => setUsuarioNuevo({ ...usuarioNuevo, email: event.target.value })} className="rounded-lg border p-2.5 text-sm" />
          <input required type="password" minLength={12} placeholder="Contraseña temporal (12+)" value={usuarioNuevo.password} onChange={(event) => setUsuarioNuevo({ ...usuarioNuevo, password: event.target.value })} className="rounded-lg border p-2.5 text-sm" />
          <select value={usuarioNuevo.rol} onChange={(event) => setUsuarioNuevo({ ...usuarioNuevo, rol: event.target.value })} className="rounded-lg border p-2.5 text-sm">
            <option value="MESA_PARTES">Mesa de Partes</option><option value="AREA_TECNICA">Área Técnica</option><option value="GERENCIA">Gerencia</option><option value="ADMIN">Administrador</option>
          </select>
          <select required value={usuarioNuevo.areaId} onChange={(event) => setUsuarioNuevo({ ...usuarioNuevo, areaId: event.target.value })} className="rounded-lg border p-2.5 text-sm sm:col-span-2">
            {areas.map((area) => <option key={area.id} value={area.id}>{area.nombre} ({area.siglas})</option>)}
          </select>
          <button disabled={areas.length === 0 || creandoUsuario} className="inline-flex items-center justify-center gap-2 rounded-lg bg-semapach-navy px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2"><Plus size={16} />{creandoUsuario ? "Creando cuenta..." : "Crear cuenta"}</button>
        </form>
        <div className="max-h-80 space-y-2 overflow-auto">
          {usuarios.map((usuario) => <article key={usuario.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <div className="min-w-0"><b className="block truncate text-sm">{usuario.nombres} {usuario.apellidos}</b><p className="truncate text-xs text-slate-500">{usuario.email} · {usuario.rol} · {usuario.area.nombre}</p></div>
            <button type="button" onClick={() => void toggleUsuario(usuario)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${usuario.activo ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{usuario.activo ? "Activo" : "Inactivo"} · cambiar</button>
          </article>)}
        </div>
      </section>

      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h2 className="font-bold text-semapach-navy">Catálogo TUPA</h2>
        <p className="mb-4 mt-1 text-sm text-slate-500">Gestiona las categorías, requisitos y área responsable.</p>
        <form onSubmit={guardarCategoria} className="mb-5 space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <input required placeholder="Código (TUPA-05)" value={categoriaNueva.codigoTupa} onChange={(event) => setCategoriaNueva({ ...categoriaNueva, codigoTupa: event.target.value })} className="rounded-lg border p-2.5 text-sm" />
            <input required placeholder="Nombre del trámite" value={categoriaNueva.nombre} onChange={(event) => setCategoriaNueva({ ...categoriaNueva, nombre: event.target.value })} className="rounded-lg border p-2.5 text-sm" />
          </div>
          <textarea required placeholder="Descripción" value={categoriaNueva.descripcion} onChange={(event) => setCategoriaNueva({ ...categoriaNueva, descripcion: event.target.value })} rows={2} className="w-full rounded-lg border p-2.5 text-sm" />
          <textarea required placeholder={"Requisitos (uno por línea)\nSolicitud\nDNI/RUC"} value={categoriaNueva.requisitos} onChange={(event) => setCategoriaNueva({ ...categoriaNueva, requisitos: event.target.value })} rows={3} className="w-full rounded-lg border p-2.5 text-sm" />
          <div className="grid gap-2 sm:grid-cols-2">
            <input required type="number" min={1} max={365} value={categoriaNueva.plazoDiasHabiles} onChange={(event) => setCategoriaNueva({ ...categoriaNueva, plazoDiasHabiles: event.target.value })} className="rounded-lg border p-2.5 text-sm" aria-label="Plazo en días hábiles" />
            <select required value={categoriaNueva.areaDestinoDefaultId} onChange={(event) => setCategoriaNueva({ ...categoriaNueva, areaDestinoDefaultId: event.target.value })} className="rounded-lg border p-2.5 text-sm">{areas.map((area) => <option key={area.id} value={area.id}>{area.nombre}</option>)}</select>
          </div>
          <div className="flex gap-2">
            <button disabled={areas.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-semapach-navy px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />{categoriaEditandoId ? "Guardar cambios" : "Crear categoría"}</button>
            {categoriaEditandoId && <button type="button" onClick={() => { setCategoriaEditandoId(""); setCategoriaNueva((previous) => ({ ...previous, codigoTupa: "", nombre: "", descripcion: "", requisitos: "" })); }} className="rounded-lg border px-3 py-2.5 text-sm">Cancelar</button>}
          </div>
        </form>
        <div className="max-h-72 space-y-2 overflow-auto">
          {categorias.map((categoria) => <article key={categoria.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <div className="min-w-0"><b className="block truncate text-sm">{categoria.codigoTupa} · {categoria.nombre}</b><p className="text-xs text-slate-500">{categoria.plazoDiasHabiles} días hábiles · {categoria.activo ? "Activa" : "Inactiva"}</p></div>
            <div className="flex shrink-0 gap-2">
              <button type="button" onClick={() => {
                setCategoriaEditandoId(categoria.id);
                setCategoriaNueva({
                  codigoTupa: categoria.codigoTupa,
                  nombre: categoria.nombre,
                  descripcion: categoria.descripcion,
                  requisitos: Array.isArray(categoria.requisitos) ? categoria.requisitos.join("\n") : "",
                  plazoDiasHabiles: String(categoria.plazoDiasHabiles),
                  areaDestinoDefaultId: categoria.areaDestinoDefaultId,
                });
              }} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">Editar</button>
              {categoria.activo && <button type="button" onClick={() => void desactivarCategoria(categoria)} className="rounded-lg border px-3 py-1.5 text-xs font-semibold text-red-700">Desactivar</button>}
            </div>
          </article>)}
        </div>
      </section>
    </div>

    <section className="mt-6 rounded-xl border bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-3"><Database className="text-semapach-water" /><div><h2 className="font-bold">Auditoría y reportes</h2><p className="text-sm text-slate-500">Análisis: {resumen?.totalAnalisisIA ?? 0} · Tiempo IA promedio: {resumen?.promedioInferenciaMs ?? 0} ms · Reportes generados: {resumen?.reportesGenerados ?? 0}</p></div></div>
      <div className="space-y-2">{auditoria.map((entry) => <article key={entry.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm"><div><b>{entry.accion}</b> · {entry.entidad}<p className="text-xs text-slate-500">{entry.detalle} · {entry.usuario.nombres} {entry.usuario.apellidos}</p></div><time className="text-xs text-slate-500">{new Date(entry.createdAt).toLocaleString("es-PE")}</time></article>)}</div>
    </section>

    {credenciales && <div role="dialog" aria-modal="true" aria-labelledby="credenciales-title" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <h2 id="credenciales-title" className="text-xl font-bold text-semapach-navy">Cuenta creada</h2>
        <p className="mt-2 text-sm text-slate-600">Entrega estas credenciales al trabajador por un canal seguro. La contraseña temporal solo se muestra ahora.</p>
        <dl className="mt-5 space-y-3 rounded-xl bg-slate-50 p-4 text-sm">
          <div><dt className="text-slate-500">Usuario</dt><dd className="break-all font-semibold">{credenciales.usuario.email}</dd></div>
          <div><dt className="text-slate-500">Contraseña temporal</dt><dd className="break-all font-mono font-semibold">{credenciales.passwordTemporal}</dd></div>
        </dl>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={() => void copiarCredenciales()} className="inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 font-semibold hover:bg-slate-50"><Copy size={16} />{copiado ? "Copiado" : "Copiar"}</button>
          <button type="button" onClick={() => setCredenciales(null)} className="rounded-lg bg-semapach-navy px-4 py-2.5 font-semibold text-white hover:bg-semapach-water">Cerrar</button>
        </div>
      </motion.section>
    </div>}
  </DashboardShell>;
}
