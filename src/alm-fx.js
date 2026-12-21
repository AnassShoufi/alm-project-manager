// A receipt is credited in USD. Preserve the actual cash and its own rate.
(function(root){
  function units(raw, digits){
    const s=String(raw??'').trim();
    if(!/^\d{1,14}(?:\.\d+)?$/.test(s)) throw Error('Enter a positive decimal amount without commas.');
    const [a,b='']=s.split('.');
    if(b.length>digits) throw Error('Use up to '+digits+' decimal places.');
    return BigInt(a+b.padEnd(digits,'0'));
  }
  function money(n){
    if(n>9007199254740991n) throw Error('Amount too large.');
    return Number(n)/100;
  }
  const round=(a,b)=>(a+b/2n)/b;
  function calculate(currency,basis,value,rate){
    const cents=units(value,2);
    if(currency==='USD')return {paymentReceived:money(cents),receiptCurrency:'USD',receiptAmount:money(cents),exchangeRate:null};
    const r=units(rate,6);
    if(currency!=='NGN'||!['USD','NGN'].includes(basis)||!r||r>=100000000000000n)throw Error('Enter a valid NGN per USD rate above zero.');
    const usd=basis==='USD'?cents:round(cents*1000000n,r);
    const ngn=basis==='NGN'?cents:round(cents*r,1000000n);
    if(cents&&(!usd||!ngn))throw Error('Amount rounds to zero.');
    return {paymentReceived:money(usd),receiptCurrency:'NGN',receiptAmount:money(ngn),exchangeRate:Number(r)/1e6};
  }
  const fmt=x=>Number(x||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  function description(p){
    return 'USD '+fmt(p.paymentReceived)+(p.receiptCurrency==='NGN'?' · ₦'+fmt(p.receiptAmount)+' @ '+Number(p.exchangeRate)+' NGN/USD':'');
  }
  function editor(p,done){
    const d=document.createElement('dialog');
    d.style.cssText='width:min(410px,92vw);border:none;border-radius:16px;padding:24px;color:#122746;box-shadow:0 14px 60px #10244344';
    d.innerHTML='<form style="display:grid;gap:12px"><strong style="font-size:19px">Payment received · USD contract</strong><label>Payment currency<select><option value="NGN">NGN · Naira</option><option value="USD">USD · Dollar</option></select></label><label>Enter amount in<select><option>USD</option><option>NGN</option></select></label><label>Amount<input inputmode="decimal" required></label><label>Exchange rate · NGN per 1 USD<input inputmode="decimal" placeholder="e.g. 1500"></label><output aria-live="polite" style="padding:12px;background:#edf6ff;line-height:1.6"></output><div style="display:flex;justify-content:space-between"><button type="button">Cancel</button><button style="background:#1267ac;color:white">Apply payment</button></div></form>';
    document.body.append(d);
    const f=d.querySelector('form'),[currency,basis,amount,rate,out,cancel,save]=f.elements;
    for(const i of [currency,basis,amount,rate,cancel,save])i.style.cssText+=';display:block;border:1px solid #ccd7e4;border-radius:7px;padding:9px;margin-top:5px;font:inherit;'+(i.tagName==='BUTTON'?'cursor:pointer':'width:100%;box-sizing:border-box');
    currency.value=p.receiptCurrency||'NGN';
    basis.value=p.receiptCurrency==='NGN'?'NGN':'USD';
    amount.value=(basis.value==='NGN'?p.receiptAmount:p.paymentReceived)||'';
    rate.value=p.exchangeRate||'';
    let next;
    function preview(){
      const direct=currency.value==='USD';
      basis.parentElement.hidden=rate.parentElement.hidden=direct;
      next=null;
      try{next=calculate(currency.value,basis.value,amount.value,rate.value);out.textContent=description(next)}
      catch(e){out.textContent=e.message}
      save.disabled=!next;
    }
    currency.onchange=()=>{basis.value='USD';amount.value='';preview()};
    basis.onchange=()=>{amount.value='';preview()};
    f.oninput=preview;cancel.onclick=()=>d.close();d.onclose=()=>d.remove();
    f.onsubmit=e=>{e.preventDefault();preview();if(next){done(next);d.close()}};
    preview();d.showModal();amount.focus();
  }
  root.almFX={calculate,description,editor};
})(globalThis);
