import { z } from "zod";

export const esquemaClave = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres")
  .max(72, "La contraseña es demasiado larga")
  .regex(/[A-Za-z]/, "La contraseña debe incluir al menos una letra")
  .regex(/[0-9]/, "La contraseña debe incluir al menos un número");

export const esquemaUsuario = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,30}$/, "El usuario debe tener de 3 a 30 caracteres: letras minúsculas, números, punto, guion");

export const textoOpcional = z
  .string()
  .trim()
  .max(200)
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export function primerError(e: z.ZodError) {
  return e.issues[0]?.message ?? "Datos no válidos";
}

/** Genera una contraseña temporal legible (sin caracteres ambiguos). */
export function generarClaveTemporal() {
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const numeros = "23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(10));
  let clave = "";
  for (let i = 0; i < 7; i++) clave += letras[bytes[i] % letras.length];
  for (let i = 7; i < 10; i++) clave += numeros[bytes[i] % numeros.length];
  return clave;
}
