import { NextFunction, Response } from "express";
import { z } from "zod";
import { RolUsuario } from "@prisma/client";
import { prisma } from "../config/prisma";
import { supabaseAdmin } from "../config/supabase";
import { AuthRequest } from "../middlewares/auth.middleware";
import { sincronizarUsuariosSupabase, UserSyncError } from "../services/auth-user-sync.service";

const usuarioSchema = z.object({
  dni: z.string().regex(/^\d{8}$/, "El DNI debe tener ocho dígitos."),
  nombres: z.string().min(2),
  apellidos: z.string().min(2),
  email: z.string().trim().email().transform((email) => email.toLowerCase()),
  password: z.string().min(12),
  rol: z.enum(["ADMIN", "MESA_PARTES", "AREA_TECNICA", "GERENCIA"]),
  areaId: z.string(),
  activo: z.boolean().optional(),
});

export async function listarUsuarios(_req: AuthRequest, res: Response, next: NextFunction) {
  try {
    await sincronizarUsuariosSupabase();
    const usuarios = await prisma.usuario.findMany({ include: { area: true }, orderBy: { createdAt: "desc" } });
    res.json(usuarios);
  } catch (error) {
    if (error instanceof UserSyncError) {
      console.error("[AUTH_USER_SYNC_ERROR]", error.message);
      return res.status(error.statusCode).json({ message: error.message });
    }
    next(error);
  }
}

export async function crearUsuario(req: AuthRequest, res: Response) {
  const parsed = usuarioSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", errors: parsed.error.flatten() });

  const { password, ...perfil } = parsed.data;
  const [usuarioPorDni, usuarioPorEmail] = await Promise.all([
    prisma.usuario.findFirst({ where: { dni: perfil.dni }, select: { id: true } }),
    prisma.usuario.findFirst({
      where: { email: { equals: perfil.email, mode: "insensitive" } },
      select: { id: true },
    }),
  ]);
  if (usuarioPorDni) return res.status(409).json({ message: "Ya existe un usuario registrado con ese DNI." });
  if (usuarioPorEmail) return res.status(409).json({ message: "Ya existe un usuario registrado con ese correo." });
  const area = await prisma.area.findFirst({ where: { id: perfil.areaId, activo: true } });
  if (!area) return res.status(400).json({ message: "El área seleccionada no existe o está inactiva." });
  const creado = await supabaseAdmin.auth.admin.createUser({
    email: perfil.email,
    password,
    email_confirm: true,
    user_metadata: {
      dni: perfil.dni,
      nombres: perfil.nombres,
      apellidos: perfil.apellidos,
      rol: perfil.rol,
      areaId: perfil.areaId,
    },
  });
  if (creado.error) {
    console.error("[SUPABASE_AUTH_ADMIN_ERROR]", {
      status: creado.error.status,
      message: creado.error.message,
    });
    if (/valid bearer token/i.test(creado.error.message)) {
      return res.status(502).json({
        message: "Supabase rechazó la clave de servidor. Verifica SUPABASE_SERVICE_ROLE_KEY y que SUPABASE_URL apunte al mismo proyecto en backend/.env; luego reinicia el backend.",
      });
    }
    return res.status(502).json({ message: `Supabase Auth no pudo crear la cuenta: ${creado.error.message}` });
  }

  try {
    const usuario = await prisma.$transaction(async (tx) => {
      const created = await tx.usuario.create({
        data: {
          authUserId: creado.data.user.id,
          dni: perfil.dni,
          nombres: perfil.nombres,
          apellidos: perfil.apellidos,
          email: perfil.email,
          rol: perfil.rol as RolUsuario,
          areaId: perfil.areaId,
          activo: perfil.activo ?? true,
        },
      });
      await tx.auditLog.create({
        data: {
          usuarioId: req.user!.id,
          accion: "CREAR_USUARIO",
          entidad: "Usuario",
          detalle: `Se creó la cuenta ${created.email} con rol ${created.rol}.`,
          ipAddress: req.ip || "unknown",
        },
      });
      return created;
    });
    return res.status(201).json({ message: "Usuario creado correctamente en Supabase Auth y Prisma.", usuario });
  } catch (error) {
    let rollbackFailed = false;
    try {
      const { error: rollbackError } = await supabaseAdmin.auth.admin.deleteUser(creado.data.user.id);
      if (rollbackError) {
        rollbackFailed = true;
        console.error("[AUTH_USER_ROLLBACK_ERROR]", rollbackError);
      }
    } catch (rollbackError) {
      rollbackFailed = true;
      console.error("[AUTH_USER_ROLLBACK_ERROR]", rollbackError);
    }
    const detail = error instanceof Error ? error.message : String(error);
    console.error("[PRISMA_USER_CREATE_ERROR]", error);
    return res.status(500).json({
      message: rollbackFailed
        ? `${detail} No se pudo eliminar la cuenta Auth creada; requiere limpieza manual.`
        : detail,
    });
  }
}

export async function actualizarUsuario(req: AuthRequest, res: Response) {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const parsed = usuarioSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", errors: parsed.error.flatten() });
  const usuario = await prisma.usuario.findUnique({ where: { id } });
  if (!usuario) return res.status(404).json({ message: "Usuario no encontrado" });

  if (parsed.data.email && parsed.data.email !== usuario.email) {
    const emailOcupado = await prisma.usuario.findFirst({
      where: { email: { equals: parsed.data.email, mode: "insensitive" }, NOT: { id } },
      select: { id: true },
    });
    if (emailOcupado) return res.status(409).json({ message: "Ya existe otro usuario con ese correo." });
  }
  if (parsed.data.areaId) {
    const area = await prisma.area.findFirst({ where: { id: parsed.data.areaId, activo: true } });
    if (!area) return res.status(400).json({ message: "El área seleccionada no existe o está inactiva." });
  }

  const authUpdate: { ban_duration?: string; email?: string; email_confirm?: boolean } = {};
  if (parsed.data.activo !== undefined) authUpdate.ban_duration = parsed.data.activo ? "none" : "876000h";
  if (parsed.data.email && parsed.data.email !== usuario.email) {
    authUpdate.email = parsed.data.email;
    authUpdate.email_confirm = true;
  }
  if (Object.keys(authUpdate).length) {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(usuario.authUserId, authUpdate);
    if (error) return res.status(400).json({ message: `No se pudo actualizar la cuenta de autenticación: ${error.message}` });
  }
  const actualizado = await prisma.$transaction(async (tx) => {
    const updated = await tx.usuario.update({
      where: { id },
      data: {
        dni: parsed.data.dni,
        nombres: parsed.data.nombres,
        apellidos: parsed.data.apellidos,
        email: parsed.data.email,
        rol: parsed.data.rol as RolUsuario | undefined,
        areaId: parsed.data.areaId,
        activo: parsed.data.activo,
      },
    });
    await tx.auditLog.create({
      data: {
        usuarioId: req.user!.id,
        accion: "ACTUALIZAR_USUARIO",
        entidad: "Usuario",
        detalle: `Se actualizó la cuenta ${updated.email}.`,
        ipAddress: req.ip || "unknown",
      },
    });
    return updated;
  });
  res.json(actualizado);
}
