import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { authRoutes } from "./routes/auth.routes";
import { expedienteRoutes } from "./routes/expediente.routes";
import { iaRoutes } from "./routes/ia.routes";
import { reporteRoutes } from "./routes/reporte.routes";
import { errorMiddleware } from "./middlewares/error.middleware";

const app = express();
app.use(helmet());
app.use(cors({ origin: env.FRONTEND_ORIGIN, credentials: true }));
app.use(express.json({ limit: "12mb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));
app.use("/api/auth", authRoutes);
app.use("/api/expedientes", expedienteRoutes);
app.use("/api/ia", iaRoutes);
app.use("/api/reportes", reporteRoutes);
app.use(errorMiddleware);

app.listen(env.PORT, () => console.log(`SEMAPACH backend escuchando en puerto ${env.PORT}`));
