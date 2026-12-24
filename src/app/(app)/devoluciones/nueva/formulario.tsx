"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import type { LineaPorDevolver } from "@/lib/devolucion-orden";
import { MOTIVOS_DEVOLUCION } from "@/lib/devoluciones";
import { pesos } from "@/lib/formato";
import { useAccion } from "@/components/avisos";
import { AreaTexto, Aviso, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { solicitarDevolucion } from "../acciones";

export function FormularioDevolucion({ orden, lineas }: { orden: string; lineas: LineaPorDevolver[] }) {
  const [estado, accion, pendiente] = useAccion(solicitarDevolucion, "Devolución solicitada. Falta que la aprueben.");
  const [cantidades, setCantidades] = useState<Record<number, number>>({});
  const elegidas = lineas.map((l) => ({ ...l, cantidad: cantidades[l.id] ?? 0 })).filter((l) => l.cantidad > 0);
  const valor = elegidas.reduce((s, l) => s + (l.total * l.cantidad) / l.vendidas, 0);

  return (
    <form action={accion} className="space-y-5">
      <input type="hidden" name="id" value={orden} />
      <input type="hidden" name="items" value={JSON.stringify(elegidas.map((l) => ({ item: l.id, cantidad: l.cantidad })))} />
      <ul className="divide-y divide-borde rounded-lg border border-borde">
        {lineas.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1 basis-48">
              <p className="text-sm">{l.descripcion}</p>
              <p className="text-xs text-texto-tenue">
                {l.sku && <span className="font-mono">{l.sku} · </span>}
                pagó {pesos(l.total / l.vendidas)} c/u
              </p>
            </div>
            {l.disponible === 0 ? (
              <span className="text-sm text-texto-tenue">Ya está en otra devolución</span>
            ) : (
              <label className="flex items-center gap-2 whitespace-nowrap text-sm text-texto-suave">
                Devuelve
                <span className="w-20 shrink-0">
                  <Entrada
                    type="number"
                    min={0}
                    max={l.disponible}
                    value={cantidades[l.id] ?? 0}
                    onChange={(e) => setCantidades({ ...cantidades, [l.id]: Math.max(0, Math.min(l.disponible, Math.trunc(Number(e.target.value)) || 0)) })}
                    aria-label={`Cantidad que devuelve de ${l.descripcion}`}
                    className="text-right tabular-nums"
                  />
                </span>
                <span className="w-10">de {l.disponible}</span>
              </label>
            )}
          </li>
        ))}
      </ul>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Motivo del cliente">
          <Selector name="motivo" required defaultValue="">
            <option value="" disabled>
              Elige el motivo
            </option>
            {MOTIVOS_DEVOLUCION.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Selector>
        </Campo>
        <div className="sm:text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-texto-suave">Valor de lo que devuelve</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">{pesos(valor)}</p>
        </div>
        <Campo etiqueta="Detalle (opcional)" className="sm:col-span-2">
          <AreaTexto name="detalle" maxLength={300} placeholder="ej. El kit es para otro modelo de moto" />
        </Campo>
      </div>
      <Aviso tono="info">El dinero se devuelve solo por lo que logística acepte en el reacondicionamiento.</Aviso>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente || elegidas.length === 0}>
        <Undo2 className="h-4 w-4" /> {pendiente ? "Enviando…" : "Solicitar devolución"}
      </Boton>
    </form>
  );
}
