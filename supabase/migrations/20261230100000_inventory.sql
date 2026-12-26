create table megusta_private.ingredients(
 id uuid primary key, name text not null check(length(trim(name)) between 1 and 80),
 unit text not null check(unit in ('g','ml','un')),
 pack numeric(14,3) not null check(pack>0), price numeric(14,2) not null check(price>0),
 minimum numeric(14,3) not null check(minimum>=0));
create unique index ingredient_name on megusta_private.ingredients(lower(trim(name)));
create table megusta_private.recipes(
 product integer references public.products on delete cascade,
 ingredient uuid references megusta_private.ingredients,
 qty numeric(14,3) not null check(qty>0), primary key(product,ingredient));
create table megusta_private.movements(
 id uuid primary key default gen_random_uuid(), ingredient uuid not null references megusta_private.ingredients,
 delta numeric not null check(delta<>0), reason text not null check(length(trim(reason)) between 1 and 120),
 sale bigint, stamp timestamptz default clock_timestamp());
create index movement_sale on megusta_private.movements(sale);
revoke all on megusta_private.ingredients,megusta_private.recipes,megusta_private.movements from public,anon,authenticated;
create trigger audit_stock after insert or update on megusta_private.ingredients for each row execute function megusta_private.note_change();
create trigger audit_recipe after insert or delete on megusta_private.recipes for each row execute function megusta_private.note_change();
create trigger audit_movement after insert on megusta_private.movements for each row execute function megusta_private.note_change();

create function megusta_private.consume_stock() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='Cancelado' or new.is_refunded then
  insert into megusta_private.movements(ingredient,delta,reason,sale)
  select ingredient,-sum(delta),'Estorno',new.id from megusta_private.movements
  where sale=new.id group by ingredient having sum(delta)<0;
 elsif new.status='Finalizado' and (tg_op='INSERT' or old.status is distinct from new.status or old.is_refunded is true)
 and not exists(select 1 from megusta_private.movements where sale=new.id group by ingredient having sum(delta)<0) then
  insert into megusta_private.movements(ingredient,delta,reason,sale)
  select r.ingredient,-sum(r.qty*(item->>'quantity')::numeric),'Venda',new.id
  from jsonb_array_elements(case when jsonb_typeof(new.items)='array' then new.items else '[]' end) item
  join megusta_private.recipes r on r.product::text=item->>'id'
  where item->>'quantity' ~ '^[1-9][0-9]{0,8}$' group by r.ingredient;
 end if;
 return null;
end $$;
revoke all on function megusta_private.consume_stock() from public,anon,authenticated;
create trigger consume_stock after insert or update of status,is_refunded on public.orders
 for each row execute function megusta_private.consume_stock();

create function public.inventory(entry jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare pid integer;
begin
 if (auth.jwt()->'app_metadata'->>'megusta_role') is distinct from 'master' or auth.uid() is null then
 raise exception 'Somente administrador'; end if;
 if entry is not null then
 case entry->>'kind'
 when 'ingredient' then
 insert into megusta_private.ingredients values((entry->>'id')::uuid,trim(entry->>'name'),entry->>'unit',
 (entry->>'pack')::numeric,(entry->>'price')::numeric,(entry->>'minimum')::numeric)
 on conflict(id) do update set name=excluded.name,pack=excluded.pack,price=excluded.price,minimum=excluded.minimum;
 when 'move' then
 insert into megusta_private.movements(id,ingredient,delta,reason)
 values((entry->>'id')::uuid,(entry->>'ingredient')::uuid,(entry->>'delta')::numeric,trim(entry->>'reason'))
 on conflict(id) do nothing;
 when 'recipe' then
 pid:=(entry->>'product')::integer;
 perform 1 from public.products where id=pid for update;
 if not found or jsonb_typeof(entry->'lines') is distinct from 'array' then raise exception 'Ficha inválida'; end if;
 delete from megusta_private.recipes where product=pid;
 insert into megusta_private.recipes select pid,ingredient,qty from jsonb_to_recordset(entry->'lines') as l(ingredient uuid,qty numeric);
 else raise exception 'Operação inválida';
 end case;
 end if;
 return jsonb_build_object(
 'ingredients',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object('balance',coalesce(b.total,0)) order by name)
 from megusta_private.ingredients i left join (select ingredient,sum(delta) total from megusta_private.movements group by ingredient)b on b.ingredient=i.id),'[]'),
 'recipes',coalesce((select jsonb_agg(r) from megusta_private.recipes r),'[]'),
 'moves',coalesce((select jsonb_agg(m order by stamp desc) from (select * from megusta_private.movements order by stamp desc limit 50)m),'[]'));
end $$;
revoke all on function public.inventory(jsonb) from public,anon;
grant execute on function public.inventory(jsonb) to authenticated;
create or replace function megusta_private.daily_copy() returns void language plpgsql set search_path='' as $$
declare rel text; parts text[]:='{}';
begin
 foreach rel in array array['public.orders','public.products','public.categories','public.settings','public.tables','public.app_users','public.cash_closings','public.order_counters','megusta_private.costs','megusta_private.changes','megusta_private.ingredients','megusta_private.recipes','megusta_private.movements'] loop
 parts:=array_append(parts,format('%L,(select coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) from %s t)',rel,rel));
 end loop;
 execute 'insert into megusta_private.copies(payload) select jsonb_build_object('||array_to_string(parts,',')||')';
 delete from megusta_private.copies where stamp in (select stamp from megusta_private.copies order by stamp desc offset 7);
end $$;
