import { Router } from "express";
import { authenticateJWT } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
import { actualizarUsuario, crearUsuario, listarUsuarios } from "../controllers/usuario.controller";
import { asyncHandler } from "../middlewares/async-handler";

export const usuarioRoutes = Router();
usuarioRoutes.use(authenticateJWT, authorizeRoles("ADMIN"));
usuarioRoutes.get("/", asyncHandler(listarUsuarios));
usuarioRoutes.post("/", asyncHandler(crearUsuario));
usuarioRoutes.patch("/:id", asyncHandler(actualizarUsuario));
