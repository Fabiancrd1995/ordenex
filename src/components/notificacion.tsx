"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ArrowLeftRight, Ban, Bell, CircleCheck, CircleX, ClipboardCheck, HandCoins, PackageSearch, PackageCheck, PackageOpen, PackageX, Tags, Truck, Undo2, UserRoundPlus } from "lucide-react";
import type { Notificacion } from "@/lib/notificaciones";
import { mostrarAviso } from "@/components/avisos";
import { cx } from "@/components/ui";

export const EVENTO_MARCADA = "ordenex:notificacion";
export type Marcada = { id: number; leida: boolean; fase: "cambio" | "fin" };

// Lo marcado en esta pestaña. La lista completa lo aplica encima de lo que trajo del servidor,
// así coincide con la campana y también al volver con el botón "atrás".
type Cambios = Readonly<Record<number, boolean>>;
const NINGUNO: Cambios = {};
let cambios = NINGUNO;
const oyentes = new Set<() => void>();
const suscribir = (avisar: () => void) => {
  oyentes.add(avisar);
  return () => {
    oyentes.delete(avisar);
  };
};
export const useCambios = () => useSyncExternalStore(suscribir, () => cambios, () => NINGUNO);

function anunciar(m: Marcada) {
  cambios = { ...cambios, [m.id]: m.leida };
  oyentes.forEach((avisar) => avisar());
  window.dispatchEvent(new CustomEvent<Marcada>(EVENTO_MARCADA, { detail: m }));
}

/** Cambia el aviso en pantalla de inmediato y lo guarda; si no se pudo guardar, lo devuelve a como estaba. */
export async function marcar(id: number, leida: boolean) {
  anunciar({ id, leida, fase: "cambio" });
  let guardado = false;
  try {
    const r = await fetch("/api/notificaciones", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, leida }),
      keepalive: true, // se termina de guardar aunque se cambie de pantalla
    });
    guardado = r.ok && !r.redirected;
  } catch {
    // Sin conexión: se trata igual que un guardado fallido.
  }
  if (!guardado) mostrarAviso("No se pudo cambiar la notificación. Revisa tu conexión e inténtalo de nuevo.", "error");
  anunciar({ id, leida: guardado ? leida : !leida, fase: "fin" });
}

const ASPECTO: Record<string, [typeof Bell, string]> = {
  descuento_pendiente: [Tags, "bg-alerta/15 text-alerta"],
  descuento_aprobado: [CircleCheck, "bg-exito/15 text-exito"],
  descuento_rechazado: [CircleX, "bg-peligro/15 text-peligro"],
  orden_por_alistar: [ClipboardCheck, "bg-primario/15 text-primario-claro"],
  orden_despachada: [Truck, "bg-info/15 text-info"],
  orden_entregada: [PackageCheck, "bg-exito/15 text-exito"],
  orden_cancelada: [Ban, "bg-peligro/15 text-peligro"],
  orden_no_recibida: [PackageX, "bg-alerta/15 text-alerta"],
  devolucion_solicitada: [Undo2, "bg-alerta/15 text-alerta"],
  devolucion_aprobada: [CircleCheck, "bg-exito/15 text-exito"],
  devolucion_negada: [CircleX, "bg-peligro/15 text-peligro"],
  devolucion_por_recibir: [PackageOpen, "bg-primario/15 text-primario-claro"],
  devolucion_revisada: [Undo2, "bg-violeta/15 text-violeta-claro"],
  cambio_solicitado: [ArrowLeftRight, "bg-alerta/15 text-alerta"],
  cambio_aprobado: [CircleCheck, "bg-exito/15 text-exito"],
  cambio_negado: [CircleX, "bg-peligro/15 text-peligro"],
  cambio_por_confirmar: [ArrowLeftRight, "bg-alerta/15 text-alerta"],
  cambio_pago: [HandCoins, "bg-alerta/15 text-alerta"],
  cambio_en_marcha: [Truck, "bg-info/15 text-info"],
  cambio_por_devolver: [HandCoins, "bg-alerta/15 text-alerta"],
  cambio_cerrado: [ArrowLeftRight, "bg-exito/15 text-exito"],
  poco_stock: [PackageSearch, "bg-peligro/15 text-peligro"],
  prospecto_asignado: [UserRoundPlus, "bg-violeta/15 text-violeta-claro"],
};

export function FilaNotificacion({ n, onAbrir }: { n: Notificacion; onAbrir?: () => void }) {
  const [Icono, color] = ASPECTO[n.tipo] ?? [Bell, "bg-superficie-3 text-texto-suave"];
  return (
    <li className={cx("relative flex gap-3 border-b border-borde px-4 py-3 last:border-b-0", n.leida ? "hover:bg-superficie-2/60" : "bg-primario/10 hover:bg-primario/15")}>
      <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", color)}>
        <Icono className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        {/* El enlace cubre toda la fila; el botón de marcar queda por encima. */}
        <Link
          href={n.enlace}
          prefetch={false}
          onClick={() => {
            if (!n.leida) void marcar(n.id, true);
            onAbrir?.();
          }}
          className="block pr-5 after:absolute after:inset-0"
        >
          <span className={cx("block text-sm", n.leida ? "font-medium" : "font-semibold")}>
            {n.titulo}
            {!n.leida && <span className="sr-only"> (sin leer)</span>}
          </span>
          <span className="block break-words text-sm text-texto-suave">{n.detalle}</span>
        </Link>
        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 text-xs">
          <span className="text-texto-suave">{n.cuando}</span>
          <button
            type="button"
            onClick={() => void marcar(n.id, !n.leida)}
            aria-label={`Marcar como ${n.leida ? "no leída" : "leída"}: ${n.titulo}, ${n.detalle}`}
            className="relative z-10 -my-1 rounded py-1.5 font-medium text-primario-claro hover:underline"
          >
            Marcar como {n.leida ? "no leída" : "leída"}
          </button>
        </div>
      </div>
      {!n.leida && <span aria-hidden className="absolute right-4 top-4 h-2.5 w-2.5 rounded-full bg-primario-claro" />}
    </li>
  );
}
