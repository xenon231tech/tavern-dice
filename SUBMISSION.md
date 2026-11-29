# Tavern Dice — Gnome Tavern Hackathon submission notes

## Project

**Tavern Dice** — an on-chain dice game on Gno.land (Onyx testnet).
Two dice, one roll: bet testnet GNOT on under 7 / over 7 / exactly 7.
The realm holds the house bankroll, settles bets in the same transaction,
and keeps a profit leaderboard + recent-rolls history. A tavern-styled
static frontend reads the realm via RPC `vm/qeval` and bets through the
Adena wallet.

- Hackathon: Gnome Tavern Hackathon | Gno.land (DoraHacks)
- Deadline: 18 Dec 2026 08:00 WIB
- Realm path: `gno.land/r/g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r/tavern_dice`
- gnoweb (testnet, after deploy): https://latest.testnets.gno.land/r/g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r/tavern_dice
- Repo: https://github.com/xenon231tech/tavern-dice
- Demo video: `docs/demo-video.mp4` — 1 min 18 s, 1920×1080, H.264 + AAC,
  English narration. Shows the live testnet gnoweb realm page + frontend
  reading live chain state, and a real local gnodev roll (Fund + PlaceBet)
  settled on chain. Not uploaded anywhere yet.

## What was built

- **Realm** (`realm/tavern_dice.gno`): `Fund`, `PlaceBet`, `Withdraw`
  (keeper-only, 1,000,000 ugnot reserve), `Bankroll`, `Stats`,
  `RecentRolls` (last 20), `Leaderboard` (top 10 by profit), `Render`.
  Bets 0.001–0.1 GNOT, payouts 1.9× (under/over) / 5× (exactly 7),
  worst-case payout capped at ¼ bankroll.
- **Tests** (`realm/tavern_dice_test.gno`): 6 unit tests, all passing
  (`gno test -v`): deterministic dice, variance, hash chaining,
  payout math, max-payout cap, leaderboard refresh. `gno lint` clean.
- **Frontend** (`frontend/`): dependency-free static page — big CSS dice
  with roll animation, one-tap bet (3 predictions, 4 bet chips + custom
  amount), live stats / recent rolls / leaderboard from chain, house
  funding panel, honest randomness explanation. Adena
  `DoContract` (`/vm.m_call`) verified against the Adena SDK types.
- **Docs**: README with setup, CLI commands, gas notes, deployment
  procedure, security notes, and the randomness honesty statement.
- **Screenshots** (`docs/`): frontend + gnoweb realm page, both verified
  against a live local gnodev with real rolls.

## Verified locally (gnodev)

- `gno fmt`, `gno lint`, `gno test -v` — 6/6 pass.
- Local e2e: `Fund` 2,000,000 ugnot; 8 `PlaceBet` calls — wins and losses
  both verified (e.g. Over 7, rolled 5+3=8 → payout 19,000 on a 10,000 bet;
  Lucky 7, rolled 5+3=8 → payout 0). Bankroll arithmetic exact:
  2,000,000 + 120,000 − 38,000 = 2,082,000 ugnot.
- Frontend reads live chain data correctly (stats, rolls, leaderboard
  all matched the on-chain values in the screenshot).

## Deployment status — LIVE on Onyx testnet (verified 30 Nov 2026 ~02:04 WIB)

The realm is **deployed and verified live** on the Onyx testnet
(chain-id `onyx-1`), from `g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r`
(hunting wallet, testnet only).

- **Deploy tx:** `bbd2d9758bc78d2292d671609b1b30c6f7ec292ec3352170b76672f34d32ca0e`,
  height 1506481, deliver success, gas 21,502,917 / 25,000,000 wanted,
  fee 25,000 ugnot. (First attempt at 8,000,000 gas failed OutOfGas at
  height 1506393 — gas used 19,502,242; the retry at 25,000,000 succeeded.)
- **Fund tx:** `7d5caaf4698a68050bb2cf7a0b288a804c537a715aec0e2175bfd57af547fc92`,
  height 1506527, 2,000,000 ugnot (2 GNOT) sent; first funder = keeper.
- **Live test bet:** `e200304283f7ee4034b559e49518e07cb59cac4f8af3a2c572aade08f9aa2e02`,
  height 1506530, 10,000 ugnot on over 7 — rolled 1+2=3, LOSS, payout 0.
- **Live state (qeval):** Bankroll 2,010,000 ugnot; Stats 1 bet, 10,000
  wagered, 0 paid out, 0 wins; RecentRolls shows the live bet.
- **Wallet balance after:** 95,518,400 ugnot (95.5184 GNOT).

**VM caveat:** on this build VM, `gnokey`'s RPC client ignores the HTTP
proxy and cannot reach the public RPC directly, so broadcasting used the
offline-sign + `curl broadcast_tx_commit` workaround (documented in the
README). Balance/qeval queries already work via `curl`.

## Judging rubric mapping

- **Technical (40%)**: real Gno realm with on-chain state, bankroll
  accounting, chained-hash randomness, unit tests, security patterns from
  the Gno security guide (paired `IsUserCall` + `OriginSend` guards,
  realm-send banker, no user text in `Render`).
- **User appeal (20%)**: one-tap betting, big dice, instant win/loss,
  live leaderboard — playable in under a minute with a faucet + Adena.
- **Creativity (20%)**: a tavern dice table as a Gno realm; the house is
  community-funded (first funder becomes keeper).
- **Docs/demo (20%)**: README + this note + screenshots + demo video
  (`docs/demo-video.mp4`, 1:18, shows the live chain).

## Honesty notes

- Randomness is SHA-256 over block height + roll sequence + caller +
  previous roll hash. Deterministic and publicly verifiable, but **not**
  secure/provably-fair (a block proposer could in theory influence it).
  Documented in the realm header, README, and frontend. Testnet demo
  only — no real money, no promise of returns.
- A different `tavern_dice` realm already exists on the Onyx testnet from
  another address; this realm is original code written from the Gno
  docs/examples for this hackathon, under our own address, with our own
  frontend, tests, and docs. Nothing was copied from it.
- What existed before 23 Nov 2026: nothing / template only — everything
  here was written for this hackathon.
