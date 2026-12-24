// DYN: owner-authorized worker onboarding, with email invitations and offline access codes.
// SUPABASE_SERVICE_ROLE_KEY never leaves the Supabase server runtime.
const respond=(status,data)=>new Response(JSON.stringify(data),{
 status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}
});
const authError=(status,message)=>respond(status,{error:message});
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 unambiguous symbols, 5 bits each
function newAccessCode(){
 const bytes=new Uint8Array(16);
 crypto.getRandomValues(bytes);
 const letters=Array.from(bytes,x=>alphabet[x&31]).join("");
 return "DYN-"+letters.match(/.{4}/g).join("-");
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
 if(req.method!=="POST")return authError(405,"Method unavailable.");
 const match=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(req.headers.get("authorization")||"");
 if(!match)return authError(401,"Sign in as the farm owner.");
 const base=Deno.env.get("SUPABASE_URL"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const publishable=req.headers.get("apikey")||Deno.env.get("SUPABASE_ANON_KEY");
 if(!base||!secret||!publishable)return authError(503,"Worker access service is unavailable.");
 const userHeaders={"apikey":publishable,"Authorization":"Bearer "+match[1],"Content-Type":"application/json"};
 const adminHeaders={"apikey":secret,"Authorization":"Bearer "+secret,"Content-Type":"application/json"};
 let data;
 try{data=await req.json()}catch{return authError(400,"Invalid worker request.");}
 const mode=data?.mode||"invite";
 try{
  // Independently check the login and one-person owner permission for every operation.
  const account=await fetch(new URL("/auth/v1/user",base),{headers:userHeaders});
  if(!account.ok)return authError(401,"Sign in as the farm owner.");
  const user=await account.json();
  if(typeof user?.id!=="string")return authError(401,"Sign in as the farm owner.");
  const owner=await fetch(new URL("/rest/v1/rpc/is_platform_owner",base),{
   method:"POST",headers:userHeaders,body:"{}"
  });
  if(!owner.ok||await owner.json()!==true)return authError(403,"Company owner access required.");
  if(mode==="business-email"||mode==="business-link"){
   if(!uuid.test(data.id)||!Number.isSafeInteger(data.revision))return authError(400,"Invalid registration.");
   const prepared=await fetch(new URL("/rest/v1/rpc/prepare_company_invite",base),{
    method:"POST",headers:userHeaders,body:JSON.stringify({p_id:data.id,p_revision:data.revision})
   });
   if(!prepared.ok)return authError(403,"Platform owner required.");
   const address=await prepared.json();
   if(!address)return authError(409,"Refresh the list and use an email separate from staff accounts.");
   const redirect="https://dynamicfarmhaus.vercel.app/";
   const manual=mode==="business-link";
   const endpoint=manual?"/auth/v1/admin/generate_link":"/auth/v1/invite";
   const response=await fetch(new URL(endpoint+"?redirect_to="+encodeURIComponent(redirect),base),{
    method:"POST",headers:adminHeaders,body:JSON.stringify(manual?{type:"invite",email:address}:{email:address})
   });
   if(!response.ok){
    if(response.status===429)return authError(429,"Too many invitations. Try again later.");
    if(manual)return authError(409,"Unable to issue a new invitation. If this email already has an account, use Email link on the sign-in page.");
    return authError(503,"Email delivery failed. Create a private setup link instead.");
   }
   if(!manual)return respond(200,{accepted:true});
   const invitation=await response.json();
   if(!invitation.hashed_token)return authError(502,"Setup link unavailable.");
   return respond(200,{link:redirect+"#setup="+encodeURIComponent(invitation.hashed_token)});
  }
  if(mode==="reset-code"){
   const id=data?.id;
   if(typeof id!=="string"||!uuid.test(id)||id===user.id)return authError(400,"Choose a registered worker.");
   const profile=await fetch(new URL("/rest/v1/staff?id=eq."+encodeURIComponent(id)+"&role=eq.unit_worker&select=id",base),{headers:userHeaders});
   if(!profile.ok)return authError(503,"Unable to confirm the worker profile.");
   const rows=await profile.json();
   if(!Array.isArray(rows)||rows.length!==1)return authError(403,"Only registered workers can receive access codes.");
   const code=newAccessCode();
   const changed=await fetch(new URL("/auth/v1/admin/users/"+encodeURIComponent(id),base),{
    method:"PUT",headers:adminHeaders,body:JSON.stringify({password:code})
   });
   if(!changed.ok)return authError(503,"Could not regenerate the worker's access code.");
   const updated=await changed.json();
   return respond(200,{id,code,email:typeof updated?.email==="string"?updated.email:""});
  }
  const email=typeof data?.email==="string"?data.email.trim().toLowerCase():"";
  if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))return authError(400,"Enter a valid worker email address.");
  const name=typeof data?.name==="string"?data.name.trim():"";
  const units=data?.units;
  if(!name||name.length>120||!Array.isArray(units)||units.length===0||units.length>20
   ||units.some(unit=>typeof unit!=="string")||new Set(units).size!==units.length)
    return authError(400,"Enter a worker name and select valid farm units.");
  // Check assignments before creating an Auth user, reducing provisioning failures.
  const options=await fetch(new URL("/rest/v1/farm_units?select=code",base),{headers:userHeaders});
  if(!options.ok)return authError(503,"Unable to validate farm units.");
  const permitted=new Set((await options.json()).map(x=>x.code));
  if(units.some(unit=>!permitted.has(unit)))return authError(400,"Select only valid farm units.");
  const available=await fetch(new URL("/rest/v1/rpc/worker_email_available",base),{
   method:"POST",headers:adminHeaders,body:JSON.stringify({p_email:email})
  });
  if(!available.ok||await available.json()!==true)return authError(409,"Use a separate worker email.");
  async function enrol(id){
   const result=await fetch(new URL("/rest/v1/rpc/enrol_new_worker",base),{
    method:"POST",headers:adminHeaders,body:JSON.stringify({p_owner:user.id,p_id:id,p_name:name,p_units:units,p_active:data.active!==false})
   });
   return result.ok;
  }
  if(mode==="invite"){
   // Keep the original email-based invitation option.
   const invited=await fetch(new URL("/auth/v1/invite?redirect_to="+encodeURIComponent("https://dynamicfarmhaus.vercel.app/"),base),{
    method:"POST",headers:adminHeaders,body:JSON.stringify({email})
   });
   if(!invited.ok){
    if(invited.status===429)return authError(429,"Too many invitations. Try again later.");
    if([400,409,422].includes(invited.status))return authError(409,"This email is registered or cannot receive an invitation.");
    return authError(503,"Invitation could not be delivered. Check Supabase Auth email settings.");
   }
   const person=await invited.json();
   if(typeof person?.id!=="string")return authError(502,"Invitation result was incomplete.");
   if(!await enrol(person.id))return authError(409,"Could not assign this worker. Use a separate email from business owners.");
   return respond(200,{id:person.id});
  }
  if(mode!=="create-code")return authError(400,"Invalid worker access method.");
  const code=newAccessCode();
  const created=await fetch(new URL("/auth/v1/admin/users",base),{
   method:"POST",headers:adminHeaders,
   body:JSON.stringify({email,password:code,email_confirm:true})
  });
  if(!created.ok){
   if(created.status===429)return authError(429,"Too many worker accounts created. Try again later.");
   if([400,409,422].includes(created.status))return authError(409,"This email already has an account. Use an unused worker email or reset an existing worker code.");
   return authError(503,"Could not create the worker's account.");
  }
  const person=await created.json();
  if(typeof person?.id!=="string")return authError(502,"Worker account response is incomplete.");
  if(!await enrol(person.id))return authError(503,"The account was created but unit assignment failed. Contact the administrator; do not create a duplicate account.");
  return respond(200,{id:person.id,code});
 }catch{return authError(503,"Worker access service is temporarily unavailable.");}
});
