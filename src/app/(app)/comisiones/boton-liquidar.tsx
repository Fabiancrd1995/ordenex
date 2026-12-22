"use client";

import { BadgeCheck } from "lucide-react";
import { useAccion } from "@/components/avisos";
import { FormularioConfirmado } from "@/components/confirmar";
import { Boton } from "@/components/ui";
import { liquidarComisiones } from "./acciones";

export function BotonLiquidar({ ids, texto }: { ids: number[]; texto: string }) {
  const [estado, accion, pendiente] = useAccion(liquidarComisiones);
  return (
    <FormularioConfirmado
      accion={accion}
      titulo={ids.length === 1 ? "¿Marcar como pagada 1 comisión?" : `¿Marcar como pagadas ${ids.length} comisiones?`}
      mensaje={`${texto}. Hazlo cuando el pago ya esté realizado: no se puede deshacer desde la app.`}
      confirmar="Marcar como pagadas"
      className="inline-flex items-center gap-2"
    >
      <input type="hidden" name="ids" value={ids.join(",")} />
      <Boton type="submit" variante="secundario" className="px-2.5 py-1 text-xs" disabled={pendiente || ids.length === 0}>
        <BadgeCheck className="h-3.5 w-3.5" /> Liquidar
      </Boton>
      {estado?.error && <span className="text-xs text-peligro">{estado.error}</span>}
    </FormularioConfirmado>
  );
}
