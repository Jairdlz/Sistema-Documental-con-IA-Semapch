import { Router } from "express";
import { authenticateJWT } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
import { dashboardDataAdmin, importarMuestraTesisAdmin, listarAuditoria, listarReportesGenerados, resumenAdmin } from "../controllers/admin.controller";
import { asyncHandler } from "../middlewares/async-handler";
import { crearUsuario, listarUsuarios } from "../controllers/usuario.controller";

export const adminRoutes = Router();
adminRoutes.use(authenticateJWT, authorizeRoles("ADMIN"));
adminRoutes.get("/resumen", asyncHandler(resumenAdmin));
adminRoutes.get("/dashboard-data", asyncHandler(dashboardDataAdmin));
adminRoutes.get("/auditoria", asyncHandler(listarAuditoria));
adminRoutes.get("/reportes", asyncHandler(listarReportesGenerados));
adminRoutes.post("/importar-muestra", asyncHandler(importarMuestraTesisAdmin));
adminRoutes.get("/usuarios", asyncHandler(listarUsuarios));
adminRoutes.post("/usuarios", asyncHandler(crearUsuario));
