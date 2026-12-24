import { codigoOrden, type Tono } from "@/lib/formato";

/** Etapas de un rechazo o una devolución. Las transiciones las controla la base de datos (supabase/007 y 008). */
export type Devolucion = { numero: number | null; tipo: "rechazo" | "devolucion"; estado: string; regreso: string | null };

export const ESTADOS_ABIERTOS = ["solicitada", "aprobada", "en_revision", "en_decision"];
export const LO_VEN = ["ordenes.ver_propias", "ordenes.ver_grupo", "ordenes.ver_todas", "logistica.ver"];

export const codigoDevolucion = (n: number) => "DEV-" + String(n).padStart(6, "0");

/** Las devoluciones tienen número propio; un pedido no recibido se identifica por su orden. */
export function referencia(d: Pick<Devolucion, "numero">, orden: number) {
  return d.numero === null ? codigoOrden(orden) : codigoDevolucion(d.numero);
}

export function estadoDevolucion(d: Omit<Devolucion, "numero">): { texto: string; tono: Tono } {
  switch (d.estado) {
    case "solicitada":
      return { texto: "Por aprobar", tono: "alerta" };
    case "aprobada":
      return d.tipo === "rechazo" ? { texto: "No recibida · en regreso", tono: "alerta" } : { texto: "Aprobada · por recibir", tono: "primario" };
    case "en_revision":
      return { texto: "En reacondicionamiento", tono: "violeta" };
    case "en_decision":
      return { texto: "Esperando al cliente", tono: "alerta" };
    case "aceptada":
      if (d.tipo === "rechazo") return { texto: "Devuelta", tono: "neutro" };
      return { texto: d.regreso ? "Aceptada en parte" : "Aceptada", tono: "exito" };
    case "no_aceptada":
      return { texto: "No aceptada", tono: "peligro" };
    case "retirada":
      return { texto: "Cancelada por el cliente", tono: "neutro" };
    case "negada":
      return { texto: "Negada", tono: "peligro" };
    default:
      return { texto: "Anulada", tono: "neutro" };
  }
}

export const MOTIVOS_RECHAZO = [
  "Se arrepintió de la compra",
  "No estaba en la dirección",
  "Dirección errada",
  "Llegó dañado",
  "Producto equivocado",
  "Otro",
] as const;

export const MOTIVOS_DEVOLUCION = [
  "No le sirvió",
  "Se arrepintió de la compra",
  "Llegó dañado",
  "Producto defectuoso",
  "Producto equivocado",
  "Otro",
] as const;

export const TIPOS_KO: Record<string, string> = { fabrica: "KO fábrica", transporte: "KO transporte" };
export const RESPONSABLES: Record<string, string> = { fabricante: "Fabricante", mensajeria: "Empresa de mensajería", empresa: "La empresa (envío propio)" };
