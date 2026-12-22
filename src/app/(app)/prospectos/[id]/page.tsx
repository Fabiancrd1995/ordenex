import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardPlus, Mail, MapPin, Phone } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { vendedoresAsignables } from "@/lib/comercial";
import { ESTADOS_PROSPECTO, ORIGENES, TIPOS_ACTIVIDAD, fecha } from "@/lib/formato";
import { Boton, Encabezado, Etiqueta, Tarjeta } from "@/components/ui";
import { LineaTiempo } from "@/components/linea-tiempo";
import {
  FormularioActividad,
  FormularioAsignar,
  FormularioConvertir,
  FormularioEditarProspecto,
  FormularioEstado,
} from "../formularios";

export const metadata: Metadata = { title: "Prospecto" };

export default async function DetalleProspecto({ params }: PageProps<"/prospectos/[id]">) {
  const { id } = await params;
  const sesion = await exigirPermiso("prospectos.ver_propios", "prospectos.ver_grupo", "prospectos.ver_todos");
  const supabase = await crearClienteServidor();

  const { data: p } = await supabase
    .from("prospectos")
    .select(
      "id, nombre, telefono, correo, ciudad, origen, producto_interes_id, interes, estado, motivo_perdida, vendedor_id, cliente_id, creado_en, productos(nombre, precio), vendedor:perfiles!prospectos_vendedor_id_fkey(nombre_completo), clientes(id, nombre)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();

  const puedeAsignar = tiene(sesion, "prospectos.asignar");
  const esMio = p.vendedor_id === sesion.id;
  const puedeEditar = esMio || puedeAsignar;
  const cerrado = p.estado === "ganado";

  const [{ data: actividades }, { data: productos }, vendedores] = await Promise.all([
    supabase
      .from("prospecto_actividades")
      .select("id, tipo, descripcion, creado_en, perfiles(nombre_completo)")
      .eq("prospecto_id", id)
      .order("creado_en", { ascending: false }),
    supabase.from("productos").select("id, nombre").eq("activo", true).order("nombre"),
    puedeAsignar ? vendedoresAsignables(sesion) : Promise.resolve([]),
  ]);
  const cliente = p.clientes as unknown as { id: string; nombre: string } | null;
  const vendedor = (p.vendedor as unknown as { nombre_completo: string } | null)?.nombre_completo;
  const producto = p.productos as unknown as { nombre: string; precio: number } | null;

  return (
    <>
      <Link href="/prospectos" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Prospectos
      </Link>
      <Encabezado
        titulo={p.nombre}
        descripcion={`${ORIGENES[p.origen]} · registrado ${fecha(p.creado_en)} · ${vendedor ? "a cargo de " + vendedor : "sin asignar"}`}
        acciones={
          <Etiqueta tono={ESTADOS_PROSPECTO[p.estado]?.tono}>{ESTADOS_PROSPECTO[p.estado]?.texto}</Etiqueta>
        }
      />

      <div className="mb-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-texto-suave">
        {p.telefono && (
          <a href={`https://wa.me/57${p.telefono.replace(/\D/g, "").slice(-10)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-texto">
            <Phone className="h-4 w-4" /> {p.telefono}
          </a>
        )}
        {p.correo && (
          <a href={`mailto:${p.correo}`} className="inline-flex items-center gap-1.5 hover:text-texto">
            <Mail className="h-4 w-4" /> {p.correo}
          </a>
        )}
        {p.ciudad && (
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-4 w-4" /> {p.ciudad}
          </span>
        )}
        {producto && <span>Interesado en: <span className="text-texto">{producto.nombre}</span></span>}
      </div>

      {p.estado === "perdido" && p.motivo_perdida && (
        <p className="mb-6 rounded-lg border border-peligro/30 bg-peligro/10 px-4 py-2.5 text-sm text-peligro">
          Perdido: {p.motivo_perdida}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tarjeta titulo="Historial de seguimiento" descripcion="Cada contacto, cambio de estado y orden queda registrado.">
            {puedeEditar && !cerrado && (
              <div className="mb-6">
                <FormularioActividad prospectoId={p.id} />
              </div>
            )}
            <LineaTiempo
              eventos={(actividades ?? []).map((a) => ({
                id: String(a.id),
                titulo: TIPOS_ACTIVIDAD[a.tipo] ?? a.tipo,
                texto: a.descripcion,
                fecha: a.creado_en,
                autor: (a.perfiles as unknown as { nombre_completo: string } | null)?.nombre_completo,
                tono: a.tipo === "orden" ? "exito" : a.tipo === "estado" ? "violeta" : a.tipo === "asignacion" ? "alerta" : "primario",
              }))}
            />
          </Tarjeta>
          <Tarjeta titulo="Datos del prospecto">
            <FormularioEditarProspecto
              p={{ ...p, producto_interes_id: p.producto_interes_id }}
              productos={productos ?? []}
              bloqueado={!puedeEditar}
            />
          </Tarjeta>
        </div>

        <div className="min-w-0 space-y-6">
          {cliente ? (
            <Tarjeta titulo="Cliente">
              <p className="text-sm">
                Registrado como cliente:{" "}
                <Link href={`/clientes/${cliente.id}`} className="font-medium text-primario-claro hover:underline">
                  {cliente.nombre}
                </Link>
              </p>
              {tiene(sesion, "ordenes.crear") && (
                <Link href={`/ordenes/nueva?cliente=${cliente.id}&prospecto=${p.id}`} className="mt-4 block">
                  <Boton className="w-full">
                    <ClipboardPlus className="h-4 w-4" /> Crear orden de venta
                  </Boton>
                </Link>
              )}
            </Tarjeta>
          ) : (
            puedeEditar &&
            tiene(sesion, "clientes.gestionar") &&
            p.estado !== "perdido" && (
              <Tarjeta titulo="¿Compró?" descripcion="Completa sus datos para registrarlo como cliente y crear la orden.">
                <FormularioConvertir p={p} />
              </Tarjeta>
            )
          )}
          {puedeEditar && !cerrado && (
            <Tarjeta titulo="Estado">
              <FormularioEstado id={p.id} actual={p.estado} />
            </Tarjeta>
          )}
          {puedeAsignar && !cerrado && (
            <Tarjeta titulo="Vendedor a cargo">
              <FormularioAsignar id={p.id} vendedores={vendedores} actual={p.vendedor_id} />
            </Tarjeta>
          )}
        </div>
      </div>
    </>
  );
}
