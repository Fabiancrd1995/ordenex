"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { useAccion } from "@/components/avisos";
import { Aviso, AreaTexto, Boton, Campo, Entrada, cx } from "@/components/ui";
import { pesos } from "@/lib/formato";
import { crearOrden } from "../acciones";
import { BuscadorProducto } from "./buscador-producto";

export type ProductoVenta = { id: string; sku: string; nombre: string; tipo: string; precio: number; stock: number; categoria: string | null; campanas: Campana[] };
type Campana = { nombre: string; pct: number; desde: number }; // de mayor a menor descuento
type Linea = { clave: number; producto_id: string; cantidad: number; descuento_pct: number };

export function EditorOrden({
  clienteId,
  prospectoId,
  productos,
  tope,
  direccion,
  ciudad,
  productoSugerido,
}: {
  clienteId: string;
  prospectoId: string | null;
  productos: ProductoVenta[];
  tope: number;
  direccion: string;
  ciudad: string;
  productoSugerido: string | null;
}) {
  const router = useRouter();
  const [estado, accion, pendiente] = useAccion(crearOrden);
  const [lineas, setLineas] = useState<Linea[]>([
    { clave: 1, producto_id: productoSugerido ?? "", cantidad: 1, descuento_pct: 0 },
  ]);
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);

  useEffect(() => {
    if (estado?.id) router.push(`/ordenes/${estado.id}`);
  }, [estado, router]);

  const calc = lineas.map((l) => {
    const p = porId.get(l.producto_id);
    const bruto = (p?.precio ?? 0) * (l.cantidad || 0);
    const neto = Math.round(bruto * (1 - (l.descuento_pct || 0) / 100) * 100) / 100;
    const sinStock = p?.tipo === "bien" && l.cantidad > p.stock;
    const campana = p?.campanas.find((c) => c.desde <= l.cantidad);
    // Una mejor a la que llegaría llevando más unidades.
    const siguiente = p?.campanas.filter((c) => c.desde > l.cantidad && c.pct > (campana?.pct ?? 0)).sort((a, b) => a.desde - b.desde)[0];
    const limite = Math.max(tope, campana?.pct ?? 0);
    const excede = l.descuento_pct > limite;
    // Igual que la base de datos: si varias cubren el descuento, cuenta la que menos unidades exige.
    const desde = l.descuento_pct > 0 && !excede ? Math.min(...(p?.campanas ?? []).filter((c) => c.desde <= l.cantidad && c.pct >= l.descuento_pct).map((c) => c.desde)) : 1;
    return { ...l, p, bruto, neto, sinStock, campana, siguiente, limite, excede, desde: Number.isFinite(desde) ? desde : 1 };
  });
  const subtotal = calc.reduce((s, l) => s + l.bruto, 0);
  const total = calc.reduce((s, l) => s + l.neto, 0);
  const excede = calc.some((l) => l.excede);
  const faltaStock = calc.some((l) => l.sinStock);
  const actualizar = (clave: number, cambios: Partial<Linea>) =>
    setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)));

  return (
    <form action={accion} className="space-y-6">
      <input type="hidden" name="cliente_id" value={clienteId} />
      <input type="hidden" name="prospecto_id" value={prospectoId ?? ""} />
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(lineas.filter((l) => l.producto_id).map(({ producto_id, cantidad, descuento_pct }) => ({ producto_id, cantidad, descuento_pct })))}
      />

      <div className="overflow-x-auto rounded-xl border border-borde">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="bg-superficie-2 text-left text-xs uppercase tracking-wide text-texto-tenue">
              <th className="px-3 py-2.5">Producto o servicio</th>
              <th className="w-20 px-3 py-2.5 text-right">Stock</th>
              <th className="w-20 px-3 py-2.5 text-right">Cant.</th>
              <th className="w-28 px-3 py-2.5 text-right">Precio</th>
              <th className="w-24 px-3 py-2.5 text-right">Desc. %</th>
              <th className="w-32 px-3 py-2.5 text-right">Total</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {calc.map((l) => (
              <tr key={l.clave} className="border-t border-borde/60 align-top">
                <td className="px-3 py-2.5">
                  <BuscadorProducto productos={productos} valor={l.producto_id} onElegir={(id) => actualizar(l.clave, { producto_id: id })} />
                  {l.sinStock && <p className="mt-1 text-xs text-peligro">Solo hay {l.p?.stock} en stock.</p>}
                  {l.campana && !l.excede && (
                    <p className="mt-1 text-xs text-exito">
                      Campaña «{l.campana.nombre}»: hasta {l.campana.pct}% sin aprobación{l.campana.desde > 1 && ` por llevar ${l.campana.desde} o más`}.
                    </p>
                  )}
                  {l.siguiente && (
                    <p className="mt-1 text-xs text-info">
                      Desde {l.siguiente.desde} unidades: hasta {l.siguiente.pct}% con «{l.siguiente.nombre}».
                    </p>
                  )}
                  {l.desde > 1 && <p className="mt-1 text-xs text-texto-tenue">Descuento por cantidad: si devuelve y se queda con menos de {l.desde}, lo pierde.</p>}
                  {l.excede && (
                    <p className="mt-1 text-xs text-alerta">
                      Supera tu tope de {l.limite}%: requerirá aprobación.
                    </p>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <Entrada
                    readOnly
                    tabIndex={-1}
                    aria-label="Stock disponible"
                    title={l.p?.tipo === "bien" ? "Unidades disponibles en inventario" : "S = servicio: no maneja inventario"}
                    value={l.p ? (l.p.tipo === "bien" ? l.p.stock : "S") : ""}
                    className={cx("cursor-default text-right tabular-nums text-texto-suave", l.sinStock && "border-peligro text-peligro")}
                  />
                </td>
                <td className="px-3 py-2.5">
                  <Entrada
                    type="number"
                    min={1}
                    max={l.p?.tipo === "bien" ? l.p.stock : undefined}
                    value={l.cantidad}
                    onChange={(e) => actualizar(l.clave, { cantidad: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="text-right"
                  />
                </td>
                <td className="px-3 py-2.5 pt-4 text-right tabular-nums text-texto-suave">{l.p ? pesos(l.p.precio) : "—"}</td>
                <td className="px-3 py-2.5">
                  <Entrada
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={l.descuento_pct}
                    onChange={(e) => actualizar(l.clave, { descuento_pct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                    className={cx("text-right", l.excede && "border-alerta")}
                  />
                </td>
                <td className="px-3 py-2.5 pt-4 text-right font-medium tabular-nums">{pesos(l.neto)}</td>
                <td className="px-2 py-2.5 pt-3">
                  <button
                    type="button"
                    onClick={() => setLineas((ls) => (ls.length > 1 ? ls.filter((x) => x.clave !== l.clave) : ls))}
                    className="rounded-md p-1.5 text-texto-tenue hover:bg-peligro/15 hover:text-peligro"
                    aria-label="Quitar línea"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Boton
        type="button"
        variante="secundario"
        onClick={() => setLineas((ls) => [...ls, { clave: Math.max(...ls.map((x) => x.clave)) + 1, producto_id: "", cantidad: 1, descuento_pct: 0 }])}
      >
        <Plus className="h-4 w-4" /> Agregar otro producto
      </Boton>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Dirección de envío">
            <Entrada name="direccion" defaultValue={direccion} />
          </Campo>
          <Campo etiqueta="Ciudad">
            <Entrada name="ciudad" defaultValue={ciudad} />
          </Campo>
          <Campo etiqueta="Notas para logística / observaciones" className="sm:col-span-2">
            <AreaTexto name="notas" placeholder="Horario de entrega, referencia de la moto, empaque…" />
          </Campo>
        </div>

        <div className="space-y-3 rounded-xl border border-borde bg-superficie-2 p-5">
          <div className="flex justify-between text-sm text-texto-suave">
            <span>Subtotal</span>
            <span className="tabular-nums">{pesos(subtotal)}</span>
          </div>
          <div className="flex justify-between text-sm text-texto-suave">
            <span>Descuentos</span>
            <span className="tabular-nums">− {pesos(subtotal - total)}</span>
          </div>
          <div className="flex justify-between border-t border-borde pt-3 text-lg font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{pesos(total)}</span>
          </div>
          {excede ? (
            <p className="flex gap-2 text-xs text-alerta">
              <AlertTriangle className="h-4 w-4 shrink-0" /> Hay descuentos por encima de tu tope ({tope}%) o de la campaña vigente. La orden quedará pendiente hasta que tu coordinador la apruebe.
            </p>
          ) : (
            <p className="flex gap-2 text-xs text-texto-tenue">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-exito" /> La orden se confirmará y el inventario se descontará al guardar.
            </p>
          )}
          {estado?.error && <Aviso>{estado.error}</Aviso>}
          <Boton type="submit" className="w-full" disabled={pendiente || faltaStock || total <= 0 || !lineas.some((l) => l.producto_id)}>
            {pendiente ? "Guardando…" : excede ? "Enviar a aprobación" : "Confirmar orden"}
          </Boton>
        </div>
      </div>
    </form>
  );
}
