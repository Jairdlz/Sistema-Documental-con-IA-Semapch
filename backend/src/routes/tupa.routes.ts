import { Router } from "express";
import { actualizarCategoriaTupa, crearCategoriaTupa, desactivarCategoriaTupa, listarCategoriasTupa } from "../controllers/tupa.controller";
import { authenticateJWT } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
import { asyncHandler } from "../middlewares/async-handler";

export const tupaRoutes = Router();
tupaRoutes.use(authenticateJWT);
tupaRoutes.get("/", authorizeRoles("ADMIN", "MESA_PARTES", "AREA_TECNICA", "GERENCIA"), asyncHandler(listarCategoriasTupa));
tupaRoutes.post("/", authorizeRoles("ADMIN"), asyncHandler(crearCategoriaTupa));
tupaRoutes.patch("/:id", authorizeRoles("ADMIN"), asyncHandler(actualizarCategoriaTupa));
tupaRoutes.delete("/:id", authorizeRoles("ADMIN"), asyncHandler(desactivarCategoriaTupa));
