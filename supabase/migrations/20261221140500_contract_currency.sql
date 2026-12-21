alter table public.payments
 add column receipt_currency text,
 add column receipt_amount numeric(18,2),
 add column exchange_rate numeric(14,6);

create function public.alm_guard_currency() returns trigger language plpgsql security definer set search_path='' as $$
declare c text;
begin
 if tg_table_name='projects' then
   if coalesce(new.currency,'NGN') not in ('NGN','USD') then raise exception 'Unsupported contract currency'; end if;
   if tg_op='UPDATE' and coalesce(new.currency,'NGN')<>coalesce(old.currency,'NGN') and exists(select 1 from public.payments where project_id=new.id) then
     raise exception 'Currency locked because payments exist';
   end if;
   return new;
 end if;
 select coalesce(currency,'NGN') into strict c from public.projects where id=new.project_id for share;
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
end $$;
revoke all on function public.alm_guard_currency() from public,anon,authenticated;
create trigger alm_project_fx before insert or update of currency on public.projects for each row execute function public.alm_guard_currency();
create trigger alm_payment_fx before insert or update on public.payments for each row execute function public.alm_guard_currency();

-- Extend the finance-only procedure in place, retaining its role check, revision and audit logic.
do $migration$
declare f text:=pg_get_functiondef('alm_finance_private.finance(text,uuid,text,jsonb)'::regprocedure);
begin
 f:=replace(f,'''payment_date'',p.payment_date::text),''summary''','''payment_date'',p.payment_date::text),''receiptCurrency'',p.receipt_currency,''receiptAmount'',p.receipt_amount::text,''exchangeRate'',p.exchange_rate::text,''summary''');
 f:=replace(f,'if k in (''invoice_date''',$code$if kind='payments' and k in ('receipt_currency','receipt_amount','exchange_rate') then
   if k='receipt_currency' and v not in ('USD','NGN') then raise exception 'Invalid currency';end if;
   if k='exchange_rate' and v !~ '^[0-9]{1,8}([.][0-9]{1,6})?$' then raise exception 'Invalid rate';end if;
   if k='receipt_amount' and v !~ '^[0-9]{1,16}([.][0-9]{1,2})?$' then raise exception 'Invalid amount';end if;
 elsif k in ('invoice_date'$code$);
 f:=replace(f,'(patch - array[''invoice_value'',''wht_amount'',''payment_received'',''payment_date''])','(patch - array[''invoice_value'',''wht_amount'',''payment_received'',''payment_date'',''receipt_currency'',''receipt_amount'',''exchange_rate''])');
 f:=replace(f,'update public.payments set invoice_value=', $code$update public.payments set
 receipt_currency=case when patch?'receipt_currency' then patch->>'receipt_currency' else receipt_currency end,
 receipt_amount=case when patch?'receipt_amount' then (patch->>'receipt_amount')::numeric else receipt_amount end,
 exchange_rate=case when patch?'exchange_rate' then (patch->>'exchange_rate')::numeric else exchange_rate end,invoice_value=$code$);
 if position('receiptCurrency' in f)=0 or position('Invalid rate' in f)=0 or position('receipt_currency=case' in f)=0 or position('''payment_date'',''receipt_currency''' in f)=0 then raise exception 'Unexpected finance procedure';end if;
 execute f;
end $migration$;