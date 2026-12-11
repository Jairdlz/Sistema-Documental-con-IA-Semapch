import { PrismaClient, RolUsuario } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const areas = await Promise.all([
    ["Mesa de Partes", "MP"], ["Gerencia General", "GG"], ["Gerencia Comercial", "GC"],
    ["Gerencia de Operaciones / Área Técnica", "GO"], ["Asesoría Legal", "AL"],
  ].map(([nombre, siglas]) => prisma.area.upsert({
    where: { id: siglas }, update: { nombre, activo: true }, create: { id: siglas, nombre, siglas },
  })));

  const mesa = areas[0];
  const comercial = areas[2];
  const operaciones = areas[3];
  const gerencia = areas[1];
  const legal = areas[4];

  const categorias = [
    ["TUPA-01", "Conexión domiciliaria de agua potable", ["Solicitud", "DNI/RUC", "Planos", "Copia de recibo"], 15, comercial.id],
    ["TUPA-02", "Conexión domiciliaria de alcantarillado", ["Solicitud", "DNI/RUC", "Plano perimétrico"], 15, operaciones.id],
    ["TUPA-03", "Reclamo por facturación", ["Solicitud", "DNI/RUC", "Recibo de agua"], 7, comercial.id],
    ["TUPA-04", "Corte y restitución del servicio", ["Solicitud", "DNI/RUC", "Constancia de deuda"], 3, operaciones.id],
  ] as const;

  for (const [codigo, nombre, requisitos, plazo, areaId] of categorias) {
    await prisma.categoriaTupa.upsert({
      where: { codigoTupa: codigo },
      update: { nombre, requisitos: [...requisitos], plazoDiasHabiles: plazo, areaDestinoDefaultId: areaId },
      create: { codigoTupa: codigo, nombre, descripcion: nombre, requisitos: [...requisitos], plazoDiasHabiles: plazo, areaDestinoDefaultId: areaId },
    });
  }

  const users = [
    ["admin", "Administrador", "SEMAPACH", "admin@semapach.gob.pe", RolUsuario.ADMIN, mesa.id],
    ["mesa", "Operador", "Mesa", "mesa@semapach.gob.pe", RolUsuario.MESA_PARTES, mesa.id],
    ["tecnica", "Especialista", "Técnico", "tecnica@semapach.gob.pe", RolUsuario.AREA_TECNICA, operaciones.id],
    ["gerencia", "Jefe", "Gerencia", "gerencia@semapach.gob.pe", RolUsuario.GERENCIA, gerencia.id],
  ] as const;

  for (const [dni, nombres, apellidos, email, rol, areaId] of users) {
    await prisma.usuario.upsert({
      where: { email },
      update: { rol, areaId, activo: true },
      create: { dni, nombres, apellidos, email, rol, areaId, passwordHash: await bcrypt.hash("SEMAPACH2027!", 12) },
    });
  }
  console.log("Seed SEMAPACH completado");
}

main().finally(() => prisma.$disconnect());
