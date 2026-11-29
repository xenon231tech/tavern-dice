/* Tavern Dice — frontend
 * Reads chain state via the Gno RPC abci_query vm/qeval endpoint (no wallet needed).
 * Writes (bet / fund) go through the Adena wallet extension (window.adena.DoContract).
 * TESTNET ONLY (Onyx, chain-id onyx-1). Play money: testnet GNOT from the faucet.
 */

const REALM_PATH = 'gno.land/r/g1wxpdsh7kt77eg4pm4wc2jx9lm5q5afnx6y053r/tavern_dice';
const CHAIN_ID = 'onyx-1';
const DEFAULT_RPC = 'https://rpc.latest.testnets.gno.land:443';
const DEFAULT_GNOWEB = 'https://latest.testnets.gno.land';
const GAS_FEE = 8000;        // ugnot
const GAS_WANTED = 8000000;  // winning bets cost ~5.3M gas; losing ~4.8M

const params = new URLSearchParams(location.search);
const RPC = params.get('rpc') || DEFAULT_RPC;
const GNOWEB = params.get('gnoweb') || DEFAULT_GNOWEB;

const PRED_NAMES = ['Under 7', 'Over 7', 'Lucky 7'];
const PRED_PAYS = [1.9, 1.9, 5];

let account = null;          // { address, coins, chainId }
let selectedPred = 1;        // default: Over 7
let betUgnot = 10000;        // default 0.01 GNOT
let lastSeenRolls = 0;

const $ = (id) => document.getElementById(id);

/* ---------- helpers ---------- */
function ugnotToGnot(u) {
  return (Number(u) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 6 });
}
function gnotToUgnot(g) {
  return Math.round(Number(g) * 1e6);
}
function shortAddr(a) {
  return a.length > 16 ? a.slice(0, 8) + '…' + a.slice(-6) : a;
}
function setStatus(msg, isError) {
  const el = $('txStatus');
  el.textContent = msg;
  el.style.color = isError ? '#e57373' : '';
}

/* qeval: run a read-only realm expression, return the decoded printed value. */
async function qeval(expr) {
  const data = encodeURIComponent(btoa(expr));
  const res = await fetch(`${RPC}/abci_query?path=vm/qeval&data=${data}`);
  if (!res.ok) throw new Error('RPC HTTP ' + res.status);
  const json = await res.json();
  const r = json.result && json.result.response;
  if (!r) throw new Error('bad RPC response');
  if (r.ResponseBase && r.ResponseBase.Error) throw new Error('qeval error: ' + (r.ResponseBase.Log || 'unknown'));
  const raw = r.ResponseBase ? r.ResponseBase.Data : r.Data;
  return atob(raw || '');
}

/* Extract integers (in printed order) from a qeval string like "(2082000 int64)". */
function intsIn(str) {
  return [...str.matchAll(/(-?\d+) int64/g)].map((m) => Number(m[1]));
}

/* ---------- dice ---------- */
function setDie(el, face) {
  el.setAttribute('data-face', String(face));
  el.innerHTML = '';
  for (let i = 0; i < face; i++) {
    const pip = document.createElement('span');
    pip.className = 'pip';
    el.appendChild(pip);
  }
}
function animateDice() {
  for (const id of ['die1', 'die2']) {
    const el = $(id);
    el.classList.remove('rolling');
    void el.offsetWidth; // restart animation
    el.classList.add('rolling');
  }
}

/* ---------- chain reads ---------- */
async function refreshStats() {
  try {
    const [bankroll, stats, rolls, leaders] = await Promise.all([
      qeval(`${REALM_PATH}.Bankroll()`),
      qeval(`${REALM_PATH}.Stats()`),
      qeval(`${REALM_PATH}.RecentRolls()`),
      qeval(`${REALM_PATH}.Leaderboard()`),
    ]);
    const b = intsIn(bankroll);
    if (b.length) $('statBankroll').textContent = ugnotToGnot(b[0]);
    const s = intsIn(stats); // bets, wagered, paidOut, wins
    if (s.length >= 4) {
      $('statBets').textContent = s[0];
      $('statWagered').textContent = ugnotToGnot(s[1]);
      $('statPaid').textContent = ugnotToGnot(s[2]);
      $('statWins').textContent = s[3];
    }
    renderRolls(rolls);
    renderLeaderboard(leaders);
  } catch (e) {
    setStatus('Could not read the realm: ' + e.message + ' — is the testnet RPC reachable?', true);
  }
}

/* A printed roll looks like: struct{...}{("g1..." .uverse.address),(5 int),(3 int),(8 int),(1 int),(10000 int64),(19000 int64),(5 int64)}
 * We grab each address, then read the 7 numbers that follow it in order. */
function parseRolls(str) {
  const out = [];
  const re = /"(g1[0-9a-z]+)"/g;
  let m;
  while ((m = re.exec(str)) !== null) {
    const tail = str.slice(m.index + m[0].length, m.index + 400);
    const nums = [...tail.matchAll(/\((-?\d+) (?:int|int64)\)/g)].slice(0, 7).map((x) => Number(x[1]));
    if (nums.length === 7) {
      out.push({ player: m[1], die1: nums[0], die2: nums[1], sum: nums[2], pred: nums[3], bet: nums[4], payout: nums[5], height: nums[6] });
    }
  }
  return out;
}

function renderRolls(str) {
  const rolls = parseRolls(str);
  const body = $('rollsBody');
  if (!rolls.length) {
    body.innerHTML = '<tr><td colspan="6">No rolls yet — be the first to roll the bones.</td></tr>';
    return;
  }
  body.innerHTML = rolls.slice().reverse().map((r) => {
    const won = r.payout > 0;
    const dice = r.die1 + ' + ' + r.die2;
    return `<tr><td title="${r.player}">${shortAddr(r.player)}</td><td>${dice}</td><td>${r.sum}</td>` +
      `<td>${ugnotToGnot(r.bet)}</td><td>${PRED_NAMES[r.pred] || r.pred}</td>` +
      `<td class="${won ? 'win' : 'lose'}">${won ? '+' + ugnotToGnot(r.payout) : '0'}</td></tr>`;
  }).join('');
  // If this is our roll, show the dice + result.
  if (account && rolls.length) {
    const mine = rolls.filter((r) => r.player === account.address);
    if (mine.length && rolls.length > lastSeenRolls) {
      const r = mine[mine.length - 1];
      showRoll(r);
    }
  }
  lastSeenRolls = rolls.length;
}

function renderLeaderboard(str) {
  const body = $('leaderBody');
  const entries = [];
  const re = /"(g1[0-9a-z]+)"/g;
  let m;
  while ((m = re.exec(str)) !== null) {
    const tail = str.slice(m.index + m[0].length, m.index + 200);
    const nums = [...tail.matchAll(/\((-?\d+) int64\)/g)].slice(0, 2).map((x) => Number(x[1]));
    if (nums.length === 2) entries.push({ player: m[1], profit: nums[0], bets: nums[1] });
  }
  if (!entries.length) {
    body.innerHTML = '<tr><td colspan="4">No players yet.</td></tr>';
    return;
  }
  body.innerHTML = entries.map((e, i) =>
    `<tr><td>${i + 1}</td><td title="${e.player}">${shortAddr(e.player)}</td>` +
    `<td class="${e.profit >= 0 ? 'win' : 'lose'}">${e.profit >= 0 ? '+' : ''}${ugnotToGnot(e.profit)}</td><td>${e.bets}</td></tr>`
  ).join('');
}

function showRoll(r) {
  setDie($('die1'), r.die1);
  setDie($('die2'), r.die2);
  const res = $('rollResult');
  const won = r.payout > 0;
  const profit = r.payout - r.bet;
  res.textContent = won
    ? `🎉 Rolled ${r.die1} + ${r.die2} = ${r.sum} — ${PRED_NAMES[r.pred]} wins! Payout ${ugnotToGnot(r.payout)} GNOT (profit +${ugnotToGnot(profit)}).`
    : `Rolled ${r.die1} + ${r.die2} = ${r.sum} — ${PRED_NAMES[r.pred]} loses. The house takes ${ugnotToGnot(r.bet)} GNOT.`;
  res.className = 'roll-result ' + (won ? 'win' : 'lose');
}

/* ---------- Adena ---------- */
// NOTE: the helper must NOT be named `adena` — the Adena extension injects
// its own `window.adena` object, which overwrites a global function of the
// same name and makes `adena()` throw "adena is not a function".
function getAdena() {
  if (!window.adena || typeof window.adena.DoContract !== 'function') throw new Error('Adena wallet not found. Install it from adena.app and reload.');
  return window.adena;
}

async function connectWallet() {
  try {
    const a = getAdena();
    await a.AddEstablish('Tavern Dice');
    const res = await a.GetAccount();
    if (res.status !== 'success' || !res.data) throw new Error(res.message || 'Could not read Adena account.');
    account = res.data;
    $('connectBtn').textContent = 'Connected ✓';
    $('walletInfo').classList.remove('hidden');
    $('walletAddr').textContent = account.address;
    const coins = account.coins || '';
    const m = coins.match(/(\d+)ugnot/);
    $('walletBal').textContent = m ? 'Balance: ' + ugnotToGnot(m[1]) + ' GNOT' : 'Balance: ' + coins;
    $('walletNet').textContent = 'Network: ' + (account.chainId || 'unknown');
    if (account.chainId && account.chainId !== CHAIN_ID) {
      setStatus(`Adena is on ${account.chainId} — switch to ${CHAIN_ID} (Onyx testnet) to play.`, true);
      try { await a.SwitchNetwork(CHAIN_ID); } catch (_) { /* user may switch manually */ }
    } else {
      setStatus('Wallet connected. Pick a prediction, set your bet, and roll.');
    }
    $('rollHint').textContent = 'Betting with ' + shortAddr(account.address) + ' · testnet GNOT only.';
  } catch (e) {
    setStatus('Wallet error: ' + e.message, true);
  }
}

async function doContract(func, args, sendUgnot) {
  const a = getAdena();
  if (!account) throw new Error('Connect Adena first.');
  const res = await a.DoContract({
    messages: [{
      type: '/vm.m_call',
      value: {
        caller: account.address,
        send: sendUgnot + 'ugnot',
        pkg_path: REALM_PATH,
        func: func,
        args: args,
      },
    }],
    gasFee: GAS_FEE,
    gasWanted: GAS_WANTED,
  });
  if (res.status !== 'success') throw new Error(res.message || 'Transaction failed.');
  return res.data; // BroadcastTxCommitResult { hash, ... }
}

async function placeBet() {
  if (!account) { setStatus('Connect Adena first (top right).', true); return; }
  if (betUgnot < 1000 || betUgnot > 100000) { setStatus('Bet must be between 0.001 and 0.1 GNOT.', true); return; }
  const btn = $('rollBtn');
  btn.disabled = true;
  animateDice();
  setStatus(`Rolling… ${PRED_NAMES[selectedPred]} · bet ${ugnotToGnot(betUgnot)} GNOT. Confirm in Adena.`);
  try {
    const tx = await doContract('PlaceBet', [String(selectedPred)], betUgnot);
    setStatus('Bet broadcast! Tx: ' + (tx && tx.hash ? tx.hash : 'pending') + ' — waiting for the roll…');
    // Onyx blocks land every few seconds; refresh a few times to catch the new roll.
    for (const delay of [4000, 9000, 15000]) {
      await new Promise((r) => setTimeout(r, delay));
      await refreshStats();
      if ($('rollResult').classList.contains('win') || $('rollResult').classList.contains('lose')) break;
    }
    await refreshStats();
  } catch (e) {
    setStatus('Bet failed: ' + e.message, true);
  } finally {
    btn.disabled = false;
  }
}

async function fundHouse() {
  if (!account) { setStatus('Connect Adena first (top right).', true); return; }
  const amt = gnotToUgnot($('fundInput').value || '0');
  if (amt < 10000) { setStatus('Minimum fund is 0.01 GNOT.', true); return; }
  try {
    const tx = await doContract('Fund', [], amt);
    setStatus('Bankroll topped up! Tx: ' + (tx && tx.hash ? tx.hash : 'pending'));
    setTimeout(refreshStats, 5000);
  } catch (e) {
    setStatus('Fund failed: ' + e.message, true);
  }
}

/* ---------- UI wiring ---------- */
document.querySelectorAll('.pred-btn').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.pred-btn').forEach((x) => x.classList.remove('selected'));
    b.classList.add('selected');
    selectedPred = Number(b.dataset.pred);
  });
});
document.querySelectorAll('.chip').forEach((c) => {
  c.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach((x) => x.classList.remove('selected'));
    c.classList.add('selected');
    betUgnot = Number(c.dataset.amount);
    $('betInput').value = ugnotToGnot(betUgnot);
  });
});
$('betInput').addEventListener('input', (e) => {
  betUgnot = gnotToUgnot(e.target.value || '0');
  document.querySelectorAll('.chip').forEach((x) => x.classList.remove('selected'));
});
$('connectBtn').addEventListener('click', connectWallet);
$('rollBtn').addEventListener('click', placeBet);
$('fundBtn').addEventListener('click', fundHouse);

// Defaults: Over 7 selected, 0.01 GNOT chip selected.
document.querySelector('.pred-btn[data-pred="1"]').classList.add('selected');
document.querySelector('.chip[data-amount="10000"]').classList.add('selected');
setDie($('die1'), 5);
setDie($('die2'), 3);
$('realmLink').textContent = REALM_PATH;
$('realmLink').href = `${GNOWEB}/r/${REALM_PATH.slice('gno.land/r/'.length)}`;

refreshStats();
setInterval(refreshStats, 15000);
