// Carga datos FICTICIOS de demostración: empresa, grupos y una cuenta por rol.
// Uso: npm run sembrar-demo   (lee DEMO_CLAVE de .env.local; es la clave común de las cuentas demo)
// Se puede ejecutar varias veces: actualiza en lugar de duplicar.
import { asegurarUsuario, clienteAdmin, requerir } from "./comun.mjs";

const clave = requerir("DEMO_CLAVE");
const sb = clienteAdmin();

// 1. Empresa ficticia (repuestos de motos)
await sb
  .from("empresa")
  .update({
    nombre: "MotoPartes Andina",
    eslogan: "Repuestos que te mantienen en ruta",
    nit: "900.000.000-0",
    telefono: "(601) 000 0000",
    direccion: "Calle Ficticia # 00-00, Bogotá",
  })
  .eq("id", 1);

// 2. Coordinadores (primero, para asignarlos a los grupos)
const coordNorte = await asegurarUsuario(sb, { usuario: "demo.coordinador", nombre: "Camila Rojas (demo)", clave, rol: "coordinador" });
const coordSur = await asegurarUsuario(sb, { usuario: "demo.coordinador2", nombre: "Andrés Molina (demo)", clave, rol: "coordinador" });

// 3. Grupos
async function grupo(nombre, descripcion, coordinador_id, meta_mensual) {
  const { data, error } = await sb
    .from("grupos")
    .upsert({ nombre, descripcion, coordinador_id, meta_mensual, activo: true }, { onConflict: "nombre" })
    .select("id")
    .single();
  if (error) throw new Error(`Grupo ${nombre}: ${error.message}`);
  return data.id;
}
const norte = await grupo("Grupo Norte", "Ventas por redes sociales y página web", coordNorte, 25000000);
const sur = await grupo("Grupo Sur", "Ventas en punto físico y talleres aliados", coordSur, 18000000);

// 4. Vendedores, logística y un admin de demostración
const cuentas = [
  { usuario: "demo.admin", nombre: "Admin de pruebas (demo)", rol: "admin" },
  { usuario: "demo.vendedor", nombre: "Laura Gómez (demo)", rol: "vendedor", grupoId: norte },
  { usuario: "demo.vendedor2", nombre: "Julián Torres (demo)", rol: "vendedor", grupoId: norte },
  { usuario: "demo.vendedor3", nombre: "Sara Medina (demo)", rol: "vendedor", grupoId: sur },
  { usuario: "demo.logistica", nombre: "Diego Pardo (demo)", rol: "logistica" },
];
for (const c of cuentas) await asegurarUsuario(sb, { ...c, clave });

console.log("✔ Datos de demostración cargados.");
console.log("  Cuentas: demo.admin, demo.coordinador, demo.coordinador2, demo.vendedor, demo.vendedor2, demo.vendedor3, demo.logistica");
console.log("  Clave: la definida en DEMO_CLAVE (.env.local)");
