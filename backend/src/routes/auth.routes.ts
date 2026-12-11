import { Router } from "express";
import rateLimit from "express-rate-limit";
import { loginController, logoutController, refreshController } from "../controllers/auth.controller";

export const authRoutes = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: "draft-7", legacyHeaders: false });

authRoutes.post("/login", loginLimiter, loginController);
authRoutes.post("/refresh", refreshController);
authRoutes.post("/logout", logoutController);
