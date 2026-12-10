import type { Metadata } from "next";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado, Etiqueta, Tarjeta, TonoRol } from "@/components/ui";
import { FormularioClave } from "@/app/cambiar-clave/formulario";

export const metadata: Metadata = { title: "Mi perfil" };

export default async function Perfil() {
  const sesion = await exigirSesion();
  const supabase = await crearClienteServidor();
  const [{ data: perfil }, { data: catalogo }] = await Promise.all([
    supabase.from("perfiles").select("documento, telefono, ultimo_ingreso, grupos!perfiles_grupo_fk(nombre)").eq("id", sesion.id).maybeSingle(),
    supabase.from("permisos").select("codigo, modulo, descripcion, orden").order("orden"),
  ]);
  const grupo = (perfil?.grupos as unknown as { nombre: string } | null)?.nombre;
  const misPermisos = (catalogo ?? []).filter((p) => sesion.permisos.has(p.codigo));
  const porModulo = Object.groupBy(misPermisos, (p) => p.modulo);

  return (
    <>
      <Encabezado titulo="Mi perfil" descripcion="Tus datos, tus permisos y el cambio de contraseña." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta titulo="Datos de la cuenta">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <dt className="text-texto-suave">Nombre</dt>
            <dd>{sesion.nombre}</dd>
            <dt className="text-texto-suave">Usuario</dt>
            <dd className="font-mono">{sesion.usuario}</dd>
            <dt className="text-texto-suave">Rol</dt>
            <dd>
              <Etiqueta tono={TonoRol(sesion.rol.codigo)}>{sesion.rol.nombre}</Etiqueta>
            </dd>
            <dt className="text-texto-suave">Grupo</dt>
            <dd>{grupo ?? "—"}</dd>
            <dt className="text-texto-suave">Documento</dt>
            <dd>{perfil?.documento ?? "—"}</dd>
            <dt className="text-texto-suave">Teléfono</dt>
            <dd>{perfil?.telefono ?? "—"}</dd>
          </dl>
          <p className="mt-4 text-xs text-texto-tenue">Para modificar tus datos, solicítalo al administrador.</p>
        </Tarjeta>

        <Tarjeta titulo="Cambiar contraseña">
          <FormularioClave origen="perfil" />
        </Tarjeta>

        <Tarjeta titulo="Mis permisos" descripcion={`${misPermisos.length} permisos activos`} className="lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Object.entries(porModulo).map(([modulo, lista]) => (
              <div key={modulo}>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-texto-tenue">{modulo}</p>
                <ul className="space-y-1 text-sm text-texto-suave">
                  {lista!.map((p) => (
                    <li key={p.codigo}>• {p.descripcion}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Tarjeta>
      </div>
    </>
  );
}
