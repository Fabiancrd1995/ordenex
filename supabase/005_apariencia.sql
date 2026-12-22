-- =====================================================================
-- Ordenex v1.2.0 · Apariencia de la empresa (tema de fondo y color de marca)
-- Ejecutar una vez en Supabase → SQL Editor. Se puede repetir sin riesgo.
-- Solo agrega dos columnas; no modifica los datos existentes.
--
-- Reversa:
--   alter table public.empresa drop column if exists tema, drop column if exists color_marca;
-- =====================================================================
begin;

alter table public.empresa add column if not exists tema text not null default 'azul-noche';
alter table public.empresa add column if not exists color_marca text; -- nulo = color propio del tema

alter table public.empresa drop constraint if exists empresa_tema_valido;
alter table public.empresa add constraint empresa_tema_valido
  check (tema in ('azul-noche', 'grafito', 'bosque', 'vino', 'amarillo', 'claro'));

alter table public.empresa drop constraint if exists empresa_color_valido;
alter table public.empresa add constraint empresa_color_valido
  check (color_marca is null or color_marca ~ '^#[0-9a-f]{6}$');

commit;

notify pgrst, 'reload schema';
