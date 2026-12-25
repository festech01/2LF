let installEvent=null;
const installHelp=document.querySelector('#installHelp'),nativeInstall=document.querySelector('#nativeInstall');
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;nativeInstall.hidden=false});
document.querySelector('#installFarm').onclick=()=>installHelp.showModal();
nativeInstall.onclick=async()=>{
 if(!installEvent)return;
 const current=installEvent;
 installEvent=null;
 nativeInstall.hidden=true;
 installHelp.close();
 await current.prompt();
};
document.querySelector('#closeInstall').onclick=()=>installHelp.close();
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
const farmDB=new Promise((resolve,reject)=>{const r=indexedDB.open('2lf-pending-activity',1);r.onupgradeneeded=()=>r.result.createObjectStore('pending',{keyPath:'client_entry_id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
async function queueOp(mode,operation){const db=await farmDB;return new Promise((resolve,reject)=>{const tx=db.transaction('pending',mode),req=operation(tx.objectStore('pending'));tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(tx.error)})}
let syncing=false;
async function syncFarm(){
 if(syncing||!account?.id||!navigator.onLine)return;
 const uid=account.id;syncing=true;try{for(const row of await queueOp('readonly',s=>s.getAll())){if(row.user!==uid||account?.id!==uid)continue;await api('record',{...row.record,expected_user:uid});await queueOp('readwrite',s=>s.delete(row.client_entry_id))}}
 finally{syncing=false;await pendingStatus()}
}
async function pendingStatus(){const el=document.querySelector('#queueStatus');if(!el||!account?.id)return;const list=(await queueOp('readonly',s=>s.getAll())).filter(x=>x.user===account.id);el.textContent=list.length?list.length+' pending on this device. Sign in and sync to submit.':'All entries synced.'}
window.addEventListener('appinstalled',()=>{document.querySelector('#installFarm').hidden=true});
async function submitActivity(record){const uid=account.id;if(!uid)throw Error('Sign in again before recording.');if(navigator.onLine){try{await api('record',{...record,expected_user:uid});return 'Record submitted.'}catch(e){if(!e.temporary)throw e}}
 await queueOp('readwrite',s=>s.put({client_entry_id:record.client_entry_id,user:uid,record}));return 'Saved on this device. Pending sync.'}
async function receiptData(file){
 if(!file?.size)return null;if(!file.type.startsWith('image/'))throw Error('Choose a receipt photo.');
 const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas'),scale=Math.min(1,1000/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const img=canvas.toDataURL('image/jpeg',.68);if(img.length>650000)throw Error('Crop the photo closer to the receipt.');return img;
}
function wireExtras(f){
 const a=f.elements;let list=[];
 function batchOptions(){const bound=a.unit_code.value==='BSF';f.querySelector('#batchField').hidden=!bound;a.batch_code.disabled=!bound;const previous=a.batch_code.value;a.batch_code.replaceChildren(new Option('Unassigned',''),...list.filter(x=>x.started_on<=a.farm_date.value).map(x=>new Option(x.code,x.code)));a.batch_code.value=[...a.batch_code.options].some(o=>o.value===previous)?previous:''}
 const cacheKey='2lf-batch-list-'+account.id;
 try{list=JSON.parse(localStorage.getItem(cacheKey)||'[]')}catch{}
 batchOptions();if(account.units.includes('BSF'))api('batches').then(v=>{list=v;localStorage.setItem(cacheKey,JSON.stringify(v));batchOptions()}).catch(()=>{});
 a.unit_code.addEventListener('change',batchOptions);a.farm_date.addEventListener('change',batchOptions);
 f.querySelector('#retrySync').onclick=()=>navigator.onLine?syncFarm().catch(e=>msg.textContent=e.message):connectionStatus(false);pendingStatus().catch(()=>{});
 const parse=f.querySelector('#parseQuick');parse.disabled=!account.aiEnabled;parse.onclick=async()=>{parse.disabled=true;try{const d=await api('parse',{note:a.quick.value,date:today()});if(account.units.includes(d.unit_code))a.unit_code.value=d.unit_code;if([...a.kind.options].some(o=>o.value===d.kind))a.kind.value=d.kind;a.kind.dispatchEvent(new Event('change'));a.unit_code.dispatchEvent(new Event('change'));for(const k of ['item','note','farm_date','uom'])if(d[k])a[k].value=d[k];a.value.value=(['expense','sale'].includes(a.kind.value)?d.amount_ngn:d.quantity)??'';batchOptions();msg.textContent='Review the draft, then submit.'}catch(e){msg.textContent=e.message}finally{parse.disabled=false}};
}
