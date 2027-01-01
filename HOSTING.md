# DevFolio hosting plan

**Goal:** the version on localhost:8010, live on the internet, with the server doing the heavy work.

**Chosen (free):** Vercel for the app, Supabase for the database and photos. **Steps: `DEPLOY.md`.**

The rest of this page is the other route, one server running the Docker image, kept as a fallback.

## Free options

| Option | Keeps accounts? | Catch |
|---|---|---|
| **Oracle Always Free VM** | Yes | Card to verify. You run the server. Free limits were cut in 2026. |
| Google Cloud e2-micro | Yes | Card needed. US regions only, about 1 GB of traffic a month free. |
| Your PC + Cloudflare Tunnel | Yes | Online only while your PC is on. |
| Render free plan | **No** | Wipes every account on restart. Demo only. |

`render.yaml` is the paid Render setup; ignore it for the free route.

## What the backend already does

| Job | Where | State |
|---|---|---|
| Sign up, log in, sessions, attempt limits | `app/routes/auth.py`, `app/auth.py` | Done |
| Read the resume PDF | `app/services/resume_parser.py` | Done |
| Clean and store photos (200 MB per user) | `app/routes/uploads.py` | Done |
| Save sites (100 per user) | `app/routes/sites.py` | Done |
| Render previews | `app/services/renderer.py` | Done |
| Build the zip download | `app/services/exporter.py` | Done |

So this is not a rewrite. The work is making it safe for strangers and hard to lose.
The browser still draws the 3D landing page; no server can take that over.

## Phases

### 1. Harden (before anyone else uses it)
1. Read each PDF in a separate process with a time and memory limit, two at a time. One bad file must not freeze the site.
2. Limit how often one user can upload and preview (today only login and sign-up are limited).
3. Run the container as a non-root user.
4. Compress responses and cache the 3D assets for longer.

**Done when:** tests pass, and an oversized or broken PDF returns an error while other pages stay fast.

### 2. Do not lose data
1. Nightly backup of the database and photos to storage outside Render.
2. Restore it once on your PC to prove it works.

**Done when:** a restored copy shows your sites. This needs a storage account (you create it).

### 3. What real users expect
1. "Forgot password": **done**, with a one-time recovery code. No email service needed.
2. A short privacy page: what is stored, and that resumes are read but not kept.
3. Error alerts and an uptime check on `/health`.

**Done when:** the privacy page is live and a forced error sends you an alert.

### 4. Go live
1. Push this folder to a new GitHub repository. `data/` and `.env` are already ignored.
2. Create the Oracle virtual machine (you: account and card check). I give you the commands to install Docker and start the site with HTTPS.
3. Open the new address and run: sign up, upload resume, save, download zip, delete account.
4. Point your domain at it (optional).

**Done when:** that run works on your PC and your phone.

## Who does what

| You | Me |
|---|---|
| GitHub, Oracle and backup storage accounts; domain (optional) | All code, tests, backup and restore scripts, deploy checks |

## Decisions for you

1. **HTTPS address.** A free subdomain works; your own domain costs money.
2. **Phases 2 and 3 before launch?** Phase 1 is enough to show it to friends. Do all three before sharing it publicly.
3. **Your contact details.** Your email and LinkedIn link are on the landing page and will be public.

## When to change the setup

On this route keep **one instance**: the SQLite database lives on that machine. Vercel runs many copies at once, which is why that route needs Supabase.

## Sources

Free limits come from third-party guides and change often. Check before signing up.
- [Oracle Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm)
- [Free hosting comparison](https://agentdeals.dev/hosting-alternatives)
