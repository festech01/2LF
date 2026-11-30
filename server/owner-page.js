module.exports=async function openOffice(){
 let tab='ledger',from='',to='',unit='',data,editing=null,member=null;
 const money=n=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(n||0);
 const selected=()=>data.records.filter(r=>(!from||r.farm_date>=from)&&(!to||r.farm_date<=to)&&(!unit||r.unit_code===unit));
 const labels={ledger:'Ledger & finances',team:'Workers & invitations',history:'Audit history',entry:'Record activity'};
 const option=(v,selected)=>'<option '+(selected?'selected':'')+'>'+safe(v)+'</option>';
 const person=id=>data.team.find(s=>s.id===id)?.display_name||id;
 async function load(){try{data=await api('data');render()}catch(e){msg.textContent=e.message}}
 function render(){
  editing=editing&&data.records.find(x=>x.id===editing.id);
  view.innerHTML='<section class="panel"><span class="eyebrow">COMPANY OWNER</span><h1>Farm office</h1><nav>'+Object.entries(labels).map(([k,v])=>'<button data-tab="'+k+'">'+v+'</button>').join('')+'</nav></section><section class="panel" id="officeContent"></section>';
  const content=document.querySelector('#officeContent');
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;editing=null;member=null;msg.textContent='';if(tab==='entry'){entry();const back=document.createElement('button');back.textContent='Return to farm office';back.onclick=()=>{tab='ledger';load()};view.prepend(back);return}render()});
  if(tab==='ledger'){
   const rows=selected(),sum=k=>rows.reduce((n,r)=>n+(!r.voided&&r.kind===k?Number(r.amount_ngn):0),0);
   content.innerHTML='<h2>Farm ledger</h2><div class="row"><label>Start date<input id="from" type="date" value="'+from+'"></label><label>End date<input id="to" type="date" value="'+to+'"></label><label>Farm unit<select id="unit"><option value="">All units</option>'+account.units.map(x=>option(x,x===unit)).join('')+'</select></label></div><p>Revenue <b>'+money(sum('sale'))+'</b> · Expenses <b>'+money(sum('expense'))+'</b> · Net profit <b>'+money(sum('sale')-sum('expense'))+'</b></p><button id="export">Export to Excel</button>'+rows.map(r=>'<article class="entry"><b>'+safe(r.item)+'</b> · '+safe(r.amount_ngn==null?r.quantity+' '+r.uom:money(r.amount_ngn))+'<small>'+safe([r.farm_date,r.unit_code,r.kind,person(r.submitted_by)].join(' · '))+'</small><p>'+safe(r.note)+'</p><button data-edit="'+safe(r.id)+'">Correct record</button></article>').join('')+(!rows.length?'<p>No records in this period.</p>':'');
   for(const key of ['from','to','unit'])document.querySelector('#'+key).onchange=e=>{const a=document.querySelector('#from').value,b=document.querySelector('#to').value;if(a&&b&&a>b){msg.textContent='Choose an end date on or after the start date.';return}from=a;to=b;unit=document.querySelector('#unit').value;msg.textContent='';render()};
   document.querySelector('#export').onclick=()=>{function sheet(list,keys){return [keys,...list.map(r=>keys.map(k=>typeof r[k]==='object'&&r[k]!==null?JSON.stringify(r[k]):r[k]??''))]}
    const list=rows,ids=new Set(list.map(r=>r.id));const sheets=[['Overview',[['Metric','Value'],['Start date',from],['End date',to],['Revenue',sum('sale')],['Expenses',sum('expense')],['Net profit',sum('sale')-sum('expense')]]],['Farm ledger',sheet(list,['id','farm_date','unit_code','kind','item','quantity','uom','unit_price_ngn','amount_ngn','supplier','note','submitted_by','submitted_at','voided','revision'])],['Workers',sheet(data.team,['id','display_name','role','active'])],['Assignments',sheet(data.assignments,['staff_id','unit_code'])],['Audit history',sheet(data.audit.filter(a=>ids.has(a.record_id)),['record_id','revision','reason','changed_by','changed_at','before_row','after_row'])]];
    const u=URL.createObjectURL(excelWorkbook(sheets)),a=document.createElement('a');a.href=u;a.download='2LF-'+(from||'all')+'-'+(to||'dates')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
   content.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{editing=data.records.find(r=>r.id===b.dataset.edit);correct(content)});
  }else if(tab==='team'){
   const m=member;content.innerHTML='<h2>'+ (m?'Edit worker':'Invite a worker')+'</h2><form><label>Name<input name="name" maxlength="120" value="'+safe(m?.display_name)+'" required></label>'+(!m?'<label>Worker email<input name="email" type="email" required></label>':'')+'<fieldset><legend>Assigned units</legend>'+account.units.map(u=>'<label class="check"><input type="checkbox" name="assigned" value="'+safe(u)+'" '+(m&&data.assignments.some(a=>a.staff_id===m.id&&a.unit_code===u)?'checked':'')+'>'+safe(u)+'</label>').join('')+'</fieldset><label class="check"><input type="checkbox" name="active" '+(!m||m.active?'checked':'')+'>Active</label><button>'+ (m?'Save changes':'Send invitation')+'</button></form><h2>Worker directory</h2>'+data.team.filter(s=>s.role==='unit_worker').map(s=>'<article class="entry">'+safe(s.display_name)+' · '+(s.active?'Active':'Inactive')+' <button data-member="'+s.id+'">Edit</button></article>').join('');
   const form=content.querySelector('form');submit(form,async d=>{await api('worker',{...d,id:m?.id,active:!!d.active,units:new FormData(form).getAll('assigned')});member=null;await load();msg.textContent=m?'Worker updated.':'Worker invited.'});content.querySelectorAll('[data-member]').forEach(b=>b.onclick=()=>{member=data.team.find(s=>s.id===b.dataset.member);render()});
  }else{content.innerHTML='<h2>Correction history</h2>'+data.audit.map(c=>'<details class="entry"><summary>'+safe(c.changed_at)+' · '+safe(c.reason)+'</summary><p>'+safe(person(c.changed_by))+'</p><pre>'+safe(JSON.stringify({before:c.before_row,after:c.after_row},null,2))+'</pre></details>').join('')+(!data.audit.length?'<p>No corrections recorded.</p>':'')}
 }
 function correct(c){const r=editing;c.innerHTML='<h2>Correct record</h2><form><label>Item<input name="item" required value="'+safe(r.item)+'"></label>'+[['quantity','Quantity',r.quantity],['unit_price_ngn','Price per unit (₦)',r.unit_price_ngn],['amount_ngn','Total (₦)',r.amount_ngn]].filter(x=>x[2]!=null).map(([k,label,v])=>'<label>'+label+'<input type="number" name="'+k+'" step="any" value="'+safe(v)+'" required></label>').join('')+'<label>Details<textarea name="note">'+safe(r.note)+'</textarea></label><label>Reason<textarea name="reason" required></textarea></label><button>Save correction</button></form>';const form=c.querySelector('form');
 const quantity=form.elements.namedItem('quantity');
 const unitPrice=form.elements.namedItem('unit_price_ngn');
 const total=form.elements.namedItem('amount_ngn');
 if(quantity&&unitPrice&&total){
  total.readOnly=true;
  total.title='Calculated from quantity and unit price';
  const recalculate=()=>{
   if(quantity.value===''||unitPrice.value===''){total.value='';return}
   const cents=Math.round(Number(quantity.value)*Number(unitPrice.value)*100);
   total.value=Number.isSafeInteger(cents)&&cents>0?(cents/100).toFixed(2):'';
  };
  quantity.addEventListener('input',recalculate);
  unitPrice.addEventListener('input',recalculate);
 }
 submit(form,async d=>{await api('correct',{...d,id:r.id,revision:r.revision});editing=null;await load();msg.textContent='Correction saved.'})}
 await load();
};
