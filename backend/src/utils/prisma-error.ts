import { Prisma } from "@prisma/client";

export interface PrismaErrorDetails {
  isPrismaError: boolean;
  code?: string;
  message: string;
}

export function getPrismaErrorDetails(error: unknown): PrismaErrorDetails {
  const isPrismaError =
    error instanceof Prisma.PrismaClientKnownRequestError ||
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientUnknownRequestError ||
    error instanceof Prisma.PrismaClientRustPanicError ||
    error instanceof Prisma.PrismaClientValidationError;
  let code: string | undefined;

  if (error instanceof Prisma.PrismaClientKnownRequestError) code = error.code;
  else if (error instanceof Prisma.PrismaClientInitializationError) code = error.errorCode ?? undefined;
  else if (error && typeof error === "object" && "code" in error && typeof error.code === "string") code = error.code;

  const rawMessage = error instanceof Error ? error.message : String(error);
  const providerCode = rawMessage.match(/\(([A-Z][A-Z0-9_]+)\)/)?.[1];
  if (!code && providerCode) {
    code = providerCode;
  } else if (!code && /can't reach database server|could not connect to server|connection refused/i.test(rawMessage)) {
    code = "P1001";
  } else if (!code && /authentication failed against database server|password authentication failed/i.test(rawMessage)) {
    code = "P1000";
  } else if (!code && /timed out fetching a new connection from the connection pool/i.test(rawMessage)) {
    code = "P1002";
  }

  const message = rawMessage.replace(/postgres(?:ql)?:\/\/[^@\s]+@/gi, "postgresql://[REDACTED]@");
  return { isPrismaError, code, message };
}

export function logPrismaError(error: unknown) {
  const details = getPrismaErrorDetails(error);
  const stack = error instanceof Error
    ? error.stack?.replace(/postgres(?:ql)?:\/\/[^@\s]+@/gi, "postgresql://[REDACTED]@")
    : undefined;
  console.error("[PRISMA_ERROR]", { code: details.code, message: details.message, stack });
  return details;
}
