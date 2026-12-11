import { performance } from "perf_hooks";
import { gemini } from "../config/gemini";
import type { CategoriaTupa } from "@prisma/client";

export async function analizarDocumentoTramite(fileBuffer: Buffer, mimeType: string, categoriasTupa: CategoriaTupa[]) {
  const inicio = performance.now();
  const catalogo = categoriasTupa.map((item) => ({ codigo: item.codigoTupa, nombre: item.nombre, requisitos: item.requisitos }));
  const responseSchema = {
    type: "object",
    properties: {
      categoriaCodigo: { type: "string" }, confianza: { type: "number" },
      dniRuc: { type: "string" }, nombreSolicitante: { type: "string" },
      codigoSuministro: { type: ["string", "null"] }, resumenAsunto: { type: "string" },
      requisitosDetectados: { type: "array", items: { type: "string" } },
      requisitosFaltantes: { type: "array", items: { type: "string" } },
    },
    required: ["categoriaCodigo", "confianza", "dniRuc", "nombreSolicitante", "codigoSuministro", "resumenAsunto", "requisitosDetectados", "requisitosFaltantes"],
  };
  const response = await gemini.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [{ role: "user", parts: [
      { text: `Clasifica el documento usando este catálogo TUPA: ${JSON.stringify(catalogo)}. Extrae los datos solicitados.` },
      { inlineData: { mimeType, data: fileBuffer.toString("base64") } },
    ] }],
    config: { responseMimeType: "application/json", responseSchema },
  });
  const texto = response.text ?? "{}";
  return { resultado: JSON.parse(texto), tiempoInferenciaMs: Math.round(performance.now() - inicio) };
}
