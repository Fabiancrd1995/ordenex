"use client";

import { useState } from "react";
import { Pause, Play, Plus, Save } from "lucide-react";
import { useAccion } from "@/components/avisos";
import { Aviso, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { cambiarCampana, crearCampana, guardarTopes } from "./acciones";

type Opcion = { id: string; nombre: string };

export function FormularioTopes({ roles }: { roles: { id: string; nombre: string; tope: number }[] }) {
  const [estado, accion, pendiente] = useAccion(guardarTopes);
  return (
    <form action={accion} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {roles.map((r) => (
          <Campo key={r.id} etiqueta={r.nombre}>
            <div className="relative">
              <Entrada name={`tope_${r.id}`} type="number" min={0} max={100} step="0.5" defaultValue={r.tope} className="pr-8" />
              <span className="pointer-events-none absolute right-3 top-2 text-sm text-texto-tenue">%</span>
            </div>
          </Campo>
        ))}
      </div>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente}>
        <Save className="h-4 w-4" /> Guardar topes
      </Boton>
    </form>
  );
}

export function FormularioCampana({
  grupos,
  categorias,
  productos,
  empresa,
  tope,
  hoy,
}: {
  grupos: Opcion[];
  categorias: Opcion[];
  productos: Opcion[];
  empresa: boolean; // puede crear campañas para toda la empresa
  tope: number;
  hoy: string;
}) {
  const [estado, accion, pendiente] = useAccion(crearCampana);
  const [alcance, setAlcance] = useState("todo");
  return (
    <form action={accion} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre de la campaña" className="sm:col-span-2">
          <Entrada name="nombre" placeholder="ej. Semana de la lubricación" required />
        </Campo>
        <Campo etiqueta="Grupo">
          <Selector name="grupo_id" defaultValue={empresa ? "" : grupos[0]?.id}>
            {empresa && <option value="">Toda la empresa</option>}
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Descuento" ayuda={`Máximo ${tope}% (tu tope).`}>
          <div className="relative">
            <Entrada name="descuento_pct" type="number" min={0.5} max={tope} step="0.5" defaultValue={Math.min(15, tope)} className="pr-8" required />
            <span className="pointer-events-none absolute right-3 top-2 text-sm text-texto-tenue">%</span>
          </div>
        </Campo>
        <Campo etiqueta="Desde cuántas unidades" ayuda="1 = sin mínimo. Con 2 o más, si el cliente devuelve y se queda con menos, pierde el descuento." className="sm:col-span-2">
          <Entrada name="desde_unidades" type="number" min={1} max={10000} defaultValue={1} required />
        </Campo>
        <Campo etiqueta="Aplica a">
          <Selector name="alcance" value={alcance} onChange={(e) => setAlcance(e.target.value)}>
            <option value="todo">Todo el catálogo</option>
            <option value="categoria">Una categoría</option>
            <option value="producto">Un producto</option>
          </Selector>
        </Campo>
        {alcance === "categoria" && (
          <Campo etiqueta="Categoría">
            <Selector name="categoria_id" required>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </Selector>
          </Campo>
        )}
        {alcance === "producto" && (
          <Campo etiqueta="Producto">
            <Selector name="producto_id" required>
              {productos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </Selector>
          </Campo>
        )}
        {alcance === "todo" && <span className="hidden sm:block" />}
        <Campo etiqueta="Desde">
          <Entrada name="inicia" type="date" defaultValue={hoy} required />
        </Campo>
        <Campo etiqueta="Hasta">
          <Entrada name="termina" type="date" defaultValue={hoy} required />
        </Campo>
      </div>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente}>
        <Plus className="h-4 w-4" /> Crear campaña
      </Boton>
    </form>
  );
}

export function BotonCampana({ id, activa }: { id: string; activa: boolean }) {
  const [estado, accion, pendiente] = useAccion(cambiarCampana);
  return (
    <form action={accion} className="inline-flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="activa" value={String(!activa)} />
      <Boton type="submit" variante="fantasma" disabled={pendiente} className="px-2 py-1 text-xs">
        {activa ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        {activa ? "Pausar" : "Activar"}
      </Boton>
      {estado?.error && <span className="text-xs text-peligro">{estado.error}</span>}
    </form>
  );
}
