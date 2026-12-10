// Datos comerciales FICTICIOS: catálogo de repuestos de motos, prospectos, clientes y órdenes.
// Uso: npm run sembrar-comercial   (después de sembrar-demo). Es idempotente.
import { createClient } from "@supabase/supabase-js";
import { DOMINIO_INTERNO, clienteAdmin, requerir } from "./comun.mjs";

const sb = clienteAdmin();
const clave = requerir("DEMO_CLAVE");

// 1. Categorías
const CATEGORIAS = ["Frenos", "Transmisión", "Motor", "Llantas", "Lubricantes", "Eléctricos", "Accesorios", "Servicios"];
await sb.from("categorias").upsert(CATEGORIAS.map((nombre) => ({ nombre })), { onConflict: "nombre", ignoreDuplicates: true });
const { data: cats } = await sb.from("categorias").select("id, nombre");
const cat = Object.fromEntries(cats.map((c) => [c.nombre, c.id]));

// 2. Productos [sku, nombre, categoría, tipo, precio, costo, stock, mínimo, comisión %]
const P = [
  ["FRE-PAS-001", "Pastillas de freno delanteras Pulsar 200", "Frenos", "bien", 48000, 26000, 35, 10, 5],
  ["FRE-PAS-002", "Pastillas de freno traseras NKD 125", "Frenos", "bien", 32000, 16000, 40, 10, 5],
  ["FRE-DIS-001", "Disco de freno delantero FZ 2.0", "Frenos", "bien", 165000, 98000, 8, 3, 4],
  ["FRE-LIQ-001", "Líquido de frenos DOT 4 (250 ml)", "Frenos", "bien", 18000, 9000, 60, 15, 3],
  ["TRA-KIT-001", "Kit de arrastre Pulsar 200 NS", "Transmisión", "bien", 189000, 118000, 12, 4, 6],
  ["TRA-KIT-002", "Kit de arrastre Boxer CT 100", "Transmisión", "bien", 135000, 82000, 15, 5, 6],
  ["TRA-CLU-001", "Kit de clutch AKT 125", "Transmisión", "bien", 98000, 55000, 3, 4, 5],
  ["MOT-FIL-001", "Filtro de aceite universal", "Motor", "bien", 15000, 7000, 80, 20, 3],
  ["MOT-FIL-002", "Filtro de aire FZ 2.0", "Motor", "bien", 38000, 19000, 22, 8, 4],
  ["MOT-BUJ-001", "Bujía NGK CR7HSA", "Motor", "bien", 14000, 7500, 100, 25, 3],
  ["LLA-DEL-001", "Llanta delantera 90/90-17", "Llantas", "bien", 175000, 112000, 10, 4, 4],
  ["LLA-TRA-001", "Llanta trasera 110/80-17", "Llantas", "bien", 215000, 140000, 9, 4, 4],
  ["LLA-NEU-001", "Neumático (tubo) rin 17", "Llantas", "bien", 28000, 14000, 30, 10, 3],
  ["LUB-ACE-001", "Aceite 20W-50 4T mineral (1 L)", "Lubricantes", "bien", 28000, 16500, 120, 30, 3],
  ["LUB-ACE-002", "Aceite 10W-40 4T sintético (1 L)", "Lubricantes", "bien", 52000, 31000, 45, 15, 4],
  ["LUB-CAD-001", "Lubricante de cadena en spray", "Lubricantes", "bien", 26000, 13000, 2, 6, 4],
  ["ELE-BAT-001", "Batería 12V 7Ah sellada", "Eléctricos", "bien", 145000, 92000, 7, 3, 5],
  ["ELE-BOM-001", "Bombillo LED farola H4", "Eléctricos", "bien", 45000, 21000, 25, 8, 5],
  ["ACC-CAS-001", "Casco integral certificado talla M", "Accesorios", "bien", 260000, 170000, 6, 2, 7],
  ["ACC-GUA-001", "Guantes de protección (par)", "Accesorios", "bien", 65000, 34000, 18, 5, 7],
  ["SER-INS-001", "Instalación de kit de arrastre", "Servicios", "servicio", 35000, 0, 0, 0, 10],
  ["SER-MAN-001", "Mantenimiento preventivo básico", "Servicios", "servicio", 85000, 0, 0, 0, 10],
  ["SER-CAM-001", "Cambio de aceite y filtro (mano de obra)", "Servicios", "servicio", 20000, 0, 0, 0, 10],
];
const filas = P.map(([sku, nombre, c, tipo, precio, costo, stock, stock_minimo, comision_pct]) => ({
  sku, nombre, categoria_id: cat[c], tipo, precio, costo, stock, stock_minimo, comision_pct,
}));
const { data: insertados, error: eProd } = await sb.from("productos").upsert(filas, { onConflict: "sku", ignoreDuplicates: true }).select("id, stock");
if (eProd) throw eProd;
// Movimiento de entrada inicial para los productos recién creados
const entradas = (insertados ?? []).filter((p) => p.stock > 0).map((p) => ({
  producto_id: p.id, tipo: "entrada", cantidad: p.stock, stock_final: p.stock, motivo: "Inventario inicial (datos demo)",
}));
if (entradas.length) await sb.from("movimientos_inventario").insert(entradas);
const { data: prods } = await sb.from("productos").select("id, sku");
const id = Object.fromEntries(prods.map((p) => [p.sku, p.id]));
console.log(`✔ Catálogo: ${prods.length} productos (${entradas.length} nuevos con stock).`);

// 3. Prospectos, clientes y órdenes (solo si aún no hay órdenes)
const { count } = await sb.from("ordenes").select("id", { count: "exact", head: true });
if (count) {
  console.log("• Ya existen órdenes: no se crean prospectos ni órdenes demo.");
  process.exit(0);
}

async function sesion(usuario) {
  const c = createClient(requerir("NEXT_PUBLIC_SUPABASE_URL"), requerir("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await c.auth.signInWithPassword({ email: `${usuario}@${DOMINIO_INTERNO}`, password: clave });
  if (error) throw new Error(`${usuario}: ${error.message}`);
  return { c, uid: data.user.id };
}

async function flujo(usuario, { prospecto, actividades = [], cliente, items, estado }) {
  const { c, uid } = await sesion(usuario);
  const { data: p, error: e1 } = await c.from("prospectos").insert({ ...prospecto, vendedor_id: uid }).select("id").single();
  if (e1) throw new Error("prospecto: " + e1.message);
  await c.from("prospecto_actividades").insert([
    { prospecto_id: p.id, tipo: "nota", descripcion: "Prospecto registrado.", usuario_id: uid },
    ...actividades.map((a) => ({ prospecto_id: p.id, usuario_id: uid, ...a })),
  ]);
  if (estado) await c.from("prospectos").update(estado).eq("id", p.id);
  if (!cliente) return;
  const { data: cl, error: e2 } = await c.from("clientes").insert({ ...cliente, vendedor_id: uid }).select("id").single();
  if (e2) throw new Error("cliente: " + e2.message);
  await c.from("prospectos").update({ cliente_id: cl.id }).eq("id", p.id);
  if (!items) return;
  const { error: e3 } = await c.rpc("crear_orden", {
    p_cliente: cl.id,
    p_prospecto: p.id,
    p_items: items.map(([sku, cantidad, descuento_pct = 0]) => ({ producto_id: id[sku], cantidad, descuento_pct })),
    p_notas: null,
    p_direccion: null,
    p_ciudad: null,
  });
  if (e3) throw new Error("orden: " + e3.message);
}

await flujo("demo.vendedor", {
  prospecto: { nombre: "Mateo Rincón (ficticio)", telefono: "300 000 0001", ciudad: "Bogotá", origen: "otra_pagina", producto_interes_id: id["TRA-KIT-001"], interes: "Vio el kit de arrastre en Marketplace para su Pulsar 200 NS." },
  actividades: [{ tipo: "whatsapp", descripcion: "Se envió precio e imágenes del kit. Pregunta si incluye instalación." }],
  cliente: { tipo_documento: "CC", documento: "1000000001", nombre: "Mateo Rincón (ficticio)", telefono: "300 000 0001", ciudad: "Bogotá", direccion: "Cra 00 # 00-01" },
  items: [["TRA-KIT-001", 1], ["SER-INS-001", 1], ["LUB-CAD-001", 1]],
});
await flujo("demo.vendedor", {
  prospecto: { nombre: "Valentina Ortiz (ficticia)", telefono: "300 000 0002", ciudad: "Chía", origen: "redes", producto_interes_id: id["ACC-CAS-001"], interes: "Preguntó por casco certificado talla M en Instagram." },
  actividades: [{ tipo: "llamada", descripcion: "Quiere casco + guantes si le hacemos descuento." }],
  cliente: { tipo_documento: "CC", documento: "1000000002", nombre: "Valentina Ortiz (ficticia)", telefono: "300 000 0002", ciudad: "Chía", direccion: "Calle 00 # 00-02" },
  items: [["ACC-CAS-001", 1, 15], ["ACC-GUA-001", 1, 15]], // supera el tope del vendedor (10%) → pendiente de aprobación
});
await flujo("demo.vendedor2", {
  prospecto: { nombre: "Taller MotoExpress (ficticio)", telefono: "300 000 0003", ciudad: "Bogotá", origen: "referido", producto_interes_id: id["LUB-ACE-001"], interes: "Taller aliado: compra aceite y filtros por volumen." },
  actividades: [{ tipo: "visita", descripcion: "Visita al taller, pedido mensual de lubricantes." }],
  cliente: { tipo_documento: "NIT", documento: "900000003", nombre: "Taller MotoExpress (ficticio)", telefono: "300 000 0003", ciudad: "Bogotá", direccion: "Av. Ficticia # 00-03" },
  items: [["LUB-ACE-001", 24, 5], ["MOT-FIL-001", 24, 5], ["MOT-BUJ-001", 12]],
});
await flujo("demo.vendedor3", {
  prospecto: { nombre: "Camilo Pérez (ficticio)", telefono: "300 000 0004", ciudad: "Soacha", origen: "punto_fisico", producto_interes_id: id["LLA-TRA-001"], interes: "Llegó al punto preguntando por llanta trasera." },
  cliente: { tipo_documento: "CC", documento: "1000000004", nombre: "Camilo Pérez (ficticio)", telefono: "300 000 0004", ciudad: "Soacha", direccion: "Calle 00 Sur # 00-04" },
  items: [["LLA-TRA-001", 1], ["LLA-NEU-001", 1]],
});
await flujo("demo.vendedor", {
  prospecto: { nombre: "Daniela Suárez (ficticia)", telefono: "300 000 0005", ciudad: "Bogotá", origen: "pagina_web", producto_interes_id: id["ELE-BAT-001"], interes: "Dejó sus datos en la página: batería para Boxer." },
  actividades: [{ tipo: "llamada", descripcion: "No contestó. Volver a llamar mañana." }],
  estado: { estado: "contactado" },
});
await flujo("demo.vendedor2", {
  prospecto: { nombre: "Jorge Ramírez (ficticio)", telefono: "300 000 0006", ciudad: "Funza", origen: "redes", producto_interes_id: id["TRA-CLU-001"], interes: "Kit de clutch AKT 125." },
  actividades: [{ tipo: "whatsapp", descripcion: "Le pareció caro, compró en otro almacén." }],
  estado: { estado: "perdido", motivo_perdida: "Precio: compró en otro almacén" },
});
await flujo("demo.vendedor3", {
  prospecto: { nombre: "Andrea Castillo (ficticia)", telefono: "300 000 0007", ciudad: "Bogotá", origen: "llamada", producto_interes_id: id["SER-MAN-001"], interes: "Mantenimiento preventivo para su moto antes de viajar." },
  estado: { estado: "en_negociacion" },
});
console.log("✔ Prospectos, clientes y órdenes demo creados.");
