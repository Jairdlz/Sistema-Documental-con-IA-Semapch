import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";
import { login } from "../services/auth.service";

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(8) });

export async function loginController(req: Request, res: Response) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", errors: parsed.error.flatten() });
  try {
    const ipAddress = req.ip ?? "unknown";
    const result = await login(parsed.data.email, parsed.data.password, ipAddress);
    res.cookie("refreshToken", result.refreshToken, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "strict", maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.json({ accessToken: result.accessToken, usuario: result.usuario });
  } catch (error) {
    res.status(401).json({ message: error instanceof Error ? error.message : "No autorizado" });
  }
}

export function refreshController(req: Request, res: Response) {
  const token = req.cookies?.refreshToken;
  if (!token) return res.status(401).json({ message: "Sesión requerida" });
  try {
    const payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as { id: string; rol: string; areaId: string };
    const accessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: "15m" });
    res.json({ accessToken });
  } catch {
    res.status(401).json({ message: "Sesión vencida" });
  }
}

export function logoutController(_req: Request, res: Response) {
  res.clearCookie("refreshToken");
  res.json({ message: "Sesión cerrada" });
}
