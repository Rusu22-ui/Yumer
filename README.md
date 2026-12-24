# YumeRO — lansare externă gratuită (Vercel + Supabase)

Catalog anime pentru români: căutare cu covere reale (Kitsu), unde-l vezi legal
(Crunchyroll EN / Netflix posibil RO), listă cu progres plafonat la ultimul
episod apărut, countdown episoade, calendar, temă sezon + zi/noapte, profiluri,
recenzii, recomandări, chat, cont cu Google sau cod pe email.

## Securitate — citește întâi

- **Nu da niciodată parola Gmail nimănui**, nici lui Muse, nici în vreun formular YumeRO.
  Login-ul Google se face pe pagina Google (OAuth): YumeRO primește doar numele,
  emailul și poza de profil (scope-urile standard `openid email profile`), niciodată parola.
  Supabase/Vercel nu îți pot „sparge" Gmailul prin acest login; îl poți revoca oricând
  din Google Account → Security → Third-party access.
- Codul pe email e trimis de Supabase Auth; îl introduci doar pe site-ul tău YumeRO.
- Cheia `anon` Supabase e publică prin design (stă în browser). Protecția reală e
  **Row Level Security** din `supabase/schema.sql`: fiecare își poate scrie doar
  propriile date; citirea profilurilor/recenziilor/chatului e publică.
- Cheia `service_role` ocolește RLS = parolă de admin. **Nu o pune niciodată** în
  cod, în `.env` de client sau în Vercel. Aplicația asta nu are nevoie de ea deloc.
- Conturile Supabase și Vercel le creezi tu, cu Gmailul tău. Muse nu are nevoie
  de parolele tale; pentru deploy îi dai doar linkul proiectului / îl conectezi tu.

## Pașii tăi (o singură dată, ~15 min)

### 1. Supabase (bază de date + conturi) — gratuit
1. https://supabase.com → **Start your project** → login cu Google.
2. **New project**: nume `yumero`, regiune Europe (Frankfurt), parolă de bază de
   date generată de ei (salveaz-o în managerul tău de parole; nu e parola Gmail).
3. **SQL Editor** → lipește tot conținutul din `supabase/schema.sql` → **Run**.
4. **Authentication → Providers → Google** → Enable. Ai nevoie de un Google OAuth
   Client ID/Secret din Google Cloud Console (APIs & Services → Credentials →
   OAuth client ID → Web): la *Authorized redirect URIs* pui URL-ul afișat de
   Supabase în același ecran (`https://<proiect>.supabase.co/auth/v1/callback`).
   Client Secret-ul îl lipești doar în Supabase, nu în cod.
   - Alternativă fără Google Cloud: lasă doar **Email** activat — login cu cod pe email.
5. **Authentication → URL Configuration**: Site URL = URL-ul Vercel (pasul 2),
   Redirect URLs: adaugă același URL.
6. **Project Settings → API**: copiază `Project URL` și cheia `anon public`.

### 2. Vercel (hosting) — gratuit
1. https://vercel.com → login cu Google/GitHub.
2. **Add New → Project** → importă folderul/repo-ul `yumero` (sau `vercel` CLI din folder).
3. **Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL din Supabase
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = cheia anon
4. **Deploy** → primești link gen `yumero.vercel.app`. Pune linkul în Supabase
   la pasul 1.5 și redeploy o dată.

### 3. Test ca vizitator (important)
Deschide linkul într-o fereastră incognito: covere, căutare „narut”, cont nou cu
Google/cod, listă, profil cu poză + favorite, chat. Abia apoi trimite linkul altora.

## Limite gratuite (~1.000 utilizatori casual = OK)
- Supabase free: 500 MB DB, 50.000 utilizatori auth/lună; proiectul se pune pe
  pauză după ~1 săptămână fără activitate (se reactivează din dashboard).
- Vercel Hobby: trafic suficient pentru început; uz comercial cere plan plătit.
- Domeniu propriu (`yumero.ro`) costă ~50–70 lei/an, opțional.

## Dezvoltare locală
```bash
cp .env.example .env.local   # completează URL + anon key
npm install
npm run dev                  # http://localhost:3000
npm run build                # verificare producție
```
Fără `.env.local`, catalogul merge în mod demo; conturile/chatul cer Supabase.

## Schimbări viitoare
Spune-i lui Muse ce vrei schimbat; modifică codul din acest folder și redeployezi
pe Vercel (sau conectezi repo-ul GitHub la Vercel = deploy automat la fiecare push).
