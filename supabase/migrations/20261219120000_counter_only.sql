alter table public.app_users add constraint active_staff_roles check(role in ('balcao','entregador'));
alter policy assigned_orders on public.orders using
 ((select megusta_private.staff_role())='entregador' and entregador_id=(select auth.uid())::text);
alter policy update_assigned on public.orders using
 ((select megusta_private.staff_role())='entregador' and entregador_id=(select auth.uid())::text);
create or replace function megusta_private.check_order_update() returns trigger language plpgsql set search_path='' as $$
declare allowed text[];
begin
 if current_user <> 'authenticated' or (auth.jwt()->'app_metadata'->>'megusta_role')='master' then return new; end if;
 case megusta_private.staff_role()
 when 'balcao' then return new;
 when 'entregador' then allowed:=array['status','paid','delivered_at','out_for_delivery_at','updated_at'];
 else raise exception 'Acesso negado';
 end case;
 if to_jsonb(new)-allowed <> to_jsonb(old)-allowed then raise exception 'Campo restrito'; end if;
 return new;
end $$;
