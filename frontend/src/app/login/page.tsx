"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import { Droplets, Eye, EyeOff, FileCheck2, LockKeyhole, Mail, ShieldCheck, Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useAuth } from "../../context/AuthContext";
import SolicitudAccesoModal from "../../components/auth/SolicitudAccesoModal";
import { api } from "../../services/api";
import type { Usuario } from "../../types";

const ParticleField = dynamic(() => import("../../components/auth/ParticleField"), { ssr: false });

const loginSchema = z.object({
  email: z.string().trim().email("Ingresa un correo válido."),
  password: z.string().min(1, "Ingresa tu contraseña."),
});

type LoginValues = z.infer<typeof loginSchema>;

const entrada = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
};

export default function LoginPage() {
  const router = useRouter();
  const { establecerUsuario } = useAuth();
  const [visible, setVisible] = useState(false);
  const [solicitudAbierta, setSolicitudAbierta] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [authSuccess, setAuthSuccess] = useState(false);
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function submit({ email, password }: LoginValues) {
    setAuthMessage("");
    setAuthSuccess(false);
    let autenticado = false;
    try {
      const loginResponse = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const loginData = await loginResponse.json();
      if (!loginResponse.ok) throw new Error(loginData.message ?? "No se pudo iniciar sesión.");
      autenticado = true;
      const { data: perfil } = await api.get<{ usuario: Usuario }>("/auth/me");
      establecerUsuario(perfil.usuario);
      const ruta = perfil.usuario.rol === "ADMIN" ? "admin" : perfil.usuario.rol === "MESA_PARTES" ? "mesa-partes" : perfil.usuario.rol === "AREA_TECNICA" ? "area-tecnica" : "gerencia";
      const destino = new URLSearchParams(window.location.search).get("next");
      router.replace(destino?.startsWith("/dashboard") ? destino : `/dashboard/${ruta}`);
    } catch (cause: unknown) {
      const message = cause instanceof Error ? cause.message : "No se pudo iniciar sesión.";
      setAuthMessage(message);
      if (autenticado) {
        try {
          const logoutResponse = await fetch("/api/auth/logout", { method: "POST" });
          if (!logoutResponse.ok) setAuthMessage(`${message} Además, no se pudo cerrar la sesión recién creada.`);
        } catch {
          setAuthMessage(`${message} Además, no se pudo cerrar la sesión recién creada.`);
        }
      }
    }
  }

  async function recuperarPassword() {
    const email = getValues("email");
    const parsedEmail = z.string().email("Ingresa un correo válido para restablecer tu contraseña.").safeParse(email);
    setAuthMessage("");
    setAuthSuccess(false);
    if (!parsedEmail.success) {
      setAuthMessage(parsedEmail.error.issues[0]?.message ?? "Ingresa un correo válido.");
      return;
    }
    try {
      const response = await fetch("/api/auth/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: parsedEmail.data }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "No fue posible enviar la recuperación.");
      setAuthSuccess(true);
      setAuthMessage(result.message ?? "Se envió un correo para restablecer la contraseña.");
    } catch (cause: unknown) {
      setAuthMessage(cause instanceof Error ? cause.message : "No fue posible enviar la recuperación.");
    }
  }

  return <main className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[55%_45%]">
    <section className="water-panel relative hidden min-h-screen overflow-hidden text-white lg:flex lg:flex-col lg:justify-between lg:px-14 lg:py-10">
      <ParticleField />
      <div className="water-wave water-wave-one" aria-hidden="true" />
      <div className="water-wave water-wave-two" aria-hidden="true" />
      <div className="relative z-10 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-2xl border border-white/25 bg-white/10 shadow-lg backdrop-blur"><Droplets size={26} /></div>
        <div><b className="tracking-wide">EPS SEMAPACH S.A.</b><p className="text-sm text-sky-200">Chincha Alta · Ica</p></div>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-2xl py-10">
        <motion.div initial="hidden" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.13 } } }}>
          <motion.p variants={entrada} className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.2em] text-sky-200"><Sparkles size={16} /> Gestión pública inteligente</motion.p>
          <motion.h1 variants={entrada} className="max-w-xl text-5xl font-bold leading-tight xl:text-6xl">Una gestión documental más clara y conectada.</motion.h1>
          <motion.p variants={entrada} className="mt-5 max-w-xl text-lg leading-8 text-sky-100">Trámites TUPA/MAPRO con trazabilidad, revisión humana y asistencia de inteligencia artificial.</motion.p>
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.25 }} className="relative mx-auto mt-12 flex max-w-lg items-center justify-center py-7">
          <div className="absolute h-56 w-56 rounded-full border border-sky-200/20 bg-sky-200/5 shadow-[0_0_100px_rgba(56,189,248,0.2)]" />
          <div className="absolute h-40 w-40 animate-pulse rounded-full border border-sky-200/25" />
          <div className="relative grid h-28 w-28 place-items-center rounded-[2rem] border border-white/30 bg-white/10 shadow-[0_15px_60px_rgba(0,0,0,0.18)] backdrop-blur-xl"><Droplets size={58} className="text-sky-200 drop-shadow-[0_0_20px_rgba(125,211,252,0.8)]" /></div>
          <div className="absolute left-5 top-6 rounded-xl border border-white/20 bg-white/10 p-3 backdrop-blur"><FileCheck2 size={22} /><span className="sr-only">Expedientes digitalizados</span></div>
          <div className="absolute bottom-4 right-6 rounded-xl border border-white/20 bg-white/10 p-3 backdrop-blur"><Sparkles size={22} /><span className="sr-only">Asistente IA</span></div>
        </motion.div>
      </div>

      <div className="relative z-10 flex flex-wrap gap-x-6 gap-y-2 text-xs text-sky-100">
        <span className="flex items-center gap-2"><ShieldCheck size={15} /> D.S. N.° 085-2023-PCM</span>
        <span>Gestión Documental ISO 15489-1</span>
      </div>
    </section>

    <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }} className="w-full max-w-md rounded-3xl border border-white/80 bg-white/80 p-7 shadow-[0_8px_32px_rgba(11,59,105,0.12)] backdrop-blur-xl sm:p-9">
        <div className="mb-8 lg:hidden">
          <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-semapach-navy text-white"><Droplets /></div>
          <p className="text-sm font-bold text-semapach-navy">EPS SEMAPACH S.A. · Chincha Alta</p>
        </div>
        <div className="mb-8">
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-sky-600">Acceso institucional</p>
          <h2 className="text-3xl font-bold tracking-tight text-semapach-navy">Bienvenido</h2>
          <p className="mt-2 text-slate-500">Ingresa para continuar con tus trámites y gestiones.</p>
        </div>

        <form onSubmit={handleSubmit(submit)} className="space-y-5">
          <label className="block text-sm font-semibold text-slate-700" htmlFor="email">Correo institucional
            <span className="relative mt-2 block">
              <Mail size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input id="email" autoComplete="username" type="email" {...register("email")} className="h-12 w-full rounded-xl border border-slate-200 bg-white/80 pl-11 pr-4 outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100" placeholder="usuario@semapach.gob.pe" aria-invalid={Boolean(errors.email)} />
            </span>
            {errors.email && <span className="mt-1 block text-xs font-medium text-red-600">{errors.email.message}</span>}
          </label>

          <label className="block text-sm font-semibold text-slate-700" htmlFor="password">Contraseña
            <span className="relative mt-2 block">
              <LockKeyhole size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input id="password" autoComplete="current-password" type={visible ? "text" : "password"} {...register("password")} className="h-12 w-full rounded-xl border border-slate-200 bg-white/80 pl-11 pr-12 outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100" aria-invalid={Boolean(errors.password)} />
              <button type="button" onClick={() => setVisible((current) => !current)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:bg-slate-100" aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}>{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button>
            </span>
            {errors.password && <span className="mt-1 block text-xs font-medium text-red-600">{errors.password.message}</span>}
          </label>

          {authMessage && <p role={authSuccess ? "status" : "alert"} className={`rounded-xl p-3 text-sm ${authSuccess ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{authMessage}</p>}

          <div className="flex justify-end">
            <button type="button" onClick={recuperarPassword} className="text-sm font-semibold text-sky-700 hover:text-sky-900 hover:underline">¿Olvidaste tu contraseña?</button>
          </div>
          <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }} disabled={isSubmitting} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-semapach-navy to-sky-700 font-semibold text-white shadow-lg shadow-sky-900/15 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60">
            {isSubmitting && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
            {isSubmitting ? "Ingresando..." : "Ingresar al sistema"}
          </motion.button>
        </form>

        <div className="my-6 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />¿Aún no tienes cuenta?<span className="h-px flex-1 bg-slate-200" /></div>
        <button type="button" onClick={() => setSolicitudAbierta(true)} className="w-full rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-sm font-semibold text-sky-800 transition hover:border-sky-300 hover:bg-sky-100">Solicitar acceso institucional</button>
        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500"><ShieldCheck size={16} className="text-sky-600" />Sesión protegida · Cumplimiento Ley N.° 29733</div>
      </motion.div>
    </section>
    <SolicitudAccesoModal abierto={solicitudAbierta} onCerrar={() => setSolicitudAbierta(false)} />
  </main>;
}
