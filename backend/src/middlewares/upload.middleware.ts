import multer from "multer";

export class UploadValidationError extends Error {
  readonly statusCode = 400;
}

export function validateDocumentSignature(file: Express.Multer.File) {
  const signature = file.buffer.subarray(0, 8);
  const valid = file.mimetype === "application/pdf"
    ? file.buffer.subarray(0, 5).toString("ascii") === "%PDF-"
    : file.mimetype === "image/jpeg"
      ? signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff
      : signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (!valid) throw new UploadValidationError("El contenido del archivo no coincide con su tipo declarado.");
}

const allowedMimeTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);

export const uploadDocument = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new UploadValidationError("Solo se permiten archivos PDF, JPG o PNG."));
      return;
    }
    callback(null, true);
  },
});
