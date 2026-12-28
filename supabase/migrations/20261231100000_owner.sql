create table megusta_private.members(
 id uuid primary key default gen_random_uuid(), phone text unique not null,
 joined timestamptz not null default clock_timestamp(), actor uuid not null);
create table megusta_private.rewards(
 id uuid primary key, member uuid not null references megusta_private.members,
 points integer not null check(points>0), note text not null check(length(trim(note)) between 1 and 90),
 stamp timestamptz not null default clock_timestamp(), actor uuid not null);
revoke all on megusta_private.members,megusta_private.rewards from public,anon,authenticated;
create trigger audit_member after insert on megusta_private.members for each row execute function megusta_private.note_change();
create trigger audit_reward after insert on megusta_private.rewards for each row execute function megusta_private.note_change();
create function public.owner_points(entry jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare tel text:=regexp_replace(entry->>'phone','[^0-9]','','g');
 m megusta_private.members; earned int; used int; amount int;
begin
 if auth.uid() is null or auth.jwt()->'app_metadata'->>'megusta_role' is distinct from 'master' then raise exception 'Somente administrador'; end if;
 if length(tel) in (12,13) and left(tel,2)='55' then tel:=substr(tel,3); end if;
 if tel is null or tel !~ '^[1-9][0-9]{9,10}$' then raise exception 'Confira o telefone com DDD'; end if;
 if entry->>'action'='join' and entry->>'consent'='true' then
 insert into megusta_private.members(phone,actor) values(tel,auth.uid()) on conflict(phone) do nothing;
 end if;
 select * into m from megusta_private.members where phone=tel for update;
 if not found then return jsonb_build_object('registered',false); end if;
 select count(*) into earned from public.orders o where o.finalized_at>=m.joined
 and o.status in ('Finalizado','Arquivado') and not coalesce(o.is_refunded,false)
 and regexp_replace(coalesce(nullif(o.client_phone,''),o.delivery_details->>'phone'),'[^0-9]','','g') in (tel,'55'||tel);
 select coalesce(sum(points),0) into used from megusta_private.rewards where member=m.id;
 if entry->>'action'='redeem' and not exists(select 1 from megusta_private.rewards where id=(entry->>'id')::uuid) then
 amount:=(entry->>'points')::integer;
 if amount<1 or amount>earned-used then raise exception 'Saldo insuficiente'; end if;
 insert into megusta_private.rewards(id,member,points,note,actor) values((entry->>'id')::uuid,m.id,amount,trim(entry->>'note'),auth.uid());
 used:=used+amount;
 end if;
 return jsonb_build_object('registered',true,'balance',earned-used,'earned',earned,'used',used,'history',
 coalesce((select jsonb_agg(h order by stamp desc) from (select stamp,points,note from megusta_private.rewards where member=m.id order by stamp desc limit 10) h),'[]'));
end $$;
revoke all on function public.owner_points(jsonb) from public,anon;
grant execute on function public.owner_points(jsonb) to authenticated;
create or replace function megusta_private.daily_copy() returns void language plpgsql set search_path='' as $$
declare rel text; parts text[]:='{}';
begin
 foreach rel in array array['public.orders','public.products','public.categories','public.settings','public.tables','public.app_users','public.cash_closings','public.order_counters','megusta_private.costs','megusta_private.changes','megusta_private.ingredients','megusta_private.recipes','megusta_private.movements','megusta_private.members','megusta_private.rewards'] loop
 parts:=array_append(parts,format('%L,(select coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) from %s t)',rel,rel));
 end loop;
 execute 'insert into megusta_private.copies(payload) select jsonb_build_object('||array_to_string(parts,',')||')';
 delete from megusta_private.copies where stamp in (select stamp from megusta_private.copies order by stamp desc offset 7);
end $$;
