import { Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { AuthRequest } from "../middlewares/auth.middleware";
import { analizarDocumentoTramite } from "../services/gemini.service";

export async function analizarDocumento(req: AuthRequest, res: Response) {
  const parsed = z.object({ expedienteId: z.string(), mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]), base64: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Datos inválidos" });
  const categorias = await prisma.categoriaTupa.findMany();
  const resultado = await analizarDocumentoTramite(Buffer.from(parsed.data.base64, "base64"), parsed.data.mimeType, categorias);
  const sugerida = categorias.find((item) => item.codigoTupa === resultado.resultado.categoriaCodigo);
  await prisma.analisisIA.upsert({
    where: { expedienteId: parsed.data.expedienteId },
    update: { confianzaScore: resultado.resultado.confianza, datosExtraidosJson: resultado.resultado, observacionesRequisitos: resultado.resultado.requisitosFaltantes.join(", "), tiempoInferenciaMs: resultado.tiempoInferenciaMs, categoriaSugeridaId: sugerida?.id },
    create: { expedienteId: parsed.data.expedienteId, confianzaScore: resultado.resultado.confianza, datosExtraidosJson: resultado.resultado, observacionesRequisitos: resultado.resultado.requisitosFaltantes.join(", "), tiempoInferenciaMs: resultado.tiempoInferenciaMs, categoriaSugeridaId: sugerida?.id },
  });
  res.json(resultado);
}

export async function confirmarRevision(req: AuthRequest, res: Response) {
  const parsed = z.object({ categoriaFinalId: z.string(), fueCorregido: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Datos inválidos" });
  const expedienteId = Array.isArray(req.params.expedienteId) ? req.params.expedienteId[0] : req.params.expedienteId;
  await prisma.analisisIA.update({
    where: { expedienteId },
    data: { ...parsed.data, revisadoPorId: req.user!.id, fechaRevision: new Date() },
  });
  res.json({ message: "Clasificación confirmada" });
}
