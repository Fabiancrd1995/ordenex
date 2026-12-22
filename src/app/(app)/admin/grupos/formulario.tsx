"use client";

import { Save } from "lucide-react";
import { useAccion } from "@/components/avisos";
import { Aviso, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { guardarGrupo } from "./acciones";

type Grupo = {
  id: string;
  nombre: string;
  descripcion: string | null;
  coordinador_id: string | null;
  meta_mensual: number;
  activo: boolean;
};

export function FormularioGrupo({ grupo, coordinadores }: { grupo?: Grupo; coordinadores: { id: string; nombre: string }[] }) {
  const [estado, accion, pendiente] = useAccion(guardarGrupo, "Grupo guardado.");
  return (
    <form action={accion} className="space-y-4" key={grupo?.id ?? "nuevo"}>
      <input type="hidden" name="id" value={grupo?.id ?? ""} />
      <Campo etiqueta="Nombre">
        <Entrada name="nombre" defaultValue={grupo?.nombre} required placeholder="ej. Grupo Norte" />
      </Campo>
      <Campo etiqueta="Descripción">
        <Entrada name="descripcion" defaultValue={grupo?.descripcion ?? ""} placeholder="Zona, canal o línea de producto" />
      </Campo>
      <Campo etiqueta="Coordinador" ayuda="Solo aparecen usuarios activos con rol Coordinador.">
        <Selector name="coordinador_id" defaultValue={grupo?.coordinador_id ?? ""}>
          <option value="">Sin coordinador</option>
          {coordinadores.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </Selector>
      </Campo>
      <Campo etiqueta="Meta de ventas mensual (COP)">
        <Entrada name="meta_mensual" type="number" min={0} step={1000} defaultValue={grupo?.meta_mensual ?? 0} />
      </Campo>
      <label className="flex items-center gap-2 text-sm text-texto-suave">
        <input type="checkbox" name="activo" defaultChecked={grupo?.activo ?? true} className="accent-primario" />
        Grupo activo
      </label>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente} className="w-full">
        <Save className="h-4 w-4" /> {grupo ? "Guardar cambios" : "Crear grupo"}
      </Boton>
    </form>
  );
}
