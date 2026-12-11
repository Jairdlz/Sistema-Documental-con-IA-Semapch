"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Droplets, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export default function LoginPage() {
  const router = useRouter();
  const { iniciarSesion } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true); setError("");
    try {
      const usuario = await iniciarSesion(email, password);
      const ruta = usuario.rol === "ADMIN" ? "admin" : usuario.rol === "MESA_PARTES" ? "mesa-partes" : usuario.rol === "AREA_TECNICA" ? "area-tecnica" : "gerencia";
      router.push(`/dashboard/${ruta}`);
    } catch (err: unknown) {
      setError("Correo o contraseña incorrectos.");
    } finally { setLoading(false); }
  }

  return <main className="grid min-h-screen lg:grid-cols-2">
    <section className="relative hidden overflow-hidden bg-semapach-navy text-white lg:flex lg:flex-col lg:justify-between lg:p-14">
      <motion.div animate={{ y: [0, -12, 0] }} transition={{ repeat: Infinity, duration: 5 }} className="absolute -left-20 top-32 h-72 w-72 rounded-full border-[48px] border-semapach-water/20" />
      <div className="relative z-10 flex items-center gap-3"><div className="grid h-12 w-12 place-items-center rounded-xl bg-white text-semapach-navy"><Droplets /></div><div><b>EPS SEMAPACH S.A.</b><p className="text-sm text-sky-200">Chincha Alta</p></div></div>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="relative z-10 max-w-lg">
        <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-sky-300">Transformación digital</p>
        <h1 className="text-5xl font-bold leading-tight">Gestión documental inteligente</h1>
        <p className="mt-5 text-lg text-slate-200">Trámites TUPA/MAPRO con trazabilidad, seguridad y asistencia de IA.</p>
      </motion.div>
      <p className="relative z-10 text-sm text-sky-100">D.S. N.º 085-2023-PCM · ISO 15489-1 · Ley N.º 29733</p>
    </section>
    <section className="flex items-center justify-center px-6 py-12">
      <motion.form onSubmit={submit} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="w-full max-w-md">
        <div className="mb-8"><h2 className="text-3xl font-bold text-semapach-navy">Iniciar sesión</h2><p className="mt-2 text-slate-500">Acceso al sistema institucional</p></div>
        <label className="mb-2 block text-sm font-semibold">Correo institucional</label>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mb-5 h-12 w-full rounded-lg border border-slate-300 px-4 outline-none focus:border-semapach-water focus:ring-2 focus:ring-sky-100" placeholder="usuario@semapach.gob.pe" />
        <label className="mb-2 block text-sm font-semibold">Contraseña</label>
        <div className="relative mb-2"><input type={visible ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 w-full rounded-lg border border-slate-300 px-4 pr-12 outline-none focus:border-semapach-water focus:ring-2 focus:ring-sky-100" /><button type="button" onClick={() => setVisible(!visible)} className="absolute right-3 top-3 text-slate-500" aria-label="Mostrar contraseña">{visible ? <EyeOff /> : <Eye />}</button></div>
        {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
        <button disabled={loading} className="mt-4 h-12 w-full rounded-lg bg-semapach-navy font-semibold text-white transition hover:bg-semapach-water disabled:opacity-60">{loading ? "Ingresando..." : "Ingresar"}</button>
        <div className="mt-6 flex items-center gap-2 rounded-lg border border-sky-100 bg-sky-50 p-3 text-xs text-slate-600"><ShieldCheck className="text-semapach-water" size={18} /><span>Conexión cifrada AWS TLS · Cumplimiento Ley N.º 29733</span></div>
      </motion.form>
    </section>
  </main>;
}
