import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../config/prisma";
import { env } from "../config/env";

export async function login(email: string, password: string, ipAddress: string) {
  const usuario = await prisma.usuario.findUnique({ where: { email } });
  if (!usuario || !usuario.activo) throw new Error("Credenciales inválidas");
  if (usuario.bloqueadoHasta && usuario.bloqueadoHasta > new Date()) throw new Error("Cuenta temporalmente bloqueada");

  const valido = await bcrypt.compare(password, usuario.passwordHash);
  if (!valido) {
    const intentos = usuario.intentosFallidos + 1;
    await prisma.usuario.update({
      where: { id: usuario.id },
      data: { intentosFallidos: intentos, bloqueadoHasta: intentos >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null },
    });
    await prisma.auditLog.create({ data: { usuarioId: usuario.id, accion: "LOGIN_FALLIDO", entidad: "Usuario", detalle: "Intento de acceso fallido", ipAddress } });
    throw new Error("Credenciales inválidas");
  }

  await prisma.usuario.update({ where: { id: usuario.id }, data: { intentosFallidos: 0, bloqueadoHasta: null } });
  await prisma.auditLog.create({ data: { usuarioId: usuario.id, accion: "LOGIN", entidad: "Usuario", detalle: "Inicio de sesión exitoso", ipAddress } });

  const payload = { id: usuario.id, rol: usuario.rol, areaId: usuario.areaId };
  const accessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: "15m" });
  const refreshToken = jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: "7d" });
  return { accessToken, refreshToken, usuario: { id: usuario.id, dni: usuario.dni, nombres: usuario.nombres, apellidos: usuario.apellidos, email: usuario.email, rol: usuario.rol, areaId: usuario.areaId } };
}
