import { Router } from "express";
import { authenticateJWT } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
import { crearExpediente, derivarExpediente, generarUrlSubida, listarExpedientes, obtenerUrlDocumento } from "../controllers/expediente.controller";

export const expedienteRoutes = Router();
expedienteRoutes.use(authenticateJWT);
expedienteRoutes.post("/upload-url", authorizeRoles("MESA_PARTES", "ADMIN"), generarUrlSubida);
expedienteRoutes.get("/", listarExpedientes);
expedienteRoutes.post("/", authorizeRoles("MESA_PARTES", "ADMIN"), crearExpediente);
expedienteRoutes.post("/:id/derivar", authorizeRoles("MESA_PARTES", "AREA_TECNICA", "GERENCIA"), derivarExpediente);
expedienteRoutes.get("/:id/documento", obtenerUrlDocumento);
