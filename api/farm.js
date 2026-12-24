const {createHash}=require('node:crypto');
// Preserve the previous artwork for the owner while using the new app identity.
const previousLogos=new Set([
  "51e67e1471b8011b4e14cbefc9ea1cdc17700ed1219cab9a0a34a4c3f7dc40b3",
  "a1b4906c71f82302631c65818a991f449a8cb120a25e25024b87702646cc5dbe",
  "85147b161b88c13cbb249fab57472c92b1017090e0124774932e17f6838e520e",
  "174304e725339f7b3d4abceffad3bc319ef9c09f4fb989ab9ed64b8d7fbef180",
  "71decac17ec8ed73ee6a25a5513d80c32f2a75ab17112157244499f72f8e5ac0"
]);
function brandSettings(brand){
 const hiddenSlots=Object.keys(brand.images).filter(slot=>{
  const image=brand.images[slot];
  return typeof image==='string'&&previousLogos.has(createHash('sha256').update(image).digest('hex'));
 });
 return {...brand,name:brand.name==='Dynamic Farmhaus'?'DYN':brand.name,hiddenSlots};
}
const ownerPage=require('../server/owner-page.js');
const intelligence=require('../server/farm-intelligence');
const cookieName='__Host-2lf_session';
const replayHeaders={'Cache-Control':'private, no-store, max-age=0','Vary':'Cookie'};
module.exports=async function(req,res){
 for(const [k,v] of Object.entries(replayHeaders))res.setHeader(k,v);
 res.setHeader('X-Content-Type-Options','nosniff');
 const action=req.query.action||'session',body=req.body||{},method=req.method;
 const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
 try{
  if(method!=='GET'&&method!=='POST')fail(405,'Method unavailable.');
  if(method==='POST'&&(!req.headers.origin||new URL(req.headers.origin).host!==req.headers.host))fail(403,'Open the farm website to continue.');
  const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  const setCookie=(token,age)=>res.setHeader('Set-Cookie',cookieName+'='+token+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+age);
  if(action==='logout'&&method==='POST'){setCookie('',0);return res.json({ok:true})}
  if(!['google','oauth','register','signin','activate','exchange','password','brand','manifest','publicNews'].includes(action)&&!cookie)fail(401,'Sign in to continue.');
  const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!base||!key)fail(503,'Farm account sign-in is awaiting setup.');
  async function call(path,{method='GET',data,token=cookie,apiKey=key,headers={},authMode=false}={}){
   const response=await fetch(new URL(path,base),{method,headers:{apikey:apiKey,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',...headers},body:data===undefined?undefined:JSON.stringify(data)});
   if(!response.ok){
    if(method==='POST'&&/^\/rest\/v1\/(bsf_stage_log|poultry_day_log)$/.test(path)){
     const problem=await response.json().catch(()=>({}));
     if(problem.code==='23505')fail(409,'This batch code or flock day has already been recorded.');
     if(problem.code==='P0001')fail(400,problem.message);
     if(problem.code==='23514')fail(400,'Check quantities, dates and the flock balance.');
    }
    if(path==='/rest/v1/rpc/save_reconciliation'&&(await response.clone().json().catch(()=>({}))).code==='40001')fail(409,'The ledger or worksheet changed. Reopen this month and review the latest figures.');
    if(path.endsWith('/rpc/create_farm_section')){
     if(response.status===409)fail(409,'A section with this name already exists.');
     if(response.status===400)fail(400,'Use 2 to 48 characters and start with a letter.');
    }
    if(path.startsWith('/rest/v1/trainee_intake')&&response.status===409)fail(409,'This email is registered. Use the existing company entry.');
    if(path==='/auth/v1/verify')fail(400,'This setup link has expired or was already used. Ask for a fresh link.');
    if(path==='/auth/v1/user'&&method==='PUT')fail(400,'Password update failed. Choose a stronger password or request a fresh link.');
    if(path.startsWith('/auth/v1/signup'))fail(400,'Registration could not be completed. If already registered, sign in. Otherwise check email delivery.');
    if(path.startsWith('/auth/v1/token?grant_type=pkce'))fail(400,'Google verification expired. Start sign in again.');
    if(path.startsWith('/rest/v1/team_invites')&&response.status===409)fail(409,'This invitation already exists. Use the pending link or cancel it before inviting again.');
    if(response.status===429)fail(429,'Too many requests. Please try again later.');
    if(path.startsWith('/functions/v1/farm-worker-invite')){
     if(data?.mode?.startsWith('business-')){
      if(response.status===409)fail(409,'Check that the email is separate from worker accounts. Existing owners can use Email link to sign in.');
      fail(503,data.mode==='business-link'?'Private link unavailable. Refresh and try again.':'Email could not be sent. Create a private setup link or check SMTP.');
     }
     if(response.status===409)fail(409,data?.mode==='create-code'?'This email already has an account. Use another email or reset an existing worker code.':'Worker email is already registered or cannot be invited.');
     if(response.status===400)fail(400,'Check the worker name, email and selected farm units.');
     if(response.status===401||response.status===403)fail(403,'Company owner permission could not be confirmed. Sign in again.');
     if(response.status>=500)fail(503,data?.mode==='invite'||!data?.mode?'Worker invitation email could not be delivered. Check Supabase Auth email settings.':'Worker access code could not be issued. Check farm settings.');
    }
    if(response.status>=500)fail(503,'Farm authentication is temporarily unavailable.');
    if(authMode)fail(401,'Sign-in failed. Check your email and password, or ask the farm owner to activate your account.');
    if(path.startsWith('/auth/v1/otp'))fail(400,'Unable to send a sign-in link. Check your registered account and email delivery settings, or use password sign-in.');
    if(response.status===401)fail(401,'Your sign-in has expired.');
    fail(response.status,'Request could not be completed. Check your permissions and entries.');
   }
   const text=await response.text();return text?JSON.parse(text):null;
  }
  const notices='/rest/v1/farm_notices?';
  const noticeFields='id,title,message,kind,audience,starts_on,ends_on,revision,published';
  if(method==='GET'&&['publicNews','staffNews','manageNews'].includes(action)){
   const publicOnly=action==='publicNews',manage=action==='manageNews';
   const credentials=publicOnly?{token:''}:{};
   if(manage&&!await call('/rest/v1/rpc/is_company_owner',{method:'POST',data:{}}))fail(403,'Owner access required.');
   const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Lagos'}).format(new Date());
   const active='published=eq.true&starts_on=lte.'+day+'&or=(ends_on.is.null,ends_on.gte.'+day+')&';
   const path=notices+(manage?'':active)+(publicOnly?'audience=eq.Public&':'');
   if(req.query.image){
    if(!/^[a-f0-9-]{36}$/i.test(req.query.image))fail(400,'Invalid image.');
    const [post]=await call(path+'select=image&id=eq.'+req.query.image,credentials);
    if(!post?.image)fail(404,'Image unavailable.');
    res.setHeader('Content-Type','image/webp');
    return res.end(Buffer.from(post.image.split(',')[1],'base64'));
   }
   return res.json(await call(path+'select='+noticeFields+',has_image&order=priority.desc,created_at.desc,id',credentials));
  }
  const brandPath='/rest/v1/workspace_brand?id=eq.1&select=name,images,revision';
  if(action==='manifest'&&method==='GET')return res.json(require('../preview/farm.webmanifest.json'));
  if(action==='brand'&&method==='GET'){
   await call(brandPath,{token:''});
   return res.json({name:'DYN',images:{}});
  }
  const origin='https://dynamicfarmhaus.vercel.app/';
  if(action==='google'&&method==='POST'){
   const settings=await call('/auth/v1/settings',{token:''});
   if(!settings.external?.google)fail(400,'Google sign-in is awaiting setup. Use your email below.');
   const verifier=require('node:crypto').randomBytes(48).toString('base64url');
   const challenge=createHash('sha256').update(verifier).digest('base64url');
   res.setHeader('Set-Cookie','__Host-dyn_pkce='+verifier+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=600');
   const url=new URL('/auth/v1/authorize',base);
   url.search=new URLSearchParams({provider:'google',redirect_to:origin,code_challenge:challenge,code_challenge_method:'s256'}).toString();
   return res.json({url:url.href});
  }
  if(action==='register'&&method==='POST'){
   if(typeof body.email!=='string'||body.email.length>254||!body.email.includes('@')||
      typeof body.password!=='string'||body.password.length<10||body.password.length>256)fail(400,'Enter your email and a password of at least 10 characters.');
   await call('/auth/v1/signup?redirect_to='+encodeURIComponent(origin),{method:'POST',token:'',data:{email:body.email.trim(),password:body.password}});
   return res.json({ok:true});
  }
  if(action==='signin'&&method==='POST'){
   if(typeof body.email!=='string'||body.email.length>254)fail(400,'Enter your account email.');
   await call('/auth/v1/otp?redirect_to='+encodeURIComponent('https://dynamicfarmhaus.vercel.app/'),{method:'POST',token:'',data:{email:body.email.trim(),create_user:body.role==="worker"}});
   return res.json({ok:true});
  }
  let passwordToken;
  if(action==='oauth'&&method==='POST'){
   const verifier=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-dyn_pkce='))?.split('=')[1];
   if(!verifier||typeof body.code!=='string')fail(400,'Use the same browser to finish Google sign-in.');
   const auth=await call('/auth/v1/token?grant_type=pkce',{method:'POST',token:'',data:{auth_code:body.code,code_verifier:verifier}});
   passwordToken=auth.access_token;
  }
  if(action==='activate'){
   if(method!=='POST'||typeof body.hash!=='string'||!/^[-_a-zA-Z0-9]{20,256}$/.test(body.hash))fail(400,'Invalid setup link.');
   const auth=await call('/auth/v1/verify',{method:'POST',token:'',data:{type:'invite',token_hash:body.hash}});
   passwordToken=auth.access_token;
  }
  if(action==='password'){
   if(method!=='POST')fail(405,'Use the sign-in form.');
   if(typeof body.email!=='string'||body.email.length>254||!body.email.includes('@')||typeof body.password!=='string'||!body.password||body.password.length>1024)fail(400,'Enter your account email and password.');
   const authenticated=await call('/auth/v1/token?grant_type=password',{method:'POST',token:'',data:{email:body.email.trim().toLowerCase(),password:body.password},authMode:true});
   passwordToken=authenticated?.access_token;
  }
  const token=action==='exchange'&&method==='POST'?body.token:['oauth','password','activate'].includes(action)?passwordToken:cookie;
  if(typeof token!=='string'||token.length>12000||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))fail(401,'Sign in to continue.');
  const signingIn=['oauth','activate','password','exchange','session'].includes(action);
  if(action==='startBusiness'&&method==='POST'){
   if(typeof body.name!=='string'||!body.name.trim()||body.name.length>80||!['Normal','Standard','Multi-Purpose'].includes(body.plan))fail(400,'Select a plan and enter your business name.');
   await call('/rest/v1/rpc/start_business',{method:'POST',data:{p_name:body.name.trim(),p_plan:body.plan}});
   return res.json({ok:true});
  }
  if(action==='join'&&method==='POST'){
   await call('/rest/v1/rpc/join_team',{method:'POST',data:{p_id:body.id}});
   return res.json({ok:true});
  }
  const company=signingIn?await call('/rest/v1/rpc/open_company',{method:'POST',data:{},token}):null;
  if(company?.expired)fail(403,'Your company access period has ended. Contact your training provider to renew.');
  const [user,owner,unitRows]=await Promise.all([
   call('/auth/v1/user',{token}),
   call('/rest/v1/rpc/is_company_owner',{method:'POST',data:{},token}),
   call('/rest/v1/farm_units?select=code&order=code',{token})
  ]);
  const [profile]=await call('/rest/v1/staff?id=eq.'+encodeURIComponent(user.id)+'&select=id,display_name,role,active',{token});
  if(signingIn&&!profile&&company?.unassigned&&user.email_confirmed_at){
   const invitations=await call('/rest/v1/rpc/my_invitations',{method:'POST',data:{},token});
   if(action!=='session')setCookie(token,3600);
   return res.json({setup:true,email:user.email,invitations});
  }
  if(!profile?.active||(!owner&&profile.role!=='unit_worker'))fail(403,'This account has no active farm assignment.');
  const units=unitRows.map(x=>x.code);
  if(signingIn){
   const [brand]=await call(brandPath,{token});
   if(action!=='session'){if(method!=='POST')fail(405,'Use sign-in.');setCookie(token,3600)}
   return res.json({id:user.id,name:profile.display_name,owner,units,brand:brandSettings(brand),...company,aiEnabled:!!process.env.OPENAI_API_KEY});
  }
  if(action==='record'&&method==='POST'){
   if(body.expected_user&&body.expected_user!==user.id)fail(403,'Sign in as the worker who saved this entry.');
   if(!units.includes(body.unit_code))fail(403,'Unit access denied.');
   if(typeof body.receipt==='string'&&body.receipt.length>650000)fail(400,'Choose a smaller receipt image.');
   await call('/rest/v1/rpc/submit_farm_activity',{method:'POST',data:{p:body}});return res.json({ok:true});
  }
  if(action==='bsfLog'||action==='poultryLog'){
   const bsf=action==='bsfLog',table=bsf?'bsf_stage_log':'poultry_day_log';
   if(!units.includes(bsf?'BSF':'Poultry'))fail(403,'Unit access denied.');
   if(method==='GET')return res.json(await rows(table+'?order=farm_date.desc,created_at.desc,id'));
   const keys=bsf?['stage','source_id','batch','weight','unit','insect_count']:['flock','opening','added','departed','deaths','hens','eggs'];
   const entry=Object.fromEntries(['id','farm_date','notes',...keys].map(k=>[k,body[k]]));
   if(!/^[a-f0-9-]{36}$/i.test(entry.id||''))fail(400,'Invalid entry ID.');
   const existing=await call('/rest/v1/'+table+'?id=eq.'+entry.id+'&select=worker');
   if(existing[0]?.worker===user.id)return res.json({ok:true});
   await call('/rest/v1/'+table,{method:'POST',data:entry});return res.json({ok:true});
  }
  if(action==='batches'&&method==='GET')return res.json(await call('/rest/v1/bsf_batches?select=code,started_on,notes&order=started_on.desc,code'));
  if(action==='parse'&&method==='POST'){
   if(typeof body.note!=='string'||!body.note.trim()||body.note.length>1500)fail(400,'Enter a note of up to 1,500 characters.');
   return res.json(await intelligence.parse(body.note,units,body.date));
  }
  if(action==='scan'&&method==='POST'){
   if(typeof body.image!=='string'||body.image.length>650000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(body.image))fail(400,'Choose a valid receipt image.');
   return res.json(await intelligence.scan(body.image));
  }
  if(action==='tasks'||action==='support'||action==='invitations'){
   const task=action==='tasks',invite=action==='invitations';
   if(invite&&!owner)fail(403,'Owner access required.');
   const table=task?'daily_tasks':invite?'team_invites':'support_requests';
   if(method==='GET')return res.json(await rows(table+'?order='+(task?'done,due_on':invite?'expires_at':'created_at.desc')+',id'));
   if(body.id){
    if(typeof body.id!=='string'||!/^[-a-f0-9]{36}$/i.test(body.id))fail(400,'Invalid item.');
    const data=invite?undefined:task?{done:body.done}:{reply:body.reply};
    const changed=await call('/rest/v1/'+table+'?id=eq.'+body.id+'&select=id',{method:invite?'DELETE':'PATCH',data,headers:{Prefer:'return=representation'}});
    if(!changed.length)fail(403,'This item is unavailable.');
   }else{
    if(invite||task&&!owner)fail(403,'Owner access required.');
    const data=task?{unit_code:body.unit_code,title:String(body.title||'').trim(),due_on:body.due_on}:{topic:String(body.topic||'').trim(),message:String(body.message||'').trim()};
    await call('/rest/v1/'+table,{method:'POST',data});
   }
   return res.json({ok:true});
  }
  if(!owner)fail(403,'Owner access required.');
  if(action==='setPassword'&&method==='POST'){
   if(typeof body.password!=='string'||body.password.length<10||body.password.length>256)fail(400,'Use 10 to 256 characters.');
   await call('/auth/v1/user',{method:'PUT',data:{password:body.password}});
   return res.json({ok:true});
  }
  if(action==='createSection'&&method==='POST'){
   if(typeof body.name!=='string'||body.name.length>48)fail(400,'Enter a section name.');
   const code=await call('/rest/v1/rpc/create_farm_section',{method:'POST',data:{p_name:body.name}});
   return res.json({code});
  }
  if(action==='manageNews'&&method==='POST'){
   const {id,revision,kind,audience,published,starts_on,ends_on,image}=body;
   const title=String(body.title||'').trim(),message=String(body.message||'').trim();
   if(!title||title.length>90||!message||message.length>1500||!['Important','Announcement','Advertisement'].includes(kind)
      ||!['Public','Staff'].includes(audience)||typeof published!=='boolean'||!starts_on||ends_on&&ends_on<starts_on)
     fail(400,'Check the announcement text, audience and dates.');
   const data={title,message,kind,audience,published,starts_on,ends_on:ends_on||null};
   if(image!==undefined){
    if(image!==null&&(typeof image!=='string'||image.length>190000||!/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/.test(image)))fail(400,'Choose a valid picture.');
    data.image=image;
   }
   if(id){
    if(!/^[a-f0-9-]{36}$/i.test(id)||!Number.isSafeInteger(revision))fail(400,'Invalid post.');
    const saved=await call(notices+'id=eq.'+id+'&revision=eq.'+revision+'&select=id',{method:'PATCH',data:{...data,revision:revision+1},headers:{Prefer:'return=representation'}});
    if(!saved.length)fail(409,'Another device edited this post. Reopen Announcements to review it.');
   }else await call('/rest/v1/farm_notices',{method:'POST',data});
   return res.json({ok:true});
  }
  if(action==='trainees'||action==='inviteCompany'){
   if(!await call('/rest/v1/rpc/is_platform_owner',{method:'POST',data:{}}))fail(403,'Platform owner only.');
   if(action==='inviteCompany'){
    if(method!=='POST'||!Number.isSafeInteger(body.revision)||!/^[-a-f0-9]{36}$/i.test(body.id))fail(400,'Select a company.');
    const mode=body.manual===true?'business-link':'business-email';
    return res.json(await call('/functions/v1/farm-worker-invite',{method:'POST',data:{mode,id:body.id,revision:body.revision}}));
   }
   if(method==='GET')return res.json(await rows('trainee_intake?order=created_at.desc,id'));
   const email=String(body.email||'').trim().toLowerCase(),businessName=String(body.business_name||'').trim(),days=Number(body.access_days);
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||!businessName||businessName.length>120||!Number.isInteger(days)||days<1||days>3650||!['Trial','Complimentary'].includes(body.access_kind))fail(400,'Enter a valid email, company and access duration.');
   const data={email,business_name:businessName,access_days:days,access_kind:body.access_kind};
   if(body.id){
    if(!/^[a-f0-9-]{36}$/i.test(body.id)||!Number.isSafeInteger(body.revision))fail(400,'Invalid trainee record.');
    const changed=await call('/rest/v1/trainee_intake?id=eq.'+body.id+'&revision=eq.'+body.revision,{method:'PATCH',data:{...data,revision:body.revision+1},headers:{Prefer:'return=representation'}});
    if(!changed.length)fail(409,'This trainee was edited elsewhere. Reopen the page before saving.');
    return res.json(changed[0]);
   }
   const [saved]=await call('/rest/v1/trainee_intake',{method:'POST',data,headers:{Prefer:'return=representation'}});
   return res.json(saved);
  }
  if(action==='reconciliation'){
   const month=method==='GET'?req.query.month:body.month;
   if(typeof month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail(400,'Choose a reporting month.');
   const start=month+'-01';
   if(method==='POST'){
    const revision=await call('/rest/v1/rpc/save_reconciliation',{method:'POST',data:{p_month:start,p_revision:body.revision,p_sheet:body.sheet}});
    return res.json({revision});
   }
   const end=new Date(start+'T00:00:00Z');end.setUTCMonth(end.getUTCMonth()+1);
   const [records,saved]=await Promise.all([
    rows('farm_records?select=id,revision,farm_date,item,unit_code,kind,amount_ngn&voided=eq.false&kind=in.(sale,expense)&farm_date=gte.'+start+'&farm_date=lt.'+end.toISOString().slice(0,10)+'&order=farm_date,id'),
    call('/rest/v1/reconciliation_reviews?select=revision,worksheet,saved_at&month_start=eq.'+start+'&order=revision.desc&limit=1')
   ]);
   return res.json({records,saved:saved[0]||null});
  }
  if(action==='saveBrand'&&method==='POST'){
   const {name,images,revision}=body;
   const slots=['logo','cover','BSF','Poultry','Fishery','Piggery','Agriculture','Store'];
   if(typeof name!=='string'||!name.trim()||name.trim().length>80||!Number.isSafeInteger(revision)||!images||Array.isArray(images)||typeof images!=='object')fail(400,'Check the business name and images.');
   for(const [slot,image] of Object.entries(images)){
    if(!slots.includes(slot)||typeof image!=='string'||image.length>190000||!/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/.test(image))fail(400,'Upload a supported image.');
   }
   const [saved]=await call(brandPath+'&revision=eq.'+revision,{method:'PATCH',data:{name:name.trim(),images,revision:revision+1},headers:{Prefer:'return=representation'}});
   if(!saved)fail(409,'Branding was changed on another device. Reload before editing.');
   return res.json(brandSettings(saved));
  }
  if(action==='office'&&method==='GET'){res.setHeader('Content-Type','application/javascript');return res.end('('+ownerPage.toString()+')()')}
  async function rows(table){const result=[];let start=0;for(;;){const batch=await call('/rest/v1/'+table,{headers:{Range:start+'-'+(start+499)}});result.push(...batch);if(!batch.length)break;start+=batch.length;if(batch.length<500)break}return result}
  if(action==='data'&&method==='GET'){
   const tables={records:'farm_records?order=farm_date.desc,id',team:'staff?order=id',assignments:'staff_units?order=staff_id,unit_code',audit:'record_changes?order=changed_at.desc,record_id,revision',reports:'investor_reports?order=generated_at.desc,id'};
   const scopes={overview:['records'],ledger:['records','team'],operations:['records'],team:['team','assignments'],history:['audit','team'],reports:['reports']};
   const keys=req.query.section?scopes[req.query.section]:Object.keys(tables);
   if(!Array.isArray(keys))fail(400,'Unknown section.');
   return res.json(Object.fromEntries(await Promise.all(keys.map(async k=>[k,await rows(tables[k])]))));
  }
  if(action==='operations'&&method==='GET'){
   const [batches,stock,transfers]=await Promise.all(['bsf_batches?order=started_on.desc,code','farm_stock?order=unit_code,item,uom','farm_transfers?order=farm_date.desc,id'].map(rows));return res.json({batches,stock,transfers});
  }
  if(action==='batch'&&method==='POST'){await call('/rest/v1/bsf_batches',{method:'POST',data:{code:body.code.trim(),started_on:body.started_on,notes:body.notes}});return res.json({ok:true})}
  if(action==='transfer'&&method==='POST'){await call('/rest/v1/rpc/move_farm_stock',{method:'POST',data:{p:body}});return res.json({ok:true})}
  if(action==='receipt'&&method==='POST')return res.json({image:await call('/rest/v1/rpc/read_farm_receipt',{method:'POST',data:{p_id:body.id}})});
  if(action==='report'&&method==='POST'){
   if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(body.month))fail(400,'Choose a month.');
   const records=await rows('farm_records?select=farm_date,kind,unit_code,amount_ngn,voided&order=farm_date,id&farm_date=gte.'+body.month+'-01&farm_date=lt.'+new Date(Date.UTC(Number(body.month.slice(0,4)),Number(body.month.slice(-2)),1)).toISOString().slice(0,10));
   const report=await intelligence.report(body.month,records,body.ai===true);
   await call('/rest/v1/investor_reports',{method:'POST',data:{month_start:body.month+'-01',metrics_snapshot:report.metrics,narrative:report.narrative,model_name:report.model,generated_by:user.id}});return res.json(report);
  }
  if(action==='correct'&&method==='POST'){
   const changes={note:body.note,item:body.item,amount_ngn:body.amount_ngn,quantity:body.quantity,unit_price_ngn:body.unit_price_ngn,revision:body.revision+1,correction_reason:body.reason};
   const changed=await call('/rest/v1/farm_records?id=eq.'+encodeURIComponent(body.id)+'&revision=eq.'+Number(body.revision),{method:'PATCH',data:changes,headers:{Prefer:'return=representation'}});
   if(!changed.length)fail(409,'The record changed. Reload and review it.');return res.json({ok:true});
  }
  if(action==='worker-code'&&method==='POST'){
   if(body.reset===true){
    if(typeof body.id!=='string'||!/^[-0-9a-f]{36}$/i.test(body.id))fail(400,'Choose a registered worker.');
    const codeResult=await call('/functions/v1/farm-worker-invite',{method:'POST',data:{mode:'reset-code',id:body.id}});
    return res.json({ok:true,id:codeResult.id,code:codeResult.code,email:codeResult.email});
   }
   if(typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>120
      ||typeof body.email!=='string'||!body.email.includes('@')||body.email.length>254
      ||!Array.isArray(body.units)||!body.units.length||body.units.some(u=>!units.includes(u)))
       fail(400,'Enter worker name, email, and assigned units.');
   const codeResult=await call('/functions/v1/farm-worker-invite',{method:'POST',data:{
    mode:'create-code',name:body.name.trim(),email:body.email.trim(),units:body.units,active:body.active!==false
   }});
   return res.json({ok:true,id:codeResult.id,code:codeResult.code,email:body.email.trim().toLowerCase()});
  }
  if(action==='worker'&&method==='POST'){
   if(!body.name?.trim()||!Array.isArray(body.units)||!body.units.length||body.units.some(u=>!units.includes(u)))fail(400,'Provide a worker name and valid units.');
   let id=body.id;
   if(!id){
    const email=String(body.email||'').trim().toLowerCase();
    await call('/rest/v1/team_invites',{method:'POST',data:{email,display_name:body.name.trim(),units:body.units}});
    let emailed=true;
    try{await call('/auth/v1/otp?redirect_to='+encodeURIComponent(origin),{method:'POST',token:'',data:{email,create_user:true}})}
    catch{emailed=false}
    return res.json({ok:true,emailed});
   }
   await call('/rest/v1/rpc/configure_worker',{method:'POST',data:{p_id:id,p_name:body.name,p_units:body.units,p_active:body.active!==false}});return res.json({ok:true});
  }
  fail(404,'Unavailable.');
 }catch(e){res.status(e.status||500).json({error:e.status?e.message:'Farm service is temporarily unavailable.'})}
};

