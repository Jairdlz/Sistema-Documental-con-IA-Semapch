export type RolUsuario = "ADMIN" | "MESA_PARTES" | "AREA_TECNICA" | "GERENCIA";
export interface Usuario {
  id: string;
  dni: string;
  nombres: string;
  apellidos: string;
  email: string;
  rol: RolUsuario;
  areaId: string;
}
