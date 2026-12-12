# Submission checklist (owner actions)

Do these yourself after reviewing the local build — none were done automatically.

- [ ] Claim the free Analyst API plan before the sponsor deadline (check the listing for the exact time).
- [ ] Put the real key only in server env (`COINGECKO_API_KEY`, `COINGECKO_PLAN=analyst`). Never commit it.
- [ ] Test USDC, BONK, Wrapped SOL, and one thin long-tail token with the real key; confirm price/liquidity/GT Score/holders render.
- [ ] Create a public GitHub repo, push this folder, confirm `.env` is absent and `.env.example` has no key.
- [ ] Deploy publicly over HTTPS with env vars set on the host; test the live URL on mobile.
- [ ] Capture 2–4 real screenshots/GIFs from the deployed app into `assets/` and reference them in the README/submission.
- [ ] Record the ≤3-minute demo using `docs/DEMO_SCRIPT.md`; do not show the API key.
- [ ] Submit on Superteam Earn before the deadline with repo link, live demo, video, and screenshots.
- [ ] Keep CoinGecko attribution visible in the app footer and submission text.
