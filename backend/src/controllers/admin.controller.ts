import { Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { AuthRequest } from "../middlewares/auth.middleware";
import { EstadoExpediente } from "@prisma/client";
import { sincronizarUsuariosSupabase } from "../services/auth-user-sync.service";
import { withPrismaRetry } from "../utils/prisma-retry";
import { importarMuestraTesis } from "../services/tesis-muestra.service";

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export async function resumenAdmin(_req: AuthRequest, res: Response) {
  const [usuarios, expedientes, solicitudesPendientes, categoriasActivas, estados, analisis, reportes] = await Promise.all([
    prisma.usuario.count({ where: { activo: true } }),
    prisma.expediente.count(),
    prisma.solicitudAcceso.count({ where: { estado: "PENDIENTE" } }),
    prisma.categoriaTupa.count({ where: { activo: true } }),
    prisma.expediente.groupBy({ by: ["estado"], _count: { _all: true } }),
    prisma.analisisIA.findMany({ select: { fueCorregido: true, tiempoInferenciaMs: true } }),
    prisma.logReporte.count(),
  ]);
  const analisisMedidos = analisis.filter((item) => item.tiempoInferenciaMs !== null);
  const promedioInferenciaMs = analisisMedidos.length
    ? Math.round(analisisMedidos.reduce((sum, item) => sum + item.tiempoInferenciaMs!, 0) / analisisMedidos.length)
    : 0;
  const corregidos = analisis.filter((item) => item.fueCorregido).length;
  res.json({
    usuarios,
    expedientes,
    solicitudesPendientes,
    categoriasActivas,
    totalAnalisisIA: analisis.length,
    tasaSinCorreccionIA: analisis.length ? ((analisis.length - corregidos) / analisis.length) * 100 : 0,
    promedioInferenciaMs,
    reportesGenerados: reportes,
    estados: estados.map((item) => ({ estado: item.estado, cantidad: item._count._all })),
  });
}

export async function importarMuestraTesisAdmin(req: AuthRequest, res: Response) {
  const result = await importarMuestraTesis({ usuarioId: req.user!.id, ipAddress: req.ip ?? "unknown" });
  res.json({
    message: `Muestra importada: ${result.importados} expedientes; ${result.corregidos} correcciones IA.`,
    ...result,
  });
}

export async function dashboardDataAdmin(_req: AuthRequest, res: Response) {
  const data = await withPrismaRetry(async () => {
    await sincronizarUsuariosSupabase();
    const [usuarios, solicitudes, categoriasTupa, areas, expedientes, estados, analisis, reportes, auditoria] = await Promise.all([
      prisma.usuario.findMany({ include: { area: true }, orderBy: { createdAt: "desc" } }),
      prisma.solicitudAcceso.findMany({
        where: { estado: "PENDIENTE" },
        include: { areaSolicitada: { select: { id: true, nombre: true, siglas: true } } },
        orderBy: { createdAt: "asc" },
      }),
      prisma.categoriaTupa.findMany({
        include: { areaDestinoDefault: { select: { id: true, nombre: true, siglas: true } } },
        orderBy: { codigoTupa: "asc" },
      }),
      prisma.area.findMany({ where: { activo: true }, select: { id: true, nombre: true, siglas: true }, orderBy: { nombre: "asc" } }),
      prisma.expediente.count(),
      prisma.expediente.groupBy({ by: ["estado"], _count: { _all: true } }),
      prisma.analisisIA.findMany({ select: { fueCorregido: true, tiempoInferenciaMs: true } }),
      prisma.logReporte.count(),
      prisma.auditLog.findMany({
        take: 10,
        orderBy: { createdAt: "desc" },
        include: { usuario: { select: { nombres: true, apellidos: true, email: true } } },
      }),
    ]);

    const corregidos = analisis.filter((item) => item.fueCorregido).length;
    const analisisMedidos = analisis.filter((item) => item.tiempoInferenciaMs !== null);
    const resumen = {
      usuarios: usuarios.filter((usuario) => usuario.activo).length,
      expedientes,
      solicitudesPendientes: solicitudes.length,
      categoriasActivas: categoriasTupa.filter((categoria) => categoria.activo).length,
      totalAnalisisIA: analisis.length,
      tasaSinCorreccionIA: analisis.length ? ((analisis.length - corregidos) / analisis.length) * 100 : 0,
      promedioInferenciaMs: analisisMedidos.length
        ? Math.round(analisisMedidos.reduce((sum, item) => sum + item.tiempoInferenciaMs!, 0) / analisisMedidos.length)
        : 0,
      reportesGenerados: reportes,
      estados: estados.map((item) => ({ estado: item.estado, cantidad: item._count._all })),
      enProceso: estados
        .filter((item) => item.estado !== EstadoExpediente.ATENDIDO && item.estado !== EstadoExpediente.ARCHIVADO)
        .reduce((total, item) => total + item._count._all, 0),
      atendidos: estados
        .filter((item) => item.estado === EstadoExpediente.ATENDIDO)
        .reduce((total, item) => total + item._count._all, 0),
    };

    return { resumen, usuarios, solicitudes, categoriasTupa, areas, auditoria };
  });

  res.json(data);
}

export async function listarAuditoria(req: AuthRequest, res: Response) {
  const parsed = paginationSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ message: "Paginación inválida." });
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      skip: (parsed.data.page - 1) * parsed.data.limit,
      take: parsed.data.limit,
      orderBy: { createdAt: "desc" },
      include: { usuario: { select: { nombres: true, apellidos: true, email: true, rol: true } } },
    }),
    prisma.auditLog.count(),
  ]);
  res.json({ items, page: parsed.data.page, limit: parsed.data.limit, total });
}

export async function listarReportesGenerados(req: AuthRequest, res: Response) {
  const parsed = paginationSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ message: "Paginación inválida." });
  const [items, total] = await Promise.all([
    prisma.logReporte.findMany({
      skip: (parsed.data.page - 1) * parsed.data.limit,
      take: parsed.data.limit,
      orderBy: { createdAt: "desc" },
      include: { usuario: { select: { nombres: true, apellidos: true, email: true } } },
    }),
    prisma.logReporte.count(),
  ]);
  res.json({ items, page: parsed.data.page, limit: parsed.data.limit, total });
}
