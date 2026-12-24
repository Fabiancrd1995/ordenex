export const ZONA = "America/Bogota";

export function pesos(v: number | string | null | undefined) {
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(v ?? 0));
}

export function fecha(v: string | null | undefined, conHora = true) {
  if (!v) return "—";
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    ...(conHora ? { timeStyle: "short" } : {}),
    timeZone: ZONA,
  }).format(new Date(v));
}

export function codigoOrden(n: number | string) {
  return "ORD-" + String(n).padStart(6, "0");
}

export type Tono = "neutro" | "primario" | "exito" | "alerta" | "peligro" | "violeta" | "info";

export const ESTADOS_ORDEN: Record<string, { texto: string; tono: Tono }> = {
  pendiente_aprobacion: { texto: "Pendiente de aprobación", tono: "alerta" },
  rechazada: { texto: "Rechazada", tono: "peligro" },
  reservada: { texto: "Reservada por cambio", tono: "alerta" },
  confirmada: { texto: "Confirmada", tono: "primario" },
  en_preparacion: { texto: "En preparación", tono: "violeta" },
  despachada: { texto: "Despachada", tono: "info" },
  entregada: { texto: "Entregada", tono: "exito" },
  cancelada: { texto: "Cancelada", tono: "neutro" },
  no_recibida: { texto: "No recibida", tono: "alerta" },
  devuelta: { texto: "Devuelta", tono: "neutro" },
};

export const ESTADOS_PROSPECTO: Record<string, { texto: string; tono: Tono }> = {
  nuevo: { texto: "Nuevo", tono: "info" },
  contactado: { texto: "Contactado", tono: "primario" },
  en_negociacion: { texto: "En negociación", tono: "violeta" },
  ganado: { texto: "Ganado", tono: "exito" },
  perdido: { texto: "Perdido", tono: "peligro" },
};

export const ORIGENES: Record<string, string> = {
  redes: "Redes sociales",
  pagina_web: "Página web",
  otra_pagina: "Otra página / marketplace",
  referido: "Referido",
  punto_fisico: "Punto físico",
  llamada: "Llamada entrante",
  otro: "Otro",
};

export const TIPOS_ACTIVIDAD: Record<string, string> = {
  nota: "Nota",
  llamada: "Llamada",
  whatsapp: "WhatsApp",
  correo: "Correo",
  visita: "Visita",
  estado: "Cambio de estado",
  asignacion: "Asignación",
  orden: "Orden",
};

export const TIPOS_DOCUMENTO = ["CC", "NIT", "CE", "PAS", "TI"] as const;

/** Limpia un término de búsqueda para usarlo en filtros .or() de PostgREST. */
export function terminoBusqueda(q: string) {
  return q.replace(/[%,()*\\]/g, " ").trim().slice(0, 60);
}

export function textoError(e: unknown) {
  const m = (e as { message?: string })?.message ?? String(e);
  return m.replace(/^.*?ERROR:\s*/, "");
}
