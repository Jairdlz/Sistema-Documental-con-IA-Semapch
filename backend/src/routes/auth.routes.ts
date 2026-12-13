import { Router } from "express";
import { meController, loginController, logoutController } from "../controllers/auth.controller";
import { authenticateJWT } from "../middlewares/auth.middleware";
import rateLimit from "express-rate-limit";

export const authRoutes = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Demasiados intentos. Intenta nuevamente en 15 minutos." },
});

authRoutes.get("/me", authenticateJWT, meController);
authRoutes.post("/login", loginLimiter, loginController);
authRoutes.post("/logout", logoutController);
