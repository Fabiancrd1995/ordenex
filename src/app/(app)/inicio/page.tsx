import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Users, UsersRound, UserCheck } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado, Etiqueta, Tarjeta, TonoRol } from "@/components/ui";

export const metadata: Metadata = { title: "Inicio" };

const DESCRIPCION_ROL: Record<string, string> = {
  admin: "Tienes acceso total: usuarios, roles, permisos, grupos y configuración de la empresa.",
  coordinador: "Supervisas a tu grupo: avances, métricas, KPIs, campañas de descuento e informes.",
  vendedor: "Atiendes prospectos, completas los datos del cliente y registras órdenes de venta.",
  logistica: "Recibes las órdenes confirmadas, alistas, despachas y controlas el inventario.",
};

function saludo() {
  const h = Number(new Intl.DateTimeFormat("es-CO", { hour: "numeric", hour12: false, timeZone: "America/Bogota" }).format(new Date()));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

export default async function Inicio() {
  const sesion = await exigirPermiso("dashboard.ver");
  const supabase = await crearClienteServidor();
  const puedeVerUsuarios = tiene(sesion, "usuarios.ver");

  const [usuarios, grupos, miGrupo] = await Promise.all([
    puedeVerUsuarios ? supabase.from("perfiles").select("activo, roles(codigo)") : Promise.resolve({ data: null }),
    supabase.from("grupos").select("id, nombre, coordinador_id, activo"),
    sesion.grupoId
      ? supabase.from("grupos").select("nombre").eq("id", sesion.grupoId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const lista = (usuarios.data ?? []) as unknown as { activo: boolean; roles: { codigo: string } }[];
  const activos = lista.filter((u) => u.activo);
  const contar = (c: string) => activos.filter((u) => u.roles?.codigo === c).length;
  const gruposCoordinados = (grupos.data ?? []).filter((g) => g.coordinador_id === sesion.id);

  const indicadores = puedeVerUsuarios
    ? [
        { etiqueta: "Usuarios activos", valor: activos.length, icono: Users },
        { etiqueta: "Vendedores", valor: contar("vendedor"), icono: UserCheck },
        { etiqueta: "Coordinadores", valor: contar("coordinador"), icono: ShieldCheck },
        { etiqueta: "Grupos activos", valor: (grupos.data ?? []).filter((g) => g.activo).length, icono: UsersRound },
      ]
    : [];

  return (
    <>
      <Encabezado
        titulo={`${saludo()}, ${sesion.nombre.split(" ")[0]}`}
        descripcion={DESCRIPCION_ROL[sesion.rol.codigo] ?? "Bienvenido a Ordenex."}
      />

      {indicadores.length > 0 && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {indicadores.map(({ etiqueta, valor, icono: Icono }) => (
            <div key={etiqueta} className="rounded-xl border border-borde bg-superficie p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm text-texto-suave">{etiqueta}</p>
                <span className="rounded-lg bg-primario/15 p-2 text-primario-claro">
                  <Icono className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums">{valor}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Tarjeta titulo="Mi cuenta" className="lg:col-span-1">
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-texto-suave">Usuario</dt>
              <dd className="font-mono">{sesion.usuario}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-texto-suave">Rol</dt>
              <dd>
                <Etiqueta tono={TonoRol(sesion.rol.codigo)}>{sesion.rol.nombre}</Etiqueta>
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-texto-suave">Grupo</dt>
              <dd>{miGrupo.data?.nombre ?? "—"}</dd>
            </div>
            {gruposCoordinados.length > 0 && (
              <div className="flex justify-between gap-2">
                <dt className="text-texto-suave">Coordina</dt>
                <dd className="text-right">{gruposCoordinados.map((g) => g.nombre).join(", ")}</dd>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <dt className="text-texto-suave">Permisos</dt>
              <dd className="tabular-nums">{sesion.permisos.size}</dd>
            </div>
          </dl>
          <Link href="/perfil" className="mt-5 inline-flex items-center gap-1 text-sm text-primario-claro hover:underline">
            Ver mi perfil <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Tarjeta>

        <Tarjeta
          titulo="Hoja de ruta de Ordenex"
          descripcion="Módulos que se habilitan por fases"
          className="lg:col-span-2"
        >
          <ol className="space-y-3 text-sm">
            {[
              ["Fase 1", "Seguridad, usuarios, roles y permisos, grupos y marca de la empresa", "Disponible", "exito"],
              ["Fase 2", "Productos e inventario, prospectos con historial, clientes y órdenes de venta con varios productos", "Disponible", "exito"],
              ["Fase 3", "Logística (alistar, despachar, entregar), campañas de descuento, comisiones y KPIs", "En construcción", "primario"],
              ["Fase 4", "Pipeline CI/CD, versión v1.0.0 y documentación de despliegue", "Planeada", "neutro"],
            ].map(([fase, texto, estado, tono]) => (
              <li key={fase} className="flex items-start gap-3 rounded-lg border border-borde bg-superficie-2 px-4 py-3">
                <span className="w-14 shrink-0 font-semibold text-texto-suave">{fase}</span>
                <span className="flex-1">{texto}</span>
                <Etiqueta tono={tono as "exito" | "primario" | "neutro"}>{estado}</Etiqueta>
              </li>
            ))}
          </ol>
        </Tarjeta>
      </div>
    </>
  );
}
