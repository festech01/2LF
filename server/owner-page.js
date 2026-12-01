module.exports=async function openOffice(){
 let tab='overview',from='',to='',unit='',data,editing=null,member=null,issuedAccess=null;
 const money=n=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(n||0);
 const selected=()=>data.records.filter(r=>(!from||r.farm_date>=from)&&(!to||r.farm_date<=to)&&(!unit||r.unit_code===unit));
 const labels={overview:'Overview',ledger:'Ledger & finances',team:'Workers & invitations',history:'Audit history',entry:'Record activity'};
 const option=(v,selected)=>'<option '+(selected?'selected':'')+'>'+safe(v)+'</option>';
 const person=id=>data.team.find(s=>s.id===id)?.display_name||id;
 async function load(){try{data=await api('data');render()}catch(e){msg.textContent=e.message}}
 function render(){
  editing=editing&&data.records.find(x=>x.id===editing.id);
  view.innerHTML='<section class="panel office-heading"><span class="eyebrow">COMPANY OWNER</span><h1>Farm office</h1><nav>'+Object.entries(labels).map(([k,v])=>'<button aria-current="'+(tab===k?'page':'false')+'" data-tab="'+k+'">'+v+'</button>').join('')+'</nav></section><section class="panel" id="officeContent"></section>';
  const content=document.querySelector('#officeContent');
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;editing=null;member=null;issuedAccess=null;msg.textContent='';if(tab==='entry'){entry();const back=document.createElement('button');back.textContent='Return to farm office';back.onclick=()=>{tab='ledger';load()};view.prepend(back);return}render()});
  if(tab==='overview'){
   const rows=data.records.filter(r=>!r.voided&&r.farm_date.slice(0,7)===today().slice(0,7));
   const total=(list,kind)=>list.reduce((n,r)=>n+(r.kind===kind?Number(r.amount_ngn):0),0);
   const revenue=total(rows,'sale'),expenses=total(rows,'expense');
   const profits=account.units.filter(u=>u!=='Store').map(u=>{const list=rows.filter(r=>r.unit_code===u);return [u,total(list,'sale')-total(list,'expense')]});
   const max=Math.max(1,...profits.map(x=>Math.abs(x[1])));
   const recent=[...data.records].sort((a,b)=>b.farm_date.localeCompare(a.farm_date)).slice(0,3);
   content.innerHTML='<h2>Farm overview</h2>'+farmFocus()+unitTiles(['BSF','Poultry','Fishery','Piggery','Agriculture','Store'].filter(u=>account.units.includes(u)),true)+'<p>Month to date · '+safe(today())+'</p><div class="kpis">'+[['Net profit',money(revenue-expenses)],['Revenue',money(revenue)],['Expenses',money(expenses)],['Profit margin',revenue?(100*(revenue-expenses)/revenue).toFixed(1)+'%':'—']].map(([k,v])=>'<div class="card"><span>'+k+'</span><strong>'+v+'</strong></div>').join('')+'</div><div class="overview-panels"><section><h2>Profit by unit</h2>'+profits.map(([u,p])=>'<div class="barrow"><div class="line"><b>'+safe(u)+'</b><span>'+money(p)+'</span></div><div class="rail"><div class="fill" style="width:'+Math.abs(p)/max*100+'%"></div></div></div>').join('')+'</section><section><h2>Recent records</h2>'+recent.map(r=>'<article class="entry"><b>'+safe(r.item)+'</b><small>'+safe(r.unit_code)+' · '+safe(r.farm_date)+'</small></article>').join('')+(recent.length?'':'<p>No submissions yet.</p>')+'</section></div>';
   content.querySelectorAll('[data-farm-unit]').forEach(b=>b.onclick=()=>{unit=b.dataset.farmUnit;tab='ledger';render()});
  }else if(tab==='ledger'){
   const rows=selected(),sum=k=>rows.reduce((n,r)=>n+(!r.voided&&r.kind===k?Number(r.amount_ngn):0),0);
   content.innerHTML='<h2>Farm ledger</h2><div class="row"><label>Start date<input id="from" type="date" value="'+from+'"></label><label>End date<input id="to" type="date" value="'+to+'"></label><label>Farm unit<select id="unit"><option value="">All units</option>'+account.units.map(x=>option(x,x===unit)).join('')+'</select></label></div><p>Revenue <b>'+money(sum('sale'))+'</b> · Expenses <b>'+money(sum('expense'))+'</b> · Net profit <b>'+money(sum('sale')-sum('expense'))+'</b></p><button id="export">Export to Excel</button>'+rows.map(r=>'<article class="entry"><b>'+safe(r.item)+'</b> · '+safe(r.amount_ngn==null?r.quantity+' '+r.uom:money(r.amount_ngn))+'<small>'+safe([r.farm_date,r.unit_code,r.kind,person(r.submitted_by)].join(' · '))+'</small><p>'+safe(r.note)+'</p><button data-edit="'+safe(r.id)+'">Correct record</button></article>').join('')+(!rows.length?'<p>No records in this period.</p>':'');
   for(const key of ['from','to','unit'])document.querySelector('#'+key).onchange=e=>{const a=document.querySelector('#from').value,b=document.querySelector('#to').value;if(a&&b&&a>b){msg.textContent='Choose an end date on or after the start date.';return}from=a;to=b;unit=document.querySelector('#unit').value;msg.textContent='';render()};
   document.querySelector('#export').onclick=()=>{function sheet(list,keys){return [keys,...list.map(r=>keys.map(k=>typeof r[k]==='object'&&r[k]!==null?JSON.stringify(r[k]):r[k]??''))]}
    const list=rows,ids=new Set(list.map(r=>r.id));const sheets=[['Overview',[['Metric','Value'],['Start date',from],['End date',to],['Revenue',sum('sale')],['Expenses',sum('expense')],['Net profit',sum('sale')-sum('expense')]]],['Farm ledger',sheet(list,['id','farm_date','unit_code','kind','item','quantity','uom','unit_price_ngn','amount_ngn','supplier','note','submitted_by','submitted_at','voided','revision'])],['Workers',sheet(data.team,['id','display_name','role','active'])],['Assignments',sheet(data.assignments,['staff_id','unit_code'])],['Audit history',sheet(data.audit.filter(a=>ids.has(a.record_id)),['record_id','revision','reason','changed_by','changed_at','before_row','after_row'])]];
    const u=URL.createObjectURL(excelWorkbook(sheets)),a=document.createElement('a');a.href=u;a.download='2LF-'+(from||'all')+'-'+(to||'dates')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
   content.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{editing=data.records.find(r=>r.id===b.dataset.edit);correct(content)});
  }else if(tab==='team'){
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
   const form=content.querySelector('form');
   if(!m){
    const methods=form.elements.namedItem('accessMethod'),button=form.querySelector('button[type="submit"]');
    methods.onchange=()=>{
     button.textContent=methods.value==='code'?'Create worker code':'Send email invitation';
     content.querySelector('#workerAccessHint').textContent=methods.value==='code'?'The code will appear once after you create the worker. Give it to them privately.':'An invitation email will be sent. Custom SMTP may be needed for delivery.';
    };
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
     await api('worker',details);
     issuedAccess=null;member=null;await load();msg.textContent='Email invitation requested. Delivery depends on SMTP settings.';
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
     const message='2LF worker login: https://2lf.vercel.app\nEmail: '+issuedAccess.email+'\nAccess code: '+issuedAccess.code;
     try{await navigator.clipboard.writeText(message);msg.textContent='Worker sign-in details copied.'}
     catch{msg.textContent='Clipboard unavailable. Select and copy the access code above.'}
    };
    content.querySelector('#dismissWorkerAccess').onclick=()=>{
     issuedAccess=null;render();msg.textContent='Code hidden. You can generate a new one from the worker directory.';
    };
   }
  }else{content.innerHTML='<h2>Correction history</h2>'+data.audit.map(c=>'<details class="entry"><summary>'+safe(c.changed_at)+' · '+safe(c.reason)+'</summary><p>'+safe(person(c.changed_by))+'</p><pre>'+safe(JSON.stringify({before:c.before_row,after:c.after_row},null,2))+'</pre></details>').join('')+(!data.audit.length?'<p>No corrections recorded.</p>':'')}
 }
 function correct(c){const r=editing;c.innerHTML='<h2>Correct record</h2><form><label>Item<input name="item" required value="'+safe(r.item)+'"></label>'+[['quantity','Quantity',r.quantity],['unit_price_ngn','Price per unit (₦)',r.unit_price_ngn],['amount_ngn','Total (₦)',r.amount_ngn]].filter(x=>x[2]!=null).map(([k,label,v])=>'<label>'+label+'<input type="number" name="'+k+'" step="any" value="'+safe(v)+'" required></label>').join('')+'<label>Details<textarea name="note">'+safe(r.note)+'</textarea></label><label>Reason<textarea name="reason" required></textarea></label><button>Save correction</button></form>';submit(c.querySelector('form'),async d=>{await api('correct',{...d,id:r.id,revision:r.revision});editing=null;await load();msg.textContent='Correction saved.'})}
 await load();
};
