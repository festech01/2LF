const calendar = new Intl.DateTimeFormat('en-CA', {timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'});
function farmDay(instant=new Date()){
  const parts=Object.fromEntries(calendar.formatToParts(instant).map(({type,value})=>[type,value]));
  return [parts.year,parts.month,parts.day].join('-');
}
function shiftDate(day,n){
  const d=new Date(day+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);
}
function showDate(day){
  return new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
}
const presets={all:'All dates',today:'Today',week:'Last 7 days',month:'This month',last:'Last month',custom:'Custom range'};
function periodFor(key,today=farmDay()){
 const first=today.slice(0,7)+'-01',last=shiftDate(first,-1);
 const ranges={all:['',''],today:[today,today],week:[shiftDate(today,-6),today],month:[first,today],last:[last.slice(0,7)+'-01',last]};
 return ranges[key];
}
let period={key:'all',from:'',to:''};
function matchesDate(day){return (!period.from||day>=period.from)&&(!period.to||day<=period.to)}
function dateLabel(){
 if(!period.from&&!period.to)return 'All dates';
 if(!period.to)return 'From '+showDate(period.from);
 if(!period.from)return 'Through '+showDate(period.to);
 return period.from===period.to?showDate(period.from):showDate(period.from)+' – '+showDate(period.to);
}
function dateControls(label='Farm date'){
 return '<section class="datebox" aria-label="'+label+' filter"><div><strong>'+label+'</strong><small>'+dateLabel()+'</small></div><label>Period<select id="datePreset">'+Object.entries(presets).map(([key,name])=>'<option value="'+key+'" '+(key===period.key?'selected':'')+'>'+name+'</option>').join('')+'</select></label><form id="customDates"><label>Start date<input type="date" name="from" value="'+period.from+'"></label><label>End date<input type="date" name="to" value="'+period.to+'"></label></form><button type="button" class="btn" id="exportPeriod">Export to Excel ↓</button></section>';
}
function bindDates(){
 const picker=document.querySelector('#datePreset');if(!picker)return;
 const form=document.querySelector('#customDates'), download=document.querySelector('#exportPeriod');
 const {from,to}=form.elements;
 function valid(){
   to.setCustomValidity(from.value&&to.value&&from.value>to.value?'End date must be on or after the start date.':'');
   return form.reportValidity();
 }
 function apply(){
   if(!valid())return;
   period={key:from.value||to.value?'custom':'all',from:from.value,to:to.value};render();
 }
 from.onchange=apply;to.onchange=apply;
 form.onsubmit=e=>{e.preventDefault();apply()};
 picker.onchange=()=>{
   if(picker.value==='custom'){from.focus();return}
   const [from,to]=periodFor(picker.value);period={key:picker.value,from,to};render();
 };
 download.onclick=()=>{if(valid())downloadWorkbook()};
}
function monthlyGrowth(all){
 const month=farmDay().slice(0,7)+'-01',previousEnd=shiftDate(month,-1),previousStart=previousEnd.slice(0,7)+'-01';
 const revenue=(from,to)=>sum(all.filter(r=>r.date>=from&&r.date<=to),'Sale');
 const previous=revenue(previousStart,previousEnd);
 return previous?(100*(revenue(month,farmDay())/previous-1)).toFixed(1)+'%':'—';
}
