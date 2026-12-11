import { Router } from "express";
import { authenticateJWT } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
import { analizarDocumento, confirmarRevision } from "../controllers/ia.controller";

export const iaRoutes = Router();
iaRoutes.use(authenticateJWT);
iaRoutes.post("/analizar", authorizeRoles("MESA_PARTES", "ADMIN"), analizarDocumento);
iaRoutes.post("/expedientes/:expedienteId/confirmar", authorizeRoles("MESA_PARTES", "ADMIN"), confirmarRevision);
