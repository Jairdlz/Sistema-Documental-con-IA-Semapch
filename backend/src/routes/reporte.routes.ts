import { Router } from "express";
import { authenticateJWT } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
import { dashboard, exportarExcel, exportarPdf } from "../controllers/reporte.controller";

export const reporteRoutes = Router();
reporteRoutes.use(authenticateJWT);
reporteRoutes.get("/dashboard", authorizeRoles("GERENCIA", "ADMIN"), dashboard);
reporteRoutes.get("/excel", authorizeRoles("GERENCIA", "ADMIN"), exportarExcel);
reporteRoutes.get("/pdf", authorizeRoles("GERENCIA", "ADMIN"), exportarPdf);
