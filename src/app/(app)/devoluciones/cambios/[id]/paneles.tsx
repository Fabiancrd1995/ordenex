"use client";

import { useState } from "react";
import { ArrowRight, Ban, Check, HandCoins, Undo2, X } from "lucide-react";
import { MEDIOS_PAGO } from "@/lib/cambios";
import { pesos } from "@/lib/formato";
import { useAccion } from "@/components/avisos";
import { FormularioConfirmado } from "@/components/confirmar";
import { Aviso, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { anularCambio, confirmarPago, decidirCambio, enviarSaldo, registrarPago, resolverCambio } from "../acciones";

export function PanelResolver({ id }: { id: string }) {
  const [estado, accion, pendiente] = useAccion(resolverCambio);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Entrada name="motivo" maxLength={300} aria-label="Comentario" placeholder="Comentario (obligatorio si lo niegas)" />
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

type Opcion = { valor: "seguir" | "devolucion" | "cancelar"; titulo: string; texto: string };

/** Las respuestas del cliente. Cuando ya aceptó y falta el pago, solo quedan las dos últimas. */
export function PanelDecision({ id, saldo, siDevolucion, siCancela, seguir }: { id: string; saldo: number; siDevolucion: number; siCancela: number; seguir: boolean }) {
  const [estado, accion, pendiente] = useAccion(decidirCambio);
  const ko = siCancela > 0 ? ` Se le devuelven ${pesos(siCancela)} por lo que llegó mal de fábrica o del transporte.` : "";
  const opciones: Opcion[] = [
    {
      valor: "seguir",
      titulo: "Acepta: seguir con el cambio",
      texto:
        saldo > 0
          ? `Paga ${pesos(saldo)} y se envía el producto nuevo.`
          : saldo < 0
            ? `Se envía el producto nuevo y, cuando lo reciba, se le envían ${pesos(-saldo)}.`
            : "Se envía el producto nuevo. No hay saldo por pagar.",
    },
    { valor: "devolucion", titulo: "No acepta: dejarlo como devolución", texto: `Se cancela la orden nueva y se le devuelven ${pesos(siDevolucion)}.` },
    {
      valor: "cancelar",
      titulo: "Cancela: dejar todo como estaba",
      texto: `Se cancela la orden nueva y se le regresan sus productos. La entrega y el pago original siguen iguales.${ko}`,
    },
  ];
  return (
    <div className="space-y-4">
      {opciones
        .filter((o) => seguir || o.valor !== "seguir")
        .map((o) => (
          <FormularioConfirmado key={o.valor} accion={accion} titulo={`¿${o.titulo.split(": ")[1].replace(/^./, (l) => l.toUpperCase())}?`} mensaje={`${o.texto} No se puede deshacer desde la app.`} confirmar="Sí, confirmar">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="decision" value={o.valor} />
            <Boton type="submit" variante={o.valor === "seguir" ? "primario" : "secundario"} className="w-full" disabled={pendiente}>
              {o.valor === "seguir" ? <ArrowRight className="h-4 w-4 shrink-0" /> : o.valor === "devolucion" ? <Undo2 className="h-4 w-4 shrink-0" /> : <Ban className="h-4 w-4 shrink-0" />}
              {o.titulo}
            </Boton>
            <p className="mt-1.5 text-xs text-texto-suave">{o.texto}</p>
          </FormularioConfirmado>
        ))}
      {estado?.error && <Aviso>{estado.error}</Aviso>}
    </div>
  );
}

/** Registrar lo que pagó el cliente o lo que se le envió: medio y referencia. */
export function PanelMedio({ id, tipo }: { id: string; tipo: "pago" | "envio" }) {
  const [estado, accion, pendiente] = useAccion(tipo === "pago" ? registrarPago : enviarSaldo);
  const [metodo, setMetodo] = useState("");
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Campo etiqueta="Medio">
        <Selector name="metodo" required value={metodo} onChange={(e) => setMetodo(e.target.value)}>
          <option value="" disabled>
            Elige el medio
          </option>
          {MEDIOS_PAGO.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Selector>
      </Campo>
      <Campo etiqueta={metodo === "Efectivo" ? "Referencia (opcional)" : "Referencia"}>
        <Entrada name="referencia" maxLength={60} required={metodo !== "Efectivo"} placeholder="Número del comprobante" />
      </Campo>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" className="w-full" disabled={pendiente}>
        <HandCoins className="h-4 w-4" /> {tipo === "pago" ? "Registrar el pago" : "Registrar el envío del dinero"}
      </Boton>
    </form>
  );
}

export function PanelConfirmarPago({ id }: { id: string }) {
  const [estado, accion, pendiente] = useAccion(confirmarPago);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <div className="grid grid-cols-2 gap-2">
        <Boton type="submit" name="llego" value="si" disabled={pendiente}>
          <Check className="h-4 w-4" /> Sí llegó
        </Boton>
        <Boton type="submit" name="llego" value="no" variante="peligro" disabled={pendiente}>
          <X className="h-4 w-4" /> No llegó
        </Boton>
      </div>
    </form>
  );
}

export function PanelAnular({ id }: { id: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, pendiente] = useAccion(anularCambio);
  if (!abierto) {
    return (
      <Boton type="button" variante="fantasma" className="w-full" onClick={() => setAbierto(true)}>
        <Ban className="h-4 w-4" /> Anular cambio…
      </Boton>
    );
  }
  return (
    <FormularioConfirmado
      accion={accion}
      titulo="¿Anular este cambio?"
      mensaje="Úsalo si el cliente se arrepintió antes de entregar los productos o si venció la reserva. La venta original sigue igual y el producto nuevo vuelve al inventario."
      confirmar="Sí, anular"
      volver="No, conservarlo"
      peligro
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <Entrada name="motivo" maxLength={300} required aria-label="Motivo" placeholder="¿Por qué se anula?" />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" variante="peligro" className="w-full" disabled={pendiente}>
        <Ban className="h-4 w-4" /> Anular cambio
      </Boton>
    </FormularioConfirmado>
  );
}
