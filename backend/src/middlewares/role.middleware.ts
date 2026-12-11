import { NextFunction, Response } from "express";
import { AuthRequest } from "./auth.middleware";

export function authorizeRoles(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.rol)) {
      return res.status(403).json({ message: "No tiene permisos para esta acción" });
    }
    next();
  };
}
