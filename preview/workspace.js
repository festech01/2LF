
const byId=id=>document.getElementById(id);
const skeleton='<div class="skeleton" role="status" aria-label="Loading"><i></i><i></i><i></i></div>';
const glyph={
 menu:'M3 5h18M3 12h18M3 19h18',tasks:'M9 3h6v4H9z M8 5H5v16h14V5h-3M8 14l3 3 5-6',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9 9a3 3 0 1 1 4 3l-1 2M12 17v.1',
 install:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',worker:'M4 20v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 scan:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M2 12h20',daily:'M12 4v16M4 12h16'
};
function icon(key){
 if(!glyph[key])return farmIcon(key);
 return `<svg class="nav-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${glyph[key]}"/></svg>`;
}
byId('installFarm').innerHTML=icon('install')+'Install App';
function authScreen(role='owner',mode='password'){
 const worker=role==='worker',signup=mode==='signup',link=mode==='link';
 const title=signup?'Create an owner account':worker?'Worker sign in':'Welcome back';
 const subtitle=signup?'Verify your email, then set up your farm.':worker?'Use the email your farm owner invited.':'Sign in to manage your farm.';
 view.innerHTML=`<div class="loginframe">
  <section class="intro">
   <h1>Your farm, <br><em>in one place.</em></h1>
   <p>Plan daily work, track stock and see what each farm earns, from the field to the office.</p>
   <img src="/field-art/landscape.webp" alt="Sunrise over cultivated farmland">
  </section>
  <section class="panel login">
   <div class="switch"><button data-role="owner" aria-pressed="${!worker}">Business owner</button><button data-role="worker" aria-pressed="${worker}">Worker</button></div>
   <h2>${title}</h2><p class="sub">${subtitle}</p>
   <button class="google"><span class="google-g" aria-hidden="true">G</span>Continue with Google</button>
   <div class="divider">or ${signup?'register':'sign in'} with email</div>
   <form id="loginForm">
    <label>Email address<input required name="email" type="email" autocomplete="email" placeholder="you@example.com" maxlength="254"></label>
    ${link?'':`<label>${worker?'Password or worker code':'Password'}<input required type="password" name="password" placeholder="${signup?'At least 10 characters':'Enter your password'}" autocomplete="${signup?'new':'current'}-password" minlength="${signup?10:1}" maxlength="256"></label>`}
    <button type="submit">${link?'Send email link':signup?'Create account':'Sign In'} →</button>
   </form>
   <div class="notice" role="status"></div>
   <div class="foot">${worker?'':signup?'Already registered?':'New to DYN?'}${worker?'':`<button class="link" id="newOwner">${signup?'Sign in':'Create owner account'}</button>`}</div>
   ${signup?'':`<div class="foot"><button class="link" id="emailLink">${link?'Use a password':'Sign in with an email link'}</button></div>`}
  </section></div>`;
 const form=byId('loginForm'),notice=view.querySelector('.notice');
 function change(next,method){
  const email=form.elements.email.value;
  authScreen(next,method);
  byId('loginForm').elements.email.value=email;
 }
 view.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>change(b.dataset.role,'password'));
 if(!worker)byId('newOwner').onclick=()=>change(role,signup?'password':'signup');
 if(!signup)byId('emailLink').onclick=()=>change(role,link?'password':'link');
 view.querySelector('.google').onclick=async e=>{
  const b=e.currentTarget;
  b.disabled=true;
  try{
   const result=await api('google',{role});
   sessionStorage.setItem('dyn-role',role);
   location.assign(result.url);
  }catch(error){notice.textContent=error.message;b.disabled=false}
 };
 submit(form,async d=>{
  notice.textContent='';
  sessionStorage.setItem('dyn-role',role);
  try{
   const result=await api(link?'signin':signup?'register':'password',{...d,email:d.email.trim(),role});
   if(result.ok){notice.textContent='Check your inbox and spam folder. Open the verification link to continue.';return}
   account=result;
   await showWorkspace();
  }catch(e){notice.textContent=e.message}
 });
}
function onboarding(){
 view.innerHTML=`<section class="panel login"><h1>Set up your workspace</h1>
 <p>Signed in as ${safe(account.email)}</p><div id="invites"></div>
 <form><label>Business name<input name="name" required maxlength="80" placeholder="Your farm name"></label>
 <label>Plan<select name="plan"><option>Normal</option><option>Standard</option><option>Multi-Purpose</option></select></label>
 <p class="sub">Save your plan preference. No payment is taken.</p>
 <button type="submit">Create my business</button></form></section>`;
 for(const invitation of account.invitations){
  const item=document.createElement('article');
  item.className='entry';
  item.innerHTML=`<strong>${safe(invitation.company)}</strong><p>${safe(invitation.units.join(', '))}</p><button>Accept worker invitation</button>`;
  item.querySelector('button').onclick=async e=>{
   e.target.disabled=true;
   try{await api('join',{id:invitation.id});location.reload()}catch(error){e.target.disabled=false;msg.textContent=error.message}
  };
  byId('invites').append(item);
 }
 if(account.invitations.length||sessionStorage.getItem('dyn-role')==='worker'){
  view.querySelector('form').remove();
  view.querySelector('h1').textContent='Worker invitations';
  if(!account.invitations.length)byId('invites').textContent='No active invitation found. Ask your owner to invite this exact email, then sign in again.';
  return;
 }
 submit(view.querySelector('form'),async d=>{await api('startBusiness',d);location.reload()});
}
function accountHeader(){
 byId('publicHelp').hidden=true;
 byId('profile').hidden=false;
 byId('profileName').textContent=account.name||'Account';
 byId('initials').textContent=(account.name||account.email||'D').slice(0,1).toUpperCase();
 byId('role').textContent=account.setup?'Verified account':account.owner?'Owner · '+(account.plan||'Normal'):'Worker';
 byId('profileHelp').onclick=()=>{byId('profile').open=false;helpDialog()};
 exit.hidden=false;
}
document.addEventListener('click',e=>{if(!byId('profile').contains(e.target))byId('profile').open=false});
byId('publicHelp').onclick=()=>helpDialog();
function helpDialog(){
 const dialog=byId('helpDialog');
 dialog.innerHTML='<button class="close">Close</button><div></div>';
 dialog.querySelector('button').onclick=()=>dialog.close();
 helpPanel(dialog.querySelector('div'));
 dialog.showModal();
}
function shellLayout(groups,labels,tab,go){
 const primary=account.owner?['overview','sections','tasks','operations','reports']:['daily','tasks','help'];
 const short={sections:'Farms',operations:'Inventory',tasks:'Tasks',daily:'Record',help:'Help'};
 const nav=(key,mobile=false)=>`<button data-tab="${key}" title="${labels[key]}" aria-label="${labels[key]}" aria-current="${key===tab?'page':'false'}">${icon(key)}<span>${mobile&&short[key]||labels[key]}</span></button>`;
 view.innerHTML=`<div class="finance-shell ${localStorage.getItem('dyn-collapse')==='yes'?'compact':''}">
 <aside class="panel finance-sidebar" id="sidebar">
 <button id="toggleMenu" aria-label="Toggle sidebar">${icon('menu')}<span>Menu</span></button>
 <nav aria-label="Workspace">${groups.map(([name,keys])=>`<section><small>${name}</small>${keys.map(k=>nav(k)).join('')}</section>`).join('')}</nav></aside>
 <div class="finance-page"><div class="routebar"><button id="routeBack">← Back</button><button id="routeHome">${account.owner?'Overview':'Daily record'}</button><span>${labels[tab]}</span></div><section class="panel" id="officeContent"></section></div>
 <nav class="bottom-nav" aria-label="Quick access">${primary.map(k=>nav(k,true)).join('')}<button id="moreMenu">${icon('menu')}More</button></nav></div>`;
 const sidebar=byId('sidebar'),frame=view.firstElementChild;
 byId('toggleMenu').onclick=()=>{
  if(matchMedia('(max-width:900px)').matches){sidebar.classList.remove('open');return}
  localStorage.setItem('dyn-collapse',frame.classList.toggle('compact')?'yes':'no');
 };
 byId('moreMenu').onclick=()=>sidebar.classList.toggle('open');
 view.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{go(button.dataset.tab);window.scrollTo(0,0)});
 byId('routeHome').onclick=()=>go(primary[0]);
 byId('routeBack').onclick=()=>history.state?.depth?history.back():go(primary[0]);
 return byId('officeContent');
}

async function tasksPanel(content){
 content.innerHTML=skeleton;
 try{
  const tasks=await api('tasks');
  if(!content.isConnected)return;
  content.innerHTML=`<h1>Daily tasks</h1><p class="sub">Tasks are shared with the workers assigned to each farm or plot.</p>
  ${account.owner?`<form><label>Task<input name="title" maxlength="250" required></label>
  <div class="row"><label>Farm or plot<select name="unit_code">${account.units.map(x=>`<option>${safe(x)}</option>`).join('')}</select></label>
  <label>Due date<input name="due_on" type="date" value="${today()}" required></label></div>
  <button type="submit">Assign task</button></form>`:''}
  <h2>${tasks.filter(x=>!x.done).length} open tasks</h2>`;
  if(account.owner)submit(content.querySelector('form'),async d=>{await api('tasks',d);tasksPanel(content)});
  for(const task of tasks){
   const row=document.createElement('article');
   row.className='entry';
   const overdue=!task.done&&task.due_on<today();
   row.innerHTML=`<strong>${safe(task.title)}</strong><small class="${overdue?'loss':''}">${safe(task.unit_code)} · ${task.done?'Completed':overdue?'Overdue':'Due'} ${safe(task.due_on)}</small><button>${task.done?'Reopen':'Mark complete'}</button>`;
   row.querySelector('button').onclick=async e=>{
    e.target.disabled=true;
    try{await api('tasks',{id:task.id,done:!task.done});tasksPanel(content)}
    catch(error){msg.textContent=error.message;e.target.disabled=false}
   };
   content.append(row);
  }
 }catch(e){content.textContent=e.message}
}
async function helpPanel(content){
 content.innerHTML=`<h2>Help & support</h2>
 <details open><summary>Animal health contacts</summary>
 <p>National Veterinary Research Institute, Vom, Nigeria</p>
 <p><a href="tel:+2349058777764">0905 877 7764</a> · <a href="tel:+2348111118533">0811 111 8533</a></p>
 <small>Office enquiries. For urgent animal care, call your local veterinarian.</small>
 <a href="https://nvri.gov.ng/contact" target="_blank" rel="noopener">Official contact page ↗</a></details>
 <details><summary>Account help</summary><p>Owners can register using email and open the verification link. Workers should sign in with their invited address and accept their team invitation. Use a separate email for a different business.</p></details>`;
 if(!account||account.setup){content.insertAdjacentHTML('beforeend','<p>Sign in to send a support request to DYN.</p>');return}
 if(!account.platform){
  content.insertAdjacentHTML('beforeend',`<form><label>Subject<input name="topic" maxlength="100" required></label><label>How can we help?<textarea name="message" rows="4" maxlength="2000" required></textarea></label><button type="submit">Send to DYN support</button></form>`);
  submit(content.querySelector('form'),async d=>{await api('support',d);helpPanel(content)});
 }
 const list=document.createElement('section');
 content.append(list);
 list.innerHTML='<h2>Support requests</h2>';
 try{
  for(const t of await api('support')){
   const row=document.createElement('article');row.className='entry';
   row.innerHTML=`<b>${safe(t.topic)}</b><small>${safe(t.created_at.slice(0,10))} · ${t.reply?'Answered':'Awaiting reply'}</small><p>${safe(t.message)}</p>${t.reply?`<p>Support · ${safe(t.reply)}</p>`:''}`;
   if(account.platform){
    row.insertAdjacentHTML('beforeend',`<form><label>Reply<textarea required name="reply" maxlength="2000">${safe(t.reply)}</textarea></label><button type="submit">Save reply</button></form>`);
    submit(row.querySelector('form'),async d=>{await api('support',{...d,id:t.id});helpPanel(content)});
   }
   list.append(row);
  }
 }catch(e){list.textContent=e.message}
}
async function teamInvites(content){
 const region=document.createElement('section');
 content.append(region);
 try{
  const invites=await api('invitations');
  if(!invites.length)return;
  region.innerHTML='<h2>Pending invitations</h2>';
  for(const item of invites){
   const row=document.createElement('article');
   row.className='entry';
   row.innerHTML=`<strong>${safe(item.display_name)}</strong><small>${safe(item.email)} · Expires ${safe(item.expires_at.slice(0,10))}</small><button>Copy worker sign-in link</button> <button>Cancel invitation</button>`;
   row.querySelector('button').onclick=async e=>{
    const url=location.origin+'/#worker';
    try{await navigator.clipboard.writeText(url);e.target.textContent='Copied'}catch{row.append(url)}
   };
   row.lastElementChild.onclick=async()=>{
    try{await api('invitations',{id:item.id});row.remove()}catch(error){msg.textContent=error.message}
   };
   region.append(row);
  }
 }catch(e){region.textContent=e.message}
}
function scanControls(form){
 const box=document.createElement('details');
 box.innerHTML=`<summary>${icon('scan')} Scan a receipt</summary><p class="sub">Choose a receipt photo above. Scanning sends it to OpenAI. Review the draft before submitting.</p>
 <button type="button" ${account.aiEnabled?'':'disabled'}>Read photo</button><p role="status">${account.aiEnabled?'':'Scanning requires the farm service’s OpenAI configuration. You can still attach and enter receipts manually.'}</p>`;
 form.querySelector('[name=receipt]').closest('label').after(box);
 const status=box.querySelector('[role=status]'),button=box.querySelector('button'),f=form.elements;
 button.onclick=async()=>{
  const file=f.receipt.files[0];
  if(!file){status.textContent='Choose a photo first.';return}
  button.disabled=true;
  status.textContent='Reading receipt…';
  try{
   const d=await api('scan',{image:await receiptData(file)});
   if(f.receipt.files[0]!==file)return;
   status.textContent=[d.item,d.supplier,d.farm_date,d.amount_ngn?`₦${d.amount_ngn}`:'Amount unclear'].filter(Boolean).join(' · ');
   const use=document.createElement('button');use.type='button';use.textContent='Apply draft to form';
   status.append(document.createElement('br'),use);
   use.onclick=()=>{
    f.kind.value='expense';f.priceQty.value='';f.unitPrice.value='';
    f.kind.dispatchEvent(new Event('change'));
    f.item.value=d.item||'';f.supplier.value=d.supplier||'';f.value.value=d.amount_ngn||'';
    f.farm_date.value=d.farm_date||'';
    f.farm_date.dispatchEvent(new Event('change'));
    status.textContent='Review the farm, date, description and total, then select Submit record.';
    f.item.focus();
   };
  }catch(e){status.textContent=e.message}finally{button.disabled=false}
 };
}
