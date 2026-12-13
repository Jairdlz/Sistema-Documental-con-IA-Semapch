import { randomInt } from "crypto";
import { RolUsuario } from "@prisma/client";
import type { User } from "@supabase/supabase-js";
import { prisma } from "../config/prisma";
import { supabaseAdmin } from "../config/supabase";

let syncInProgress: Promise<number> | null = null;

export class UserSyncError extends Error {
  constructor(message: string, readonly statusCode: number) {
    super(message);
    this.name = "UserSyncError";
  }
}

function metadataString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function inferRole(email: string, appMetadata: Record<string, unknown>) {
  const trustedRole = metadataString(appMetadata.rol);
  if (Object.values(RolUsuario).includes(trustedRole as RolUsuario)) return trustedRole as RolUsuario;

  const localPart = email.split("@")[0].toLowerCase();
  const tokens = localPart.split(/[._+-]/);
  if (tokens.includes("admin")) return RolUsuario.ADMIN;
  if (tokens.includes("tecnico")) return RolUsuario.AREA_TECNICA;
  if (tokens.includes("gerencia")) return RolUsuario.GERENCIA;
  return RolUsuario.MESA_PARTES;
}

async function unusedDni(preferredDni: string) {
  if (/^\d{8}$/.test(preferredDni)) {
    const existing = await prisma.usuario.findFirst({ where: { dni: preferredDni }, select: { id: true } });
    if (!existing) return preferredDni;
  }

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = String(randomInt(10_000_000, 100_000_000));
    const existing = await prisma.usuario.findFirst({ where: { dni: candidate }, select: { id: true } });
    if (!existing) return candidate;
  }
  throw new Error("No se pudo generar un DNI temporal único para sincronizar un usuario de Supabase.");
}

async function chooseArea(user: User, role: RolUsuario, areas: Array<{ id: string; siglas: string }>) {
  const appMetadataAreaId = metadataString(user.app_metadata?.areaId);
  const trustedArea = areas.find((area) => area.id === appMetadataAreaId);
  if (trustedArea) return trustedArea;

  const areaByRole: Partial<Record<RolUsuario, string>> = {
    ADMIN: "GG",
    MESA_PARTES: "MDP",
    AREA_TECNICA: "GOP",
    GERENCIA: "GG",
  };
  const roleArea = areas.find((area) => area.siglas === areaByRole[role]);
  return roleArea ?? areas[0];
}

async function listAllAuthUsers() {
  const users: User[] = [];
  const perPage = 1000;
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new UserSyncError(`No se pudieron consultar los usuarios de Supabase Auth: ${error.message}`, 502);
    }
    users.push(...data.users);
    if (data.users.length < perPage) return users;
  }
}

async function synchronizeUsers() {
  const [authUsers, areas] = await Promise.all([
    listAllAuthUsers(),
    prisma.area.findMany({ where: { activo: true }, select: { id: true, siglas: true }, orderBy: { nombre: "asc" } }),
  ]);
  if (authUsers.length === 0) return 0;
  if (areas.length === 0) {
    throw new UserSyncError("No hay áreas activas para sincronizar usuarios de Supabase Auth con Prisma.", 503);
  }

  let createdCount = 0;
  for (const authUser of authUsers) {
    const email = authUser.email?.trim().toLowerCase();
    if (!email) continue;

    const byAuthId = await prisma.usuario.findUnique({ where: { authUserId: authUser.id }, select: { id: true } });
    if (byAuthId) continue;

    const byEmail = await prisma.usuario.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, authUserId: true },
    });
    if (byEmail) {
      if (byEmail.authUserId !== authUser.id) {
        console.warn(`[AUTH_USER_SYNC_CONFLICT] El correo ${email} ya está vinculado a otro usuario de Prisma; no se modificó.`);
      }
      continue;
    }

    const userMetadata = authUser.user_metadata ?? {};
    const role = inferRole(email, authUser.app_metadata ?? {});
    const area = await chooseArea(authUser, role, areas);
    if (!area) throw new UserSyncError("No se encontró un área activa para sincronizar el usuario.", 503);

    const metadataDni = metadataString(userMetadata.dni);
    const dni = await unusedDni(metadataDni);
    const nombres = metadataString(userMetadata.nombres) || email.split("@")[0];
    const apellidos = metadataString(userMetadata.apellidos) || "SEMAPACH";

    try {
      await prisma.usuario.create({
        data: {
          authUserId: authUser.id,
          email,
          nombres,
          apellidos,
          dni,
          rol: role,
          areaId: area.id,
          activo: !authUser.banned_until || new Date(authUser.banned_until) <= new Date(),
        },
      });
      createdCount += 1;
    } catch (error) {
      const current = await prisma.usuario.findFirst({
        where: {
          OR: [
            { authUserId: authUser.id },
            { email: { equals: email, mode: "insensitive" } },
          ],
        },
        select: { authUserId: true },
      });
      if (current?.authUserId === authUser.id) continue;
      throw error;
    }
  }

  if (createdCount > 0) {
    console.info(`[AUTH_USER_SYNC] Se sincronizaron ${createdCount} usuarios nuevos de Supabase Auth con Prisma.`);
  }
  return createdCount;
}

export function sincronizarUsuariosSupabase() {
  if (!syncInProgress) {
    syncInProgress = synchronizeUsers().finally(() => {
      syncInProgress = null;
    });
  }
  return syncInProgress;
}
