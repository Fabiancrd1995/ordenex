"use client";

import { useState } from "react";
import { Ban, Check, ClipboardCheck, PackageOpen, Truck, X } from "lucide-react";
import { calcularDevolucion, protegidasDe, type BaseCalculo } from "@/lib/calculo";
import { RESPONSABLES } from "@/lib/devoluciones";
import { pesos } from "@/lib/formato";
import { useAccion } from "@/components/avisos";
import { DetalleCalculo } from "@/components/calculo";
import { FormularioConfirmado } from "@/components/confirmar";
import { AreaTexto, Aviso, Boton, Campo, Entrada, Selector, cx } from "@/components/ui";
import { anularDevolucion, recibirDevolucion, registrarRegreso, resolverDevolucion, revisarDevolucion } from "../acciones";

export function PanelResolver({ id }: { id: string }) {
  const [estado, accion, pendiente] = useAccion(resolverDevolucion);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Entrada name="motivo" maxLength={300} aria-label="Comentario" placeholder="Comentario (obligatorio si la niegas)" />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <div className="grid grid-cols-2 gap-2">
        <Boton type="submit" name="decision" value="aprobar" disabled={pendiente}>
          <Check className="h-4 w-4" /> Aprobar
        </Boton>
        <Boton type="submit" name="decision" value="negar" variante="peligro" disabled={pendiente}>
          <X className="h-4 w-4" /> Negar
        </Boton>
      </div>
    </form>
  );
}

export function PanelRecibir({ id }: { id: string }) {
  const [estado, accion, pendiente] = useAccion(recibirDevolucion);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" className="w-full" disabled={pendiente}>
        <PackageOpen className="h-4 w-4" /> Ya llegaron a bodega
      </Boton>
    </form>
  );
}

export function PanelRegreso({ id }: { id: string }) {
  const [estado, accion, pendiente] = useAccion(registrarRegreso);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Entrada name="transportadora" maxLength={60} required aria-label="Cómo se le regresa" placeholder="Transportadora o «lo recogió en el punto»" />
      <Entrada name="guia" maxLength={60} aria-label="Número de guía" placeholder="Número de guía (opcional)" />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" className="w-full" disabled={pendiente}>
        <Truck className="h-4 w-4" /> Registrar regreso
      </Boton>
    </form>
  );
}

export function PanelAnular({ id }: { id: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, pendiente] = useAccion(anularDevolucion);
  if (!abierto) {
    return (
      <Boton type="button" variante="fantasma" className="w-full" onClick={() => setAbierto(true)}>
        <Ban className="h-4 w-4" /> Anular devolución…
      </Boton>
    );
  }
  return (
    <FormularioConfirmado
      accion={accion}
      titulo="¿Anular esta devolución?"
      mensaje="Úsalo si el cliente decidió quedarse con los productos. La venta sigue igual."
      confirmar="Sí, anular"
      volver="No, conservarla"
      peligro
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <Entrada name="motivo" maxLength={300} required aria-label="Motivo" placeholder="¿Por qué se anula?" />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" variante="peligro" className="w-full" disabled={pendiente}>
        <Ban className="h-4 w-4" /> Anular devolución
      </Boton>
    </FormularioConfirmado>
  );
}

type Linea = { id: number; descripcion: string; sku: string | null; cantidad: number; repuestas: number; base: BaseCalculo | null }; // sin base: pedido no recibido
type Reparto = { buenas: number; ko_fabrica: number; ko_transporte: number; no_aceptadas: number };
const CERO: Reparto = { buenas: 0, ko_fabrica: 0, ko_transporte: 0, no_aceptadas: 0 };

const RESULTADOS: { k: keyof Reparto; t: string; ayuda: string }[] = [
  { k: "buenas", t: "En buen estado", ayuda: "Sube al inventario" },
  { k: "ko_fabrica", t: "KO fábrica", ayuda: "Se reclama al fabricante" },
  { k: "ko_transporte", t: "KO transporte", ayuda: "Responde quien lo llevó" },
  { k: "no_aceptadas", t: "Dañado por el cliente", ayuda: "Vuelve a él y sigue el cobro" },
];

export function PanelRevision({ id, rechazo, cambio, items }: { id: string; rechazo: boolean; cambio: boolean; items: Linea[] }) {
  const [estado, accion, pendiente] = useAccion(revisarDevolucion);
  const [reparto, setReparto] = useState<Record<number, Reparto>>({});
  const de = (i: Linea) => reparto[i.id] ?? CERO;
  const faltan = (i: Linea) => i.cantidad - Object.values(de(i)).reduce((s, n) => s + n, 0);
  const suma = (k: keyof Reparto) => items.reduce((s, i) => s + de(i)[k], 0);
  // Si el pedido no se recibió, el daño no puede ser del cliente.
  const opciones = RESULTADOS.filter((r) => !rechazo || r.k !== "no_aceptadas");
  const incompleto = items.some((i) => faltan(i) !== 0);
  const calculos = items.flatMap((i) => {
    if (!i.base) return [];
    const aceptadas = i.cantidad - de(i).no_aceptadas;
    return [{ nombre: i.descripcion, calculo: calcularDevolucion(i.base, aceptadas, protegidasDe(de(i).ko_fabrica + de(i).ko_transporte, i.repuestas, aceptadas)) }];
  });
  const aDevolver = calculos.reduce((s, x) => s + x.calculo.valor, 0);
  const etiquetaValor = cambio ? "se le reconoce en el cambio" : "por devolver al cliente";
  const ko = suma("ko_fabrica") + suma("ko_transporte");

  const cambiar = (i: Linea, k: keyof Reparto, v: number) => {
    // Con una sola unidad, elegir un resultado reemplaza el anterior.
    const base = i.cantidad === 1 ? CERO : de(i);
    const tope = i.cantidad - Object.entries(base).reduce((s, [clave, n]) => s + (clave === k ? 0 : n), 0);
    setReparto({ ...reparto, [i.id]: { ...base, [k]: Math.max(0, Math.min(tope, Math.trunc(v) || 0)) } });
  };

  return (
    <FormularioConfirmado
      accion={accion}
      titulo="¿Terminar la revisión?"
      mensaje={[
        `${cambio ? "En buen estado, quedan apartadas" : "Suben al inventario"}: ${suma("buenas")}`,
        ko > 0 && `quedan en KO: ${ko}`,
        suma("no_aceptadas") > 0 && `vuelven al cliente: ${suma("no_aceptadas")}`,
        !rechazo && `${etiquetaValor}: ${pesos(aDevolver)}`,
      ]
        .filter(Boolean)
        .join(" · ") + ". No se puede deshacer desde la app."}
      confirmar="Terminar revisión"
      className="space-y-5"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="items" value={JSON.stringify(items.map((i) => ({ item: i.id, ...de(i) })))} />
      {items.map((i) => (
        <fieldset key={i.id} className="rounded-lg border border-borde p-4">
          <legend className="sr-only">{i.descripcion}</legend>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">
              {i.descripcion} <span className="font-mono text-xs text-texto-tenue">{i.sku}</span>
            </p>
            <span className={cx("text-xs", faltan(i) === 0 ? "text-exito" : "text-alerta")}>
              {faltan(i) === 0 ? (i.cantidad === 1 ? "Listo" : `Listo: ${i.cantidad} unidades`) : i.cantidad === 1 ? "Elige el resultado" : `Faltan ${faltan(i)} de ${i.cantidad}`}
            </span>
          </div>
          <div className={cx("grid gap-2", rechazo ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
            {opciones.map((r) => {
              const n = de(i)[r.k];
              return (
                <label key={r.k} className={cx("flex items-center gap-3 rounded-lg border px-3 py-2", n > 0 ? "border-primario/50 bg-primario/10" : "border-borde bg-superficie-2")}>
                  {i.cantidad === 1 && (
                    <input type="radio" name={`r-${i.id}`} checked={n === 1} onChange={() => cambiar(i, r.k, 1)} className="h-4 w-4 accent-primario" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm">{r.t}</span>
                    <span className="block text-xs text-texto-tenue">{r.ayuda}</span>
                  </span>
                  {i.cantidad > 1 && (
                    <span className="w-20 shrink-0">
                      <Entrada
                        type="number"
                        min={0}
                        max={i.cantidad}
                        value={n}
                        onChange={(e) => cambiar(i, r.k, Number(e.target.value))}
                        aria-label={`${i.descripcion}: ${r.t}`}
                        className="text-right tabular-nums"
                      />
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      {suma("ko_transporte") > 0 && (
        <Campo etiqueta="¿Quién responde por el daño en el transporte?">
          <Selector name="responsable" required defaultValue="">
            <option value="" disabled>
              Elige quién hizo el envío
            </option>
            {(["mensajeria", "empresa"] as const).map((k) => (
              <option key={k} value={k}>
                {RESPONSABLES[k]}
              </option>
            ))}
          </Selector>
        </Campo>
      )}
      <Campo etiqueta="¿Qué encontraste?">
        <AreaTexto name="nota" required minLength={3} maxLength={300} placeholder="ej. Empaque abierto, producto sin uso" />
      </Campo>
      {!rechazo && !incompleto && (
        <>
          <p className="flex justify-between gap-3 text-sm">
            <span className="text-texto-suave">{etiquetaValor.replace(/^./, (l) => l.toUpperCase())}</span>
            <span className="font-semibold tabular-nums">{pesos(aDevolver)}</span>
          </p>
          <DetalleCalculo productos={calculos} />
        </>
      )}
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente || incompleto}>
        <ClipboardCheck className="h-4 w-4" /> Terminar revisión
      </Boton>
    </FormularioConfirmado>
  );
}
