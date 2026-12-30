# Deploying Vantage

About twenty minutes. Vercel hosts the app, Neon hosts the database, both on
free tiers. Nothing here needs a card.

Do the steps in order — step 4 needs the value from step 3.

---

## Before you start: cap your spending

**Do this first, even if you deploy nothing today.**

Go to [console.anthropic.com](https://console.anthropic.com) → **Limits** (or
Billing → Usage limits) and set a monthly spend cap. Five or ten dollars is
plenty.

The app limits each visitor to five questions a day, but that limit lives in
your database, and anything that can fail is not a cap. The console limit
cannot fail. It is the only thing standing between you and a surprise bill if
the link gets shared somewhere busy.

---

## 1. Check your key is not in git history

`.env` is gitignored, but that only helps if it always was. Run this in the
project folder:

```bash
git log --all --full-history -- .env
```

**No output** means the file was never committed. You're fine, go to step 2.

**Any output** means `.env` is in your history, and your API key is readable
by anyone who clones the repo — including after you delete the file, because
git keeps everything. If that happens: go to the Anthropic console, revoke
that key, and create a new one. Do that before pushing anywhere public.

Also worth a look:

```bash
git log -p --all -S "sk-ant" | head
```

Any match means a key was committed at some point. Revoke it.

## 2. Push to GitHub

If the project isn't on GitHub yet:

```bash
git add -A
git commit -m "Prepare for deployment"
git branch -M main
git remote add origin https://github.com/sahilanxnd/vantage.git
git push -u origin main
```

Create the empty repo on GitHub first, and **do not** let it add a README or
.gitignore — you already have both.

## 3. Create the database (Neon)

1. Go to [neon.tech](https://neon.tech) and sign up with GitHub.
2. Create a project. Name it `vantage`. Any region near you is fine.
3. On the project dashboard, find **Connection string**. Pick the **pooled**
   connection if it offers a choice.
4. Copy it. It looks like:
   `postgresql://user:password@ep-something.us-west-2.aws.neon.tech/neondb?sslmode=require`

Keep that tab open — you need this string twice.

## 4. Create the tables and load the places

Back in your project folder, temporarily point your local app at Neon:

```bash
# Add this line to .env, with your real connection string
DATABASE_URL="postgresql://...paste yours here..."
```

Then:

```bash
npm install
npm run seed
```

You should see `Schema ready on hosted Postgres.` followed by
`Places seeded — 18 created, 0 updated.`

**Now remove the `DATABASE_URL` line from `.env` again**, or comment it out.
Leaving it in means your local development writes to your production database,
which you do not want.

## 5. Record the demo answers

```bash
npm run capture-demos
```

This runs three real queries through the agent and saves them to
`src/data/demos.json`. The deployed site replays these instead of calling the
model, so visitors see real output instantly and for free.

It costs you three queries' worth of API credit — a few cents, once.

```bash
git add src/data/demos.json
git commit -m "Record demo answers"
git push
```

## 6. Deploy (Vercel)

1. Go to [vercel.com](https://vercel.com), sign up with GitHub.
2. **Add New → Project**, import the `vantage` repo.
3. Leave the framework preset and build settings alone — it detects Next.js.
4. Before clicking Deploy, open **Environment Variables** and add these four:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | the Neon connection string from step 3 |
| `AUTH_SECRET` | a long random string — not the one from your local `.env` |
| `ANTHROPIC_API_KEY` | your key, pasted here and nowhere else |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-6` |

Optionally `AGENT_DAILY_LIMIT` — it defaults to `5`.

For `AUTH_SECRET`, generate a fresh one:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

5. Click **Deploy**. First build takes two or three minutes.

## 7. Check it worked

Open the URL Vercel gives you and walk through this list:

- [ ] The landing page loads
- [ ] `/ask` shows three example questions
- [ ] Clicking an example returns an answer in about a second (that's the
      recording — no API call)
- [ ] Typing your own question returns a real answer in 20–60 seconds
- [ ] Asking six questions in a row gives you the daily-limit message on the
      sixth
- [ ] Sign up works, and you're still signed in after a refresh — that proves
      Neon is wired up, since PGlite would have forgotten you
- [ ] The map renders
- [ ] It all works on your phone

If signup fails, `DATABASE_URL` is wrong or step 4 didn't run.
If `/ask` answers in demo mode, `ANTHROPIC_API_KEY` didn't get set on Vercel.

## 8. Finish the README

Two placeholders are waiting:

- `**Live:** _not yet deployed_` → your Vercel URL
- The empty eval block → run `npm run eval` locally and paste the summary

And record `docs/demo.gif` when you have a few minutes.

---

## Afterwards

Every push to `main` redeploys automatically.

Neon's free tier suspends a database that has been idle for a while. The first
request after that takes a couple of extra seconds while it wakes, then it's
normal. Nothing to fix.

If you ever want to take the site down in a hurry: Vercel project → Settings →
delete the `ANTHROPIC_API_KEY` variable and redeploy. The site stays up and
`/ask` falls back to demo mode, which costs nothing.
