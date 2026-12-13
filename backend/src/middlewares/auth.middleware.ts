import { NextFunction, Request, Response } from "express";
import { EstadoSolicitud } from "@prisma/client";
import { prisma } from "../config/prisma";
import { supabaseAdmin } from "../config/supabase";

export interface AuthRequest extends Request {
  user?: {
    id: string;
    authUserId: string;
    dni: string;
    nombres: string;
    apellidos: string;
    rol: string;
    areaId: string;
    email: string;
    area: { id: string; nombre: string; siglas: string };
  };
}

export async function authenticateJWT(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  if (!token) return res.status(401).json({ message: "Token requerido" });

  let authUser: Awaited<ReturnType<typeof supabaseAdmin.auth.getUser>>["data"]["user"];
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error) {
      if (error.status === 401 || error.status === 403) {
        return res.status(401).json({ message: "Token inválido o expirado" });
      }
      console.error("Error validando sesión con Supabase Auth:", error.status, error.message);
      return res.status(503).json({ message: "Supabase Auth no está disponible para validar la sesión." });
    }
    if (!data.user) return res.status(401).json({ message: "Token inválido o expirado" });
    authUser = data.user;
  } catch (error) {
    console.error("No se pudo contactar con Supabase Auth:", error instanceof Error ? error.message : error);
    return res.status(503).json({ message: "No se pudo contactar con Supabase Auth para validar la sesión." });
  }

  try {
    const email = authUser.email?.trim().toLowerCase();
    if (!email) return res.status(403).json({ message: "La cuenta de Supabase no tiene un correo asociado." });

    let usuario = await prisma.usuario.findUnique({ where: { authUserId: authUser.id }, include: { area: true } });
    if (!usuario) {
      const existingByEmail = await prisma.usuario.findUnique({ where: { email }, include: { area: true } });
      if (existingByEmail) {
        if (existingByEmail.authUserId !== authUser.id) {
          return res.status(409).json({ message: "El correo ya está asociado a otro usuario. Solicite al administrador que sincronice la cuenta." });
        }
        usuario = existingByEmail;
      }
    }

    if (!usuario) {
      const esAdminInicial = email === "admin@semapach.gob.pe";
      const solicitudAprobada = esAdminInicial ? null : await prisma.solicitudAcceso.findFirst({
        where: { emailInstitucional: email, estado: EstadoSolicitud.APROBADA },
        include: { areaSolicitada: true },
      });
      if (!esAdminInicial && !solicitudAprobada) {
        return res.status(403).json({ message: "La cuenta no tiene una solicitud de acceso aprobada." });
      }

      const area = solicitudAprobada?.areaSolicitada ?? await prisma.area.upsert({
        where: { id: "MDP" },
        update: {},
        create: { id: "MDP", nombre: "Mesa de Partes", siglas: "MDP" },
      });
      const metadata = authUser.user_metadata ?? {};
      const nombreCompleto = typeof metadata.full_name === "string" ? metadata.full_name.trim().split(/\s+/) : [];
      usuario = await prisma.usuario.create({
        data: {
          authUserId: authUser.id,
          email,
          dni: solicitudAprobada?.dni ?? (typeof metadata.dni === "string" ? metadata.dni : authUser.id.slice(0, 8)),
          nombres: solicitudAprobada?.nombres ?? (typeof metadata.nombres === "string" ? metadata.nombres : nombreCompleto[0] ?? "Usuario"),
          apellidos: solicitudAprobada?.apellidos ?? (typeof metadata.apellidos === "string" ? metadata.apellidos : nombreCompleto.slice(1).join(" ") || "SEMAPACH"),
          rol: esAdminInicial ? "ADMIN" : solicitudAprobada!.rolSolicitado,
          areaId: area.id,
        },
        include: { area: true },
      });
    }
    if (!usuario.activo) return res.status(403).json({ message: "La cuenta de usuario está inactiva" });
    req.user = {
      id: usuario.id,
      authUserId: usuario.authUserId,
      dni: usuario.dni,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      rol: usuario.rol,
      areaId: usuario.areaId,
      email: usuario.email,
      area: { id: usuario.area.id, nombre: usuario.area.nombre, siglas: usuario.area.siglas },
    };
    next();
  } catch (error) {
    next(error);
  }
}
