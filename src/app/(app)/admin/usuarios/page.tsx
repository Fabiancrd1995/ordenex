import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { leerPagina, tramo } from "@/lib/paginas";
import { Paginacion } from "@/components/paginacion";
import { Boton, Encabezado, Entrada, Etiqueta, Selector, Tabla, Td, Th, TonoRol, Vacio } from "@/components/ui";

export const metadata: Metadata = { title: "Usuarios" };

type Fila = {
  id: string;
  usuario: string;
  nombre_completo: string;
  activo: boolean;
  debe_cambiar_clave: boolean;
  ultimo_ingreso: string | null;
  roles: { codigo: string; nombre: string };
  grupos: { nombre: string } | null;
};

function fecha(v: string | null) {
  if (!v) return "Nunca";
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" }).format(
    new Date(v),
  );
}

export default async function Usuarios({ searchParams }: PageProps<"/admin/usuarios">) {
  const sesion = await exigirPermiso("usuarios.ver", "usuarios.gestionar");
  const puedeGestionar = tiene(sesion, "usuarios.gestionar");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const rol = typeof sp.rol === "string" ? sp.rol : "";
  const estado = typeof sp.estado === "string" ? sp.estado : "";

  const pagina = leerPagina(sp.pagina);
  const enlace = (n: number) =>
    `/admin/usuarios?${new URLSearchParams({ ...(q ? { q } : {}), ...(rol ? { rol } : {}), ...(estado ? { estado } : {}), pagina: String(n) })}`;

  const supabase = await crearClienteServidor();
  let consulta = supabase
    .from("perfiles")
    .select("id, usuario, nombre_completo, activo, debe_cambiar_clave, ultimo_ingreso, roles!inner(codigo, nombre), grupos!perfiles_grupo_fk(nombre)", { count: "exact" })
    .order("nombre_completo")
    .order("id")
    .range(...tramo(pagina));
  if (q) consulta = consulta.or(`nombre_completo.ilike.%${q.replace(/[%,()]/g, "")}%,usuario.ilike.%${q.replace(/[%,()]/g, "")}%`);
  if (rol) consulta = consulta.eq("roles.codigo", rol);
  if (estado) consulta = consulta.eq("activo", estado === "activos");

  const [{ data, count }, { data: roles }] = await Promise.all([
    consulta,
    supabase.from("roles").select("codigo, nombre").order("nombre"),
  ]);
  if (pagina > 1 && !data?.length) redirect(enlace(1));
  const filas = (data ?? []) as unknown as Fila[];

  return (
    <>
      <Encabezado
        titulo="Usuarios"
        descripcion="Cuentas de acceso, su rol y su grupo de trabajo."
        acciones={
          puedeGestionar && (
            <Link href="/admin/usuarios/nuevo">
              <Boton>
                <Plus className="h-4 w-4" /> Nuevo usuario
              </Boton>
            </Link>
          )
        }
      />

      <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_160px_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-texto-tenue" />
          <Entrada name="q" defaultValue={q} placeholder="Buscar por nombre o usuario" className="pl-9" />
        </div>
        <Selector name="rol" defaultValue={rol}>
          <option value="">Todos los roles</option>
          {(roles ?? []).map((r) => (
            <option key={r.codigo} value={r.codigo}>
              {r.nombre}
            </option>
          ))}
        </Selector>
        <Selector name="estado" defaultValue={estado}>
          <option value="">Todos</option>
          <option value="activos">Activos</option>
          <option value="inactivos">Inactivos</option>
        </Selector>
        <Boton variante="secundario" type="submit">
          Filtrar
        </Boton>
      </form>

      <Tabla>
        <thead>
          <tr>
            <Th>Nombre</Th>
            <Th>Usuario</Th>
            <Th>Rol</Th>
            <Th>Grupo</Th>
            <Th>Estado</Th>
            <Th>Último ingreso</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {filas.map((u) => (
            <tr key={u.id} className="hover:bg-superficie-2/60">
              <Td className="font-medium">{u.nombre_completo}</Td>
              <Td className="font-mono text-texto-suave">{u.usuario}</Td>
              <Td>
                <Etiqueta tono={TonoRol(u.roles.codigo)}>{u.roles.nombre}</Etiqueta>
              </Td>
              <Td className="text-texto-suave">{u.grupos?.nombre ?? "—"}</Td>
              <Td>
                {u.activo ? (
                  u.debe_cambiar_clave ? (
                    <Etiqueta tono="alerta">Clave temporal</Etiqueta>
                  ) : (
                    <Etiqueta tono="exito">Activo</Etiqueta>
                  )
                ) : (
                  <Etiqueta tono="peligro">Inactivo</Etiqueta>
                )}
              </Td>
              <Td className="text-texto-suave">{fecha(u.ultimo_ingreso)}</Td>
              <Td className="text-right">
                <Link href={`/admin/usuarios/${u.id}`} className="text-sm text-primario-claro hover:underline">
                  {puedeGestionar ? "Gestionar" : "Ver"}
                </Link>
              </Td>
            </tr>
          ))}
        </tbody>
      </Tabla>
      {filas.length === 0 && <Vacio>No hay usuarios que coincidan con el filtro.</Vacio>}
      <Paginacion pagina={pagina} total={count ?? 0} enlace={enlace} />
    </>
  );
}
