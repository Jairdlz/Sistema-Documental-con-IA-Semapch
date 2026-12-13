import { randomUUID } from "crypto";
import { EstadoExpediente } from "@prisma/client";
import { prisma } from "../config/prisma";
import { moveTemporaryDocument, removeStoredDocument } from "./storage.service";
import type { ResultadoAnalisisDocumento } from "./gemini.service";

interface CrearExpedienteAnalizadoInput {
  storagePathTemporal: string;
  solicitanteTipo: "NATURAL" | "JURIDICA";
  solicitanteDniRuc: string;
  solicitanteNombre: string;
  codigoSuministro: string | null;
  asunto: string;
  folios: number;
  usuarioId: string;
  areaId: string;
  ipAddress: string;
  resultado: ResultadoAnalisisDocumento;
  categoriaSugeridaId: string;
  confianzaScore: number;
  tiempoInferenciaMs: number;
}

export async function crearExpedienteAnalizado(input: CrearExpedienteAnalizadoInput) {
  let storagePathFinal = "";
  let documentoMovido = false;
  try {
    return await prisma.$transaction(async (tx) => {
      const now = new Date();
      const year = now.getFullYear();
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`expedientes-${year}`}))`;
      const [correlativo] = await tx.$queryRaw<Array<{ siguiente: number }>>`
        SELECT COALESCE(MAX(split_part("codigoExpediente", '-', 3)::integer), 0) + 1 AS siguiente
        FROM "Expediente"
        WHERE "codigoExpediente" LIKE ${`EXP-${year}-%`}
      `;
      const codigoExpediente = `EXP-${year}-${String(correlativo.siguiente).padStart(4, "0")}`;
      const sourceName = input.storagePathTemporal.split("/").pop() ?? "documento";
      storagePathFinal = `expedientes/${year}/${codigoExpediente}/${randomUUID()}_${sourceName}`;
      await moveTemporaryDocument(input.storagePathTemporal, storagePathFinal);
      documentoMovido = true;

      const expediente = await tx.expediente.create({
        data: {
          codigoExpediente,
          solicitanteTipo: input.solicitanteTipo,
          solicitanteDniRuc: input.solicitanteDniRuc,
          solicitanteNombre: input.solicitanteNombre,
          codigoSuministro: input.codigoSuministro,
          asunto: input.asunto,
          folios: input.folios,
          storagePath: storagePathFinal,
          estado: EstadoExpediente.RECIBIDO,
          fechaInicioProceso: now,
          usuarioRegistroId: input.usuarioId,
          areaActualId: input.areaId,
          analisisIA: {
            create: {
              categoriaSugeridaId: input.categoriaSugeridaId,
              confianzaScore: input.confianzaScore,
              datosExtraidosJson: JSON.parse(JSON.stringify(input.resultado)),
              requisitosFaltantes: input.resultado.requisitosFaltantes,
              tiempoInferenciaMs: input.tiempoInferenciaMs,
            },
          },
          historial: {
            create: {
              areaOrigenId: input.areaId,
              areaDestinoId: input.areaId,
              usuarioId: input.usuarioId,
              accion: "RECEPCION_Y_ANALISIS_IA",
              comentario: `Clasificación sugerida: ${input.resultado.categoriaNombre} (${input.confianzaScore}% de confianza).`,
            },
          },
        },
        include: {
          areaActual: true,
          analisisIA: { include: { categoriaSugerida: true } },
          historial: { orderBy: { timestamp: "asc" } },
        },
      });

      await tx.auditLog.create({
        data: {
          usuarioId: input.usuarioId,
          accion: "CREAR_EXPEDIENTE",
          entidad: "Expediente",
          detalle: `Se registró ${codigoExpediente} con análisis IA.`,
          ipAddress: input.ipAddress,
        },
      });
      return expediente;
    });
  } catch (error) {
    if (documentoMovido && storagePathFinal) {
      try {
        await removeStoredDocument(storagePathFinal);
      } catch (cleanupError) {
        console.error("[STORAGE_CLEANUP_ERROR]", cleanupError);
      }
    }
    throw error;
  }
}
