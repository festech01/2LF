const adminKey = '2lf-office-v1';
function officeData() {
  return JSON.parse(localStorage.getItem(adminKey) || '{"team":[],"changes":[]}');
}
function saveOffice(data) { localStorage.setItem(adminKey,JSON.stringify(data)); }
let officeTab='team', editMember='', editRecord='', workerId='', officeMessage='', auditFilter='';
function staffUnits() {return workerId ? (officeData().team.find(x=>x.id===workerId&&x.active)?.units || []) : units}
function staffName() {return officeData().team.find(x=>x.id===workerId)?.name || 'Demo worker'}
function correctedRecords() {
  const {changes}=officeData();
  const latest=new Map(changes.map(c=>[c.record,c.after]));
  return [...seed.map((r,i)=>({...r,id:'seed-'+i})),...extras.map((r,i)=>({...r,id:r.id||'entry-'+i}))].map(r=>latest.get(r.id)||r).reverse().sort((a,b)=>b.date.localeCompare(a.date));
}
function changeOffice(tab){officeTab=tab;editMember='';editRecord='';officeMessage='';go(3)}
function adminPanel(){
 const data=officeData();
 return '<div class="office-head"><div><div class="eyebrow">ADMIN CONTROLS</div><h2>Farm office</h2><p>Manage your team, correct submissions and trace changes.</p></div><div class="office-stat"><b>'+data.team.filter(x=>x.active).length+'</b> active workers</div></div><div class="tabs">'+[['team','Workers & invites'],['records','Correct records'],['history','Audit history']].map(([v,label])=>'<button data-tab="'+v+'" aria-pressed="'+(officeTab===v)+'">'+label+'</button>').join('')+'</div><p role="status" class="ok">'+esc(officeMessage)+'</p>'+(officeTab==='team'?teamPanel(data):officeTab==='records'?correctionPanel():historyPanel(data));
}
function teamPanel(data){
 const member=data.team.find(x=>x.id===editMember);
 return '<div class="panels"><form id="staffForm" class="form panel"><h2>'+(member?'Edit worker':'Invite a worker')+'</h2><p class="sub">Preview invitations stay on this device. Use a sample name and email to try the worker view.</p><label>Worker name<input required maxlength="90" name="name" autocomplete="off" value="'+esc(member?.name||'')+'"></label><label>Email address<input type="email" required name="email" maxlength="254" value="'+esc(member?.email||'')+'"></label><fieldset><legend>Assigned units</legend>'+units.map(u=>'<label class="check"><input type="checkbox" name="assigned" value="'+u+'" '+((member?member.units.includes(u):u==='BSF')?'checked':'')+'>'+u+'</label>').join('')+'</fieldset><button class="btn">'+(member?'Save worker changes':'Create demo invitation')+'</button></form><section class="panel"><h2>Worker directory</h2>'+(!data.team.length?'<p>No workers yet. Create a demo invitation to try assigning units and recording as that worker.</p>':'')+data.team.map(m=>'<article class="staffrow"><b>'+esc(m.name)+'</b><small>'+esc(m.email)+' · '+(m.active?'Active':'Inactive')+'</small><p>'+m.units.map(esc).join(' · ')+'</p><div class="row">'+[['edit','Edit'],['toggle',m.active?'Deactivate':'Activate'],...(m.active?[['worker','Try worker view']]:[])].map(([action,label])=>'<button type="button" data-member="'+esc(m.id)+'" data-action="'+action+'">'+label+'</button>').join('')+'</div></article>').join('')+'</section></div>';
}
function correctionPanel(){
 const all=records(),r=all.find(x=>x.id===editRecord);
 if(r)return '<form class="panel form" id="correct"><h2>Correct a submission</h2><p>'+esc(r.unit)+' · '+esc(r.type)+' · '+esc(r.date)+'</p><label>Item or activity<input name="item" required maxlength="120" value="'+esc(r.item)+'"></label>'+(['Sale','Expense'].includes(r.type)?priceFields(r):'')+'<label>'+(['Sale','Expense'].includes(r.type)?'Total amount (₦)':'Quantity ('+esc(r.uom)+')')+'<input name="value" type="number" min="'+(r.type==='Mortality'?1:0.001)+'" step="'+(r.type==='Mortality'?1:['Sale','Expense'].includes(r.type)?'.01':'.001')+'" value="'+r.value+'" required></label><label>Purchase or activity details<textarea name="detail" rows="5" maxlength="4000">'+esc(r.detail||'')+'</textarea></label><label>Reason for correction<textarea name="reason" required rows="3" maxlength="500"></textarea></label><button class="btn">Save correction</button> <button type="button" data-tab="records">Cancel</button></form>';
 const visible=all.filter(r=>matchesDate(r.date)&&(!auditFilter||r.unit===auditFilter));return dateControls()+'<section class="panel"><h2>Submitted records</h2><label>Farm unit <select id="auditUnit">'+opts(['All units',...units])+'</select></label>'+visible.map(r=>'<div class="review">'+entry(r)+'<button data-record="'+esc(r.id)+'">Correct</button></div>').join('')+(visible.length?'':'<p>No submissions match these filters.</p>')+'</section>';
}
function historyPanel(data){const changes=data.changes.filter(c=>matchesDate(farmDay(new Date(c.at))));return dateControls('Correction date')+'<section class="panel"><h2>Correction history</h2>'+(!changes.length?'<p>No corrections in this date range.</p>':'')+[...changes].reverse().map(c=>'<article class="staffrow"><b>'+esc(c.after.item)+'</b><small>'+esc(c.by)+' · '+esc(new Date(c.at).toLocaleString('en-GB',{timeZone:'Africa/Lagos'}))+'</small><p>'+esc(c.reason)+'</p><details><summary>Compare original and corrected values</summary>'+['item','value','detail','priceQty','priceUom','unitPrice'].filter(k=>c.before[k]!==c.after[k]).map(k=>'<p><b>'+k+'</b><br>'+esc(c.before[k]??'—')+' → '+esc(c.after[k]??'—')+'</p>').join('')+'</details></article>').join('')+'</section>'}
function bindOffice(){
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>changeOffice(b.dataset.tab));
 document.querySelectorAll('[data-record]').forEach(b=>b.onclick=()=>{editRecord=b.dataset.record;officeMessage='';render()});
 const filter=document.querySelector('#auditUnit');if(filter){filter.value=auditFilter||'All units';filter.onchange=()=>{auditFilter=filter.value==='All units'?'':filter.value;render()}}
 document.querySelectorAll('[data-member]').forEach(b=>b.onclick=()=>{const data=officeData(),m=data.team.find(x=>x.id===b.dataset.member);if(!m)return;
   if(b.dataset.action==='edit'){editMember=m.id;officeMessage='';render()}
   else if(b.dataset.action==='worker'&&m.active){workerId=m.id;entryUnit=m.units[0];entryType='Harvest';go(2)}
   else{m.active=!m.active;saveOffice(data);officeMessage='Worker status updated.';render()}});
 const form=document.querySelector('#staffForm');if(form)form.onsubmit=e=>{e.preventDefault();const f=new FormData(form),assigned=f.getAll('assigned'),email=f.get('email').trim().toLowerCase(),name=f.get('name').trim(),data=officeData();
 if(!name||!assigned.length||data.team.some(x=>x.email===email&&x.id!==editMember)){officeMessage='Enter a name, a unique email and at least one assigned unit.';document.querySelector('[role=status]').textContent=officeMessage;return}
 const m=data.team.find(x=>x.id===editMember)||{id:crypto.randomUUID(),active:true};if(!editMember)data.team.push(m);Object.assign(m,{name,email,units:assigned});saveOffice(data);officeMessage=editMember?'Worker changes saved.':'Demo invitation created. Choose Try worker view to record a submission.';editMember='';render()};
 const correct=document.querySelector('#correct');if(correct){const original=records().find(r=>r.id===editRecord);if(correct.querySelector('#pricing'))bindPricing(correct,()=>true);correct.onsubmit=e=>{e.preventDefault();const f=new FormData(correct),data=officeData(),before=records().find(r=>r.id===editRecord),reason=f.get('reason').trim(),after={...before,...priceData(Object.fromEntries(f)),item:f.get('item').trim(),value:Number(f.get('value')),detail:f.get('detail').trim()};
 if(!after.item||!reason){alert('Enter an item and the reason for this correction.');return}if(JSON.stringify(original)!==JSON.stringify(before)){officeMessage='The record changed. Review the current values.';render();return}
 if(after.unitPrice==before.unitPrice&&after.priceQty==before.priceQty&&after.priceUom==before.priceUom&&after.item===before.item&&after.value===before.value&&after.detail===(before.detail||'')){alert('Change a field before saving a correction.');return}
 data.changes.push({at:new Date().toISOString(),record:editRecord,by:'Demo founder',reason,before,after});saveOffice(data);editRecord='';officeMessage='Correction saved and recorded in the audit history.';render()}}
}
