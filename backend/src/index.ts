import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { env } from "./config/env";
import { authRoutes } from "./routes/auth.routes";
import { expedienteRoutes } from "./routes/expediente.routes";
import { iaRoutes } from "./routes/ia.routes";
import { reporteRoutes } from "./routes/reporte.routes";
import { usuarioRoutes } from "./routes/usuario.routes";
import { errorMiddleware } from "./middlewares/error.middleware";
import { prisma } from "./config/prisma";
import { logPrismaError } from "./utils/prisma-error";
import { adminSolicitudRoutes, publicRoutes } from "./routes/solicitud-acceso.routes";
import { adminRoutes } from "./routes/admin.routes";
import { tupaRoutes } from "./routes/tupa.routes";

const app = express();
app.use(helmet());
app.use(cors({
  origin: env.FRONTEND_ORIGIN || env.FRONTEND_URL || "http://localhost:3000",
  credentials: true,
}));
app.use(express.json({ limit: "12mb" }));

app.get("/api/health", (_req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));
app.get("/api/health/db", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  } catch (error) {
    const details = logPrismaError(error);
    res.status(503).json({
      ok: false,
      ...(details.code ? { code: details.code } : {}),
      ...(process.env.NODE_ENV === "development" ? { detail: details.message } : {}),
    });
  }
});
app.use("/api/auth", authRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/admin/solicitudes", adminSolicitudRoutes);
app.use("/api/tupa", tupaRoutes);
app.use("/api/expedientes", expedienteRoutes);
app.use("/api/ia", iaRoutes);
app.use("/api/reportes", reporteRoutes);
app.use("/api/usuarios", usuarioRoutes);
app.use(errorMiddleware);

const server = app.listen(env.PORT, () => console.log(`SEMAPACH backend escuchando en puerto ${env.PORT}`));

function shutdown() {
  server.close((error) => {
    if (error) {
      console.error("Error cerrando el servidor HTTP:", error);
      process.exitCode = 1;
    }
    void prisma.$disconnect().catch((disconnectError: unknown) => {
      console.error("Error desconectando Prisma:", disconnectError);
      process.exitCode = 1;
    });
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
