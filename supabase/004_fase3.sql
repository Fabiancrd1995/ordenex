-- =====================================================================
-- ORDENEX · Migración 004 · Fase 3 (logística, campañas de descuento,
-- comisiones). Requiere 002 y 003. Idempotente.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Logística: datos adicionales de la orden
-- ---------------------------------------------------------------------
alter table public.ordenes add column if not exists preparacion_en timestamptz;
alter table public.ordenes add column if not exists recibido_por text;
alter table public.ordenes add column if not exists nota_entrega text;
create index if not exists ordenes_entregada_idx on public.ordenes (entregada_en);
create index if not exists ordenes_creado_idx on public.ordenes (creado_en);

-- ---------------------------------------------------------------------
-- Campañas de descuento (por grupo o para toda la empresa)
-- ---------------------------------------------------------------------
create table if not exists public.campanas (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null check (length(trim(nombre)) between 3 and 80),
  grupo_id       uuid references public.grupos(id) on delete cascade,        -- null = toda la empresa
  producto_id    uuid references public.productos(id) on delete cascade,     -- null = todos
  categoria_id   uuid references public.categorias(id) on delete cascade,    -- null = todas
  descuento_pct  numeric(5,2) not null check (descuento_pct > 0 and descuento_pct <= 100),
  inicia         date not null,
  termina        date not null,
  activa         boolean not null default true,
  creado_por     uuid default auth.uid() references public.perfiles(id) on delete set null,
  creado_en      timestamptz not null default now(),
  check (termina >= inicia)
);
alter table public.campanas enable row level security;

drop policy if exists campanas_leer on public.campanas;
create policy campanas_leer on public.campanas for select to authenticated using (
  grupo_id is null
  or public.tiene_permiso('descuentos.configurar_topes')
  or grupo_id in (select public.mis_grupos_coordinados())
  or grupo_id = (select grupo_id from public.perfiles where id = auth.uid())
);
drop policy if exists campanas_escribir on public.campanas;
create policy campanas_escribir on public.campanas for all to authenticated
  using (public.tiene_permiso('descuentos.gestionar_campanas')
         and (public.tiene_permiso('descuentos.configurar_topes') or grupo_id in (select public.mis_grupos_coordinados())))
  with check (public.tiene_permiso('descuentos.gestionar_campanas')
         and (public.tiene_permiso('descuentos.configurar_topes') or grupo_id in (select public.mis_grupos_coordinados()))
         and descuento_pct <= public.mi_tope_descuento());

-- Mayor descuento de campaña vigente para un producto vendido por p_vendedor
create or replace function public.descuento_campana(p_producto uuid, p_vendedor uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(max(c.descuento_pct), 0)
    from campanas c join productos p on p.id = p_producto
   where c.activa
     and (now() at time zone 'America/Bogota')::date between c.inicia and c.termina
     and (c.grupo_id is null or c.grupo_id = (select grupo_id from perfiles where id = p_vendedor))
     and (c.producto_id is null or c.producto_id = p.id)
     and (c.categoria_id is null or c.categoria_id = p.categoria_id);
$$;

-- ---------------------------------------------------------------------
-- Comisiones: se causan cuando la orden se entrega
-- ---------------------------------------------------------------------
create table if not exists public.comisiones (
  id           bigint generated always as identity primary key,
  orden_id     uuid not null unique references public.ordenes(id) on delete cascade,
  vendedor_id  uuid references public.perfiles(id) on delete set null,
  grupo_id     uuid references public.grupos(id) on delete set null,
  base         numeric(14,2) not null,
  valor        numeric(14,2) not null,
  periodo      date not null,             -- primer día del mes en que se causó
  estado       text not null default 'causada' check (estado in ('causada','pagada')),
  causada_en   timestamptz not null default now(),
  pagada_en    timestamptz,
  pagada_por   uuid references public.perfiles(id) on delete set null
);
create index if not exists comisiones_vendedor_idx on public.comisiones (vendedor_id, periodo);
alter table public.comisiones enable row level security;

drop policy if exists comisiones_leer on public.comisiones;
create policy comisiones_leer on public.comisiones for select to authenticated using (
  public.en_alcance(vendedor_id, 'comisiones.ver_propias', 'comisiones.ver_grupo', 'comisiones.ver_todas'));

insert into public.permisos (codigo, modulo, descripcion, orden) values
  ('comisiones.liquidar', 'Comisiones', 'Marcar comisiones como pagadas', 104)
on conflict (codigo) do nothing;

create or replace function public.liquidar_comisiones(p_ids bigint[])
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if not public.tiene_permiso('comisiones.liquidar') then raise exception 'No tienes permiso para liquidar comisiones'; end if;
  update comisiones set estado = 'pagada', pagada_en = now(), pagada_por = auth.uid()
   where id = any(p_ids) and estado = 'causada';
  get diagnostics v_n = row_count;
  insert into auditoria (actor_id, accion, entidad, entidad_id, detalle)
  values (auth.uid(), 'liquidar_comisiones', 'comision', null, jsonb_build_object('cantidad', v_n));
  return v_n;
end $$;

-- ---------------------------------------------------------------------
-- Flujo logístico: confirmada → en_preparacion → despachada → entregada
-- ---------------------------------------------------------------------
create or replace function public.avanzar_orden(
  p_orden uuid, p_estado text, p_transportadora text default null, p_guia text default null,
  p_recibido_por text default null, p_nota text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_uid uuid := auth.uid(); v_valido boolean; v_base numeric; v_valor numeric;
begin
  select * into v_o from ordenes where id = p_orden for update;
  if not found or not public.orden_visible(p_orden) then raise exception 'La orden no existe o no está en tu alcance'; end if;
  if not (public.tiene_permiso('logistica.despachar')
          or (p_estado = 'entregada' and not v_o.requiere_envio and v_o.vendedor_id = v_uid)) then
    raise exception 'No tienes permiso para mover esta orden';
  end if;

  v_valido := case
    when v_o.estado = 'confirmada'     and p_estado = 'en_preparacion' then true
    when v_o.estado = 'confirmada'     and p_estado = 'entregada' then not v_o.requiere_envio
    when v_o.estado = 'en_preparacion' and p_estado in ('despachada','entregada') then true
    when v_o.estado = 'despachada'     and p_estado = 'entregada' then true
    else false end;
  if not v_valido then raise exception 'La orden no puede pasar de «%» a «%»', v_o.estado, p_estado; end if;

  if p_estado = 'despachada' and (coalesce(trim(p_transportadora), '') = '' or coalesce(trim(p_guia), '') = '') then
    raise exception 'Indica la transportadora y el número de guía';
  end if;

  update ordenes set
    estado         = p_estado,
    preparacion_en = case when p_estado = 'en_preparacion' then now() else preparacion_en end,
    despachada_en  = case when p_estado = 'despachada' then now() else despachada_en end,
    transportadora = case when p_estado = 'despachada' then trim(p_transportadora) else transportadora end,
    guia           = case when p_estado = 'despachada' then trim(p_guia) else guia end,
    entregada_en   = case when p_estado = 'entregada' then now() else entregada_en end,
    recibido_por   = case when p_estado = 'entregada' then nullif(trim(p_recibido_por), '') else recibido_por end,
    nota_entrega   = case when p_estado = 'entregada' then nullif(trim(p_nota), '') else nota_entrega end
  where id = p_orden;

  if p_estado = 'entregada' then
    select coalesce(sum(total), 0), coalesce(round(sum(total * comision_pct / 100), 2), 0)
      into v_base, v_valor from orden_items where orden_id = p_orden;
    if v_valor > 0 and v_o.vendedor_id is not null then
      insert into comisiones (orden_id, vendedor_id, grupo_id, base, valor, periodo)
      values (p_orden, v_o.vendedor_id, v_o.grupo_id, v_base, v_valor,
              date_trunc('month', now() at time zone 'America/Bogota')::date)
      on conflict (orden_id) do nothing;
    end if;
  end if;

  insert into auditoria (actor_id, accion, entidad, entidad_id, detalle)
  values (v_uid, case p_estado when 'en_preparacion' then 'alistar_orden' when 'despachada' then 'despachar_orden' else 'entregar_orden' end,
          'orden', p_orden, jsonb_build_object('numero', codigo_orden(v_o.numero), 'guia', p_guia));
end $$;

-- ---------------------------------------------------------------------
-- Aprobación: el aprobador también puede apoyarse en campañas vigentes
-- ---------------------------------------------------------------------
create or replace function public.resolver_aprobacion(p_orden uuid, p_aprobar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_max numeric; v_exceso numeric;
begin
  if not public.tiene_permiso('ordenes.aprobar_descuento') then raise exception 'No tienes permiso para aprobar descuentos'; end if;
  select * into v_o from ordenes where id = p_orden for update;
  if not found or not public.orden_visible(p_orden) then raise exception 'La orden no existe o no está en tu alcance'; end if;
  if v_o.estado <> 'pendiente_aprobacion' then raise exception 'La orden no está pendiente de aprobación'; end if;
  if v_o.vendedor_id = auth.uid() and not public.es_admin() then raise exception 'No puedes aprobar tus propias órdenes'; end if;
  select max(descuento_pct),
         max(descuento_pct - greatest(public.mi_tope_descuento(), public.descuento_campana(producto_id, v_o.vendedor_id)))
    into v_max, v_exceso from orden_items where orden_id = p_orden;
  if p_aprobar and v_exceso > 0 then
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

-- ---------------------------------------------------------------------
-- Creación de órdenes: el tope de cada línea considera campañas vigentes
-- ---------------------------------------------------------------------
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
    if v_desc > greatest(v_tope, public.descuento_campana(v_prod.id, v_uid)) then v_excede := true; end if;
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

-- ---------------------------------------------------------------------
-- Permisos explícitos
-- ---------------------------------------------------------------------
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public._mover_inventario_orden(uuid, int) from public, anon, authenticated;
revoke insert, update, delete on public.comisiones from authenticated;

notify pgrst, 'reload schema';
