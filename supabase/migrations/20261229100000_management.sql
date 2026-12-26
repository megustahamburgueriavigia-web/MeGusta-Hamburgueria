create extension if not exists pg_cron;
create table megusta_private.costs(
 id uuid primary key, spent date not null, category text not null check(category in ('Fixa','Variável','Insumos','Impostos','Taxas','Pessoal')),
 description text not null check(length(trim(description)) between 1 and 120),
 cents bigint not null check(cents between 1 and 999999999),
 cancelled boolean not null default false
);
create table megusta_private.changes(
 seq bigint generated always as identity primary key, stamp timestamptz not null default clock_timestamp(),
 actor uuid, label text, area text, operation text, target text, fields text[]
);
create table megusta_private.copies(
 stamp timestamptz primary key default now(), payload jsonb not null
);
revoke all on megusta_private.costs,megusta_private.changes,megusta_private.copies from public,anon,authenticated;

create function megusta_private.note_change() returns trigger language plpgsql security definer set search_path='' as $$
declare
 data jsonb:=coalesce(to_jsonb(new),to_jsonb(old));
 changed text[];
 who uuid:=auth.uid();
begin
 if tg_op='UPDATE' then
   select array_agg(k order by k) into changed from jsonb_object_keys(data) k
    where k not in ('updated_at','receipt_claimed_at') and data->k is distinct from to_jsonb(old)->k;
   if changed is null then return null; end if;
 end if;
 insert into megusta_private.changes(actor,label,area,operation,target,fields)
 values(who,coalesce((select name from public.app_users where auth_id=who limit 1),
 auth.jwt()->'app_metadata'->>'megusta_role',case when who is null then 'Sistema ou cliente' else 'Conta' end),
 tg_table_name,tg_op,coalesce(data->>'id',data->>'key',data->>'number',data->>'shift_id'),changed);
 return null;
end $$;
do $$
declare rel text;
begin
 foreach rel in array array['public.orders','public.products','public.categories','public.settings','public.tables','public.app_users','public.cash_closings','megusta_private.costs'] loop
 execute format('create trigger mg_note_change after insert or update or delete on %s for each row execute function megusta_private.note_change()',rel);
 end loop;
end $$;

create function megusta_private.daily_copy() returns void language plpgsql set search_path='' as $$
declare rel text; parts text[]:='{}';
begin
 foreach rel in array array['public.orders','public.products','public.categories','public.settings','public.tables','public.app_users','public.cash_closings','public.order_counters','megusta_private.costs','megusta_private.changes'] loop
 parts:=array_append(parts,format('%L,(select coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) from %s t)',rel,rel));
 end loop;
 execute 'insert into megusta_private.copies(payload) select jsonb_build_object('||array_to_string(parts,',')||')';
 delete from megusta_private.copies where stamp in (select stamp from megusta_private.copies order by stamp desc offset 7);
end $$;
revoke all on function megusta_private.daily_copy(),megusta_private.note_change() from public,anon,authenticated;
select megusta_private.daily_copy();
select cron.schedule('mg-daily-copy','0 8 * * *','select megusta_private.daily_copy()');

create function public.management_report(first_day date,last_day date,entry jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if (auth.jwt()->'app_metadata'->>'megusta_role') is distinct from 'master' or auth.uid() is null then
 raise exception 'Somente administrador'; end if;
 if first_day is null or last_day is null or last_day<first_day then raise exception 'Período inválido'; end if;
 if entry is not null then
  if entry->>'action'='cancel' then
    update megusta_private.costs set cancelled=true where id=(entry->>'id')::uuid and not cancelled;
  elsif entry->>'action'='add' and (entry->>'spent')::date between first_day and least(last_day,(now() at time zone 'America/Belem')::date) then
    insert into megusta_private.costs(id,spent,category,description,cents)
    values((entry->>'id')::uuid,(entry->>'spent')::date,entry->>'category',trim(entry->>'description'),(entry->>'cents')::bigint)
    on conflict(id) do nothing;
  else raise exception 'Dados inválidos'; end if;
 end if;
 return jsonb_build_object(
 'backup',(select max(stamp) from megusta_private.copies),
 'costs',(select coalesce(jsonb_agg(x order by spent desc),'[]') from (
 select id,spent,category,description,cents from megusta_private.costs where not cancelled and spent between first_day and last_day
 union all
 select null::uuid,(closed_at at time zone 'America/Belem')::date,'Caixa',coalesce(nullif(snapshot->>'expensesDescription',''),'Fechamento'),round((snapshot->>'expenses')::numeric*100)::bigint
 from public.cash_closings where (closed_at at time zone 'America/Belem')::date between first_day and last_day
 and case when snapshot->>'expenses' ~ '^[0-9]+([.][0-9]+)?$' then (snapshot->>'expenses')::numeric>0 else false end
 ) x),
 'history',(select coalesce(jsonb_agg(h order by seq desc),'[]') from (
 select * from megusta_private.changes where (stamp at time zone 'America/Belem')::date between first_day and last_day order by seq desc limit 300) h));
end $$;
revoke all on function public.management_report(date,date,jsonb) from public,anon;
grant execute on function public.management_report(date,date,jsonb) to authenticated;
