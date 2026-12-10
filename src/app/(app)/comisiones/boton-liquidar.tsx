"use client";

import { useActionState } from "react";
import { BadgeCheck } from "lucide-react";
import { Boton } from "@/components/ui";
import { liquidarComisiones } from "./acciones";

export function BotonLiquidar({ ids, texto }: { ids: number[]; texto: string }) {
  const [estado, accion, pendiente] = useActionState(liquidarComisiones, undefined);
  if (estado?.ok) return <span className="text-xs text-exito">{estado.ok}</span>;
  return (
    <form
      action={accion}
      className="inline-flex items-center gap-2"
      onSubmit={(e) => {
        if (!confirm(`¿Marcar como pagadas ${ids.length} comisión(es) (${texto})?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="ids" value={ids.join(",")} />
      <Boton type="submit" variante="secundario" className="px-2.5 py-1 text-xs" disabled={pendiente || ids.length === 0}>
        <BadgeCheck className="h-3.5 w-3.5" /> Liquidar
      </Boton>
      {estado?.error && <span className="text-xs text-peligro">{estado.error}</span>}
    </form>
  );
}
