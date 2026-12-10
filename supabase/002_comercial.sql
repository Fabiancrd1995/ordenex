-- =====================================================================
-- ORDENEX · Migración 002 · Fase 2 (catálogo, inventario, prospectos,
-- clientes y órdenes de venta). Requiere haber ejecutado schema.sql.
-- Idempotente: se puede volver a ejecutar sin perder datos.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Catálogo
-- ---------------------------------------------------------------------
create table if not exists public.categorias (
  id         uuid primary key default gen_random_uuid(),
  nombre     text unique not null,
  activo     boolean not null default true,
  creado_en  timestamptz not null default now()
);

create table if not exists public.productos (
  id              uuid primary key default gen_random_uuid(),
  sku             text unique not null,
  nombre          text not null,
  descripcion     text,
  categoria_id    uuid references public.categorias(id) on delete set null,
  tipo            text not null default 'bien' check (tipo in ('bien','servicio')),
  precio          numeric(14,2) not null default 0 check (precio >= 0),
  costo           numeric(14,2) not null default 0 check (costo >= 0),
  stock           int not null default 0,
  stock_minimo    int not null default 0 check (stock_minimo >= 0),
  comision_pct    numeric(5,2) not null default 0 check (comision_pct between 0 and 100),
  activo          boolean not null default true,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  check (tipo = 'bien' or stock = 0),
  check (stock >= 0)
);

create table if not exists public.movimientos_inventario (
  id           bigint generated always as identity primary key,
  producto_id  uuid not null references public.productos(id) on delete cascade,
  tipo         text not null check (tipo in ('entrada','salida','ajuste','venta','devolucion')),
  cantidad     int not null,            -- con signo: + entra, − sale
  stock_final  int not null,
  motivo       text,
  orden_id     uuid,
  usuario_id   uuid references public.perfiles(id) on delete set null,
  creado_en    timestamptz not null default now()
);
create index if not exists movimientos_producto_idx on public.movimientos_inventario (producto_id, creado_en desc);

-- Tope de descuento por rol (lo define el administrador)
create table if not exists public.topes_descuento (
  rol_id    uuid primary key references public.roles(id) on delete cascade,
  tope_pct  numeric(5,2) not null default 0 check (tope_pct between 0 and 100)
);

-- ---------------------------------------------------------------------
-- Clientes y prospectos
-- ---------------------------------------------------------------------
create table if not exists public.clientes (
  id              uuid primary key default gen_random_uuid(),
  tipo_documento  text not null default 'CC' check (tipo_documento in ('CC','NIT','CE','PAS','TI')),
  documento       text,
  nombre          text not null,
  telefono        text,
  correo          text,
  ciudad          text,
  direccion       text,
  notas           text,
  vendedor_id     uuid references public.perfiles(id) on delete set null,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);
create unique index if not exists clientes_documento_uq on public.clientes (tipo_documento, documento) where documento is not null;

create table if not exists public.prospectos (
  id                   uuid primary key default gen_random_uuid(),
  nombre               text not null,
  telefono             text,
  correo               text,
  ciudad               text,
  origen               text not null default 'otro'
                       check (origen in ('redes','pagina_web','otra_pagina','referido','punto_fisico','llamada','otro')),
  producto_interes_id  uuid references public.productos(id) on delete set null,
  interes              text,
  estado               text not null default 'nuevo'
                       check (estado in ('nuevo','contactado','en_negociacion','ganado','perdido')),
  motivo_perdida       text,
  vendedor_id          uuid references public.perfiles(id) on delete set null,
  cliente_id           uuid references public.clientes(id) on delete set null,
  creado_por           uuid references public.perfiles(id) on delete set null default auth.uid(),
  creado_en            timestamptz not null default now(),
  actualizado_en       timestamptz not null default now()
);
create index if not exists prospectos_vendedor_idx on public.prospectos (vendedor_id, estado);

create table if not exists public.prospecto_actividades (
  id            bigint generated always as identity primary key,
  prospecto_id  uuid not null references public.prospectos(id) on delete cascade,
  tipo          text not null check (tipo in ('nota','llamada','whatsapp','correo','visita','estado','asignacion','orden')),
  descripcion   text not null,
  usuario_id    uuid references public.perfiles(id) on delete set null default auth.uid(),
  creado_en     timestamptz not null default now()
);
create index if not exists actividades_prospecto_idx on public.prospecto_actividades (prospecto_id, creado_en desc);

-- ---------------------------------------------------------------------
-- Órdenes de venta
-- ---------------------------------------------------------------------
create table if not exists public.ordenes (
  id                  uuid primary key default gen_random_uuid(),
  numero              bigint generated always as identity unique,
  cliente_id          uuid not null references public.clientes(id),
  prospecto_id        uuid references public.prospectos(id) on delete set null,
  vendedor_id         uuid references public.perfiles(id) on delete set null,
  grupo_id            uuid references public.grupos(id) on delete set null,
  estado              text not null default 'confirmada'
                      check (estado in ('pendiente_aprobacion','rechazada','confirmada','en_preparacion','despachada','entregada','cancelada')),
  subtotal            numeric(14,2) not null default 0,
  descuento_total     numeric(14,2) not null default 0,
  total               numeric(14,2) not null default 0,
  notas               text,
  direccion_envio     text,
  ciudad_envio        text,
  transportadora      text,
  guia                text,
  requiere_envio      boolean not null default true,
  aprobada_por        uuid references public.perfiles(id) on delete set null,
  motivo_estado       text,
  creado_en           timestamptz not null default now(),
  confirmada_en       timestamptz,
  despachada_en       timestamptz,
  entregada_en        timestamptz,
  cancelada_en        timestamptz,
  actualizado_en      timestamptz not null default now()
);
create index if not exists ordenes_vendedor_idx on public.ordenes (vendedor_id, creado_en desc);
create index if not exists ordenes_estado_idx on public.ordenes (estado);
create index if not exists ordenes_cliente_idx on public.ordenes (cliente_id);

create table if not exists public.orden_items (
  id               bigint generated always as identity primary key,
  orden_id         uuid not null references public.ordenes(id) on delete cascade,
  producto_id      uuid not null references public.productos(id),
  descripcion      text not null,
  tipo             text not null,
  cantidad         int not null check (cantidad > 0),
  precio_unitario  numeric(14,2) not null,
  descuento_pct    numeric(5,2) not null default 0 check (descuento_pct between 0 and 100),
  total            numeric(14,2) not null,
  comision_pct     numeric(5,2) not null default 0
);
create index if not exists orden_items_orden_idx on public.orden_items (orden_id);

do $$ begin
  alter table public.movimientos_inventario
    add constraint movimientos_orden_fk foreign key (orden_id) references public.ordenes(id) on delete set null;
exception when duplicate_object then null; end $$;

-- actualizado_en
do $$ declare t text; begin
  foreach t in array array['productos','clientes','prospectos','ordenes'] loop
    execute format('drop trigger if exists %1$s_actualizado on public.%1$s', t);
    execute format('create trigger %1$s_actualizado before update on public.%1$s for each row execute function public.tocar_actualizado()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Alcance: ¿el usuario actual puede ver lo que pertenece al vendedor v?
--   propio → es suyo · grupo → v está en un grupo que él coordina · todos
-- ---------------------------------------------------------------------
create or replace function public.en_alcance(v uuid, p_propio text, p_grupo text, p_todos text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.tiene_permiso(p_todos)
      or (v = auth.uid() and public.tiene_permiso(p_propio))
      or (public.tiene_permiso(p_grupo) and exists (
            select 1 from perfiles p
             where p.id = v and p.grupo_id in (select public.mis_grupos_coordinados())));
$$;

create or replace function public.orden_visible(p_orden uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from ordenes o where o.id = p_orden and (
      public.en_alcance(o.vendedor_id, 'ordenes.ver_propias', 'ordenes.ver_grupo', 'ordenes.ver_todas')
      or (public.tiene_permiso('logistica.ver') and o.estado in ('confirmada','en_preparacion','despachada','entregada'))
    ));
$$;

create or replace function public.cliente_visible(p_cliente uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clientes c where c.id = p_cliente and public.tiene_permiso('clientes.ver') and (
      public.en_alcance(c.vendedor_id, 'ordenes.ver_propias', 'ordenes.ver_grupo', 'ordenes.ver_todas')
      or public.tiene_permiso('prospectos.ver_todos')
      or exists (select 1 from ordenes o where o.cliente_id = c.id and o.vendedor_id = auth.uid())
    ))
    or exists (select 1 from ordenes o where o.cliente_id = p_cliente and public.tiene_permiso('logistica.ver')
               and o.estado in ('confirmada','en_preparacion','despachada','entregada'));
$$;

create or replace function public.prospecto_visible(p_prospecto uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from prospectos x where x.id = p_prospecto and (
      public.en_alcance(x.vendedor_id, 'prospectos.ver_propios', 'prospectos.ver_grupo', 'prospectos.ver_todos')
      or (x.vendedor_id is null and public.tiene_permiso('prospectos.asignar'))
      or x.creado_por = auth.uid()
    ));
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.categorias             enable row level security;
alter table public.productos              enable row level security;
alter table public.movimientos_inventario enable row level security;
alter table public.topes_descuento        enable row level security;
alter table public.clientes               enable row level security;
alter table public.prospectos             enable row level security;
alter table public.prospecto_actividades  enable row level security;
alter table public.ordenes                enable row level security;
alter table public.orden_items            enable row level security;

drop policy if exists categorias_leer on public.categorias;
create policy categorias_leer on public.categorias for select to authenticated using (public.tiene_permiso('productos.ver'));
drop policy if exists categorias_escribir on public.categorias;
create policy categorias_escribir on public.categorias for all to authenticated
  using (public.tiene_permiso('productos.gestionar')) with check (public.tiene_permiso('productos.gestionar'));

drop policy if exists productos_leer on public.productos;
create policy productos_leer on public.productos for select to authenticated using (public.tiene_permiso('productos.ver'));
drop policy if exists productos_insertar on public.productos;
create policy productos_insertar on public.productos for insert to authenticated
  with check (public.tiene_permiso('productos.gestionar') and stock = 0);
drop policy if exists productos_editar on public.productos;
create policy productos_editar on public.productos for update to authenticated
  using (public.tiene_permiso('productos.gestionar')) with check (public.tiene_permiso('productos.gestionar'));

-- El stock solo cambia mediante las funciones (ajuste, venta, cancelación)
create or replace function public.proteger_stock()
returns trigger language plpgsql as $$
begin
  if new.stock is distinct from old.stock and coalesce(current_setting('ordenex.stock', true), '') <> 'ok' then
    raise exception 'El stock solo se modifica con movimientos de inventario';
  end if;
  return new;
end $$;
drop trigger if exists productos_proteger_stock on public.productos;
create trigger productos_proteger_stock before update on public.productos
  for each row execute function public.proteger_stock();

drop policy if exists movimientos_leer on public.movimientos_inventario;
create policy movimientos_leer on public.movimientos_inventario for select to authenticated using (public.tiene_permiso('inventario.ver'));

drop policy if exists topes_leer on public.topes_descuento;
create policy topes_leer on public.topes_descuento for select to authenticated using (true);
drop policy if exists topes_escribir on public.topes_descuento;
create policy topes_escribir on public.topes_descuento for all to authenticated
  using (public.tiene_permiso('descuentos.configurar_topes')) with check (public.tiene_permiso('descuentos.configurar_topes'));

drop policy if exists clientes_leer on public.clientes;
create policy clientes_leer on public.clientes for select to authenticated using (public.cliente_visible(id));
drop policy if exists clientes_insertar on public.clientes;
create policy clientes_insertar on public.clientes for insert to authenticated with check (
  public.tiene_permiso('clientes.gestionar')
  and (vendedor_id = auth.uid() or public.tiene_permiso('prospectos.asignar') or public.tiene_permiso('ordenes.ver_todas')));
drop policy if exists clientes_editar on public.clientes;
create policy clientes_editar on public.clientes for update to authenticated
  using (public.tiene_permiso('clientes.gestionar') and public.cliente_visible(id))
  with check (public.tiene_permiso('clientes.gestionar'));

drop policy if exists prospectos_leer on public.prospectos;
create policy prospectos_leer on public.prospectos for select to authenticated using (public.prospecto_visible(id));
drop policy if exists prospectos_insertar on public.prospectos;
create policy prospectos_insertar on public.prospectos for insert to authenticated with check (
  public.tiene_permiso('prospectos.crear')
  and (vendedor_id = auth.uid() or public.tiene_permiso('prospectos.asignar')));
drop policy if exists prospectos_editar on public.prospectos;
create policy prospectos_editar on public.prospectos for update to authenticated
  using (public.prospecto_visible(id) and (vendedor_id = auth.uid() or public.tiene_permiso('prospectos.asignar')))
  with check (vendedor_id = auth.uid() or public.tiene_permiso('prospectos.asignar'));

drop policy if exists actividades_leer on public.prospecto_actividades;
create policy actividades_leer on public.prospecto_actividades for select to authenticated using (public.prospecto_visible(prospecto_id));
drop policy if exists actividades_insertar on public.prospecto_actividades;
create policy actividades_insertar on public.prospecto_actividades for insert to authenticated
  with check (usuario_id = auth.uid() and public.prospecto_visible(prospecto_id));

-- Órdenes: lectura por alcance; escritura SOLO mediante funciones
drop policy if exists ordenes_leer on public.ordenes;
create policy ordenes_leer on public.ordenes for select to authenticated using (public.orden_visible(id));
drop policy if exists orden_items_leer on public.orden_items;
create policy orden_items_leer on public.orden_items for select to authenticated using (public.orden_visible(orden_id));

-- ---------------------------------------------------------------------
-- Funciones de negocio (transaccionales)
-- ---------------------------------------------------------------------
create or replace function public.codigo_orden(n bigint)
returns text language sql immutable as $$ select 'ORD-' || lpad(n::text, 6, '0') $$;

create or replace function public.mi_tope_descuento()
returns numeric language sql stable security definer set search_path = public as $$
  select case when public.es_admin() then 100
         else coalesce((select t.tope_pct from perfiles p join topes_descuento t on t.rol_id = p.rol_id where p.id = auth.uid()), 0) end;
$$;

-- Mueve inventario de una orden (signo −1 descuenta, +1 devuelve)
create or replace function public._mover_inventario_orden(p_orden uuid, p_signo int)
returns void language plpgsql security definer set search_path = public as $$
declare r record; v_stock int; v_num bigint;
begin
  select numero into v_num from ordenes where id = p_orden;
  perform set_config('ordenex.stock', 'ok', true);
  for r in
    select i.producto_id, sum(i.cantidad)::int as cantidad, min(i.descripcion) as descripcion
      from orden_items i where i.orden_id = p_orden and i.tipo = 'bien'
     group by i.producto_id
  loop
    select stock into v_stock from productos where id = r.producto_id for update;
    if p_signo < 0 and v_stock < r.cantidad then
      raise exception 'Stock insuficiente para «%»: disponible %, solicitado %', r.descripcion, v_stock, r.cantidad;
    end if;
    update productos set stock = stock + p_signo * r.cantidad where id = r.producto_id returning stock into v_stock;
    insert into movimientos_inventario (producto_id, tipo, cantidad, stock_final, motivo, orden_id, usuario_id)
    values (r.producto_id, case when p_signo < 0 then 'venta' else 'devolucion' end, p_signo * r.cantidad, v_stock,
            case when p_signo < 0 then 'Venta ' else 'Cancelación ' end || codigo_orden(v_num), p_orden, auth.uid());
  end loop;
  perform set_config('ordenex.stock', '', true);
end $$;

create or replace function public.crear_orden(
  p_cliente uuid, p_items jsonb, p_prospecto uuid default null, p_notas text default null,
  p_direccion text default null, p_ciudad text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_orden uuid; v_num bigint; v_tope numeric := public.mi_tope_descuento();
  v_item jsonb; v_prod productos%rowtype; v_cant int; v_desc numeric; v_bruto numeric; v_linea numeric;
  v_sub numeric := 0; v_desc_total numeric := 0; v_excede boolean := false; v_envio boolean := false;
  v_cli clientes%rowtype;
begin
  if v_uid is null or not public.tiene_permiso('ordenes.crear') then
    raise exception 'No tienes permiso para crear órdenes';
  end if;
  select * into v_cli from clientes where id = p_cliente;
  if not found or not public.cliente_visible(p_cliente) then raise exception 'El cliente no existe o no está a tu cargo'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La orden debe tener al menos un producto';
  end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'Máximo 50 líneas por orden'; end if;

  insert into ordenes (cliente_id, prospecto_id, vendedor_id, grupo_id, notas, direccion_envio, ciudad_envio)
  values (p_cliente, p_prospecto, v_uid, (select grupo_id from perfiles where id = v_uid), nullif(trim(p_notas), ''),
          coalesce(nullif(trim(p_direccion), ''), v_cli.direccion), coalesce(nullif(trim(p_ciudad), ''), v_cli.ciudad))
  returning id, numero into v_orden, v_num;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_prod from productos where id = (v_item->>'producto_id')::uuid and activo;
    if not found then raise exception 'Uno de los productos no existe o está inactivo'; end if;
    v_cant := (v_item->>'cantidad')::int;
    if v_cant is null or v_cant < 1 or v_cant > 10000 then raise exception 'Cantidad no válida para «%»', v_prod.nombre; end if;
    v_desc := round(coalesce((v_item->>'descuento_pct')::numeric, 0), 2);
    if v_desc < 0 or v_desc > 100 then raise exception 'Descuento no válido para «%»', v_prod.nombre; end if;
    if v_desc > v_tope then v_excede := true; end if;
    if v_prod.tipo = 'bien' then v_envio := true; end if;
    v_bruto := v_prod.precio * v_cant;
    v_linea := round(v_bruto * (1 - v_desc / 100), 2);
    insert into orden_items (orden_id, producto_id, descripcion, tipo, cantidad, precio_unitario, descuento_pct, total, comision_pct)
    values (v_orden, v_prod.id, v_prod.nombre, v_prod.tipo, v_cant, v_prod.precio, v_desc, v_linea, v_prod.comision_pct);
    v_sub := v_sub + v_bruto;
    v_desc_total := v_desc_total + (v_bruto - v_linea);
  end loop;

  update ordenes set
    subtotal = v_sub, descuento_total = v_desc_total, total = v_sub - v_desc_total, requiere_envio = v_envio,
    estado = case when v_excede then 'pendiente_aprobacion' else 'confirmada' end,
    confirmada_en = case when v_excede then null else now() end
  where id = v_orden;

  if not v_excede then perform public._mover_inventario_orden(v_orden, -1); end if;

  if p_prospecto is not null and public.prospecto_visible(p_prospecto) then
    update prospectos set estado = 'ganado', cliente_id = p_cliente where id = p_prospecto;
    insert into prospecto_actividades (prospecto_id, tipo, descripcion, usuario_id)
    values (p_prospecto, 'orden', 'Se creó la orden ' || codigo_orden(v_num), v_uid);
  end if;

  insert into auditoria (actor_id, accion, entidad, entidad_id, detalle)
  values (v_uid, 'crear_orden', 'orden', v_orden,
          jsonb_build_object('numero', codigo_orden(v_num), 'total', v_sub - v_desc_total, 'requiere_aprobacion', v_excede));
  return v_orden;
end $$;

create or replace function public.resolver_aprobacion(p_orden uuid, p_aprobar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_max numeric;
begin
  if not public.tiene_permiso('ordenes.aprobar_descuento') then raise exception 'No tienes permiso para aprobar descuentos'; end if;
  select * into v_o from ordenes where id = p_orden for update;
  if not found or not public.orden_visible(p_orden) then raise exception 'La orden no existe o no está en tu alcance'; end if;
  if v_o.estado <> 'pendiente_aprobacion' then raise exception 'La orden no está pendiente de aprobación'; end if;
  if v_o.vendedor_id = auth.uid() and not public.es_admin() then raise exception 'No puedes aprobar tus propias órdenes'; end if;
  select max(descuento_pct) into v_max from orden_items where orden_id = p_orden;
  if p_aprobar and v_max > public.mi_tope_descuento() then
    raise exception 'El descuento (% %%) supera también tu tope; debe aprobarlo un administrador', v_max;
  end if;

  if p_aprobar then
    update ordenes set estado = 'confirmada', confirmada_en = now(), aprobada_por = auth.uid(), motivo_estado = nullif(trim(p_motivo), '')
     where id = p_orden;
    perform public._mover_inventario_orden(p_orden, -1);
  else
    if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo del rechazo'; end if;
    update ordenes set estado = 'rechazada', aprobada_por = auth.uid(), motivo_estado = trim(p_motivo) where id = p_orden;
  end if;
  insert into auditoria (actor_id, accion, entidad, entidad_id, detalle)
  values (auth.uid(), case when p_aprobar then 'aprobar_descuento' else 'rechazar_descuento' end, 'orden', p_orden,
          jsonb_build_object('numero', codigo_orden(v_o.numero), 'descuento_max', v_max, 'motivo', p_motivo));
end $$;

create or replace function public.cancelar_orden(p_orden uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype;
begin
  select * into v_o from ordenes where id = p_orden for update;
  if not found or not public.orden_visible(p_orden) then raise exception 'La orden no existe o no está en tu alcance'; end if;
  if not (public.tiene_permiso('ordenes.cancelar')
          or (v_o.vendedor_id = auth.uid() and v_o.estado in ('pendiente_aprobacion','confirmada'))) then
    raise exception 'No tienes permiso para cancelar esta orden';
  end if;
  if v_o.estado not in ('pendiente_aprobacion','confirmada','en_preparacion') then
    raise exception 'No se puede cancelar una orden en estado %', v_o.estado;
  end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo de la cancelación'; end if;
  if v_o.estado in ('confirmada','en_preparacion') then perform public._mover_inventario_orden(p_orden, 1); end if;
  update ordenes set estado = 'cancelada', cancelada_en = now(), motivo_estado = trim(p_motivo) where id = p_orden;
  insert into auditoria (actor_id, accion, entidad, entidad_id, detalle)
  values (auth.uid(), 'cancelar_orden', 'orden', p_orden, jsonb_build_object('numero', codigo_orden(v_o.numero), 'motivo', p_motivo));
end $$;

create or replace function public.ajustar_inventario(p_producto uuid, p_tipo text, p_cantidad int, p_motivo text)
returns int language plpgsql security definer set search_path = public as $$
declare v_p productos%rowtype; v_nuevo int; v_delta int;
begin
  if not public.tiene_permiso('inventario.ajustar') then raise exception 'No tienes permiso para ajustar inventario'; end if;
  select * into v_p from productos where id = p_producto for update;
  if not found then raise exception 'El producto no existe'; end if;
  if v_p.tipo <> 'bien' then raise exception 'Los servicios no manejan inventario'; end if;
  if p_cantidad is null or p_cantidad < 0 then raise exception 'La cantidad no es válida'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo del movimiento'; end if;
  v_nuevo := case p_tipo when 'entrada' then v_p.stock + p_cantidad
                         when 'salida'  then v_p.stock - p_cantidad
                         when 'ajuste'  then p_cantidad
                         else null end;
  if v_nuevo is null then raise exception 'Tipo de movimiento no válido'; end if;
  if v_nuevo < 0 then raise exception 'El stock no puede quedar negativo (disponible %)', v_p.stock; end if;
  v_delta := v_nuevo - v_p.stock;
  if p_tipo <> 'ajuste' and p_cantidad = 0 then raise exception 'La cantidad debe ser mayor que cero'; end if;
  perform set_config('ordenex.stock', 'ok', true);
  update productos set stock = v_nuevo where id = p_producto;
  perform set_config('ordenex.stock', '', true);
  insert into movimientos_inventario (producto_id, tipo, cantidad, stock_final, motivo, usuario_id)
  values (p_producto, p_tipo, v_delta, v_nuevo, trim(p_motivo), auth.uid());
  return v_nuevo;
end $$;

-- ---------------------------------------------------------------------
-- Permisos explícitos
-- ---------------------------------------------------------------------
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public._mover_inventario_orden(uuid, int) from public, anon, authenticated;

-- Topes iniciales (el administrador los podrá cambiar)
insert into public.topes_descuento (rol_id, tope_pct)
select id, case codigo when 'vendedor' then 10 when 'coordinador' then 20 else 0 end
  from public.roles where codigo in ('vendedor','coordinador','logistica')
on conflict (rol_id) do nothing;

-- El coordinador puede cancelar órdenes de su grupo
insert into public.rol_permisos (rol_id, permiso)
select id, 'ordenes.cancelar' from public.roles where codigo = 'coordinador'
on conflict do nothing;

notify pgrst, 'reload schema';
