import { Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { AuthRequest } from "../middlewares/auth.middleware";

const tupaSchema = z.object({
  codigoTupa: z.string().trim().min(2).max(80),
  nombre: z.string().trim().min(3).max(200),
  descripcion: z.string().trim().min(3).max(1000),
  requisitos: z.array(z.string().trim().min(1).max(300)).min(1).max(50),
  plazoDiasHabiles: z.coerce.number().int().min(1).max(365),
  areaDestinoDefaultId: z.string().min(1),
  activo: z.boolean().optional(),
});

const tupaUpdateSchema = tupaSchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: "Debes enviar al menos un campo para actualizar.",
});

export async function listarCategoriasTupa(req: AuthRequest, res: Response) {
  const includeInactive = req.user!.rol === "ADMIN" && req.query.incluirInactivas === "true";
  const categorias = await prisma.categoriaTupa.findMany({
    where: includeInactive ? {} : { activo: true },
    include: { areaDestinoDefault: { select: { id: true, nombre: true, siglas: true } } },
    orderBy: { codigoTupa: "asc" },
  });
  const areas = await prisma.area.findMany({ where: { activo: true }, select: { id: true, nombre: true, siglas: true }, orderBy: { nombre: "asc" } });
  res.json({ categorias, areas });
}

function paramId(req: AuthRequest) {
  const id = req.params.id;
  return Array.isArray(id) ? id[0] : id;
}

function logTupaAudit(tx: Prisma.TransactionClient, req: AuthRequest, action: string, id: string, detail: string) {
  return tx.auditLog.create({
    data: {
      usuarioId: req.user!.id,
      accion: action,
      entidad: "CategoriaTupa",
      detalle: `${id}: ${detail}`,
      ipAddress: req.ip ?? "unknown",
    },
  });
}

export async function crearCategoriaTupa(req: AuthRequest, res: Response) {
  const parsed = tupaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Datos de categoría TUPA inválidos.", errors: parsed.error.flatten() });
  const area = await prisma.area.findFirst({ where: { id: parsed.data.areaDestinoDefaultId, activo: true } });
  if (!area) return res.status(400).json({ message: "Selecciona un área de destino activa." });
  const { activo = true, codigoTupa, nombre, descripcion, requisitos, plazoDiasHabiles, areaDestinoDefaultId } = parsed.data;
  const categoria = await prisma.$transaction(async (tx) => {
    const created = await tx.categoriaTupa.create({
      data: { codigoTupa, nombre, descripcion, requisitos, plazoDiasHabiles, areaDestinoDefaultId, activo },
    });
    await logTupaAudit(tx, req, "CREAR", created.id, created.codigoTupa);
    return created;
  });
  res.status(201).json(categoria);
}

export async function actualizarCategoriaTupa(req: AuthRequest, res: Response) {
  const parsed = tupaUpdateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Datos de actualización inválidos.", errors: parsed.error.flatten() });
  if (parsed.data.areaDestinoDefaultId) {
    const area = await prisma.area.findFirst({ where: { id: parsed.data.areaDestinoDefaultId, activo: true } });
    if (!area) return res.status(400).json({ message: "Selecciona un área de destino activa." });
  }
  const categoria = await prisma.$transaction(async (tx) => {
    const updated = await tx.categoriaTupa.update({ where: { id: paramId(req) }, data: parsed.data });
    await logTupaAudit(tx, req, "ACTUALIZAR", updated.id, updated.codigoTupa);
    return updated;
  });
  res.json(categoria);
}

export async function desactivarCategoriaTupa(req: AuthRequest, res: Response) {
  const categoria = await prisma.$transaction(async (tx) => {
    const updated = await tx.categoriaTupa.update({ where: { id: paramId(req) }, data: { activo: false } });
    await logTupaAudit(tx, req, "DESACTIVAR", updated.id, updated.codigoTupa);
    return updated;
  });
  res.json(categoria);
}
