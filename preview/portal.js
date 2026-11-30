const view=document.querySelector('#view'),msg=document.querySelector('#message'),exit=document.querySelector('#exit');
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let account;
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Lagos'}).format(new Date());
async function api(action,data){
 const r=await fetch('/api/farm?action='+action,{method:data?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
 const contentType=r.headers.get('content-type')||'';
 const result=contentType.includes('application/json')?await r.json():{error:'Farm service is temporarily unavailable. Please try again.'};
 if(!r.ok){if(r.status===401&&account)login();throw Error(result.error||'Request failed.')}return result;
}
function submit(form,fn){
 form.onsubmit=async e=>{
  e.preventDefault();
  const button=form.querySelector('button[type=submit],button:not([type])');
  if(!button||button.disabled)return;
  const originalLabel=button.textContent;
  button.disabled=true;
  button.setAttribute('aria-busy','true');
  button.textContent=originalLabel==='Send sign-in link'?'Sending sign-in link…':'Saving, please wait…';
  msg.textContent='';
  try{await fn(Object.fromEntries(new FormData(form)))}
  catch(e){msg.textContent=e.message}
  finally{button.disabled=false;button.removeAttribute('aria-busy');button.textContent=originalLabel}
 };
}
function login(){
 account=null;exit.hidden=true;history.replaceState(null,'',location.pathname);view.innerHTML='<form class="panel login"><span class="eyebrow">2LF INTEGRATED FARMS</span><h1>Farm sign-in</h1><p class="sub">Use the email address registered with the farm to receive a private sign-in link.</p><label>Email address<input type="email" name="email" autocomplete="email" required></label><button>Send sign-in link</button></form>';
 submit(view.querySelector('form'),async d=>{await api('signin',d);msg.textContent='Check your inbox for your sign-in link.'});
}
function entry(){
 const units=[...account.units].sort((a,b)=>a==='BSF'?-1:b==='BSF'?1:a.localeCompare(b));
 view.innerHTML='<form class="panel"><div class="eyebrow">WORKER WORKSPACE</div><h1>Daily farm record</h1><p>'+safe(account.name)+'</p><div class="row"><label>Assigned farm unit<select name="unit_code" required>'+units.map(u=>'<option>'+safe(u)+'</option>').join('')+'</select></label><label>Farm date<input type="date" name="farm_date" value="'+today()+'" max="'+today()+'" required></label></div><label>Record type<select name="kind">'+[['harvest','Harvest'],['expense','Expense / purchase'],['sale','Sale'],['feed_used','Feed used'],['mortality','Mortality']].map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>Item or activity<input name="item" maxlength="160" required></label><label>Supplier or source<input name="supplier" maxlength="180"></label>'+priceFields()+'<label><span id="valueLabel"></span><input name="value" type="number" required></label><label id="measure">Unit of measure<select name="uom"></select></label><label>Purchase or activity details<textarea name="note" rows="6" maxlength="4000"></textarea></label><button>Submit record</button></form>';
 const f=view.querySelector('form'),a=f.elements,financial=()=>['expense','sale'].includes(a.kind.value),price=bindPricing(f,financial);
 a.priceUom.querySelector('option[value="service"]')?.remove();for(const option of [...a.priceUom.options])if(option.value==='service')option.remove();
 function fields(){a.value.value='';price();document.querySelector('#valueLabel').textContent=financial()?'Total amount (₦)':'Quantity';a.value.step=a.kind.value==='mortality'?'1':financial()?'.01':'.001';a.value.min=a.value.step;document.querySelector('#measure').hidden=financial();a.uom.innerHTML=(a.kind.value==='mortality'?['head']:['kg','g','bag','tray','egg','head','piece','litre']).map(x=>'<option>'+x+'</option>').join('')}
 fields();a.kind.onchange=fields;const id=crypto.randomUUID();submit(f,async d=>{const fin=financial(),p=priceData(d);await api('record',{client_entry_id:id,farm_date:d.farm_date,unit_code:d.unit_code,kind:d.kind,item:d.item.trim(),note:d.note,supplier:d.supplier,amount_ngn:fin?Number(d.value):null,quantity:fin?p.priceQty:Number(d.value),uom:fin?p.priceUom:d.uom,unit_price_ngn:fin?p.unitPrice:null});entry();msg.textContent='Record submitted.'});
}
async function boot(){
 const hash=new URLSearchParams(location.hash.slice(1)),token=hash.get('access_token');
 if(location.hash)history.replaceState(null,'',location.pathname);
 try{account=await api(token?'exchange':'session',token?{token}:undefined);exit.hidden=false;msg.textContent='';
 if(account.owner){const r=await fetch('/api/farm?action=office',{cache:'no-store'});if(!r.ok)throw Error('Owner access is unavailable.');const url=URL.createObjectURL(await r.blob());const script=document.createElement('script');script.src=url;script.onload=()=>URL.revokeObjectURL(url);document.body.append(script)}
 else entry();
 }catch(e){login();if(token||e.message!=='Sign in to continue.')msg.textContent=e.message}
}
exit.onclick=async()=>{try{await api('logout',{});location.replace('/')}catch(e){msg.textContent=e.message}};
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});boot();
