# DYN

[Open DYN](https://dynamicfarmhaus.vercel.app/)

DYN is a mobile farm ledger and operations workspace. Business names and logos are separate from the installable app name. Keep the existing origin so installed apps, sessions and pending offline entries remain available.

## Setup

1. Apply the SQL files in supabase/migrations in sequence. For an existing installation check migration history first. Back up business records. The two company migrations must run together. The existing platform owner must be provisioned before registering businesses.
2. Deploy supabase/functions/farm-worker-invite with JWT verification. Only the platform operator may issue private worker codes or training invitations. For an upgrade restrict that function before enabling signups.
3. Use Vercel with preview as the static output directory and api/farm.js as the server route. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Keep OPENAI_API_KEY server side for optional receipt drafts, note parsing and report text. Never include service role keys in the client.
4. In Supabase Authentication, set the site URL and allow redirects to the app origin. Match the origin constants in the API and Edge Function if hosting elsewhere. Enable email confirmation and configure production SMTP. For Google enable the provider and set the OAuth client credentials using the Supabase callback URL in Google Cloud.
5. Verify a new owner with email, create the business and select Normal, Standard or Multi-Purpose. These are preferences only. No payment or entitlement limits apply to self registration. Invite workers using their own separate email address. Each email belongs to one business. The worker opens the invitation, verifies the same email and accepts the assignment. Check pending invitations if delivery fails. Invitations expire in seven days.
6. Test worker access and an unrelated business before onboarding customers. The platform operator handles support through Help. Receipt drafts need review and submission. Recorded net results exclude unrecorded costs and accounting adjustments.

Farm image from [Unsplash](https://images.unsplash.com/photo-1500382017468-9049fed747ef). Inter is distributed under its accompanying license.
