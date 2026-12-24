"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { calcularDevolucion } from "@/lib/calculo";
import type { LineaPorDevolver } from "@/lib/devolucion-orden";
import { MOTIVOS_DEVOLUCION } from "@/lib/devoluciones";
import { pesos } from "@/lib/formato";
import { useAccion } from "@/components/avisos";
import { DetalleCalculo } from "@/components/calculo";
import { AreaTexto, Aviso, Boton, Campo, Selector } from "@/components/ui";
import { solicitarDevolucion } from "../acciones";
import { AvisoDescuento, LineasPorDevolver } from "./lineas";

export function FormularioDevolucion({ orden, lineas }: { orden: string; lineas: LineaPorDevolver[] }) {
  const [estado, accion, pendiente] = useAccion(solicitarDevolucion, "Devolución solicitada. Falta que la aprueben.");
  const [cantidades, setCantidades] = useState<Record<number, number>>({});
  const elegidas = lineas
    .filter((l) => (cantidades[l.id] ?? 0) > 0)
    .map((l) => ({ id: l.id, nombre: l.descripcion, calculo: calcularDevolucion(l.base, cantidades[l.id]) }));

  return (
    <form action={accion} className="space-y-5">
      <input type="hidden" name="id" value={orden} />
      <input type="hidden" name="items" value={JSON.stringify(elegidas.map((l) => ({ item: l.id, cantidad: l.calculo.devuelve })))} />
      <LineasPorDevolver lineas={lineas} cantidades={cantidades} onCambiar={(id, n) => setCantidades({ ...cantidades, [id]: n })} />
      <AvisoDescuento pierde={elegidas.filter((l) => l.calculo.pierde).map((l) => ({ descripcion: l.nombre, conserva: l.calculo.conserva }))} />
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
          <p className="text-xs font-medium uppercase tracking-wide text-texto-suave">Se le devolvería</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">{pesos(elegidas.reduce((s, l) => s + l.calculo.valor, 0))}</p>
        </div>
        <DetalleCalculo productos={elegidas} className="sm:col-span-2" />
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
