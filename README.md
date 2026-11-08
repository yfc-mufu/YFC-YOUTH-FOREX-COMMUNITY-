# YFC — Youth Forex Community website

A static, responsive YFC bot-store frontend with Supabase-backed customer accounts, orders, payment proof submissions, support tickets and an admin area.

## What's included
- Dark / neon-green responsive landing page
- MUFU BOT and YFC GRID BOT product cards
- Supabase email/password sign-up and sign-in
- Client dashboard: create orders, view order status, submit payment references and upload proof
- Admin dashboard: review/approve/reject orders, close tickets, edit contact and billing instructions, toggle store sales/tickets and bot listings
- Supabase SQL schema and Row Level Security policies

## Important limitations
- This is a starter implementation, not a payment processor. Bank transfers and crypto are manually verified by an admin.
- It does not execute trades or control an MT5 terminal. Live MT5 controls require a separate authenticated server/EA bridge, access controls, audit logs and secure operational testing.
- Product descriptions/prices and bank/wallet details are intentionally not invented. Enter real details in Admin > Site settings or provide a quote per order.
- The public site works as a visual preview before Supabase setup. Accounts, saved orders and tickets require Supabase configuration.
- Never put a Supabase `service_role` key, wallet private key, exchange API secret, or bank login in browser files.
- This is not financial advice. Trading can result in losses.

## 1. Create Supabase project (free tier)
1. Create a project at https://supabase.com/.
2. Open SQL Editor and run `supabase_schema.sql`.
3. In Storage, create a **private** bucket named `payment-proofs`.
4. Open Project Settings > API. Copy Project URL and anon/public key.
5. Edit `config.js` and replace `YOUR-PROJECT` and `YOUR_SUPABASE_ANON_KEY`.
6. In Supabase Authentication settings, configure your site URL after deployment and enable email confirmation if desired.
7. Sign up on your site using your own email.
8. In SQL Editor, replace the placeholder email in the admin bootstrap query at the bottom of `supabase_schema.sql` and run it. This grants admin access to that account.
9. Sign out and sign back in. The admin dashboard will now be available.

## 2. Configure YFC billing and contact details
Sign in as admin, open Dashboard > Site settings, and add:
- WhatsApp URL (full `https://wa.me/...` URL)
- Discord invite URL
- Instagram profile URL
- Support email
- Bank transfer instructions (bank name, account title, IBAN/account number)
- Crypto instructions (asset, exact network, public wallet address)
- Sales, ticket and bot availability toggles

Verify every payment detail yourself before publishing. Never publish a seed phrase or private key. State the exact USDT network and warn customers not to send on a different network.

## 3. Deploy free on Cloudflare Pages
1. Create a GitHub account and a new **private or public** repository for the website.
2. Upload all files from this folder to the repository root (`index.html`, `styles.css`, `config.js`, `app.js`, `supabase_schema.sql`, `README.md`).
3. Create a Cloudflare account at https://dash.cloudflare.com/.
4. Go to Workers & Pages > Create > Pages > Connect to Git.
5. Select the repository. For a static site, choose no framework / static HTML. Build command: leave blank. Build output directory: `/` (or the repository root as Cloudflare requests).
6. Deploy. Cloudflare will provide a free `*.pages.dev` address if available.
7. In Supabase > Authentication > URL Configuration, set the deployed URL as Site URL and add it to Redirect URLs.
8. Test sign-up, sign-in, order creation, proof upload, tickets and admin access.

## 4. Before accepting customers
- Replace placeholder contact and payment details.
- Test with a non-admin customer account.
- Verify customers cannot read other customers' orders, tickets or payment proofs.
- Keep proof storage private.
- Add clear refund, privacy, terms and risk-disclosure pages before taking real payments.
- Check applicable local business, tax, consumer-protection and crypto/payment rules.
- Free plans have usage limits and are not a guaranteed business SLA.

## Troubleshooting
- "Demo mode": `config.js` still has placeholder values or Supabase URL/key is incorrect.
- Sign-up succeeds but no admin dashboard: run the admin bootstrap SQL with the exact registered email, then sign out/in.
- Proof upload fails: confirm the `payment-proofs` bucket exists, is private, and SQL storage policies were applied.
- Email confirmation: check Supabase Auth email settings and your inbox.

## YFC brand artwork
The supplied YFC neon-green artwork is included at `assets/yfc-brand-art.webp` and displayed in the homepage hero section. Keep the `assets` folder in the repository when deploying; do not upload only the HTML file.
