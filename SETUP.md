# Habidisc PC / web setup

App URL: https://habidisc.tool.maken.dev

The web app uses the same Habidisc components as Android, with a desktop side layout.

## 1. Supabase (you)

1. Create a free project named Habidisc at https://supabase.com
2. Authentication → Providers: enable Email and Google
3. SQL editor: paste and run `supabase/schema.sql`
4. Copy **Project URL** and the **anon / publishable** key. Do not use the `sb_secret_...` key in the app.

Put those values in `MTNU-PC/.env` and in the Android app `.env`:

```
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_ANON_KEY=...
```

5. Google Cloud OAuth client:
   - Authorized redirect: `https://YOUR_PROJECT.supabase.co/auth/v1/callback`
   - Authorized JavaScript origins: `http://localhost:5173` and `https://habidisc.tool.maken.dev`
6. Supabase Auth URL config:
   - Site URL: `https://habidisc.tool.maken.dev` (keep this for the website and email links)
   - Redirect URLs: `http://localhost:5173`, `https://habidisc.tool.maken.dev`, `https://habidisc.tool.maken.dev/**`, `forge://login-callback`, `forge://**`
   - Android Google sign-in returns to `forge://login-callback`. If that URL is missing from Redirect URLs, Supabase falls back to Site URL and the phone stays on the website.

## 2. Local run

```
cd MTNU-PC
npm install
npm run dev
```

## 3. GitHub + Vercel (you)

1. Create a GitHub repo and push this folder
2. Import into Vercel
3. Add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`
4. DNS: CNAME `habidisc.tool` → Vercel
5. Attach domain `habidisc.tool.maken.dev` on the Vercel project
