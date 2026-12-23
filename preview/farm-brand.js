const businessUnits=['BSF','Poultry','Fishery','Piggery','Agriculture','Store'];
let business={name:'Dynamic Farmhaus',images:{},revision:1};
let storedBrand=business;
const validImage=value=>typeof value==='string' && /^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(value);
function businessTitle(name){
 return name==='Dynamic Farmhaus'?'<span class="dynamic-word" aria-label="Dynamic"><span aria-hidden="true" style="--i:0">D</span><span aria-hidden="true" style="--i:1">y</span><span aria-hidden="true" style="--i:2">n</span><span aria-hidden="true" style="--i:3">a</span><span aria-hidden="true" style="--i:4">m</span><span aria-hidden="true" style="--i:5">i</span><span aria-hidden="true" style="--i:6">c</span></span> Farmhaus':safe(name);
}
function applyBrand(settings){
 storedBrand=settings;
 const hidden=new Set(settings.hiddenSlots||[]);
 const images=Object.fromEntries(Object.entries(settings.images).filter(([slot])=>!hidden.has(slot)));
 business={...settings,images};
 document.title=settings.name+' · Farm operations';
 document.querySelectorAll('[data-business]').forEach(el=>el.innerHTML=businessTitle(settings.name));
 const logo=document.querySelector('#businessLogo');
 const custom=validImage(business.images.logo);
 logo.hidden=false;
 logo.classList.toggle('app-symbol',!custom);
 logo.src=custom?business.images.logo:'/farm-icon-192.png';
 document.querySelector('[rel="apple-touch-icon"]').href=logo.src;
}
async function loadBrand(){
 try{applyBrand(await api('brand'))}catch{applyBrand(business)}
}
function unitMark(unit){
 const image=business.images[unit];
 return (validImage(image)?'<img class="unit-photo" alt="" src="'+image+'">':'')+'<strong>'+safe(unit)+'</strong>';
}
function unitTiles(units,clickable){
 return '<div class="unitstrip">'+units.map(unit=>{
  const label={BSF:'Black Soldier Fly',Poultry:'Flock records',Fishery:'Pond records',Store:'Shared supplies',Agriculture:'Crop records',Piggery:'Herd records'}[unit]||'';
  const tag=clickable?'button':'div';
  return '<'+tag+' class="tile" data-farm-unit="'+safe(unit)+'">'+unitMark(unit)+'<small>'+label+'</small></'+tag+'>';
 }).join('')+'</div>';
}
function farmFocus(){
 const cover=business.images.cover;
 return '<section class="hero business-hero">'+(validImage(cover)?'<img class="cover-photo" src="'+cover+'" alt="">':'')+'<div><span class="eyebrow">FARM OPERATIONS</span><h2>'+businessTitle(business.name)+'</h2><p>Production, stock and finances</p></div></section>';
}
async function prepareImage(file,slot){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12000000)throw Error('Choose a JPG, PNG or WebP image under 12 MB.');
 const url=URL.createObjectURL(file),img=new Image();
 try{
  img.src=url;await img.decode();
  const canvas=document.createElement('canvas');
  let scale=Math.min(1,(slot==='cover'?1440:640)/Math.max(img.width,img.height));
  for(let i=0;i<10;i++){
   canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL('image/webp',.82);
   if(data.length<=190000&&validImage(data))return data;
   scale*=.75;
  }
  throw Error('This browser could not resize the image. Try a smaller file.');
 }finally{URL.revokeObjectURL(url)}
}
function brandingEditor(content,save){
 const draft=structuredClone(storedBrand);
 content.innerHTML='<h2>Business branding</h2><p>Your name and photos appear on the sign-in page and in the farm workspace.</p><form><label>Business name<input name="businessName" maxlength="80" required></label><div class="brand-grid"></div><button type="submit">Save branding</button> <span role="status"></span></form>';
 const form=content.querySelector('form'),status=form.querySelector('[role=status]'),grid=form.querySelector('.brand-grid');
 form.elements.businessName.value=draft.name;
 let busy=0;
 for(const slot of ['logo','cover',...businessUnits]){
  const label=slot==='logo'?'Business logo':slot==='cover'?'Cover photo':slot+' photo';
  const card=document.createElement('section');card.className='upload-card';
  card.innerHTML='<label>'+label+'<input type="file" accept="image/png,image/jpeg,image/webp"></label><img alt=""><button type="button">Remove</button>';
  grid.append(card);
  const input=card.querySelector('input'),pic=card.querySelector('img'),remove=card.querySelector('button');
  function refresh(){pic.hidden=remove.hidden=!draft.images[slot];if(pic.hidden)pic.removeAttribute('src');else pic.src=draft.images[slot]}
  refresh();
  if(draft.hiddenSlots?.includes(slot)){
   const label=document.createElement('small');
   label.textContent='Previous logo · hidden from the app';
   card.append(label);
   input.addEventListener('change',()=>label.remove(),{once:true});
   remove.addEventListener('click',()=>label.remove(),{once:true});
  }
  remove.onclick=()=>{delete draft.images[slot];input.value='';refresh()};
  input.onchange=async()=>{
   if(!input.files.length)return;
   busy++;input.disabled=true;remove.disabled=true;form.querySelector('[type=submit]').disabled=true;
   try{draft.images[slot]=await prepareImage(input.files[0],slot);refresh();status.textContent='Ready to save.'}catch(e){status.textContent=e.message}finally{busy--;input.disabled=false;remove.disabled=false;form.querySelector('[type=submit]').disabled=busy>0}
  };
 }
 form.onsubmit=async e=>{
  e.preventDefault();draft.name=form.elements.businessName.value.trim();
  if(busy||!draft.name){status.textContent='Enter a business name.';return}
  const fields=[...form.querySelectorAll('button,input')];fields.forEach(el=>el.disabled=true);
  try{const saved=await save(draft);applyBrand(saved);draft.revision=saved.revision;status.textContent='Branding saved.'}catch(e){status.textContent=e.message}finally{fields.forEach(el=>el.disabled=false)}
 };
}
function farmIcon(key){
 const paths={
  news:'M3 9h5l12-5v16L8 15H3z M8 9v6l2 6H6l-2-6',
  sections:'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 18h7 M17.5 14.5v7',
  overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  bsf:'M5 20Q4 6 21 3Q22 18 8 18 M3 22L16 9',
  poultry:'M19 15c0 4-3 6-7 6s-7-2-7-6S9 3 12 3s7 8 7 12z',
  ledger:'M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5',
  operations:'M3 7l9-4 9 4-9 5z M3 7v10l9 5 9-5V7 M12 12v10',
  reports:'M3 3v18h18 M7 17v-5 M12 17V8 M17 17V5',
  team:'M15 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M4 21v-2a8 8 0 0 1 16 0v2',
  history:'M4 10a8 8 0 1 1 1 8 M3 4v6h6 M12 7v6l4 2',
  trainees:'M3 21V8l9-5 9 5v13H3z M9 21v-6h6v6',reconcile:'M3 7l9-4 9 4H3z M5 20h14 M7 10v7 M12 10v7 M17 10v7',branding:'M3 5h18v14H3z M4 17l5-5 4 3 3-4 5 6',entry:'M4 20l4-1L20 7l-3-3L5 16z'
 };
 return '<svg class="nav-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
}
