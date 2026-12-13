import { getPrismaErrorDetails } from "./prisma-error";

const RETRYABLE_CODES = new Set(["P1001", "P1017"]);

function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function withPrismaRetry<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    const { code } = getPrismaErrorDetails(error);
    if (!code || !RETRYABLE_CODES.has(code)) throw error;

    console.warn(`[PRISMA_RETRY] Prisma returned ${code}; retrying once after 500ms.`);
    await wait(500);
    return operation();
  }
}
