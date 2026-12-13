const view=document.querySelector('#view'),msg=document.querySelector('#message'),exit=document.querySelector('#exit');
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let account;
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Lagos'}).format(new Date());
async function api(action,data){
 const r=await fetch('/api/farm?action='+action,{method:data?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
 const result=(r.headers.get('content-type')||'').includes('application/json')?await r.json():{error:'Farm service is unavailable. Please try again.'};if(!r.ok){if(r.status===401&&account)login();throw Error(result.error||'Request failed.')}return result;
}
function submit(form,fn){
 form.onsubmit=async e=>{
  e.preventDefault();
  const button=form.querySelector('button[type=submit],button:not([type])');
  if(!button||button.disabled)return;
  const label=button.textContent;
  button.disabled=true;button.setAttribute('aria-busy','true');button.textContent='Please wait…';msg.textContent='';
  try{await fn(Object.fromEntries(new FormData(form)))}
  catch(e){msg.textContent=e.message}
  finally{button.disabled=false;button.removeAttribute('aria-busy');button.textContent=label}
 };
}
function login(){
 account=null;loadBrand();refreshNews(true);sessionStorage.removeItem('2lf-entry-context');exit.hidden=true;history.replaceState(null,'',location.pathname);
 view.innerHTML='<section class="panel login"><span class="eyebrow">FARM WORKSPACE</span><h1>Welcome back</h1><p class="sub">Sign in with your registered farm account.</p><div class="row" id="authModes"><button type="button" id="modePassword" aria-pressed="true">Password</button><button type="button" id="modeCode" aria-pressed="false">Worker code</button><button type="button" id="modeLink" aria-pressed="false">Email link</button></div><form id="loginForm"><label>Email address<input type="email" name="email" autocomplete="email" required maxlength="254"></label><label id="passwordField"><span id="credentialLabel">Password</span><input type="password" name="password" autocomplete="current-password" required></label><button type="submit">Sign in securely</button></form><p class="sub" id="authHint">Training package owners, open your invitation to set a password. Return here with your email and password.</p></section>';
 const signIn=view.firstElementChild;const frame=document.createElement('div');frame.className='loginframe';frame.innerHTML=fieldGuide();frame.append(signIn);view.append(frame);
 const form=view.querySelector('#loginForm'),field=form.querySelector('#passwordField');
 const pass=form.elements.namedItem('password'),send=form.querySelector('button[type=submit]');
 let mode='password';
 function displayMode(){
  field.hidden=mode==='link';pass.required=mode!=='link';
  pass.autocomplete=mode==='code'?'off':'current-password';
  document.querySelector('#credentialLabel').textContent=mode==='code'?'Private worker access code':'Password';
  send.textContent=mode==='password'?'Sign in securely':mode==='code'?'Sign in with worker code':'Send sign-in link';
  document.querySelector('#modePassword').setAttribute('aria-pressed',String(mode==='password'));
  document.querySelector('#modeCode').setAttribute('aria-pressed',String(mode==='code'));
  document.querySelector('#modeLink').setAttribute('aria-pressed',String(mode==='link'));
  document.querySelector('#authHint').textContent=mode==='password'?'Use the password for your existing account.':mode==='code'?'Ask the farm owner for your personal access code. Use your registered email and the code. No invitation email or Resend is required.':'Sign-in emails depend on the farm email provider; use a password or worker code if email is unavailable.';
  msg.textContent='';
 }
 document.querySelector('#modePassword').onclick=()=>{mode='password';displayMode()};
 document.querySelector('#modeCode').onclick=()=>{mode='code';displayMode()};
 document.querySelector('#modeLink').onclick=()=>{mode='link';displayMode()};
 submit(form,async d=>{
  if(mode==='password'||mode==='code'){
   account=await api('password',{email:d.email.trim(),password:d.password});
   await showWorkspace();
  }else{
   await api('signin',{email:d.email.trim()});
   msg.textContent='If this address is registered and email delivery is available, a sign-in link should arrive. Check spam or contact the farm administrator.';
  }
 });
}
function entry(view=document.querySelector("#view")){
 const units=[...account.units].sort((a,b)=>a==='BSF'?-1:b==='BSF'?1:a.localeCompare(b));
 view.innerHTML='<form class="panel"><div class="eyebrow">FARM OPERATIONS</div><h1>Daily farm record</h1><p>'+safe(account.name)+'</p><div class="row"><label>Assigned farm unit<select name="unit_code" required>'+units.map(u=>'<option>'+safe(u)+'</option>').join('')+'</select></label><label>Farm date<input type="date" name="farm_date" value="'+today()+'" max="'+today()+'" required></label></div><label>Record type<select name="kind">'+[['harvest','Harvest'],['expense','Expense / purchase'],['sale','Sale'],['feed_used','Feed used'],['mortality','Mortality']].map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label id="batchField">BSF batch<select name="batch_code"><option value="">Unassigned</option></select></label><label>Item or activity<input name="item" maxlength="160" required></label><label>Supplier or source<input name="supplier" maxlength="180"></label>'+priceFields()+'<label><span id="valueLabel"></span><input name="value" type="number" required></label><label id="measure">Unit of measure<select name="uom"></select></label><label>Purchase or activity details<textarea name="note" rows="6" maxlength="4000"></textarea></label><label>Receipt photo (optional)<input type="file" name="receipt" accept="image/*"></label><details><summary>Quick note to draft</summary><textarea name="quick" maxlength="1500" placeholder="Bought 3 bags of feed for ₦36,000"></textarea><button type="button" id="parseQuick">Draft entry</button><small>'+(account.aiEnabled?'Review the draft before submitting.':'AI service setup is pending.')+'</small></details><button type="submit">Submit record</button><p id="queueStatus" role="status"></p><button id="retrySync" type="button">Sync pending entries</button></form>';
 const shortcuts=document.createElement('nav');shortcuts.className='production-links';
 for(const [unit,key,label] of [['BSF','bsf','BSF production'],['Poultry','poultry','Poultry flocks']]){
  if(!account.units.includes(unit))continue;
  const button=document.createElement('button');button.innerHTML=farmIcon(key)+safe(label);
  button.onclick=()=>workerPage(key,true);shortcuts.append(button);
 }
 if(!account.owner)view.prepend(shortcuts);
 const badge=document.createElement('div');view.querySelector('[name=unit_code]').closest('label').append(badge);const unitPicker=view.querySelector('[name=unit_code]');const updateMark=()=>{badge.innerHTML=unitPicker.value?unitMark(unitPicker.value):''};unitPicker.addEventListener('change',updateMark);updateMark();
 const f=view.querySelector('form'),a=f.elements,financial=()=>['expense','sale'].includes(a.kind.value),price=bindPricing(f,financial);
 a.priceUom.querySelector('option[value="service"]')?.remove();for(const option of [...a.priceUom.options])if(option.value==='service')option.remove();
 function fields(){a.value.value='';price();document.querySelector('#valueLabel').textContent=financial()?'Total amount (₦)':'Quantity';a.value.step=a.kind.value==='mortality'?'1':financial()?'.01':'.001';a.value.min=a.value.step;document.querySelector('#measure').hidden=financial();a.uom.innerHTML=(a.kind.value==='mortality'?['head']:['kg','g','bag','tray','egg','head','piece','litre']).map(x=>'<option>'+x+'</option>').join('')}
 fields();wireExtras(f);a.kind.onchange=fields;const id=crypto.randomUUID();submit(f,async d=>{const fin=financial(),p=priceData(d);const result=await submitActivity({receipt:await receiptData(a.receipt.files[0]),batch_code:d.batch_code||null,client_entry_id:id,farm_date:d.farm_date,unit_code:d.unit_code,kind:d.kind,item:d.item.trim(),note:d.note,supplier:d.supplier,amount_ngn:fin?Number(d.value):null,quantity:fin?p.priceQty:Number(d.value),uom:fin?p.priceUom:d.uom,unit_price_ngn:fin?p.unitPrice:null});entry(view);msg.textContent='Record submitted.'});
}
function workerPage(key,push=false){
 const permitted={bsf:'BSF',poultry:'Poultry'};
 if(key!=='daily'&&!account.units.includes(permitted[key]))key='daily';
 if(push)history.pushState({worker:key},'','#'+key);
 if(key==='daily'){entry();return}
 view.innerHTML='<button id="returnDaily">← Daily records</button><section class="panel" id="unitLog"></section>';
 view.querySelector('#returnDaily').onclick=()=>history.state?.worker===key?history.back():workerPage('daily');
 productionPanel(view.querySelector('#unitLog'),key);
}
async function showWorkspace(){
 await brandReady;
 if(account.brand)applyBrand(account.brand);
 if(account.needs_password){
  exit.hidden=false;
  view.innerHTML='<section class="panel login"><span class="eyebrow">COMPANY OWNER</span><h1>Set up your business</h1><p>'+safe(business.name)+'</p><form><label>Create a password<input type="password" name="password" minlength="10" maxlength="256" required autocomplete="new-password"></label><label>Confirm password<input type="password" name="confirm" required autocomplete="new-password"></label><p>Use at least 10 characters. Next, add your company name and logo.</p><button type="submit">Open my company</button></form></section>';
  submit(view.querySelector('form'),async d=>{
   if(d.password!==d.confirm)throw Error('Passwords must match.');
   await api('setPassword',{password:d.password});
   account.needs_password=false;
   account.firstSetup=true;
   await showWorkspace();
  });
  return;
 }
 refreshNews(true);
 exit.hidden=false;msg.textContent='';if(!account.owner)sessionStorage.setItem('2lf-entry-context',JSON.stringify({id:account.id,name:account.name,units:account.units,owner:false,aiEnabled:false}));syncFarm().catch(e=>msg.textContent=e.message);
 if(account.owner){
  view.innerHTML='<section class="panel" role="status">Opening finance workspace…</section>';
  const r=await fetch('/api/farm?action=office',{cache:'no-store'});
  if(!r.ok)throw Error('Owner access is unavailable.');
  const url=URL.createObjectURL(await r.blob()),script=document.createElement('script');
  script.src=url;script.onload=()=>URL.revokeObjectURL(url);document.body.append(script);
  }else{
  history.replaceState({worker:'daily'},'',location.pathname);
  window.onpopstate=e=>{if(account&&!account.owner)workerPage(e.state?.worker||'daily')};entry();
 }
}
const brandReady=loadBrand();
async function boot(){
 const hash=new URLSearchParams(location.hash.slice(1)),token=hash.get('access_token');
 if(location.hash)history.replaceState(null,'',location.pathname);
 if(hash.has('error')){await brandReady;login();msg.textContent='The email link was invalid or expired. Request a new link.';return}
 if(hash.has('setup')){
  await brandReady;
  view.innerHTML='<section class="panel login"><span class="eyebrow">TRAINING PACKAGE</span><h1>Activate your company</h1><p>Open your private workspace to set your password and personalise your business.</p><form><button type="submit">Accept owner invitation</button></form></section>';
  submit(view.querySelector('form'),async()=>{
   account=await api('activate',{hash:hash.get('setup')});
   await showWorkspace();
  });
  return;
 }
 try{account=await api(token?'exchange':'session',token?{token}:undefined);await showWorkspace()}
 catch(e){await brandReady;if(!navigator.onLine&&!token){const saved=JSON.parse(sessionStorage.getItem('2lf-entry-context')||'null');if(saved?.id){account=saved;entry();msg.textContent='Offline entry. Saved records will sync when you reconnect.';return}}login();if(token||e.message!=='Sign in to continue.')msg.textContent=e.message}
}
exit.onclick=async()=>{try{await api('logout',{});sessionStorage.removeItem('2lf-entry-context');location.replace('/')}catch(e){msg.textContent=e.message}};
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});boot();

