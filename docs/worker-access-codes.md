# No-email worker access codes

Dynamic Farmhaus farm owners can add workers without configuring Resend, SMTP, or an email invitation. The worker's email address is only the account identifier; it does not need to receive a message during account creation.

## Owner workflow
1. Sign into https://dynamicfarmhaus.vercel.app with the verified company-owner account.
2. Open **Workers & invitations**, select **Add a worker**, and enter the worker name and email address.
3. Choose **Create private access code (no email delivery)**. Tick only the farm units the worker is allowed to use and keep **Active** checked for an active worker.
4. Click **Create worker code**. The unique worker access code appears **only once** in the owner dashboard. Copy the login details and give them to the worker privately, in person or via a trusted channel.
5. If the code is lost, use **Reset access code** for the worker. The previous code is replaced for future sign-ins, and a new code is shown once. Existing signed-in sessions may remain valid until their JWT expires; deactivate the worker for access revocation.

## Worker workflow
1. Visit https://dynamicfarmhaus.vercel.app.
2. Choose **Worker access code**.
3. Enter the email address registered by the owner and the personal code.
4. Sign in. The server verifies the Supabase Auth password hash and checks that the account is an active worker before returning the allowed unit workspace.

## Security and limitations
- Each code is generated with a cryptographically secure random source and consists of 16 base32 symbols (80 bits of randomness) plus a `DYNAMIC-` prefix and separators. An example format is `DYNAMIC-ABCD-EFGH-JKLM-NPQR`, but **this example is not a working code**.
- A worker access code functions as a **password**, not a temporary OTP. Keep it private and never reuse it for different workers.
- Codes are stored as Supabase Auth password hashes, **not** as plaintext in Dynamic Farmhaus application tables or GitHub. They are returned once via an owner-only API request and held in the browser's memory just for display. They cannot be retrieved later.
- The owner-approved email is marked confirmed at account creation without sending a verification email. Verify the worker's identity and intended email through your own process before issuing the code.
- Public sign-up remains disabled. Worker roles and permitted units are still enforced by existing Supabase RLS and the `configure_worker` RPC. A worker is not a company owner.
- Code reset replaces the worker's previous password. It does not by itself revoke existing authenticated sessions. Deactivate an account immediately if access must be blocked.
- The older Supabase email invitation path is retained as an **optional** method if you configure Custom SMTP later.
- This feature only changes the Dynamic Farmhaus repository and Dynamic Farmhaus Supabase Edge Function. No existing users or farm records are deleted.

If account creation succeeds but assigning farm units fails, the service reports an incomplete setup. Do not attempt to create a duplicate email account; inspect the staff assignment and retry the administrative correction.
