"use client";

import { useState } from "react";
import { ArrowLeftRight, Plus, Trash2 } from "lucide-react";
import { calcularDevolucion } from "@/lib/calculo";
import { MOTIVOS_FALLA } from "@/lib/cambios";
import type { LineaPorDevolver } from "@/lib/devolucion-orden";
import { MOTIVOS_DEVOLUCION } from "@/lib/devoluciones";
import { pesos } from "@/lib/formato";
import { useAccion } from "@/components/avisos";
import { DetalleCalculo, type LineaNueva } from "@/components/calculo";
import { AreaTexto, Aviso, Boton, Campo, Entrada, Selector, Tarjeta } from "@/components/ui";
import { BuscadorProducto } from "../../../ordenes/nueva/buscador-producto";
import type { ProductoVenta } from "../../../ordenes/nueva/editor";
import { AvisoDescuento, LineasPorDevolver } from "../../nueva/lineas";
import { solicitarCambio } from "../acciones";

type Nuevo = { clave: number; producto_id: string; cantidad: number };
const redondear = (n: number) => Math.round(n * 100) / 100;

export function FormularioCambio({ orden, lineas, productos, diasReserva }: { orden: string; lineas: LineaPorDevolver[]; productos: ProductoVenta[]; diasReserva: number }) {
  const [estado, accion, pendiente] = useAccion(solicitarCambio, "Cambio solicitado. El producto nuevo quedó reservado y falta que lo aprueben.");
  const [cantidades, setCantidades] = useState<Record<number, number>>({});
  const [motivo, setMotivo] = useState("");
  const [nuevos, setNuevos] = useState<Nuevo[]>([{ clave: 1, producto_id: "", cantidad: 1 }]);
  const actualizar = (clave: number, cambios: Partial<Nuevo>) => setNuevos(nuevos.map((n) => (n.clave === clave ? { ...n, ...cambios } : n)));

  // Misma regla de la base de datos: por una falla que no es del cliente, el mismo producto se repone al precio que pagó.
  const falla = MOTIVOS_FALLA.includes(motivo);
  const devueltas = lineas.filter((l) => (cantidades[l.id] ?? 0) > 0);
  const repuestas: Record<number, number> = {};
  const seLleva: LineaNueva[] = [];
  for (const n of nuevos) {
    const p = productos.find((x) => x.id === n.producto_id);
    if (!p || n.cantidad < 1) continue;
    let falta = n.cantidad;
    for (const l of falla ? devueltas.filter((d) => d.producto_id === p.id) : []) {
      const cantidad = Math.min(falta, cantidades[l.id]);
      if (cantidad === 0) break;
      repuestas[l.id] = cantidad;
      seLleva.push({ descripcion: p.nombre, cantidad, precio: redondear(l.base.pagado / l.base.vendidas), total: redondear((l.base.pagado * cantidad) / l.base.vendidas), repone: true });
      falta -= cantidad;
    }
    if (falta > 0) seLleva.push({ descripcion: p.nombre, cantidad: falta, precio: p.precio, total: p.precio * falta, repone: false });
  }
  const elegidas = devueltas.map((l) => ({ id: l.id, nombre: l.descripcion, calculo: calcularDevolucion(l.base, cantidades[l.id], repuestas[l.id] ?? 0) }));
  const reconocido = elegidas.reduce((s, l) => s + l.calculo.valor, 0);
  const valorNuevo = seLleva.reduce((s, n) => s + n.total, 0);
  const saldo = valorNuevo - reconocido;
  const listo = elegidas.length > 0 && seLleva.length > 0;
  const stockDe = (n: Nuevo) => productos.find((p) => p.id === n.producto_id)?.stock;
  const invalido = nuevos.some((n) => !n.producto_id || n.cantidad < 1 || n.cantidad > (stockDe(n) ?? 0));

  return (
    <form action={accion} className="space-y-6">
      <input type="hidden" name="id" value={orden} />
      <input type="hidden" name="items" value={JSON.stringify(elegidas.map((l) => ({ item: l.id, cantidad: l.calculo.devuelve })))} />
      <input type="hidden" name="nuevos" value={JSON.stringify(nuevos.map(({ producto_id, cantidad }) => ({ producto_id, cantidad })))} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Tarjeta titulo="Lo que devuelve" descripcion="Elige solo lo que devuelve; el resto de la venta sigue igual.">
          <div className="space-y-4">
            <LineasPorDevolver lineas={lineas} cantidades={cantidades} onCambiar={(id, n) => setCantidades({ ...cantidades, [id]: n })} />
            <AvisoDescuento pierde={elegidas.filter((l) => l.calculo.pierde).map((l) => ({ descripcion: l.nombre, conserva: l.calculo.conserva }))} />
            <Campo etiqueta="Motivo del cliente">
              <Selector name="motivo" required value={motivo} onChange={(e) => setMotivo(e.target.value)}>
                <option value="" disabled>
                  Elige el motivo
                </option>
                {MOTIVOS_DEVOLUCION.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Selector>
            </Campo>
            <Campo etiqueta="Detalle (opcional)">
              <AreaTexto name="detalle" maxLength={300} placeholder="ej. Necesita aceite sintético para su moto" />
            </Campo>
          </div>
        </Tarjeta>

        <Tarjeta titulo="Lo que se lleva" descripcion="Se crea una orden de venta nueva y el producto queda reservado.">
          <div className="space-y-4">
            <ul className="space-y-3">
              {nuevos.map((n) => {
                const p = productos.find((x) => x.id === n.producto_id);
                const usados = nuevos.filter((x) => x.clave !== n.clave).map((x) => x.producto_id);
                const sinStock = !!p && n.cantidad > p.stock;
                return (
                  <li key={n.clave} className="rounded-lg border border-borde p-3">
                    <BuscadorProducto productos={productos.filter((x) => !usados.includes(x.id))} valor={n.producto_id} onElegir={(id) => actualizar(n.clave, { producto_id: id })} />
                    <div className="mt-2 flex items-center justify-between gap-3 text-sm">
                      <span className={sinStock ? "text-peligro" : "text-texto-tenue"}>{p ? (sinStock ? `Solo hay ${p.stock} en stock` : `${pesos(p.precio)} c/u · Stock ${p.stock}`) : "Elige el producto"}</span>
                      <span className="flex items-center gap-2">
                        <span className="w-20 shrink-0">
                          <Entrada
                            type="number"
                            min={1}
                            max={p?.stock}
                            value={n.cantidad}
                            onChange={(e) => actualizar(n.clave, { cantidad: Math.max(0, Math.trunc(Number(e.target.value)) || 0) })}
                            aria-label={`Cantidad que se lleva${p ? ` de ${p.nombre}` : ""}`}
                            className="text-right tabular-nums"
                          />
                        </span>
                        {nuevos.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setNuevos(nuevos.filter((x) => x.clave !== n.clave))}
                            className="rounded-md p-1.5 text-texto-tenue hover:bg-peligro/15 hover:text-peligro"
                            aria-label="Quitar producto"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Boton type="button" variante="secundario" onClick={() => setNuevos([...nuevos, { clave: Math.max(...nuevos.map((x) => x.clave)) + 1, producto_id: "", cantidad: 1 }])}>
              <Plus className="h-4 w-4" /> Agregar otro producto
            </Boton>
            <Aviso tono="info">
              {seLleva.some((n) => n.repone)
                ? "Es el mismo producto y la falla no es del cliente: conserva el precio que pagó."
                : "En un cambio no se aplican descuentos ni campañas. Si el cliente quiere el descuento, haz una devolución y una orden nueva aparte."}
            </Aviso>
          </div>
        </Tarjeta>
      </div>

      <Tarjeta>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-texto-suave">
              {!listo ? "Saldo" : saldo > 0 ? "Saldo a favor de la empresa" : saldo < 0 ? "Saldo a favor del cliente" : "Sin saldo por pagar"}
            </p>
            <p className="mt-1.5 text-3xl font-semibold tabular-nums">{listo ? pesos(Math.abs(saldo)) : "—"}</p>
            <p className="mt-1 text-sm text-texto-suave">
              {!listo
                ? "Elige lo que devuelve y lo que se lleva."
                : saldo > 0
                  ? "Lo paga el cliente antes del envío. Puede variar según la revisión de logística."
                  : saldo < 0
                    ? "Se le envía cuando reciba el producto nuevo. Puede variar según la revisión de logística."
                    : "Puede variar según la revisión de logística."}
            </p>
            {estado?.error && (
              <div className="mt-4">
                <Aviso>{estado.error}</Aviso>
              </div>
            )}
            <Boton type="submit" className="mt-4" disabled={pendiente || !listo || invalido}>
              <ArrowLeftRight className="h-4 w-4" /> {pendiente ? "Enviando…" : "Solicitar cambio"}
            </Boton>
            <p className="mt-2 text-xs text-texto-tenue">La reserva dura {diasReserva} días desde que lo aprueben.</p>
          </div>
          {listo && <DetalleCalculo productos={elegidas} cambio={{ nuevos: seLleva, valorNuevo, reconocido }} />}
        </div>
      </Tarjeta>
    </form>
  );
}
