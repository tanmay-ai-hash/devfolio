# Put DevFolio online: Vercel + Supabase (free)

About 30 minutes. Vercel runs the app, Supabase keeps the accounts, sites and photos.

## 1. Supabase

1. Sign in at https://supabase.com/dashboard and press **New project**.
2. Choose the region **East US (North Virginia)**. It is next to Vercel's region in `vercel.json` (`iad1`).
   For another region, change both to a matching pair.
3. Make a database password of letters and numbers only, and keep it. (Symbols would need encoding in step 7.)
4. When the project is ready, open **SQL Editor**, paste all of `supabase/schema.sql` and press **Run**.
5. Open **Table Editor** and check that no table says RLS is disabled. Password hashes live here, so don't skip this.
6. Open **Storage** > **New bucket**. Name it `images` and leave **Public bucket off**.
7. Press **Connect** at the top, choose **Transaction pooler** (port `6543`) and copy the address.
   Put your database password in place of `[YOUR-PASSWORD]`. This is `DATABASE_URL`.
8. Open **Settings > API Keys** and copy a **secret key** (`sb_secret_...`). This is `SUPABASE_SERVICE_KEY`.
   It opens everything in the project. Never put it in Git, in `web/` or in a chat.

## 2. GitHub

Use GitHub Desktop: it needs no commands. Do not drag the files onto github.com, which would upload your secrets and data.

1. Install https://desktop.github.com and sign in (make a free GitHub account there if you have none).
2. Choose **File > Add local repository**, pick this folder, then click the **create a repository** link it shows.
3. Leave **Git ignore** and **License** at **None** and the README box unticked. Press **Create repository**.
4. Press **Publish repository**, keep **Keep this code private** ticked, and publish.
5. Check on github.com that there is no `.env`, no `.env.supabase` and no `data/` folder. `.gitignore` keeps them out.

## 3. Vercel

1. Make the key that signs login cookies, and copy what it prints:

       python -c "import secrets; print(secrets.token_urlsafe(48))"

2. Open https://vercel.com/new and import the repository.
3. **Framework Preset** should say **FastAPI**. If this folder is not the top of the repository, set **Root Directory** to it.
   Leave the build settings alone.
4. Under **Environment Variables** add these:

   | Name | Value |
   |---|---|
   | `SECRET_KEY` | the key from step 1 |
   | `DATABASE_URL` | from Supabase step 7 |
   | `SUPABASE_URL` | `https://<project ref>.supabase.co` (Connect shows it) |
   | `SUPABASE_SERVICE_KEY` | from Supabase step 8 |
   | `SUPABASE_BUCKET` | `images` |

5. Press **Deploy**.

## 4. Bring your PC accounts across (optional)

Skip this to start empty. Do it **before** anyone signs up online, or it may stop because the same ids are taken.

1. Stop the app on your PC.
2. Next to `run.py`, make a file named `.env.supabase` with the `DATABASE_URL`, `SUPABASE_URL` and
   `SUPABASE_SERVICE_KEY` lines (and `SUPABASE_BUCKET` if it is not `images`), written as `NAME=value`.
   In Notepad choose **Save as type: All files**. Git and Vercel ignore it.
3. Install what the script needs (see "Run locally" in `README.md`): `pip install -r requirements.txt`
4. Try it without changing anything: `python scripts/migrate_to_supabase.py data --dry-run`
5. Copy: `python scripts/migrate_to_supabase.py data`

`data` is your data folder; give the other path if you set `DEVFOLIO_DATA`. The folder is only read.
Delete `.env.supabase` when you are done.

## 5. Check it

1. Open `https://<your address>/health`. It should say `{"ok":true}`.
2. Sign up, upload a resume, add a photo, save, and download the zip.
3. In Supabase, the photo is in **Storage > images** and the account is in **Table Editor > users**.
4. Delete that account on the site. The photo should leave the bucket.

If a page shows an error, open the project on Vercel > **Logs**. After changing a variable, redeploy.

## Good to know

- **Supabase pauses a free project after a week without use.** The site then fails until you press Restore in its dashboard.
- **No automatic backups** on the free plan. Export the tables now and then.
- **Space:** 500 MB of database and 1 GB of photos in total. One user may store 200 MB, so a few heavy users fill it.
- **Files up to 4 MB.** Vercel refuses requests over 4.5 MB.
- The PC and the online site do not sync. Step 4 copies one way, from the PC.
- Vercel's free plan is for personal, non-commercial use.
- Changing `SECRET_KEY` signs everyone out.

Sources: [FastAPI on Vercel](https://vercel.com/docs/frameworks/backend/fastapi),
[Vercel limits](https://vercel.com/docs/functions/limitations),
[Supabase connections](https://supabase.com/docs/guides/database/connecting-to-postgres),
[Supabase keys](https://supabase.com/docs/guides/getting-started/api-keys),
[Supabase pricing](https://supabase.com/pricing)
