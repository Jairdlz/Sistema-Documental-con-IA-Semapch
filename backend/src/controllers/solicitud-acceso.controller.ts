import { randomBytes } from "crypto";
import { EstadoSolicitud } from "@prisma/client";
import { NextFunction, Response, Request } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { supabaseAdmin } from "../config/supabase";
import { AuthRequest } from "../middlewares/auth.middleware";

const solicitudSchema = z.object({
  dni: z.string().regex(/^\d{8}$/, "El DNI debe tener exactamente 8 dígitos."),
  nombres: z.string().trim().min(2).max(100),
  apellidos: z.string().trim().min(2).max(100),
  emailInstitucional: z.string().trim().email().transform((email) => email.toLowerCase()),
  areaSolicitadaId: z.string().min(1),
  rolSolicitado: z.enum(["MESA_PARTES", "AREA_TECNICA", "GERENCIA"]),
  motivo: z.string().trim().min(10).max(1000),
});

const rechazoSchema = z.object({ observacionAdmin: z.string().trim().min(3).max(1000) });

export async function listarAreasPublicas(_req: Request, res: Response, next: NextFunction) {
  try {
    const areas = await prisma.area.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, siglas: true },
      orderBy: { nombre: "asc" },
    });
    res.json(areas);
  } catch (error) {
    next(error);
  }
}

export async function crearSolicitudAcceso(req: Request, res: Response, next: NextFunction) {
  const parsed = solicitudSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Revisa los datos del formulario.", errors: parsed.error.flatten() });
  }

  try {
    const [area, usuario, solicitudPendiente] = await Promise.all([
      prisma.area.findFirst({ where: { id: parsed.data.areaSolicitadaId, activo: true }, select: { id: true } }),
      prisma.usuario.findUnique({ where: { email: parsed.data.emailInstitucional }, select: { id: true } }),
      prisma.solicitudAcceso.findFirst({
        where: { emailInstitucional: parsed.data.emailInstitucional, estado: EstadoSolicitud.PENDIENTE },
        select: { id: true },
      }),
    ]);

    if (!area) return res.status(400).json({ message: "El área seleccionada no está disponible." });
    if (usuario) return res.status(409).json({ message: "Ya existe una cuenta con ese correo institucional." });
    if (solicitudPendiente) return res.status(409).json({ message: "Ya existe una solicitud pendiente para ese correo." });

    const solicitud = await prisma.solicitudAcceso.create({ data: parsed.data });
    res.status(201).json({
      message: "Solicitud enviada. El administrador revisará tus datos.",
      id: solicitud.id,
      estado: solicitud.estado,
    });
  } catch (error) {
    next(error);
  }
}

export async function listarSolicitudesAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const estado = z.nativeEnum(EstadoSolicitud).optional().safeParse(req.query.estado);
  if (!estado.success) return res.status(400).json({ message: "Estado de solicitud inválido." });

  try {
    const solicitudes = await prisma.solicitudAcceso.findMany({
      where: estado.data ? { estado: estado.data } : undefined,
      include: { areaSolicitada: { select: { id: true, nombre: true, siglas: true } } },
      orderBy: { createdAt: "asc" },
    });
    res.json(solicitudes);
  } catch (error) {
    next(error);
  }
}

export async function aprobarSolicitud(req: AuthRequest, res: Response, next: NextFunction) {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

  try {
    const solicitud = await prisma.solicitudAcceso.findUnique({
      where: { id },
      include: { areaSolicitada: true },
    });
    if (!solicitud) return res.status(404).json({ message: "Solicitud no encontrada." });
    if (solicitud.estado !== EstadoSolicitud.PENDIENTE) {
      return res.status(409).json({ message: "La solicitud ya fue revisada." });
    }

    const cuentaExistente = await prisma.usuario.findUnique({
      where: { email: solicitud.emailInstitucional },
      select: { id: true },
    });
    if (cuentaExistente) return res.status(409).json({ message: "Ya existe una cuenta Prisma para este correo." });

    const passwordTemporal = randomBytes(18).toString("base64url");
    const creada = await supabaseAdmin.auth.admin.createUser({
      email: solicitud.emailInstitucional,
      password: passwordTemporal,
      email_confirm: true,
      user_metadata: { nombres: solicitud.nombres, apellidos: solicitud.apellidos, dni: solicitud.dni },
    });
    if (creada.error) {
      console.error("[SUPABASE_AUTH_CREATE_USER]", creada.error.message);
      return res.status(502).json({ message: "No se pudo crear la cuenta en Supabase Auth.", detail: creada.error.message });
    }
    let resultado;
    try {
      resultado = await prisma.$transaction(async (tx) => {
        const actualizada = await tx.solicitudAcceso.updateMany({
          where: { id, estado: EstadoSolicitud.PENDIENTE },
          data: { estado: EstadoSolicitud.APROBADA, revisadoPorId: req.user!.id, observacionAdmin: null },
        });
        if (actualizada.count !== 1) throw new Error("La solicitud ya fue revisada por otro administrador.");

        const usuario = await tx.usuario.create({
          data: {
            authUserId: creada.data.user.id,
            dni: solicitud.dni,
            nombres: solicitud.nombres,
            apellidos: solicitud.apellidos,
            email: solicitud.emailInstitucional,
            rol: solicitud.rolSolicitado,
            areaId: solicitud.areaSolicitadaId,
          },
          select: { id: true, dni: true, nombres: true, apellidos: true, email: true, rol: true, areaId: true },
        });
        await tx.auditLog.create({
          data: {
            usuarioId: req.user!.id,
            accion: "SOLICITUD_ACCESO_APROBADA",
            entidad: "SolicitudAcceso",
            detalle: `Solicitud ${solicitud.id} aprobada para ${solicitud.emailInstitucional}`,
            ipAddress: req.ip || "unknown",
          },
        });
        return usuario;
      });
    } catch (error) {
      try {
        const eliminacion = await supabaseAdmin.auth.admin.deleteUser(creada.data.user.id);
        if (eliminacion.error) console.error("[SUPABASE_AUTH_ROLLBACK]", eliminacion.error.message);
      } catch (rollbackError) {
        console.error("[SUPABASE_AUTH_ROLLBACK]", rollbackError instanceof Error ? rollbackError.message : rollbackError);
      }
      return next(error);
    }

    res.json({
      message: "Solicitud aprobada y cuenta creada. Entrega la contraseña temporal de forma segura.",
      usuario: resultado,
      passwordTemporal,
    });
  } catch (error) {
    next(error);
  }
}

export async function rechazarSolicitud(req: AuthRequest, res: Response, next: NextFunction) {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const parsed = rechazoSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Incluye una observación para el rechazo." });

  try {
    const solicitud = await prisma.solicitudAcceso.findUnique({ where: { id }, select: { id: true, estado: true } });
    if (!solicitud) return res.status(404).json({ message: "Solicitud no encontrada." });
    if (solicitud.estado !== EstadoSolicitud.PENDIENTE) {
      return res.status(409).json({ message: "La solicitud ya fue revisada." });
    }

    await prisma.$transaction(async (tx) => {
      const actualizada = await tx.solicitudAcceso.updateMany({
        where: { id, estado: EstadoSolicitud.PENDIENTE },
        data: {
          estado: EstadoSolicitud.RECHAZADA,
          revisadoPorId: req.user!.id,
          observacionAdmin: parsed.data.observacionAdmin,
        },
      });
      if (actualizada.count !== 1) throw new Error("La solicitud ya fue revisada por otro administrador.");
      await tx.auditLog.create({
        data: {
          usuarioId: req.user!.id,
          accion: "SOLICITUD_ACCESO_RECHAZADA",
          entidad: "SolicitudAcceso",
          detalle: `Solicitud ${solicitud.id} rechazada: ${parsed.data.observacionAdmin}`,
          ipAddress: req.ip || "unknown",
        },
      });
    });

    res.json({ message: "Solicitud rechazada." });
  } catch (error) {
    next(error);
  }
}
