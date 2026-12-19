/* The Punter's Ledger Tool: behaviour for /punters-ledger/. Generated from the design draft on 12 Dec 2026;
   edit THIS file from now on. Bets stay in the visitor's browser (localStorage); only feedback messages go to /api/. */
(function () {
  "use strict";
  var KEY = "pg-betbook-draft-v1";
  var state = load();
  var editingId = null;

  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.bets) {
      // the old default (Rs 50,000) left untouched on a test phone becomes the new default; a capital the visitor saved
      // in Settings (capSet, from 15 Dec 2026) is never changed (owner, 15 Dec 2026)
      if (!s.capSet && +s.capital === 50000) s.capital = 100000;
      return s; } } catch (e) {}
    return { capital: 100000, capDate: today(), taxRate: null, bets: [] };   // owner, 15 Dec 2026: default Rs 1,00,000 (was 50,000)
  }
  /* Tax (owner, 14 Dec 2026): NO tax level by default. The real tax is far higher than any level we could suggest, so we
     must not pre-fill one; figures are shown with no tax until the punter picks an imaginary level (null = none chosen). */
  if (state.taxRate === undefined || state.taxRate === "") state.taxRate = null;
  function taxOn() { return state.taxRate !== null && state.taxRate !== undefined && state.taxRate !== ""; }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function today() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function rs(n, sign) {
    var neg = n < 0; n = Math.round(Math.abs(n));
    var s = String(n), last3 = s.slice(-3), rest = s.slice(0, -3);
    if (rest) last3 = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3;
    return (neg ? "−" : (sign && n > 0 ? "+" : "")) + "Rs " + last3;
  }
  function pct(n) { return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(1) + "%"; }
  function cls(n) { return n > 0 ? "up" : n < 0 ? "down" : ""; }
  function fmtDate(iso) { var d = new Date(iso + "T00:00"); return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.style.display = "block"; clearTimeout(t._h); t._h = setTimeout(function () { t.style.display = "none"; }, 2200); }

  /* ---------- Odds. Returns PROFIT per Rs 1 staked.
     OWNER'S RULE, 15 Dec 2026, FINAL: odds are ALWAYS "to 1" (profit per Re 1 staked), as Indian punters say them.
     6 = 6 to 1, 1.3 = 1.3 to 1, 5/2 = 2.5 to 1, 11/4 = 2.75 to 1, evens = 1 to 1. NO decimal (stake-included) odds
     anywhere in the tool: never offered, never shown. A number written as a decimal (1.8) or a fraction (9/5) is the
     SAME odds: 1.8 to 1, so Rs 1,000 wins Rs 1,800 profit. Evens may be written 1, 1.0, 1/1, Ev, Even, Evens or
     Even money (owner, 15 Dec 2026). oddsFmt is IGNORED: bets saved 12-15 Dec 2026 under a since-removed Decimal button
     carry oddsFmt "dec", and they too are read as "to 1" (owner: the number the punter typed always meant "to 1"). ---------- */
  function parseOdds(txt) {
    if (txt == null) return NaN;
    var s = String(txt).trim().toLowerCase();
    if (/^ev(en)?s?(\s*money)?$/.test(s)) return 1;   // ev, even, evens, even money, evens money
    var m = s.match(/^(\d+(?:\.\d+)?)\s*(?:\/|-|:|to)\s*(\d+(?:\.\d+)?)$/);
    if (m) return +m[2] > 0 && +m[1] > 0 ? +m[1] / +m[2] : NaN;
    if (/^\d*\.?\d+$/.test(s)) { var v = +s; return v > 0 ? v : NaN; }   // 1.8 = 1.8 to 1, whatever oddsFmt says
    return NaN;
  }
  function betOdds(b) { return parseOdds(b.odds); }
  // the fractions bookmakers actually quote (so 2.50 shows as 6/4, not 3/2)
  var BOOK = "1/5 2/9 1/4 2/7 3/10 1/3 4/11 2/5 4/9 1/2 8/15 4/7 8/13 4/6 8/11 4/5 5/6 10/11 11/10 6/5 5/4 11/8 6/4 13/8 7/4 15/8 9/4 5/2 11/4 10/3 7/2 9/2 11/2 13/2 15/2 17/2".split(" ");
  function fmtFrac(o) {   // profit per Re 1 -> "6/4", "evens", "5/1" ... or "2.37 to 1"
    if (Math.abs(o - 1) < 0.005) return "evens";
    for (var j = 0; j < BOOK.length; j++) { var q = BOOK[j].split("/"); if (Math.abs(o - q[0] / q[1]) < 0.005) return BOOK[j]; }
    if (Math.abs(o - Math.round(o)) < 0.005) return Math.round(o) + "/1";
    var dens = [2, 4, 5, 8, 10, 3, 6, 20];
    for (var i = 0; i < dens.length; i++) { var n = o * dens[i]; if (Math.abs(n - Math.round(n)) < 0.011) return Math.round(n) + "/" + dens[i]; }
    return o.toFixed(2) + " to 1";
  }
  function oddsLabel(b) {   // how the odds are shown in lists
    var s = String(b.odds), plain = /^\d*\.?\d+$/.test(s.trim());
    return plain ? s + "/1" : s;
  }

  /* ---------- Money for one bet ---------- */
  function calc(b, ratePct) {
    var stake = +b.stake || 0, o = betOdds(b), rate = (ratePct == null ? +state.taxRate || 0 : ratePct) / 100;
    var taxStake = stake * rate;   // in India the tax is always paid on the bet amount (owner, 12 Dec 2026)
    var r = { outlay: stake + taxStake, tax: 0, ret: 0, pl: 0, settled: true };
    if (b.result === "plan") return { outlay: 0, tax: 0, ret: 0, pl: 0, settled: false, plan: true };   // a plan counts for nothing until placed
    if (b.result === "pending") { r.settled = false; r.tax = taxStake; return r; }
    if (b.result === "wd" || b.result === "void") { r.outlay = 0; return r; }
    var gross = 0;
    if (b.result === "won") gross = stake * (1 + o);
    else if (b.result === "dh2") gross = (stake / 2) * (1 + o);
    else if (b.result === "dh3") gross = (stake / 3) * (1 + o);
    r.tax = taxStake;
    r.ret = gross;
    r.pl = gross - stake - taxStake;
    return r;
  }

  /* ---------- Order of bets. The bank moves bet by bet, so the ORDER within a day matters (owner, 12 Dec 2026).
     Each bet has seq = its place in its day. Old bets without one are put in race order once; new bets go to the
     end of their day; ▲ ▼ in "All Your Bets" swap a bet with its neighbour in the same day. ---------- */
  function fixSeq() {
    var byDay = {};
    state.bets.forEach(function (b) { (byDay[b.date] = byDay[b.date] || []).push(b); });
    Object.keys(byDay).forEach(function (d) {
      var day = byDay[d];
      if (day.every(function (b) { return typeof b.seq === "number"; })) return;
      day.sort(function (a, b) { return (typeof a.seq === "number" && typeof b.seq === "number" ? a.seq - b.seq : 0) || (a.race - b.race) || (a.created - b.created); })
         .forEach(function (b, i) { b.seq = i + 1; });
    });
  }
  function nextSeq(date, exceptId) {
    return state.bets.reduce(function (m, b) { return b.date === date && b.id !== exceptId && typeof b.seq === "number" ? Math.max(m, b.seq) : m; }, 0) + 1;
  }
  function sorted(bets) {   // oldest first; within a day, in the order the bets were placed
    return bets.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : ((a.seq || 0) - (b.seq || 0)) || (a.race - b.race) || (a.created - b.created); });
  }
  function moveBet(id, dir) {
    var b = state.bets.find(function (x) { return x.id === id; }); if (!b) return;
    var day = sorted(state.bets.filter(function (x) { return x.date === b.date; })), i = day.indexOf(b), j = i + dir;
    if (j < 0 || j >= day.length) return;
    var other = day[j], t = b.seq; b.seq = other.seq; other.seq = t;
    save(); renderAll();
  }

  /* ---------- Stats over a list ---------- */
  function stats(list, ratePct) {
    var s = { n: 0, settled: 0, wins: 0, staked: 0, pl: 0, tax: 0, winOdds: 0, pending: 0, pendingAmt: 0 };
    list.forEach(function (b) {
      if (b.result === "plan") return;   // plans are not bets yet
      var c = calc(b, ratePct); s.n++;
      if (!c.settled) { s.pending++; s.pendingAmt += c.outlay; return; }
      if (b.result === "wd" || b.result === "void") return;
      s.settled++; s.staked += c.outlay; s.pl += c.pl; s.tax += c.tax;
      if (b.result === "won" || b.result === "dh2" || b.result === "dh3") { s.wins++; s.winOdds += betOdds(b); }
    });
    s.strike = s.settled ? s.wins / s.settled * 100 : 0;
    s.roi = s.staked ? s.pl / s.staked * 100 : 0;
    s.avgWinOdds = s.wins ? s.winOdds / s.wins : 0;
    return s;
  }

  function bankSeries() {
    var bank = +state.capital || 0, pts = [], peak = bank, dd = 0, run = 0, worstRun = 0;
    sorted(state.bets).forEach(function (b) {
      var c = calc(b);
      if (!c.settled || b.result === "wd" || b.result === "void") return;
      bank += c.pl; pts.push({ bank: bank, b: b, pl: c.pl });
      if (bank > peak) peak = bank;
      if (peak - bank > dd) dd = peak - bank;
      if (c.pl < 0) { run++; if (run > worstRun) worstRun = run; } else run = 0;
    });
    return { pts: pts, bank: bank, peak: peak, dd: dd, worstRun: worstRun, run: run };
  }

  /* ---------- Render: summary ---------- */
  function renderSummary() {
    var s = stats(state.bets), bs = bankSeries(), cap = +state.capital || 0;
    var growth = cap ? (bs.bank - cap) / cap * 100 : 0;
    $("tiles").innerHTML =
      tile("Bankroll now", rs(bs.bank), "Started with " + rs(cap) + " on " + fmtDate(state.capDate) + (cap ? " · <b class='" + cls(growth) + "'>" + pct(growth) + "</b>" : ""), "big") +
      tile("Profit / loss", "<span class='" + cls(s.pl) + "'>" + rs(s.pl, true) + "</span>", taxOn() ? "after tax" : "no tax added") +
      tile("Return on money risked", "<span class='" + cls(s.roi) + "'>" + pct(s.roi) + "</span>", rs(s.staked) + " risked in all") +
      tile("Bets settled", s.settled, s.pending ? s.pending + " waiting for result" : "none waiting") +
      tile("Winners", s.wins, "strike rate " + s.strike.toFixed(1) + "%") +
      tile("Average winning odds", s.wins ? toOne(s.avgWinOdds) : "–", s.wins ? "average of your winners" : "") +
      (taxOn() ? tile("Imaginary tax at " + state.taxRate + "%", rs(s.tax), "on every bet amount")
               : tile("Imaginary tax", "None", "pick a level at the top of this page to try one")) +
      tile("Worst fall from top", "<span class='" + (bs.dd ? "down" : "") + "'>" + rs(bs.dd) + "</span>", "highest bankroll " + rs(bs.peak)) +
      tile("Longest losing run", bs.worstRun + " bets", bs.run ? "current: " + bs.run + " losers in a row" : "last bet was not a loser");
    drawChart(bs.pts, cap);

    renderTaxBar();
    var levels = [0, 10, 20, 30, 40], cur = taxOn() ? +state.taxRate : null;
    if (cur !== null && levels.indexOf(cur) < 0) { levels.push(cur); levels.sort(function (a, b) { return a - b; }); }
    var rows = levels.map(function (lv) { return [lv, stats(state.bets, lv)]; });
    var h = "<table class='t grp'><thead><tr><th>Tax level</th><th class='num opt'>Tax</th><th class='num'>Profit / loss</th><th class='num'>Return</th><th class='num'>Bankroll now</th></tr></thead><tbody>";
    rows.forEach(function (r) {
      var st = r[1];
      h += "<tr class='" + (r[0] === cur ? "cur" : "") + "'><td><b>" + r[0] + "%</b>" + (r[0] === cur ? "<small class='yours'>yours</small>" : "") + "</td><td class='num opt'>" + rs(st.tax) + "</td><td class='num " + cls(st.pl) + "'><b>" + rs(st.pl, true) + "</b></td><td class='num " + cls(st.roi) + "'>" + pct(st.roi) + "</td><td class='num'>" + rs((+state.capital || 0) + st.pl) + "</td></tr>";
    });
    $("taxCompare").innerHTML = h + "</tbody></table>";
    // Break-even: profit falls in a straight line as the tax rises
    var p0 = rows[0][1].pl, base = 0;
    state.bets.forEach(function (b) {
      var c0 = calc(b, 0); if (!c0.settled || b.result === "wd" || b.result === "void") return;
      base += +b.stake;
    });
    var be = $("breakEven");
    if (!rows[0][1].settled) { be.style.display = "none"; }
    else if (p0 <= 0) { be.style.display = ""; be.className = "verdict bad"; be.innerHTML = "These bets <b>lose money even with no tax at all</b>. The bets themselves need to improve first."; }
    else { var bt = base ? p0 / base * 100 : Infinity; be.style.display = ""; be.className = "verdict" + (cur !== null && bt <= cur ? " bad" : "");
      be.innerHTML = bt === Infinity || bt >= 100 ? "These bets stay in profit at any tax level." :
        "These bets stay in profit as long as the tax is <b>below " + bt.toFixed(1) + "%</b>." +
        (cur === null ? "" : bt > cur ? " Your level of " + cur + "% is inside that." : " At your level of " + cur + "% they lose money."); }

    var pend = sorted(state.bets.filter(function (b) { return b.result === "pending"; }));
    $("pendingList").innerHTML = pend.length ? betsTableHtml(pend, true) : "<p class='empty'>No bets waiting.</p>";
    var plans = sorted(state.bets.filter(function (b) { return b.result === "plan"; }));
    $("plansPanel").hidden = !plans.length;
    $("plansList").innerHTML = plans.length ? betsTableHtml(plans, true) : "";
  }
  function renderTaxBar() {
    var cur = taxOn() ? String(+state.taxRate) : "", preset = !taxOn();
    $("taxSeg").querySelectorAll("button").forEach(function (b) { var on = b.dataset.val === cur; if (on) preset = true; b.classList.toggle("on", on); });
    $("taxOther").value = preset ? "" : cur; $("taxOther").classList.toggle("on", !preset);
    $("b-taxrate").value = cur;
  }
  function setTaxRate(v) {   // v = null (or "") means no tax level
    if (v === null || v === "") { if (!taxOn()) return; state.taxRate = null; save(); renderAll(); updatePreview(); toast("No tax level"); return; }
    v = Math.max(0, Math.min(100, +v || 0)); if (taxOn() && v === +state.taxRate) return;
    state.taxRate = v; save(); renderAll(); updatePreview(); toast("Tax level now " + v + "%");
  }
  // tapping the level that is already chosen switches the tax off again
  $("taxSeg").addEventListener("click", function (e) { var v = e.target.dataset.val; if (v) setTaxRate(taxOn() && v === String(+state.taxRate) ? null : v); });
  $("taxOther").addEventListener("change", function () { setTaxRate(this.value); });
  $("b-taxrate").addEventListener("change", function () { setTaxRate(this.value); });
  function tile(k, v, s, extra) { return "<div class='tile " + (extra || "") + "'><div class='k'>" + k + "</div><div class='v'>" + v + "</div><div class='s'>" + (s || "") + "</div></div>"; }

  /* ---------- Chart: one series, bank after each settled bet ---------- */
  function drawChart(pts, cap) {
    var box = $("chart"), svg = box.querySelector("svg"), tip = box.querySelector(".tip");
    var W = box.clientWidth || 800, H = 280, L = 78, R = 16, T = 14, B = 34;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    if (!pts.length) { svg.innerHTML = "<text x='" + W / 2 + "' y='" + H / 2 + "' text-anchor='middle' fill='#3f4a43' font-size='17'>Settle a few bets to see your bankroll grow here.</text>"; return; }
    var all = pts.map(function (p) { return p.bank; }).concat([cap]);
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = (hi - lo) * 0.08 || 1000;
    lo -= pad; hi += pad;
    var n = pts.length;
    function x(i) { return L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)); }
    function y(v) { return T + (hi - v) / (hi - lo) * (H - T - B); }
    var g = "", ticks = 4;
    for (var k = 0; k <= ticks; k++) {
      var v = lo + (hi - lo) * k / ticks, yy = y(v);
      g += "<line x1='" + L + "' x2='" + (W - R) + "' y1='" + yy + "' y2='" + yy + "' stroke='#e3e8e4'/>";
      g += "<text x='" + (L - 8) + "' y='" + (yy + 5) + "' text-anchor='end' font-size='14' fill='#3f4a43'>" + rs(v).replace("Rs ", "") + "</text>";
    }
    g += "<line x1='" + L + "' x2='" + (W - R) + "' y1='" + y(cap) + "' y2='" + y(cap) + "' stroke='#6f5300' stroke-width='1.5' stroke-dasharray='5 5'/>";
    g += "<text x='" + (L + 6) + "' y='" + (y(cap) - 6) + "' font-size='14' fill='#6f5300' stroke='#fff' stroke-width='4' paint-order='stroke'>start " + rs(cap) + "</text>";
    var d = pts.map(function (p, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p.bank).toFixed(1); }).join(" ");
    g += "<path d='" + d + "' fill='none' stroke='#0b4a2b' stroke-width='2' stroke-linejoin='round'/>";
    var last = pts[n - 1];
    g += "<circle cx='" + x(n - 1) + "' cy='" + y(last.bank) + "' r='5' fill='#0b4a2b' stroke='#fff' stroke-width='2'/>";
    g += "<text x='" + L + "' y='" + (H - 8) + "' font-size='14' fill='#3f4a43'>Bet 1</text>";
    g += "<text x='" + (W - R) + "' y='" + (H - 8) + "' text-anchor='end' font-size='14' fill='#3f4a43'>Bet " + n + "</text>";
    g += "<line id='xh' y1='" + T + "' y2='" + (H - B) + "' stroke='#0d0d0d' stroke-width='1' visibility='hidden'/><circle id='xd' r='6' fill='#0b4a2b' stroke='#fff' stroke-width='2' visibility='hidden'/>";
    g += "<rect x='" + L + "' y='0' width='" + (W - L - R) + "' height='" + H + "' fill='transparent' id='hit'/>";
    svg.innerHTML = g;
    var hit = svg.querySelector("#hit"), xh = svg.querySelector("#xh"), xd = svg.querySelector("#xd");
    function move(ev) {
      var r = svg.getBoundingClientRect(), px = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) * W / r.width;
      var i = Math.max(0, Math.min(n - 1, Math.round((px - L) / ((W - L - R) / Math.max(1, n - 1)))));
      var p = pts[i];
      xh.setAttribute("x1", x(i)); xh.setAttribute("x2", x(i)); xh.setAttribute("visibility", "visible");
      xd.setAttribute("cx", x(i)); xd.setAttribute("cy", y(p.bank)); xd.setAttribute("visibility", "visible");
      tip.innerHTML = "<b>" + rs(p.bank) + "</b><br>Bet " + (i + 1) + " · " + fmtDate(p.b.date) + "<br>" + esc(p.b.centre) + " R" + p.b.race + " · " + esc(p.b.horse) + "<br><span class='" + cls(p.pl) + "'>" + rs(p.pl, true) + "</span>";
      tip.style.display = "block";
      var left = x(i) * r.width / W + 12; if (left + tip.offsetWidth > r.width) left = x(i) * r.width / W - tip.offsetWidth - 12;
      tip.style.left = left + "px"; tip.style.top = "10px";
    }
    function out() { xh.setAttribute("visibility", "hidden"); xd.setAttribute("visibility", "hidden"); tip.style.display = "none"; }
    hit.addEventListener("mousemove", move); hit.addEventListener("touchmove", move, { passive: true }); hit.addEventListener("touchstart", move, { passive: true });
    hit.addEventListener("mouseleave", out); hit.addEventListener("touchend", function () { setTimeout(out, 1500); });
  }

  /* ---------- Bets table ---------- */
  var RES = { plan: ["plan", "Plan"], pending: ["pending", "Waiting"], won: ["won", "Won"], lost: ["lost", "Lost"], dh2: ["dh", "Dead-heat ½"], dh3: ["dh", "Dead-heat ⅓"], wd: ["wd", "Withdrawn"], void: ["void", "Void"] };
  function betsTableHtml(list, compact, withOrder) {
    var h = "<table class='t bets'><thead><tr>" + (withOrder ? "<th>Order</th>" : "") + "<th>Date</th><th>Race</th><th>Horse</th><th>Jockey / Trainer</th><th class='num'>Risked</th><th class='num'>Odds</th><th>Result</th><th class='num'>Profit / loss</th><th></th></tr></thead><tbody>";
    var dayCount = {};
    if (withOrder) state.bets.forEach(function (b) { dayCount[b.date] = (dayCount[b.date] || 0) + 1; });
    list.forEach(function (b) {
      var c = calc(b), r = RES[b.result] || RES.pending, plan = b.result === "plan";
      var pos = withOrder ? sorted(state.bets.filter(function (x) { return x.date === b.date; })).indexOf(b) + 1 : 0;
      var actions = plan
        ? "<button class='go' data-placed='" + b.id + "'>&#10003; I placed it</button><button data-edit='" + b.id + "'>Edit</button><button data-del='" + b.id + "' data-label=\"Didn't bet\">Didn't bet</button>"
        : (b.result === "pending" ? "<button data-res='" + b.id + "'>Result</button>" : "") + "<button data-edit='" + b.id + "'>Edit</button><button data-del='" + b.id + "'>Delete</button>";
      h += "<tr class='" + (plan ? "is-plan" : "") + "'>" +
        (withOrder ? "<td class='ord' data-k='Order'><span class='ordno'>" + pos + " of " + dayCount[b.date] + "</span>" +
          "<button class='mv' data-up='" + b.id + "' aria-label='Move earlier'" + (pos === 1 ? " disabled" : "") + ">&#9650;</button>" +
          "<button class='mv' data-down='" + b.id + "' aria-label='Move later'" + (pos === dayCount[b.date] ? " disabled" : "") + ">&#9660;</button></td>" : "") +
        "<td data-k='Date'>" + fmtDate(b.date) + "</td>" +
        "<td data-k='Race'>" + esc(b.centre) + " · R" + esc(b.race) + (b.dist ? " · " + esc(b.dist) + " m" : "") + "</td>" +
        "<td class='horse'><b>" + (b.hno ? "(" + esc(b.hno) + ") " : "") + esc(b.horse) + "</b>" + (b.type === "Place" ? " <span class='pill wd'>Place</span>" : "") + (b.notes && !compact ? "<br><span class='note'>" + esc(b.notes) + "</span>" : "") + "</td>" +
        "<td data-k='Jockey / Trainer'>" + esc(b.jockey || "–") + " / " + esc(b.trainer || "–") + "</td>" +
        "<td class='num' data-k='Risked'>" + (+b.stake ? rs(b.stake) : "–") + "</td>" +
        "<td class='num' data-k='Odds'>" + (b.odds ? esc(oddsLabel(b)) : "–") + "</td>" +
        "<td><span class='pill " + r[0] + "'>" + r[1] + "</span></td>" +
        "<td class='num " + cls(c.pl) + "' data-k='Profit / loss'><b>" + (c.settled ? rs(c.pl, true) : "–") + "</b></td>" +
        "<td class='row-actions'>" + actions + "</td></tr>";
    });
    return h + "</tbody></table>";
  }

  function renderBets() {
    var q = $("q").value.trim().toLowerCase(), fc = $("fc").value, fr = $("fr").value, f1 = $("ffrom").value, f2 = $("fto").value;
    // newest DAY first, but each day in the order its bets were placed (so ▲ always means "earlier")
    var list = sorted(state.bets).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.seq || 0) - (b.seq || 0); }).filter(function (b) {
      if (q && (b.horse + " " + b.jockey + " " + b.trainer + " " + b.notes).toLowerCase().indexOf(q) < 0) return false;
      if (fc && b.centre !== fc) return false;
      if (f1 && b.date < f1) return false;
      if (f2 && b.date > f2) return false;
      if (fr === "dh") { if (b.result !== "dh2" && b.result !== "dh3") return false; }
      else if (fr === "wd") { if (b.result !== "wd" && b.result !== "void") return false; }
      else if (fr && b.result !== fr) return false;
      return true;
    });
    var s = stats(list);
    $("betsCount").innerHTML = list.length + " bets shown · profit/loss <b class='" + cls(s.pl) + "'>" + rs(s.pl, true) + "</b> · return " + "<b class='" + cls(s.roi) + "'>" + pct(s.roi) + "</b>";
    $("betsTable").innerHTML = list.length ? betsTableHtml(list, false, true) : "<p class='empty'>No bets match. Add your first bet with “+ Add a Bet”.</p>";
  }

  /* ---------- Analysis ---------- */
  function oddsBand(o) { if (o < 1) return "a: Odds-on (shorter than evens)"; if (o <= 2) return "b: Evens to 2/1"; if (o <= 4) return "c: 9/4 to 4/1"; if (o <= 8) return "d: 9/2 to 8/1"; if (o <= 16) return "e: 9/1 to 16/1"; return "f: Longer than 16/1"; }
  function stakeBand(s) { if (s < 1000) return "a: Under Rs 1,000"; if (s < 5000) return "b: Rs 1,000 – 4,999"; if (s < 20000) return "c: Rs 5,000 – 19,999"; return "d: Rs 20,000 and more"; }
  function keyOf(b, g) {
    switch (g) {
      case "centre": return b.centre;
      case "jockey": return b.jockey || "(not entered)";
      case "trainer": return b.trainer || "(not entered)";
      case "dist": return b.dist ? ("0000" + b.dist).slice(-5) : "~";   // sorts shortest trip first; "~" (not entered) last
      case "odds": return oddsBand(betOdds(b));
      case "type": return b.type;
      case "month": return b.date.slice(0, 7);
      case "stake": return stakeBand(+b.stake);
    }
  }
  function groupTableHtml(rows, head) {
    var h = "<table class='t grp'><thead><tr><th>" + head + "</th><th class='num'>Bets</th><th class='num opt'>Winners</th><th class='num'>Win %</th><th class='num opt'>Risked</th><th class='num'>Profit / loss</th><th class='num'>Return</th></tr></thead><tbody>";
    rows.forEach(function (r) {
      var s = r[1];
      h += "<tr><td><b>" + esc(r[0]) + "</b></td><td class='num'>" + s.settled + "</td><td class='num opt'>" + s.wins + "</td><td class='num'>" + s.strike.toFixed(1) + "%</td><td class='num opt'>" + rs(s.staked) + "</td><td class='num " + cls(s.pl) + "'><b>" + rs(s.pl, true) + "</b></td><td class='num " + cls(s.roi) + "'>" + pct(s.roi) + "</td></tr>";
    });
    return h + "</tbody></table>";
  }
  var curGroup = "centre";
  function renderAnalysis() {
    var groups = {};
    state.bets.forEach(function (b) { var k = keyOf(b, curGroup); (groups[k] = groups[k] || []).push(b); });
    var rows = Object.keys(groups).map(function (k) { return [k, stats(groups[k])]; }).filter(function (r) { return r[1].settled > 0; });
    // owner, 14 Dec 2026: EVERY grouping is sorted by profit, biggest profit at the top down to the biggest loss
    var inOrder = false;
    rows.sort(function (a, b) { return b[1].pl - a[1].pl; });
    rows = rows.map(function (r) {
      var name = r[0].replace(/^[a-f]: /, "");
      if (curGroup === "month") name = new Date(r[0] + "-01T00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
      if (curGroup === "dist") name = r[0] === "~" ? "(not entered)" : (+r[0]) + " m";
      return [name, r[1]];
    });
    var head = $("groupBtns").querySelector(".on").textContent;
    $("groupTable").innerHTML = rows.length ? groupTableHtml(rows, head) + "<p class='note' style='margin-top:10px'>Best groups at the top" + (inOrder ? " (this one is in order instead)" : "") + ". Fewer than 20 bets in a group can be just luck.</p>" : "<p class='empty'>No settled bets yet.</p>";
  }

  /* ---------- Form ---------- */
  function segVal(id) { return $(id).querySelector(".on").dataset.val; }
  function setSeg(id, v) { $(id).querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b.dataset.val === String(v)); }); }
  ["b-type"].forEach(function (id) {
    $(id).addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-val]");   // the tap may land on the small "2.50" / "5/2" text inside the button
      if (!btn) return;
      setSeg(id, btn.dataset.val);
      updatePreview();
    });
  });
  function toOne(o) { return Math.abs(o - 1) < 0.005 ? "evens" : (+o.toFixed(2)) + " to 1"; }   // profit per Re 1 -> "1.3 to 1"
  function formBet() {
    var plan = segVal("b-kind") === "plan";
    return { date: $("b-date").value, centre: $("b-centre").value, race: +$("b-race").value, hno: $("b-hno").value ? +$("b-hno").value : "", horse: $("b-horse").value.trim().toUpperCase(),
      jockey: $("b-jockey").value.trim(), trainer: $("b-trainer").value.trim(), dist: $("b-dist").value ? +$("b-dist").value : "", type: segVal("b-type"), stake: +$("b-stake").value, odds: $("b-odds").value.trim(),
      oddsFmt: "frac", result: plan ? "plan" : $("b-result").value, notes: $("b-notes").value.trim() };
  }
  /* Placed bet or just a plan (owner, 12 Dec 2026: punters plan in the morning, then confirm what they actually bet) */
  function applyKind() {
    var plan = segVal("b-kind") === "plan";
    $("resultF").hidden = plan;
    $("b-stake").required = !plan; $("b-odds").required = !plan;   // in the morning the odds may not be known yet
    $("saveBtn").textContent = plan ? "Save to MyBetPlan" : "Save bet";
    $("saveAnother").textContent = plan ? "Save, and add another planned bet" : "Save, and add another bet";   // owner's wording, 14 Dec 2026
    $("kindHint").innerHTML = plan ? "<b>MyBetPlan</b>: a plan is <b>not counted</b> anywhere until you confirm it. Amount and odds can be left empty for now." : "";
    updatePreview();
  }
  $("b-kind").addEventListener("click", function (e) { var btn = e.target.closest("button[data-val]"); if (btn) { setSeg("b-kind", btn.dataset.val); applyKind(); } });
  function updatePreview() {
    var b = formBet(), o = betOdds(b), p = $("betPreview");
    $("oddsHint").innerHTML = b.odds && isNaN(o)
      ? "Can’t read these odds. Try 6, 1.3, 5/2 or evens"
      : (b.odds ? "= <b>" + toOne(o) + "</b>" : "Type the odds as you hear them: 6 = 6 to 1, 1.3 = 1.3 to 1, 5/2 = 2.5 to 1");
    $("oddsHint").style.color = b.odds && isNaN(o) ? "var(--lose-fg)" : "";
    if (b.result === "plan" && (!b.stake || isNaN(o))) { p.innerHTML = "This goes into <b>MyBetPlan</b> only. When you place the bet, tap <b>“I placed it”</b> on Your Summary and fill in the amount and odds."; return; }
    if (!b.stake || isNaN(o)) { p.innerHTML = "Fill in the amount and the odds to see what this bet pays."; return; }
    var w = calc(Object.assign({}, b, { result: "won" })), l = calc(Object.assign({}, b, { result: "lost" }));
    p.innerHTML = "You pay <b>" + rs(w.outlay) + "</b>" + (taxOn() && +state.taxRate ? " (stake " + rs(b.stake) + " + " + state.taxRate + "% tax " + rs(b.stake * state.taxRate / 100) + ")" : "") +
      ". If it wins you get back <b>" + rs(w.ret) + "</b>, a profit of <b class='up'>" + rs(w.pl, true) + "</b>. If it loses: <b class='down'>" + rs(l.pl, true) + "</b>.";
  }
  ["b-stake", "b-odds", "b-result"].forEach(function (id) { $(id).addEventListener("input", updatePreview); });

  /* ---------- Race-day calendar: only real Indian race days are highlighted ---------- */
  var RACEDAYS = window.PG_RACEDAYS || {};
  var SHORT = { Mumbai: "MUM", Pune: "PUN", Bengaluru: "BLR", Hyderabad: "HYD", Kolkata: "KOL", Mysuru: "MYS" };
  var RD_KEYS = Object.keys(RACEDAYS).sort(), calMonth = null;
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function fmtDay(s) { var d = new Date(s + "T00:00"); return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()] + ", " + fmtDate(s); }
  function defaultDay() {
    var t = today(); if (RACEDAYS[t] || !RD_KEYS.length) return t;
    var past = RD_KEYS.filter(function (d) { return d <= t; });
    return past.length ? past[past.length - 1] : t;
  }
  function setDate(s, fromCal) {
    $("b-date").value = s; $("dateBtn").textContent = fmtDay(s);
    if (fromCal) {
      var cs = RACEDAYS[s];
      if (cs && cs.length && cs.indexOf($("b-centre").value) < 0) $("b-centre").value = cs[0];
      $("b-date").dispatchEvent(new Event("change"));
    }
  }
  function monthStart(s) { var d = new Date(s + "T00:00"); return new Date(d.getFullYear(), d.getMonth(), 1); }
  function renderCal() {
    var m = calMonth, y = m.getFullYear(), mo = m.getMonth(), first = (m.getDay() + 6) % 7, days = new Date(y, mo + 1, 0).getDate();
    var minM = RD_KEYS.length ? monthStart(RD_KEYS[0]) : m, maxD = [today(), RD_KEYS[RD_KEYS.length - 1] || today()].sort()[1], maxM = monthStart(maxD);
    var sel = $("b-date").value, t = today(), nRace = 0;
    var h = "<div class='ch'><button type='button' data-nav='-1' " + (m <= minM ? "disabled" : "") + " aria-label='Previous month'>‹</button><b>" +
      m.toLocaleDateString("en-IN", { month: "long", year: "numeric" }) + "</b><button type='button' data-nav='1' " + (m >= maxM ? "disabled" : "") + " aria-label='Next month'>›</button></div><div class='g'>";
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach(function (w) { h += "<div class='wd'>" + w + "</div>"; });
    for (var i = 0; i < first; i++) h += "<span class='d blank'></span>";
    for (var dd = 1; dd <= days; dd++) {
      var s = iso(new Date(y, mo, dd)), cs = RACEDAYS[s] || [];
      if (cs.length) nRace++;
      h += "<button type='button' class='d" + (cs.length ? " race" : "") + (s === sel ? " sel" : "") + (s === t ? " is-today" : "") + "' data-day='" + s + "'" +
        (cs.length ? " title='" + cs.join(", ") + "'" : " title='No racing'") + ">" + dd +
        (cs.length ? "<small>" + cs.map(function (c) { return SHORT[c] || c; }).join("<br>") + "</small>" : "") + "</button>";
    }
    h += "</div><div class='key'><span><i style='background:var(--win-bg)'></i>Race day in India</span><span><i style='box-shadow:inset 0 0 0 2px var(--gold)'></i>Today</span><span>" + nRace + " race days this month</span></div>";
    $("cal").innerHTML = h;
  }
  $("dateBtn").addEventListener("click", function () {
    var c = $("cal"); if (c.classList.contains("on")) { c.classList.remove("on"); return; }
    calMonth = monthStart($("b-date").value || today()); renderCal(); c.classList.add("on");
  });
  $("cal").addEventListener("click", function (e) {
    e.stopPropagation();   // the month arrows redraw the calendar; don't let the "click outside" check close it
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.nav) { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + +b.dataset.nav, 1); renderCal(); return; }
    if (b.dataset.day) { setDate(b.dataset.day, true); $("cal").classList.remove("on"); $("b-find").disabled ? $("b-centre").focus() : $("b-find").focus(); }
  });
  document.addEventListener("click", function (e) { if (!e.target.closest(".calwrap")) $("cal").classList.remove("on"); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") $("cal").classList.remove("on"); });

  /* ---------- Race cards: search the whole day's card by horse or jockey ---------- */
  var CARDS = window.PG_CARDS || {}, DIST = window.PG_DIST || {};
  function cardDist(race) { var d = DIST[$("b-date").value], c = d && d[$("b-centre").value]; return c && c[String(race)] || ""; }
  function curCard() { var d = CARDS[$("b-date").value]; return d && d[$("b-centre").value] || null; }
  function curRunners() { var c = curCard(); return c && c[String($("b-race").value)] || null; }
  function dayRunners() {
    var c = curCard(), out = []; if (!c) return out;
    Object.keys(c).sort(function (a, b) { return a - b; }).forEach(function (r) { c[r].forEach(function (x) { out.push({ race: +r, no: x[0], horse: x[1], jockey: x[2], trainer: x[3] }); }); });
    return out;
  }
  function updateCardInfo(done) {
    var note = $("findNote"), fin = $("finder"), day = CARDS[$("b-date").value] || {}, c = curCard();
    var nice = $("b-date").value ? fmtDate($("b-date").value) : "this day";
    if (!c) {
      var others = Object.keys(day);
      fin.className = "finder none"; $("b-find").disabled = true; $("b-find").placeholder = "no race card for this day";
      note.innerHTML = "No race card for " + esc($("b-centre").value) + " on " + nice + ". Type the details in the boxes below." +
        (others.length ? "<div class='chips'>Racing that day: " + others.map(function (o) { return "<button type='button' data-centre='" + esc(o) + "'>" + esc(o) + "</button>"; }).join("") + "</div>" : "");
    } else {
      var n = 0; Object.keys(c).forEach(function (r) { n += c[r].length; });
      fin.className = "finder"; $("b-find").disabled = false; $("b-find").placeholder = "type 3 letters, e.g. " + (dayRunners()[0] || { horse: "MOO" }).horse.slice(0, 3);
      note.innerHTML = "Searching <b>" + esc($("b-centre").value) + ", " + nice + "</b> · " + Object.keys(c).length + " races, " + n + " runners" +
        (done ? "<span class='done'>✓ " + done + "</span>" : "");
    }
    var jk = {}, tr = {};
    Object.keys(day).forEach(function (ctr) { Object.keys(day[ctr]).forEach(function (r) { day[ctr][r].forEach(function (x) { if (x[2]) jk[x[2]] = 1; if (x[3]) tr[x[3]] = 1; }); }); });
    state.bets.forEach(function (b) { if (b.jockey) jk[b.jockey] = 1; if (b.trainer) tr[b.trainer] = 1; });
    $("dl-jockey").innerHTML = Object.keys(jk).sort().map(function (v) { return "<option value='" + esc(v) + "'>"; }).join("");
    $("dl-trainer").innerHTML = Object.keys(tr).sort().map(function (v) { return "<option value='" + esc(v) + "'>"; }).join("");
  }
  $("findNote").addEventListener("click", function (e) {
    if (e.target.dataset.centre) { $("b-centre").value = e.target.dataset.centre; updateCardInfo(); $("b-find").focus(); }
  });
  ["b-date", "b-centre"].forEach(function (id) { $(id).addEventListener("change", function () { $("b-find").value = ""; $("sugg").classList.remove("on"); updateCardInfo(); }); });

  var suggList = [], suggHi = -1;
  function matches(name, q) { if (!q) return false; name = String(name || "").toUpperCase(); return name.indexOf(q) === 0 || name.split(/[\s'.()-]+/).some(function (w) { return w.indexOf(q) === 0; }); }
  function showSugg() {
    var q = $("b-find").value.trim().toUpperCase().replace(/\s+/g, " "), box = $("sugg");
    if (q.length < 2) { box.classList.remove("on"); return; }
    var byHorse = [], byJockey = [];
    dayRunners().forEach(function (r) {
      if (matches(r.horse, q)) byHorse.push(r);
      else if (matches(r.jockey, q)) { r.jm = 1; byJockey.push(r); }
    });
    suggList = byHorse.concat(byJockey);
    findEmpty = !suggList.length;   // for the Help button's "can't find your horse" check
    if (!suggList.length) { box.innerHTML = "<div class='head'>Nothing found for “" + esc(q) + "”. Check the date and centre, or type the details below.</div>"; box.classList.add("on"); return; }
    suggHi = 0;
    box.innerHTML = "<div class='head'>" + (byHorse.length ? byHorse.length + " horse" + (byHorse.length > 1 ? "s" : "") : "") + (byHorse.length && byJockey.length ? " · " : "") + (byJockey.length ? byJockey.length + " ride" + (byJockey.length > 1 ? "s" : "") + " for the jockey" : "") + "</div>" +
      suggList.map(function (r, i) {
        return "<button type='button' data-i='" + i + "' class='" + (i === suggHi ? "hi" : "") + "'><span class='rc'>Race<b>" + r.race + "</b>No " + r.no + "</span><span>" + esc(r.horse) +
          "<small>" + (r.jm ? "<b>" + esc(r.jockey) + "</b>" : esc(r.jockey || "–")) + " · " + esc(r.trainer || "–") + "</small></span></button>";
      }).join("");
    box.classList.add("on");
  }
  function pickRunner(r) {
    $("b-race").value = r.race; $("b-hno").value = r.no;
    $("b-horse").value = r.horse; $("b-jockey").value = r.jockey || ""; $("b-trainer").value = r.trainer || "";
    $("b-dist").value = cardDist(r.race);
    $("b-find").value = ""; $("sugg").classList.remove("on");
    updateCardInfo("Race " + r.race + " · No " + r.no + " " + esc(r.horse) + " · " + esc(r.jockey || "–") + " · " + esc(r.trainer || "–"));
    $("b-stake").focus();
  }
  function findToTop() {
    if (window.innerWidth > 760) return;
    var nav = document.querySelector("nav.tabs").offsetHeight, top = $("finder").getBoundingClientRect().top + window.scrollY - nav - 6;
    window.scrollTo({ top: top, behavior: "smooth" });
  }
  $("b-find").addEventListener("focus", function () { showSugg(); findToTop(); });
  $("b-find").addEventListener("input", showSugg);
  $("b-find").addEventListener("keydown", function (e) {
    var box = $("sugg"); if (!box.classList.contains("on")) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); suggHi = Math.max(0, Math.min(suggList.length - 1, suggHi + (e.key === "ArrowDown" ? 1 : -1))); box.querySelectorAll("button").forEach(function (b, i) { b.classList.toggle("hi", i === suggHi); if (i === suggHi) b.scrollIntoView({ block: "nearest" }); }); }
    else if (e.key === "Enter" && suggHi >= 0) { e.preventDefault(); pickRunner(suggList[suggHi]); }
    else if (e.key === "Escape") box.classList.remove("on");
  });
  $("sugg").addEventListener("mousedown", function (e) { e.preventDefault(); });
  $("sugg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) pickRunner(suggList[+b.dataset.i]); });
  $("b-find").addEventListener("blur", function () { setTimeout(function () { $("sugg").classList.remove("on"); }, 150); });
  ["b-race", "b-hno"].forEach(function (id) { $(id).addEventListener("input", function () {   // race + number typed by hand also fills the rest
    if (id === "b-race" && cardDist($("b-race").value)) $("b-dist").value = cardDist($("b-race").value);
    var rr = curRunners(), n = +$("b-hno").value; if (!rr || !n) return;
    var r = rr.find(function (x) { return x[0] === n; });
    if (r) { $("b-horse").value = r[1]; $("b-jockey").value = r[2]; $("b-trainer").value = r[3]; }
  }); });

  function resetForm(keepRace) {
    var keep = keepRace ? { date: $("b-date").value, centre: $("b-centre").value, race: $("b-race").value, dist: $("b-dist").value, kind: segVal("b-kind") } : null;
    $("betForm").reset(); setSeg("b-type", "Win"); $("b-taxrate").value = taxOn() ? state.taxRate : "";
    setDate(keep ? keep.date : defaultDay());
    // owner, 14 Dec 2026: the date and centre stay, but NOT the race (or its distance): "no one generally bets two horses in the same race"
    if (keep) { $("b-centre").value = keep.centre; }
    else {
      if (state.bets.length) $("b-centre").value = sorted(state.bets).slice(-1)[0].centre;
      var cs = RACEDAYS[$("b-date").value];   // on a race day, start with a centre that actually raced
      if (cs && cs.length && cs.indexOf($("b-centre").value) < 0) $("b-centre").value = cs[0];
    }
    setSeg("b-kind", keep ? keep.kind : "placed");
    editingId = null; $("formTitle").textContent = "Add a bet"; $("formLabel").textContent = "New bet";
    $("cancelEdit").style.display = "none"; $("saveAnother").style.display = ""; applyKind(); updateCardInfo();
  }
  function saveForm(another) {
    var f = $("betForm"); if (!f.reportValidity()) { struggle("save"); return; }
    var b = formBet(), plan = b.result === "plan";
    if ((!plan || b.odds) && isNaN(betOdds(b))) { $("b-odds").focus(); toast("Please check the odds"); struggle("odds"); return; }
    if (editingId) {
      var old = state.bets.find(function (x) { return x.id === editingId; });
      if (old.date !== b.date) b.seq = nextSeq(b.date, old.id);   // moved to another day: goes to the end of that day
      Object.assign(old, b); toast(plan ? "MyBetPlan updated" : "Bet updated");
    } else {
      b.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); b.created = Date.now();
      b.seq = nextSeq(b.date);                                      // a new bet goes to the end of its day
      state.bets.push(b); toast((plan ? "Saved to MyBetPlan: " : "Bet saved: ") + b.horse);
    }
    save(); fillLists(); renderAll();
    if (another) { resetForm(true); $("b-find").focus(); } else { resetForm(); show("summary"); }   // straight to "Find your horse or jockey"
  }
  $("betForm").addEventListener("submit", function (e) { e.preventDefault(); saveForm(false); });
  // the browser itself stops "Save bet" when a required box is empty (no submit happens), so count that tap here
  $("saveBtn").addEventListener("click", function () { if (!$("betForm").checkValidity()) struggle("save"); });
  $("saveAnother").addEventListener("click", function () { saveForm(true); });
  $("cancelEdit").addEventListener("click", function () { resetForm(); show("bets"); });

  function editBet(id, focusResult, placing) {
    var b = state.bets.find(function (x) { return x.id === id; }); if (!b) return;
    show("add"); editingId = id;
    setSeg("b-kind", b.result === "plan" && !placing ? "plan" : "placed");
    setDate(b.date); $("b-centre").value = b.centre; $("b-race").value = b.race; $("b-hno").value = b.hno; $("b-horse").value = b.horse;
    $("b-jockey").value = b.jockey; $("b-trainer").value = b.trainer; $("b-dist").value = b.dist || ""; setSeg("b-type", b.type); $("b-stake").value = b.stake; $("b-odds").value = b.odds;
    $("b-taxrate").value = taxOn() ? state.taxRate : ""; $("b-result").value = b.result === "plan" ? "pending" : b.result; $("b-notes").value = b.notes;
    $("formTitle").textContent = placing ? "Confirm the bet you placed" : focusResult ? "Enter the result" : (b.result === "plan" ? "Change this MyBetPlan" : "Change this bet");
    $("formLabel").textContent = b.horse + " · " + b.centre + " R" + b.race;
    $("cancelEdit").style.display = ""; $("saveAnother").style.display = "none"; applyKind(); updateCardInfo();
    if (placing) { $("saveBtn").textContent = "Save: I placed this bet"; $("kindHint").innerHTML = "Check the <b>amount</b> and the <b>odds</b>, then save."; (+b.stake ? $("b-odds") : $("b-stake")).focus(); }
    if (focusResult) $("b-result").focus();
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button"); if (!t) return;
    if (t.dataset.edit) editBet(t.dataset.edit);
    if (t.dataset.res) editBet(t.dataset.res, true);
    if (t.dataset.placed) editBet(t.dataset.placed, false, true);
    if (t.dataset.up) moveBet(t.dataset.up, -1);
    if (t.dataset.down) moveBet(t.dataset.down, 1);
    if (t.dataset.del) {
      var b = state.bets.find(function (x) { return x.id === t.dataset.del; }), label = t.dataset.label || "Delete";
      if (b && t.textContent !== "Sure?") { t.textContent = "Sure?"; t.style.color = "var(--lose-fg)"; setTimeout(function () { t.textContent = label; t.style.color = ""; }, 3000); return; }
      state.bets = state.bets.filter(function (x) { return x.id !== t.dataset.del; }); save(); renderAll();
      toast(b && b.result === "plan" ? "Removed from MyBetPlan" : "Bet deleted");
    }
  });

  function fillLists() {
    var sets = { horse: {}, jockey: {}, trainer: {}, centre: {} };
    state.bets.forEach(function (b) { ["horse", "jockey", "trainer", "centre"].forEach(function (k) { if (b[k]) sets[k][b[k]] = 1; }); });
    ["horse"].forEach(function (k) { $("dl-" + k).innerHTML = Object.keys(sets[k]).sort().map(function (v) { return "<option value='" + esc(v) + "'>"; }).join(""); });
    var fc = $("fc"), cur = fc.value;
    fc.innerHTML = "<option value=''>All</option>" + Object.keys(sets.centre).sort().map(function (v) { return "<option>" + esc(v) + "</option>"; }).join(""); fc.value = cur;
  }

  /* ---------- Tabs ---------- */
  /* ---------- "Before you start" agreement (owner, 14 Dec 2026) ----------
     Needed before the tool is USED: any tab other than "Why this tool?", sample bets, adding a bet. Remembered on this
     device only (version + time). The site gets an anonymous count, nothing about the person (not from the preview). */
  var AGREE_KEY = "pg-ledger-agree", LEDGER_AGREE_V = "2026-12-14", agreeThen = null;
  function agreed() { try { var a = JSON.parse(localStorage.getItem(AGREE_KEY)); return !!a && a.v === LEDGER_AGREE_V; } catch (e) { return false; } }
  function askAgree(then) {
    agreeThen = then;
    var d = document.getElementById("lt-disclaimer"); if (d) $("agreeDisc").innerHTML = d.innerHTML;
    $("agreeForm").reset(); $("agreeBack").hidden = false; document.body.style.overflow = "hidden";
    $("agreeForm").querySelector("input").focus();
  }
  function agreeClose() { $("agreeBack").hidden = true; document.body.style.overflow = ""; }
  $("agreeForm").addEventListener("submit", function (e) {
    e.preventDefault();
    try { localStorage.setItem(AGREE_KEY, JSON.stringify({ v: LEDGER_AGREE_V, t: new Date().toISOString() })); } catch (err) {}
    if (/^(www\.)?prakashgosavi\.com$/i.test(location.hostname) && !document.querySelector('meta[name="pg-preview"]')) {
      try { navigator.sendBeacon("https://api.prakashgosavi.com/api/hit?e=ledger-agree.yes"); } catch (err) {}   // a count only
    }
    agreeClose(); var go = agreeThen; agreeThen = null; if (go) go();
  });
  /* OWNER'S RULE (15 Dec 2026): right after signing, the visitor goes to Settings to set the starting capital FIRST, then
     on to the tab they had tapped. If they had tapped Settings itself, they go on to "+ Add a Bet". EVERY route, sample
     bets included ("demo": the samples then load with the capital just saved). Leaving Settings by another tab drops it. */
  var afterCap = null, demoKeepCap = false;
  function capFirst(next) {
    // not a customer yet: no capital to set; just look at the tab (Summary, Your Bets, What Works stay open to all)
    if (!unlocked() && next !== "demo") { if (next === "settings" || next === "add" || next === "why") show("why"); else show(next); return; }
    afterCap = next === "settings" || next === "why" ? "add" : next;
    var b = document.querySelector('nav.tabs button[data-v="' + afterCap + '"]');
    $("capNext").textContent = afterCap === "demo" ? "the 60 sample bets" : b ? b.innerText.replace(/\s+/g, " ").trim() : "+ Add a Bet";   // the label as shown ("Your Bets" on phones)
    show("settings");
    $("capFirst").hidden = false;
    setTimeout(function () {
      var p = $("capForm").closest(".panel"), menu = document.querySelector("nav.main") || document.querySelector(".lt-bar"), tabs = document.querySelector(".ledger nav.tabs");
      var bars = (menu && /sticky|fixed/.test(getComputedStyle(menu).position) ? menu.offsetHeight : 0) + (tabs ? tabs.offsetHeight : 0);
      window.scrollTo(0, Math.max(0, p.getBoundingClientRect().top + window.scrollY - bars - 10));
      $("s-cap").focus({ preventScroll: true }); $("s-cap").select();
    }, 160);   // after toContent() has finished its own scrolling
  }
  function agreeNotNow() { agreeThen = null; agreeClose(); show("why"); }
  $("agreeLater").addEventListener("click", agreeNotNow);
  $("agreeX").addEventListener("click", agreeNotNow);   // the × in the corner does the same (owner, 14 Dec 2026)
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("agreeBack").hidden) agreeNotNow(); });

  /* ---------- CUSTOMER CODE (owner's decisions, 19 Dec 2026) ----------
     Free for life for anyone who is or ever was a customer. Recording needs the code: "+ Add a Bet" and Settings.
     Everyone may still read "Why", take the tour and try the sample bets (the shop window). The code is checked ONCE;
     this device then remembers "unlocked" for good and never checks again. Only the code is sent, nothing else.
     Order for a newcomer: code -> "Before you start" agreement -> starting capital -> the tab they tapped. */
  var UNLOCK_KEY = "pg-ledger-unlock", codeThen = null;
  function unlocked() { try { return !!localStorage.getItem(UNLOCK_KEY); } catch (e) { return false; } }
  function needsCode(v) { return (v === "add" || (v === "settings" && afterCap !== "demo")) && !unlocked(); }
  function askCode(then) {
    codeThen = then; $("codeErr").textContent = ""; $("codeIn").value = "";
    $("codeBack").hidden = false; document.body.style.overflow = "hidden"; $("codeIn").focus();
  }
  function codeClose() { $("codeBack").hidden = true; document.body.style.overflow = ""; codeThen = null; }
  $("codeForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var code = $("codeIn").value.trim(), btn = $("codeGo");
    if (code.replace(/[^A-Za-z0-9]/g, "").length < 6) { $("codeErr").textContent = "Please type your customer code."; $("codeIn").focus(); return; }
    btn.disabled = true; btn.textContent = "Checking…"; $("codeErr").textContent = "";
    fetch(API + "ledger-unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok) {
          try { localStorage.setItem(UNLOCK_KEY, "1"); } catch (err) {}
          var go = codeThen; codeClose(); toast("Unlocked on this device. Free for life."); if (go) go();
        } else {
          $("codeErr").textContent = d && d.used ? "This code has already been used. Tap “Ask for your code” for a new one."
                                                 : "That code isn’t right. Please check it, or tap “Ask for your code”.";
          $("codeIn").focus(); $("codeIn").select();
        }
      })
      .catch(function () { $("codeErr").textContent = "The code couldn’t be checked. Please check your internet connection and try again."; })
      .then(function () { btn.disabled = false; btn.textContent = "Unlock"; });
  });
  $("codeLater").addEventListener("click", codeClose);
  $("codeX").addEventListener("click", codeClose);
  $("codeBack").addEventListener("click", function (e) { if (e.target === this) codeClose(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("codeBack").hidden) codeClose(); });

  function show(v, first) {
    if (needsCode(v)) { askCode(function () { show(v); }); return; }   // customers only: the code comes first
    if (v !== "why" && !agreed()) { askAgree(function () { capFirst(v); }); return; }   // the agreement comes first, then Settings
    if (v !== "settings" && afterCap) { afterCap = null; $("capFirst").hidden = true; }
    document.querySelectorAll("nav.tabs button").forEach(function (b) { b.classList.toggle("on", b.dataset.v === v); });
    document.querySelectorAll("section.view").forEach(function (s) { s.classList.toggle("on", s.id === "v-" + v); });
    document.body.className = document.body.className.replace(/\bv-\w+/g, "").trim() + " v-" + v;
    if (v === "summary") renderSummary();
    if (v === "add" && !editingId) resetForm();
    if (first) window.scrollTo(0, 0); else toContent();
    sideTour();   // the "Take the quick tour" button above the wall depends on the tab
    resetBar();   // so does the "Made a mistake?" reset strip
  }
  /* Opening a tab (or "Start now" in the tour) scrolls so the tool's tab bar sits just under the site menu, with the
     chosen page right below it. Scrolling to the very top hid it: on phones the masthead and the green header fill the
     whole first screen, so it looked as if nothing had happened (owner, 14 Dec 2026). Only the first visit opens at the top. */
  function toContent() {
    function go() {
      var lay = document.querySelector(".ledger .layout"), menu = document.querySelector("nav.main") || document.querySelector(".lt-bar"), tabs = document.querySelector(".ledger nav.tabs");
      if (!lay) return;
      var pinned = menu && /sticky|fixed/.test(getComputedStyle(menu).position);
      var bars = (pinned ? menu.offsetHeight : 0) + (tabs ? tabs.offsetHeight : 0);
      window.scrollTo(0, Math.max(0, lay.getBoundingClientRect().top + window.scrollY - bars));
    }
    go(); setTimeout(go, 80);   // twice: the site's menu changes height once the page has scrolled
  }
  document.querySelector("nav.tabs").addEventListener("click", function (e) { var t = e.target.closest("button"); if (t) e = { target: t }; if (e.target.dataset.v) { if (e.target.dataset.v === "add") editingId = null; show(e.target.dataset.v); } });
  $("groupBtns").addEventListener("click", function (e) { if (e.target.dataset.g) { curGroup = e.target.dataset.g; this.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === e.target); }); renderAnalysis(); } });
  document.querySelector(".why-cta").addEventListener("click", function (e) {
    var g = e.target.dataset.go; if (!g) return;
    if (g === "add") { editingId = null; show("add"); }
    if (g === "demo") $("loadDemo").click();
  });
  ["q", "fc", "fr", "ffrom", "fto"].forEach(function (id) { $(id).addEventListener("input", renderBets); });
  window.addEventListener("resize", function () { if ($("v-summary").classList.contains("on")) drawChart(bankSeries().pts, +state.capital || 0); });

  /* ---------- Settings ---------- */
  function renderSettings() { $("s-cap").value = state.capital; $("s-capdate").value = state.capDate; }
  $("capForm").addEventListener("submit", function (e) { e.preventDefault(); state.capital = +$("s-cap").value || 0; state.capSet = true; state.capDate = $("s-capdate").value || today(); save(); renderAll(); toast("Settings saved");
    if (afterCap) { var next = afterCap; afterCap = null; $("capFirst").hidden = true;
      if (next === "demo") { demoKeepCap = true; $("loadDemo").click(); return; }
      if (next === "add") editingId = null; show(next); }   // on to the tab they had tapped
  });

  function download(name, text, type) { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name; a.click(); }
  $("exportCsv").addEventListener("click", function () {
    var cols = ["date", "centre", "race", "dist", "hno", "horse", "jockey", "trainer", "seq", "type", "stake", "odds", "oddsFmt", "result", "notes"];
    var lines = [cols.concat(["tax_level_pct", "tax", "profit_loss"]).join(",")];
    sorted(state.bets).forEach(function (b) { var c = calc(b); lines.push(cols.map(function (k) { return '"' + String(b[k] == null ? "" : b[k]).replace(/"/g, '""') + '"'; }).concat([state.taxRate, Math.round(c.tax), c.settled ? Math.round(c.pl) : ""]).join(",")); });
    download("punters-ledger-" + today() + ".csv", "﻿" + lines.join("\r\n"), "text/csv");
  });
  $("exportJson").addEventListener("click", function () {
    var name = "punters-ledger-backup-" + today() + ".json";
    download(name, JSON.stringify(state, null, 1), "application/json");
    toast("Backup saved as " + name + ". Look in your Downloads folder.");
  });
  $("importJson").addEventListener("change", function () {
    var file = this.files[0]; if (!file) return;
    file.text().then(function (t) { var s = JSON.parse(t); if (!s.bets) throw 0; state = s; save(); fillLists(); renderAll(); toast("Backup restored: " + s.bets.length + " bets"); })
      .catch(function () { toast("That file isn’t a Bet Book backup"); });
  });
  /* ---------- RESET last / all entries (owner, 14 Dec 2026) ----------
     A prominent strip on Summary, Add a Bet and Your Bets, because newcomers make mistakes. Each asks first in the
     tool's own pop-up. "Last entry" = the bet or MyBetPlan saved most recently. */
  var resetDo = null;
  function lastEntry() { return state.bets.reduce(function (m, b) { return !m || (+b.created || 0) >= (+m.created || 0) ? b : m; }, null); }
  function resetAsk(title, msg, yes, then) {
    $("resetTitle").textContent = title; $("resetMsg").innerHTML = msg; $("resetYes").textContent = yes;
    resetDo = then; $("resetBack").hidden = false; $("resetNo").focus();
  }
  function resetClose() { $("resetBack").hidden = true; resetDo = null; }
  function resetBar() {
    var v = (document.querySelector("section.view.on") || { id: "" }).id;
    $("resetBar").hidden = !state.bets.length || ["v-summary", "v-add", "v-bets"].indexOf(v) < 0;
  }
  $("resetLast").addEventListener("click", function () {
    var b = lastEntry(); if (!b) return;
    resetAsk("Reset last entry?", "Delete your last entry: <b>" + esc(b.horse || "(no horse name)") + "</b>, " + esc(b.centre) + " R" + esc(b.race) + ", " + fmtDate(b.date) +
      (b.result === "plan" ? " (MyBetPlan)" : "") + "?", "Yes, delete it", function () {
      state.bets = state.bets.filter(function (x) { return x !== b; }); save(); fillLists(); renderAll(); toast("Last entry deleted");
    });
  });
  $("resetAll").addEventListener("click", function () {
    var n = state.bets.length; if (!n) return;
    resetAsk("Reset ALL entries?", "Delete <b>all " + n + " entr" + (n === 1 ? "y" : "ies") + "</b> on this phone? <b>This cannot be undone.</b>", "Yes, delete all", function () {
      state.bets = []; save(); fillLists(); renderAll(); toast("All entries deleted");
    });
  });
  $("resetYes").addEventListener("click", function () { var go = resetDo; resetClose(); if (go) go(); });
  $("resetNo").addEventListener("click", resetClose);
  $("resetBack").addEventListener("click", function (e) { if (e.target === this) resetClose(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("resetBack").hidden) resetClose(); });

  $("wipe").addEventListener("click", function () {
    if (this.textContent !== "Tap again to delete everything") { var me = this; me.textContent = "Tap again to delete everything"; setTimeout(function () { me.textContent = "Delete all bets"; }, 4000); return; }
    state.bets = []; save(); fillLists(); renderAll(); this.textContent = "Delete all bets"; toast("All bets deleted");
  });

  /* ---------- Sample data (design only; invented names) ---------- */
  $("loadDemo").addEventListener("click", function () {
    if (!agreed()) { askAgree(function () { capFirst("demo"); }); return; }   // the agreement comes first, then Settings
    var horses = ["SILVER ARROW", "MONSOON KING", "DESERT ROSE", "GOLDEN SPUR", "RIVER DANCE", "NIGHT FURY", "STAR GAZER", "BLUE MIST", "ROYAL FLUSH", "IRON WILL", "SEA BREEZE", "MIDNIGHT SUN", "WILD CARD", "QUICK SILVER", "MAGIC TOUCH"];
    var jockeys = ["Jockey A", "Jockey B", "Jockey C", "Jockey D", "Jockey E"], trainers = ["Trainer P", "Trainer Q", "Trainer R", "Trainer S"];
    var odds = ["4/6", "evens", "6/4", "7/4", "2", "5/2", "3", "7/2", "4", "5", "6", "8", "10", "12", "20"];
    /* seed 258 + fair odds: a MODEST +3.6% before tax (owner's rule: never show easy money). Since 14 Dec 2026 no tax is
       added by default, so the old seed 194 (+12.8%) looked too good. Any tax above 3.6% turns these bets into a loss. */
    var seed = 258; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    function pick(a) { return a[Math.floor(rnd() * a.length)]; }
    var d = new Date(); d.setDate(d.getDate() - 70); var bets = [];
    var trips = [1200, 1400, 1000, 1600, 1100, 2000, 1200, 1800, 1400, 2400];   // fixed pattern: keeps the random sequence (and the +12.8%) unchanged
    for (var i = 0; i < 60; i++) {
      if (i % 4 === 0) d.setDate(d.getDate() + 3 + Math.floor(rnd() * 3));
      var o = pick(odds), p = 1 / (1 + parseOdds(o)), r = rnd();
      var res = r < p ? "won" : "lost"; if (rnd() < 0.04) res = "wd"; if (rnd() < 0.02) res = "dh2"; if (i >= 57) res = "pending";
      var iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      bets.push({ id: "demo" + i, created: i, date: iso, centre: i < 20 ? "Pune" : "Mumbai", race: 1 + Math.floor(rnd() * 8), hno: 1 + Math.floor(rnd() * 12), horse: pick(horses), jockey: pick(jockeys), trainer: pick(trainers), dist: trips[(i * 7) % trips.length],
        type: rnd() < 0.85 ? "Win" : "Place", stake: pick([500, 1000, 1000, 2000, 2500, 5000]), odds: o, oddsFmt: "frac", result: res, notes: "" });
    }
    if (!demoKeepCap) state.capital = 100000; demoKeepCap = false;   // keep the capital the visitor has just saved
    state.bets = bets; state.capDate = bets[0].date; save(); fillLists(); renderAll(); renderSettings(); show("summary"); toast("60 made-up sample bets loaded");
  });

  /* ---------- Welcome box for first-time / empty book ---------- */
  document.addEventListener("click", function (e) {
    if (!e.target.closest("[data-clear-sample]")) return;
    state.bets = state.bets.filter(function (b) { return String(b.id).indexOf("demo") !== 0; });
    save(); fillLists(); renderAll(); show("summary"); toast("Sample bets deleted");
  });
  function renderWelcome() {
    document.body.classList.toggle("sample", state.bets.some(function (b) { return String(b.id).indexOf("demo") === 0; }));
    var has = state.bets.length > 0; $("welcome").style.display = has ? "none" : "block"; $("hasBets").style.display = has ? "block" : "none"; if (has && $("v-summary").classList.contains("on")) drawChart(bankSeries().pts, +state.capital || 0); }
  $("w-demo").addEventListener("click", function () { $("loadDemo").click(); });
  $("w-add").addEventListener("click", function () { show("add"); });

  /* ---------- "Thank us / Suggest" pop-up and the messages wall ----------
     Messages go to api.prakashgosavi.com/api/ (Cloudflare Worker; its own address since 14 Dec 2026, because the
     website itself is served straight from GitHub Pages). OWNER'S RULE: nothing shows on the wall until
     the owner or the team approves it. The sender sees their own waiting message (kept in this browser only). */
  var API = "https://api.prakashgosavi.com/api/", OWN_KEY = "pg-ledger-own-msgs", wallSeen = {}, wallDown = false;
  function ownList() { try { return JSON.parse(localStorage.getItem(OWN_KEY)) || []; } catch (e) { return []; } }
  function wallLoad() {
    return fetch(API + "msgs", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (list) {
      wallDown = !Array.isArray(list); if (wallDown) list = [];
      var ids = {}; list.forEach(function (m) { ids[m.id] = 1; });
      var own = ownList().filter(function (m) { return !ids[m.id] && Date.now() - m.t < 7 * 864e5; });   // approved ones drop out of "own"
      localStorage.setItem(OWN_KEY, JSON.stringify(own));
      return own.map(function (m) { return Object.assign({ pending: true }, m); }).concat(list).sort(function (a, b) { return b.t - a.t; });
    });
  }
  function wallSend(m) {
    return fetch(API + "msg", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: m.name, msg: m.msg, hp: $("fbHp").value }) })
      .catch(function () { throw new Error("Sorry, the message could not be sent. Please check your internet and try again."); })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok || !j.ok) throw new Error(j.error || "Sorry, the message could not be sent. Please try again.");
          if (j.id) { var own = ownList(); own.unshift({ id: j.id, name: m.name || "Anonymous", msg: m.msg, t: m.t }); localStorage.setItem(OWN_KEY, JSON.stringify(own.slice(0, 20))); }
        });
      });
  }
  function ago(t) {
    var s = Math.max(0, (Date.now() - t) / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (s < 50) return "just now";
    if (m < 60) return m + (m === 1 ? " minute ago" : " minutes ago");
    if (h < 24) return h + (h === 1 ? " hour ago" : " hours ago");
    if (d === 1) return "yesterday";
    if (d < 30) return d + " days ago";
    return fmtDate(new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 10));
  }
  function renderWall() {
    wallLoad().then(function (list) {
      var ol = $("wallList");
      if (!list.length) { ol.innerHTML = "<li class='none'>" + (wallDown ? "Messages can’t be loaded just now. Please try again later." : "No messages yet. Be the first to say something!") + "</li>"; return; }
      ol.innerHTML = list.map(function (m) {
        var id = m.id + "|" + (m.pending ? "p" : "a"), isNew = Object.keys(wallSeen).length && !wallSeen[id]; wallSeen[id] = 1;
        return "<li class='" + (isNew ? "new" : "") + (m.pending ? " pend" : "") + "'><div class='who2'>" + esc(m.name || "Anonymous") + " said:</div><div class='msg'>" + esc(m.msg) + "</div><time datetime='" + new Date(m.t).toISOString() + "'>" + ago(m.t) + "</time>" +
          (m.pending ? "<div class='pendnote'>Waiting for approval · only you can see this</div>" : "") + "</li>";
      }).join("");
      if (!Object.keys(wallSeen).length) wallSeen["_"] = 1;
    });
  }
  setInterval(renderWall, 30000);   // keeps "2 minutes ago" fresh (and, once live, brings in new messages)

  /* The wall scrolls itself (owner, 14 Dec 2026): a short box (2-3 messages on phones) whose messages drift slowly up when
     there are more than fit; at the end it pauses, goes back to the newest and starts again. A touch, a mouse over it or
     a scroll by hand pauses it; it carries on a few seconds later. Off for people who ask their phone for less motion. */
  (function () {
    var ol = $("wallList"), holdUntil = Date.now() + 4000, pos = 0, resetting = false;
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    function hold(ms) { holdUntil = Math.max(holdUntil, Date.now() + ms); }
    ["touchstart", "mouseenter", "wheel", "focusin"].forEach(function (ev) { ol.addEventListener(ev, function () { hold(5000); pos = ol.scrollTop; }, { passive: true }); });
    ol.addEventListener("mouseleave", function () { hold(1500); });
    ol.addEventListener("touchend", function () { hold(4000); pos = ol.scrollTop; }, { passive: true });
    setInterval(function () {
      var max = ol.scrollHeight - ol.clientHeight;
      if (resetting || max <= 2 || !ol.offsetParent || Date.now() < holdUntil) return;   // nothing to scroll, hidden, or paused
      if (Math.abs(ol.scrollTop - pos) > 3) pos = ol.scrollTop;            // the list was redrawn or moved by hand
      if (pos >= max - 1) {                                                // at the end: pause, back to the newest, pause
        resetting = true;
        setTimeout(function () { ol.scrollTo({ top: 0, behavior: "smooth" }); pos = 0; hold(3500); resetting = false; }, 2500);
        return;
      }
      pos = Math.min(max, pos + 0.6); ol.scrollTop = pos;                   // about 36 pixels a second
    }, 16);
  })();

  /* ---------- "Take a tour": picture-by-picture guide. Pictures are made by Builder\make_tour.py ---------- */
  var TOUR = [
    ["welcome", "Welcome to <span class='tour-brand'>The Punter’s Ledger™</span> Tool", "A tool, free for our customers, to record every bet you make, and see honestly what is making you money and what isn’t. This short tour shows you how to use it. Tap <b>Next</b>."],
    ["samples", "First, just try it", "Not ready to type your own bets yet? Tap the gold button to fill the tool with <b>60 made-up sample bets</b>, and look around. You can delete them any time."],
    // owner, 14 Dec 2026: the starting capital must be set FIRST; everything is measured against it
    ["capital", "Step 1: First, set your starting capital", "Go to <b>Settings</b> and type the amount you have set aside for betting, <b>real or imaginary</b>, and the date you start, then tap <b>Save settings</b>. Your bankroll, your return and the chart are all measured against it. If you skip this, the tool assumes <b>Rs 1,00,000</b>."],
    ["date", "Step 2: Tap “+ Add a Bet”, then the Date", "The calendar opens. <b>Only days with real racing in India are highlighted</b>, with the centres under the date (MUM = Mumbai, HYD = Hyderabad, and so on). Tap your race day."],
    ["find", "Step 3: Type the first 3 letters of the horse or jockey", "In the green box, type the start of the <b>horse’s name</b> or the <b>jockey’s name</b>. That day’s runners appear in a list. Tap the right one."],
    ["filled", "Step 4: Everything fills in by itself", "The <b>race number, horse number, horse, jockey, trainer and distance</b> are filled in for you, straight from the race card. Nothing to look up."],
    ["amount", "Step 5: Fill up Amount and odds, then Save", "Type how much you bet, and the odds <b>as you hear them</b>: <b>6</b> means 6 to 1, <b>1.3</b> means 1.3 to 1, and 5/2 or evens work too. The box below shows what you get back if it wins. Then tap <b>Save bet</b>."],
    ["result", "Step 6: After the race, enter the result", "Your bet waits under <b>“Waiting for result”</b> on Your Summary. Tap <b>Result</b> and choose Won, Lost, Dead-heat or Withdrawn."],
    // owner, 14 Dec 2026: newcomers make mistakes, so undoing them is shown in the tour
    ["reset", "Made a mistake? Reset it", "Everyone makes mistakes at first. On <b>Your Summary</b>, <b>+ Add a Bet</b> and <b>Your Bets</b>, tap <b>“Reset last entry”</b> to delete the bet you saved last, or <b>“Reset all entries”</b> to start afresh. The tool always asks you first."],
    ["plan", "Planning in the morning? Use MyBetPlan", "At the top of <b>“+ Add a Bet”</b>, tap <b>“MyBetPlan”</b>. The odds can be left empty. Plans are <b>not counted</b> anywhere. At the races, tap <b>“I placed it”</b> on Your Summary and fill in the amount and odds, or tap <b>“Didn’t bet”</b> to remove it."],
    ["order", "Keep your bets in the right order", "Your bankroll moves bet by bet, so the order matters. In <b>All Your Bets</b>, each day’s bets are listed in the order you placed them. Use <b>▲ ▼</b> to move a bet earlier or later in its day."],
    ["summary", "Your Summary: the honest truth", "Your bankroll, profit or loss, strike rate, average winning odds, longest losing run, and a chart of your bankroll after every bet. All worked out for you."],
    ["tax", "Check your bankroll’s performance at different tax levels", "<b>The tool adds no tax as default for a reason</b>, because this game is extremely difficult to beat because of the taxes. So when you are trying to improve your game, this tool helps you to check your performance through different levels of tax (just as a fun exercise) and know at what level of tax you stand a realistic chance to beat this game over the long term. On Your Summary, this table shows how your bankroll would have done at different imaginary levels of tax. You can also pick one imaginary tax level at the top of Your Summary, and every figure will be worked out at that level."],   // owner's wording, 19 Dec 2026 (last sentence added on his OK)
    ["works", "What works for you?", "This is the <b>MOST interesting and insightful feature</b> of this ledger: it tells you what you may need to pay attention to if you want to raise your game. Your bets grouped by centre, jockey, trainer, distance, odds, month and stake size. Some punters read sprints well but not staying races, or the other way round. See your <b>strengths</b>, and the habits that are <b>costing you money</b>."],
    ["backup", "Save a backup of your bets", "Your bets live <b>only on this phone, in this browser</b>. Now and then, go to <b>Settings</b> and tap <b>Download backup</b>. Your phone saves a small file in its <b>Downloads</b> folder. Keep it safe: email it to yourself, or save it to Google Drive."],
    ["restore", "New phone? Bring your bets with you", "Open this page on the new phone, go to <b>Settings</b>, tap <b>Restore backup</b> and choose your backup file. All your bets come back, exactly as they were."],
    ["feedback", "Thank us, or suggest an improvement", "Tap the gold <b>“Thank us / Suggest”</b> button at the bottom of the screen. Use any made-up name, or none at all. Only your message is sent; <b>your bets never are</b>."],
    // owner, 14 Dec 2026: the Help button MUST be shown as a feature in the tour; last, so it is fresh when they start
    ["help", "Stuck? Tap Help anytime", "The round gold <b>“? Help”</b> button at the bottom right of every page opens this tour <b>at the step you are on</b>. If the tool sees you having trouble, for example with the odds, the Help button <b>lights up</b> to offer help. Now tap <b>Start now</b> and add your first bet."]
  ];
  // 14 Dec 2026: light WebP pictures (~35 KB) framed on the part that matters, so the text is big and they load fast
  var tourAt = 0, tourReturn = null, TOUR_V = "16";
  function tourPic(k) { return "tour/" + TOUR[k][0] + ".webp?v=" + TOUR_V; }
  function tourShow(i) {
    tourAt = Math.max(0, Math.min(TOUR.length - 1, i));
    var t = TOUR[tourAt];
    var plain = t[1].replace(/<[^>]+>/g, "");
    $("tourImg").src = tourPic(tourAt); $("tourImg").alt = plain;
    $("tourStep").textContent = "Tour · " + (tourAt + 1) + " of " + TOUR.length;
    $("tourTitle").innerHTML = t[1]; $("tourBody").innerHTML = t[2];   // titles may hold a coloured span (slide 1)
    document.querySelector(".ledger .tour-text").scrollTop = 0;   // each explanation starts at its top
    $("tourPrev").disabled = tourAt === 0;
    $("tourNext").innerHTML = tourAt === TOUR.length - 1 ? "Start now &#8250;" : "Next &#8250;";
    $("tourDots").innerHTML = TOUR.map(function (x, k) { return "<button type='button' data-k='" + k + "' class='" + (k === tourAt ? "on" : "") + "' aria-label='Picture " + (k + 1) + "'></button>"; }).join("");
    [1, 2].forEach(function (d) { if (TOUR[tourAt + d]) new Image().src = tourPic(tourAt + d); });   // load the next two pictures early
  }
  function tourOpen(startKey) {
    tourReturn = document.activeElement;
    try { localStorage.setItem("pg-tour-taken", "1"); } catch (e) {}   // the card and the side button never come back after this
    tourTaken = true; nudgeHide();
    var k = 0; TOUR.forEach(function (t, n) { if (t[0] === startKey) k = n; });
    $("tourBack").hidden = false; document.body.style.overflow = "hidden"; tourShow(k); $("tourNext").focus();
  }
  /* The "Take the quick tour" card (owner, 14 Dec 2026). The tour is NOT offered at the top, so visitors read
     "Why this tool?" first. The card slides up once they are halfway through the write-up: once per visit, never
     after the tour has been taken, and it goes away by itself when the "Start today" buttons come into view. */
  /* Second chance (owner, 14 Dec 2026): until the tour is taken, a "Take the quick tour" button sits above
     "What punters are saying" (right-hand column on wide screens; under each tab's content on phones). On "Why this
     tool?" it waits until the slide-in card has had its turn, so it does not pull people away from reading. */
  var tourTaken = false, nudged = false;
  // for testing as a new visitor: open the page with ?newvisitor at the end and this phone forgets the tour was taken
  // AND the signed "Before you start" agreement (owner, 15 Dec 2026). Bets and settings are kept.
  try { if (/[?&]newvisitor\b/.test(location.search)) { localStorage.removeItem("pg-tour-taken"); sessionStorage.removeItem("pg-tour-nudged"); localStorage.removeItem(AGREE_KEY); localStorage.removeItem(UNLOCK_KEY); } } catch (e) {}
  try { tourTaken = localStorage.getItem("pg-tour-taken") === "1"; nudged = sessionStorage.getItem("pg-tour-nudged") === "1"; } catch (e) {}
  function sideTour() {
    var onWhy = !!document.querySelector("#v-why.on");
    // never on "Why this tool?" (owner, 14 Dec 2026): there the write-up ends with its own white "Take the tour", which
    // on phones sits right above this button, so both showed at once
    $("tourSide").hidden = tourTaken || onWhy;
  }
  function nudgeHide() { $("tourNudge").hidden = true; document.body.classList.remove("nudge-on"); sideTour(); }
  function nudgeCheck() {
    var art = document.querySelector("#v-why.on .why"), cta = document.querySelector("#v-why.on .why-cta");
    if (!art) { nudgeHide(); return; }   // only on "Why this tool?"
    var r = art.getBoundingClientRect(), read = (window.innerHeight - r.top) / r.height;   // share of the write-up scrolled past
    var ctaSeen = cta && cta.getBoundingClientRect().top < window.innerHeight;
    if (!tourTaken && !nudged && read >= 0.5 && !ctaSeen) {
      nudged = true; try { sessionStorage.setItem("pg-tour-nudged", "1"); } catch (e) {}
      $("tourNudge").hidden = false; document.body.classList.add("nudge-on"); sideTour();   // nudge-on: Help button steps aside
    } else if (ctaSeen && !$("tourNudge").hidden) nudgeHide();     // the same button is right there at the end
  }
  sideTour();
  window.addEventListener("scroll", nudgeCheck, { passive: true });
  $("tourNudgeX").addEventListener("click", nudgeHide);
  document.querySelector("nav.tabs").addEventListener("click", function () { setTimeout(nudgeCheck, 0); });
  function tourClose() { $("tourBack").hidden = true; document.body.style.overflow = ""; if (tourReturn && tourReturn.focus) tourReturn.focus(); }

  /* ---------- "? Help" (owner, 14 Dec 2026) ----------
     The button opens the tour AT THE STEP for where the visitor is: on "+ Add a Bet" the box last used, elsewhere the
     tab's own slide. It also watches for struggling, all inside this browser (nothing is sent anywhere): 2 failed saves,
     2 unreadable odds or 2 "nothing found" searches make it glow with a short bubble. At most twice a visit; never while
     typing (only after a save, a finished odds box or a search). */
  var FIELD_STEP = { "dateBtn": "date", "b-centre": "date", "b-find": "find", "b-race": "filled", "b-hno": "filled", "b-horse": "filled",
    "b-jockey": "filled", "b-trainer": "filled", "b-dist": "filled", "b-stake": "amount", "b-odds": "amount", "b-taxrate": "amount",
    "b-type": "amount", "b-result": "result", "b-notes": "amount", "saveBtn": "amount" };
  var TAB_STEP = { why: "welcome", summary: "summary", bets: "order", analysis: "works", settings: "backup" };
  var lastStep = "date", glowStep = null, glows = 0, glowTimer = 0, trouble = { save: 0, odds: 0, find: 0 };
  $("betForm").addEventListener("focusin", function (e) {
    var el = e.target.closest("[id]"); while (el && !FIELD_STEP[el.id] && el !== this) el = el.parentElement.closest("[id]");
    if (el && FIELD_STEP[el.id]) lastStep = FIELD_STEP[el.id];
  });
  function helpStep() {
    if (glowStep) return glowStep;
    var v = (document.querySelector("section.view.on") || { id: "v-why" }).id.slice(2);
    if (v === "add") return segVal("b-kind") === "plan" && lastStep === "date" ? "plan" : lastStep;
    return TAB_STEP[v] || "welcome";
  }
  function helpCalm() { glowStep = null; clearTimeout(glowTimer); $("helpFab").classList.remove("glow"); $("helpBubble").hidden = true; }
  function helpOpen() { var k = helpStep(); helpCalm(); tourOpen(k); }
  $("helpFab").addEventListener("click", helpOpen);
  $("helpBubble").addEventListener("click", helpOpen);
  var TROUBLE = { save: ["Something missing? Tap Help to see how to add a bet", "date"],
                  odds: ["Stuck with the odds? Tap Help", "amount"],
                  find: ["Can’t find your horse? Tap Help", "find"] };
  function struggle(kind) {
    trouble[kind]++;
    if (trouble[kind] < 2 || glows >= 2 || glowStep) return;
    trouble[kind] = 0; glows++; glowStep = TROUBLE[kind][1];
    $("helpBubble").textContent = TROUBLE[kind][0]; $("helpBubble").hidden = false; $("helpFab").classList.add("glow");
    clearTimeout(glowTimer); glowTimer = setTimeout(helpCalm, 25000);   // goes quiet by itself after 25 seconds
  }
  // unreadable odds, counted once the odds box is finished with (not on every key)
  $("b-odds").addEventListener("change", function () { if (this.value.trim() && isNaN(parseOdds(this.value))) struggle("odds"); });
  // "nothing found" in the horse / jockey search, counted when the visitor leaves the box or tries again
  var findEmpty = false;
  $("b-find").addEventListener("blur", function () { if (findEmpty && this.value.trim().length >= 3) struggle("find"); findEmpty = false; });
  document.addEventListener("click", function (e) { var b = e.target.closest("[data-tour]"); if (b) tourOpen(b.dataset.tour); });
  $("tourClose").addEventListener("click", tourClose);
  $("tourPrev").addEventListener("click", function () { tourShow(tourAt - 1); });
  $("tourNext").addEventListener("click", function () { if (tourAt === TOUR.length - 1) { tourClose(); editingId = null; show("add"); } else tourShow(tourAt + 1); });
  $("tourDots").addEventListener("click", function (e) { if (e.target.dataset.k) tourShow(+e.target.dataset.k); });
  $("tourBack").addEventListener("click", function (e) { if (e.target === this) tourClose(); });
  document.addEventListener("keydown", function (e) {
    if ($("tourBack").hidden) return;
    if (e.key === "Escape") tourClose();
    if (e.key === "ArrowRight") tourShow(tourAt + 1);
    if (e.key === "ArrowLeft") tourShow(tourAt - 1);
  });
  // (14 Dec 2026, owner: the narrated video was dropped; the picture slideshow is the tour)

  var tourX = null;   // swipe left / right on phones
  $("tourBack").addEventListener("touchstart", function (e) { tourX = e.touches[0].clientX; }, { passive: true });
  $("tourBack").addEventListener("touchend", function (e) {
    if (tourX === null) return; var dx = e.changedTouches[0].clientX - tourX; tourX = null;
    if (Math.abs(dx) > 50) tourShow(tourAt + (dx < 0 ? 1 : -1));
  });

  var fbReturn = null;
  function fbOpen() {
    fbReturn = document.activeElement;
    $("fbForm").hidden = false; $("fbThanks").hidden = true; $("fbBack").hidden = false;
    document.body.style.overflow = "hidden"; setTimeout(function () { $("fbName").focus(); }, 50);
  }
  function fbClose() {
    $("fbBack").hidden = true; document.body.style.overflow = "";
    if (fbReturn && fbReturn.focus) fbReturn.focus();
  }
  document.addEventListener("click", function (e) { if (e.target.closest("[data-open-fb]")) fbOpen(); });
  $("fbClose").addEventListener("click", fbClose);
  $("fbCancel").addEventListener("click", fbClose);
  $("fbBack").addEventListener("click", function (e) { if (e.target === this) fbClose(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("fbBack").hidden) fbClose(); });
  $("fbMsg").addEventListener("input", function () { $("fbCount").textContent = this.value.length + " / 500"; });
  $("fbSend").addEventListener("click", function () {
    var msg = $("fbMsg").value.trim(), name = $("fbName").value.trim().replace(/\s+/g, " ");
    if (msg.length < 3) { $("fbMsg").focus(); toast("Please type your message first"); return; }
    var btn = this; btn.disabled = true; btn.textContent = "Sending…";
    wallSend({ name: name, msg: msg, t: Date.now() }).then(function () {
      $("fbForm").hidden = true; $("fbThanks").hidden = false;
      $("fbName").value = ""; $("fbMsg").value = ""; $("fbCount").textContent = "0 / 500";
      renderWall();
      setTimeout(function () { btn.disabled = false; btn.textContent = "Send"; fbClose(); }, 2600);
    }).catch(function (err) { btn.disabled = false; btn.textContent = "Send"; toast(err.message); });
  });


  /* Keep the tool's tabs just under the site's sticky menu (the menu changes height when the page scrolls) */
  (function () {
    var menu = document.querySelector("nav.main") || document.querySelector(".lt-bar"), tabs = document.querySelector(".ledger nav.tabs");   // .lt-bar: standalone page
    function setH() {   // the menu counts only while it is pinned (on the Ledger page phones let it scroll away)
      var pinned = menu && /sticky|fixed/.test(getComputedStyle(menu).position);
      document.documentElement.style.setProperty("--navh", (pinned ? menu.offsetHeight : 0) + "px");
      if (tabs) document.documentElement.style.setProperty("--tabh", tabs.offsetHeight + "px");
    }
    setH(); window.addEventListener("resize", setH);
    if (window.ResizeObserver && menu) new ResizeObserver(setH).observe(menu);
  })();

  function renderAll() { fixSeq(); renderSummary(); renderBets(); renderAnalysis(); renderWelcome(); resetBar(); }
  fillLists(); renderSettings(); resetForm(); renderAll();
  renderWall();
  show("why", true);   // OWNER'S RULE (12 Dec 2026): always open on "Why this tool?", which explains the concept first
})();

/* Floating "Thank us / Suggest" (owner, 16 Dec 2026): it pops up ONCE per visit, right after the visitor saves his FIRST
   bet (or plan) of the visit, with an x in its top-right corner to close it; untouched, it goes away after 10 seconds.
   The same button in "What punters are saying" is always there. */
(function () {
  var fab = document.getElementById("fbFab"), form = document.getElementById("betForm"); if (!fab || !form) return;
  var K = "pg-fb-pop", SHOW = 10000, hideT = null;
  var x = document.createElement("button");
  x.type = "button"; x.className = "fb-fab-x"; x.setAttribute("aria-label", "Close"); x.innerHTML = "&times;";
  document.querySelector(".ledger").appendChild(x);
  function count() { try { return (JSON.parse(localStorage.getItem("pg-betbook-draft-v1")) || {bets: []}).bets.length; } catch (e) { return 0; } }
  function hide() { clearTimeout(hideT); fab.classList.remove("pop"); x.classList.remove("pop"); }
  function show() {
    fab.classList.add("pop");
    setTimeout(function () {   // place the x once the button has finished sliding in (0.45 s)
      if (!fab.classList.contains("pop")) return;
      var r = fab.getBoundingClientRect();
      x.style.left = (r.right - 18) + "px"; x.style.top = (r.top - 12) + "px";
      x.classList.add("pop");
    }, 500);
    hideT = setTimeout(hide, SHOW);
  }
  x.addEventListener("click", hide);
  fab.addEventListener("click", hide);
  function watch() {
    try { if (sessionStorage.getItem(K) === "shown") return; } catch (e) {}
    var before = count();
    setTimeout(function () {
      if (count() > before) { try { sessionStorage.setItem(K, "shown"); } catch (e) {} setTimeout(show, 2600); }   // after the "Bet saved" message has gone (2.2 s)
    }, 400);
  }
  form.addEventListener("submit", watch, true);
  var another = document.getElementById("saveAnother"); if (another) another.addEventListener("click", watch, true);
})();
