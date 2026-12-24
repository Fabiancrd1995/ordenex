"use client";

import { useState } from "react";
import { Ban, Check, Printer, X } from "lucide-react";
import { useAccion } from "@/components/avisos";
import { FormularioConfirmado } from "@/components/confirmar";
import { Aviso, Boton, Entrada } from "@/components/ui";
import { cancelarOrden, resolverAprobacion } from "../acciones";

export function PanelAprobacion({ id }: { id: string }) {
  const [estado, accion, pendiente] = useAccion(resolverAprobacion);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Entrada name="motivo" placeholder="Comentario (obligatorio si rechazas)" />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <div className="grid grid-cols-2 gap-2">
        <Boton type="submit" name="decision" value="aprobar" disabled={pendiente}>
          <Check className="h-4 w-4" /> Aprobar
        </Boton>
        <Boton type="submit" name="decision" value="rechazar" variante="peligro" disabled={pendiente}>
          <X className="h-4 w-4" /> Rechazar
        </Boton>
      </div>
    </form>
  );
}

export function PanelCancelar({ id, deCambio = false }: { id: string; deCambio?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, pendiente] = useAccion(cancelarOrden);
  if (!abierto) {
    return (
      <Boton type="button" variante="fantasma" className="w-full" onClick={() => setAbierto(true)}>
        <Ban className="h-4 w-4" /> Cancelar orden…
      </Boton>
    );
  }
  return (
    <FormularioConfirmado
      accion={accion}
      titulo="¿Cancelar esta orden?"
      mensaje={`Si ya descontó inventario, los productos se devolverán. Una orden cancelada no se puede reactivar.${deCambio ? " Es parte de un cambio: se le deberá devolver al cliente el valor de lo que no recibió." : ""}`}
      confirmar="Sí, cancelar orden"
      volver="No, conservarla"
      peligro
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <Entrada name="motivo" placeholder="Motivo de la cancelación" required />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" variante="peligro" className="w-full" disabled={pendiente}>
        <Ban className="h-4 w-4" /> Confirmar cancelación
      </Boton>
    </FormularioConfirmado>
  );
}

export function BotonImprimir() {
  return (
    <Boton type="button" variante="secundario" onClick={() => window.print()}>
      <Printer className="h-4 w-4" /> Imprimir / PDF
    </Boton>
  );
}
