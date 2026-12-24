module.exports=async function openOffice(){
 let tab='overview',from='',to='',unit='',worker='',data,editing=null,member=null,issuedAccess=null;
 const money=n=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(n||0);
 const selected=()=>data.records.filter(r=>(!from||r.farm_date>=from)&&(!to||r.farm_date<=to)&&(!unit||r.unit_code===unit)&&(!worker||r.submitted_by===worker));
 const labels={tasks:'Daily Tasks',help:'Help & support',news:'Announcements',sections:'Farms / Plots',overview:'Overview',bsf:'BSF production',poultry:'Poultry flocks',ledger:'Ledger & finances',operations:'Inventory',reports:'Reports',team:'Workers & invitations',history:'Audit history',entry:'Record activity',branding:'Company branding',reconcile:'Bank & cash',trainees:'Trainee companies'};
 const option=(v,selected)=>'<option '+(selected?'selected':'')+'>'+safe(v)+'</option>';
 const person=id=>data.team.find(s=>s.id===id)?.display_name||id;
 const groups=[['Workspace',['overview','sections','tasks','operations','reports']],['Operations',['entry','bsf','poultry','ledger','reconcile']],['Administration',['news','team','trainees','history','branding','help']]];
 if(!account.platform){
  delete labels.trainees;
  for(const group of groups)group[1]=group[1].filter(key=>key!=='trainees');
 }
 let generation=0;
 function go(next,push=true){
  if(!Object.hasOwn(labels,next))next='overview';
  if(push&&next!==tab)history.pushState({office:next,depth:(history.state?.depth||0)+1},'','#'+next);
  tab=next;editing=null;member=null;issuedAccess=null;msg.textContent='';
  load();
 }
 function shell(){
  const content=shellLayout(groups,labels,tab,go);
  if(editing||member)byId('routeBack').onclick=()=>{editing=null;member=null;render()};
  return content;
 }
 async function load(){
  const n=++generation,content=shell();
  if(['help','tasks','news','sections','bsf','poultry','branding','entry','reconcile','trainees'].includes(tab)){render(content);return}
  content.innerHTML=skeleton;
  try{const result=await api('data&section='+tab);if(n!==generation||!content.isConnected)return;data=result;render(content)}
  catch(e){if(content.isConnected){content.textContent=e.message;const retry=document.createElement('button');retry.textContent='Try again';retry.onclick=load;content.append(retry)}}
 }
 function render(content=shell()){
  if(tab==='tasks'){tasksPanel(content);return}
  if(tab==='help'){helpPanel(content);return}
  if(tab==='news'){newsEditor(content);return}
  if(tab==='sections'){sectionEditor(content,go);return}
  if(tab==='trainees'){traineePanel(content);return}
  if(tab==='reconcile'){openReconciliation(content);return}
  if(tab==='branding'){brandReady.then(()=>{if(content.isConnected)brandingEditor(content,draft=>api('saveBrand',draft))});return}
  if(tab==='entry'){entry(content);return}
  if(tab==='bsf'||tab==='poultry'){productionPanel(content,tab);return}
  if(tab==='overview'){
   const rows=data.records.filter(r=>!r.voided&&r.farm_date.slice(0,7)===today().slice(0,7));
   const lost=rows.filter(r=>r.kind==='mortality').reduce((n,r)=>n+Number(r.quantity),0);
   const total=(list,kind)=>list.reduce((n,r)=>n+(r.kind===kind?Number(r.amount_ngn):0),0);
   const revenue=total(rows,'sale'),expenses=total(rows,'expense');
   const profits=account.units.filter(u=>u!=='Store').map(u=>{const list=rows.filter(r=>r.unit_code===u);return [u,total(list,'sale')-total(list,'expense')]});
   const max=Math.max(1,...profits.map(x=>Math.abs(x[1])));
   const recent=[...data.records].sort((a,b)=>b.farm_date.localeCompare(a.farm_date)).slice(0,3);
   content.innerHTML='<span class="eyebrow">MONTH TO DATE</span><h1>Financial overview</h1><p>As of '+safe(today())+'</p><div class="kpis">'+[[revenue<expenses?'Net loss':'Net profit',money(Math.abs(revenue-expenses))],['Revenue',money(revenue)],['Expenses',money(expenses)],['Profit margin',revenue?(100*(revenue-expenses)/revenue).toFixed(1)+'%':'—'],['Mortality (head)',lost]].map(([k,v])=>'<div class="card"><span>'+k+'</span><strong>'+v+'</strong></div>').join('')+'</div><div class="overview-panels"><section><h2>Profit by unit</h2>'+profits.map(([u,p])=>'<div class="barrow"><div class="line"><b>'+safe(u)+'</b><span>'+money(p)+'</span></div><div class="rail"><div class="fill '+(p<0?'loss':'')+'" style="width:'+Math.abs(p)/max*100+'%"></div></div></div>').join('')+'</section><section><h2>Recent records</h2>'+recent.map(r=>'<article class="entry"><b>'+safe(r.item)+'</b><small>'+safe(r.unit_code)+' · '+safe(r.farm_date)+'</small></article>').join('')+(recent.length?'':'<p>No submissions yet.</p>')+'</section></div>';
   const actions=document.createElement('div');
   actions.className='row';
   actions.innerHTML='<button class="primary">+ Record activity</button><button>Review ledger</button><button>Reconcile payments</button>';
   ['entry','ledger','reconcile'].forEach((key,i)=>actions.children[i].onclick=()=>go(key));
   content.querySelector('.kpis').after(actions);
   actions.insertAdjacentHTML('afterend','<p class="sub">Profit uses recorded sales less recorded expenses, including unpaid items. Mortality tracks lost animals separately.</p>');
   const anchor=new Date(today()+'T12:00:00Z');anchor.setUTCDate(1);
   const trend=Array.from({length:6},(_,index)=>{
    const date=new Date(anchor);date.setUTCMonth(anchor.getUTCMonth()-5+index);
    const month=date.toISOString().slice(0,7),items=data.records.filter(r=>!r.voided&&r.farm_date.startsWith(month)&&['sale','expense'].includes(r.kind));
    return {month,label:date.toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'}),sales:total(items,'sale'),cost:total(items,'expense'),logged:items.length>0};
   });
   const peak=Math.max(1,...trend.flatMap(x=>[x.sales,x.cost]));
   const chart=document.createElement('section');chart.className='finance-trend';chart.innerHTML='<h2>Revenue and expenses</h2><small>Last six months · current month to date</small><div class="trend-legend"><i></i> Revenue <i></i> Expenses</div>';
   if(trend.some(x=>x.logged)){
    chart.innerHTML+='<div class="trend-bars">'+trend.map(x=>'<div><div class="trend-pair"><i style="height:'+100*x.sales/peak+'%"></i><i style="height:'+100*x.cost/peak+'%"></i></div><small>'+x.label+'</small></div>').join('')+'</div><details><summary>Monthly amounts</summary>'+trend.map(x=>'<p>'+x.month+' · '+(x.logged?'Revenue '+money(x.sales)+' · Expenses '+money(x.cost):'No financial records')+'</p>').join('')+'</details>';
   }else chart.innerHTML+='<p>Record a sale or expense to see the monthly trend.</p>';
   content.querySelector('.overview-panels').before(chart);
   const button=document.createElement('button');button.textContent='Export monthly overview';content.append(button);
   button.onclick=()=>downloadSheets('Finance-overview-'+today().slice(0,7),[['Monthly results',[['Month','Revenue (₦)','Expenses (₦)','Net profit (₦)','Profit margin (%)'],[today().slice(0,7),revenue,expenses,revenue-expenses,revenue?(revenue-expenses)*100/revenue:'']]],['Unit profit',[['Unit','Profit (₦)'],...profits]],['Monthly trend',[['Month','Revenue (₦)','Expenses (₦)','Financial records present'],...trend.map(x=>[x.month,x.sales,x.cost,x.logged?'Yes':'No'])]]]);
  }else if(tab==='ledger'){
   const rows=selected(),sum=k=>rows.reduce((n,r)=>n+(!r.voided&&r.kind===k?Number(r.amount_ngn):0),0);
   content.innerHTML='<h2>Farm ledger</h2><div class="row"><label>Start date<input id="from" type="date" value="'+from+'"></label><label>End date<input id="to" type="date" value="'+to+'"></label><label>Farm unit<select id="unit"><option value="">All units</option>'+account.units.map(x=>option(x,x===unit)).join('')+'</select></label><label>Recorded by<select id="workerFilter"><option value="">All staff</option>'+data.team.map(x=>'<option value="'+safe(x.id)+'" '+(worker===x.id?'selected':'')+'>'+safe(x.display_name)+'</option>').join('')+'</select></label></div><p>Revenue <b>'+money(sum('sale'))+'</b> · Expenses <b>'+money(sum('expense'))+'</b> · Net profit <b>'+money(sum('sale')-sum('expense'))+'</b></p><button id="export">Export filtered ledger</button>'+rows.map(r=>'<article class="entry"><b>'+safe(r.item)+'</b> · '+safe(r.amount_ngn==null?r.quantity+' '+r.uom:money(r.amount_ngn))+'<small>'+safe([r.farm_date,r.unit_code,r.kind,person(r.submitted_by)].join(' · '))+'</small><p>'+safe(r.note)+'</p>'+(r.batch_code?'<small>Batch '+safe(r.batch_code)+'</small>':'')+(r.has_receipt?'<button data-receipt="'+safe(r.id)+'">View receipt</button>':'')+'<button data-edit="'+safe(r.id)+'">Correct record</button></article>').join('')+(!rows.length?'<p>No records in this period.</p>':'');
   for(const key of ['from','to','unit','workerFilter'])document.querySelector('#'+key).onchange=e=>{const a=document.querySelector('#from').value,b=document.querySelector('#to').value;if(a&&b&&a>b){msg.textContent='Choose an end date on or after the start date.';return}from=a;to=b;unit=document.querySelector('#unit').value;worker=document.querySelector('#workerFilter').value;msg.textContent='';render()};
   document.querySelector('#export').onclick=()=>downloadSheets('Ledger-'+(unit||'all-units')+'-'+(from||'start')+'-'+(to||'latest'),[['Financial totals',[['From','To','Unit','Revenue (₦)','Expenses (₦)','Net profit (₦)'],[from,to,unit||'All units',sum('sale'),sum('expense'),sum('sale')-sum('expense')]]],['Ledger',exportRows(rows.map(r=>({...r,worker:person(r.submitted_by)})),['farm_date','unit_code','kind','item','quantity','uom','unit_price_ngn','amount_ngn','supplier','note','batch_code','has_receipt','worker','id','voided','revision'])]]);
   content.querySelectorAll('[data-receipt]').forEach(b=>b.onclick=async()=>{try{const r=await api('receipt',{id:b.dataset.receipt});if(!r.image?.startsWith('data:image/jpeg;base64,'))throw Error('Receipt unavailable.');const img=new Image();img.src=r.image;img.alt='Purchase receipt';img.style.maxWidth='100%';b.replaceWith(img)}catch(e){msg.textContent=e.message}});
   content.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{editing=data.records.find(r=>r.id===b.dataset.edit);correct(content);view.querySelector("#routeBack").disabled=false});
  }else if(tab==='operations'){operations(content)}else if(tab==='reports'){reports(content)}else if(tab==='team'){
   const m=member;
   const codePanel=issuedAccess?
    '<section class="entry" role="status"><h3>Private worker access code</h3><p><strong>'+safe(issuedAccess.name)+'</strong> · '+safe(issuedAccess.email||'Registered worker email')+'</p><p class="worker-secret" id="workerAccessCode">'+safe(issuedAccess.code)+'</p><p>Copy this code now and share it privately with the worker. It is shown only here and cannot be retrieved later. The worker signs in using their email and this code.</p><button type="button" id="copyWorkerAccess">Copy login details</button> <button type="button" id="dismissWorkerAccess">Hide code</button></section>':'';
   content.innerHTML=codePanel+
    '<h2>'+(m?'Edit worker':'Add a worker')+'</h2><form>'+
    '<label>Name<input name="name" maxlength="120" value="'+safe(m?.display_name)+'" required></label>'+
    (!m?'<label>Worker email<input name="email" type="email" maxlength="254" required></label><label>Access method<select name="accessMethod"><option value="code">Create private access code (no email delivery)</option><option value="email">Send invitation email (requires SMTP)</option></select></label><p class="sub" id="workerAccessHint">The code will appear once after you create the worker. Give it to them privately.</p>':'')+
    '<fieldset><legend>Assigned units</legend>'+account.units.map(u=>'<label class="check"><input type="checkbox" name="assigned" value="'+safe(u)+'" '+(m&&data.assignments.some(a=>a.staff_id===m.id&&a.unit_code===u)?'checked':'')+'>'+safe(u)+'</label>').join('')+'</fieldset>'+
    '<label class="check"><input type="checkbox" name="active" '+(!m||m.active?'checked':'')+'>Active</label>'+
    '<button type="submit">'+(m?'Save changes':'Create worker code')+'</button></form>'+
    '<h2>Worker directory</h2>'+
    data.team.filter(s=>s.role==='unit_worker').map(s=>'<article class="entry">'+safe(s.display_name)+' · '+(s.active?'Active':'Inactive')+' <button type="button" data-member="'+safe(s.id)+'">Edit</button> <button type="button" data-reset-code="'+safe(s.id)+'">Reset access code</button></article>').join('');
   addExport(content,'Export worker directory',()=>downloadSheets('Worker-directory',[['Workers',exportRows(data.team,['id','display_name','role','active'])],['Assignments',exportRows(data.assignments,['staff_id','unit_code'])]]));
   const form=content.querySelector('form');
   teamInvites(content);
   if(!account.platform)content.querySelectorAll('[data-reset-code]').forEach(b=>b.remove());
   if(!m){
    const methods=form.elements.namedItem('accessMethod'),button=form.querySelector('button[type="submit"]');
    if(!account.platform)methods.querySelector('[value="code"]').remove();
    methods.value='email';
    methods.onchange=()=>{
     form.elements.active.closest('label').hidden=methods.value==='email';
     button.textContent=methods.value==='code'?'Create worker code':'Send email invitation';
     content.querySelector('#workerAccessHint').textContent=methods.value==='code'?'The code will appear once after you create the worker. Give it to them privately.':'The worker needs to verify this email and accept your invitation within seven days.';
    };
    methods.onchange();
   }
   submit(form,async d=>{
    const details={...d,id:m?.id,active:!!d.active,units:new FormData(form).getAll('assigned')};
    if(m){
     await api('worker',details);
     issuedAccess=null;member=null;await load();msg.textContent='Worker updated.';
    }else if(d.accessMethod==='code'){
     const created=await api('worker-code',details);
     issuedAccess={name:d.name.trim(),email:created.email,code:created.code};
     member=null;await load();msg.textContent='Worker created. Copy the private access code before leaving this page.';
    }else{
     const sent=await api('worker',details);
     issuedAccess=null;member=null;await load();msg.textContent=sent.emailed?'Invitation accepted for email delivery.':'Invitation saved. Email delivery failed. Copy the worker link below.';
    }
   });
   content.querySelectorAll('[data-member]').forEach(b=>b.onclick=()=>{
    issuedAccess=null;member=data.team.find(s=>s.id===b.dataset.member);render();
   });
   content.querySelectorAll('[data-reset-code]').forEach(b=>b.onclick=async()=>{
    const worker=data.team.find(s=>s.id===b.dataset.resetCode);
    if(!worker)return;
    if(!window.confirm('Replace this worker\'s login code? Their previous code will stop working for new sign-ins.'))return;
    b.disabled=true;msg.textContent='';
    try{
     const newCode=await api('worker-code',{reset:true,id:worker.id});
     issuedAccess={name:worker.display_name,email:newCode.email,code:newCode.code};
     member=null;await load();msg.textContent='A new access code was created. Copy it and share privately.';
    }catch(e){msg.textContent=e.message;b.disabled=false}
   });
   if(issuedAccess){
    content.querySelector('#copyWorkerAccess').onclick=async()=>{
     const message=business.name+' worker login: '+location.origin+'\nEmail: '+issuedAccess.email+'\nAccess code: '+issuedAccess.code;
     try{await navigator.clipboard.writeText(message);msg.textContent='Worker sign-in details copied.'}
     catch{msg.textContent='Clipboard unavailable. Select and copy the access code above.'}
    };
    content.querySelector('#dismissWorkerAccess').onclick=()=>{
     issuedAccess=null;render();msg.textContent='Code hidden. You can generate a new one from the worker directory.';
    };
   }
  }else{content.innerHTML='<h2>Correction history</h2>'+data.audit.map(c=>'<details class="entry"><summary>'+safe(c.changed_at)+' · '+safe(c.reason)+'</summary><p>'+safe(person(c.changed_by))+'</p><pre>'+safe(JSON.stringify({before:c.before_row,after:c.after_row},null,2))+'</pre></details>').join('')+(!data.audit.length?'<p>No corrections recorded.</p>':'');addExport(content,'Export audit history',()=>downloadSheets('Audit-history',[['Corrections',exportRows(data.audit,['record_id','revision','changed_at','changed_by','reason','before_row','after_row'])]]))}
 }
 function addExport(el,label,run){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=run;el.append(b)}
 async function operations(c){
  c.innerHTML='<p>Loading batches and stock…</p>';try{
   const op=await api('operations');
   const batchRows=op.batches.map(b=>{
    const records=data.records.filter(r=>!r.voided&&r.batch_code===b.code);
    const cost=records.reduce((n,r)=>n+(r.kind==='expense'?Number(r.amount_ngn):0),0),sales=records.reduce((n,r)=>n+(r.kind==='sale'?Number(r.amount_ngn):0),0);
    const kg=records.reduce((n,r)=>n+(r.kind==='harvest'&&['kg','g'].includes(r.uom)?Number(r.quantity)/(r.uom==='g'?1000:1):0),0);
    return '<article class="entry"><b>'+safe(b.code)+'</b><small>Started '+safe(b.started_on)+'</small><p>'+safe(b.notes)+'</p><p>'+kg.toLocaleString()+' kg harvested · '+money(cost)+' direct costs · '+money(sales)+' sales</p><small>Direct cost per kg of recorded harvest: '+(kg?money(cost/kg):'—')+'</small></article>';
   });
   const stock=op.stock.filter(x=>Number(x.available)>0);
   c.innerHTML=op.stock.filter(x=>Number(x.available)<0).map(x=>'<div class="alert">Check negative stock for '+safe(x.unit_code)+' · '+safe(x.item)+' ('+safe(x.available)+' '+safe(x.uom)+'). Verify usage and missing purchases.</div>').join('')+'<h2>BSF batches</h2><form id="newBatch"><div class="row"><label>Batch code<input name="code" maxlength="60" required placeholder="BSF-007"></label><label>Start date<input type="date" name="started_on" value="'+today()+'" max="'+today()+'" required></label></div><label>Batch notes<textarea name="notes" maxlength="2000"></textarea></label><button>Create batch</button></form>'+batchRows.join('')+'<h2>Stock by unit</h2><p>Quantities come from purchases, harvests, usage, sales and transfers. Use the same item name and measurement across entries.</p>'+op.stock.map(x=>'<p>'+safe(x.unit_code)+' · '+safe(x.item)+' · <b>'+safe(x.available)+' '+safe(x.uom)+'</b></p>').join('')+(op.stock.length?'':'<p>Log a harvest or purchase with a quantity to start tracking stock.</p>')+
    (stock.length?'<h2>Move stock</h2><form id="moveStock"><label>Source stock<select name="stock">'+stock.map((x,i)=>'<option value="'+i+'">'+safe(x.unit_code+' · '+x.item+' · '+x.available+' '+x.uom)+'</option>').join('')+'</select></label><div class="row"><label>Destination<select name="destination"></select></label><label>Quantity<input type="number" name="quantity" min="0.001" step="0.001" required></label></div><button>Record internal transfer</button></form>':'')+
    '<h2>Transfers</h2>'+op.transfers.map(t=>'<p>'+safe(t.farm_date)+' · '+safe(t.source)+' → '+safe(t.destination)+' · '+safe(t.quantity+' '+t.uom+' '+t.item)+'</p>').join('')+(op.transfers.length?'':'<p>No transfers recorded.</p>');
   addExport(c,'Export batches and stock',()=>downloadSheets('Batches-and-stock',[['Batches',exportRows(op.batches,['code','started_on','notes'])],['Current stock',exportRows(op.stock,['unit_code','item','uom','available'])],['Transfers',exportRows(op.transfers,['farm_date','source','destination','item','quantity','uom','id'])]]));
   submit(c.querySelector('#newBatch'),async d=>{await api('batch',d);await operations(c);msg.textContent='Batch created.'});
   const move=c.querySelector('#moveStock');if(move){
    function options(){const x=stock[Number(move.elements.stock.value)];move.elements.destination.replaceChildren(...account.units.filter(u=>u!==x.unit_code).map(u=>new Option(u,u)));move.elements.quantity.max=x.available}options();move.elements.stock.onchange=options;
    let retryId=null,lastPayload='';
    submit(move,async d=>{const x=stock[Number(d.stock)],payload={farm_date:today(),source:x.unit_code,destination:d.destination,item:x.item,uom:x.uom,quantity:d.quantity};if(JSON.stringify(payload)!==lastPayload){retryId=crypto.randomUUID();lastPayload=JSON.stringify(payload)}await api('transfer',{id:retryId,...payload});await operations(c);msg.textContent='Transfer recorded.'});
   }
  }catch(e){c.textContent=e.message}
 }
 async function traineePanel(c,notice=''){
  c.textContent='Loading companies…';
  try{
   const trainees=await api('trainees');
   function draw(selected){
    c.innerHTML=`<h1>Training companies</h1>
     <p>Each owner gets a separate business, staff list and ledger. Access starts on first sign-in.</p>
     <p role="status" id="companyResult">${safe(notice)}</p>
     <form><h2>${selected?'Edit access':'Invite a business owner'}</h2>
     <label>Company name<input name="business_name" maxlength="120" required></label>
     <label>Owner email<input type="email" name="email" maxlength="254" required ${selected?.owner_id?'readonly':''}></label>
     <div class="row"><label>Access type<select name="access_kind"><option value="Complimentary">Premium training package</option><option>Trial</option></select></label>
     <label>Total days from activation<input type="number" min="1" max="3650" step="1" name="access_days" required></label></div>
     <button type="submit">${selected?.owner_id?'Save access':'Save and send invitation'}</button>
     ${selected?'<button type="button">Cancel</button>':''}</form>
     <h2>Registered companies</h2><div class="trainee-list"></div>`;
    const form=c.querySelector('form');
    if(selected){
     for(const key of ['email','business_name','access_kind','access_days'])form.elements[key].value=selected[key];
     form.querySelector('button[type=button]').onclick=()=>draw(null);
    }
    const list=c.querySelector('.trainee-list');
    if(!trainees.length)list.textContent='No companies registered yet.';
    async function invite(t,manual){
     return api('inviteCompany',{id:t.id,revision:t.revision,manual});
    }
    for(const t of trainees){
     if(t.self_registered){const row=document.createElement('article');row.className='entry';row.textContent=t.business_name+' · '+t.email+' · '+t.plan;list.append(row);continue}
     const row=document.createElement('article');
     row.className='entry';
     const status=t.owner_id?(Date.parse(t.expires_at)>Date.now()?'Active until ':'Expired ')+new Date(t.expires_at).toLocaleString('en-NG',{timeZone:'Africa/Lagos'}):'Awaiting activation';
     row.innerHTML=`<b>${safe(t.business_name)}</b><small>${safe(t.email)} · ${t.access_kind==='Trial'?'Trial':'Premium'} · ${t.access_days} days</small>
      <p>${safe(status)}</p><button>Edit</button>
      ${t.owner_id?'':`<button data-send>${t.invited_at?'Resend invitation':'Send invitation'}</button> <button data-manual>Create private setup link</button>`}
      <div role="status"></div>`;
     list.append(row);
     row.querySelector('button').onclick=()=>{draw(t);c.scrollIntoView()};
     if(t.owner_id)continue;
     const result=row.querySelector('[role=status]');
     row.querySelectorAll('[data-send],[data-manual]').forEach(button=>button.onclick=async()=>{
      const buttons=row.querySelectorAll('button');
      buttons.forEach(b=>b.disabled=true);
      result.textContent='Preparing invitation…';
      try{
       const response=await invite(t,button.hasAttribute('data-manual'));
       if(response.link){
        result.innerHTML='<p>Share only with this owner. A new link can replace an earlier invitation.</p><label>Private setup link<textarea readonly rows="3"></textarea></label><button>Copy link</button> <button>Hide</button>';
        const field=result.querySelector('textarea');
        field.value=response.link;
        result.querySelector('button').onclick=async e=>{
         try{await navigator.clipboard.writeText(field.value);e.target.textContent='Copied'}
         catch{field.select();e.target.textContent='Select and copy manually'}
        };
        result.lastElementChild.onclick=()=>result.replaceChildren();
       }else result.textContent='Email accepted for sending. Check the inbox and spam folder.';
       row.querySelector('[data-send]').textContent='Resend invitation';
      }catch(e){result.textContent=e.message}
      finally{buttons.forEach(b=>b.disabled=false)}
     });
    }
    submit(form,async values=>{
     const saved=await api('trainees',{...values,id:selected?.id,revision:selected?.revision});
     let status='Access updated.';
     if(!saved.owner_id){
      try{await invite(saved,false);status='Registration saved. Invitation accepted for sending to '+saved.email+'.'}
      catch(e){status='Registration saved. '+e.message}
     }
     if(c.isConnected)await traineePanel(c,status);
    });
   }
   draw(null);
  }catch(e){c.textContent=e.message}
 }
 function reports(c){
  c.innerHTML='<h2>Monthly investor report</h2><form><label>Reporting month<input type="month" name="month" value="'+today().slice(0,7)+'" required></label><label class="check"><input name="ai" type="checkbox" '+(account.aiEnabled?'':'disabled')+'>AI commentary'+(account.aiEnabled?'':' (setup pending)')+'</label><button>Generate report</button></form><div id="reportResult"></div><h2>Saved reports</h2>'+data.reports.map(r=>'<details class="entry"><summary>'+safe(r.month_start.slice(0,7))+' · '+safe(r.generated_at)+'</summary><p>'+safe(r.narrative)+'</p><button data-report-id="'+safe(r.id)+'">Export this report</button></details>').join('');
  function reportFile(month,narrative,metrics){downloadSheets('Investor-report-'+month,[['Report',[['Month','Commentary'],[month,narrative]]],['Unit results',[['Unit','Revenue (₦)','Expenses (₦)'],...Object.entries(metrics.units||{}).map(([u,v])=>[u,v.revenue,v.expenses])]]])}
  c.querySelectorAll('[data-report-id]').forEach(b=>b.onclick=()=>{const r=data.reports.find(x=>x.id===b.dataset.reportId);reportFile(r.month_start.slice(0,7),r.narrative,r.metrics_snapshot)});
  submit(c.querySelector('form'),async d=>{const r=await api('report',{month:d.month,ai:!!d.ai});c.querySelector('#reportResult').innerHTML='<article class="entry"><h2>'+safe(d.month)+'</h2><p>'+safe(r.narrative)+'</p>'+Object.entries(r.metrics.units).map(([u,v])=>'<p>'+safe(u)+' · Sales '+money(v.revenue)+' · Expenses '+money(v.expenses)+'</p>').join('')+'<button id="showMonth">View source records</button></article>';c.querySelector('#showMonth').onclick=()=>{from=d.month+'-01';to=new Date(Date.UTC(Number(d.month.slice(0,4)),Number(d.month.slice(5)),0)).toISOString().slice(0,10);unit='';worker='';go('ledger')};addExport(c.querySelector('#reportResult'),'Export this report',()=>reportFile(d.month,r.narrative,r.metrics))});
 }

 function correct(c){const r=editing;c.innerHTML='<h2>Correct record</h2><form><label>Item<input name="item" required value="'+safe(r.item)+'"></label>'+[['quantity','Quantity',r.quantity],['unit_price_ngn','Price per unit (₦)',r.unit_price_ngn],['amount_ngn','Total (₦)',r.amount_ngn]].filter(x=>x[2]!=null).map(([k,label,v])=>'<label>'+label+'<input type="number" name="'+k+'" step="any" value="'+safe(v)+'" required></label>').join('')+'<label>Details<textarea name="note">'+safe(r.note)+'</textarea></label><label>Reason<textarea name="reason" required></textarea></label><button>Save correction</button></form>';submit(c.querySelector('form'),async d=>{await api('correct',{...d,id:r.id,revision:r.revision});editing=null;await load();msg.textContent='Correction saved.'})}
 if(account.firstSetup)tab='branding';
 history.replaceState({office:tab,depth:0},'',location.pathname);
 window.onpopstate=e=>{if(account?.owner)go(e.state?.office||'overview',false)};
 await load();
};

