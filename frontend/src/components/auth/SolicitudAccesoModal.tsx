"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

interface AreaOption {
  id: string;
  nombre: string;
  siglas: string;
}

const solicitudSchema = z.object({
  dni: z.string().regex(/^\d{8}$/, "El DNI debe tener exactamente 8 dígitos."),
  nombres: z.string().trim().min(2, "Ingresa tus nombres.").max(100),
  apellidos: z.string().trim().min(2, "Ingresa tus apellidos.").max(100),
  emailInstitucional: z.string().trim().email("Ingresa un correo válido.").transform((email) => email.toLowerCase()),
  areaSolicitadaId: z.string().min(1, "Selecciona un área."),
  rolSolicitado: z.enum(["MESA_PARTES", "AREA_TECNICA", "GERENCIA"]),
  motivo: z.string().trim().min(10, "Describe el motivo en al menos 10 caracteres.").max(1000),
});

type SolicitudForm = z.infer<typeof solicitudSchema>;

const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

export default function SolicitudAccesoModal({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const [areas, setAreas] = useState<AreaOption[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [enviada, setEnviada] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SolicitudForm>({
    resolver: zodResolver(solicitudSchema),
    defaultValues: { dni: "", nombres: "", apellidos: "", emailInstitucional: "", areaSolicitadaId: "", rolSolicitado: "MESA_PARTES", motivo: "" },
  });

  useEffect(() => {
    if (!abierto) return;
    let active = true;
    setCargando(true);
    setError("");
    fetch(`${apiBase}/public/areas`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message ?? "No se pudieron cargar las áreas.");
        if (active) setAreas(data as AreaOption[]);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "No se pudieron cargar las áreas.");
      })
      .finally(() => {
        if (active) setCargando(false);
      });
    return () => { active = false; };
  }, [abierto]);

  function cerrar() {
    reset();
    setError("");
    setEnviada(false);
    onCerrar();
  }

  async function enviar(values: SolicitudForm) {
    setError("");
    try {
      const response = await fetch(`${apiBase}/public/solicitudes-acceso`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "No se pudo enviar la solicitud.");
      setEnviada(true);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo enviar la solicitud.");
    }
  }

  const campo = "mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100";

  return <AnimatePresence>
    {abierto && <motion.div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) cerrar(); }}
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-labelledby="solicitud-acceso-title"
        className="my-6 w-full max-w-2xl rounded-2xl border border-white/70 bg-white/95 p-6 shadow-2xl backdrop-blur-xl sm:p-8"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-sky-600">Acceso institucional</p>
            <h2 id="solicitud-acceso-title" className="mt-1 text-2xl font-bold text-semapach-navy">{enviada ? "Solicitud enviada" : "Solicitar acceso al sistema"}</h2>
            <p className="mt-2 text-sm text-slate-500">{enviada ? "El equipo administrador revisará tus datos." : "Completa tus datos para que un administrador revise tu solicitud."}</p>
          </div>
          <button type="button" onClick={cerrar} aria-label="Cerrar" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={20} /></button>
        </div>

        {enviada ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-800">
          Recibimos tu solicitud. No se creó una cuenta todavía; recibirás instrucciones cuando sea aprobada.
          <button type="button" onClick={cerrar} className="mt-5 block rounded-lg bg-semapach-navy px-5 py-2.5 font-semibold text-white">Entendido</button>
        </div> : <form onSubmit={handleSubmit(enviar)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">DNI
              <input autoFocus inputMode="numeric" maxLength={8} {...register("dni", { setValueAs: (value: string) => value.replace(/\D/g, "") })} className={campo} aria-invalid={Boolean(errors.dni)} />
              {errors.dni && <span className="mt-1 block text-xs text-red-600">{errors.dni.message}</span>}
            </label>
            <label className="text-sm font-medium text-slate-700">Correo institucional
              <input type="email" autoComplete="email" {...register("emailInstitucional")} className={campo} placeholder="nombre@semapach.gob.pe" aria-invalid={Boolean(errors.emailInstitucional)} />
              {errors.emailInstitucional && <span className="mt-1 block text-xs text-red-600">{errors.emailInstitucional.message}</span>}
            </label>
            <label className="text-sm font-medium text-slate-700">Nombres
              <input autoComplete="given-name" {...register("nombres")} className={campo} aria-invalid={Boolean(errors.nombres)} />
              {errors.nombres && <span className="mt-1 block text-xs text-red-600">{errors.nombres.message}</span>}
            </label>
            <label className="text-sm font-medium text-slate-700">Apellidos
              <input autoComplete="family-name" {...register("apellidos")} className={campo} aria-invalid={Boolean(errors.apellidos)} />
              {errors.apellidos && <span className="mt-1 block text-xs text-red-600">{errors.apellidos.message}</span>}
            </label>
            <label className="text-sm font-medium text-slate-700">Área
              <select disabled={cargando || areas.length === 0} {...register("areaSolicitadaId")} className={`${campo} bg-white`} aria-invalid={Boolean(errors.areaSolicitadaId)}>
                <option value="">{cargando ? "Cargando áreas..." : "Selecciona un área"}</option>
                {areas.map((area) => <option key={area.id} value={area.id}>{area.nombre} ({area.siglas})</option>)}
              </select>
              {errors.areaSolicitadaId && <span className="mt-1 block text-xs text-red-600">{errors.areaSolicitadaId.message}</span>}
            </label>
            <label className="text-sm font-medium text-slate-700">Rol solicitado
              <select {...register("rolSolicitado")} className={`${campo} bg-white`}>
                <option value="MESA_PARTES">Mesa de Partes</option>
                <option value="AREA_TECNICA">Área Técnica</option>
                <option value="GERENCIA">Gerencia</option>
              </select>
            </label>
          </div>
          <label className="block text-sm font-medium text-slate-700">Motivo de la solicitud
            <textarea rows={3} {...register("motivo")} className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 p-3 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" aria-invalid={Boolean(errors.motivo)} />
            {errors.motivo && <span className="mt-1 block text-xs text-red-600">{errors.motivo.message}</span>}
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <div className="flex flex-col-reverse justify-end gap-3 pt-2 sm:flex-row">
            <button type="button" onClick={cerrar} className="rounded-lg border border-slate-300 px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-50">Cancelar</button>
            <button type="submit" disabled={isSubmitting || cargando || areas.length === 0} className="rounded-lg bg-semapach-navy px-5 py-2.5 font-semibold text-white transition hover:bg-semapach-water disabled:opacity-60">
              {isSubmitting ? "Enviando..." : "Enviar solicitud"}
            </button>
          </div>
        </form>}
      </motion.section>
    </motion.div>}
  </AnimatePresence>;
}
