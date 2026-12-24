# Ordenex

Sistema web de **control de ventas** para empresas: prospectos, clientes, órdenes de venta con varios productos, logística de despacho, descuentos con aprobación, comisiones por producto y reportes/KPIs por grupo de ventas.

Proyecto de aula — *Ingeniería de Software III* (UNINCCA, 2026-3C). Todos los datos cargados son **ficticios** (empresa de ejemplo: repuestos de motos), pero el sistema es genérico y sirve para cualquier tipo de venta, de bienes o servicios.

## Roles

| Rol | Responsabilidad |
|---|---|
| **Administrador** | Acceso total. Crea usuarios, restablece contraseñas, define roles, permisos, grupos, topes de descuento, comisiones y la marca de la empresa. |
| **Coordinador de grupo** | Supervisa su grupo de vendedores: avances, métricas, KPIs, campañas de descuento e informes. Puede haber varios, cada uno con su grupo. |
| **Vendedor** | Atiende prospectos, completa los datos del cliente y registra órdenes de venta (una orden puede tener varios productos). Consulta sus ventas y comisiones. |
| **Logística / Almacén** | Recibe las órdenes confirmadas, alista, despacha (transportadora y guía) y marca la entrega. Controla el inventario. |

Los permisos son granulares (`modulo.accion`) y cada rol es un paquete de permisos; el administrador puede crear roles nuevos (p. ej. *Supervisor*) o dar permisos adicionales a una persona sin cambiar código. La seguridad se aplica **en la base de datos** con Row Level Security, no solo en la interfaz.

## Fases

- [x] **Fase 1** — Autenticación por usuario (sin correo), cambio obligatorio de clave temporal, usuarios, roles y permisos, grupos, configuración de la empresa (nombre, logo, eslogan) y auditoría.
- [x] **Fase 2** — Productos e inventario (movimientos y stock mínimo), prospectos con historial de seguimiento, ficha del cliente con historial de órdenes, órdenes de venta con varios productos, descuento con aprobación cuando supera el tope del rol, cancelación con devolución de inventario y comprobante imprimible con código QR de consulta pública.
- [x] **Fase 3** — Logística (alistar, despachar con transportadora y guía, entregar), topes de descuento por rol y campañas por grupo, comisiones causadas al entregar con liquidación, panel de KPIs (ventas, ticket, conversión, metas, tiempos de entrega) y reportes exportables a CSV.
- [x] **Fase 4** — Pipeline CI/CD con GitHub Actions, versión `v1.0.0` y documentación de entrega y despliegue.

## Entrega y despliegue

| Ambiente | Dónde | Cómo llega el código |
|---|---|---|
| Desarrollo | `npm run dev` en el equipo del desarrollador | Rama de trabajo `feature/…` o `fix/…` |
| Pruebas | Vista previa de Vercel de cada pull request | Automático al abrir o actualizar el PR |
| Producción | https://ordenex-three.vercel.app | Merge a `main` con el pipeline en verde |

El pipeline (`.github/workflows/ci.yml`) corre en cada push y pull request: obtención (`npm ci`), construcción (`next build`), validación (ESLint, TypeScript, `npm audit`, Gitleaks) y empaquetado (`ordenex-<versión>-<commit>.tgz` con SHA-256). Al crear una etiqueta `vX.Y.Z` en `main`, `release.yml` valida de nuevo y publica el Release. Los cambios se registran en [`CHANGELOG.md`](CHANGELOG.md).

Documentación completa: [`docs/propuesta-entrega-despliegue.pdf`](docs/propuesta-entrega-despliegue.pdf) · Diagrama editable: [`docs/diagrama-pipeline.drawio`](https://app.diagrams.net/#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FFabiancrd1995%2Fordenex%2Fmain%2Fdocs%2Fdiagrama-pipeline.drawio)

## Tecnologías

Next.js 16 (App Router, Server Actions) · React 19 · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage, RLS) · Zod · Vercel · GitHub.

## Puesta en marcha (desarrollo)

Requisitos: Node.js 22 o superior y un proyecto de Supabase.

1. Instalar dependencias: `npm install`
2. Copiar `.env.example` a `.env.local` y completar la URL y las claves del proyecto Supabase, `ADMIN_CLAVE` y `DEMO_CLAVE`.
3. En Supabase → **SQL Editor**, ejecutar en orden: `supabase/schema.sql`, `supabase/002_comercial.sql`, `supabase/003_ajuste_rls.sql`, `supabase/004_fase3.sql`, `supabase/005_apariencia.sql`, `supabase/006_busqueda_notificaciones.sql`, `supabase/007_devoluciones.sql` y `supabase/008_cambios.sql`.
4. En Supabase → **Authentication → Sign In / Providers**, desactivar *Allow new users to sign up* (solo el administrador crea cuentas).
5. Crear el administrador: `npm run crear-admin`
6. (Opcional) Cargar datos de demostración: `npm run sembrar-demo` y luego `npm run sembrar-comercial`
7. Iniciar: `npm run dev` y abrir http://localhost:3000

## Scripts

| Comando | Uso |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compilación de producción |
| `npm run lint` | Revisión de estilo y errores (ESLint) |
| `npm run typecheck` | Verificación de tipos (TypeScript) |
| `npm run crear-admin` | Crea o restablece la cuenta del administrador |
| `npm run sembrar-demo` | Carga empresa, grupos y cuentas demo ficticias |
| `npm run sembrar-comercial` | Carga catálogo de repuestos, prospectos, clientes y órdenes ficticias |

## Seguridad

- Las claves de Supabase viven solo en `.env.local` (local) y en las variables de entorno de Vercel (producción); nunca en el repositorio.
- La clave secreta solo se usa en el servidor para administrar cuentas, después de validar permisos.
- Las reglas de negocio críticas (precios, topes de descuento, stock, totales) se ejecutan en funciones transaccionales de PostgreSQL: el navegador no puede alterar un precio ni el inventario.
- Contraseñas temporales generadas por el sistema, cambio obligatorio en el primer ingreso, cuentas desactivables y registro de auditoría de las acciones sensibles.
