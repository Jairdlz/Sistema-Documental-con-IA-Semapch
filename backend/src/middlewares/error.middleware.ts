import { NextFunction, Request, Response } from "express";
import multer from "multer";
import { getPrismaErrorDetails, logPrismaError } from "../utils/prisma-error";
import { UploadValidationError } from "./upload.middleware";

export function errorMiddleware(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof multer.MulterError) {
    const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return res.status(status).json({
      message: err.code === "LIMIT_FILE_SIZE" ? "El archivo supera el límite de 10 MB." : "No se pudo procesar el archivo enviado.",
    });
  }
  if (err instanceof UploadValidationError) {
    return res.status(err.statusCode).json({ message: err.message });
  }

  const details = getPrismaErrorDetails(err);

  if (details.isPrismaError) {
    const prismaCode = details.code ?? "DATABASE_CONNECTION_ERROR";
    logPrismaError(err);
    const developmentDetail = process.env.NODE_ENV === "development"
      ? { detail: details.code ?? details.message }
      : {};

    if (prismaCode === "EADDRNOTALLOWED") {
      return res.status(503).json({
        message: "Supabase rechazó la conexión: la IP de salida del servidor no está permitida en Database Network Restrictions.",
        ...developmentDetail,
      });
    }

    if (prismaCode === "P2021" || prismaCode === "P2022") {
      return res.status(503).json({
        message: `El esquema de la base de datos está incompleto (${prismaCode}). Ejecuta "npm run prisma:db:push" en backend.`,
        ...developmentDetail,
      });
    }

    if (["P1001", "P1002", "P1008", "P1017", "DATABASE_CONNECTION_ERROR"].includes(prismaCode)) {
      return res.status(503).json({
        message: `No se puede conectar a Supabase PostgreSQL (${prismaCode}). Verifica DATABASE_URL, DIRECT_URL y la conectividad.`,
        ...developmentDetail,
      });
    }

    if (prismaCode === "P1000") {
      return res.status(503).json({
        message: "Supabase PostgreSQL rechazó las credenciales de conexión (P1000). Verifica la contraseña en DATABASE_URL y DIRECT_URL.",
        ...developmentDetail,
      });
    }

    if (prismaCode === "P2002") {
      return res.status(409).json({ message: "El registro ya existe (P2002).", ...developmentDetail });
    }

    if (prismaCode === "P2025") {
      return res.status(404).json({ message: "No se encontró el registro solicitado (P2025).", ...developmentDetail });
    }

    return res.status(500).json({
      message: `Error de base de datos (${prismaCode}).`,
      ...developmentDetail,
    });
  }

  console.error("[UNHANDLED_ERROR]", err);
  res.status(500).json({
    message: "Error interno del servidor",
    ...(process.env.NODE_ENV === "development" && err instanceof Error ? { detail: err.message } : {}),
  });
}
