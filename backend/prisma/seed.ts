import "dotenv/config";
import { RolUsuario } from "@prisma/client";
import { supabaseAdmin } from "../src/config/supabase";
import { prisma } from "../src/config/prisma";

const seedPassword = process.env.SEED_USER_PASSWORD;

if (!seedPassword || seedPassword.length < 12) {
  throw new Error("Configura SEED_USER_PASSWORD (mínimo 12 caracteres) en backend/.env para ejecutar el seed.");
}

async function main() {
  const areas = [
    { id: "MDP", nombre: "Mesa de Partes", siglas: "MDP" },
    { id: "GOP", nombre: "Gerencia de Operaciones / Área Técnica", siglas: "GOP" },
    { id: "GCO", nombre: "Gerencia Comercial", siglas: "GCO" },
    { id: "GG", nombre: "Gerencia General", siglas: "GG" },
  ];

  for (const area of areas) {
    await prisma.area.upsert({
      where: { id: area.id },
      update: { nombre: area.nombre, siglas: area.siglas, activo: true },
      create: area,
    });
  }

  const categorias = [
    { codigoTupa: "TUPA-01", nombre: "Factibilidad de Servicios de Agua Potable y Alcantarillado", requisitos: ["Solicitud dirigida al Gerente General de EPS SEMAPACH S.A.", "Copia simple de DNI del titular o vigencia de poder", "Plano de ubicación o croquis del predio en Chincha", "Documento que acredite propiedad o constancia de posesión"], plazoDiasHabiles: 10, areaDestinoDefaultId: "GOP" },
    { codigoTupa: "TUPA-02", nombre: "Reclamo Comercial por Facturación o Consumo Elevado", requisitos: ["Formulario de reclamo comercial debidamente firmado", "Copia del recibo de agua cuestionado", "Copia de DNI del titular o usuario del suministro"], plazoDiasHabiles: 15, areaDestinoDefaultId: "GCO" },
    { codigoTupa: "TUPA-03", nombre: "Instalación de Nueva Conexión Domiciliaria de Agua Potable", requisitos: ["Certificado de factibilidad aprobado", "Copia de DNI del propietario", "Comprobante de pago por derecho de conexión", "Autorización municipal de rotura de pista/vereda"], plazoDiasHabiles: 12, areaDestinoDefaultId: "GOP" },
    { codigoTupa: "TUPA-04", nombre: "Reapertura de Servicio de Agua Potable por Corte", requisitos: ["Solicitud simple indicando código de suministro", "Comprobante de pago de deuda pendiente y derecho de reapertura", "Copia de DNI del solicitante"], plazoDiasHabiles: 2, areaDestinoDefaultId: "GCO" },
    { codigoTupa: "TUPA-05", nombre: "Inspección Técnica de Campo por Fuga o Baja Presión en Red", requisitos: ["Solicitud o reporte de incidencia técnica", "Código de suministro y dirección exacta en Chincha", "Copia de DNI del solicitante"], plazoDiasHabiles: 5, areaDestinoDefaultId: "GOP" },
    { codigoTupa: "TUPA-06", nombre: "Cambio de Titularidad del Suministro de Agua", requisitos: ["Solicitud de cambio de nombre en el padrón de usuarios", "Copia literal de dominio o escritura pública actualizada", "Copia de DNI del nuevo propietario", "Último recibo de agua cancelado"], plazoDiasHabiles: 7, areaDestinoDefaultId: "GCO" },
  ];

  for (const categoria of categorias) {
    const { codigoTupa, ...data } = categoria;
    const categoriaData = { ...data, descripcion: data.nombre };
    await prisma.categoriaTupa.upsert({
      where: { codigoTupa },
      update: categoriaData,
      create: { codigoTupa, ...categoriaData },
    });
  }

  const users: Array<{
    dni: string;
    nombres: string;
    apellidos: string;
    email: string;
    rol: RolUsuario;
    areaId: string;
  }> = [
    { dni: "00000001", nombres: "Administrador", apellidos: "SEMAPACH", email: "admin@semapach.gob.pe", rol: RolUsuario.ADMIN, areaId: "GG" },
    { dni: "00000002", nombres: "Operador", apellidos: "Mesa de Partes", email: "mesapartes@semapach.gob.pe", rol: RolUsuario.MESA_PARTES, areaId: "MDP" },
    { dni: "00000003", nombres: "Especialista", apellidos: "Técnico", email: "tecnico@semapach.gob.pe", rol: RolUsuario.AREA_TECNICA, areaId: "GOP" },
    { dni: "00000004", nombres: "Jefe", apellidos: "Gerencia", email: "gerencia@semapach.gob.pe", rol: RolUsuario.GERENCIA, areaId: "GG" },
  ];

  const authUsers = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (authUsers.error) throw new Error(`No se pudieron consultar usuarios de Supabase Auth: ${authUsers.error.message}`);

  for (const perfil of users) {
    const existingAuthUser = authUsers.data.users.find((item) => item.email?.toLowerCase() === perfil.email);
    const authResult = existingAuthUser
      ? await supabaseAdmin.auth.admin.updateUserById(existingAuthUser.id, { password: seedPassword, email_confirm: true })
      : await supabaseAdmin.auth.admin.createUser({ email: perfil.email, password: seedPassword, email_confirm: true });

    if (authResult.error) throw new Error(`No se pudo sincronizar ${perfil.email} con Supabase Auth: ${authResult.error.message}`);
    const authUser = authResult.data.user;
    if (!authUser) throw new Error(`Supabase Auth no devolvió el usuario ${perfil.email}.`);

    await prisma.usuario.upsert({
      where: { email: perfil.email },
      update: { authUserId: authUser.id, rol: perfil.rol, areaId: perfil.areaId, activo: true },
      create: { ...perfil, authUserId: authUser.id },
    });
  }

  console.log("Seed SEMAPACH completado: áreas, categorías TUPA y usuarios sincronizados.");
}

main()
  .catch((error: unknown) => {
    if (error && typeof error === "object" && "code" in error) {
      console.error("Error de Prisma durante el seed:", error.code);
    }
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
