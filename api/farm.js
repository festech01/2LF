const ownerPage=require('../server/owner-page.js');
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
  if(!['signin','exchange','password'].includes(action)&&!cookie)fail(401,'Sign in to continue.');
  const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!base||!key)fail(503,'Farm account sign-in is awaiting setup.');
  async function call(path,{method='GET',data,token=cookie,apiKey=key,headers={},authMode=false}={}){
   const response=await fetch(new URL(path,base),{method,headers:{apikey:apiKey,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',...headers},body:data===undefined?undefined:JSON.stringify(data)});
   if(!response.ok){
    if(response.status===429)fail(429,'Too many requests. Please try again later.');
    if(path.startsWith('/functions/v1/farm-worker-invite')){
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
  if(action==='signin'&&method==='POST'){
   if(typeof body.email!=='string'||body.email.length>254)fail(400,'Enter your account email.');
   await call('/auth/v1/otp?redirect_to='+encodeURIComponent('https://2lf.vercel.app/'),{method:'POST',token:'',data:{email:body.email.trim(),create_user:false}});
   return res.json({ok:true});
  }
  let passwordToken;
  if(action==='password'){
   if(method!=='POST')fail(405,'Use the sign-in form.');
   if(typeof body.email!=='string'||body.email.length>254||!body.email.includes('@')||typeof body.password!=='string'||!body.password||body.password.length>1024)fail(400,'Enter your account email and password.');
   const authenticated=await call('/auth/v1/token?grant_type=password',{method:'POST',token:'',data:{email:body.email.trim().toLowerCase(),password:body.password},authMode:true});
   passwordToken=authenticated?.access_token;
  }
  const token=action==='exchange'&&method==='POST'?body.token:action==='password'?passwordToken:cookie;
  if(typeof token!=='string'||token.length>12000||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))fail(401,'Sign in to continue.');
  const user=await call('/auth/v1/user',{token});
  const [profile]=await call('/rest/v1/staff?id=eq.'+encodeURIComponent(user.id)+'&select=id,display_name,role,active',{token});
  if(!profile?.active)fail(403,'This account has no active farm assignment.');
  const owner=await call('/rest/v1/rpc/is_company_owner',{method:'POST',data:{},token});
  if(!owner&&profile.role!=='unit_worker')fail(403,'Account access is unavailable.');
  const units=(await call('/rest/v1/farm_units?select=code&order=code',{token})).map(x=>x.code);
  if(action==='exchange'||action==='session'||action==='password'){
   if(action==='exchange'||action==='password'){if(method!=='POST')fail(405,'Use sign-in.');setCookie(token,3600)}
   return res.json({name:profile.display_name,owner,units});
  }
  if(action==='record'&&method==='POST'){
   if(!units.includes(body.unit_code))fail(403,'Unit access denied.');
   const allowed=['client_entry_id','farm_date','unit_code','kind','item','quantity','uom','supplier','unit_price_ngn','amount_ngn','note'];
   await call('/rest/v1/farm_records',{method:'POST',data:Object.fromEntries(allowed.filter(k=>k in body).map(k=>[k,body[k]]))});return res.json({ok:true});
  }
  if(!owner)fail(403,'Owner access required.');
  if(action==='office'&&method==='GET'){res.setHeader('Content-Type','application/javascript');return res.end('('+ownerPage.toString()+')()')}
  async function rows(table){const result=[];let start=0;for(;;){const batch=await call('/rest/v1/'+table,{headers:{Range:start+'-'+(start+499)}});result.push(...batch);if(!batch.length)break;start+=batch.length}return result}
  if(action==='data'&&method==='GET'){
   const [records,team,assignments,audit,reports]=await Promise.all(['farm_records?order=farm_date.desc,id','staff?order=id','staff_units?order=staff_id,unit_code','record_changes?order=changed_at.desc,record_id,revision','investor_reports?order=generated_at.desc,id'].map(rows));
   return res.json({records,team,assignments,audit,reports});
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
    const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
    const invited=secret
     ?await call('/auth/v1/invite?redirect_to='+encodeURIComponent('https://2lf.vercel.app/'),{method:'POST',token:secret,apiKey:secret,data:{email:body.email}})
     :await call('/functions/v1/farm-worker-invite',{method:'POST',data:{email:body.email}});
    id=invited.id;
   }
   await call('/rest/v1/rpc/configure_worker',{method:'POST',data:{p_id:id,p_name:body.name,p_units:body.units,p_active:body.active!==false}});return res.json({ok:true});
  }
  fail(404,'Unavailable.');
 }catch(e){res.status(e.status||500).json({error:e.status?e.message:'Farm service is temporarily unavailable.'})}
};
