"use client";

import type { Notificacion } from "@/lib/notificaciones";
import { FilaNotificacion, useCambios } from "@/components/notificacion";

export function ListaNotificaciones({ filas }: { filas: Notificacion[] }) {
  const cambios = useCambios();
  return (
    <ul className="overflow-hidden rounded-xl border border-borde bg-superficie">
      {filas.map((n) => (
        <FilaNotificacion key={n.id} n={{ ...n, leida: cambios[n.id] ?? n.leida }} />
      ))}
    </ul>
  );
}
