import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

export interface AuthRequest extends Request {
  user?: { id: string; rol: string; areaId: string };
}

export function authenticateJWT(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  if (!token) return res.status(401).json({ message: "Token requerido" });
  try {
    req.user = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthRequest["user"];
    next();
  } catch {
    res.status(401).json({ message: "Token inválido o expirado" });
  }
}
