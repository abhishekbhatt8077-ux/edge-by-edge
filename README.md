# edge by edge

paste two websites → two fighter cards → a 5-round fight → a share card. a free web toy for jammie (team 12).

## run locally
```
npm install
cp .env.example .env.local   # add ANTHROPIC_API_KEY for the ai judge (without it, a rule-based quick judge reads the real homepage copy)
npm run dev
```

## routes
- `/` the toy · `/b/<code>` a shared fight (the code carries the whole result) · `/stats` live counter
- `POST /api/battle` scrape both sites + judge (keys stay on the server)
- `GET /api/og/<code>` link-preview image · `?format=story` 1080×1350 share card
- `POST /api/track` share/referral events · `GET /go/waitlist` counts the click, then redirects to jammie with the team tag

## deploy (vercel)
1. push to github, import in vercel
2. env vars: `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`
3. run `supabase.sql` once in supabase. without supabase, counts go to a local file that won't survive on vercel.
