// Crea (o restablece) la cuenta del administrador principal.
// Uso: npm run crear-admin   (lee ADMIN_USUARIO, ADMIN_NOMBRE y ADMIN_CLAVE de .env.local)
import { asegurarUsuario, clienteAdmin, requerir } from "./comun.mjs";

const usuario = (process.env.ADMIN_USUARIO || "admin").toLowerCase();
const nombre = process.env.ADMIN_NOMBRE || "Administrador General";
const clave = requerir("ADMIN_CLAVE");

if (clave.length < 8) {
  console.error("✖ ADMIN_CLAVE debe tener al menos 8 caracteres.");
  process.exit(1);
}

const sb = clienteAdmin();
const id = await asegurarUsuario(sb, { usuario, nombre, clave, rol: "admin" });
console.log(`✔ Administrador listo: usuario «${usuario}» (id ${id}).`);
