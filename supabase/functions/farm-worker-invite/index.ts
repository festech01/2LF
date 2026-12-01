// 2LF worker invitations: runs only inside the project's Supabase Edge runtime.
// This function deliberately never returns or logs any Supabase administrator key.
const reply=(status,error,id)=>new Response(JSON.stringify(id?{id}:{error}),{
 status, headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}
});
Deno.serve(async req=>{
 if(req.method!=="POST")return reply(405,"Method unavailable.");
 const auth=req.headers.get("authorization")||"";
 const bearer=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(auth);
 if(!bearer)return reply(401,"Sign in as the farm owner.");
 const base=Deno.env.get("SUPABASE_URL");
 const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const publishable=req.headers.get("apikey")||Deno.env.get("SUPABASE_ANON_KEY");
 if(!base||!service||!publishable)return reply(503,"Invitation service is not configured.");
 let email;
 try {
  const data=await req.json();
  if(typeof data?.email!=="string")return reply(400,"Enter a valid worker email.");
  email=data.email.trim().toLowerCase();
  if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))return reply(400,"Enter a valid worker email.");
 } catch {return reply(400,"Invalid invitation request.");}
 const userHeaders={"apikey":publishable,"Authorization":"Bearer "+bearer[1],"Content-Type":"application/json"};
 try{
  // Both of these calls use the requesting user's JWT, not the administrator key.
  const account=await fetch(new URL("/auth/v1/user",base),{headers:userHeaders});
  if(!account.ok)return reply(401,"Sign in as the farm owner.");
  const user=await account.json();
  if(typeof user?.id!=="string")return reply(401,"Sign in as the farm owner.");
  const check=await fetch(new URL("/rest/v1/rpc/is_company_owner",base),{
   method:"POST",headers:userHeaders,body:"{}"
  });
  if(!check.ok||await check.json()!==true)return reply(403,"Company owner access required.");
  // Elevated key is used for this single operation only, after verifying the owner.
  const invited=await fetch(new URL("/auth/v1/invite?redirect_to="+encodeURIComponent("https://2lf.vercel.app/"),base),{
   method:"POST",
   headers:{"apikey":service,"Authorization":"Bearer "+service,"Content-Type":"application/json"},
   body:JSON.stringify({email})
  });
  if(!invited.ok){
   if(invited.status===429)return reply(429,"Too many invitations. Try again later.");
   if([400,409,422].includes(invited.status))return reply(409,"Worker email is already registered or cannot be invited.");
   return reply(503,"Invitation delivery failed. Check Supabase Auth email settings.");
  }
  const created=await invited.json();
  if(typeof created?.id!=="string")return reply(502,"Invitation response is incomplete.");
  return reply(200,undefined,created.id);
 }catch{return reply(503,"Worker invitation service is temporarily unavailable.");}
});
