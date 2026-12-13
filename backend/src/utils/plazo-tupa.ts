import { EstadoExpediente } from "@prisma/client";

export type SemaforoTupa = "VERDE" | "AMBAR" | "ROJO" | "CERRADO" | "SIN_PLAZO";

function comienzoDelDia(date: Date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

export function sumarDiasHabiles(start: Date, days: number) {
  const dueDate = new Date(start);
  let remaining = days;
  while (remaining > 0) {
    dueDate.setDate(dueDate.getDate() + 1);
    if (dueDate.getDay() !== 0 && dueDate.getDay() !== 6) remaining -= 1;
  }
  dueDate.setHours(23, 59, 59, 999);
  return dueDate;
}

function contarDiasHabiles(start: Date, end: Date) {
  const cursor = comienzoDelDia(start);
  const final = comienzoDelDia(end);
  let count = 0;
  while (cursor <= final) {
    if (cursor.getDay() !== 0 && cursor.getDay() !== 6) count += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

export function calcularPlazoTupa(
  fechaIngreso: Date,
  plazoDiasHabiles: number | null | undefined,
  estado: EstadoExpediente,
  now = new Date(),
) {
  if (estado === EstadoExpediente.ATENDIDO || estado === EstadoExpediente.ARCHIVADO) {
    return { fechaVencimiento: null, diasHabilesRestantes: null, semaforo: "CERRADO" as const };
  }
  if (!plazoDiasHabiles || plazoDiasHabiles < 1) {
    return { fechaVencimiento: null, diasHabilesRestantes: null, semaforo: "SIN_PLAZO" as const };
  }

  const fechaVencimiento = sumarDiasHabiles(fechaIngreso, plazoDiasHabiles);
  const hoy = comienzoDelDia(now);
  const vencimiento = comienzoDelDia(fechaVencimiento);
  const diaSiguiente = (date: Date) => {
    const result = new Date(date);
    result.setDate(result.getDate() + 1);
    return result;
  };
  const diasHabilesRestantes = hoy <= vencimiento
    ? contarDiasHabiles(diaSiguiente(hoy), vencimiento)
    : -contarDiasHabiles(diaSiguiente(vencimiento), hoy);
  const semaforo: SemaforoTupa = diasHabilesRestantes < 0
    ? "ROJO"
    : diasHabilesRestantes <= 3
      ? "AMBAR"
      : "VERDE";

  return { fechaVencimiento, diasHabilesRestantes, semaforo };
}
