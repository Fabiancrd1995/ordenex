import type { Metadata } from "next";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { ZONA, fecha } from "@/lib/formato";
import { Encabezado, Etiqueta, Tabla, Tarjeta, Td, Th, Vacio } from "@/components/ui";
import { BotonCampana, FormularioCampana, FormularioTopes } from "./formularios";

export const metadata: Metadata = { title: "Descuentos" };

type Campana = {
  id: string;
  nombre: string;
  descuento_pct: number;
  desde_unidades: number;
  inicia: string;
  termina: string;
  activa: boolean;
  grupo_id: string | null;
  grupos: { nombre: string } | null;
  categorias: { nombre: string } | null;
  productos: { nombre: string } | null;
  creador: { nombre_completo: string } | null;
};

export default async function Descuentos() {
  const sesion = await exigirPermiso("descuentos.configurar_topes", "descuentos.gestionar_campanas");
  const global = tiene(sesion, "descuentos.configurar_topes");
  const gestiona = tiene(sesion, "descuentos.gestionar_campanas");
  const supabase = await crearClienteServidor();
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());

  const [roles, topes, campanas, grupos, categorias, productos, tope] = await Promise.all([
    supabase.from("roles").select("id, codigo, nombre").neq("codigo", "admin").order("nombre"),
    supabase.from("topes_descuento").select("rol_id, tope_pct"),
    supabase
      .from("campanas")
      .select("id, nombre, descuento_pct, desde_unidades, inicia, termina, activa, grupo_id, grupos(nombre), categorias(nombre), productos(nombre), creador:perfiles!campanas_creado_por_fkey(nombre_completo)")
      .order("termina", { ascending: false })
      .limit(100),
    global
      ? supabase.from("grupos").select("id, nombre").eq("activo", true).order("nombre")
      : supabase.from("grupos").select("id, nombre").eq("coordinador_id", sesion.id).eq("activo", true).order("nombre"),
    supabase.from("categorias").select("id, nombre").order("nombre"),
    supabase.from("productos").select("id, nombre").eq("activo", true).order("nombre"),
    supabase.rpc("mi_tope_descuento"),
  ]);
  const mapaTopes = new Map((topes.data ?? []).map((t) => [t.rol_id, Number(t.tope_pct)]));
  const lista = (campanas.data ?? []) as unknown as Campana[];
  const misGrupos = new Set((grupos.data ?? []).map((g) => g.id));
  const vigente = (c: Campana) => c.activa && c.inicia <= hoy && c.termina >= hoy;

  return (
    <>
      <Encabezado
        titulo="Descuentos"
        descripcion="Topes por rol y campañas temporales. Por encima del tope, la orden queda pendiente de aprobación."
      />
      <div className="min-w-0 space-y-6">
        {global && (
          <Tarjeta
            titulo="Topes de descuento por rol"
            descripcion="Máximo que cada rol puede aplicar en una línea sin pedir aprobación. El administrador no tiene tope."
          >
            <FormularioTopes
              roles={(roles.data ?? []).map((r) => ({ id: r.id, nombre: r.nombre, tope: mapaTopes.get(r.id) ?? 0 }))}
            />
          </Tarjeta>
        )}

        <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
          <Tarjeta titulo="Campañas" descripcion="Mientras una campaña está vigente, los vendedores del grupo pueden aplicar ese descuento sin aprobación.">
            {lista.length === 0 ? (
              <Vacio>Aún no hay campañas.</Vacio>
            ) : (
              <Tabla>
                <thead>
                  <tr>
                    <Th>Campaña</Th>
                    <Th>Aplica a</Th>
                    <Th className="text-right">Desc.</Th>
                    <Th>Vigencia</Th>
                    <Th>Estado</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {lista.map((c) => (
                    <tr key={c.id}>
                      <Td>
                        <div className="font-medium text-texto">{c.nombre}</div>
                        <div className="text-xs text-texto-tenue">
                          {c.grupos?.nombre ?? "Toda la empresa"}
                          {c.creador && ` · ${c.creador.nombre_completo}`}
                        </div>
                      </Td>
                      <Td>{c.productos?.nombre ?? (c.categorias ? `Categoría ${c.categorias.nombre}` : "Todo el catálogo")}</Td>
                      <Td className="text-right font-semibold tabular-nums">
                        {Number(c.descuento_pct)}%
                        {c.desde_unidades > 1 && <span className="block whitespace-nowrap text-xs font-normal text-texto-tenue">desde {c.desde_unidades} u.</span>}
                      </Td>
                      <Td className="whitespace-nowrap text-texto-suave">
                        {fecha(c.inicia + "T12:00:00", false)} – {fecha(c.termina + "T12:00:00", false)}
                      </Td>
                      <Td>
                        {vigente(c) ? (
                          <Etiqueta tono="exito">Vigente</Etiqueta>
                        ) : !c.activa ? (
                          <Etiqueta>Pausada</Etiqueta>
                        ) : c.termina < hoy ? (
                          <Etiqueta>Finalizada</Etiqueta>
                        ) : (
                          <Etiqueta tono="info">Programada</Etiqueta>
                        )}
                      </Td>
                      <Td className="text-right">
                        {gestiona && (global || (c.grupo_id && misGrupos.has(c.grupo_id))) && c.termina >= hoy && (
                          <BotonCampana id={c.id} activa={c.activa} />
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Tabla>
            )}
          </Tarjeta>

          {gestiona && (
            <Tarjeta titulo="Nueva campaña">
              {!global && misGrupos.size === 0 ? (
                <Vacio>No coordinas ningún grupo activo.</Vacio>
              ) : (
                <FormularioCampana
                  grupos={grupos.data ?? []}
                  categorias={categorias.data ?? []}
                  productos={productos.data ?? []}
                  empresa={global}
                  tope={Number(tope.data ?? 0)}
                  hoy={hoy}
                />
              )}
            </Tarjeta>
          )}
        </div>
      </div>
    </>
  );
}
