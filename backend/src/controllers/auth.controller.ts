import { Request, Response } from "express";
import { AuthRequest } from "../middlewares/auth.middleware";

export function meController(req: AuthRequest, res: Response) {
  if (!req.user) return res.status(401).json({ message: "Sesión requerida" });
  res.json({ usuario: req.user });
}

export function loginController(_req: Request, res: Response) {
  res.status(410).json({ message: "El inicio de sesión debe realizarse desde Supabase Auth en el frontend" });
}

export function logoutController(_req: Request, res: Response) {
  res.status(410).json({ message: "El cierre de sesión debe realizarse con supabase.auth.signOut()" });
}
