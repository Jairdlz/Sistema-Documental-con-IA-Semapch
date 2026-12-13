import { EstadoExpediente, Prisma } from "@prisma/client";
import { Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { AuthRequest } from "../middlewares/auth.middleware";
import { createDocumentSignedUrl, removeStoredDocument, uploadDocument } from "../services/storage.service";
import { validateDocumentSignature } from "../middlewares/upload.middleware";
import { calcularPlazoTupa } from "../utils/plazo-tupa";

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  estado: z.nativeEnum(EstadoExpediente).optional(),
  areaId: z.string().optional(),
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional(),
}).superRefine((value, context) => {
  if (value.desde && value.hasta && value.desde > value.hasta) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["hasta"], message: "La fecha final debe ser posterior o igual a la fecha inicial." });
  }
});

function scopeForUser(req: AuthRequest): Prisma.ExpedienteWhereInput {
  return req.user!.rol === "AREA_TECNICA" ? { areaActualId: req.user!.areaId } : {};
}

function expeditionAccessFilter(req: AuthRequest, id: string): Prisma.ExpedienteWhereInput {
  return { id, ...scopeForUser(req) };
}

function expedienteId(req: AuthRequest) {
  const id = req.params.id;
  return Array.isArray(id) ? id[0] ?? "" : id ?? "";
}

export async function listarExpedientes(req: AuthRequest, res: Response) {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ message: "Filtros de búsqueda inválidos.", errors: parsed.error.flatten() });
  const { page, limit, search, estado, areaId, desde, hasta } = parsed.data;
  const hastaFinDeDia = hasta ? new Date(hasta) : undefined;
  hastaFinDeDia?.setHours(23, 59, 59, 999);
  const where: Prisma.ExpedienteWhereInput = {
    ...scopeForUser(req),
    ...(estado ? { estado } : {}),
    ...(areaId && ["ADMIN", "GERENCIA"].includes(req.user!.rol) ? { areaActualId: areaId } : {}),
    ...(desde || hastaFinDeDia ? { fechaIngreso: { ...(desde ? { gte: desde } : {}), ...(hastaFinDeDia ? { lte: hastaFinDeDia } : {}) } } : {}),
    ...(search ? {
      OR: [
        { codigoExpediente: { contains: search, mode: "insensitive" } },
        { solicitanteNombre: { contains: search, mode: "insensitive" } },
        { solicitanteDniRuc: { contains: search, mode: "insensitive" } },
        { asunto: { contains: search, mode: "insensitive" } },
      ],
    } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.expediente.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        areaActual: true,
        analisisIA: { include: { categoriaFinal: true, categoriaSugerida: true } },
      },
      orderBy: { fechaIngreso: "desc" },
    }),
    prisma.expediente.count({ where }),
  ]);
  const itemsConPlazo = items.map((item) => {
    const plazoDiasHabiles = item.analisisIA?.categoriaFinal?.plazoDiasHabiles
      ?? item.analisisIA?.categoriaSugerida?.plazoDiasHabiles;
    return {
      ...item,
      plazoTupa: calcularPlazoTupa(item.fechaIngreso, plazoDiasHabiles, item.estado),
      plazoDiasHabiles: plazoDiasHabiles ?? null,
    };
  });
  res.json({ items: itemsConPlazo, page, limit, total, totalPages: Math.ceil(total / limit) });
}

export async function obtenerExpediente(req: AuthRequest, res: Response) {
  const id = expedienteId(req);
  const expediente = await prisma.expediente.findFirst({
    where: expeditionAccessFilter(req, id),
    include: {
      areaActual: true,
      analisisIA: { include: { categoriaSugerida: true, categoriaFinal: true, revisadoPor: { select: { nombres: true, apellidos: true } } } },
      historial: {
        include: {
          areaOrigen: { select: { id: true, nombre: true, siglas: true } },
          areaDestino: { select: { id: true, nombre: true, siglas: true } },
          usuario: { select: { nombres: true, apellidos: true, rol: true } },
        },
        orderBy: { timestamp: "asc" },
      },
    },
  });
  if (!expediente) return res.status(404).json({ message: "Expediente no encontrado o no tiene acceso." });
  const [documentoUrl, historial] = await Promise.all([
    createDocumentSignedUrl(expediente.storagePath),
    Promise.all(expediente.historial.map(async ({ adjuntoStoragePath, ...entry }) => ({
      ...entry,
      adjuntoUrl: adjuntoStoragePath ? await createDocumentSignedUrl(adjuntoStoragePath) : null,
    }))),
  ]);
  res.json({ ...expediente, documentoUrl, historial });
}

const validarSchema = z.object({
  categoriaFinalId: z.string().min(1),
  areaDestinoId: z.string().min(1).optional(),
  requisitosFaltantes: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  comentario: z.string().trim().max(1000).optional(),
});

export async function validarClasificacion(req: AuthRequest, res: Response) {
  const parsed = validarSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "La categoría final no es válida.", errors: parsed.error.flatten() });
  const id = expedienteId(req);
  if (!id) return res.status(400).json({ message: "Identificador de expediente inválido." });
  const accessFilter: Prisma.ExpedienteWhereInput = req.user!.rol === "ADMIN"
    ? { id }
    : req.user!.rol === "MESA_PARTES"
      ? { id, areaActualId: req.user!.areaId }
      : { id, usuarioRegistroId: req.user!.id };
  const [expediente, categoriaFinal] = await Promise.all([
    prisma.expediente.findFirst({
      where: accessFilter,
      include: { analisisIA: true, areaActual: true },
    }),
    prisma.categoriaTupa.findFirst({
      where: { id: parsed.data.categoriaFinalId, activo: true },
      include: { areaDestinoDefault: true },
    }),
  ]);
  if (!expediente) return res.status(404).json({ message: "Expediente no encontrado o no tiene acceso." });
  if (!expediente.analisisIA) return res.status(409).json({ message: "El expediente no tiene un análisis de IA para validar." });
  if (expediente.estado !== EstadoExpediente.RECIBIDO && expediente.estado !== EstadoExpediente.OBSERVADO) {
    return res.status(409).json({ message: "La clasificación de este expediente ya fue confirmada." });
  }
  if (!categoriaFinal) return res.status(400).json({ message: "La categoría TUPA seleccionada no está activa." });
  const requisitosFaltantes = parsed.data.requisitosFaltantes ?? expediente.analisisIA.requisitosFaltantes;
  const requiereSubsanacion = requisitosFaltantes.length > 0;
  const areaDestino = requiereSubsanacion ? expediente.areaActualId : parsed.data.areaDestinoId ?? categoriaFinal.areaDestinoDefaultId;
  const area = await prisma.area.findFirst({ where: { id: areaDestino, activo: true } });
  if (!area) return res.status(400).json({ message: "El área de destino no existe o está inactiva." });
  const nuevoEstado = requiereSubsanacion ? EstadoExpediente.OBSERVADO : EstadoExpediente.DERIVADO;
  const fueCorregido = expediente.analisisIA.categoriaSugeridaId !== categoriaFinal.id;
  const fechaDerivacion = nuevoEstado === EstadoExpediente.DERIVADO ? new Date() : null;

  const actualizado = await prisma.$transaction(async (tx) => {
    const updated = await tx.expediente.update({
      where: { id },
      data: {
        estado: nuevoEstado,
        areaActualId: areaDestino,
        ...(fechaDerivacion ? {
          fechaDerivacion,
          duracionSegundos: Math.max(0, Math.round((fechaDerivacion.getTime() - (expediente.fechaInicioProceso ?? expediente.fechaIngreso).getTime()) / 1000)),
        } : {}),
      },
      include: { areaActual: true, analisisIA: { include: { categoriaSugerida: true, categoriaFinal: true } } },
    });
    await tx.analisisIA.update({
      where: { expedienteId: id },
      data: {
        categoriaFinalId: categoriaFinal.id,
        fueCorregido,
        requisitosFaltantes,
        revisadoPorId: req.user!.id,
        fechaRevision: new Date(),
      },
    });
    await tx.historialFlujo.create({
      data: {
        expedienteId: id,
        areaOrigenId: expediente.areaActualId,
        areaDestinoId: areaDestino,
        usuarioId: req.user!.id,
        accion: nuevoEstado,
        comentario: parsed.data.comentario ?? (requiereSubsanacion ? "Se requieren documentos o datos adicionales." : `Clasificación confirmada: ${categoriaFinal.nombre}.`),
      },
    });
    await tx.auditLog.create({
      data: {
        usuarioId: req.user!.id,
        accion: "VALIDAR_CLASIFICACION_IA",
        entidad: "Expediente",
        detalle: `${expediente.codigoExpediente}: categoría ${categoriaFinal.codigoTupa}; corregida=${fueCorregido}.`,
        ipAddress: req.ip ?? "unknown",
      },
    });
    return updated;
  });
  res.json({ expediente: actualizado, fueCorregido, estado: nuevoEstado });
}

const atenderSchema = z.object({
  estado: z.enum(["EN_INSPECCION", "PENDIENTE_APROBACION"]),
  comentario: z.string().trim().max(5000).optional(),
});

export async function atenderExpediente(req: AuthRequest, res: Response) {
  const parsed = atenderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Datos de atención inválidos." });
  const id = expedienteId(req);
  if (!id) return res.status(400).json({ message: "Identificador de expediente inválido." });
  const expediente = await prisma.expediente.findFirst({ where: expeditionAccessFilter(req, id) });
  if (!expediente) return res.status(404).json({ message: "Expediente no encontrado o no tiene acceso." });
  if (expediente.estado !== EstadoExpediente.DERIVADO && expediente.estado !== EstadoExpediente.EN_INSPECCION) {
    return res.status(409).json({ message: "El expediente no está derivado para atención técnica." });
  }
  if (parsed.data.estado === "PENDIENTE_APROBACION" && !parsed.data.comentario?.trim()) {
    return res.status(400).json({ message: "Agrega el informe técnico antes de enviar el expediente a Gerencia." });
  }
  if (req.file) validateDocumentSignature(req.file);
  let adjuntoStoragePath: string | null = null;
  if (req.file) adjuntoStoragePath = await uploadDocument(`informes/${new Date().getFullYear()}/${expediente.codigoExpediente}`, req.file);
  try {
    const actualizado = await prisma.$transaction(async (tx) => {
      const updated = await tx.expediente.update({
        where: { id },
        data: { estado: parsed.data.estado },
        include: { areaActual: true },
      });
      await tx.historialFlujo.create({
        data: {
          expedienteId: id,
          areaOrigenId: expediente.areaActualId,
          areaDestinoId: expediente.areaActualId,
          usuarioId: req.user!.id,
          accion: parsed.data.estado,
          comentario: parsed.data.comentario,
          adjuntoStoragePath,
        },
      });
      await tx.auditLog.create({
        data: {
          usuarioId: req.user!.id,
          accion: parsed.data.estado,
          entidad: "Expediente",
          detalle: `${expediente.codigoExpediente}: ${parsed.data.estado}.`,
          ipAddress: req.ip ?? "unknown",
        },
      });
      return updated;
    });
    res.json({ expediente: actualizado });
  } catch (error) {
    if (adjuntoStoragePath) {
      try {
        await removeStoredDocument(adjuntoStoragePath);
      } catch (cleanupError) {
        console.error("[STORAGE_CLEANUP_ERROR]", cleanupError);
      }
    }
    throw error;
  }
}

export async function aprobarExpediente(req: AuthRequest, res: Response) {
  const id = expedienteId(req);
  if (!id) return res.status(400).json({ message: "Identificador de expediente inválido." });
  const expediente = await prisma.expediente.findUnique({ where: { id } });
  if (!expediente) return res.status(404).json({ message: "Expediente no encontrado." });
  if (expediente.estado !== EstadoExpediente.PENDIENTE_APROBACION) {
    return res.status(409).json({ message: "El expediente no está pendiente de aprobación de Gerencia." });
  }

  const fechaFinProceso = new Date();
  const aprobado = await prisma.$transaction(async (tx) => {
    const updated = await tx.expediente.updateMany({
      where: { id, estado: EstadoExpediente.PENDIENTE_APROBACION },
      data: {
        estado: EstadoExpediente.ATENDIDO,
        fechaFinProceso,
        duracionSegundos: Math.max(
          0,
          Math.round((fechaFinProceso.getTime() - (expediente.fechaInicioProceso ?? expediente.fechaIngreso).getTime()) / 1000),
        ),
      },
    });
    if (updated.count !== 1) return null;
    await tx.historialFlujo.create({
      data: {
        expedienteId: id,
        areaOrigenId: expediente.areaActualId,
        areaDestinoId: expediente.areaActualId,
        usuarioId: req.user!.id,
        accion: "ATENDIDO",
        comentario: "Aprobación final de Gerencia.",
      },
    });
    await tx.auditLog.create({
      data: {
        usuarioId: req.user!.id,
        accion: "APROBAR_EXPEDIENTE",
        entidad: "Expediente",
        detalle: `${expediente.codigoExpediente}: aprobado por Gerencia.`,
        ipAddress: req.ip ?? "unknown",
      },
    });
    return tx.expediente.findUnique({ where: { id }, include: { areaActual: true } });
  });
  if (!aprobado) return res.status(409).json({ message: "El expediente ya fue procesado por otro usuario." });
  res.json({ expediente: aprobado });
}

export async function obtenerUrlDocumento(req: AuthRequest, res: Response) {
  const id = expedienteId(req);
  if (!id) return res.status(400).json({ message: "Identificador de expediente inválido." });
  const expediente = await prisma.expediente.findFirst({
    where: expeditionAccessFilter(req, id),
    select: { storagePath: true },
  });
  if (!expediente) return res.status(404).json({ message: "Expediente no encontrado o no tiene acceso." });
  res.json({ url: await createDocumentSignedUrl(expediente.storagePath), expiresIn: 900 });
}
