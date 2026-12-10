import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Users, UsersRound, UserCheck } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { pesos } from "@/lib/formato";
import { rangos } from "@/lib/periodos";
import { cargarReporte } from "@/lib/reportes";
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

  const veReportes = tiene(sesion, "reportes.propios", "reportes.grupo", "reportes.global");
  const mes = rangos()[0];
  const [usuarios, grupos, miGrupo, reporte, cola] = await Promise.all([
    puedeVerUsuarios ? supabase.from("perfiles").select("activo, roles(codigo)") : Promise.resolve({ data: null }),
    supabase.from("grupos").select("id, nombre, coordinador_id, activo"),
    sesion.grupoId
      ? supabase.from("grupos").select("nombre").eq("id", sesion.grupoId).maybeSingle()
      : Promise.resolve({ data: null }),
    veReportes ? cargarReporte(sesion, { desde: mes.desde, hasta: mes.hasta }) : Promise.resolve(null),
    tiene(sesion, "logistica.ver")
      ? supabase.from("ordenes").select("estado").in("estado", ["confirmada", "en_preparacion", "despachada"])
      : Promise.resolve({ data: null }),
  ]);
  const enCola = (e: string) => (cola.data ?? []).filter((o) => o.estado === e).length;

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

      {reporte && (
        <section className="mb-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-texto-suave">Este mes</h2>
            <Link href="/reportes" className="inline-flex items-center gap-1 text-sm text-primario-claro hover:underline">
              Ver reportes <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { t: "Ventas", v: pesos(reporte.kpis.ventas), d: `${reporte.kpis.ordenes} orden(es)` },
              { t: "Ticket promedio", v: pesos(reporte.kpis.ticket), d: "por orden" },
              {
                t: "Meta del mes",
                v: reporte.metas.length && reporte.metas.some((m) => m.meta > 0)
                  ? `${((reporte.metas.reduce((s, m) => s + m.vendido, 0) / reporte.metas.reduce((s, m) => s + m.meta, 0)) * 100).toFixed(0)}%`
                  : "—",
                d: reporte.metas.map((m) => m.nombre).join(", ") || "sin grupo",
              },
              { t: "Comisiones causadas", v: pesos(reporte.kpis.comisiones), d: `${reporte.kpis.pendientes} orden(es) por aprobar` },
            ].map((x) => (
              <div key={x.t} className="rounded-xl border border-borde bg-superficie p-5">
                <p className="text-sm text-texto-suave">{x.t}</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{x.v}</p>
                <p className="mt-1 truncate text-xs text-texto-tenue">{x.d}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {cola.data && (
        <section className="mb-6 grid gap-4 sm:grid-cols-3">
          {[
            { t: "Por alistar", k: "confirmada" },
            { t: "En alistamiento", k: "en_preparacion" },
            { t: "En camino", k: "despachada" },
          ].map((x) => (
            <Link key={x.k} href={`/logistica?cola=${x.k}`} className="rounded-xl border border-borde bg-superficie p-5 hover:border-borde-fuerte">
              <p className="text-sm text-texto-suave">{x.t}</p>
              <p className="mt-2 text-3xl font-semibold tabular-nums">{enCola(x.k)}</p>
            </Link>
          ))}
        </section>
      )}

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
              ["Fase 3", "Logística (alistar, despachar, entregar), campañas de descuento, comisiones, KPIs y reportes", "Disponible", "exito"],
              ["Fase 4", "Pipeline CI/CD, versión v1.0.0 y documentación de despliegue", "En construcción", "primario"],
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
