"use client";

import { useActionState, useState } from "react";
import { ArrowRightLeft, MessageSquarePlus, Save, UserCheck, UserPlus } from "lucide-react";
import { Aviso, AreaTexto, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { ORIGENES, TIPOS_DOCUMENTO } from "@/lib/formato";
import {
  actualizarProspecto,
  asignarProspecto,
  cambiarEstadoProspecto,
  convertirEnCliente,
  crearProspecto,
  registrarActividad,
} from "./acciones";

type Opcion = { id: string; nombre: string };
type Prospecto = {
  id: string;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  ciudad: string | null;
  origen: string;
  producto_interes_id: string | null;
  interes: string | null;
};

function CamposProspecto({ p, productos }: { p?: Prospecto; productos: Opcion[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Nombre" className="sm:col-span-2">
        <Entrada name="nombre" defaultValue={p?.nombre} required />
      </Campo>
      <Campo etiqueta="Teléfono / WhatsApp">
        <Entrada name="telefono" defaultValue={p?.telefono ?? ""} inputMode="tel" />
      </Campo>
      <Campo etiqueta="Correo">
        <Entrada name="correo" type="email" defaultValue={p?.correo ?? ""} />
      </Campo>
      <Campo etiqueta="Ciudad">
        <Entrada name="ciudad" defaultValue={p?.ciudad ?? ""} />
      </Campo>
      <Campo etiqueta="¿De dónde llegó?">
        <Selector name="origen" defaultValue={p?.origen ?? "redes"}>
          {Object.entries(ORIGENES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Selector>
      </Campo>
      <Campo etiqueta="Producto de interés" className="sm:col-span-2">
        <Selector name="producto_interes_id" defaultValue={p?.producto_interes_id ?? ""}>
          <option value="">— No especificado —</option>
          {productos.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nombre}
            </option>
          ))}
        </Selector>
      </Campo>
      <Campo etiqueta="Detalle del interés" className="sm:col-span-2" ayuda="Lo que vio o preguntó (ej. «vio el kit de arrastre en Marketplace para una Pulsar 200»).">
        <AreaTexto name="interes" defaultValue={p?.interes ?? ""} />
      </Campo>
    </div>
  );
}

export function FormularioNuevoProspecto({
  productos,
  vendedores,
  puedeAsignar,
  yo,
}: {
  productos: Opcion[];
  vendedores: Opcion[];
  puedeAsignar: boolean;
  yo: string;
}) {
  const [estado, accion, pendiente] = useActionState(crearProspecto, undefined);
  return (
    <form action={accion} className="space-y-4">
      <CamposProspecto productos={productos} />
      {puedeAsignar && (
        <Campo etiqueta="Asignar a">
          <Selector name="vendedor_id" defaultValue={yo}>
            <option value="">Sin asignar (pendiente)</option>
            {vendedores.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
              </option>
            ))}
          </Selector>
        </Campo>
      )}
      <Campo etiqueta="Nota inicial (opcional)">
        <AreaTexto name="nota" />
      </Campo>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente}>
        <UserPlus className="h-4 w-4" /> {pendiente ? "Guardando…" : "Registrar prospecto"}
      </Boton>
    </form>
  );
}

export function FormularioEditarProspecto({ p, productos, bloqueado }: { p: Prospecto; productos: Opcion[]; bloqueado: boolean }) {
  const [estado, accion, pendiente] = useActionState(actualizarProspecto, undefined);
  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="id" value={p.id} />
      <fieldset disabled={bloqueado} className="space-y-4">
        <CamposProspecto p={p} productos={productos} />
      </fieldset>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {estado?.ok && <Aviso tono="exito">{estado.ok}</Aviso>}
      {!bloqueado && (
        <Boton type="submit" variante="secundario" disabled={pendiente}>
          <Save className="h-4 w-4" /> Guardar datos
        </Boton>
      )}
    </form>
  );
}

export function FormularioActividad({ prospectoId }: { prospectoId: string }) {
  const [estado, accion, pendiente] = useActionState(registrarActividad, undefined);
  const [clave, setClave] = useState(0);
  return (
    <form
      key={clave}
      action={async (f) => {
        await accion(f);
        setClave((c) => c + 1);
      }}
      className="space-y-3"
    >
      <input type="hidden" name="prospecto_id" value={prospectoId} />
      <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
        <Selector name="tipo" defaultValue="llamada">
          <option value="llamada">Llamada</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="correo">Correo</option>
          <option value="visita">Visita</option>
          <option value="nota">Nota interna</option>
        </Selector>
        <Entrada name="descripcion" placeholder="¿Qué se habló? ¿Próximo paso?" required />
      </div>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        <MessageSquarePlus className="h-4 w-4" /> Registrar seguimiento
      </Boton>
    </form>
  );
}

export function FormularioEstado({ id, actual }: { id: string; actual: string }) {
  const [estado, accion, pendiente] = useActionState(cambiarEstadoProspecto, undefined);
  const [sel, setSel] = useState(actual === "ganado" ? "en_negociacion" : actual);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Selector name="estado" value={sel} onChange={(e) => setSel(e.target.value)}>
        <option value="nuevo">Nuevo</option>
        <option value="contactado">Contactado</option>
        <option value="en_negociacion">En negociación</option>
        <option value="perdido">Perdido</option>
      </Selector>
      {sel === "perdido" && <Entrada name="motivo" placeholder="Motivo (precio, sin stock, compró en otro lado…)" required />}
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {estado?.ok && <Aviso tono="exito">{estado.ok}</Aviso>}
      <Boton type="submit" variante="secundario" disabled={pendiente} className="w-full">
        <ArrowRightLeft className="h-4 w-4" /> Cambiar estado
      </Boton>
    </form>
  );
}

export function FormularioAsignar({ id, vendedores, actual }: { id: string; vendedores: Opcion[]; actual: string | null }) {
  const [estado, accion, pendiente] = useActionState(asignarProspecto, undefined);
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Selector name="vendedor_id" defaultValue={actual ?? ""} required>
        <option value="" disabled>
          Selecciona…
        </option>
        {vendedores.map((v) => (
          <option key={v.id} value={v.id}>
            {v.nombre}
          </option>
        ))}
      </Selector>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {estado?.ok && <Aviso tono="exito">{estado.ok}</Aviso>}
      <Boton type="submit" variante="secundario" disabled={pendiente} className="w-full">
        <UserCheck className="h-4 w-4" /> Asignar
      </Boton>
    </form>
  );
}

export function FormularioConvertir({ p }: { p: Prospecto }) {
  const [estado, accion, pendiente] = useActionState(convertirEnCliente, undefined);
  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="prospecto_id" value={p.id} />
      <div className="grid gap-3 sm:grid-cols-[110px_1fr]">
        <Campo etiqueta="Tipo doc.">
          <Selector name="tipo_documento" defaultValue="CC">
            {TIPOS_DOCUMENTO.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Número de documento">
          <Entrada name="documento" required />
        </Campo>
      </div>
      <Campo etiqueta="Nombre completo / razón social">
        <Entrada name="nombre" defaultValue={p.nombre} required />
      </Campo>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Teléfono">
          <Entrada name="telefono" defaultValue={p.telefono ?? ""} />
        </Campo>
        <Campo etiqueta="Correo">
          <Entrada name="correo" type="email" defaultValue={p.correo ?? ""} />
        </Campo>
        <Campo etiqueta="Ciudad">
          <Entrada name="ciudad" defaultValue={p.ciudad ?? ""} />
        </Campo>
        <Campo etiqueta="Dirección de envío">
          <Entrada name="direccion" />
        </Campo>
      </div>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente} className="w-full">
        <UserCheck className="h-4 w-4" /> {pendiente ? "Guardando…" : "Registrar cliente y crear orden"}
      </Boton>
    </form>
  );
}
