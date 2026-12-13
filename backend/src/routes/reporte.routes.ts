import { Router } from "express";
import { authenticateJWT } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
import { dashboard, exportarExcel, exportarPdf, exportarSpssCsv } from "../controllers/reporte.controller";
import { asyncHandler } from "../middlewares/async-handler";

export const reporteRoutes = Router();
reporteRoutes.use(authenticateJWT);
reporteRoutes.get("/dashboard", authorizeRoles("GERENCIA", "ADMIN"), asyncHandler(dashboard));
reporteRoutes.get("/excel", authorizeRoles("GERENCIA", "ADMIN"), asyncHandler(exportarExcel));
reporteRoutes.get("/pdf", authorizeRoles("GERENCIA", "ADMIN"), asyncHandler(exportarPdf));
reporteRoutes.get("/spss.csv", authorizeRoles("GERENCIA", "ADMIN"), asyncHandler(exportarSpssCsv));
