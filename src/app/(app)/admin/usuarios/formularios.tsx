"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, Power, Save, UserPlus } from "lucide-react";
import { useAccion } from "@/components/avisos";
import { FormularioConfirmado } from "@/components/confirmar";
import { Aviso, Boton, Campo, Entrada, Selector } from "@/components/ui";
import {
  actualizarUsuario,
  cambiarEstadoUsuario,
  crearUsuario,
  guardarPermisosExtra,
  restablecerClave,
  type EstadoUsuario,
} from "./acciones";

type Opcion = { id: string; nombre: string };
type Perfil = {
  id: string;
  usuario: string;
  nombre_completo: string;
  documento: string | null;
  telefono: string | null;
  rol_id: string;
  grupo_id: string | null;
  activo: boolean;
};

/** Muestra la clave temporal UNA sola vez para entregarla al usuario. */
function ClaveTemporal({ estado }: { estado: EstadoUsuario }) {
  const [copiado, setCopiado] = useState(false);
  if (!estado?.clave) return null;
  const texto = `Usuario: ${estado.usuario}\nContraseña temporal: ${estado.clave}`;
  return (
    <div className="rounded-lg border border-exito/40 bg-exito/10 p-4 text-sm">
      <p className="font-medium text-exito">{estado.ok}</p>
      <p className="mt-1 text-texto-suave">
        Entrega estos datos a la persona. La contraseña no se volverá a mostrar y deberá cambiarla en su primer ingreso.
      </p>
      <pre className="mt-3 rounded-md bg-fondo/60 px-3 py-2 font-mono text-texto">{texto}</pre>
      <Boton
        type="button"
        variante="secundario"
        className="mt-3"
        onClick={() => {
          navigator.clipboard.writeText(texto);
          setCopiado(true);
        }}
      >
        {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {copiado ? "Copiado" : "Copiar"}
      </Boton>
    </div>
  );
}

function CamposPerfil({ roles, grupos, perfil, bloqueado }: { roles: Opcion[]; grupos: Opcion[]; perfil?: Perfil; bloqueado?: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Nombre completo" className="sm:col-span-2">
        <Entrada name="nombre_completo" defaultValue={perfil?.nombre_completo} required disabled={bloqueado} />
      </Campo>
      <Campo etiqueta="Documento">
        <Entrada name="documento" defaultValue={perfil?.documento ?? ""} disabled={bloqueado} />
      </Campo>
      <Campo etiqueta="Teléfono">
        <Entrada name="telefono" defaultValue={perfil?.telefono ?? ""} disabled={bloqueado} />
      </Campo>
      <Campo etiqueta="Rol">
        <Selector name="rol_id" defaultValue={perfil?.rol_id ?? ""} required disabled={bloqueado}>
          <option value="" disabled>
            Selecciona…
          </option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nombre}
            </option>
          ))}
        </Selector>
      </Campo>
      <Campo etiqueta="Grupo" ayuda="Grupo de ventas al que pertenece (vendedores).">
        <Selector name="grupo_id" defaultValue={perfil?.grupo_id ?? ""} disabled={bloqueado}>
          <option value="">Sin grupo</option>
          {grupos.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nombre}
            </option>
          ))}
        </Selector>
      </Campo>
    </div>
  );
}

export function FormularioNuevoUsuario({ roles, grupos }: { roles: Opcion[]; grupos: Opcion[] }) {
  const [estado, accion, pendiente] = useActionState(crearUsuario, undefined);
  if (estado?.clave) {
    return (
      <div className="space-y-4">
        <ClaveTemporal estado={estado} />
        <div className="flex gap-2">
          <Boton type="button" variante="secundario" onClick={() => window.location.reload()}>
            Crear otro
          </Boton>
          <Link href="/admin/usuarios">
            <Boton type="button">Volver a usuarios</Boton>
          </Link>
        </div>
      </div>
    );
  }
  return (
    <form action={accion} className="space-y-4">
      <Campo etiqueta="Usuario" ayuda="Con este nombre ingresará. Minúsculas, sin espacios (ej. jperez).">
        <Entrada name="usuario" required autoCapitalize="none" pattern="[a-z0-9._\-]{3,30}" />
      </Campo>
      <CamposPerfil roles={roles} grupos={grupos} />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente}>
        <UserPlus className="h-4 w-4" /> {pendiente ? "Creando…" : "Crear usuario"}
      </Boton>
      <p className="text-xs text-texto-tenue">
        El sistema genera una contraseña temporal segura y obliga a cambiarla en el primer ingreso.
      </p>
    </form>
  );
}

export function FormularioEditarUsuario({
  perfil,
  roles,
  grupos,
  bloqueado,
}: {
  perfil: Perfil;
  roles: Opcion[];
  grupos: Opcion[];
  bloqueado: boolean;
}) {
  const [estado, accion, pendiente] = useAccion(actualizarUsuario);
  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="id" value={perfil.id} />
      <CamposPerfil roles={roles} grupos={grupos} perfil={perfil} bloqueado={bloqueado} />
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {!bloqueado && (
        <Boton type="submit" disabled={pendiente}>
          <Save className="h-4 w-4" /> {pendiente ? "Guardando…" : "Guardar cambios"}
        </Boton>
      )}
    </form>
  );
}

export function AccionesCuenta({ perfil, esUnoMismo }: { perfil: Perfil; esUnoMismo: boolean }) {
  const [estadoClave, accionClave, pendienteClave] = useActionState(restablecerClave, undefined);
  const [estadoEstado, accionEstado, pendienteEstado] = useAccion(cambiarEstadoUsuario);
  return (
    <div className="space-y-4">
      <FormularioConfirmado
        accion={accionClave}
        titulo={`¿Restablecer la contraseña de ${perfil.usuario}?`}
        mensaje="La contraseña actual dejará de servir. Se generará una clave temporal para que se la entregues."
        confirmar="Restablecer"
      >
        <input type="hidden" name="id" value={perfil.id} />
        <Boton type="submit" variante="secundario" disabled={pendienteClave} className="w-full">
          <KeyRound className="h-4 w-4" /> Restablecer contraseña
        </Boton>
      </FormularioConfirmado>
      {estadoClave?.error && <Aviso>{estadoClave.error}</Aviso>}
      <ClaveTemporal estado={estadoClave} />

      {!esUnoMismo && (
        <FormularioConfirmado
          accion={accionEstado}
          titulo={perfil.activo ? `¿Desactivar a ${perfil.usuario}?` : `¿Activar de nuevo a ${perfil.usuario}?`}
          mensaje={perfil.activo ? "No podrá ingresar hasta que lo actives de nuevo. Sus órdenes y clientes se conservan." : "Podrá volver a ingresar con su usuario y contraseña."}
          confirmar={perfil.activo ? "Desactivar" : "Activar"}
          peligro={perfil.activo}
        >
          <input type="hidden" name="id" value={perfil.id} />
          <input type="hidden" name="activar" value={perfil.activo ? "0" : "1"} />
          <Boton type="submit" variante={perfil.activo ? "peligro" : "secundario"} disabled={pendienteEstado} className="w-full">
            <Power className="h-4 w-4" /> {perfil.activo ? "Desactivar cuenta" : "Activar cuenta"}
          </Boton>
        </FormularioConfirmado>
      )}
      {estadoEstado?.error && <Aviso>{estadoEstado.error}</Aviso>}
    </div>
  );
}

export function FormularioPermisosExtra({
  perfilId,
  catalogo,
  delRol,
  extra,
  bloqueado,
}: {
  perfilId: string;
  catalogo: { codigo: string; modulo: string; descripcion: string }[];
  delRol: string[];
  extra: string[];
  bloqueado: boolean;
}) {
  const [estado, accion, pendiente] = useAccion(guardarPermisosExtra);
  const modulos = Object.groupBy(catalogo, (p) => p.modulo);
  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="id" value={perfilId} />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {Object.entries(modulos).map(([modulo, lista]) => (
          <fieldset key={modulo}>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-texto-tenue">{modulo}</legend>
            <div className="space-y-1.5">
              {lista!.map((p) => {
                const porRol = delRol.includes(p.codigo);
                return (
                  <label key={p.codigo} className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="permiso"
                      value={p.codigo}
                      defaultChecked={porRol || extra.includes(p.codigo)}
                      disabled={porRol || bloqueado}
                      className="mt-0.5 accent-primario"
                    />
                    <span className={porRol ? "text-texto-tenue" : "text-texto-suave"}>
                      {p.descripcion}
                      {porRol && <span className="ml-1 text-[10px] uppercase">(por rol)</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {!bloqueado && (
        <Boton type="submit" disabled={pendiente}>
          <Save className="h-4 w-4" /> Guardar permisos adicionales
        </Boton>
      )}
    </form>
  );
}
