# edge by edge

type two brands → jammie turns them into fighters → a 5-round fight on branding, positioning, tagline, audience and creativity → a share card. a free web toy for jammie (team 12).

live: https://edge-by-edge.vercel.app

## team 12
- abhishek bhatt ([@abhishekbhatt8077-ux](https://github.com/abhishekbhatt8077-ux))
- gurupreeti mehra ([@gurupreetimehra-source](https://github.com/gurupreetimehra-source))
- susheel sharma ([@susheelpandit76-a11y](https://github.com/susheelpandit76-a11y))
- huzef sayyed ([@Huzef-Sayyed](https://github.com/Huzef-Sayyed))
- mishree raiyani ([@mishreeraiyani11-lgtm](https://github.com/mishreeraiyani11-lgtm))

## run locally
```
npm install
cp .env.example .env.local   # add GEMINI_API_KEY for the ai judge (without it, a rule-based judge reads the real homepage copy)
npm run dev
npm test                     # research engine, social profiles, input and ssrf tests (offline)
```

## how a brand is researched
1. read the official homepage directly, then through google's fetcher if the site turns us away
2. if both fail: wikipedia (only when wikidata's official website matches the brand), google search grounded by gemini, and tavily/brave if their keys are set
3. the brand's own instagram, youtube and x: handles come only from the homepage's links or a wikidata entry matched to the brand's site, and each profile (bio, followers, recent posts) is read through the platform's official api. a network without an api key is shown as "found, not read", never scraped
4. still not enough: the player is asked to paste a description, labelled "from you, not verified"

every result lists its sources, how each was obtained, and a confidence level. nothing is invented to fill a gap.

## routes
- `/` homepage · `/fight` the game · `/b/<code>` a shared fight · `/c/<code>` a challenge link · `/stats` growth room
- `POST /api/battle` research both brands + judge, streams progress (keys stay on the server)
- `GET /api/og/<code>` link-preview image · `?format=story` share card
- `POST /api/track` share/referral events · `GET /go/waitlist` counts the click, then redirects to jammie with the team tag

## deploy (vercel)
1. import the repo in vercel
2. env vars (server only): `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_KEY`; optional `TAVILY_API_KEY`, `BRAVE_SEARCH_API_KEY`, `ANTHROPIC_API_KEY`, and for social profiles `YOUTUBE_API_KEY`, `X_BEARER_TOKEN`, `INSTAGRAM_ACCESS_TOKEN` + `INSTAGRAM_BUSINESS_ID`
3. run `supabase.sql` once in supabase. without supabase, counts go to a local file that won't survive on vercel.
