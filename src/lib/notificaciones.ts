import { ZONA } from "@/lib/formato";

export const DIAS_GUARDADAS = 60;
export const COLUMNAS_NOTIFICACION = "id, tipo, titulo, detalle, enlace, leida_en, creado_en";

type Registro = { id: number; tipo: string; titulo: string; detalle: string; enlace: string; leida_en: string | null; creado_en: string };
export type Notificacion = { id: number; tipo: string; titulo: string; detalle: string; enlace: string; leida: boolean; cuando: string };

const dia = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(d);

/** "Hace 3 min", "Hoy, 9:05 a. m.", "Ayer, 5:12 p. m." o la fecha. */
export function hace(iso: string, ahora = new Date()) {
  const d = new Date(iso);
  const min = Math.floor((ahora.getTime() - d.getTime()) / 60_000);
  if (min < 1) return "Ahora";
  if (min < 60) return `Hace ${min} min`;
  const hora = new Intl.DateTimeFormat("es-CO", { timeStyle: "short", timeZone: ZONA }).format(d);
  if (dia(d) === dia(ahora)) return `Hoy, ${hora}`;
  if (dia(d) === dia(new Date(ahora.getTime() - 864e5))) return `Ayer, ${hora}`;
  return `${new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: ZONA }).format(d)}, ${hora}`;
}

export function aNotificacion({ leida_en, creado_en, ...n }: Registro): Notificacion {
  // Espacio que no se parte: «15 %» queda siempre en la misma línea.
  return { ...n, detalle: n.detalle.replace(/ %/g, "\u00a0%"), leida: leida_en !== null, cuando: hace(creado_en) };
}
