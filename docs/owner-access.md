# Owner and worker access

Vercel serves the public sign-in page from preview/. The same-origin API verifies the Supabase session and the current staff account on each request. The owner workspace module is in server/ and is returned only after an owner check. Worker entries use the worker token under row-level security. Session expiry requires a new sign-in link.

## Activate the dedicated farm project

1. Apply the repository's migrations in timestamp order in the dedicated Dynamic Farmhaus Supabase project. Set the Auth Site URL to https://dynamicfarmhaus.vercel.app and allow that address as a redirect. Disable public registration and configure your sending domain for Auth emails.
2. Create the owner's verified Supabase Auth user. In a trusted SQL session run the transaction below, substituting the actual Auth UUID and name. The company_owner table has a single slot. No browser operation can grant this role.
3. Set Vercel production environment variables SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SERVICE_ROLE_KEY for project 2lf. Redeploy after updating them. Keep the service key server-side.
4. Sign in as the owner, invite a worker, and select assigned units. Test from separate browser sessions. Verify that the worker can submit to their own unit, cannot submit to other units, and gets HTTP 403 on the office, data, worker, and correct API actions. Verify that deactivation immediately blocks subsequent requests.
5. If a worker received an Auth invitation but provisioning was interrupted, look up the invited UUID in Auth. As the signed-in owner call configure_worker with that UUID and the intended assignments before the worker signs in again.

```sql
begin;
insert into public.staff(id,display_name,role,active)
values ('<verified-owner-uuid>', '<owner name>', 'super_admin', true)
on conflict(id) do update set role='super_admin',active=true;
insert into farm_private.company_owner(user_id) values ('<verified-owner-uuid>');
commit;
```


## Worker invitation service (December 2026)

The Dynamic Farmhaus API now supports an owner-protected Supabase Edge Function named `farm-worker-invite`. It validates the requesting user's Supabase Auth JWT, checks `public.is_company_owner()`, and only then uses Supabase's server-side administrator credential to send a worker invitation. It does not reveal the credential to Vercel, GitHub, or the browser.

The Edge Function must be deployed in the **existing Dynamic Farmhaus Supabase project** with JWT verification **enabled**. Its entrypoint is `supabase/functions/farm-worker-invite/index.ts`. When `SUPABASE_SERVICE_ROLE_KEY` is absent from Vercel, `api/farm.js` calls this function instead. The earlier documented Vercel service key is therefore optional as a legacy fallback, not necessary for this path. Existing worker access checks, assignment RPC, and records remain unchanged.

**Email delivery:** Configure [Supabase Auth custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for the Dynamic Farmhaus project before inviting workers outside your Supabase organization's team. The default Supabase mail service is restricted to team member addresses and approximately two messages per hour. The edge function does not bypass these email restrictions. Use a verified sender domain and the SMTP credentials in Supabase Auth settings, never in GitHub or chat. Ensure the Auth redirect allowlist includes `https://dynamicfarmhaus.vercel.app/`.

Test with a new, non-privileged worker email after SMTP setup. The owner assigns only the intended units and verifies the worker cannot view the owner office or edit other farm units. Do not repeatedly invite an address already present in Supabase Auth.
