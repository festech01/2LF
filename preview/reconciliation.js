async function openReconciliation(root){
 const currency=n=>Number(n).toLocaleString('en-NG',{style:'currency',currency:'NGN'});
 const accounts=['Bank','Cash'],balanceKeys=['bank_open','bank_actual','cash_open','cash_actual'];
 const cents=n=>Math.round(Number(n)*100);
 root.innerHTML='<span class="eyebrow">FINANCE</span><h1>Bank &amp; cash</h1><p>Compare the farm ledger with your bank statement and the cash you counted.</p><label>Reporting month<input type="month" required></label><div class="reconcile-body" aria-live="polite"></div>';
 const picker=root.querySelector('input'),body=root.querySelector('.reconcile-body');
 let month=today().slice(0,7),sequence=0,dirty=false;
 picker.value=month;
 picker.onchange=()=>{
  if(!picker.value||(dirty&&!confirm('Discard unsaved reconciliation changes?'))){picker.value=month;return}
  month=picker.value;dirty=false;load();
 };
 async function load(){
  const seq=++sequence;body.textContent='Loading monthly ledger…';
  try{const result=await api('reconciliation&month='+encodeURIComponent(month));if(seq===sequence&&root.isConnected)render(result)}
  catch(e){if(seq!==sequence)return;body.textContent=e.message;const b=document.createElement('button');b.textContent='Retry';b.onclick=load;body.append(b)}
 }
 function render({records,saved}){
  const prior=saved?.worksheet,versions=Object.fromEntries(records.map(r=>[r.id,r.revision]));
  const assignments={};let changed=false,revision=saved?.revision||0;
  for(const r of records){
   if(prior?.versions[r.id]===r.revision&&prior.accounts[r.id])assignments[r.id]=prior.accounts[r.id];
   if(prior&&prior.versions[r.id]!==r.revision)changed=true;
  }
  if(prior&&Object.keys(prior.versions).length!==records.length)changed=true;
  body.innerHTML='<form><div class="reconcile-accounts">'+accounts.map(account=>{
   const key=account.toLowerCase(),bank=key==='bank';
   const input=(field,label)=>'<label>'+label+' (₦)<input type="number" step="0.01" '+(bank?'':'min="0"')+' name="'+key+'_'+field+'"></label>';
   return '<section><h2>'+account+'</h2>'+input('open','Opening balance')+input('actual',bank?'Closing statement balance':'Closing cash count')+'<div data-total="'+key+'"></div></section>';
  }).join('')+'</div><details id="transferBox"><summary>Transfers between farm cash and bank</summary><label>Net cash deposited into bank (₦)<input type="number" step="0.01" name="transfer"></label><small>Deposits minus withdrawals. Enter a negative amount if you withdrew more than you deposited. Transfers leave combined funds unchanged.</small></details><h2>Ledger payments</h2><p class="sub">Choose where each sale was received or each expense was paid. Choose Unpaid if no money moved during this month.</p><div id="paymentRows"></div><label>Reconciliation notes<textarea name="note" maxlength="2000" rows="3" placeholder="Explain differences, pending deposits or bank charges"></textarea></label><p id="reviewStatus" role="status"></p><div class="row"><button type="submit">Save monthly review</button><button type="button" id="exportReview">Export worksheet</button></div><p id="saveStatus" role="status"></p></form>';
  const form=body.querySelector('form'),a=form.elements,saveStatus=form.querySelector('#saveStatus');
  for(const k of balanceKeys)a[k].value=prior?.balances[k]??'';
  a.transfer.value=prior?.transfer||0;a.note.value=prior?.note||'';
  if(prior?.transfer)form.querySelector('#transferBox').open=true;
  const rows=form.querySelector('#paymentRows');
  rows.innerHTML=records.map(r=>'<article class="reconcile-payment"><div><b>'+safe(r.item)+'</b><small>'+safe(r.farm_date)+' · '+safe(r.unit_code)+' · '+safe(r.kind)+'</small></div><strong>'+currency(r.amount_ngn)+'</strong><label>Payment account<select data-id="'+safe(r.id)+'"><option value="">Choose account</option>'+[...accounts,'Unpaid'].map(k=>'<option '+(assignments[r.id]===k?'selected':'')+'>'+k+'</option>').join('')+'</select></label></article>').join('')||'<p>No sales or expenses recorded this month.</p>';
  function calculate(){
   const transfer=cents(a.transfer.value);
   const totals=accounts.map(account=>{
    const key=account.toLowerCase(),opening=a[key+'_open'],actual=a[key+'_actual'];
    let received=0,paid=0;
    for(const r of records)if(assignments[r.id]===account){if(r.kind==='sale')received+=cents(r.amount_ngn);else paid+=cents(r.amount_ngn)}
    const moved=key==='bank'?transfer:-transfer,expected=opening.value===''?null:cents(opening.value)+received-paid+moved;
    const difference=expected===null||actual.value===''?null:cents(actual.value)-expected;
    return {key,account,received,paid,moved,expected,difference,opening:opening.value===''?null:cents(opening.value),actual:actual.value===''?null:cents(actual.value)};
   });
   const pending=records.filter(r=>!assignments[r.id]).length;
   const status=pending||totals.some(t=>t.difference===null)?'Incomplete':totals.some(t=>t.difference!==0)?'Difference to investigate':'Balanced';
   return {totals,pending,status};
  }
  function refresh(){
   const {totals,pending,status}=calculate();
   for(const t of totals){
    const show=n=>n===null?'—':currency(n/100);
    form.querySelector('[data-total="'+t.key+'"]').innerHTML='<small>Receipts '+show(t.received)+' · Payments '+show(t.paid)+'</small><p>Expected closing <b>'+show(t.expected)+'</b></p><p>Actual minus expected <b>'+show(t.difference)+'</b></p>';
   }
   form.querySelector('#reviewStatus').textContent=status+' · '+pending+' unassigned payment'+(pending===1?'':'s')+(changed?' · Ledger changed since the last save. Review the current figures.':'');
  }
  if(revision)saveStatus.textContent='Saved review '+revision+' · '+new Date(saved.saved_at).toLocaleString('en-NG',{timeZone:'Africa/Lagos'});
  form.oninput=e=>{if(e.target.dataset.id){if(e.target.value)assignments[e.target.dataset.id]=e.target.value;else delete assignments[e.target.dataset.id]}dirty=true;saveStatus.textContent='Unsaved changes';refresh()};
  form.onsubmit=async e=>{
   e.preventDefault();const sheet={versions,accounts:assignments,balances:Object.fromEntries(balanceKeys.map(k=>[k,a[k].value===''?null:Number(a[k].value)])),transfer:Number(a.transfer.value),note:a.note.value};
   const controls=[...form.querySelectorAll('input,select,textarea,button'),picker];controls.forEach(el=>el.disabled=true);
   try{const r=await api('reconciliation',{month,revision,sheet});revision=r.revision;dirty=false;changed=false;refresh();saveStatus.textContent='Monthly review saved · revision '+revision}
   catch(err){saveStatus.textContent=err.message}
   finally{controls.forEach(el=>el.disabled=false)}
  };
  form.querySelector('#exportReview').onclick=()=>{
   if(!form.reportValidity())return;
   const {totals,pending,status}=calculate(),units=n=>n===null?'':n/100;
   downloadSheets('Bank-cash-'+month,[['Summary',[['Month','Status','Unassigned','Saved revision','Notes'],[month,status,pending,dirty||changed||!revision?'Draft':revision,a.note.value],[],['Account','Opening (₦)','Receipts','Payments','Net transfers','Expected closing','Actual closing','Difference'],...totals.map(t=>[t.account,...[t.opening,t.received,t.paid,t.moved,t.expected,t.actual,t.difference].map(units)])]],['Payments',[['Date','Unit','Item','Kind','Amount (₦)','Account','Ledger ID'],...records.map(r=>[r.farm_date,r.unit_code,r.item,r.kind,Number(r.amount_ngn),assignments[r.id]||'Unassigned',r.id])]]]);
  };
  refresh();
 }
 await load();
}
