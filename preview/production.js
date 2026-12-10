async function productionPanel(root,key){
 const bsf=key==='bsf',action=bsf?'bsfLog':'poultryLog',stages=['Eggs','Neonates','Larvae'];
 const fmt=n=>Number(n).toLocaleString('en-NG',{maximumFractionDigits:4});
 const rate=(n,d)=>d?fmt(Math.round(1000*n/d)/10)+'%':'—';
 const grams=r=>Number(r.weight)*(r.unit==='kg'?1000:1);
 const sum=(list,fn)=>list.reduce((n,r)=>n+fn(r),0);
 const options=list=>list.map(s=>'<option>'+safe(s)+'</option>').join('');
 const fields=[['opening','Opening birds'],['added','Birds added'],['departed','Sold or moved out'],['deaths','Birds lost to death'],['hens','Laying hens present today'],['eggs','Eggs collected']];
 const title=bsf?'BSF production':'Poultry flocks';
 let log=[],month=today().slice(0,7),filter='',entryOpen=false;
 root.innerHTML='<p role="status">Loading '+title+'…</p>';
 try{log=await api(action)}catch(e){root.textContent=e.message;return}
 function selected(){return log.filter(r=>r.farm_date.startsWith(month)&&(!filter||(bsf?r.batch:r.flock)===filter))}
 function stageLabel(r){return r.stage+' · '+r.farm_date+' · '+fmt(r.weight)+' '+r.unit+' · '+r.batch+' · '+r.id.slice(0,8)}
 function card(label,value){return '<article class="card"><span>'+safe(label)+'</span><strong>'+safe(value)+'</strong></article>'}
 function summary(list){
  if(bsf){
   const lots=log.filter(r=>r.stage==='Eggs'&&r.farm_date.startsWith(month)&&(!filter||r.batch===filter));
   const hatchPercent=()=>{
    const valid=lots.map(egg=>({egg,offspring:log.filter(r=>r.source_id===egg.id)})).filter(x=>Number(x.egg.insect_count)>0&&x.offspring.length&&x.offspring.every(n=>n.insect_count!=null));
    return [rate(sum(valid,x=>sum(x.offspring,n=>Number(n.insect_count))),sum(valid,x=>Number(x.egg.insect_count))),valid.length];
   };
   const [pct,count]=hatchPercent();
   const codes=new Set(lots.map(r=>r.batch));
   const paired=log.filter(r=>r.stage==='Neonates'&&codes.has(r.batch)&&Number(r.insect_count)>0).map(n=>({n,larvae:log.filter(l=>l.source_id===n.id)})).filter(x=>x.larvae.length&&x.larvae.every(l=>l.insect_count!=null));
   const recovery=rate(sum(paired,x=>sum(x.larvae,l=>Number(l.insect_count))),sum(paired,x=>Number(x.n.insect_count)));
   return '<div class="kpis">'+stages.map(s=>card(s+' collected',fmt(sum(list.filter(r=>r.stage===s),grams))+' g')).join('')+card('Recorded hatch to date',pct)+card('Larval recovery to date',recovery)+'</div><p class="sub">Hatch % uses neonates counted so far ÷ eggs counted for '+count+' eligible egg batches started in this month. Later hatch records follow the original batch. Larval recovery uses harvested larvae counted ÷ neonates counted from matched source entries in those batches. Enter counts at both stages to see percentages.</p>';
  }
  return ['Noilers','Layers'].filter(f=>!filter||filter===f).map(f=>{
   const days=list.filter(r=>r.flock===f).sort((a,b)=>a.farm_date.localeCompare(b.farm_date));
   if(!days.length)return '<section class="flock-summary"><h3>'+f+'</h3><p>No daily counts recorded for this month.</p></section>';
   const first=days[0],last=days[days.length-1],dead=sum(days,r=>r.deaths),eggs=sum(days,r=>r.eggs),added=sum(days,r=>r.added);
   const expected=month===today().slice(0,7)?Number(today().slice(-2)):new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate();
   const complete=days.length===expected;
   return '<section class="flock-summary"><h3>'+f+'</h3><small>'+days.length+' of '+expected+' days recorded · latest count '+safe(last.farm_date)+'</small><div class="kpis">'+card('First opening',fmt(first.opening))+card('Latest closing',fmt(last.closing))+card('Deaths recorded',fmt(dead))+card('Eggs collected',fmt(eggs))+card('Laying performance',rate(eggs,sum(days,r=>r.hens)))+card('Mortality',complete?rate(dead,first.opening+added):'Incomplete')+'</div><small>Birds added: '+fmt(added)+' · Sold or moved: '+fmt(sum(days,r=>r.departed))+'</small></section>';
  }).join('')+'<p class="sub">Laying % = eggs ÷ total laying hens across recorded days × 100. Mortality % = deaths ÷ (opening birds + birds added) × 100. Missing days are left open.</p>';
 }
 function history(list){
  if(!list.length)return '<p>No entries for this selection.</p>';
  const daily=bsf?'<details><summary>Daily weights</summary>'+[...new Set(list.map(r=>r.farm_date))].map(date=>'<p><b>'+safe(date)+'</b> · '+stages.map(s=>s+' '+fmt(sum(list.filter(r=>r.stage===s&&r.farm_date===date),grams))+' g').join(' · ')+'</p>').join('')+'</details>':'';
  return daily+list.map(r=>{
   const source=bsf&&r.source_id?log.find(p=>p.id===r.source_id):null;
   const details=bsf?'Egg batch '+safe(r.batch)+' · '+fmt(r.weight)+' '+r.unit+(r.insect_count!=null?' · Count '+fmt(r.insect_count):'')+(source?'<br>From '+safe(stageLabel(source)):''):'Opening '+r.opening+' · Added '+r.added+' · Moved or sold '+r.departed+' · Deaths '+r.deaths+' · Closing '+r.closing+'<br>Laying hens '+r.hens+' · Eggs '+r.eggs+' · Laying '+rate(r.eggs,r.hens);
   return '<article class="entry"><b>'+safe(r.farm_date)+' · '+safe(bsf?r.stage:r.flock)+'</b><div>'+details+'</div>'+(r.notes?'<p>'+safe(r.notes)+'</p>':'')+'</article>';
  }).join('');
 }
 function draw(){
  root.innerHTML='<div class="production-head"><div><span class="eyebrow">'+(bsf?'BLACK SOLDIER FLY':'POULTRY')+'</span><h2>'+title+'</h2></div><button id="newProduction">'+(entryOpen?'Close form':bsf?'Record a collection':'Record flock day')+'</button></div><div id="productionForm"></div><div class="row"><label>Reporting month<input type="month" id="prodMonth" required></label><label>'+(bsf?'Egg batch':'Flock')+'<select id="prodFilter"><option value="">All '+(bsf?'batches':'flocks')+'</option>'+options(bsf?[...new Set(log.map(r=>r.batch))]:['Noilers','Layers'])+'</select></label></div><div id="productionResults"></div>';
  const m=root.querySelector('#prodMonth'),f=root.querySelector('#prodFilter');m.value=month;f.value=filter;
  function results(){const list=selected();root.querySelector('#productionResults').innerHTML=summary(list)+'<h3>Records</h3>'+(account.owner&&list.length?'<button id="exportProduction">Export selection to Excel</button>':'')+history(list);
   const ex=root.querySelector('#exportProduction');
   if(ex)ex.onclick=()=>{
    const name=(bsf?'BSF':'Poultry')+'-'+month+'-'+(filter||'all');
    const groups=root.querySelectorAll('.flock-summary');
    const metrics=[['Group','Metric','Value']];
    for(const section of (groups.length?groups:[root.querySelector('#productionResults')])){
     const group=section.querySelector('h3')?.textContent||filter||'All';
     for(const card of section.querySelectorAll('.card'))metrics.push([bsf?(filter||'All batches'):group,card.querySelector('span').textContent,card.querySelector('strong').textContent]);
    }
    if(bsf){
     const daily={};
     for(const r of list){daily[r.farm_date]??={Eggs:0,Neonates:0,Larvae:0};daily[r.farm_date][r.stage]+=grams(r)}
     const details=list.map(r=>({...r,grams:grams(r),source_collection:r.source_id?stageLabel(log.find(x=>x.id===r.source_id)):''}));
     downloadSheets(name,[['Selected month',metrics],['Daily weights',[['Date','Eggs (g)','Neonates (g)','Larvae (g)'],...Object.entries(daily).map(([day,d])=>[day,d.Eggs,d.Neonates,d.Larvae])]],['Batch collections',exportRows(details,['farm_date','batch','stage','weight','unit','grams','insect_count','source_collection','source_id','id','notes','worker'])]]);
    }else{
     const sheets=['Noilers','Layers'].filter(f=>!filter||filter===f).map(f=>[f,exportRows(list.filter(r=>r.flock===f).map(r=>({...r,laying_percent:r.hens?100*r.eggs/r.hens:null})),['farm_date','flock','opening','added','departed','deaths','closing','hens','eggs','laying_percent','notes','worker'])]);
     downloadSheets(name,[['Selected month',metrics],...sheets]);
    }
   };
  }
  m.onchange=()=>{if(m.value){month=m.value;results()}};f.onchange=()=>{filter=f.value;results()};
  if(bsf){
   const open=document.createElement('button');open.type='button';open.textContent='Learning guide';
   open.onclick=()=>{
    const guide=document.createElement('dialog');guide.className='bsf-guide';guide.setAttribute('aria-label','BSF learning guide');
    const close=document.createElement('button');close.textContent='← Back to BSF records';close.onclick=()=>guide.close();
    const page=document.createElement('iframe');page.title='Black soldier fly life cycle and larval anatomy';page.src='/learning/bsf.html';
    guide.append(close,page);root.append(guide);
    guide.addEventListener('close',()=>{guide.remove();open.focus()},{once:true});guide.showModal();
   };
   root.querySelector('.production-head').append(open);
  }
  root.querySelector('#newProduction').onclick=()=>{entryOpen=!entryOpen;draw()};results();
  if(entryOpen)form(root.querySelector('#productionForm'));
 }
 function form(host){
  host.innerHTML='<form class="production-form"><label>Record date<input required name="farm_date" type="date" max="'+today()+'" value="'+today()+'"></label>'+(bsf?'<label>Stage<select name="stage">'+options(stages)+'</select></label><div id="originField"></div><div class="row"><label>Newly collected weight<input required type="number" min="0.0001" step="0.0001" name="weight"></label><label>Measure<select name="unit">'+options(['g','kg'])+'</select></label></div><label>Insect count, measured or estimated (optional)<input name="insect_count" type="number" min="0" step="1"></label><small>Record each collection once. Add another collection only for new insects from that batch.</small>':'<label>Flock<select name="flock">'+options(['Noilers','Layers'])+'</select></label><div class="row prod-counts">'+fields.map(([key,label])=>'<label>'+label+'<input required name="'+key+'" type="number" min="0" step="1" '+(['added','departed','deaths'].includes(key)?'value="0"':'')+'></label>').join('')+'</div><output></output>')+'<label>Collection or flock notes<textarea name="notes" maxlength="2000" rows="3"></textarea></label><button type="submit">Save record</button><p role="status"></p></form>';
  const el=host.querySelector('form'),a=el.elements,status=el.querySelector('[role=status]');let id=crypto.randomUUID(),last='';
  function origin(){
   const isEgg=a.stage.value==='Eggs',prior=a.stage.value==='Neonates'?'Eggs':'Neonates';
   const sources=log.filter(r=>r.stage===prior&&r.farm_date<=a.farm_date.value);
   el.querySelector('#originField').innerHTML=isEgg?'<label>New egg batch code<input required name="batch" maxlength="60" placeholder="Example: BSF-07DEC-A"></label>':'<label>Source '+prior.toLowerCase()+' collection<select required name="source_id"><option value="">Choose source collection</option>'+sources.map(r=>'<option value="'+r.id+'">'+safe(stageLabel(r))+'</option>').join('')+'</select></label>';
  }
  function balance(){const closing=Number(a.opening.value)+Number(a.added.value)-Number(a.departed.value)-Number(a.deaths.value);el.querySelector('output').textContent=a.opening.value?'Closing birds: '+fmt(closing):''}
  function opening(){const prev=log.filter(r=>r.flock===a.flock.value&&r.farm_date<a.farm_date.value)[0];a.opening.value=prev?.closing??'';balance()}
  if(bsf){origin();a.stage.onchange=origin;a.farm_date.onchange=origin}else{opening();a.flock.onchange=opening;a.farm_date.onchange=opening;el.oninput=balance}
  el.onsubmit=async e=>{
   e.preventDefault();const button=el.querySelector('[type=submit]');if(button.disabled)return;
   const data=Object.fromEntries(new FormData(el));
   if(bsf){data.batch=data.source_id?log.find(r=>r.id===data.source_id).batch:data.batch.trim();data.source_id=data.source_id||null;data.insect_count=data.insect_count===''?null:Number(data.insect_count)}
   const payload=JSON.stringify(data);if(last&&last!==payload)id=crypto.randomUUID();last=payload;button.disabled=true;
   try{await api(action,{...data,id});entryOpen=false;filter=bsf?data.batch:data.flock;month=data.farm_date.slice(0,7);msg.textContent='Production record saved.';log=await api(action);draw()}catch(err){status.textContent=err.message}finally{button.disabled=false}
  };
 }
 draw();
}
