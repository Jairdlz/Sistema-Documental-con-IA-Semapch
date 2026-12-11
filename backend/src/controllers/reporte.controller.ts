import { Response } from "express";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { performance } from "perf_hooks";
import { prisma } from "../config/prisma";
import { AuthRequest } from "../middlewares/auth.middleware";

async function metricas() {
  const [expedientes, estado, analisis] = await Promise.all([
    prisma.expediente.count(),
    prisma.expediente.groupBy({ by: ["estado"], _count: { _all: true } }),
    prisma.analisisIA.findMany({ select: { fueCorregido: true, confianzaScore: true, tiempoInferenciaMs: true } }),
  ]);
  const corregidos = analisis.filter((item) => item.fueCorregido).length;
  return { expedientes, estado, precisionIA: analisis.length ? ((analisis.length - corregidos) / analisis.length) * 100 : 0 };
}

export async function exportarExcel(req: AuthRequest, res: Response) {
  const inicio = performance.now();
  const datos = await metricas();
  const workbook = new ExcelJS.Workbook();
  const hoja = workbook.addWorksheet("Métricas SEMAPACH");
  hoja.addRow(["Indicador", "Valor"]);
  hoja.addRow(["Total expedientes", datos.expedientes]);
  hoja.addRow(["Precisión IA (%)", datos.precisionIA.toFixed(2)]);
  datos.estado.forEach((item) => hoja.addRow([item.estado, item._count._all]));
  await prisma.logReporte.create({ data: { usuarioId: req.user!.id, tipoReporte: "METRICAS_TESIS", formato: "EXCEL", parametrosFiltro: JSON.parse(JSON.stringify(req.query)), tiempoGeneracionMs: Math.round(performance.now() - inicio) } });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", "attachment; filename=metricas-semapach.xlsx");
  await workbook.xlsx.write(res);
  res.end();
}

export async function exportarPdf(req: AuthRequest, res: Response) {
  const inicio = performance.now();
  const datos = await metricas();
  await prisma.logReporte.create({ data: { usuarioId: req.user!.id, tipoReporte: "METRICAS_TESIS", formato: "PDF", parametrosFiltro: JSON.parse(JSON.stringify(req.query)), tiempoGeneracionMs: Math.round(performance.now() - inicio) } });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", "attachment; filename=reporte-semapach.pdf");
  const pdf = new PDFDocument();
  pdf.pipe(res);
  pdf.fontSize(18).text("EPS SEMAPACH S.A. - Reporte Gerencial");
  pdf.moveDown().fontSize(12).text(`Expedientes totales: ${datos.expedientes}`);
  pdf.text(`Precisión de clasificación IA: ${datos.precisionIA.toFixed(2)}%`);
  datos.estado.forEach((item) => pdf.text(`${item.estado}: ${item._count._all}`));
  pdf.end();
}

export async function dashboard(req: AuthRequest, res: Response) {
  res.json(await metricas());
}
