"use client";

import { useState } from "react";
import { PackagePlus, PackageX } from "lucide-react";
import { useAccion } from "@/components/avisos";
import { FormularioConfirmado } from "@/components/confirmar";
import { Aviso, Boton, Campo, Entrada } from "@/components/ui";
import { cerrarKo } from "../acciones";

export function CerrarKo({ id, cantidad }: { id: number; cantidad: number }) {
  const [estado, accion, pendiente] = useAccion(cerrarKo);
  const [resultado, setResultado] = useState<"" | "repuesto" | "perdida">("");
  const [cuantas, setCuantas] = useState(cantidad);
  const repuesto = resultado === "repuesto";

  if (!resultado) {
    return (
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Boton type="button" onClick={() => setResultado("repuesto")}>
          <PackagePlus className="h-4 w-4" /> Repuesto…
        </Boton>
        <Boton type="button" variante="secundario" onClick={() => setResultado("perdida")}>
          <PackageX className="h-4 w-4" /> Pérdida…
        </Boton>
      </div>
    );
  }
  return (
    <FormularioConfirmado
      accion={accion}
      titulo={repuesto ? `¿Subir ${cuantas} al inventario?` : `¿Registrar ${cuantas} como pérdida?`}
      mensaje={repuesto ? "Confirma que el producto repuesto o reparado ya está en bodega y en buen estado." : "Esas unidades no volverán al inventario. No se puede deshacer desde la app."}
      confirmar={repuesto ? "Subir al inventario" : "Registrar pérdida"}
      peligro={!repuesto}
      className="mt-4 space-y-3"
    >
      <input type="hidden" name="ko" value={id} />
      <input type="hidden" name="resultado" value={resultado} />
      <Campo etiqueta={repuesto ? "Unidades en buen estado" : "Unidades perdidas"} ayuda={cantidad > 1 ? `De ${cantidad}; las demás siguen pendientes.` : undefined}>
        <Entrada type="number" name="cantidad" min={1} max={cantidad} value={cuantas} onChange={(e) => setCuantas(Number(e.target.value))} required />
      </Campo>
      <Entrada name="nota" maxLength={300} required={!repuesto} aria-label="Observación" placeholder={repuesto ? "Observación (opcional)" : "¿Por qué queda como pérdida?"} />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <div className="grid grid-cols-2 gap-2">
        <Boton type="button" variante="fantasma" onClick={() => setResultado("")} disabled={pendiente}>
          Volver
        </Boton>
        <Boton type="submit" variante={repuesto ? "primario" : "peligro"} disabled={pendiente}>
          {repuesto ? "Subir" : "Registrar"}
        </Boton>
      </div>
    </FormularioConfirmado>
  );
}
