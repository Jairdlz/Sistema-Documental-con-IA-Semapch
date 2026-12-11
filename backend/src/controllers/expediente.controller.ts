import { Response } from "express";
import { z } from "zod";
import { EstadoExpediente, TipoSolicitante } from "@prisma/client";
import { prisma } from "../config/prisma";
import { AuthRequest } from "../middlewares/auth.middleware";
import { createUploadUrl, createViewUrl } from "../services/s3.service";

const expedienteSchema = z.object({
  solicitanteTipo: z.enum(["NATURAL", "JURIDICA"]),
  solicitanteDniRuc: z.string().min(8),
  solicitanteNombre: z.string().min(3),
  codigoSuministro: z.string().optional(),
  asunto: z.string().min(3),
  folioCount: z.coerce.number().int().positive(),
  s3KeyArchivo: z.string().min(1),
  areaActualId: z.string(),
});

export async function crearExpediente(req: AuthRequest, res: Response) {
  const parsed = expedienteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", errors: parsed.error.flatten() });
  const count = await prisma.expediente.count({ where: { fechaIngreso: { gte: new Date(new Date().getFullYear(), 0, 1) } } });
  const expediente = await prisma.expediente.create({
    data: {
      ...parsed.data,
      solicitanteTipo: parsed.data.solicitanteTipo as TipoSolicitante,
      codigoExpediente: `EXP-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`,
      usuarioRegistroId: req.user!.id,
      fechaInicioProceso: new Date(),
    },
  });
  await prisma.historialFlujo.create({
    data: { expedienteId: expediente.id, areaOrigenId: req.user!.areaId, areaDestinoId: parsed.data.areaActualId, usuarioId: req.user!.id, accion: "REGISTRO" },
  });
  res.status(201).json(expediente);
}

export async function listarExpedientes(req: AuthRequest, res: Response) {
  const where = req.user!.rol === "MESA_PARTES" ? {} : { areaActualId: req.user!.areaId };
  const expedientes = await prisma.expediente.findMany({
    where,
    include: { areaActual: true, analisisIA: { include: { categoriaFinal: true, categoriaSugerida: true } } },
    orderBy: { fechaIngreso: "desc" },
  });
  res.json(expedientes);
}

export async function derivarExpediente(req: AuthRequest, res: Response) {
  const { areaDestinoId, accion = "DERIVACION", comentario } = req.body as { areaDestinoId: string; accion?: string; comentario?: string };
  const expedienteId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const expediente = await prisma.expediente.findUnique({ where: { id: expedienteId } });
  if (!expediente) return res.status(404).json({ message: "Expediente no encontrado" });
  await prisma.$transaction([
    prisma.expediente.update({ where: { id: expediente.id }, data: { areaActualId: areaDestinoId, estado: EstadoExpediente.DERIVADO } }),
    prisma.historialFlujo.create({ data: { expedienteId: expediente.id, areaOrigenId: expediente.areaActualId, areaDestinoId, usuarioId: req.user!.id, accion, comentario } }),
  ]);
  res.json({ message: "Expediente derivado" });
}

export async function generarUrlSubida(req: AuthRequest, res: Response) {
  const mimeType = z.enum(["application/pdf", "image/jpeg", "image/png"]).safeParse(req.body.mimeType);
  if (!mimeType.success) return res.status(400).json({ message: "Tipo de archivo no permitido" });
  res.json(await createUploadUrl(mimeType.data));
}

export async function obtenerUrlDocumento(req: AuthRequest, res: Response) {
  const expedienteId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const expediente = await prisma.expediente.findUnique({ where: { id: expedienteId } });
  if (!expediente) return res.status(404).json({ message: "Expediente no encontrado" });
  res.json({ url: await createViewUrl(expediente.s3KeyArchivo), expiresIn: 900 });
}
