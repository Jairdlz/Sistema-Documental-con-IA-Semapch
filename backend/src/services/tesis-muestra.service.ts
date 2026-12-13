import { randomUUID } from "crypto";
import { readFile } from "fs/promises";
import { resolve } from "path";
import { EstadoExpediente, Prisma, RolUsuario } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { supabaseAdmin } from "../config/supabase";
import { EXPEDIENTES_BUCKET } from "./storage.service";

type TupaCatalogEntry = {
  codigoTupa: string;
  nombre: string;
  areaSiglas: "GOP" | "GCO";
  plazoDiasHabiles: number;
  requisitos: string[];
};

type SampleEntry = {
  codigo: string;
  dni: string;
  nombre: string;
  suministro: string;
  categoriaReal: string;
  categoriaSugerida: string;
  acierto: 0 | 1;
  confianza: number;
  duracionSegundos: number;
  estado: "ATENDIDO" | "DERIVADO";
};

function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  const text = content.replace(/^\uFEFF/, "");

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        value += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(value);
      value = "";
    } else if (character === "\n") {
      row.push(value.replace(/\r$/, ""));
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error("El CSV de la muestra termina dentro de un campo entrecomillado.");
  if (row.length || value) {
    row.push(value.replace(/\r$/, ""));
    if (row.some((cell) => cell.trim())) rows.push(row);
  }
  return rows;
}

function readCatalog(content: string): TupaCatalogEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("El catálogo TUPA no contiene JSON válido.");
  }
  if (!Array.isArray(parsed) || parsed.length !== 6) {
    throw new Error("El catálogo TUPA debe contener exactamente seis categorías.");
  }
  const entries = parsed.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`La categoría TUPA de la posición ${index + 1} no es válida.`);
    }
    const item = entry as Record<string, unknown>;
    if (
      typeof item.codigoTupa !== "string"
      || typeof item.nombre !== "string"
      || (item.areaSiglas !== "GOP" && item.areaSiglas !== "GCO")
      || !Number.isInteger(item.plazoDiasHabiles)
      || !Array.isArray(item.requisitos)
      || !item.requisitos.every((requirement) => typeof requirement === "string")
    ) {
      throw new Error(`La categoría TUPA de la posición ${index + 1} no cumple el formato esperado.`);
    }
    const areaSiglas: TupaCatalogEntry["areaSiglas"] = item.areaSiglas;
    return {
      codigoTupa: item.codigoTupa,
      nombre: item.nombre,
      areaSiglas,
      plazoDiasHabiles: item.plazoDiasHabiles as number,
      requisitos: item.requisitos as string[],
    };
  });
  if (new Set(entries.map((entry) => entry.codigoTupa)).size !== entries.length) {
    throw new Error("El catálogo TUPA contiene códigos duplicados.");
  }
  return entries;
}

function readSample(content: string): SampleEntry[] {
  const [headers, ...data] = parseCsv(content);
  if (!headers) throw new Error("El CSV de expedientes está vacío.");
  const columns = new Map(headers.map((header, index) => [header.trim(), index]));
  const required = [
    "codigo_expediente", "dni_solicitante", "nombre_solicitante", "codigo_suministro",
    "codigo_tupa_real", "categoria_sugerida_ia", "acierto_ia_1_0", "confianza_ia_pct",
    "tiempo_postest_min", "estado_final",
  ];
  const missing = required.filter((header) => !columns.has(header));
  if (missing.length) throw new Error(`Faltan columnas en el CSV: ${missing.join(", ")}.`);
  if (data.length !== 32) throw new Error(`La muestra debe tener 32 expedientes; se encontraron ${data.length}.`);

  const entries = data.map((cells, index) => {
    const cell = (name: string) => cells[columns.get(name)!]?.trim() ?? "";
    const codigo = cell("codigo_expediente");
    const acierto = Number(cell("acierto_ia_1_0"));
    const confianza = Number(cell("confianza_ia_pct"));
    const tiempoPostest = Number(cell("tiempo_postest_min"));
    const estadoRaw = cell("estado_final");
    if (!/^EXP-2027-\d{4}$/.test(codigo)) throw new Error(`Código de expediente inválido en la fila ${index + 2}.`);
    if (!/^\d{8}$/.test(cell("dni_solicitante")) || !cell("nombre_solicitante")) {
      throw new Error(`Datos del solicitante inválidos en la fila ${index + 2}.`);
    }
    if ((acierto !== 0 && acierto !== 1) || !Number.isFinite(confianza) || confianza < 0 || confianza > 100) {
      throw new Error(`Acierto o confianza inválidos en la fila ${index + 2}.`);
    }
    if (!Number.isFinite(tiempoPostest) || tiempoPostest < 0) {
      throw new Error(`El tiempo postest es inválido en la fila ${index + 2}.`);
    }
    if (estadoRaw !== "ATENDIDO" && estadoRaw !== "DERIVADO") {
      throw new Error(`Estado final inválido en la fila ${index + 2}: ${estadoRaw}.`);
    }
    const estado: SampleEntry["estado"] = estadoRaw;
    return {
      codigo,
      dni: cell("dni_solicitante"),
      nombre: cell("nombre_solicitante"),
      suministro: cell("codigo_suministro"),
      categoriaReal: cell("codigo_tupa_real"),
      categoriaSugerida: cell("categoria_sugerida_ia"),
      acierto: acierto as 0 | 1,
      confianza,
      duracionSegundos: Math.round(tiempoPostest * 60),
      estado,
    };
  });
  if (new Set(entries.map((entry) => entry.codigo)).size !== entries.length) {
    throw new Error("El CSV contiene códigos de expediente duplicados.");
  }
  const unexpectedCode = entries.findIndex((entry, index) => entry.codigo !== `EXP-2027-${String(index + 1).padStart(4, "0")}`);
  if (unexpectedCode !== -1) {
    throw new Error(`La muestra debe incluir la secuencia EXP-2027-0001 a EXP-2027-0032; código inesperado en la fila ${unexpectedCode + 2}.`);
  }
  return entries;
}

function markedAsSample(value: Prisma.JsonValue | null) {
  return value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && value.muestra === true;
}

function defaultDataDirectory() {
  return resolve(process.cwd(), "..", "..", "..", "Downloads", "semapach-datos-y-archivos-tesis", "semapach_datos_tesis");
}

async function removeObjects(paths: string[]) {
  let failures = 0;
  for (const path of paths) {
    const { error } = await supabaseAdmin.storage.from(EXPEDIENTES_BUCKET).remove([path]);
    if (error) {
      failures += 1;
      console.error("[TESIS_SAMPLE_STORAGE_CLEANUP]", error.message);
    }
  }
  return failures;
}

export async function importarMuestraTesis(actor?: { usuarioId: string; ipAddress: string }) {
  const dataDirectory = resolve(env.TESIS_DATA_DIR || defaultDataDirectory());
  const [catalogContent, csvContent] = await Promise.all([
    readFile(resolve(dataDirectory, "02_catalogo_tupa_semapach.json"), "utf8"),
    readFile(resolve(dataDirectory, "03_muestra_32_expedientes_semapach.csv"), "utf8"),
  ]);
  const catalog = readCatalog(catalogContent);
  const sample = readSample(csvContent);
  const sampleCodes = sample.map((entry) => entry.codigo);
  const areas = await prisma.area.findMany({
    where: { siglas: { in: ["GOP", "GCO"] }, activo: true },
    select: { id: true, siglas: true },
  });
  const areasBySiglas = new Map(areas.map((area) => [area.siglas, area]));
  for (const entry of catalog) {
    if (!areasBySiglas.has(entry.areaSiglas)) {
      throw new Error(`No existe un área activa con siglas ${entry.areaSiglas}; ejecuta primero el seed base.`);
    }
  }
  for (const entry of sample) {
    if (!catalog.some((category) => category.codigoTupa === entry.categoriaReal)
      || !catalog.some((category) => category.codigoTupa === entry.categoriaSugerida)) {
      throw new Error(`El CSV referencia una categoría TUPA ausente: ${entry.categoriaReal}/${entry.categoriaSugerida}.`);
    }
  }

  const [mesaPartes, tecnico] = await Promise.all([
    prisma.usuario.findFirst({ where: { rol: RolUsuario.MESA_PARTES, activo: true } }),
    prisma.usuario.findFirst({ where: { rol: RolUsuario.AREA_TECNICA, activo: true } }),
  ]);
  if (!mesaPartes || !tecnico) {
    throw new Error("Ejecuta primero el seed base para crear usuarios activos de Mesa de Partes y Área Técnica.");
  }

  const pdfNames = [
    "solicitud_01_factibilidad.pdf",
    "solicitud_02_reclamo_consumo.pdf",
    "solicitud_03_incompleta_observada.pdf",
  ];
  const pdfs = await Promise.all(pdfNames.map(async (name) => {
    const content = await readFile(resolve(dataDirectory, "04_solicitudes_prueba_pdf", name));
    if (content.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error(`El archivo de prueba ${name} no tiene una firma PDF válida.`);
    }
    return { name, content };
  }));
  const storagePaths: string[] = [];
  const uploadedPaths: string[] = [];
  const storageFolder = `muestras/tesis/${randomUUID()}`;
  for (const pdf of pdfs) {
    const path = `${storageFolder}/${pdf.name}`;
    const { error } = await supabaseAdmin.storage.from(EXPEDIENTES_BUCKET).upload(path, pdf.content, {
      contentType: "application/pdf",
      upsert: false,
    });
    if (error) {
      await removeObjects(uploadedPaths);
      throw new Error(`No fue posible cargar el documento de muestra a Supabase Storage: ${error.message}`);
    }
    storagePaths.push(path);
    uploadedPaths.push(path);
  }

  let oldStoragePaths: string[] = [];
  let reemplazados = 0;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('semapach-tesis-sample'))`;
      const categoriesByCode = new Map<string, { id: string; areaDestinoDefaultId: string }>();
      for (const category of catalog) {
        const areaDestinoDefaultId = areasBySiglas.get(category.areaSiglas)!.id;
        const data = {
          nombre: category.nombre,
          descripcion: `${category.nombre}. Trámite TUPA de EPS SEMAPACH S.A.; área responsable ${category.areaSiglas}.`,
          requisitos: category.requisitos,
          plazoDiasHabiles: category.plazoDiasHabiles,
          areaDestinoDefaultId,
          activo: true,
        };
        const saved = await tx.categoriaTupa.upsert({
          where: { codigoTupa: category.codigoTupa },
          update: data,
          create: { codigoTupa: category.codigoTupa, ...data },
          select: { id: true, areaDestinoDefaultId: true },
        });
        categoriesByCode.set(category.codigoTupa, saved);
      }

      for (const entry of sample) {
        const real = categoriesByCode.get(entry.categoriaReal)!;
        const suggested = categoriesByCode.get(entry.categoriaSugerida)!;
        const wasCorrected = real.id !== suggested.id;
        if ((entry.acierto === 0) !== wasCorrected) {
          throw new Error(`El acierto de IA no coincide con la comparación TUPA para ${entry.codigo}.`);
        }
      }

      const existing = await tx.expediente.findMany({
        where: { codigoExpediente: { in: sampleCodes } },
        select: {
          id: true,
          storagePath: true,
          analisisIA: { select: { datosExtraidosJson: true } },
        },
      });
      const conflicts = existing.filter((item) => !markedAsSample(item.analisisIA?.datosExtraidosJson ?? null));
      if (conflicts.length) {
        throw new Error(`Se encontraron ${conflicts.length} expedientes reales con códigos reservados por la muestra; no se modificaron.`);
      }
      oldStoragePaths = Array.from(new Set(existing.map((item) => item.storagePath)));
      reemplazados = existing.length;
      const existingIds = existing.map((item) => item.id);
      if (existingIds.length) {
        await tx.historialFlujo.deleteMany({ where: { expedienteId: { in: existingIds } } });
        await tx.analisisIA.deleteMany({ where: { expedienteId: { in: existingIds } } });
        await tx.expediente.deleteMany({ where: { id: { in: existingIds } } });
      }

      const categoryData = new Map(catalog.map((category) => [category.codigoTupa, category]));
      const now = new Date();
      for (const [index, entry] of sample.entries()) {
        const real = categoriesByCode.get(entry.categoriaReal)!;
        const suggested = categoriesByCode.get(entry.categoriaSugerida)!;
        const realData = categoryData.get(entry.categoriaReal)!;
        const fechaIngreso = new Date(now.getTime() - (index % 31) * 24 * 60 * 60 * 1000);
        const fechaDerivacion = new Date(fechaIngreso.getTime() + entry.duracionSegundos * 1000);
        const fechaFinProceso = entry.estado === EstadoExpediente.ATENDIDO ? fechaDerivacion : null;
        const wasCorrected = real.id !== suggested.id;
        await tx.expediente.create({
          data: {
            codigoExpediente: entry.codigo,
            solicitanteTipo: "NATURAL",
            solicitanteDniRuc: entry.dni,
            solicitanteNombre: entry.nombre,
            codigoSuministro: entry.suministro,
            asunto: realData.nombre,
            folios: 1,
            storagePath: storagePaths[index % storagePaths.length],
            estado: entry.estado,
            fechaIngreso,
            fechaInicioProceso: fechaIngreso,
            fechaDerivacion,
            fechaFinProceso,
            duracionSegundos: entry.duracionSegundos,
            usuarioRegistroId: mesaPartes.id,
            areaActualId: real.areaDestinoDefaultId,
            analisisIA: {
              create: {
                categoriaSugeridaId: suggested.id,
                categoriaFinalId: real.id,
                confianzaScore: entry.confianza,
                datosExtraidosJson: {
                  muestra: true,
                  aciertoIA: entry.acierto,
                  codigoTupaReal: entry.categoriaReal,
                  codigoTupaSugerida: entry.categoriaSugerida,
                },
                requisitosFaltantes: [],
                fueCorregido: wasCorrected,
                tiempoInferenciaMs: null,
                revisadoPorId: mesaPartes.id,
                fechaRevision: fechaDerivacion,
              },
            },
            historial: {
              create: [
                {
                  areaOrigenId: mesaPartes.areaId,
                  areaDestinoId: mesaPartes.areaId,
                  usuarioId: mesaPartes.id,
                  accion: "RECEPCION_Y_ANALISIS_IA",
                  comentario: `Muestra de estudio; clasificación sugerida ${entry.categoriaSugerida}.`,
                  timestamp: fechaIngreso,
                },
                {
                  areaOrigenId: mesaPartes.areaId,
                  areaDestinoId: real.areaDestinoDefaultId,
                  usuarioId: mesaPartes.id,
                  accion: "DERIVADO",
                  comentario: `Validación de muestra; categoría final ${entry.categoriaReal}.`,
                  timestamp: fechaDerivacion,
                },
                ...(fechaFinProceso ? [{
                  areaOrigenId: real.areaDestinoDefaultId,
                  areaDestinoId: real.areaDestinoDefaultId,
                  usuarioId: tecnico.id,
                  accion: "ATENDIDO",
                  comentario: "Atención registrada en la muestra de estudio.",
                  timestamp: fechaFinProceso,
                }] : []),
              ],
            },
          },
        });
      }

      if (actor) {
        await tx.auditLog.create({
          data: {
            usuarioId: actor.usuarioId,
            accion: "IMPORTAR_MUESTRA_TESIS",
            entidad: "Expediente",
            detalle: `Se importaron ${sample.length} expedientes de la muestra de tesis.`,
            ipAddress: actor.ipAddress,
          },
        });
      }
    });
  } catch (error) {
    await removeObjects(uploadedPaths);
    throw error;
  }

  let cleanupWarnings = 0;
  for (const path of oldStoragePaths) {
    const references = await prisma.expediente.count({ where: { storagePath: path } });
    if (references === 0) cleanupWarnings += await removeObjects([path]);
  }
  return {
    importados: sample.length,
    reemplazados,
    corregidos: sample.filter((entry) => entry.acierto === 0).length,
    cleanupWarnings,
  };
}
