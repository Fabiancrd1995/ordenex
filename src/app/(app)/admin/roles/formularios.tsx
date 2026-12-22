"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import { useAccion } from "@/components/avisos";
import { FormularioConfirmado } from "@/components/confirmar";
import { Aviso, Boton, Campo, Entrada } from "@/components/ui";
import { crearRol, eliminarRol, guardarPermisosRol } from "./acciones";

type Permiso = { codigo: string; modulo: string; descripcion: string };

export function FormularioNuevoRol() {
  const [estado, accion, pendiente] = useAccion(crearRol, "Rol creado. Ahora elige sus permisos.");
  return (
    <form action={accion} className="space-y-3">
      <Campo etiqueta="Nombre del rol">
        <Entrada name="nombre" required placeholder="ej. Supervisor" />
      </Campo>
      <Campo etiqueta="Descripción">
        <Entrada name="descripcion" placeholder="¿Qué hace este rol?" />
      </Campo>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" variante="secundario" disabled={pendiente} className="w-full">
        <Plus className="h-4 w-4" /> Crear rol
      </Boton>
    </form>
  );
}

export function MatrizPermisos({
  rolId,
  esAdmin,
  catalogo,
  asignados,
}: {
  rolId: string;
  esAdmin: boolean;
  catalogo: Permiso[];
  asignados: string[];
}) {
  const [estado, accion, pendiente] = useAccion(guardarPermisosRol);
  const modulos = Object.groupBy(catalogo, (p) => p.modulo);
  return (
    <form action={accion} className="space-y-5" key={rolId}>
      <input type="hidden" name="rol_id" value={rolId} />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {Object.entries(modulos).map(([modulo, lista]) => (
          <fieldset key={modulo} className="rounded-lg border border-borde bg-superficie-2 p-4">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-texto-tenue">{modulo}</legend>
            <div className="space-y-2">
              {lista!.map((p) => (
                <label key={p.codigo} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="permiso"
                    value={p.codigo}
                    defaultChecked={esAdmin || asignados.includes(p.codigo)}
                    disabled={esAdmin}
                    className="mt-0.5 accent-primario"
                  />
                  <span className="text-texto-suave">
                    {p.descripcion}
                    <span className="block font-mono text-[11px] text-texto-tenue">{p.codigo}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {!esAdmin && (
        <Boton type="submit" disabled={pendiente}>
          <Save className="h-4 w-4" /> {pendiente ? "Guardando…" : "Guardar permisos"}
        </Boton>
      )}
    </form>
  );
}

export function BotonEliminarRol({ rolId, nombre }: { rolId: string; nombre: string }) {
  const [estado, accion, pendiente] = useAccion(eliminarRol, "Rol eliminado.");
  return (
    <FormularioConfirmado
      accion={accion}
      titulo={`¿Eliminar el rol «${nombre}»?`}
      mensaje="Se borrará junto con su lista de permisos. Esta acción no se puede deshacer."
      confirmar="Eliminar rol"
      peligro
      className="flex items-center gap-3"
    >
      <input type="hidden" name="rol_id" value={rolId} />
      {estado?.error && <span className="text-sm text-peligro">{estado.error}</span>}
      <Boton type="submit" variante="peligro" disabled={pendiente}>
        <Trash2 className="h-4 w-4" /> Eliminar rol
      </Boton>
    </FormularioConfirmado>
  );
}
