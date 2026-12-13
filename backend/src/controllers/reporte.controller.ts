import { EstadoExpediente, Prisma } from "@prisma/client";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { performance } from "perf_hooks";
import { Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { AuthRequest } from "../middlewares/auth.middleware";
import { calcularPlazoTupa } from "../utils/plazo-tupa";

const filtersSchema = z.object({
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional(),
  areaId: z.string().optional(),
  estado: z.nativeEnum(EstadoExpediente).optional(),
}).superRefine((value, context) => {
  if (value.desde && value.hasta && value.desde > value.hasta) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["hasta"], message: "La fecha final debe ser posterior o igual a la fecha inicial." });
  }
});

function buildWhere(parsed: z.infer<typeof filtersSchema>): Prisma.ExpedienteWhereInput {
  const hasta = parsed.hasta ? new Date(parsed.hasta) : undefined;
  hasta?.setHours(23, 59, 59, 999);
  return {
    ...(parsed.estado ? { estado: parsed.estado } : {}),
    ...(parsed.areaId ? { areaActualId: parsed.areaId } : {}),
    ...(parsed.desde || parsed.hasta ? {
      fechaIngreso: { ...(parsed.desde ? { gte: parsed.desde } : {}), ...(hasta ? { lte: hasta } : {}) },
    } : {}),
  };
}

async function loadReportData(where: Prisma.ExpedienteWhereInput) {
  const expedientes = await prisma.expediente.findMany({
    where,
    include: {
      areaActual: { select: { nombre: true, siglas: true } },
      analisisIA: {
        include: {
          categoriaSugerida: { select: { nombre: true, plazoDiasHabiles: true } },
          categoriaFinal: { select: { nombre: true, plazoDiasHabiles: true } },
        },
      },
    },
    orderBy: { fechaIngreso: "desc" },
  });
  const estados = Object.values(EstadoExpediente).map((estado) => ({
    estado,
    cantidad: expedientes.filter((item) => item.estado === estado).length,
  }));
  const tiempos = expedientes
    .filter((item) => item.duracionSegundos !== null)
    .map((item) => item.duracionSegundos!)
    .sort((a, b) => a - b);
  const mediana = tiempos.length
    ? tiempos.length % 2
      ? tiempos[Math.floor(tiempos.length / 2)]
      : Math.round((tiempos[tiempos.length / 2 - 1] + tiempos[tiempos.length / 2]) / 2)
    : 0;
  const analisis = expedientes.flatMap((item) => item.analisisIA ? [item.analisisIA] : []);
  const corregidos = analisis.filter((item) => item.fueCorregido).length;
  const vencidos = expedientes.filter((item) => {
    if (item.estado === EstadoExpediente.ATENDIDO || item.estado === EstadoExpediente.ARCHIVADO) return false;
    const plazo = item.analisisIA?.categoriaFinal?.plazoDiasHabiles ?? item.analisisIA?.categoriaSugerida?.plazoDiasHabiles;
    return calcularPlazoTupa(item.fechaIngreso, plazo, item.estado).semaforo === "ROJO";
  }).length;
  const porCategoria = new Map<string, number>();
  const porArea = new Map<string, number>();
  const porMes = new Map<string, number>();
  for (const item of expedientes) {
    const categoria = item.analisisIA?.categoriaFinal?.nombre ?? item.analisisIA?.categoriaSugerida?.nombre ?? "Sin clasificar";
    porCategoria.set(categoria, (porCategoria.get(categoria) ?? 0) + 1);
    porArea.set(item.areaActual.nombre, (porArea.get(item.areaActual.nombre) ?? 0) + 1);
    const mes = `${item.fechaIngreso.getFullYear()}-${String(item.fechaIngreso.getMonth() + 1).padStart(2, "0")}`;
    porMes.set(mes, (porMes.get(mes) ?? 0) + 1);
  }
  return {
    expedientes,
    kpis: {
      total: expedientes.length,
      atendidos: expedientes.filter((item) => item.estado === EstadoExpediente.ATENDIDO).length,
      enProceso: expedientes.filter((item) => item.estado !== EstadoExpediente.ATENDIDO && item.estado !== EstadoExpediente.ARCHIVADO).length,
      vencidos,
      estados,
      totalAnalisisIA: analisis.length,
      tasaSinCorreccionIA: analisis.length ? ((analisis.length - corregidos) / analisis.length) * 100 : 0,
      correccionesIA: corregidos,
      promedioDuracionSegundos: tiempos.length ? Math.round(tiempos.reduce((sum, value) => sum + value, 0) / tiempos.length) : 0,
      medianaDuracionSegundos: mediana,
      porCategoria: Array.from(porCategoria, ([nombre, cantidad]) => ({ nombre, cantidad })),
      porArea: Array.from(porArea, ([nombre, cantidad]) => ({ nombre, cantidad })),
      porMes: Array.from(porMes, ([mes, cantidad]) => ({ mes, cantidad })).sort((a, b) => a.mes.localeCompare(b.mes)),
    },
  };
}

function parseFilters(req: AuthRequest, res: Response) {
  const parsed = filtersSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ message: "Filtros de reporte inválidos.", errors: parsed.error.flatten() });
    return null;
  }
  return parsed.data;
}

async function recordReport(req: AuthRequest, format: string, startTime: number, filters: unknown) {
  await prisma.logReporte.create({
    data: {
      usuarioId: req.user!.id,
      tipoReporte: "EXPEDIENTES_Y_METRICAS",
      formato: format,
      parametrosFiltro: JSON.parse(JSON.stringify(filters)),
      tiempoGeneracionMs: Math.max(0, Math.round(performance.now() - startTime)),
    },
  });
}

export async function dashboard(req: AuthRequest, res: Response) {
  const parsed = parseFilters(req, res);
  if (!parsed) return;
  const { kpis } = await loadReportData(buildWhere(parsed));
  res.json(kpis);
}

export async function exportarExcel(req: AuthRequest, res: Response) {
  const parsed = parseFilters(req, res);
  if (!parsed) return;
  const inicio = performance.now();
  const { expedientes, kpis } = await loadReportData(buildWhere(parsed));
  const workbook = new ExcelJS.Workbook();
  const resumen = workbook.addWorksheet("Indicadores");
  resumen.addRows([
    ["Indicador", "Valor"],
    ["Total de expedientes", kpis.total],
    ["Atendidos", kpis.atendidos],
    ["En proceso", kpis.enProceso],
    ["Vencidos", kpis.vencidos],
    ["Tasa sin corrección IA (%)", Number(kpis.tasaSinCorreccionIA.toFixed(2))],
    ["Promedio duración (segundos)", kpis.promedioDuracionSegundos],
    ["Mediana duración (segundos)", kpis.medianaDuracionSegundos],
  ]);
  const hoja = workbook.addWorksheet("Expedientes");
  hoja.columns = [
    { header: "Código", key: "codigo", width: 22 },
    { header: "Estado", key: "estado", width: 18 },
    { header: "Asunto", key: "asunto", width: 48 },
    { header: "Área", key: "area", width: 28 },
    { header: "Categoría sugerida", key: "sugerida", width: 32 },
    { header: "Categoría final", key: "final", width: 32 },
    { header: "Confianza IA (%)", key: "confianza", width: 18 },
    { header: "Corregida", key: "corregida", width: 14 },
    { header: "Ingreso", key: "ingreso", width: 24 },
    { header: "Fin", key: "fin", width: 24 },
    { header: "Duración (s)", key: "duracion", width: 18 },
  ];
  expedientes.forEach((item) => hoja.addRow({
    codigo: item.codigoExpediente,
    estado: item.estado,
    asunto: item.asunto,
    area: item.areaActual.nombre,
    sugerida: item.analisisIA?.categoriaSugerida?.nombre ?? "",
    final: item.analisisIA?.categoriaFinal?.nombre ?? "",
    confianza: item.analisisIA?.confianzaScore ?? "",
    corregida: item.analisisIA?.fueCorregido ? "Sí" : "No",
    ingreso: item.fechaIngreso.toISOString(),
    fin: item.fechaFinProceso?.toISOString() ?? "",
    duracion: item.duracionSegundos ?? "",
  }));
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  await recordReport(req, "XLSX", inicio, parsed);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", "attachment; filename=semapach-expedientes.xlsx");
  res.send(buffer);
}

function renderPdf(kpis: Awaited<ReturnType<typeof loadReportData>>["kpis"]) {
  return new Promise<Buffer>((resolve, reject) => {
    const pdf = new PDFDocument({ margin: 48 });
    const chunks: Buffer[] = [];
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
    pdf.fontSize(18).text("EPS SEMAPACH S.A. - Reporte de expedientes");
    pdf.moveDown().fontSize(11);
    pdf.text(`Expedientes: ${kpis.total}`);
    pdf.text(`Atendidos: ${kpis.atendidos}`);
    pdf.text(`En proceso: ${kpis.enProceso}`);
    pdf.text(`Vencidos: ${kpis.vencidos}`);
    pdf.text(`Tasa sin corrección IA: ${kpis.tasaSinCorreccionIA.toFixed(2)}%`);
    pdf.text(`Duración promedio: ${kpis.promedioDuracionSegundos} segundos`);
    pdf.text(`Duración mediana: ${kpis.medianaDuracionSegundos} segundos`);
    pdf.moveDown().fontSize(14).text("Distribución por estado");
    pdf.fontSize(10);
    kpis.estados.forEach((item) => pdf.text(`${item.estado}: ${item.cantidad}`));
    pdf.end();
  });
}

export async function exportarPdf(req: AuthRequest, res: Response) {
  const parsed = parseFilters(req, res);
  if (!parsed) return;
  const inicio = performance.now();
  const { kpis } = await loadReportData(buildWhere(parsed));
  const buffer = await renderPdf(kpis);
  await recordReport(req, "PDF", inicio, parsed);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", "attachment; filename=semapach-reporte.pdf");
  res.send(buffer);
}

function csvCell(value: string | number | boolean | null) {
  const text = value === null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export async function exportarSpssCsv(req: AuthRequest, res: Response) {
  const parsed = parseFilters(req, res);
  if (!parsed) return;
  const inicio = performance.now();
  const { expedientes } = await loadReportData(buildWhere(parsed));
  const headers = ["expediente_id", "codigo", "estado", "categoria_sugerida", "categoria_final", "confianza_ia", "corregida", "duracion_segundos", "fecha_ingreso", "fecha_fin", "area"];
  const rows = expedientes.map((item) => [
    item.id,
    item.codigoExpediente,
    item.estado,
    item.analisisIA?.categoriaSugerida?.nombre ?? null,
    item.analisisIA?.categoriaFinal?.nombre ?? null,
    item.analisisIA?.confianzaScore ?? null,
    item.analisisIA?.fueCorregido ?? null,
    item.duracionSegundos,
    item.fechaIngreso.toISOString(),
    item.fechaFinProceso?.toISOString() ?? null,
    item.areaActual.siglas,
  ].map(csvCell).join(","));
  const csv = `\uFEFF${headers.map(csvCell).join(",")}\r\n${rows.join("\r\n")}`;
  await recordReport(req, "CSV_SPSS", inicio, parsed);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=semapach-spss.csv");
  res.send(csv);
}
