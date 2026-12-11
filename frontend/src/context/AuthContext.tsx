"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { api } from "../services/api";
import type { Usuario } from "../types";

interface AuthContextValue {
  usuario: Usuario | null;
  iniciarSesion: (email: string, password: string) => Promise<Usuario>;
  cerrarSesion: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  async function iniciarSesion(email: string, password: string) {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("semapach_access", data.accessToken);
    setUsuario(data.usuario);
    return data.usuario as Usuario;
  }
  function cerrarSesion() {
    localStorage.removeItem("semapach_access");
    setUsuario(null);
  }
  return <AuthContext.Provider value={{ usuario, iniciarSesion, cerrarSesion }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return value;
}
