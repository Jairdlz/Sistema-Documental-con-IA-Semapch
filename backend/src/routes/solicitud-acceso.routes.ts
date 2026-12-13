import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticateJWT } from "../middlewares/auth.middleware";
import { authorizeRoles } from "../middlewares/role.middleware";
import {
  aprobarSolicitud,
  crearSolicitudAcceso,
  listarAreasPublicas,
  listarSolicitudesAdmin,
  rechazarSolicitud,
} from "../controllers/solicitud-acceso.controller";

export const publicRoutes = Router();
export const adminSolicitudRoutes = Router();

const solicitudLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Se alcanzó el límite de solicitudes. Intenta nuevamente más tarde." },
});

publicRoutes.get("/areas", listarAreasPublicas);
publicRoutes.post("/solicitudes-acceso", solicitudLimiter, crearSolicitudAcceso);

adminSolicitudRoutes.use(authenticateJWT, authorizeRoles("ADMIN"));
adminSolicitudRoutes.get("/", listarSolicitudesAdmin);
adminSolicitudRoutes.post("/:id/aprobar", aprobarSolicitud);
adminSolicitudRoutes.post("/:id/rechazar", rechazarSolicitud);
