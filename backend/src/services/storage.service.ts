import { randomUUID } from "crypto";
import { supabaseAdmin } from "../config/supabase";

export const EXPEDIENTES_BUCKET = "expedientes-semapach";

function safeFileName(fileName: string) {
  const normalized = fileName.normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/^_+|_+$/g, "");
  return normalized.slice(-120) || "documento";
}

export async function uploadDocument(pathPrefix: string, file: Express.Multer.File) {
  const path = `${pathPrefix}/${Date.now()}_${randomUUID()}_${safeFileName(file.originalname)}`;
  const { error } = await supabaseAdmin.storage.from(EXPEDIENTES_BUCKET).upload(path, file.buffer, {
    contentType: file.mimetype,
    upsert: false,
  });
  if (error) throw new Error(`No fue posible guardar el archivo en Supabase Storage: ${error.message}`);
  return path;
}

export async function moveTemporaryDocument(sourcePath: string, destinationPath: string) {
  if (!sourcePath.startsWith("temp/")) {
    throw new Error("La ruta temporal del documento no es válida.");
  }
  const { error } = await supabaseAdmin.storage.from(EXPEDIENTES_BUCKET).move(sourcePath, destinationPath);
  if (error) throw new Error(`No fue posible mover el documento en Supabase Storage: ${error.message}`);
}

export async function removeStoredDocument(path: string) {
  const { error } = await supabaseAdmin.storage.from(EXPEDIENTES_BUCKET).remove([path]);
  if (error) throw new Error(`No fue posible eliminar el archivo de Supabase Storage: ${error.message}`);
}

export async function createDocumentSignedUrl(path: string) {
  const { data, error } = await supabaseAdmin.storage.from(EXPEDIENTES_BUCKET).createSignedUrl(path, 900);
  if (error || !data?.signedUrl) {
    throw new Error(`No fue posible generar la URL firmada del documento${error ? `: ${error.message}` : "."}`);
  }
  return data.signedUrl;
}
