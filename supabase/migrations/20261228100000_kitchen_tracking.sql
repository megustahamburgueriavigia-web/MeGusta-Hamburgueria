alter table public.app_users drop constraint active_staff_roles,
  add constraint active_staff_roles check(role in ('balcao','entregador','cozinha'));
alter table public.orders add column tracking_key uuid not null default gen_random_uuid();

-- A forwarded link grants status only. All actions still require the original device.
create function public.linked_order_status(p_id bigint, p_key uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',id,'status',status,'origin',origin,'date_time',date_time)
  from public.orders where id=p_id and tracking_key=p_key and created_at>now()-interval '7 days'
$$;
revoke all on function public.linked_order_status(bigint,uuid) from public;
grant execute on function public.linked_order_status(bigint,uuid) to anon,authenticated;

-- No permission to read or update the orders table is granted to kitchen accounts.
create function public.kitchen_queue() returns setof jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',o.id,'origin',o.origin,'status',o.status,'obs',o.obs,
    'created_at',o.created_at,'accepted_at',o.accepted_at,'sub_comanda_code',o.sub_comanda_code,
    'items',(select jsonb_agg(jsonb_build_object('name',i->>'name','quantity',i->'quantity',
      'notes',i->>'notes','comboDetails',jsonb_build_object('fries',i#>'{comboDetails,fries}',
        'drinkName',i#>>'{comboDetails,drinkName}'),
      'addons',(select coalesce(jsonb_agg(jsonb_build_object('name',a->>'name','quantity',a->'quantity')),'[]'::jsonb)
        from jsonb_array_elements(case when jsonb_typeof(i->'addons')='array' then i->'addons' else '[]'::jsonb end) a)))
      from jsonb_array_elements(o.items) i))
  from public.orders o where (select megusta_private.staff_role())='cozinha'
    and o.status in ('Novo','Aceito','Em Preparação','Pronto') and not coalesce(o.is_refunded,false)
  order by o.created_at,o.id
$$;
revoke all on function public.kitchen_queue() from public,anon;
grant execute on function public.kitchen_queue() to authenticated;
