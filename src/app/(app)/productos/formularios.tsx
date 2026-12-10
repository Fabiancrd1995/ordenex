"use client";

import { useActionState, useState } from "react";
import { PackagePlus, Plus, Save } from "lucide-react";
import { Aviso, AreaTexto, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { ajustarInventario, crearCategoria, guardarProducto } from "./acciones";

type Producto = {
  id: string;
  sku: string;
  nombre: string;
  descripcion: string | null;
  categoria_id: string | null;
  tipo: string;
  precio: number;
  costo: number;
  stock_minimo: number;
  comision_pct: number;
  activo: boolean;
};

export function FormularioProducto({
  producto,
  categorias,
  puedeComision,
}: {
  producto?: Producto;
  categorias: { id: string; nombre: string }[];
  puedeComision: boolean;
}) {
  const [estado, accion, pendiente] = useActionState(guardarProducto, undefined);
  const [tipo, setTipo] = useState(producto?.tipo ?? "bien");
  const [precio, setPrecio] = useState(Number(producto?.precio ?? 0));
  const [costo, setCosto] = useState(Number(producto?.costo ?? 0));
  const margen = precio > 0 ? ((precio - costo) / precio) * 100 : 0;

  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="id" value={producto?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo etiqueta="Código / SKU">
          <Entrada name="sku" defaultValue={producto?.sku} required placeholder="ej. FRE-PAS-001" className="uppercase" />
        </Campo>
        <Campo etiqueta="Nombre" className="sm:col-span-2">
          <Entrada name="nombre" defaultValue={producto?.nombre} required />
        </Campo>
        <Campo etiqueta="Tipo">
          <Selector name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="bien">Bien (maneja inventario y envío)</option>
            <option value="servicio">Servicio (sin inventario)</option>
          </Selector>
        </Campo>
        <Campo etiqueta="Categoría">
          <Selector name="categoria_id" defaultValue={producto?.categoria_id ?? ""}>
            <option value="">Sin categoría</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Stock mínimo" ayuda="Alerta de reposición.">
          <Entrada name="stock_minimo" type="number" min={0} defaultValue={producto?.stock_minimo ?? 0} disabled={tipo === "servicio"} />
        </Campo>
        <Campo etiqueta="Precio de venta (COP)">
          <Entrada name="precio" type="number" min={0} step={100} value={precio} onChange={(e) => setPrecio(Number(e.target.value))} required />
        </Campo>
        <Campo etiqueta="Costo (COP)" ayuda={precio > 0 ? `Margen: ${margen.toFixed(1)}%` : undefined}>
          <Entrada name="costo" type="number" min={0} step={100} value={costo} onChange={(e) => setCosto(Number(e.target.value))} />
        </Campo>
        <Campo etiqueta="Comisión del vendedor (%)" ayuda={puedeComision ? "Se aplica sobre el valor vendido." : "Solo el administrador la define."}>
          <Entrada name="comision_pct" type="number" min={0} max={100} step={0.5} defaultValue={producto?.comision_pct ?? 0} disabled={!puedeComision} />
        </Campo>
        <Campo etiqueta="Descripción" className="sm:col-span-3">
          <AreaTexto name="descripcion" defaultValue={producto?.descripcion ?? ""} placeholder="Compatibilidad, referencia, marca…" />
        </Campo>
      </div>
      <label className="flex items-center gap-2 text-sm text-texto-suave">
        <input type="checkbox" name="activo" defaultChecked={producto?.activo ?? true} className="accent-primario" />
        Producto activo (disponible para la venta)
      </label>
      {!producto && tipo === "bien" && (
        <p className="text-xs text-texto-tenue">El producto se crea con stock 0. Luego registra la entrada de inventario.</p>
      )}
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente}>
        <Save className="h-4 w-4" /> {pendiente ? "Guardando…" : producto ? "Guardar cambios" : "Crear producto"}
      </Boton>
    </form>
  );
}

export function FormularioCategoria() {
  const [estado, accion, pendiente] = useActionState(crearCategoria, undefined);
  return (
    <form action={accion} className="space-y-2">
      <div className="flex gap-2">
        <Entrada name="nombre" placeholder="Nueva categoría" required />
        <Boton type="submit" variante="secundario" disabled={pendiente} aria-label="Crear categoría">
          <Plus className="h-4 w-4" />
        </Boton>
      </div>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {estado?.ok && <Aviso tono="exito">{estado.ok}</Aviso>}
    </form>
  );
}

export function FormularioInventario({ productoId, stock }: { productoId: string; stock: number }) {
  const [estado, accion, pendiente] = useActionState(ajustarInventario, undefined);
  const [tipo, setTipo] = useState("entrada");
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="producto_id" value={productoId} />
      <Campo etiqueta="Movimiento">
        <Selector name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="entrada">Entrada (compra, devolución de proveedor…)</option>
          <option value="salida">Salida (avería, uso interno…)</option>
          <option value="ajuste">Ajuste por conteo físico</option>
        </Selector>
      </Campo>
      <Campo etiqueta={tipo === "ajuste" ? "Stock real contado" : "Cantidad"} ayuda={`Stock actual: ${stock}`}>
        <Entrada name="cantidad" type="number" min={0} required />
      </Campo>
      <Campo etiqueta="Motivo">
        <Entrada name="motivo" required placeholder="ej. Factura proveedor 123" />
      </Campo>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {estado?.ok && <Aviso tono="exito">{estado.ok}</Aviso>}
      <Boton type="submit" variante="secundario" disabled={pendiente} className="w-full">
        <PackagePlus className="h-4 w-4" /> Registrar movimiento
      </Boton>
    </form>
  );
}
