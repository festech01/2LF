
function fieldGuide(){
 const art=[
  ['BSF','Black Soldier Fly','/learning/bsf-life-cycle.jpg','Eggs, larvae, pupae and adult flies'],
  ['Poultry','Poultry','/field-art/poultry.webp','Rooster and hen'],
  ['Agriculture','Agriculture','/field-art/maize.webp','Maize plant and cob']
 ];
 const cover=validImage(business.images.cover)&&business.images.cover!==business.images.logo?`<img class="field-cover" src="${business.images.cover}" alt="">`:'';
 return `<section class="fieldbook" aria-label="Farm units">
   <div class="field-heading">${cover}<h2>${businessTitle(business.name)}</h2><p>Production, stock and finances</p></div>
   <div class="plates">${art.map(([key,label,path,alt])=>{

    return `<a href="${path}" class="plate" data-art="${key}">
      <img src="${path}" alt="${alt}">
      <span>${label} <b aria-hidden="true">&#8599;&#65038;</b></span></a>`;
   }).join('')}</div>
   <div class="other-units">${['Fishery','Piggery','Store'].map(name=>'<span>'+name+'</span>').join('')}</div>
 </section>`;
}
function enlargePicture(source,title){
 const dialog=document.createElement('dialog');
 dialog.className='picture-view';
 dialog.innerHTML='<button type="button">Close</button><img><p></p>';
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.querySelector('p').textContent=title;
 const img=dialog.querySelector('img');
 img.src=source;img.alt=title;
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);dialog.showModal();
}
document.addEventListener('click',e=>{
 const plate=e.target.closest('[data-art]');
 if(!plate)return;
 e.preventDefault();
 const img=plate.querySelector('img');
 enlargePicture(img.src,img.alt);
});
function newsPicture(action,post){
 return '/api/farm?action='+action+'&image='+post.id+'&revision='+post.revision;
}
let newsRequest=0;
async function refreshNews(reset=false){
 const board=document.querySelector('#bulletin'),request=++newsRequest;
 const action=account?'staffNews':'publicNews';
 function clear(){board.hidden=true;board.replaceChildren();board.dataset.version=''}
 if(reset)clear();
 try{
  const response=await fetch('/api/farm?action='+action,{cache:'no-store'});
  if(!response.ok)throw Error();
  const posts=await response.json();
  if(request!==newsRequest)return;
  if(!posts.length)return clear();
  const version=posts.map(p=>p.id+':'+p.revision).join(',');
  if(board.dataset.version===version)return;
  board.dataset.version=version;
  function show(index){
   const post=posts[index];
   board.hidden=false;
   board.classList.toggle('urgent',post.kind==='Important');
   board.innerHTML=`${post.has_image?'<button class="news-photo" aria-label="Enlarge announcement image"><img alt=""></button>':''}
     <div class="news-copy"><small>${safe(post.kind)}</small><strong>${safe(post.title)}</strong>
      ${post.message.length>125?`<details><summary>Read full message</summary><div>${safe(post.message)}</div></details>`:`<div>${safe(post.message)}</div>`}
     </div>${posts.length>1?`<button class="next-post">Next · ${index+1}/${posts.length}</button>`:''}`;
   if(post.has_image){
    const img=board.querySelector('img');
    img.src=newsPicture(action,post);
    img.parentNode.onclick=()=>enlargePicture(img.src,post.title);
   }
   if(posts.length>1)board.querySelector('.next-post').onclick=()=>show((index+1)%posts.length);
  }
  show(0);
 }catch{if(request===newsRequest)clear()}
}
setInterval(()=>{if(!document.hidden&&navigator.onLine)refreshNews()},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshNews()});
function sectionEditor(content,go){
 content.innerHTML=`<h1>Farms / Plots</h1><p>Each section has daily records, stock, ledger filters and financial reports. Assign workers after creating a section.</p>
 <form><label>New section name<input name="name" placeholder="Goat rearing" minlength="2" maxlength="48" required></label>
 <button type="submit">Create section</button></form>
 <button id="assignSection">Assign workers</button>
 ${account.units.map(unit=>`<article class="entry"><h3>${safe(unit)}</h3>
 <button data-unit="${safe(unit)}">Record activity</button>
 ${['BSF','Poultry'].includes(unit)?`<button data-production="${unit.toLowerCase()}">Production log</button>`:''}</article>`).join('')}`;
 content.querySelector('#assignSection').onclick=()=>go('team');
 content.querySelectorAll('[data-production]').forEach(b=>b.onclick=()=>go(b.dataset.production));
 content.querySelectorAll('[data-unit]').forEach(b=>b.onclick=()=>{
  go('entry');
  const picker=view.querySelector('[name=unit_code]');
  picker.value=b.dataset.unit;picker.dispatchEvent(new Event('change'));
 });
 const owner=account;
 submit(content.querySelector('form'),async d=>{
  const {code}=await api('createSection',d);
  if(owner!==account)return;
  owner.units=[...new Set([...owner.units,code])].sort();
  if(content.isConnected){sectionEditor(content,go);msg.textContent=code+' added. Assign workers to give them access.'}
 });
}
async function newsEditor(content){
 content.innerHTML='<p role="status">Loading announcements…</p>';
 let posts;
 try{posts=await api('manageNews')}
 catch(e){content.textContent=e.message;return}
 if(!content.isConnected)return;
 function editor(post={}){
  const status=p=>!p.published?'Draft':p.starts_on>today()?'Scheduled':p.ends_on&&p.ends_on<today()?'Expired':'Live';
  content.innerHTML=`<h1>${post.id?'Edit post':'Announcements & ads'}</h1>
   <form>
    <div class="row"><label>Type<select name="kind"><option>Announcement</option><option>Important</option><option>Advertisement</option></select></label>
    <label>Audience<select name="audience"><option value="Staff">Signed in team only</option><option value="Public">Public sign-in page and team</option></select></label></div>
    <label>Headline<input name="title" required maxlength="90" value="${safe(post.title)}"></label>
    <label>Message<textarea required rows="4" name="message" maxlength="1500">${safe(post.message)}</textarea></label>
    <div class="row"><label>Start date (Lagos)<input type="date" name="starts_on" required value="${post.starts_on||today()}"></label>
    <label>Last day (optional)<input type="date" name="ends_on" value="${post.ends_on||''}"></label></div>
    <label>Image (optional)<input type="file" accept="image/jpeg,image/png,image/webp"></label>
    <div class="news-preview" hidden><img alt="Post preview"><button type="button">Remove image</button></div>
    <label>Visibility<select name="visibility"><option value="draft">Draft · hidden</option><option value="live">Publish on selected dates</option></select></label>
    <p role="status"></p><button type="submit">Save post</button>
    ${post.id?'<button type="button" id="cancelPost">Cancel</button>':''}
   </form><h2>Post history</h2>
   ${posts.map((p,i)=>`<article class="entry"><strong>${safe(p.title)}</strong><small>${status(p)} · ${p.audience} · ${p.kind} · ${p.starts_on}</small>
   <button data-edit-post="${i}">Edit</button>${p.published?`<button data-withdraw="${i}">Withdraw</button>`:''}</article>`).join('')||'<p>No posts yet.</p>'}`;
  const form=content.querySelector('form'),f=form.elements,feedback=form.querySelector('p');
  f.kind.value=post.kind||'Announcement';f.audience.value=post.audience||'Staff';
  f.visibility.value=post.published?'live':'draft';
  const file=form.querySelector('[type=file]'),preview=form.querySelector('.news-preview');
  let image;
  function picture(src){
   preview.hidden=!src;
   if(src)preview.querySelector('img').src=src;
  }
  if(post.has_image)picture(newsPicture('manageNews',post));
  preview.querySelector('button').onclick=()=>{image=null;file.value='';picture(null)};
  file.onchange=async()=>{
   if(!file.files.length)return;
   const save=form.querySelector('[type=submit]');
   save.disabled=file.disabled=preview.querySelector('button').disabled=true;
   feedback.textContent='Preparing image…';
   try{image=await prepareImage(file.files[0],'cover');picture(image);feedback.textContent=''}
   catch(e){feedback.textContent=e.message;file.value=''}
   finally{save.disabled=file.disabled=preview.querySelector('button').disabled=false}
  };
  async function savePost(data){
   await api('manageNews',data);
   refreshNews();
   if(!content.isConnected)return;
   await newsEditor(content);
   msg.textContent=data.published?'Post saved for the selected dates.':'Saved as a draft.';
  }
  submit(form,async d=>{
   feedback.textContent='';
   if(d.ends_on&&d.ends_on<d.starts_on){feedback.textContent='Choose a last day on or after the start.';return}
   try{await savePost({...d,id:post.id,revision:post.revision,image,published:d.visibility==='live'})}
   catch(e){feedback.textContent=e.message}
  });
  if(post.id)form.querySelector('#cancelPost').onclick=()=>editor();
  content.querySelectorAll('[data-edit-post]').forEach(b=>b.onclick=()=>{editor(posts[b.dataset.editPost]);content.scrollIntoView()});
  content.querySelectorAll('[data-withdraw]').forEach(b=>b.onclick=async()=>{
   b.disabled=true;
   try{await savePost({...posts[b.dataset.withdraw],published:false})}
   catch(e){msg.textContent=e.message;b.disabled=false}
  });
 }
 editor();
}

