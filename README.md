# 🎲 Tavern Dice

A small on-chain dice game for the **Gnome Tavern Hackathon** on Gno.land.

Two dice. One roll. The house always remembers. Bet testnet GNOT on whether
two dice land **under 7**, **over 7**, or **exactly 7** — the realm rolls and
settles on-chain, keeps a house bankroll, and tracks a profit leaderboard.

> **Testnet only. Play money only.** This game runs on the Gno.land Onyx
> testnet with faucet GNOT. No real money, no promise of returns, no financial
> advice. It is a demo, not mainnet-grade gambling (see
> [How the dice roll](#how-the-dice-roll)).

## Live deployment

| | |
|---|---|
| Realm (testnet) | `gno.land/r/g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r/tavern_dice` |
| gnoweb | https://latest.testnets.gno.land/r/g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r/tavern_dice |
| Chain | Onyx testnet (`onyx-1`) |
| Frontend | `frontend/` — static HTML/CSS/JS, no build step |
| Status | ✅ Live on Onyx testnet (see [Deployment](#deployment)) |

## How to play

1. Install the [Adena wallet](https://adena.app) and switch it to the **Onyx
   testnet** (`onyx-1`).
2. Get testnet GNOT from the [faucet](https://faucet.gno.land) (Onyx).
3. Open the frontend (or the realm page on gnoweb) and connect Adena.
4. Pick a prediction and a bet, then **Roll the Bones**:
   - **Under 7** — sum 2–6, pays **1.9×** (total return)
   - **Over 7** — sum 8–12, pays **1.9×**
   - **Lucky 7** — sum exactly 7, pays **5×**
5. Winnings are paid in the same transaction as the bet. Watch the recent
   rolls and the leaderboard update.

Anyone can also top up the house bankroll with `Fund()`. The first funder
becomes the keeper and can withdraw with `Withdraw()` — always leaving a
1,000,000 ugnot reserve in the realm.

### Limits

| | |
|---|---|
| Min bet | 1,000 ugnot (0.001 GNOT) |
| Max bet | 100,000 ugnot (0.1 GNOT) |
| Min fund | 10,000 ugnot (0.01 GNOT) |
| Max payout per roll | ¼ of the bankroll |

## How the dice roll

The roll seed is **SHA-256** over the current block height, the roll sequence
number, the bettor's address, and the previous roll's hash (chained). The
result is deterministic and publicly verifiable — anyone can recompute a roll
from on-chain data — but it is **not** secure, provably-fair randomness: a
block proposer could in theory influence it. This is honest, demo-grade
randomness for a testnet game with play money. It is not claimed to be
mainnet-grade or secure against manipulation.

## Realm API

```
Fund()                                  // add ugnot to the bankroll (min 10000 ugnot)
PlaceBet(prediction int) -send <bet>    // 0 = under 7, 1 = over 7, 2 = exactly 7
Withdraw()                              // keeper only, keeps 1,000,000 ugnot reserve
Bankroll() int64                        // current house bankroll (ugnot)
Stats() (bets, wagered, paidOut, wins) // lifetime totals
RecentRolls() []Roll                    // last 20 rolls
Leaderboard() []Leader                  // top 10 by profit
```

### CLI (gnokey)

```sh
# Fund the house with 2 GNOT
gnokey maketx call -pkgpath gno.land/r/g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r/tavern_dice \
  -func Fund -send 2000000ugnot \
  -gas-fee 8000ugnot -gas-wanted 8000000 -broadcast \
  -chainid onyx-1 -remote https://rpc.latest.testnets.gno.land:443 <keyname>

# Bet 0.01 GNOT on Over 7
gnokey maketx call -pkgpath gno.land/r/g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r/tavern_dice \
  -func PlaceBet -args 1 -send 10000ugnot \
  -gas-fee 8000ugnot -gas-wanted 8000000 -broadcast \
  -chainid onyx-1 -remote https://rpc.latest.testnets.gno.land:443 <keyname>
```

Gas note: winning bets cost more gas (~5.3M) than losing bets (~4.3–4.8M)
because of the payout path — use `-gas-wanted 8000000 -gas-fee 8000ugnot`.

## Local development

Requires Go ≥ 1.25 and Gno v1.8.0 (`gno`, `gnokey`, `gnodev` in `PATH`).

```sh
cd realm
gno fmt -w .            # format
gno lint .              # lint
gno test -v .           # unit tests (6 tests)
gnodev .                # local devnet: web http://127.0.0.1:8888, RPC 127.0.0.1:26657
```

Local e2e (against gnodev, chain-id `dev`): `Fund` 2,000,000 ugnot, then
`PlaceBet` — wins and losses both verified, bankroll arithmetic exact
(2,000,000 + 120,000 wagered − 38,000 paid out = 2,082,000 ugnot after 8 bets).

Frontend (static, no build step):

```sh
cd frontend
python3 -m http.server 8000
# open http://127.0.0.1:8000/?rpc=http://127.0.0.1:26657&gnoweb=http://127.0.0.1:8888
# (without ?rpc= it reads the Onyx testnet RPC)
```

The frontend reads chain state with `abci_query` `vm/qeval` (base64-encoded
expression) and bets through the Adena wallet (`window.adena.DoContract`,
`/vm.m_call`).

## Deployment

```sh
cd realm
# gnomod.toml module is already set to the testnet path:
#   gno.land/r/g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r/tavern_dice
gnokey maketx addpkg -pkgpath gno.land/r/g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r/tavern_dice \
  -gas-fee 8000ugnot -gas-wanted 10000000 -broadcast \
  -chainid onyx-1 -remote https://rpc.latest.testnets.gno.land:443 <keyname>
```

**Status: LIVE on Onyx testnet (30 Nov 2026 ~02:04 WIB).** Deploy tx
`bbd2d9758bc78d2292d671609b1b30c6f7ec292ec3352170b76672f34d32ca0e` (height
1506481, gas 21,502,917 / 25,000,000 wanted — first attempt at 8,000,000
gas failed OutOfGas). Fund tx `7d5caaf4698a68050bb2cf7a0b288a804c537a715aec0e2175bfd57af547fc92`
(height 1506527, 2,000,000 ugnot). Live test bet
`e200304283f7ee4034b559e49518e07cb59cac4f8af3a2c572aade08f9aa2e02` (height
1506530, 10,000 ugnot on over 7, rolled 1+2=3, LOSS). Live state: Bankroll
2,010,000 ugnot. Gnoweb:
https://latest.testnets.gno.land/r/g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r/tavern_dice

> Note: on this build VM, `gnokey`'s RPC client dials directly and ignores the
> HTTP proxy, so `gnokey query` / `gnokey maketx --broadcast` fail against the
> public RPC (`tls: first record does not look like a TLS handshake`). The
> workaround is offline signing with `gnokey maketx` + `gnokey sign` and
> broadcasting the signed tx with `curl` to `broadcast_tx_commit` (curl honours
> the proxy). Balance checks work via `curl` to `abci_query`
> (`bank/balances/<address>`).

## Project layout

```
gnome-tavern/
├── realm/
│   ├── tavern_dice.gno        # the realm (game logic, bankroll, leaderboard)
│   ├── tavern_dice_test.gno   # 6 unit tests
│   └── gnomod.toml            # module = testnet realm path
├── frontend/
│   ├── index.html             # tavern-styled UI
│   ├── style.css
│   └── app.js                 # qeval reads + Adena DoContract writes
├── docs/
│   ├── frontend-local.png     # frontend screenshot (local gnodev data)
│   └── gnoweb-realm-local.png # gnoweb realm page screenshot (local gnodev)
├── README.md
└── SUBMISSION.md
```

## Security notes

- Payment functions guard with `cur.Previous().IsUserCall()` **and**
  `unsafe.OriginSend()` as a pair; payouts use the realm-send banker
  (`banker.NewBanker(banker.BankerTypeRealmSend, cur)`).
- Balances are read with `GetCoin` (single denom), never `GetCoins().AmountOf`
  on a caller-supplied address.
- All logic types are declared in the realm's own package; getters return
  values/copies, never pointers to internal state; no realm values are stored.
- `Render` shows only numbers and bech32 addresses — never user-supplied text.
- The deployer key is the user's own hunting wallet (same secp256k1 keypair as
  their EVM hunting wallet, imported into gnokey via armor). Key material is
  never in this repo, never printed, never logged.

## What existed before

Nothing — this project was started from scratch for the Gnome Tavern
Hackathon (23 Nov 2026 cut-off: no prior code, no template). Realm, frontend,
tests, and docs were all written for this hackathon.

## License

MIT
