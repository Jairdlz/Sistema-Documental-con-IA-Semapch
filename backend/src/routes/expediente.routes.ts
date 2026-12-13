import { Router } from "express";
import { authenticateJWT } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
import { aprobarExpediente, atenderExpediente, listarExpedientes, obtenerExpediente, obtenerUrlDocumento, validarClasificacion } from "../controllers/expediente.controller";
import { uploadDocument } from "../middlewares/upload.middleware";
import { asyncHandler } from "../middlewares/async-handler";

export const expedienteRoutes = Router();
expedienteRoutes.use(authenticateJWT);
expedienteRoutes.get("/", asyncHandler(listarExpedientes));
expedienteRoutes.get("/:id", asyncHandler(obtenerExpediente));
expedienteRoutes.patch("/:id/validar-ia", authorizeRoles("MESA_PARTES", "ADMIN"), asyncHandler(validarClasificacion));
expedienteRoutes.post("/:id/atender", authorizeRoles("AREA_TECNICA", "ADMIN"), uploadDocument.single("informe"), asyncHandler(atenderExpediente));
expedienteRoutes.patch("/:id/aprobar", authorizeRoles("GERENCIA", "ADMIN"), asyncHandler(aprobarExpediente));
expedienteRoutes.get("/:id/documento", asyncHandler(obtenerUrlDocumento));
expedienteRoutes.get("/:id/signed-url", asyncHandler(obtenerUrlDocumento));
