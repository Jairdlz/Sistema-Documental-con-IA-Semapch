import "./globals.css";
import { AuthProvider } from "../context/AuthContext";
import { Toaster } from "sonner";

export const metadata = { title: "SEMAPACH | Gestión Documentaria", description: "Sistema de gestión documental con IA" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body><AuthProvider>{children}<Toaster position="top-right" richColors /></AuthProvider></body></html>;
}
