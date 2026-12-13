import { Router } from "express";
import { authenticateJWT } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
import { analizarDocumento, asistenteConsulta } from "../controllers/ia.controller";
import { uploadDocument } from "../middlewares/upload.middleware";
import { asyncHandler } from "../middlewares/async-handler";

export const iaRoutes = Router();
iaRoutes.use(authenticateJWT);
iaRoutes.post("/analizar-documento", authorizeRoles("MESA_PARTES", "ADMIN"), uploadDocument.single("documento"), asyncHandler(analizarDocumento));
iaRoutes.post("/asistente-consulta", authorizeRoles("AREA_TECNICA", "GERENCIA", "ADMIN"), asyncHandler(asistenteConsulta));
