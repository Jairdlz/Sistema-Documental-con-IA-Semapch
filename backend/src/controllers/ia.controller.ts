import { Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { AuthRequest } from "../middlewares/auth.middleware";
import { uploadDocument as uploadDocumentToStorage, removeStoredDocument } from "../services/storage.service";
import { crearExpedienteAnalizado } from "../services/expediente.service";
import { analizarDocumentoTramite, responderAsistenteConsulta } from "../services/gemini.service";
import { validateDocumentSignature } from "../middlewares/upload.middleware";

const ingresoSchema = z.object({
  solicitanteTipo: z.enum(["NATURAL", "JURIDICA"]),
  solicitanteDniRuc: z.string().trim().max(20).optional(),
  solicitanteNombre: z.string().trim().max(250).optional(),
  codigoSuministro: z.string().trim().max(80).optional(),
  asunto: z.string().trim().max(500).optional(),
  folios: z.coerce.number().int().positive(),
});

export async function analizarDocumento(req: AuthRequest, res: Response) {
  if (!req.file) return res.status(400).json({ message: "Adjunta un documento PDF, JPG o PNG." });
  validateDocumentSignature(req.file);
  const parsed = ingresoSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Datos de ingreso inválidos.", errors: parsed.error.flatten() });

  const categorias = await prisma.categoriaTupa.findMany({
    where: { activo: true },
    include: { areaDestinoDefault: { select: { id: true, nombre: true, siglas: true } } },
  });
  if (categorias.length === 0) {
    return res.status(503).json({ message: "No hay categorías TUPA activas para clasificar el documento." });
  }

  if (!env.GEMINI_API_KEY) return res.status(503).json({ message: "La IA no está configurada: falta GEMINI_API_KEY en el backend." });
  const storagePathTemporal = await uploadDocumentToStorage("temp", req.file);
  try {
    const analisis = await analizarDocumentoTramite(req.file.buffer, req.file.mimetype, categorias);
    const solicitanteDniRuc = parsed.data.solicitanteDniRuc || analisis.resultado.dniRuc;
    const solicitanteNombre = parsed.data.solicitanteNombre || analisis.resultado.nombreSolicitante;
    const asunto = parsed.data.asunto || analisis.resultado.resumenAsunto;
    if (solicitanteDniRuc.length < 8 || solicitanteNombre.length < 3 || asunto.length < 3) {
      await removeStoredDocument(storagePathTemporal);
      return res.status(422).json({ message: "La IA no identificó datos obligatorios suficientes. Ingresa el DNI/RUC, nombre y asunto manualmente." });
    }
    const expediente = await crearExpedienteAnalizado({
      storagePathTemporal,
      solicitanteTipo: parsed.data.solicitanteTipo,
      solicitanteDniRuc,
      solicitanteNombre,
      codigoSuministro: parsed.data.codigoSuministro || analisis.resultado.codigoSuministro,
      asunto,
      folios: parsed.data.folios,
      usuarioId: req.user!.id,
      areaId: req.user!.areaId,
      ipAddress: req.ip ?? "unknown",
      resultado: analisis.resultado,
      categoriaSugeridaId: analisis.categoria.id,
      confianzaScore: analisis.resultado.confianza,
      tiempoInferenciaMs: analisis.tiempoInferenciaMs,
    });
    return res.status(201).json({
      expediente,
      analisis: analisis.resultado,
      tiempoInferenciaMs: analisis.tiempoInferenciaMs,
    });
  } catch (error) {
    try {
      await removeStoredDocument(storagePathTemporal);
    } catch (cleanupError) {
      console.error("[STORAGE_CLEANUP_ERROR]", cleanupError);
    }
    throw error;
  }
}

const assistantSchema = z.object({ pregunta: z.string().trim().min(3).max(1000) });

export async function asistenteConsulta(req: AuthRequest, res: Response) {
  const parsed = assistantSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "La consulta debe tener entre 3 y 1000 caracteres." });

  const where = req.user!.rol === "AREA_TECNICA" ? { areaActualId: req.user!.areaId } : {};
  const analisisWhere = req.user!.rol === "AREA_TECNICA"
    ? { expediente: { is: { areaActualId: req.user!.areaId } } }
    : undefined;
  const [expedientes, estados, total, duraciones, analisis] = await Promise.all([
    prisma.expediente.findMany({
      where,
      take: 100,
      orderBy: { fechaIngreso: "desc" },
      select: {
        codigoExpediente: true,
        asunto: true,
        estado: true,
        fechaIngreso: true,
        fechaFinProceso: true,
        duracionSegundos: true,
        areaActual: { select: { nombre: true } },
        analisisIA: {
          select: {
            confianzaScore: true,
            requisitosFaltantes: true,
            categoriaFinal: { select: { nombre: true } },
            categoriaSugerida: { select: { nombre: true } },
          },
        },
      },
    }),
    prisma.expediente.groupBy({ by: ["estado"], where, _count: { _all: true } }),
    prisma.expediente.count({ where }),
    prisma.expediente.aggregate({ where, _avg: { duracionSegundos: true } }),
    prisma.analisisIA.findMany({
      where: analisisWhere,
      select: {
        fueCorregido: true,
        categoriaFinal: { select: { nombre: true } },
        categoriaSugerida: { select: { nombre: true } },
      },
    }),
  ]);
  const categorias = new Map<string, number>();
  for (const item of analisis) {
    const nombre = item.categoriaFinal?.nombre ?? item.categoriaSugerida?.nombre ?? "Sin clasificar";
    categorias.set(nombre, (categorias.get(nombre) ?? 0) + 1);
  }
  const corregidos = analisis.filter((item) => item.fueCorregido).length;
  const contexto = JSON.stringify({
    totalExpedientes: total,
    estados: estados.map((item) => ({ estado: item.estado, cantidad: item._count._all })),
    promedioDuracionSegundos: Math.round(duraciones._avg.duracionSegundos ?? 0),
    totalAnalisisIA: analisis.length,
    correccionesIA: corregidos,
    tasaSinCorreccionIA: analisis.length ? ((analisis.length - corregidos) / analisis.length) * 100 : 0,
    porCategoria: Array.from(categorias, ([nombre, cantidad]) => ({ nombre, cantidad })),
    registrosRecientes: expedientes.map((item) => ({
      codigo: item.codigoExpediente,
      asunto: item.asunto,
      estado: item.estado,
      fechaIngreso: item.fechaIngreso.toISOString(),
      fechaFinProceso: item.fechaFinProceso?.toISOString() ?? null,
      duracionSegundos: item.duracionSegundos,
      area: item.areaActual.nombre,
      categoria: item.analisisIA?.categoriaFinal?.nombre ?? item.analisisIA?.categoriaSugerida?.nombre ?? null,
      confianzaIA: item.analisisIA?.confianzaScore ?? null,
      requisitosFaltantes: item.analisisIA?.requisitosFaltantes ?? [],
    })),
  });
  const respuesta = await responderAsistenteConsulta(parsed.data.pregunta, contexto);
  res.json(respuesta);
}
