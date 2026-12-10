"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import { Aviso, AreaTexto, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { TIPOS_DOCUMENTO } from "@/lib/formato";
import { actualizarCliente, crearCliente } from "./acciones";

type Cliente = {
  id: string;
  tipo_documento: string;
  documento: string | null;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  ciudad: string | null;
  direccion: string | null;
  notas: string | null;
};

export function FormularioCliente({ cliente, bloqueado }: { cliente?: Cliente; bloqueado?: boolean }) {
  const [estado, accion, pendiente] = useActionState(cliente ? actualizarCliente : crearCliente, undefined);
  return (
    <form action={accion} className="space-y-4">
      {cliente && <input type="hidden" name="id" value={cliente.id} />}
      <fieldset disabled={bloqueado} className="grid gap-4 sm:grid-cols-[110px_1fr_1fr]">
        <Campo etiqueta="Tipo doc.">
          <Selector name="tipo_documento" defaultValue={cliente?.tipo_documento ?? "CC"}>
            {TIPOS_DOCUMENTO.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Documento">
          <Entrada name="documento" defaultValue={cliente?.documento ?? ""} required />
        </Campo>
        <Campo etiqueta="Nombre / razón social">
          <Entrada name="nombre" defaultValue={cliente?.nombre} required />
        </Campo>
        <Campo etiqueta="Teléfono" className="sm:col-span-1">
          <Entrada name="telefono" defaultValue={cliente?.telefono ?? ""} />
        </Campo>
        <Campo etiqueta="Correo">
          <Entrada name="correo" type="email" defaultValue={cliente?.correo ?? ""} />
        </Campo>
        <Campo etiqueta="Ciudad">
          <Entrada name="ciudad" defaultValue={cliente?.ciudad ?? ""} />
        </Campo>
        <Campo etiqueta="Dirección de envío" className="sm:col-span-3">
          <Entrada name="direccion" defaultValue={cliente?.direccion ?? ""} />
        </Campo>
        <Campo etiqueta="Notas" className="sm:col-span-3">
          <AreaTexto name="notas" defaultValue={cliente?.notas ?? ""} placeholder="Moto que tiene, preferencias, horario de contacto…" />
        </Campo>
      </fieldset>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {estado?.ok && <Aviso tono="exito">{estado.ok}</Aviso>}
      {!bloqueado && (
        <div className="flex flex-wrap gap-2">
          <Boton type="submit" disabled={pendiente} variante={cliente ? "secundario" : "primario"}>
            <Save className="h-4 w-4" /> {cliente ? "Guardar cambios" : "Crear cliente"}
          </Boton>
          {!cliente && (
            <Boton type="submit" name="siguiente" value="orden" variante="secundario" disabled={pendiente}>
              Crear y hacer orden
            </Boton>
          )}
        </div>
      )}
    </form>
  );
}
