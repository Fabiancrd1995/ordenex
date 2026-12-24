"use client";

import { useState } from "react";
import { PackageCheck, PackageOpen, PackageX, Truck } from "lucide-react";
import { useAccion } from "@/components/avisos";
import { Aviso, Boton, Entrada, Selector } from "@/components/ui";
import { MOTIVOS_RECHAZO } from "@/lib/devoluciones";
import { registrarNoRecibida } from "../devoluciones/acciones";
import { avanzarOrden } from "./acciones";

/** Acciones logísticas según el estado actual de la orden. */
export function PanelLogistica({
  id,
  estado,
  requiereEnvio,
  soloEntrega = false,
}: {
  id: string;
  estado: string;
  requiereEnvio: boolean;
  soloEntrega?: boolean; // el vendedor solo puede marcar entregadas las órdenes de servicios
}) {
  const [avance, avanzar, avanzando] = useAccion(avanzarOrden);
  const [rechazo, rechazar, rechazando] = useAccion(registrarNoRecibida);
  const [modo, setModo] = useState<"" | "despachar" | "entregar" | "no_recibida">("");
  const noRecibida = modo === "no_recibida";
  const resultado = noRecibida ? rechazo : avance;
  const pendiente = avanzando || rechazando;

  const puedeAlistar = !soloEntrega && estado === "confirmada" && requiereEnvio;
  const puedeDespachar = !soloEntrega && estado === "en_preparacion" && requiereEnvio;
  const puedeEntregar =
    estado === "despachada" || estado === "en_preparacion" || (estado === "confirmada" && !requiereEnvio);
  if (!puedeAlistar && !puedeDespachar && !puedeEntregar) return null;

  return (
    <form action={noRecibida ? rechazar : avanzar} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {modo === "despachar" && (
        <>
          <input type="hidden" name="estado" value="despachada" />
          <Entrada name="transportadora" placeholder="Transportadora (ej. Servientrega, mensajero propio)" required />
          <Entrada name="guia" placeholder="Número de guía" required />
        </>
      )}
      {modo === "entregar" && (
        <>
          <input type="hidden" name="estado" value="entregada" />
          <Entrada name="recibido_por" placeholder="¿Quién recibió? (opcional)" />
          <Entrada name="nota" placeholder="Observación de la entrega (opcional)" />
        </>
      )}
      {noRecibida && (
        <>
          <Selector name="motivo" required defaultValue="" aria-label="¿Por qué no la recibió?">
            <option value="" disabled>
              ¿Por qué no la recibió?
            </option>
            {MOTIVOS_RECHAZO.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Selector>
          <Entrada name="detalle" maxLength={300} aria-label="Observación" placeholder="Observación (opcional)" />
        </>
      )}
      {resultado?.error && <Aviso>{resultado.error}</Aviso>}

      {modo === "" ? (
        <div className="grid gap-2">
          {puedeAlistar && (
            <Boton type="submit" name="estado" value="en_preparacion" disabled={pendiente}>
              <PackageOpen className="h-4 w-4" /> Iniciar alistamiento
            </Boton>
          )}
          {puedeDespachar && (
            <Boton type="button" onClick={() => setModo("despachar")}>
              <Truck className="h-4 w-4" /> Despachar…
            </Boton>
          )}
          {puedeEntregar && (
            <Boton type="button" variante={puedeDespachar ? "secundario" : "primario"} onClick={() => setModo("entregar")}>
              <PackageCheck className="h-4 w-4" />
              {estado === "en_preparacion" ? "Entregada en el punto…" : "Marcar entregada…"}
            </Boton>
          )}
          {!soloEntrega && estado === "despachada" && (
            <Boton type="button" variante="secundario" onClick={() => setModo("no_recibida")}>
              <PackageX className="h-4 w-4" /> No la recibió…
            </Boton>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Boton type="button" variante="fantasma" onClick={() => setModo("")} disabled={pendiente}>
            Volver
          </Boton>
          <Boton type="submit" disabled={pendiente}>
            {{ despachar: "Confirmar despacho", entregar: "Confirmar entrega", no_recibida: "No recibida" }[modo]}
          </Boton>
        </div>
      )}
    </form>
  );
}
