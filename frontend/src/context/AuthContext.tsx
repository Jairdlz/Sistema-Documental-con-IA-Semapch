"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Usuario } from "../types";

interface AuthContextValue {
  usuario: Usuario | null;
  cargando: boolean;
  establecerUsuario: (usuario: Usuario | null) => void;
  cerrarSesion: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then(async (response) => {
        const data = await response.json() as { usuario: Usuario | null; message?: string };
        if (!response.ok) throw new Error(data.message ?? "No se pudo consultar la sesión.");
        if (active) setUsuario(data.usuario);
      })
      .catch(() => {
        if (active) setUsuario(null);
      })
      .finally(() => {
        if (active) setCargando(false);
      });
    const handleSessionEnded = () => {
      if (active) {
        setUsuario(null);
        setCargando(false);
      }
    };
    window.addEventListener("semapach:session-ended", handleSessionEnded);
    return () => {
      active = false;
      window.removeEventListener("semapach:session-ended", handleSessionEnded);
    };
  }, []);

  async function cerrarSesion() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message ?? "No se pudo cerrar la sesión.");
    setUsuario(null);
  }
  return <AuthContext.Provider value={{ usuario, cargando, establecerUsuario: setUsuario, cerrarSesion }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return value;
}
