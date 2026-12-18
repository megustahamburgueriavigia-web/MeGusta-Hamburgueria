-- The Auth identity owns the profile. Revocation also removes its permissions.
alter table public.app_users add column auth_id uuid generated always as (id::uuid) stored
  references auth.users(id) on delete cascade;
create unique index app_users_auth_id on public.app_users(auth_id);
revoke insert,update,delete on public.app_users from authenticated;
grant select,insert,update,delete on public.app_users to service_role;
create schema if not exists megusta_private;
revoke all on schema megusta_private from public;
grant usage on schema megusta_private to authenticated;
create function megusta_private.staff_role() returns text
language sql stable security definer set search_path='' as $$
  select role from public.app_users where auth_id = (select auth.uid())
$$;
revoke all on function megusta_private.staff_role() from public;
grant execute on function megusta_private.staff_role() to authenticated;
create policy own_profile on public.app_users for select to authenticated
 using (auth_id=(select auth.uid()) or (role='entregador' and (select megusta_private.staff_role())='balcao'));
create policy counter_tables on public.tables for all to authenticated
 using ((select megusta_private.staff_role())='balcao');
create policy counter_numbers on public.order_counters for all to authenticated
 using ((select megusta_private.staff_role())='balcao');
create policy counter_settings on public.settings for all to authenticated
 using ((select megusta_private.staff_role())='balcao' and key in ('caixa_status','printer_config','store_status'));
create policy counter_pix on public.settings for select to authenticated
 using ((select megusta_private.staff_role())='balcao' and key='pix_config');
create policy counter_orders on public.orders for all to authenticated
 using ((select megusta_private.staff_role())='balcao');
create policy assigned_orders on public.orders for select to authenticated
 using ((select megusta_private.staff_role())='cozinha' or
 ((select megusta_private.staff_role())='entregador' and entregador_id=(select auth.uid())::text));
create policy update_assigned on public.orders for update to authenticated
 using ((select megusta_private.staff_role())='cozinha' or
 ((select megusta_private.staff_role())='entregador' and entregador_id=(select auth.uid())::text));
create function megusta_private.check_order_update() returns trigger language plpgsql set search_path='' as $$
declare allowed text[];
begin
 if current_user <> 'authenticated' or (auth.jwt()->'app_metadata'->>'megusta_role')='master' then return new; end if;
 case megusta_private.staff_role()
 when 'balcao' then return new;
 when 'cozinha' then allowed:=array['status','updated_at'];
 when 'entregador' then allowed:=array['status','paid','delivered_at','out_for_delivery_at','updated_at'];
 else raise exception 'Acesso negado';
 end case;
 if to_jsonb(new)-allowed <> to_jsonb(old)-allowed then raise exception 'Campo restrito'; end if;
 return new;
end $$;
create trigger restrict_staff_update before update on public.orders for each row execute function megusta_private.check_order_update();
