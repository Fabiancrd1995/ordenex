import { pesos, type Tono } from "@/lib/formato";

/** Etapas de un cambio. Las transiciones las controla la base de datos (supabase/008). */
export const CAMBIOS_ABIERTOS = ["solicitado", "aprobado", "por_confirmar", "por_pagar", "por_enviar", "por_devolver"];
/** Mientras está en una de estas, el producto nuevo sigue reservado. */
const CON_RESERVA = ["solicitado", "aprobado", "por_confirmar", "por_pagar"];

export const codigoCambio = (n: number) => "CAM-" + String(n).padStart(6, "0");

/** El mismo producto se repone al precio pagado solo si la falla no es del cliente. */
export const MOTIVOS_FALLA: readonly string[] = ["Llegó dañado", "Producto defectuoso", "Producto equivocado"];

export const MEDIOS_PAGO = ["Efectivo", "Transferencia", "Nequi", "Daviplata", "Tarjeta", "Otro"] as const;

export function estadoCambio(c: { estado: string; pago_registrado_en?: string | null }, devolucion?: string | null): { texto: string; tono: Tono } {
  switch (c.estado) {
    case "solicitado":
      return { texto: "Por aprobar", tono: "alerta" };
    case "aprobado":
      return devolucion === "en_revision" ? { texto: "En reacondicionamiento", tono: "violeta" } : { texto: "Aprobado · por recibir", tono: "primario" };
    case "por_confirmar":
      return { texto: "Por confirmar con el cliente", tono: "alerta" };
    case "por_pagar":
      return c.pago_registrado_en ? { texto: "Pago por confirmar", tono: "alerta" } : { texto: "Esperando el pago", tono: "alerta" };
    case "por_enviar":
      return { texto: "En envío", tono: "info" };
    case "por_devolver":
      return { texto: "Por enviar el dinero", tono: "alerta" };
    case "cerrado":
      return { texto: "Terminado", tono: "exito" };
    case "devolucion":
      return { texto: "Quedó como devolución", tono: "neutro" };
    case "cancelado":
      return { texto: "Cancelado por el cliente", tono: "neutro" };
    case "no_aceptado":
      return { texto: "No aceptado", tono: "peligro" };
    case "negado":
      return { texto: "Negado", tono: "peligro" };
    default:
      return { texto: "Anulado", tono: "neutro" };
  }
}

export const reservaVencida = (c: { estado: string; reserva_hasta: string }) => CON_RESERVA.includes(c.estado) && Date.parse(c.reserva_hasta) < Date.now();
export const conReserva = (estado: string) => CON_RESERVA.includes(estado);

export function textoSaldo(saldo: number) {
  if (Math.round(saldo) === 0) return "Sin saldo";
  return `${pesos(Math.abs(saldo))} a favor ${saldo > 0 ? "de la empresa" : "del cliente"}`;
}
