/* Estimated link sales per video and per angle. Shared by Idea Comparison and Top Videos (Jan 1, 2027).
   Links track the creator, not the video. So each creator's link sales of a day are split over their own videos
   that were live that day, by views, by how long ago the video was posted, and by how well its angle turns views
   into orders. The weights per angle come with the locked data. */
const SALES = (() => {
  const ANGLES = { R: "No drilling, renters", G: "Just darkness", F: "Old fixes fail", E: "Sunlight wakes me", N: "Night shift", H: "Hot room", T: "Ratings and darkness %", S: "Can't sleep", P: "Parents", W: "Will it fit" };
  const FIT = /\bmeasur(?!es\b)|(will|does|don.t|won.t|wouldn.t) (it|they|these)?.{0,14}\bfit\b|custom fit|wrong size/;
  const RULES = [
    ["F", /tired of (your|my|these|those)? ?(curtain|blind)|curtains? (not|are|aren)|don.?t work/],
    ["E", /alaska|midnight sun/],
    ["P", /\bbab(y|ies)|toddler|nursery|\bkids?\b|\bchild|\bmom\b|\bmama|parent|newborn/],
    ["N", /night.?shift|shift.?work|\bshift\b|\bnurses?\b|work(s|ed|ing)? (all )?nights?|graveyard|sleep\w* (during|in) the day|day ?(time)? ?sleep|day.?sleeper|nap (after|before)|after work|\b(noon|midday|[12] ?pm|9 ?am|10 ?am|11 ?am)\b|sleep schedule is not/],
    ["R", /landlord|renter|rental|\bdrill|holes? in|no tools|apartment/],
    ["H", /\bheat|\bhot\b|cooler|oven|sweat|energy bill|freezing/],
    ["T", /\d+ ?\/ ?10\b|rating|ranking|tier list|\d+ ?% *(dark|blackout|sleep)|dark(ness)? ?- ?\d|darkness ?\d|worst to best|battle of|which one will win|blackout methods|level \d+ dark/],
    ["S", /can.?t (sleep|fall|stay)|insomnia|tired|exhaust|never (feel|wake)|light ?sleeper|wak(e|ing) up (tired|exhausted)|melatonin|brain|mind won|wind(ing)? down|slept|bad sleep|better sleep|no sleep|sleep depriv|fully rest|low on energy|one (solid |perfect )?night|only regret/],
    ["E", /sunrise|sunlight|sun\b|too bright|bright|morning|alaska|midnight sun|wakes? me|light wakes|sensitive to light|migraine|headache|daylight|summer|too early/],
    ["F", /curtain|don.?t work|actually work|light.?leak|actual blackout|regular blinds|cheap|foil|\bvs\b|white line/]];
  const hit = (s, n) => { for (const [a, p] of RULES.slice(0, n || RULES.length)) if (p.test(s)) return a; return null; };
  // the text on screen decides; the video summary only when there is no text; the caption only when the video was not read yet
  function angleOf(fp, caption) {
    const screen = ((fp && fp.hook_text) || "").toLowerCase(), cap = (caption || "").toLowerCase();
    if (FIT.test(screen || cap)) return "W";
    if (fp) return hit(screen.replace(/%(?=\W)/g, "% ")) || (screen.length < 12 ? hit((fp.idea || "").toLowerCase(), 7) : null) || "G";
    return hit(cap.replace(/#\w+|https?\S+|comment \S+|\d+% ?(off|discount)/g, "")) || "G";
  }
  // share of a video's orders by days since posting: views come early, orders follow with a delay
  const KO = (() => {
    const cum = [.44, .70, .80, .86, .89, .92, .93, .94, .943, .947, .95], ar = cum.map((c, i) => c - (i ? cum[i - 1] : 0)).concat(Array(35).fill(.05 / 35));
    const lag = [.47, .07, .05, .04].concat(Array(26).fill(.37 / 26)), ko = Array(ar.length + lag.length - 1).fill(0);
    ar.forEach((a, i) => lag.forEach((l, j) => { ko[i + j] += a * l; })); return ko;
  })();
  const day = d => Math.round(Date.parse(d + "T00:00:00Z") / 864e5);
  const norm = t => (t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  let CORE = null, UNITS = [], BY = new Map(), LINK = new Map(), CACHE = {};
  // one unit = one video with its Instagram, Facebook and TikTok copies. Views = max(IG, FB) + TikTok.
  function init(core, ideas) {
    CORE = core; UNITS = []; BY = new Map(); LINK = new Map(); CACHE = {};
    const V = core.videos, ix = new Map(V.map((v, i) => [v.l, i])), used = new Set();
    const groups = [], add = (idx, fp, cap) => { idx.forEach(i => used.add(i)); groups.push({ idx, fp, cap, c: V[idx[0]].c, n: day(idx.map(i => V[i].u).sort()[0]), v: Math.max(...idx.map(i => V[i].v || 0)) }); };
    const unit = ({ idx, fp, cap }) => {
      const pv = [0, 0, 0]; idx.forEach(i => { pv[V[i].p] += V[i].v || 0; });
      const u = { id: UNITS.length, c: V[idx[0]].c, u: idx.map(i => V[i].u).sort()[0], v: Math.max(pv[0], pv[1]) + pv[2], a: angleOf(fp, cap) };
      u.n = day(u.u); u.w = u.v * ((core.sales_rates || {})[u.a] || 1); UNITS.push(u); if (!BY.has(u.c)) BY.set(u.c, []); BY.get(u.c).push(u);
      idx.forEach(i => LINK.set(V[i].l, u));
    };
    Object.values((ideas && ideas.attempts) || {}).forEach(a => {
      const idx = a.videos.map(x => ix.get(x.l)).filter(i => i != null && !used.has(i) && !V[i].x && V[i].u); if (idx.length) add(idx, a.fp, a.t); });
    const rest = new Map();  // posted before the idea data starts, or after last night's run
    V.forEach((v, i) => { if (used.has(i) || v.x || !v.u) return; const k = v.c + "|" + (norm(v.t) || "#" + i); if (!rest.has(k)) rest.set(k, []); rest.get(k).push(i); });
    rest.forEach(l => { l.sort((a, b) => V[a].u.localeCompare(V[b].u)); let b = [l[0]];
      for (const i of l.slice(1)) if (day(V[i].u) - day(V[b[0]].u) <= 3 && !b.some(j => V[j].p === V[i].p)) b.push(i); else { add(b, null, V[b[0]].t); b = [i]; }
      add(b, null, V[b[0]].t); });
    // captions often differ per platform, so copies are also joined by the text on screen: same creator, one day apart at most, no platform twice
    const same = new Map();
    groups.sort((a, b) => b.v - a.v).forEach(g => {
      const txt = norm((g.fp && g.fp.hook_text) || g.cap).slice(0, 80), k = g.c + "|" + txt, l = same.get(k) || []; if (!txt) { same.set(Symbol(), [g]); return; }
      const P = new Set(g.idx.map(i => V[i].p)), t = l.find(h => Math.abs(h.n - g.n) <= 1 && !h.idx.some(i => P.has(V[i].p)));
      if (t) { t.idx = t.idx.concat(g.idx); t.fp = t.fp || g.fp; } else l.push(g); same.set(k, l); });
    [...same.values()].flat().forEach(unit);
  }
  // link sales made from start to end, per unit: { s: dollars, o: orders, total: all link sales in those days }
  function made(start, end) {
    const SB = CORE.snowball || {}, key = start + "|" + end; if (CACHE[key]) return CACHE[key];
    const s = new Float64Array(UNITS.length), o = new Float64Array(UNITS.length); let total = 0;
    CORE.creators.forEach((c, ci) => {
      const dd = ((SB.creators || {})[c.key] || {}).d, vids = BY.get(ci); if (!dd) return;
      Object.entries(dd).forEach(([d, x]) => {
        if (d < start || d > end || !(x[0] || x[1])) return; total += x[0]; if (!vids) return;
        const n = day(d), on = []; let z = 0;
        vids.forEach(u => { const g = n - u.n; if (g >= 0 && g < KO.length && u.w > 0) { const q = u.w * KO[g]; on.push([u.id, q]); z += q; } });
        if (z > 0) on.forEach(([i, q]) => { s[i] += x[0] * q / z; o[i] += x[1] * q / z; });
      });
    });
    return (CACHE[key] = { s, o, total });
  }
  const toDate = () => made("0000", "9999");
  // sales of a set of video links (copies of one video count once)
  function ofLinks(links, start, end) {
    const M = start ? made(start, end) : toDate(), seen = new Set(); let r = 0;
    links.forEach(l => { const u = LINK.get(l); if (u && !seen.has(u.id)) { seen.add(u.id); r += M.s[u.id]; } }); return r;
  }
  // one row per angle, for videos POSTED from start to end, with the sales they made so far
  function rows(start, end, ok) {
    const S = toDate().s, L = UNITS.filter(u => u.u >= start && u.u <= end && ok(u.c)), avg = new Map(), by = new Map();
    const ck = u => u.c + u.u.slice(0, 7);
    L.forEach(u => { const k = ck(u), t = avg.get(k) || [0, 0]; t[0] += S[u.id]; t[1]++; avg.set(k, t); if (!by.has(u.a)) by.set(u.a, []); by.get(u.a).push(u); });
    const all = L.reduce((t, u) => t + S[u.id], 0), exp = u => { const t = avg.get(ck(u)); return t[0] / t[1]; };
    const sum = (l, f) => l.reduce((t, u) => t + f(u), 0), idx = l => { const e = sum(l, exp); return e > 0 ? sum(l, u => S[u.id]) / e : null; };
    const out = [...by.entries()].map(([a, l]) => {
      const per = new Map(); l.forEach(u => per.set(u.c, (per.get(u.c) || 0) + S[u.id]));
      const top = [...per.entries()].sort((x, y) => y[1] - x[1])[0], sales = sum(l, u => S[u.id]), rest = l.filter(u => u.c !== top[0]);
      return { a, name: ANGLES[a], n: l.length, creators: per.size, views: sum(l, u => u.v), sales, nShare: l.length / L.length, sShare: all > 0 ? sales / all : 0,
        each: sales / l.length, x: idx(l), top: top[0], topShare: sales > 0 ? top[1] / sales : 0, x2: rest.length ? idx(rest) : null };
    }).sort((p, q) => q.sales - p.sales);
    return { rows: out, n: L.length, sales: all };
  }
  const good = r => r && r.x >= 1.25 && r.x2 >= 1.25, weak = r => r && r.x < .8 && (r.x2 == null || r.x2 < .8);
  const enough = r => r && r.n >= 30 && r.creators >= 5;
  // The label has to hold in the chosen dates AND in the 120 days up to the end date, also without the biggest creator
  function table(start, end, ok) {
    const T = rows(start, end, ok), from = new Date((day(end) - 119) * 864e5).toISOString().slice(0, 10), L = from < start ? rows(from, end, ok) : T;
    const long = new Map(L.rows.map(r => [r.a, r]));
    T.rows.forEach(r => { const l = long.get(r.a); r.long = l;
      r.label = !enough(r) ? "Too early" : good(r) && good(l) && r.sShare > r.nShare ? "Make more" : weak(r) && weak(l) ? "Enough" : "Keep"; });
    return T;
  }
  const usd = n => "$" + Math.round(n || 0).toLocaleString("en-US");
  const usdShort = n => n >= 1e4 ? "$" + Math.round(n / 1e3) + "K" : n >= 1e3 ? "$" + (n / 1e3).toFixed(1) + "K" : "$" + Math.round(n || 0);
  return { ANGLES, angleOf, init, made, ofLinks, table, usd, usdShort, unit: l => LINK.get(l), through: () => (CORE && CORE.snowball && CORE.snowball.daily_to) || null, get units() { return UNITS; } };
})();
if (typeof module !== "undefined") module.exports = SALES;
