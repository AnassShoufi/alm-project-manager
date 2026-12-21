-- Historical FX changes are atomic with the project edit.
create table alm_finance_private.currency_history(
 project_id uuid not null, changed_at timestamptz default clock_timestamp(),
 actor uuid, old_currency text, new_currency text, old_value numeric, new_value numeric, receipts jsonb
);
revoke all on alm_finance_private.currency_history from public,anon,authenticated;

create function public.alm_apply_currency_review() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 r public.payments%rowtype; rec jsonb; plan jsonb; fx numeric;
 archive jsonb:='[]'; src text; dest text:=coalesce(new.currency,'NGN');
begin
 if dest not in ('USD','NGN') then raise exception 'Unsupported contract currency';end if;
 if tg_op='INSERT' then return new;end if;
 src:=coalesce(old.currency,'NGN');
 if src=dest then return new;end if;
 plan:=nullif(current_setting('alm.currency_review',true),'')::jsonb;
 for r in select * from public.payments where project_id=new.id order by id for update loop
   rec:=plan->(r.id::text);
   if rec is null or (rec->>'invoice')::numeric is distinct from coalesce(r.invoice_value,0)
    or (rec->>'wht')::numeric is distinct from coalesce(r.wht_amount,0)
    or (rec->>'received')::numeric is distinct from coalesce(r.payment_received,0)
    or (rec->>'cash')::numeric is distinct from r.receipt_amount
    or (rec->>'previousRate')::numeric is distinct from r.exchange_rate
    or rec->>'paidIn' is distinct from r.receipt_currency
   then raise exception 'Payment changed. Refresh and review the rates again.';end if;
   if coalesce(r.invoice_value,0)=0 and coalesce(r.wht_amount,0)=0 and coalesce(r.payment_received,0)=0 then
     update public.payments set exchange_rate=null,receipt_currency=null,receipt_amount=null where id=r.id;
     continue;
   end if;
   fx:=(rec->>'rate')::numeric;
   if fx is null or not(fx>0 and fx<100000000) or round(fx,6)<>fx then raise exception 'Enter a positive NGN per USD rate for each payment';end if;
   archive:=archive||jsonb_build_array(rec||jsonb_build_object('id',r.id));
   if dest='USD' then
     update public.payments set invoice_value=round(invoice_value/fx,2),wht_amount=round(wht_amount/fx,2),
       payment_received=round(coalesce(payment_received,0)/fx,2),receipt_currency='NGN',
       receipt_amount=coalesce(payment_received,0),exchange_rate=fx where id=r.id;
   else
     if r.receipt_currency='NGN' and r.exchange_rate is distinct from fx then raise exception 'Keep the recorded exchange rate';end if;
     update public.payments set invoice_value=round(invoice_value*fx,2),wht_amount=round(wht_amount*fx,2),
       payment_received=case when receipt_currency='NGN' then receipt_amount else round(payment_received*fx,2) end,
       receipt_currency=null,receipt_amount=null,exchange_rate=null where id=r.id;
   end if;
 end loop;
 if plan is not null and (select count(*) from jsonb_object_keys(plan))<>(select count(*) from public.payments where project_id=new.id) then raise exception 'Payments changed. Refresh before saving.';end if;
 insert into alm_finance_private.currency_history(project_id,actor,old_currency,new_currency,old_value,new_value,receipts)
 values(new.id,auth.uid(),src,dest,old.contract_value,new.contract_value,archive);
 return new;
end $$;
revoke all on function public.alm_apply_currency_review() from public,anon,authenticated;
drop trigger alm_project_fx on public.projects;
create trigger alm_project_fx after insert or update of currency on public.projects for each row execute function public.alm_apply_currency_review();

create function public.alm_review_currency(pid uuid,previous text,previous_value numeric,details jsonb,receipts jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.projects%rowtype;
begin
 if not coalesce(public.alm_has_role('super_admin') or public.alm_has_role('full_access'),false) then raise exception 'Administrator required';end if;
 select * into strict p from public.projects where id=pid for update;
 if coalesce(p.currency,'NGN') is distinct from previous or p.contract_value is distinct from previous_value
   or (details->>'currency') is not distinct from previous or details->>'currency' is null
   or jsonb_typeof(receipts) is distinct from 'object' or coalesce((details->>'contractValue')::numeric,-1)<0
 then raise exception 'Refresh the project and check the new contract value';end if;
 perform set_config('alm.currency_review',receipts::text,true);
 update public.projects set currency=details->>'currency',contract_value=(details->>'contractValue')::numeric,
 name=details->>'name',code=nullif(details->>'code',''),client=nullif(details->>'client',''),
 manager=nullif(details->>'manager',''),location=nullif(details->>'location',''),
 start_date=nullif(details->>'startDate','')::date,completion_date=nullif(details->>'completionDate','')::date,
 erp_go_live_date=nullif(details->>'erpGoLiveDate','')::date,previous_weekly_reports_archive=nullif(details->>'previousWeeklyReportsArchive',''),
 status=details->>'status',progress=(details->>'progress')::numeric,description=nullif(details->>'description','')
 where id=pid;
 if not found then raise exception 'Unable to update project';end if;
 perform set_config('alm.currency_review','',true);
 return true;
end $$;
revoke all on function public.alm_review_currency(uuid,text,numeric,jsonb,jsonb) from public,anon;
grant execute on function public.alm_review_currency(uuid,text,numeric,jsonb,jsonb) to authenticated;