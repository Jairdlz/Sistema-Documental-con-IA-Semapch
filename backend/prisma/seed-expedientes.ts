import "dotenv/config";
import { extname, dirname, resolve } from "path";
import { prisma } from "../src/config/prisma";

async function main() {
  const suppliedPath = process.argv[2];
  if (suppliedPath) {
    const absolutePath = resolve(suppliedPath);
    process.env.TESIS_DATA_DIR = extname(absolutePath).toLowerCase() === ".csv" ? dirname(absolutePath) : absolutePath;
  }
  const { importarMuestraTesis } = await import("../src/services/tesis-muestra.service");
  const result = await importarMuestraTesis();
  console.log(
    `Muestra cargada: ${result.importados} expedientes; ${result.corregidos} correcciones IA; ${result.reemplazados} reemplazos.`,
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
