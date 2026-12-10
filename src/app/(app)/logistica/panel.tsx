"use client";

import { useActionState, useState } from "react";
import { PackageCheck, PackageOpen, Truck } from "lucide-react";
import { Aviso, Boton, Entrada } from "@/components/ui";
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
  const [resultado, accion, pendiente] = useActionState(avanzarOrden, undefined);
  const [modo, setModo] = useState<"" | "despachar" | "entregar">("");

  if (resultado?.ok) return <Aviso tono="exito">{resultado.ok}</Aviso>;

  const puedeAlistar = !soloEntrega && estado === "confirmada" && requiereEnvio;
  const puedeDespachar = !soloEntrega && estado === "en_preparacion" && requiereEnvio;
  const puedeEntregar =
    estado === "despachada" || estado === "en_preparacion" || (estado === "confirmada" && !requiereEnvio);
  if (!puedeAlistar && !puedeDespachar && !puedeEntregar) return null;

  return (
    <form action={accion} className="space-y-3">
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
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Boton type="button" variante="fantasma" onClick={() => setModo("")} disabled={pendiente}>
            Volver
          </Boton>
          <Boton type="submit" disabled={pendiente}>
            {modo === "despachar" ? "Confirmar despacho" : "Confirmar entrega"}
          </Boton>
        </div>
      )}
    </form>
  );
}
