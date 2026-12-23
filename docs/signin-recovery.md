# Dynamic Farmhaus sign-in recovery and configuration

This guide is for the Dynamic Farmhaus farm project only.

## Symptoms

- The frontend asks for an email but does not deliver a link.
- An unregistered email address cannot sign in: the endpoint explicitly sets `create_user:false`.
- A working Supabase Auth user must also have an active `public.staff` row and the appropriate farm access. The company owner must be registered in `farm_private.company_owner`.
- Vercel Preview does not automatically inherit variables that are configured for Production only. Do not connect preview branches to the live farm database simply to get a preview login working.

## Setup checklist

1. Open the **same Supabase project whose URL is configured as SUPABASE_URL in Dynamic Farmhaus production**. Do not use another application's Supabase database.
2. In **Authentication > Users**, confirm that the exact owner email exists, is verified, and has a password configured if using password login. Create the account through Supabase's trusted administrator interface if needed; public sign-up stays disabled.
3. If the Dynamic Farmhaus migrations were never applied, follow their order in `supabase/migrations/`. Do not rerun an unreviewed migration on a live project.
4. Using the owner's verified Supabase Auth UUID, complete the owner role registration exactly as described in `docs/owner-access.md`. Do not grant company-owner access from a public web form.
5. Set the Supabase Auth **Site URL** to `https://dynamicfarmhaus.vercel.app` and allow it as a redirect. Check email templates and the Email provider.
6. For reliable sign-in emails, configure a dedicated verified custom SMTP provider in Supabase Auth. The built-in email service has restrictive limits, so do not keep clicking the email button repeatedly.
7. The application supports **email + password** after this branch is deployed, alongside the existing sign-in link. Password login still requires a pre-registered, active staff account. Never paste passwords or API keys in tickets, chats, GitHub or public logs.
8. `SUPABASE_SERVICE_ROLE_KEY` is required for the **worker invitation** route only, not for regular owner password sign-in. If you configure it, store it only in Vercel's server environment.
9. Test password login, magic-link login, worker sign-in, role isolation, sign-out and expiry with test accounts before merging to production.

## Troubleshooting guide

- **503: Farm account sign-in is awaiting setup**: Supabase URL or publishable key is missing in the current Vercel environment.
- **401: Sign-in failed**: credentials are incorrect, the user has not been created or verified, or the auth provider needs attention.
- **403: Account has no active farm assignment**: the account exists in Auth but `public.staff` is missing/inactive.
- **403: Owner access required**: the signed-in account is not the company owner.
- **429: Too many requests**: slow down attempts and check Supabase Auth rate limits and custom SMTP.
- **Link not received**: confirm the mailbox and spam folder, verified sender/SMTP, configured redirect and actual Auth user; review Supabase Auth logs without exposing tokens.

Do not remove existing farm records, staff, roles or any other application during authentication recovery.
