import "dotenv/config";
import { resolve } from "path";
import { prisma } from "../src/config/prisma";

async function main() {
  if (process.argv[2]) process.env.TESIS_DATA_DIR = resolve(process.argv[2]);
  const { importarMuestraTesis } = await import("../src/services/tesis-muestra.service");
  const result = await importarMuestraTesis();
  console.log(
    `Seed de tesis completado: ${result.importados} expedientes; ${result.corregidos} correcciones IA; ${result.reemplazados} registros de muestra reemplazados.`,
  );
  if (result.cleanupWarnings) {
    console.error(`Advertencia: quedaron ${result.cleanupWarnings} archivos previos de muestra por limpiar en Storage.`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
