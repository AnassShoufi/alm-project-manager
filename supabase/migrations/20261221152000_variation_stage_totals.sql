alter table public.variation_payment_stages add column receipt_currency text, add column receipt_amount numeric(18,2), add column exchange_rate numeric(14,6);
CREATE OR REPLACE FUNCTION public.alm_guard_currency()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c text;
begin
 if tg_table_name='projects' then
   if coalesce(new.currency,'NGN') not in ('NGN','USD') then raise exception 'Unsupported contract currency'; end if;
   if tg_op='UPDATE' and coalesce(new.currency,'NGN')<>coalesce(old.currency,'NGN') and exists(select 1 from public.payments where project_id=new.id) then
     raise exception 'Currency locked because payments exist';
   end if;
   return new;
 end if;
 if tg_table_name='variation_payment_stages' then
  select coalesce(p.currency,'NGN') into strict c from public.projects p join public.variations v on v.project_id=p.id where v.id=new.variation_id for share of p;
 else
  select coalesce(currency,'NGN') into strict c from public.projects where id=new.project_id for share;
 end if;
 if c='NGN' then
   if new.exchange_rate is not null or new.receipt_amount is not null or new.receipt_currency is not null then raise exception 'NGN contracts do not use FX'; end if;
 elsif new.receipt_currency is null and new.exchange_rate is null and new.receipt_amount is null and coalesce(new.payment_received,0)=0 then
   return new;
 elsif new.payment_received is null or new.payment_received<0 or new.receipt_amount is null or new.receipt_amount<0 then
   raise exception 'Invalid receipt amount';
 elsif new.receipt_currency='USD' then
   if new.exchange_rate is not null or new.receipt_amount<>new.payment_received then raise exception 'USD payment mismatch';end if;
 elsif new.receipt_currency='NGN' then
   if new.exchange_rate is null or not(new.exchange_rate>0 and new.exchange_rate<100000000) or
      (new.receipt_amount=0)<>(new.payment_received=0) or
      (round(new.receipt_amount/new.exchange_rate,2)<>new.payment_received and round(new.payment_received*new.exchange_rate,2)<>new.receipt_amount)
   then raise exception 'Invalid NGN per USD rate or receipt mismatch';end if;
 else raise exception 'Select payment currency';end if;
 return new;
end $function$
;
create trigger alm_stage_currency before insert or update on public.variation_payment_stages for each row execute function public.alm_guard_currency();

create function public.alm_rollup_variation() returns trigger language plpgsql security definer set search_path='' as $$
declare parent uuid;
begin
 if tg_op='UPDATE' and new.variation_id is distinct from old.variation_id then raise exception 'Moving a stage between variations is not supported';end if;
 parent:=case when tg_op='DELETE' then old.variation_id else new.variation_id end;
 perform 1 from public.variations where id=parent for update;
 if found then
 update public.variations v set submitted_value=s.gross,wht_amount=s.tax
 from (select coalesce(sum(invoice_value),0) gross,coalesce(sum(wht_amount),0) tax from public.variation_payment_stages where variation_id=parent) s
 where v.id=parent and (v.submitted_value,v.wht_amount) is distinct from (s.gross,s.tax);
 end if;
 return null;
end $$;
revoke all on function public.alm_rollup_variation() from public,anon,authenticated;
create trigger alm_stage_totals after insert or update of invoice_value,wht_amount,variation_id or delete on public.variation_payment_stages for each row execute function public.alm_rollup_variation();

create function public.alm_check_variation_totals() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.variation_payment_stages where variation_id=new.id group by variation_id
 having sum(invoice_value)<>new.submitted_value or sum(wht_amount)<>new.wht_amount) then
 raise exception 'Edit invoices and WHT in the payment stages';end if;
 return new;
end $$;
revoke all on function public.alm_check_variation_totals() from public,anon,authenticated;
create trigger alm_check_totals before update of submitted_value,wht_amount on public.variations for each row execute function public.alm_check_variation_totals();
CREATE OR REPLACE FUNCTION public.alm_apply_currency_review()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 r record; rec jsonb; plan jsonb; fx numeric;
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
 plan:=nullif(current_setting('alm.stage_review',true),'')::jsonb;
 for r in select * from public.variation_payment_stages where variation_id in(select id from public.variations where project_id=new.id) order by id for update loop
   rec:=plan->('stage:'||r.id::text);
   if rec is null and r.invoice_value=0 and r.wht_amount=0 and r.payment_received=0 and r.receipt_currency is null then continue;end if;
   if rec is null or (rec->>'invoice')::numeric is distinct from coalesce(r.invoice_value,0)
    or (rec->>'wht')::numeric is distinct from coalesce(r.wht_amount,0)
    or (rec->>'received')::numeric is distinct from coalesce(r.payment_received,0)
    or (rec->>'cash')::numeric is distinct from r.receipt_amount
    or (rec->>'previousRate')::numeric is distinct from r.exchange_rate
    or rec->>'paidIn' is distinct from r.receipt_currency
   then raise exception 'Payment changed. Refresh and review the rates again.';end if;
   if coalesce(r.invoice_value,0)=0 and coalesce(r.wht_amount,0)=0 and coalesce(r.payment_received,0)=0 then
     update public.variation_payment_stages set exchange_rate=null,receipt_currency=null,receipt_amount=null where id=r.id;
     continue;
   end if;
   fx:=(rec->>'rate')::numeric;
   if fx is null or not(fx>0 and fx<100000000) or round(fx,6)<>fx then raise exception 'Enter a positive NGN per USD rate for each payment';end if;
   archive:=archive||jsonb_build_array(rec||jsonb_build_object('stage',r.id));
   if dest='USD' then
     update public.variation_payment_stages set invoice_value=round(invoice_value/fx,2),wht_amount=round(wht_amount/fx,2),
       payment_received=round(coalesce(payment_received,0)/fx,2),receipt_currency='NGN',
       receipt_amount=coalesce(payment_received,0),exchange_rate=fx where id=r.id;
   else
     if r.receipt_currency='NGN' and r.exchange_rate is distinct from fx then raise exception 'Keep the recorded exchange rate';end if;
     update public.variation_payment_stages set invoice_value=round(invoice_value*fx,2),wht_amount=round(wht_amount*fx,2),
       payment_received=case when receipt_currency='NGN' then receipt_amount else round(payment_received*fx,2) end,
       receipt_currency=null,receipt_amount=null,exchange_rate=null where id=r.id;
   end if;
 end loop;
 if plan is not null and (select count(*) from jsonb_object_keys(plan))<>(select count(*) from public.variation_payment_stages where variation_id in(select id from public.variations where project_id=new.id)) then raise exception 'Payments changed. Refresh before saving.';end if;

 insert into alm_finance_private.currency_history(project_id,actor,old_currency,new_currency,old_value,new_value,receipts)
 values(new.id,auth.uid(),src,dest,old.contract_value,new.contract_value,archive);
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.alm_review_currency(pid uuid, previous text, previous_value numeric, details jsonb, receipts jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare p public.projects%rowtype;
begin
 if not coalesce(public.alm_has_role('super_admin') or public.alm_has_role('full_access'),false) then raise exception 'Administrator required';end if;
 select * into strict p from public.projects where id=pid for update;
 if coalesce(p.currency,'NGN') is distinct from previous or p.contract_value is distinct from previous_value
   or (details->>'currency') is not distinct from previous or details->>'currency' is null
   or jsonb_typeof(receipts) is distinct from 'object' or coalesce((details->>'contractValue')::numeric,-1)<0
 then raise exception 'Refresh the project and check the new contract value';end if;
 perform set_config('alm.stage_review',(details->'stageReview')::text,true);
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
end $function$
;

do $migration$
declare f text:=pg_get_functiondef('alm_finance_private.finance(text,uuid,text,jsonb)'::regprocedure);
begin
 f:=replace(f,'''kind'',''variations'',''id'',p.id','''kind'',''variations'',''derived'',exists(select 1 from public.variation_payment_stages s where s.variation_id=p.id),''id'',p.id');
 f:=replace(f,'''received_date'',p.received_date::text),''summary''','''received_date'',p.received_date::text),''receiptCurrency'',p.receipt_currency,''receiptAmount'',p.receipt_amount::text,''exchangeRate'',p.exchange_rate::text,''summary''');
 f:=replace(f,'if kind=''payments'' and k in','if kind in (''payments'',''variation_payment_stages'') and k in');
 f:=replace(f,'(patch - array[''invoice_value'',''wht_amount'',''payment_received'',''invoice_date'',''received_date''])','(patch - array[''invoice_value'',''wht_amount'',''payment_received'',''invoice_date'',''received_date'',''receipt_currency'',''receipt_amount'',''exchange_rate''])');
 f:=replace(f,'update public.variation_payment_stages set invoice_value=', $code$update public.variation_payment_stages set
 receipt_currency=case when patch?'receipt_currency' then patch->>'receipt_currency' else receipt_currency end,
 receipt_amount=case when patch?'receipt_amount' then (patch->>'receipt_amount')::numeric else receipt_amount end,
 exchange_rate=case when patch?'exchange_rate' then (patch->>'exchange_rate')::numeric else exchange_rate end,invoice_value=$code$);
 if position('''derived''' in f)=0 or position('''received_date'',''receipt_currency''' in f)=0 or position('p.received_date::text),''receiptCurrency''' in f)=0 then raise exception 'Finance definition mismatch';end if;
 execute f;
end $migration$;