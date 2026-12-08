/* 호호주주 투자 노트 - 화면 */
(function () {
  "use strict";
  /* ═════════ 기본 ═════════ */
  let K = null, Q = {}, X = {}, past = false;
  let view = localStorage.getItem("hn:view") || "today", mkt = "kospi", openId = null, openWhy = null, calStar = 1, ideaFilter = "live", editIdea = null;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const items = {};
  GROUPS.forEach(g => g.items.forEach(it => (items[it.id] = it)));
  const VIEWS = {
    today: ["01 시장 읽기", "오늘의 장"], flow: ["02 시장 읽기", "수급 노트"], radar: ["03 시장 읽기", "테마 레이더"],
    cal: ["04 시장 읽기", "캘린더"], dict: ["05 시장 읽기", "매크로 사전"], ideas: ["06 내 기록", "투자 아이디어"],
    journal: ["07 내 기록", "투자 일지"], review: ["08 내 기록", "복기"],
  };

  const nf = (v, d = 0) => v == null || isNaN(v) ? "-" : Number(v).toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const sgn = (v, d = 0) => v == null || isNaN(v) ? "-" : (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), d);
  const cls = v => v > 0 ? "up" : v < 0 ? "down" : "";
  const eok = m => m / 100;
  const money = m => { const e = eok(m); return e >= 10000 ? nf(e / 10000, 1) + "조" : nf(e) + "억"; };
  const pct = (v, d = 2) => v == null || isNaN(v) ? "-" : (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), d) + "%";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const enc = encodeURIComponent;
  const kstNow = () => new Date(Date.now() + 9 * 3600e3);
  const todayISO = () => kstNow().toISOString().slice(0, 10);
  const isoOf = d8 => d8 ? `${d8.slice(0, 4)}-${d8.slice(4, 6)}-${d8.slice(6, 8)}` : "";
  const md = iso => iso ? `${+iso.slice(5, 7)}.${+iso.slice(8, 10)}` : "";
  const dayLabel = d8 => d8 ? `${+d8.slice(4, 6)}.${+d8.slice(6, 8)}` : "";
  const WD = "일월화수목금토";
  const wd = iso => WD[new Date(iso + "T00:00:00+09:00").getDay()];
  const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00+09:00") - new Date(a + "T00:00:00+09:00")) / 864e5);
  const kstHM = ts => { const d = new Date((ts + 9 * 3600) * 1000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const stockUrl = code => `https://m.stock.naver.com/domestic/stock/${code}/total`;
  const stockLink = (s, label) => `<a href="${stockUrl(s.code)}" target="_blank" rel="noopener">${label || esc(s.name)}</a>`;

  /* ═════════ 내 기록 저장소 ═════════ */
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.port === "8830";
  let N = { v: 1, ideas: [], journal: {}, events: [], dict: {} };
  let saveTimer = null;
  function migrateOld() {
    // 예전 메모(1분시황, 수급, 테마, 일정, 지표 카드)를 일지와 사전 메모로 옮김
    let moved = 0;
    Object.keys(localStorage).forEach(k => {
      let m = k.match(/^ms:(brief|flow|theme|cal):(\d{8})$/);
      if (m) {
        const v = localStorage.getItem(k); if (!v) return;
        const e = jEntry(isoOf(m[2]));
        e.memos = e.memos || {};
        if (!e.memos[m[1]]) { e.memos[m[1]] = v; moved++; }
        return;
      }
      m = k.match(/^ms:memo:(\w+)$/);
      if (m && !N.dict[m[1]]) { N.dict[m[1]] = localStorage.getItem(k); moved++; }
    });
    return moved;
  }
  async function loadNotes() {
    let data = null;
    if (LOCAL) data = await fetch("/api/notes", { cache: "no-store" }).then(r => r.json()).catch(() => null);
    if (!data || !data.v) { try { data = JSON.parse(localStorage.getItem("hn:notes") || "null"); } catch (e) { data = null; } }
    if (data && data.v) N = Object.assign({ ideas: [], journal: {}, events: [], dict: {} }, data);
    if (migrateOld()) saveNotes();
    setSave(LOCAL ? "기록: 이 PC 파일에 저장" : "기록: 이 기기에 저장");
  }
  function setSave(t) { $("#saveState").textContent = t; }
  function saveNotes() {
    N.updated = Date.now();
    localStorage.setItem("hn:notes", JSON.stringify(N));
    clearTimeout(saveTimer);
    setSave("저장 중");
    saveTimer = setTimeout(async () => {
      const t = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
      if (!LOCAL) { setSave(`저장됨 ${t} (이 기기)`); return; }
      const ok = await fetch("/api/notes", { method: "POST", headers: { "Content-Type": "application/json", "X-Notes": "1" }, body: JSON.stringify(N) }).then(r => r.ok).catch(() => false);
      setSave(ok ? `저장됨 ${t}` : "PC 저장 실패, 이 기기에만 저장됨");
    }, 500);
  }
  $("#exportBtn").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(N, null, 1)], { type: "application/json" }));
    a.download = `투자노트_백업_${todayISO()}.json`;
    a.click();
  };
  $("#importFile").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!d.v) throw 0;
      if (!confirm(`백업을 불러올까요? 아이디어 ${d.ideas.length}개, 일지 ${Object.keys(d.journal).length}일. 지금 기록은 이 백업으로 바뀝니다.`)) return;
      N = Object.assign({ ideas: [], journal: {}, events: [], dict: {} }, d); saveNotes(); renderAll();
    } catch (err) { alert("투자 노트 백업 파일이 아니에요"); }
    e.target.value = "";
  };

  function jEntry(iso) {
    N.journal[iso] = N.journal[iso] || { date: iso, oneLine: "", saw: "", trades: [], mood: null, good: "", bad: "", tomorrow: "", answers: {}, memos: {} };
    return N.journal[iso];
  }
  function snapshot() {
    if (!K || !K.kospi || past) return null;
    const t = (K.themes || [])[0], lead = t && (t.stocks || []).find(s => s.chg > 0);
    return {
      t: Date.now(), kospi: K.kospi.price, kchg: K.kospi.chg, kosdaq: K.kosdaq.price, qchg: K.kosdaq.chg,
      foreign: K.kospi.flow.foreign, qforeign: K.kosdaq.flow.foreign, theme: t ? t.name : "", leader: lead ? lead.name : "",
      usdkrw: Q.usdkrw ? Q.usdkrw.price : null, nasdaq: Q.nasdaq ? Q.nasdaq.chg : null,
    };
  }
  function touchToday(e) { if (e.date === todayISO()) { const s = snapshot(); if (s) e.snap = s; } }

  /* 종목 찾기 (전 종목 현재가) */
  let SMAP = {}, SLIST = [];
  function indexStocks() {
    SLIST = X.stocks || []; SMAP = {};
    SLIST.forEach(r => (SMAP[r[0]] = r));
  }
  const priceOf = code => SMAP[code] ? SMAP[code][2] : null;
  function findStocks(q) {
    q = q.trim(); if (!q) return [];
    const lq = q.toLowerCase();
    return SLIST.filter(r => r[1].toLowerCase().includes(lq) || r[0].startsWith(q)).sort((a, b) => (a[1].toLowerCase().indexOf(lq)) - (b[1].toLowerCase().indexOf(lq)) || a[1].length - b[1].length).slice(0, 8);
  }
  function bindAutocomplete(input, onPick) {
    const wrap = input.parentElement; let box = null;
    const close = () => { if (box) { box.remove(); box = null; } };
    input.addEventListener("input", () => {
      close(); const res = findStocks(input.value); if (!res.length) return;
      box = document.createElement("div"); box.className = "ac-list";
      box.innerHTML = res.map(r => `<div data-c="${r[0]}"><span>${esc(r[1])} <span class="sub">${r[0]} ${r[4] ? "코스닥" : "코스피"}</span></span><span class="num">${nf(r[2])}</span></div>`).join("");
      box.onmousedown = e => { const d = e.target.closest("[data-c]"); if (d) { e.preventDefault(); onPick(SMAP[d.dataset.c]); close(); } };
      wrap.appendChild(box);
    });
    input.addEventListener("blur", () => setTimeout(close, 150));
  }

  /* ═════════ 그래프 ═════════ */
  function niceStep(r) { const p = 10 ** Math.floor(Math.log10(r || 1)), f = r / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; }
  function lineChart(series, o) {
    const W = 900, H = 210, L = 50, R = 12, T = 12, B = 22;
    const all = series.flatMap(s => s.pts.map(p => p[1]));
    if (!all.length) return `<div class="empty">${o.empty || "아직 자료가 없어요"}</div>`;
    let mn = Math.min(...all, o.zero ? 0 : Infinity), mx = Math.max(...all, o.zero ? 0 : -Infinity);
    if (mx - mn < 1e-9) { mx += 1; mn -= 1; }
    const pad = (mx - mn) * 0.08; mn -= pad; mx += pad;
    const x = v => L + (v - o.xmin) / (o.xmax - o.xmin) * (W - L - R);
    const y = v => T + (mx - v) / (mx - mn) * (H - T - B);
    let g = "";
    const step = niceStep((mx - mn) / 4);
    for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) {
      g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${Math.abs(v) < step / 1e6 ? "#cdc8d8" : "#f1eee8"}"/>`;
      g += `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#8b8698">${o.yfmt(v)}</text>`;
    }
    (o.xticks || []).forEach(([v, lb]) => { g += `<text x="${x(v)}" y="${H - 5}" text-anchor="middle" font-size="11" fill="#8b8698">${lb}</text>`; });
    const paths = series.map(s => {
      const d = s.pts.map((p, i) => (i ? "L" : "M") + x(p[0]).toFixed(1) + " " + y(p[1]).toFixed(1)).join("");
      const last = s.pts[s.pts.length - 1];
      return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>` + (last ? `<circle cx="${x(last[0])}" cy="${y(last[1])}" r="3.5" fill="${s.color}"/>` : "");
    }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}${paths}</svg>`;
  }
  const timeTicks = () => [10, 11, 12, 13, 14, 15].map(h => [h * 60, h + "시"]);
  function corr(a, b) {
    const n = Math.min(a.length, b.length); if (n < 5) return null;
    const ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
    let sab = 0, sa = 0, sb = 0;
    for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; }
    return sa && sb ? sab / Math.sqrt(sa * sb) : null;
  }
  const coupWord = r => r == null ? ["기록 부족", ""] : r >= 0.5 ? ["같이 움직임", "up"] : r >= 0.2 ? ["조금 같이", ""] : r > -0.2 ? ["따로 움직임", ""] : ["반대로 움직임", "down"];

  /* ═════════ 01 오늘의 장 ═════════ */
  const actor = { personal: "개인", foreign: "외국인", inst: "기관" };
  function flowSentence(f, market) {
    const arr = Object.keys(actor).map(k => ({ k, v: f[k] })).filter(a => a.v != null).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
    if (!arr.length) return "";
    const [m, ...rest] = arr;
    return `${market}에서 ${actor[m.k]}이 ${nf(Math.abs(m.v))}억 ${m.v < 0 ? "순매도" : "순매수"}했고, ` +
      rest.map(a => Math.abs(a.v) < 10 ? `${actor[a.k]}은 거의 0` : `${actor[a.k]}은 ${nf(Math.abs(a.v))}억 ${a.v < 0 ? "순매도" : "순매수"}`).join(", ") + "입니다";
  }
  function oneSentence() {
    const kp = K.kospi, f = kp.flow.foreign, t = (K.themes || [])[0];
    const done = kp.status !== "OPEN";
    const dir = Math.abs(kp.chg) < 0.05 ? "코스피 보합" : `코스피 ${nf(Math.abs(kp.chg), 1)}% ${kp.chg > 0 ? (done ? "상승 마감" : "상승 중") : (done ? "하락 마감" : "하락 중")}`;
    const who = Math.abs(f) >= 3000 ? `외국인 ${nf(Math.abs(f))}억 ${f < 0 ? "순매도" : "순매수"}` : `외국인은 ${nf(Math.abs(f))}억 ${f < 0 ? "순매도" : "순매수"}, 크지 않다`;
    const lead = t && (t.stocks || []).find(s => s.chg > 0);
    return `${dir}<br>${who}${t ? `<br>돈은 <mark>${esc(t.name)}</mark>${lead ? `, 대장은 ${esc(lead.name)}` : ""}` : ""}`;
  }
  function signals() {
    const kp = K.kospi, fx = Q.usdkrw || {}, top = K.top || [], out = [];
    if (Q.sox && Math.abs(Q.sox.chg) >= 3) out.push(`미국 반도체지수 SOX ${nf(Math.abs(Q.sox.chg), 1)}% ${Q.sox.chg > 0 ? "급등" : "급락"}`);
    if (Q.vix && (Q.vix.price >= 20 || Q.vix.chg >= 10)) out.push(`VIX ${nf(Q.vix.price, 1)}, 경계 구간`);
    if (fx.chg != null && Math.abs(fx.chg) >= 0.5) out.push(`원/달러 하루 ${nf(Math.abs(fx.chg), 2)}% ${fx.chg > 0 ? "상승" : "하락"}`);
    if (Math.abs(kp.flow.foreign) >= 5000) out.push(`외국인 코스피 ${nf(Math.abs(kp.flow.foreign))}억 ${kp.flow.foreign < 0 ? "순매도" : "순매수"}`);
    if (Math.abs(kp.chg) >= 2) out.push(`코스피 ${nf(Math.abs(kp.chg), 1)}% ${kp.chg > 0 ? "급등" : "급락"}`);
    if (Q.us10y && Q.us10y.chg != null) { const bp = (Q.us10y.price - Q.us10y.price / (1 + Q.us10y.chg / 100)) * 100; if (Math.abs(bp) >= 8) out.push(`미국채 10년 ${nf(Math.abs(bp), 0)}bp ${bp > 0 ? "급등" : "급락"}`); }
    const tripled = top.filter(s => { const st = K.streaks && K.streaks[s.code]; return st && st.ratio >= 3 && s.chg > 0; });
    if (tripled.length) out.push(`평소 3배 넘는 돈이 몰린 상승 종목 ${tripled.length}개 (${tripled.slice(0, 2).map(s => esc(s.name)).join(", ")})`);
    const soon = (X.calendar || []).filter(e => e.star >= 3 && daysBetween(todayISO(), e.date) <= 2 && daysBetween(todayISO(), e.date) >= 0);
    if (soon.length) out.push(`3일 안 핵심 일정 ${soon.length}개 (${esc(soon[0].title)})`);
    return out;
  }
  function prompts() {
    const kp = K.kospi, out = [], t = (K.themes || [])[0];
    if (Math.abs(kp.flow.foreign) >= 2000) out.push(`외국인 ${nf(Math.abs(kp.flow.foreign))}억 ${kp.flow.foreign < 0 ? "순매도" : "순매수"}. 환율 때문인지, 미국장 때문인지, 반도체만 건드린 건지`);
    if (t) out.push(`${t.name} 재료 한 줄, 내일도 대장이 버틸지`);
    const ev = (X.calendar || []).find(e => e.star >= 3 && daysBetween(todayISO(), e.date) >= 0 && daysBetween(todayISO(), e.date) <= 3);
    if (ev) out.push(`${md(ev.date)} ${ev.title} 전에 비중은 어떻게 둘지`);
    out.push("예상과 다르게 움직인 장면 하나");
    return out.slice(0, 4);
  }
  function renderToday() {
    if (!K || !K.kospi || K.kospi.error) { $("#hero").innerHTML = `<div class="say">자료를 기다리는 중이에요</div>`; return; }
    const kp = K.kospi, kq = K.kosdaq, done = kp.status !== "OPEN", I = K.intraday || {}, fx = Q.usdkrw || {};
    const nqp = I.nq && I.nq.pts && I.nq.pts.length ? I.nq.pts[I.nq.pts.length - 1][1] : null;
    const stat = (n, v, s, c) => `<div class="h1s"><div class="n">${n}</div><div class="v num ${c}">${v}</div><div class="s num ${c}">${s}</div></div>`;
    $("#hero").innerHTML = `<div class="say"><small>${past ? dayLabel(K.day) + " 장마감 기록" : done ? dayLabel(K.day) + " 장마감" : dayLabel(K.day) + " 장중 " + (kp.time || "").slice(11, 16)}</small>${oneSentence()}</div>
      <div class="hs">${stat("코스피", nf(kp.price, 2), pct(kp.chg), cls(kp.chg))}${stat("코스닥", nf(kq.price, 2), pct(kq.chg), cls(kq.chg))}
      ${stat("외국인 코스피", sgn(kp.flow.foreign) + "억", "기관 " + sgn(kp.flow.inst), cls(kp.flow.foreign))}
      ${stat("원/달러", nf(fx.price, 1), pct(fx.chg), cls(fx.chg))}${stat("나스닥선물", nqp != null ? pct(nqp) : "-", "지금", cls(nqp))}
      ${stat("VIX", nf(Q.vix && Q.vix.price, 2), Q.vix ? pct(Q.vix.chg) : "", Q.vix && Q.vix.chg > 0 ? "up" : "")}</div>`;
    $("#briefTime").textContent = "숫자만 보고 자동으로 적음";

    const lines = [];
    const ud = (v, d = 2) => Math.abs(v) < 0.005 ? "보합" : `${nf(Math.abs(v), d)}% ${v > 0 ? "상승" : "하락"}`;
    let idx = `코스피 ${nf(kp.price, 2)}, ${ud(kp.chg)}${done ? "으로 마감했고" : " 중이고"}<br>코스닥은 ${nf(kq.price, 2)}에서 ${ud(kq.chg)}${done ? "으로 끝났다." : "."}`;
    const ik = I.kospi || {};
    if (ik.high && kp.price) {
      const fromHi = (kp.price / ik.high - 1) * 100, fromLo = (kp.price / ik.low - 1) * 100;
      if (fromHi <= -1) idx += `<br>장중 고점이 ${nf(ik.high, 2)}였으니 거기서 ${nf(-fromHi, 1)}% 밀린 자리..`;
      else if (fromLo >= 1) idx += `<br>장중 저점 ${nf(ik.low, 2)}에서 ${nf(fromLo, 1)}% 올라왔다.`;
    }
    lines.push(["지수", idx]);
    const fl = f => ["foreign", "personal", "inst"].map(k => `${actor[k]} <b class="${cls(f[k])}">${sgn(f[k])}억</b>`).join(", ");
    let fsen = `코스피 : ${fl(kp.flow)}<br>코스닥 : ${fl(kq.flow)}`;
    if (kp.flow.foreign <= -3000 && kp.flow.personal > 0) fsen += `<br>외국인 물량을 개인이 받아 내는 장이다.`;
    else if (kp.flow.foreign >= 3000) fsen += `<br>외국인이 지수를 받치고 있다.`;
    lines.push(["수급", fsen]);
    const top = K.top || [];
    if (top.length) {
      const t3 = top.slice(0, 3);
      let s = `거래대금 1위 ${stockLink(t3[0])} ${money(t3[0].value)}, 주가는 ${nf(Math.abs(t3[0].chg), 1)}% ${t3[0].chg >= 0 ? "올랐고" : "빠졌고"}<br>그 뒤로 ${t3.slice(1).map(x => `${stockLink(x)} ${money(x.value)}`).join(", ")}.`;
      const hot = top.filter(x => x.chg >= 15);
      if (hot.length) s += `<br>상위 30개 안에서 15% 넘게 뛴 종목만 ${hot.length}개`;
      lines.push(["돈", s]);
    }
    const th = K.themes || [];
    if (th.length) {
      const lead = t => (t.stocks || []).find(s => s.chg > 0);
      const a = th[0], la = lead(a);
      let s = `<mark>${esc(a.name)}</mark> ${money(a.money)}<br>3% 넘게 오른 ${a.hotCount}종목에 들어온 돈을 합친 숫자고${la ? ` 대장은 ${stockLink(la)}` : ""}`;
      const st = la && K.streaks && K.streaks[la.code];
      if (st && st.money >= 2 && st.money < 25) s += `, 1,000억 넘는 거래가 ${st.money}일째 이어지는 중`;
      s += a.run > 1 ? `<br>테마로 보면 ${a.run}일 연속 상위권이다.` : ".";
      if (th[1]) { const lb = lead(th[1]); s += `<br>2등은 ${esc(th[1].name)}${lb ? "(대장 " + stockLink(lb) + ")" : ""}`; }
      lines.push(["테마", s]);
    }
    const fs = X.foreignStocks;
    if (fs && fs.buy && fs.buy.length) lines.push(["외국인 장바구니", `${dayLabel(fs.bizdate)} 기준<br>담은 쪽 : ${fs.buy.slice(0, 3).map(r => `${esc(r.name)} ${nf(r.f1)}억`).join(", ")}<br>뺀 쪽 : ${fs.sell.slice(0, 3).map(r => `${esc(r.name)} ${nf(-r.f1)}억`).join(", ")}`]);
    const ud2 = v => `${nf(Math.abs(v), 2)}% ${v > 0 ? "상승" : v < 0 ? "하락" : "보합"}`;
    const ext = [];
    if (Q.nasdaq) ext.push(`나스닥 ${ud2(Q.nasdaq.chg)}`);
    if (Q.sox) ext.push(`SOX ${ud2(Q.sox.chg)}`);
    let es = ext.length ? "직전 미국장 " + ext.join(", ") : "";
    if (nqp != null) es += `<br>나스닥선물은 지금 ${nqp >= 0 ? nf(nqp, 2) + "% 올라" : nf(-nqp, 2) + "% 빠져"} 있고, 원/달러 ${nf(fx.price, 1)}원`;
    lines.push(["바깥", es]);
    $("#brief").innerHTML = lines.map(([l, t]) => `<li><div><b class="lb">${l}</b>${t}</div></li>`).join("");

    const sg = signals();
    $("#signals").innerHTML = sg.length ? sg.map(s => `<div class="sig"><i></i><span>${s}</span></div>`).join("") : `<div class="sig calm"><i></i><span>튀는 숫자 없음</span></div>`;

    const e = N.journal[todayISO()] || {};
    $("#prompts").innerHTML = prompts().map((q, i) => `<div class="prompt"><p>${esc(q)}</p><textarea data-q="${i}" placeholder="한 줄">${esc((e.answers || {})[q] || "")}</textarea></div>`).join("");
    const qs = prompts();
    $$("#prompts textarea").forEach(ta => ta.oninput = () => { const en = jEntry(todayISO()); en.answers[qs[+ta.dataset.q]] = ta.value; touchToday(en); saveNotes(); });

    const soon = (X.calendar || []).concat(myEvents()).filter(ev => ev.date >= todayISO()).sort((a, b) => a.date.localeCompare(b.date)).filter(ev => ev.star >= 3 || ev.mine).slice(0, 5);
    $("#soonCal").innerHTML = soon.length ? soon.map(ev => `<div class="mini-row"><span>${ev.mine ? "<b>" : ""}${esc(ev.title)}${ev.mine ? "</b>" : ""}</span><span class="sub">${md(ev.date)}(${wd(ev.date)})</span></div>`).join("") : `<div class="sub">가까운 핵심 일정이 없어요</div>`;
    const live = N.ideas.filter(i => ["watch", "entry", "hold"].includes(i.status));
    $("#ideaMini").innerHTML = live.length ? live.slice(0, 6).map(i => { const r = ideaRet(i); return `<div class="mini-row"><span>${esc(i.name || i.title)} <span class="sub">${STATUS[i.status]}</span></span><span class="num ${cls(r)}">${r == null ? "-" : pct(r, 1)}</span></div>`; }).join("") : `<div class="sub">아직 아이디어가 없어요. 06 투자 아이디어에서 적어 보세요</div>`;
  }

  /* ═════════ 02 수급 노트 ═════════ */
  function renderFlow() {
    if (!K || !K[mkt] || K[mkt].error) return;
    const M = K[mkt], name = mkt === "kospi" ? "코스피" : "코스닥", I = K.intraday || {}, im = I[mkt] || {}, nq = I.nq || {};
    $("#lgMain").textContent = name;
    $$("#mktSeg button").forEach(b => b.classList.toggle("on", b.dataset.m === mkt));
    const nqLast = nq.pts && nq.pts.length ? nq.pts[nq.pts.length - 1][1] : null;
    $("#idxKpi").innerHTML = [
      [name, nf(M.price, 2), `${sgn(M.diff, 2)} ${pct(M.chg)}`, cls(M.chg)],
      ["장중 고가", nf(im.high, 2), im.high ? pct((im.high / im.prev - 1) * 100) : "", ""],
      ["장중 저가", nf(im.low, 2), im.low ? pct((im.low / im.prev - 1) * 100) : "", ""],
      ["나스닥선물", nqLast != null ? pct(nqLast) : "-", "전일 대비", cls(nqLast)],
    ].map(([n, v, s, c]) => `<div class="stat"><div class="n">${n}</div><div class="v num ${c}">${v}</div><div class="s num ${c}">${s}</div></div>`).join("");
    const main = (im.pts || []).map(([t, v]) => [kstHM(t), v]).filter(p => p[0] >= 540 && p[0] <= 935);
    const nqs = (nq.pts || []).filter(([t]) => !im.pts || !im.pts.length || (t >= im.pts[0][0] - 300 && t <= im.pts[im.pts.length - 1][0] + 300)).map(([t, v]) => [kstHM(t), v]).filter(p => p[0] >= 540 && p[0] <= 935);
    $("#intraChart").innerHTML = lineChart([{ pts: nqs, color: "#c08a2b" }, { pts: main, color: "#1c1a27" }], { xmin: 540, xmax: 930, xticks: timeTicks(), yfmt: v => (v > 0 ? "+" : "") + v.toFixed(1) + "%", zero: true, empty: "장중 자료가 아직 없어요" });
    const ret = pts => { const m = {}; for (let i = 1; i < pts.length; i++) m[pts[i][0]] = pts[i][1] - pts[i - 1][1]; return m; };
    const rm = ret(main), rn = ret(nqs), ks = Object.keys(rm).filter(k => k in rn);
    const hist = (K.flowHist || []).map(h => h[mkt]).filter(Boolean);
    const dif = key => hist.slice(1).map((h, i) => h[key] - hist[i][key]);
    const di = dif("idx");
    const cells = [["나스닥선물", corr(ks.map(k => rm[k]), ks.map(k => rn[k]))], ["외국인", corr(di, dif("foreign"))], ["기관", corr(di, dif("inst"))], ["개인", corr(di, dif("personal"))]];
    $("#coup").innerHTML = cells.map(([n, r]) => { const [w, c] = coupWord(r); return `<div>${name}와 ${n}<b class="${c}">${w}${r != null ? ` <span class="sub">${r.toFixed(2)}</span>` : ""}</b></div>`; }).join("");

    const f = M.flow, fh = K.flowHist || [];
    const ago = (() => { if (!fh.length) return null; const [h, m] = fh[fh.length - 1].t.split(":").map(Number); const target = h * 60 + m - 30; let pick = null; fh.forEach(x => { const [a, b] = x.t.split(":").map(Number); if (a * 60 + b <= target) pick = x[mkt]; }); return pick; })();
    const hours = fh.filter(x => x.t.endsWith(":00") && +x.t.slice(0, 2) >= 10);
    const colsK = ["personal", "foreign", "inst"];
    let tb = `<thead><tr><th></th><th>개인</th><th>외국인</th><th>기관</th></tr></thead><tbody><tr><td>지금</td>${colsK.map(c => `<td class="${cls(f[c])}"><b>${sgn(f[c])}</b></td>`).join("")}</tr>`;
    if (ago) tb += `<tr><td>최근 30분</td>${colsK.map(c => `<td class="${cls(f[c] - ago[c])}">${sgn(f[c] - ago[c])}</td>`).join("")}</tr>`;
    hours.forEach(h => { tb += `<tr><td>${+h.t.slice(0, 2)}시</td>${colsK.map(c => `<td>${sgn(h[mkt][c])}</td>`).join("")}</tr>`; });
    $("#flowTable").innerHTML = tb + "</tbody>";
    $("#flowCap").textContent = `${name}, ${dayLabel(f.bizdate)}${hist.length ? `, 장중 기록 ${hist.length}개` : ""}`;
    const fs = fh.map(x => { const [a, b] = x.t.split(":").map(Number); return [a * 60 + b, x[mkt]]; });
    $("#flowChart").innerHTML = fs.length >= 2 ? lineChart([
      { pts: fs.map(([t, h]) => [t, h.personal]), color: "#e03131" }, { pts: fs.map(([t, h]) => [t, h.foreign]), color: "#1c64f2" }, { pts: fs.map(([t, h]) => [t, h.inst]), color: "#2f9e6e" },
    ], { xmin: 540, xmax: 930, xticks: timeTicks(), yfmt: v => sgn(Math.round(v)), zero: true })
      : `<div class="empty">시간별 그래프는 장중 기록이 2개 넘게 쌓이면 그려져요. 지금 ${fs.length}개</div>`;
    renderForeign();
  }
  function fTable(rows, key) {
    return `<thead><tr><th>종목</th><th>${key === "f1" ? "외국인" : "5일 합"}</th><th>${key === "f1" ? "기관" : "산 날"}</th></tr></thead><tbody>` +
      rows.map(r => `<tr><td>${stockLink(r)}</td><td class="${cls(r[key])}">${sgn(r[key])}</td><td>${key === "f1" ? `<span class="${cls(r.o1)}">${sgn(r.o1)}</span>` : r.fdays + "/5"}</td></tr>`).join("") + "</tbody>";
  }
  function renderForeign() {
    const fd = X.foreignDays || {}, days = Object.keys(fd).sort().reverse();
    const sum = (m, n) => days.slice(0, n).reduce((a, d) => a + ((fd[d][m] || {}).foreign || 0), 0);
    let h = `<table class="tbl num"><thead><tr><th></th><th>코스피 외국인</th><th>코스닥 외국인</th></tr></thead><tbody>`;
    days.slice(0, 7).forEach(d => { h += `<tr><td>${dayLabel(d)}${fd[d].final ? "" : " 장중"}</td><td class="${cls(fd[d].kospi.foreign)}">${sgn(fd[d].kospi.foreign)}</td><td class="${cls(fd[d].kosdaq.foreign)}">${sgn(fd[d].kosdaq.foreign)}</td></tr>`; });
    if (days.length >= 2) h += `<tr><td>${Math.min(5, days.length)}일 합</td><td class="${cls(sum("kospi", 5))}"><b>${sgn(sum("kospi", 5))}</b></td><td class="${cls(sum("kosdaq", 5))}"><b>${sgn(sum("kosdaq", 5))}</b></td></tr>`;
    if (days.length >= 6) h += `<tr><td>${Math.min(20, days.length)}일 합</td><td class="${cls(sum("kospi", 20))}"><b>${sgn(sum("kospi", 20))}</b></td><td class="${cls(sum("kosdaq", 20))}"><b>${sgn(sum("kosdaq", 20))}</b></td></tr>`;
    h += "</tbody></table>";
    if (days.length < 5) h += `<p class="note">시장 전체 외국인 기록은 ${days.length}일째 쌓는 중이에요. 5일이 지나면 누적 흐름이 보여요</p>`;
    $("#fMarket").innerHTML = h;
    const fs = X.foreignStocks;
    if (!fs) { ["#fBuy", "#fSell", "#fBuy5", "#fSell5"].forEach(id => ($(id).innerHTML = "")); $("#fNote").textContent = "종목별 외국인 자료를 불러오는 중이에요"; return; }
    $("#fBuy").innerHTML = fTable(fs.buy.slice(0, 10), "f1"); $("#fSell").innerHTML = fTable(fs.sell.slice(0, 10), "f1");
    $("#fBuy5").innerHTML = fTable(fs.buy5, "f5"); $("#fSell5").innerHTML = fTable(fs.sell5, "f5");
    $("#fNote").textContent = `${dayLabel(fs.bizdate)} 기준, 거래대금과 시가총액 상위 ${fs.count}종목 대상. 금액은 순매수 수량에 종가를 곱해 어림한 값`;
  }

  /* ═════════ 03 테마 레이더 ═════════ */
  function linkSet(code, name) {
    return `<div class="links"><a href="https://search.naver.com/search.naver?where=news&sort=1&query=${enc(name)}" target="_blank" rel="noopener">네이버 뉴스 더 보기</a><a href="https://www.google.com/search?q=${enc(name + " 특징주")}&tbm=nws" target="_blank" rel="noopener">구글 뉴스 더 보기</a><a href="https://yeouidonews.com/?stock=${code}" target="_blank" rel="noopener">여의도뉴스 이 종목</a></div>`;
  }
  function badges(code) {
    const st = K && K.streaks && K.streaks[code]; if (!st) return "";
    const b = [];
    if (st.money >= 1) b.push(`<span class="tag ${st.money >= 2 && st.money < 25 ? "hot" : ""}">1,000억+ ${st.money >= 25 ? "25일 넘게" : st.money + "일째"}</span>`);
    if (st.up >= 2) b.push(`<span class="tag hot">상승 ${st.up}일째</span>`);
    if (st.ratio) b.push(`<span class="tag ${st.ratio >= 3 ? "acc" : ""}">평소 ${nf(st.ratio, 1)}배</span>`);
    return b.join("");
  }
  function whenOf(d) {
    if (!d) return "";
    if (d.includes("T")) { const k = new Date(new Date(d + "Z").getTime() + 9 * 3600e3).toISOString(); return `${+k.slice(5, 7)}.${+k.slice(8, 10)} ${k.slice(11, 16)}`; }
    return `${+d.slice(4, 6)}.${+d.slice(6, 8)} ${d.slice(8, 10)}:${d.slice(10, 12)}`;
  }
  function whyItem(x) {
    const line = x.line || x.title || "";
    return `<a class="item" href="${esc(x.url)}" target="_blank" rel="noopener">${x.title && x.line ? `<b>${esc(x.title)}</b>` : ""}<span class="ln">${esc(line)}</span><span class="src">${esc(x.src)} ${whenOf(x.dt)}</span></a>`;
  }
  function whyPanel(code, name) {
    const w = (K && K.why && K.why[code]) || { news: [], yd: [], tg: [] };
    const st = K.streaks && K.streaks[code];
    const hist = st && st.last5 ? `<h5>최근 5거래일 거래대금</h5><div class="num" style="font-size:12px">${st.last5.map(([d, v, c]) => `${d.replace("-", ".")} <b>${nf(v)}억</b> <span class="${cls(c)}">${pct(c, 1)}</span>`).join(", ")}</div>` : "";
    const sec = (t, arr, empty, extra = "") => `<h5>${t}${extra}</h5>${arr && arr.length ? arr.map(whyItem).join("") : `<div class="sub">${empty}</div>`}`;
    return `<div class="why">
      ${sec("기사", w.news, "기사 없음", w.newsOld ? "<small>오늘 기사 없음, 가장 최근 것</small>" : "<small>오늘, 네이버, 구글</small>")}
      ${sec("여의도뉴스", w.yd, "오늘 이 종목 글 없음")}
      ${sec("내 텔레그램", w.tg, "오늘 언급 없음", w.tgCount ? `<small>오늘 구독 채널에서 ${w.tgCount}건, 최근 것부터</small>` : "")}
      ${hist}${linkSet(code, name)}
      <div class="links"><a href="#" data-idea-from="${code}">이 종목으로 아이디어 적기 →</a></div>
    </div>`;
  }
  /* ── 03-1 지금 많이 보는 종목 ── */
  let popSort = "rank", flowDay = "", flowIdx = null, evFilter = "all", evMore = false, playT = null;
  let FLOWS = {}, EVS = {};
  const PAL = ["#6b4ce6", "#e8590c", "#1c7ed6", "#2f9e6e", "#d6336c", "#f59f00", "#0c8599", "#a07cf0", "#5c940d", "#868e96"];
  const hm = ts => { const d = new Date(ts * 1000); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  function renderPop() {
    const list = (K && K.popular) || [];
    $("#popTime").textContent = K && K._fetched ? hm(K._fetched) : "";
    if (!list.length) { $("#popList").innerHTML = `<div class="empty">조회 순위를 불러오는 중이에요</div>`; $("#popChips").innerHTML = ""; return; }
    const rows = list.map((x, i) => ({ ...x, rank: i + 1 }));
    if (popSort === "chg") rows.sort((a, b) => (b.chg ?? -99) - (a.chg ?? -99));
    if (popSort === "value") rows.sort((a, b) => (b.value || 0) - (a.value || 0));
    const mv = x => x.was === undefined ? "" : x.was == null ? `<small class="up2">NEW</small>` : x.was > x.rank ? `<small class="up2">▲${x.was - x.rank}</small>` : x.was < x.rank ? `<small class="dn2">▼${x.rank - x.was}</small>` : `<small>-</small>`;
    const deal = d => d ? `<span class="dl">외 <b class="${cls(d.f)}">${d.f > 0 ? "+" : ""}${nf(d.f)}</b> 기 <b class="${cls(d.o)}">${d.o > 0 ? "+" : ""}${nf(d.o)}</b> <small>${+d.d.slice(4, 6)}.${+d.d.slice(6)}</small></span>` : "";
    const why = x => K.why && K.why[x.code] ? ` <button class="link" data-why="p:${x.code}">${openWhy === "p:" + x.code ? "접기" : "왜?"}</button>` : "";
    $("#popList").innerHTML = rows.map(x => `<div class="r"><span class="rk">${x.rank}${mv(x)}</span>
      <span class="nm">${stockLink(x)}${why(x)}<span class="tg">${x.tags && x.tags.length ? esc(x.tags.join(", ")) : x.mkt}</span>${deal(x.deal)}</span>
      <span class="v ${cls(x.chg)}">${x.limit ? "상한가" + (x.limitT ? `<small class="sub"> ${x.limitT}</small>` : "") : pct(x.chg, 1)}</span><span class="v">${money(x.value)}</span></div>
      ${openWhy === "p:" + x.code ? `<div style="grid-column:1/-1">${whyPanel(x.code, x.name)}</div>` : ""}`).join("");
    const cnt = {};
    list.forEach(x => { const t = x.tags && x.tags[0]; if (t) cnt[t] = (cnt[t] || 0) + 1; });
    $("#popChips").innerHTML = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<span>${esc(t)}<b>${n}</b></span>`).join("");
  }
  $("#popSeg").onclick = e => { const b = e.target.closest("button"); if (!b) return; popSort = b.dataset.s; $$("#popSeg button").forEach(x => x.classList.toggle("on", x === b)); renderPop(); };

  /* ── 03-2 주도 테마 흐름 ── */
  const todayKey = () => (K && K.day) || "";
  function flowSnaps() {
    if (!flowDay || flowDay === todayKey()) return (K && K.themeFlow) || FLOWS[todayKey()] || [];
    return FLOWS[flowDay] || [];
  }
  function flowEvents() {
    if (!flowDay || flowDay === todayKey()) return (K && K.themeEvents) || [];
    return EVS[flowDay] || [];
  }
  function flowPulse(t) {
    const hist = !flowDay || flowDay === todayKey() ? (K && K.flowHist) || [] : ((ARCH && ARCH[flowDay] && ARCH[flowDay].korea.flowHist) || []);
    const i = hist.findIndex(h => h.t === t);
    const j = i >= 0 ? i : hist.reduce((a, h, k) => h.t <= t ? k : a, -1);
    if (j < 0) return "";
    const h = hist[j], p = hist[Math.max(0, j - 1)];
    const one = (m, lab) => { const f = h[m].foreign, o = h[m].inst, df = f - p[m].foreign, dof = o - p[m].inst;
      return `<span>${lab} 외국인 <b class="${cls(f)}">${f > 0 ? "+" : ""}${nf(f)}억</b>${j ? ` <small class="${cls(df)}">(5분 ${df > 0 ? "+" : ""}${nf(df)})</small>` : ""}, 기관 <b class="${cls(o)}">${o > 0 ? "+" : ""}${nf(o)}억</b>${j ? ` <small class="${cls(dof)}">(${dof > 0 ? "+" : ""}${nf(dof)})</small>` : ""}</span>`; };
    return `<div class="pulse">${one("kospi", "코스피")}${one("kosdaq", "코스닥")}<span>${h.t} 기준 지수 ${pct(h.kospi.chg)}, ${pct(h.kosdaq.chg)}</span></div>`;
  }
  function colorMap(snaps) {
    const tot = {};
    snaps.forEach(s => s.th.forEach(x => tot[x.n] = (tot[x.n] || 0) + x.m));
    const names = Object.keys(tot).sort((a, b) => tot[b] - tot[a]);
    const m = {}; names.forEach((n, i) => m[n] = PAL[Math.min(i, PAL.length - 1)]);
    return [m, names];
  }
  function renderFlow() {
    const days = [...new Set([todayKey(), ...Object.keys(FLOWS)])].filter(Boolean).sort().reverse();
    const sel = $("#flowDay");
    const want = days.map(d => `<option value="${d}">${dayLabel(d)}${d === todayKey() ? " 오늘" : ""}</option>`).join("");
    if (sel.dataset.k !== want) { sel.innerHTML = want; sel.dataset.k = want; }
    sel.value = flowDay || todayKey();
    const snaps = flowSnaps();
    if (!snaps.length) {
      $("#flowBand").innerHTML = ""; $("#flowLegend").innerHTML = ""; $("#flowRange").max = 0;
      $("#flowNow").innerHTML = `<div class="empty">장중 5분마다 판도를 남깁니다. 아직 기록이 없어요</div>`; renderEvents(); return;
    }
    const last = snaps.length - 1, idx = flowIdx == null || flowIdx > last ? last : flowIdx;
    const [col, names] = colorMap(snaps);
    // 띠: 시각마다 테마 비중 쌓기
    const W = 1000, H = 86, cw = W / snaps.length;
    let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`;
    snaps.forEach((s, i) => {
      let y = 0;
      s.th.forEach(x => { const h = x.sh / 100 * (H - 14); svg += `<rect x="${i * cw}" y="${y}" width="${cw + .5}" height="${h}" fill="${col[x.n]}" opacity="${i === idx ? 1 : .55}"><title>${s.t} ${esc(x.n)} ${x.sh}%</title></rect>`; y += h; });
      if (s.t.endsWith(":00")) svg += `<text x="${i * cw + 2}" y="${H - 2}" font-size="10" fill="#8b8698">${s.t.slice(0, 2)}시</text>`;
    });
    svg += `<rect x="${idx * cw}" y="0" width="${Math.max(cw, 3)}" height="${H - 14}" fill="none" stroke="#1c1a27" stroke-width="2"/></svg>`;
    $("#flowBand").innerHTML = svg;
    $("#flowLegend").innerHTML = names.slice(0, 8).map(n => `<span><i style="background:${col[n]}"></i>${esc(n)}</span>`).join("");
    const r = $("#flowRange"); r.max = last; r.value = idx;
    const s = snaps[idx], lim = (K && K.limitT) || {};
    $("#flowNow").innerHTML = `<div class="hd"><div><b>${s.t}</b> <span class="sub">${idx === last && (!flowDay || flowDay === todayKey()) ? "지금" : "지난 흐름"}, 상위 테마 대금 ${nf(s.total)}억</span></div><span class="sub">${idx + 1} / ${snaps.length}</span></div>
      ${flowPulse(s.t)}
      ${s.th.map((x, i) => `<div class="ft"><div class="top"><span class="rk">${i + 1}</span><b>${esc(x.n)} <span class="${cls(x.chg)} sub">${pct(x.chg)}</span></b>
        <span class="bar"><i style="width:${x.sh}%;background:${col[x.n]}"></i></span><span class="v"><b>${x.sh}%</b> ${nf(x.m)}억</span></div>
        ${x.news ? `<a class="nw" href="${esc(x.news[1])}" target="_blank" rel="noopener">${esc(x.news[0])} <span class="sub">${esc(x.news[2])}</span></a>` : ""}
        <div class="sts">${x.st.map(([c, n, chg, px, v, l]) => `<span><a href="${stockUrl(c)}" target="_blank" rel="noopener">${esc(n)}</a> <span class="${cls(chg)}">${l ? "상한가" + (lim[c] ? " " + lim[c] : "") : pct(chg)}</span> <span class="sub">${nf(px)}원, ${money(v)}</span></span>`).join("")}</div></div>`).join("")}`;
    renderEvents();
  }
  function goFlow(d) {
    const n = flowSnaps().length; if (!n) return;
    const cur = flowIdx == null ? n - 1 : flowIdx;
    flowIdx = Math.max(0, Math.min(n - 1, cur + d));
    if (flowIdx === n - 1) flowIdx = null;
    renderFlow();
  }
  $("#flowRange").oninput = e => { const n = flowSnaps().length; flowIdx = +e.target.value >= n - 1 ? null : +e.target.value; renderFlow(); };
  $("#flowPrev").onclick = () => goFlow(-1);
  $("#flowNext").onclick = () => goFlow(1);
  $("#flowDay").onchange = e => { flowDay = e.target.value === todayKey() ? "" : e.target.value; flowIdx = flowDay ? 0 : null; stopPlay(); renderFlow(); };
  $("#flowBand").onclick = e => {
    const svg = e.target.closest("svg"); if (!svg) return;
    const rc = svg.getBoundingClientRect(), n = flowSnaps().length;
    const i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - rc.left) / rc.width * n)));
    flowIdx = i === n - 1 ? null : i; renderFlow();
  };
  function stopPlay() { clearInterval(playT); playT = null; $("#flowPlay").textContent = "▶ 재생"; }
  $("#flowPlay").onclick = () => {
    if (playT) return stopPlay();
    flowIdx = 0; renderFlow(); $("#flowPlay").textContent = "■ 멈춤";
    playT = setInterval(() => { const n = flowSnaps().length; if (flowIdx == null || flowIdx >= n - 1) { flowIdx = null; renderFlow(); return stopPlay(); } goFlow(1); }, 450);
  };
  (() => { // 옆으로 밀어서 지난 흐름 보기
    let x0 = null;
    const el = $("#flowNow");
    el.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener("touchend", e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) goFlow(dx > 0 ? -1 : 1); });
    el.addEventListener("pointerdown", e => { if (e.pointerType === "mouse") x0 = e.clientX; });
    el.addEventListener("pointerup", e => { if (e.pointerType !== "mouse" || x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 60) goFlow(dx > 0 ? -1 : 1); });
    document.addEventListener("keydown", e => { if (view !== "radar" || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; if (e.key === "ArrowLeft") goFlow(-1); if (e.key === "ArrowRight") goFlow(1); });
  })();

  /* ── 03-3 테마 히스토리 ── */
  const KIND = { rank: "역전", flow: "유입", new: "신규", limit: "상한가", am: "오전 강세" };
  function evNews(e, snaps) {
    if (e.code && K && K.why && K.why[e.code] && K.why[e.code].news.length && !K.why[e.code].newsOld && (!flowDay || flowDay === todayKey())) {
      const n = K.why[e.code].news[0]; return [n.title, n.url, n.src];
    }
    if (e.theme) {
      const s = [...snaps].reverse().find(s => s.t <= e.t && s.th.some(x => x.n === e.theme && x.news));
      const x = s && s.th.find(x => x.n === e.theme); if (x && x.news) return x.news;
      const any = snaps.flatMap(s => s.th).find(x => x.n === e.theme && x.news); if (any) return any.news;
    }
    return null;
  }
  function evRow(e, snaps) {
    const n = evNews(e, snaps);
    const jump = snaps.findIndex(s => s.t === e.t);
    return `<div class="e"><span class="t">${e.t}</span><div><span class="k ${e.k}">${KIND[e.k] || ""}</span>${jump >= 0 ? `<a href="#" data-flowjump="${jump}" style="text-decoration:none">${esc(e.text)}</a>` : esc(e.text)}
      ${n ? `<a class="nw" href="${esc(n[1])}" target="_blank" rel="noopener">${esc(n[0])} <span>${esc(n[2])}</span></a>` : ""}</div></div>`;
  }
  function renderEvents() {
    const snaps = flowSnaps(), all = flowEvents().slice().reverse();
    const pick = all.filter(e => e.k !== "am" && (evFilter === "all" || (evFilter === "move" ? ["rank", "flow", "new"].includes(e.k) : e.k === "limit")));
    $("#evCount").textContent = `${pick.length}건`;
    const shown = evMore ? pick : pick.slice(0, 8);
    $("#evList").innerHTML = pick.length ? shown.map(e => evRow(e, snaps)).join("") + (pick.length > 8 ? `<button class="more" id="evMoreBtn">${evMore ? "접기" : `+${pick.length - 8}개 더 보기`}</button>` : "")
      : `<div class="empty">아직 기록된 변화가 없어요. 순위 역전, 30분 새 500억 넘는 유입, 상한가가 생기면 여기에 쌓입니다</div>`;
    const am = all.filter(e => e.k === "am");
    $("#amList").innerHTML = am.length ? am.map(e => evRow(e, snaps)).join("") : `<div class="sub">조건을 채운 종목이 아직 없어요</div>`;
    const lim = all.filter(e => e.k === "limit");
    $("#limList").innerHTML = lim.length ? lim.map(e => `<div class="e"><span class="t">${e.t}</span><div>${e.code ? `<a href="${stockUrl(e.code)}" target="_blank" rel="noopener" style="text-decoration:none;font-weight:600">${esc(e.name)}</a>` : ""} <span class="sub">${esc(e.theme || "")}</span></div></div>`).join("") : `<div class="sub">아직 없어요</div>`;
  }
  $("#evSeg").onclick = e => { const b = e.target.closest("button"); if (!b) return; evFilter = b.dataset.e; evMore = false; $$("#evSeg button").forEach(x => x.classList.toggle("on", x === b)); renderEvents(); };
  document.addEventListener("click", e => {
    if (e.target.id === "evMoreBtn") { evMore = !evMore; renderEvents(); return; }
    const j = e.target.closest("[data-flowjump]");
    if (j) { e.preventDefault(); stopPlay(); const n = flowSnaps().length; flowIdx = +j.dataset.flowjump === n - 1 ? null : +j.dataset.flowjump; renderFlow(); $("#flowBand").scrollIntoView({ behavior: "smooth", block: "center" }); }
  });
  function renderRadar() {
    renderPop(); if (!playT) renderFlow();
    const th = K && Array.isArray(K.themes) ? K.themes : [];
    $("#themes").innerHTML = th.length ? th.slice(0, 10).map((t, i) => {
      const lead = (t.stocks || []).find(s => s.chg > 0);
      return `<div class="th ${i < 2 ? "lead" : ""}">
        <div class="hd"><div><span class="rk">${String(i + 1).padStart(2, "0")}</span><b>${esc(t.name)}</b></div><span class="${cls(t.chg)} num">${pct(t.chg)}</span></div>
        <div class="meta">3% 넘게 오른 ${t.hotCount}종목에 <b>${money(t.money)}</b>, 상승 ${t.rise} 하락 ${t.fall} / ${t.total}${t.run > 1 ? `, <b class="up">${t.run}일째 상위권</b>` : ""}${t.alias && t.alias.length ? `<br>같은 흐름: ${t.alias.map(esc).join(", ")}` : ""}</div>
        ${lead ? `<div>${`<span class="tag acc">대장 ${esc(lead.name)}</span>`}${badges(lead.code)}</div>` : ""}
        <ul>${(t.stocks || []).slice(0, 5).map(s => `<li><span class="nm">${stockLink(s)}${K.why && K.why[s.code] ? `<button class="link" data-why="t${i}:${s.code}">${openWhy === `t${i}:${s.code}` ? "접기" : "왜?"}</button>` : ""}</span><span class="num ${cls(s.chg)}">${s.limit ? "상한가" : pct(s.chg, 1)}</span><span class="num">${money(s.value)}</span></li>`).join("")}</ul>
        ${lead ? `<button class="whybtn" data-why="t${i}:${lead.code}">${openWhy === `t${i}:${lead.code}` ? "접기" : "왜 움직였나: " + esc(lead.name)}</button>` : ""}
        ${(() => { const o = (t.stocks || []).slice(0, 5).find(s => openWhy === `t${i}:${s.code}`); return o ? whyPanel(o.code, o.name) : ""; })()}
      </div>`;
    }).join("") : `<div class="empty">테마 자료를 불러오는 중이에요</div>`;
    const top = K && Array.isArray(K.top) ? K.top : [];
    $("#valueTable").innerHTML = `<thead><tr><th>종목</th><th>등락률</th><th>거래대금</th><th>평소 대비</th><th>이어짐</th></tr></thead><tbody>` +
      top.map(s => {
        const st = K.streaks && K.streaks[s.code];
        const run = st ? [st.money >= 25 ? "1,000억+ 25일+" : st.money ? `1,000억+ ${st.money}일` : "", st.up >= 2 ? `상승 ${st.up}일` : ""].filter(Boolean).join(", ") : "";
        const why = K.why && K.why[s.code] ? ` <button class="link" data-why="v:${s.code}">${openWhy === "v:" + s.code ? "접기" : "왜?"}</button>` : "";
        return `<tr class="${st && st.ratio >= 3 ? "hot" : ""}"><td>${stockLink(s)} <span class="sub">${s.mkt}</span>${why}${openWhy === "v:" + s.code ? whyPanel(s.code, s.name) : ""}</td><td class="${cls(s.chg)}">${s.limit ? "상한가" : pct(s.chg)}</td><td>${money(s.value)}</td><td>${st && st.ratio ? nf(st.ratio, 1) + "배" : ""}</td><td class="sub">${run}</td></tr>`;
      }).join("") + "</tbody>";
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-why]");
    if (b) { openWhy = openWhy === b.dataset.why ? null : b.dataset.why; renderRadar(); return; }
    const a = e.target.closest("[data-idea-from]");
    if (a) { e.preventDefault(); const r = SMAP[a.dataset.ideaFrom]; showView("ideas"); openIdeaForm(null, r); return; }
    const g = e.target.closest("[data-go]");
    if (g) showView(g.dataset.go);
  });

  /* ═════════ 04 캘린더 ═════════ */
  const myEvents = () => (N.events || []).map(e => ({ ...e, mine: true, star: 3, kind: "내 일정" }));
  function renderCal() {
    const ev = (X.calendar || []).filter(e => e.star >= calStar).concat(myEvents()).filter(e => e.date >= todayISO());
    $$("#calSeg button").forEach(b => b.classList.toggle("on", +b.dataset.s === calStar));
    const by = {};
    ev.forEach(e => (by[e.date] = by[e.date] || []).push(e));
    const today = todayISO();
    $("#calList").innerHTML = Object.keys(by).length ? Object.keys(by).sort().map(d => {
      const dd = daysBetween(today, d);
      return `<div class="cal-day ${d === today ? "today" : ""}"><div class="dd">${md(d)}(${wd(d)})<small>${dd === 0 ? "오늘" : "D-" + dd}</small></div><div>${by[d].sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || (a.time || "99").localeCompare(b.time || "99")).map(e =>
        `<div class="ev ${e.mine ? "mine" : ""}"><span class="st">${e.mine ? "내" : "★".repeat(e.star)}</span><span class="tm">${e.time || ""}</span><span>${esc(e.title)}</span><span class="tag">${e.kind}</span>${e.forecast || e.previous ? `<span class="fc">예상 ${e.forecast || "-"} / 이전 ${e.previous || "-"}</span>` : ""}${e.mine ? `<button class="x" data-delev="${e.id}">지우기</button>` : ""}</div>`).join("")}</div></div>`;
    }).join("") : `<div class="empty">일정을 불러오는 중이에요</div>`;
  }
  $("#calSeg").onclick = e => { const b = e.target.closest("button"); if (b) { calStar = +b.dataset.s; renderCal(); } };
  $("#evDate").value = todayISO();
  $("#addEv").onsubmit = e => { e.preventDefault(); N.events.push({ id: uid(), date: $("#evDate").value, title: $("#evTitle").value.trim() }); $("#evTitle").value = ""; saveNotes(); renderCal(); };
  $("#calList").addEventListener("click", e => { const b = e.target.closest("[data-delev]"); if (b) { N.events = N.events.filter(x => x.id !== b.dataset.delev); saveNotes(); renderCal(); } });

  /* ═════════ 05 매크로 사전 ═════════ */
  function fmtVal(it, q) {
    if (it.mdd) return q && q.high1y ? nf((q.price / q.high1y - 1) * 100, 2) + "%" : "-";
    if (!q || q.price == null) return "-";
    switch (it.fmt) {
      case "pct2": return nf(q.price, 2) + "%"; case "pct3": return nf(q.price, 3) + "%";
      case "usd2": return "$" + nf(q.price, 2); case "usd0": return "$" + nf(q.price, 0);
      case "tril": return "$" + nf(q.price, 2) + "T"; default: return nf(q.price, 2);
    }
  }
  function subLine(it, q) {
    if (it.link && !it.src) return { t: it.sub, c: "" };
    if (!q || q.error) return { t: "자료 없음", c: "" };
    if (it.mdd) { const d = q.high1yTime ? new Date(q.high1yTime * 1000) : null; return { t: "1년 고점 " + nf(q.high1y, 2) + (d ? ", " + (d.getMonth() + 1) + "." + d.getDate() : ""), c: "" }; }
    if (it.bp) { const bp = Math.round((q.price - q.prevVal) * 100); return { t: (bp > 0 ? "▲" : bp < 0 ? "▼" : "") + Math.abs(bp) + "bp, " + q.date.slice(5).replace("-", "."), c: cls(bp) }; }
    if (it.pcr) return { t: `5일 평균 ${nf(q.avg5, 2)}, 주식만 ${nf(q.equity, 2)}`, c: "" };
    if (it.fmt === "tril") { const b = Math.round((q.price - q.prevVal) * 1000); return { t: (b > 0 ? "▲$" : b < 0 ? "▼$" : "$") + Math.abs(b) + "B 전주 대비", c: cls(b) }; }
    const c = q.chg; if (c == null) return { t: it.sub, c: "" };
    let t = (c > 0 ? "▲" : c < 0 ? "▼" : "") + nf(Math.abs(c), 2) + "%";
    if (it.bpFromChg) { const bp = (q.price - q.price / (1 + c / 100)) * 100; t = (bp > 0 ? "▲" : "▼") + nf(Math.abs(bp), 1) + "bp"; }
    return { t, c: cls(c) };
  }
  function nowRead(it, q) {
    // 지금 숫자를 흔히 쓰는 기준에 대 보기
    if (!q || q.price == null) return "";
    if (it.id === "vix") return q.price < 15 ? "15 아래, 시장이 편안한 편입니다." : q.price < 20 ? "15에서 20 사이, 보통 수준입니다." : q.price < 30 ? "20을 넘어 경계 구간입니다. 하락에 대비하는 수요가 늘었습니다." : "30을 넘어 공포 구간입니다.";
    if (it.mdd) { const d = (q.price / q.high1y - 1) * 100; return d > -5 ? "고점 근처입니다." : d > -10 ? "5%에서 10% 사이 눌림 구간입니다." : d > -20 ? "10% 넘게 빠져 흔히 말하는 조정 구간입니다." : "20% 넘게 빠져 흔히 말하는 약세장 구간입니다."; }
    if (it.id === "us10y" && q.chg != null) { const bp = (q.price - q.price / (1 + q.chg / 100)) * 100; return Math.abs(bp) >= 10 ? `하루 ${nf(Math.abs(bp), 1)}bp로 크게 움직였습니다.` : `하루 ${nf(Math.abs(bp), 1)}bp, 평범한 움직임입니다.`; }
    if (it.id === "usdkrw" && q.chg != null) return Math.abs(q.chg) >= 0.7 ? `하루 ${nf(Math.abs(q.chg), 2)}%, 큰 움직임입니다.` : `하루 ${nf(Math.abs(q.chg), 2)}%, 평범한 움직임입니다.`;
    if (it.pcr && q.avg5) return q.avg5 >= 1 ? "5일 평균이 1을 넘어 하락 대비가 많은 편입니다." : q.avg5 <= 0.75 ? "5일 평균이 낮아 낙관이 강한 편입니다." : "5일 평균이 중간 수준입니다.";
    return "";
  }
  function card(it) {
    const q = it.src ? Q[it.src] : null, s = subLine(it, q);
    const big = !it.mdd && q && q.chg != null && Math.abs(q.chg) >= 2;
    const val = it.link && !it.src ? "보러 가기" : fmtVal(it, q);
    return `<button class="mc${big ? " big" : ""}${openId === it.id ? " on" : ""}" data-id="${it.id}"><div class="nm">${it.name}${N.dict[it.id] ? "<i>메모</i>" : ""}</div><div class="v ${it.mdd ? "" : s.c}">${val}</div><div class="s ${s.c}">${s.t}</div></button>`;
  }
  function sparkSvg(arr) {
    if (!arr || arr.length < 2) return "";
    const w = 600, h = 90, p = 4, mn = Math.min(...arr), mx = Math.max(...arr), r = mx - mn || 1;
    const pts = arr.map((v, i) => [p + i * (w - 2 * p) / (arr.length - 1), h - p - (v - mn) / r * (h - 2 * p)]);
    const d = pts.map((x, i) => (i ? "L" : "M") + x[0].toFixed(1) + " " + x[1].toFixed(1)).join("");
    const col = arr[arr.length - 1] >= arr[0] ? "#e03131" : "#1c64f2";
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="${d} L${w - p} ${h} L${p} ${h}Z" fill="${col}" opacity=".07"/><path d="${d}" fill="none" stroke="${col}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function detail(it) {
    const q = it.src ? Q[it.src] : null, arr = q && q.spark;
    const per = it.src === "pcr" ? "최근 거래일" : it.src === "hy" ? "최근 1년" : it.src === "netliq" ? "최근 60주" : "최근 1년 종가";
    const sp = arr ? `<div class="spark">${sparkSvg(arr)}<div class="cap"><span>${per}</span><span>저 ${nf(Math.min(...arr), 2)} · 고 ${nf(Math.max(...arr), 2)}</span></div></div>` : "";
    const nr = nowRead(it, q);
    return `<div class="detail" id="detail">
      <div class="top"><div><h4>${it.name}</h4><div class="sub">${it.sub}${it.src && q ? ", 지금 " + fmtVal(it, q) : ""}</div></div><button class="ghost" id="close">접기</button></div>
      ${sp}
      <div class="sec">
        ${nr ? `<div class="box wide now"><b>지금 숫자 읽기</b>${nr}</div>` : ""}
        ${it.note ? `<div class="box wide tip"><b>안내</b>${it.note}</div>` : ""}
        <div class="box wide"><b>이게 뭔가요</b>${it.what}</div>
        <div class="box upb"><b>${it.mdd ? "0%에 가까우면" : "오르면"}</b>${it.up}</div>
        <div class="box dnb"><b>${it.mdd ? "깊어지면" : "내리면"}</b>${it.down}</div>
        <div class="box wide"><b>국장과 연결</b>${it.kr}</div>
        <div class="box wide tip"><b>공부 포인트</b>${it.tip}</div>
      </div>
      ${it.link ? `<div class="links"><a href="${it.link}" target="_blank" rel="noopener">${it.linkLabel} ↗</a></div>` : ""}
      <div class="fld" style="margin-top:12px"><label>내 메모</label><textarea id="dictMemo" placeholder="이 지표에 대해 내가 알게 된 것">${esc(N.dict[it.id] || "")}</textarea></div>
    </div>`;
  }
  function renderDict() {
    const box = $("#macro");
    if (document.activeElement && document.activeElement.id === "dictMemo") return;
    box.innerHTML = GROUPS.map(g => `<section class="grp"><h3>${g.name}</h3><div class="gd">${g.desc}</div><div class="grid">${g.items.map(card).join("")}</div></section>`).join("") +
      `<p class="note">하루 2% 넘게 움직인 지표에는 '큰 움직임' 표시가 붙어요. 카드를 누르면 해설이 펼쳐져요</p>`;
    if (!openId) return;
    const c = box.querySelector(`.mc[data-id="${openId}"]`); if (!c) return;
    const grid = c.parentElement, cards = [...grid.children], cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const idx = cards.indexOf(c), end = Math.min(cards.length - 1, Math.floor(idx / cols) * cols + cols - 1);
    cards[end].insertAdjacentHTML("afterend", detail(items[openId]));
    $("#close").onclick = () => { openId = null; renderDict(); };
    $("#dictMemo").oninput = e => { N.dict[openId] = e.target.value; saveNotes(); };
  }
  $("#macro").addEventListener("click", e => {
    const c = e.target.closest(".mc"); if (!c) return;
    openId = openId === c.dataset.id ? null : c.dataset.id; renderDict();
    if (openId) $("#detail").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  /* ═════════ 06 투자 아이디어 ═════════ */
  const STATUS = { watch: "관찰", entry: "진입 대기", hold: "보유", closed: "종료", drop: "폐기" };
  const RESULT = { hit: "맞음", miss: "틀림", mixed: "반반" };
  function ideaNow(i) { return priceOf(i.code) ?? (i.manualPrice ? +i.manualPrice : null); }
  function ideaRet(i) {
    const now = i.status === "closed" && i.closePrice ? +i.closePrice : ideaNow(i);
    return now && i.basePrice ? (now / i.basePrice - 1) * 100 : null;
  }
  function renderIdeas() {
    const groups = { live: ["watch", "entry", "hold"], closed: ["closed"], drop: ["drop"], all: Object.keys(STATUS) };
    const counts = k => N.ideas.filter(i => groups[k].includes(i.status)).length;
    $("#ideaSeg").innerHTML = [["live", "진행 중"], ["closed", "종료"], ["drop", "폐기"], ["all", "전체"]].map(([k, l]) => `<button data-f="${k}" class="${ideaFilter === k ? "on" : ""}">${l} ${counts(k)}</button>`).join("");
    const list = N.ideas.filter(i => groups[ideaFilter].includes(i.status)).sort((a, b) => b.created.localeCompare(a.created));
    $("#ideaList").innerHTML = list.length ? list.map(ideaCard).join("") : `<div class="empty" style="grid-column:1/-1">아직 없어요. "+ 새 아이디어"로 첫 아이디어를 적어 보세요. 테마 레이더의 "왜 움직였나"에서도 바로 적을 수 있어요</div>`;
  }
  function ideaCard(i) {
    const now = ideaNow(i), r = ideaRet(i), days = daysBetween(i.created.slice(0, 10), todayISO());
    let bar = "";
    if (i.stop && i.target && now) {
      const lo = Math.min(+i.stop, i.basePrice, now) * 0.98, hi = Math.max(+i.target, i.basePrice, now) * 1.02, pos = v => ((v - lo) / (hi - lo) * 100).toFixed(1) + "%";
      bar = `<div class="bar"><i style="left:${pos(now)}"></i><span style="left:${pos(+i.stop)}">손절 ${nf(i.stop)}</span><span style="left:${pos(i.basePrice)};top:-18px">기록 ${nf(i.basePrice)}</span><span style="left:${pos(+i.target)}">목표 ${nf(i.target)}</span></div>`;
    }
    const kv = [["가설", i.thesis], ["근거", i.evidence], ["촉매, 일정", i.catalyst], ["들어갈 조건", i.entry], ["틀렸다고 볼 때", i.invalid]].filter(([, v]) => v);
    return `<div class="idea">
      <div class="top"><div><h4>${esc(i.title || i.name)}</h4><div class="who">${i.code ? `<a href="${stockUrl(i.code)}" target="_blank" rel="noopener">${esc(i.name)}</a> ` : esc(i.name || "")} · ${md(i.created.slice(0, 10))} 기록, ${days}일째 · <span class="tag ${i.status === "hold" ? "acc" : ""}">${STATUS[i.status]}</span>${i.result ? ` <span class="tag ${i.result === "hit" ? "ok" : i.result === "miss" ? "hot" : ""}">${RESULT[i.result]}</span>` : ""}</div></div>
        <div class="ret num ${cls(r)}">${r == null ? "-" : pct(r, 1)}<small>${nf(i.basePrice)} → ${nf(i.status === "closed" && i.closePrice ? i.closePrice : now)}</small></div></div>
      ${bar}
      <dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}${i.conviction ? `<dt>확신</dt><dd>${"●".repeat(i.conviction)}${"○".repeat(5 - i.conviction)}</dd>` : ""}${i.lesson ? `<dt>배운 점</dt><dd>${esc(i.lesson)}</dd>` : ""}</dl>
      ${(i.tags || []).length ? `<div>${i.tags.map(t => `<span class="tag">#${esc(t)}</span>`).join("")}</div>` : ""}
      ${(i.updates || []).length ? `<div class="tl">${i.updates.map(u => `<div><small>${md(u.t.slice(0, 10))}${u.price ? ", " + nf(u.price) : ""}</small>${esc(u.text)}</div>`).join("")}</div>` : ""}
      <div class="acts">
        <button class="ghost" data-iact="note" data-id="${i.id}">경과 메모</button>
        ${["watch", "entry"].includes(i.status) ? `<button class="ghost" data-iact="hold" data-id="${i.id}">보유 시작</button>` : ""}
        ${["watch", "entry", "hold"].includes(i.status) ? `<button class="ghost" data-iact="close" data-id="${i.id}">종료하고 복기</button><button class="ghost" data-iact="drop" data-id="${i.id}">폐기</button>` : ""}
        <button class="ghost" data-iact="edit" data-id="${i.id}">고치기</button>
        <button class="ghost danger" data-iact="del" data-id="${i.id}">지우기</button>
      </div></div>`;
  }
  function openIdeaForm(idea, stockRow) {
    editIdea = idea ? idea.id : null;
    const i = idea || { status: "watch", conviction: 3, tags: [] };
    if (stockRow) { i.code = stockRow[0]; i.name = stockRow[1]; i.basePrice = stockRow[2]; }
    const box = $("#ideaForm"); box.hidden = false;
    box.innerHTML = `<div class="form">
      <div class="card-h"><h3>${idea ? "아이디어 고치기" : "새 투자 아이디어"}</h3><span class="sub">기록하는 순간의 가격이 기준이 돼요</span></div>
      <div class="row">
        <div class="ac full" style="grid-column:span 2"><label>종목 (국내는 검색, 해외는 이름만)</label><input id="fName" value="${esc(i.name || "")}" placeholder="종목명이나 코드"><input type="hidden" id="fCode" value="${i.code || ""}"></div>
        <div><label>기록 가격</label><input id="fBase" type="number" step="any" value="${i.basePrice ?? ""}"></div>
        <div><label>상태</label><select id="fStatus">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${i.status === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="full"><label>한 줄 제목</label><input id="fTitle" value="${esc(i.title || "")}" placeholder="예: 보안 투자 늘면 수주 늘어날 대장주"></div>
        <div class="full"><label>가설: 왜 오를까 (또는 내릴까)</label><textarea id="fThesis">${esc(i.thesis || "")}</textarea></div>
        <div class="full"><label>근거: 숫자, 기사, 수급</label><textarea id="fEvidence">${esc(i.evidence || "")}</textarea></div>
        <div class="full" style="grid-column:span 2"><label>촉매, 일정</label><input id="fCatalyst" value="${esc(i.catalyst || "")}" placeholder="예: 12.10 실적 발표"></div>
        <div class="full" style="grid-column:span 2"><label>들어갈 조건</label><input id="fEntry" value="${esc(i.entry || "")}" placeholder="예: 20일선 지지 확인"></div>
        <div class="full"><label>틀렸다고 볼 때 (꼭 적기)</label><input id="fInvalid" value="${esc(i.invalid || "")}" placeholder="예: 외국인 3일 연속 매도 또는 손절가 이탈"></div>
        <div><label>목표가</label><input id="fTarget" type="number" step="any" value="${i.target ?? ""}"></div>
        <div><label>손절가</label><input id="fStop" type="number" step="any" value="${i.stop ?? ""}"></div>
        <div><label>확신 (1에서 5)</label><select id="fConv">${[1, 2, 3, 4, 5].map(n => `<option ${+i.conviction === n ? "selected" : ""}>${n}</option>`).join("")}</select></div>
        <div><label>해외 종목 현재가 (직접)</label><input id="fManual" type="number" step="any" value="${i.manualPrice ?? ""}"></div>
        <div class="full"><label>태그 (쉼표로)</label><input id="fTags" value="${esc((i.tags || []).join(", "))}" placeholder="예: 보안, 정책, 단기"></div>
      </div>
      <div class="foot"><button class="ghost" id="fCancel">취소</button><button class="primary" id="fSave">저장</button></div></div>`;
    bindAutocomplete($("#fName"), r => { $("#fName").value = r[1]; $("#fCode").value = r[0]; if (!idea) $("#fBase").value = r[2]; });
    $("#fName").addEventListener("input", () => { $("#fCode").value = ""; });
    $("#fCancel").onclick = () => { box.hidden = true; editIdea = null; };
    $("#fSave").onclick = () => {
      const v = id => $(id).value.trim();
      const obj = idea || { id: uid(), created: new Date(Date.now() + 9 * 3600e3).toISOString(), updates: [] };
      Object.assign(obj, {
        name: v("#fName"), code: v("#fCode") || null, basePrice: +v("#fBase") || null, status: v("#fStatus"), title: v("#fTitle"),
        thesis: v("#fThesis"), evidence: v("#fEvidence"), catalyst: v("#fCatalyst"), entry: v("#fEntry"), invalid: v("#fInvalid"),
        target: +v("#fTarget") || null, stop: +v("#fStop") || null, conviction: +v("#fConv"), manualPrice: +v("#fManual") || null,
        tags: v("#fTags").split(",").map(s => s.trim()).filter(Boolean),
      });
      if (!obj.name && !obj.title) { alert("종목이나 제목 중 하나는 적어 주세요"); return; }
      if (!idea) N.ideas.push(obj);
      saveNotes(); box.hidden = true; editIdea = null; ideaFilter = ["closed", "drop"].includes(obj.status) ? obj.status === "drop" ? "drop" : "closed" : "live"; renderIdeas();
    };
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  $("#newIdea").onclick = () => openIdeaForm(null);
  $("#ideaSeg").onclick = e => { const b = e.target.closest("button"); if (b) { ideaFilter = b.dataset.f; renderIdeas(); } };
  $("#ideaList").addEventListener("click", e => {
    const b = e.target.closest("[data-iact]"); if (!b) return;
    const i = N.ideas.find(x => x.id === b.dataset.id); if (!i) return;
    const now = ideaNow(i), stamp = new Date(Date.now() + 9 * 3600e3).toISOString();
    switch (b.dataset.iact) {
      case "note": { const t = prompt("경과 메모 (무엇이 바뀌었나)"); if (t) { i.updates.push({ t: stamp, text: t, price: now }); } break; }
      case "hold": { i.status = "hold"; const p = prompt("실제 들어간 가격 (기록 가격을 바꾸려면 입력, 그대로면 비워 두기)", ""); if (p && +p) i.basePrice = +p; i.updates.push({ t: stamp, text: "보유 시작", price: i.basePrice }); break; }
      case "close": {
        const p = prompt("끝낸 가격", now ?? ""); if (p === null) return;
        const r = prompt("결과: 맞음 / 틀림 / 반반", ""); if (r === null) return;
        const l = prompt("배운 점 한 줄 (복기에 쌓여요)", "") || "";
        i.status = "closed"; i.closePrice = +p || now; i.closedAt = stamp; i.result = r.includes("맞") ? "hit" : r.includes("틀") ? "miss" : "mixed"; i.lesson = l;
        i.updates.push({ t: stamp, text: `종료, ${RESULT[i.result]}${l ? ": " + l : ""}`, price: i.closePrice }); break;
      }
      case "drop": { const l = prompt("폐기 이유 (예: 가설이 깨진 뉴스)", ""); if (l === null) return; i.status = "drop"; i.lesson = l; i.updates.push({ t: stamp, text: "폐기" + (l ? ": " + l : ""), price: now }); break; }
      case "edit": openIdeaForm(i); return;
      case "del": if (!confirm("이 아이디어를 지울까요? 되돌릴 수 없어요")) return; N.ideas = N.ideas.filter(x => x.id !== i.id); break;
    }
    saveNotes(); renderIdeas();
  });

  /* ═════════ 07 투자 일지 ═════════ */
  let jDate = todayISO();
  const MOODS = ["차분", "자신감", "조급", "불안", "욕심", "후회"];
  function snapLine(s) {
    if (!s) return "";
    return `<div class="snap"><span class="tag">코스피 ${nf(s.kospi, 2)} <b class="${cls(s.kchg)}">${pct(s.kchg)}</b></span><span class="tag">코스닥 <b class="${cls(s.qchg)}">${pct(s.qchg)}</b></span><span class="tag">외국인 <b class="${cls(s.foreign)}">${sgn(s.foreign)}억</b></span>${s.theme ? `<span class="tag acc">${esc(s.theme)}${s.leader ? ", " + esc(s.leader) : ""}</span>` : ""}${s.usdkrw ? `<span class="tag">원/달러 ${nf(s.usdkrw, 1)}</span>` : ""}</div>`;
  }
  function renderJournal() {
    $("#jDate").value = jDate;
    const e = N.journal[jDate] || { trades: [], answers: {}, memos: {} };
    const isToday = jDate === todayISO();
    $("#jInfo").textContent = isToday ? "오늘 일지, 그날 시장 숫자가 자동으로 붙어요" : `${md(jDate)}(${wd(jDate)}) 일지`;
    const ans = Object.entries(e.answers || {}).filter(([, v]) => v);
    const memos = Object.entries(e.memos || {}).filter(([, v]) => v);
    const ML = { brief: "1분 시황 메모", flow: "수급 메모", theme: "테마 메모", cal: "일정 메모" };
    $("#jEditor").innerHTML = `<div class="card">
      ${snapLine(e.snap || (isToday ? snapshot() : null))}
      <div class="fld"><label>오늘 장 한 줄</label><textarea data-j="oneLine" placeholder="예: 반도체가 빠진 자리를 보안주가 채운 날">${esc(e.oneLine || "")}</textarea></div>
      <div class="fld"><label>내가 본 것, 알게 된 것</label><textarea data-j="saw" style="min-height:90px">${esc(e.saw || "")}</textarea></div>
      <div class="fld"><label>매매 기록</label>
        <table class="trades"><thead><tr><th style="width:24%">종목</th><th>구분</th><th>가격</th><th>수량</th><th>이유</th><th></th></tr></thead><tbody id="tRows">
        ${(e.trades || []).map((t, k) => `<tr data-k="${k}"><td class="ac"><input data-t="name" value="${esc(t.name)}"></td><td><select data-t="side"><option ${t.side === "매수" ? "selected" : ""}>매수</option><option ${t.side === "매도" ? "selected" : ""}>매도</option></select></td><td><input data-t="price" type="number" step="any" value="${t.price ?? ""}"></td><td><input data-t="qty" type="number" step="any" value="${t.qty ?? ""}"></td><td><input data-t="reason" value="${esc(t.reason || "")}"></td><td><button class="x link" data-tdel="${k}">×</button></td></tr>`).join("")}
        </tbody></table><button class="ghost" id="tAdd" style="margin-top:6px">+ 매매 한 줄</button></div>
      <div class="fld"><label>그때 마음</label><div class="moods">${MOODS.map(m => `<button data-mood="${m}" class="${e.mood === m ? "on" : ""}">${m}</button>`).join("")}</div></div>
      <div class="two"><div class="fld"><label>잘한 점</label><textarea data-j="good">${esc(e.good || "")}</textarea></div><div class="fld"><label>아쉬운 점</label><textarea data-j="bad">${esc(e.bad || "")}</textarea></div></div>
      <div class="fld"><label>내일 볼 것</label><textarea data-j="tomorrow">${esc(e.tomorrow || "")}</textarea></div>
      ${ans.length ? `<div class="fld"><label>복기 질문 답</label>${ans.map(([q, a]) => `<div class="box" style="margin-bottom:6px"><b>${esc(q)}</b>${esc(a)}</div>`).join("")}</div>` : ""}
      ${memos.length ? `<div class="fld"><label>예전 메모</label>${memos.map(([k, a]) => `<div class="box" style="margin-bottom:6px"><b>${ML[k] || k}</b>${esc(a)}</div>`).join("")}</div>` : ""}
      ${jDate !== todayISO() || N.journal[jDate] ? `<div style="text-align:right"><button class="ghost danger" id="jDel">이날 일지 지우기</button></div>` : ""}
    </div>`;
    const ed = $("#jEditor");
    const upd = fn => { const en = jEntry(jDate); fn(en); touchToday(en); saveNotes(); };
    $$("textarea[data-j]", ed).forEach(ta => ta.oninput = () => upd(en => (en[ta.dataset.j] = ta.value)));
    $$("[data-mood]", ed).forEach(b => b.onclick = () => { upd(en => (en.mood = en.mood === b.dataset.mood ? null : b.dataset.mood)); renderJournal(); });
    $("#tAdd").onclick = () => { upd(en => en.trades.push({ name: "", code: null, side: "매수", price: null, qty: null, reason: "" })); renderJournal(); };
    $$("#tRows tr", ed).forEach(tr => {
      const k = +tr.dataset.k;
      $$("[data-t]", tr).forEach(inp => inp.oninput = () => upd(en => { const t = en.trades[k]; t[inp.dataset.t] = inp.type === "number" ? (+inp.value || null) : inp.value; if (inp.dataset.t === "name") t.code = null; }));
      bindAutocomplete($("[data-t=name]", tr), r => { $("[data-t=name]", tr).value = r[1]; upd(en => { en.trades[k].name = r[1]; en.trades[k].code = r[0]; if (!en.trades[k].price) en.trades[k].price = r[2]; }); renderJournal(); });
    });
    $$("[data-tdel]", ed).forEach(b => b.onclick = () => { upd(en => en.trades.splice(+b.dataset.tdel, 1)); renderJournal(); });
    const del = $("#jDel"); if (del) del.onclick = () => { if (confirm(`${md(jDate)} 일지를 지울까요?`)) { delete N.journal[jDate]; saveNotes(); renderJournal(); } };

    const days = Object.keys(N.journal).sort().reverse();
    $("#jList").innerHTML = days.length ? days.slice(0, 40).map(d => { const x = N.journal[d]; return `<button class="jl ${d === jDate ? "on" : ""}" data-jd="${d}"><b>${md(d)}(${wd(d)})${x.snap ? ` <span class="${cls(x.snap.kchg)}">${pct(x.snap.kchg, 1)}</span>` : ""}${x.mood ? ", " + x.mood : ""}</b>${esc((x.oneLine || x.saw || Object.values(x.answers || {})[0] || "(내용 없음)").slice(0, 46))}</button>`; }).join("") : `<div class="sub">아직 일지가 없어요</div>`;
    $$("[data-jd]").forEach(b => b.onclick = () => { jDate = b.dataset.jd; renderJournal(); });
  }
  $("#jDate").onchange = e => { jDate = e.target.value || todayISO(); renderJournal(); };

  /* ═════════ 08 복기 ═════════ */
  function renderReview() {
    const days = Object.keys(N.journal).sort();
    let streak = 0; { const set = new Set(days); let d = new Date(todayISO() + "T00:00:00+09:00"); for (let i = 0; i < 400; i++) { const iso = new Date(d - i * 864e5 + 9 * 3600e3).toISOString().slice(0, 10); const w = new Date(iso + "T00:00:00+09:00").getDay(); if (w === 0 || w === 6) continue; if (set.has(iso)) streak++; else if (iso !== todayISO()) break; } }
    const closed = N.ideas.filter(i => i.status === "closed"), hits = closed.filter(i => i.result === "hit").length;
    const rets = closed.map(ideaRet).filter(r => r != null);
    const live = N.ideas.filter(i => ["watch", "entry", "hold"].includes(i.status));
    const st = (n, v, s, c = "") => `<div class="stat"><div class="n">${n}</div><div class="v num ${c}">${v}</div><div class="s">${s}</div></div>`;
    const avg = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : null;
    $("#rvStats").innerHTML = st("일지 쓴 날", days.length + "일", `평일 연속 ${streak}일`) + st("진행 중 아이디어", live.length + "개", `전체 ${N.ideas.length}개`) +
      st("종료한 아이디어", closed.length + "개", `폐기 ${N.ideas.filter(i => i.status === "drop").length}개`) + st("적중률", closed.length ? Math.round(hits / closed.length * 100) + "%" : "-", `맞음 ${hits} / ${closed.length}`) +
      st("종료 평균 수익률", avg == null ? "-" : pct(avg, 1), "기록 가격 기준", cls(avg));

    const nearest = back => { const target = new Date(Date.now() + 9 * 3600e3 - back * 864e5).toISOString().slice(0, 10); return days.filter(d => d <= target).pop(); };
    const thenBox = (label, d) => {
      if (!d) return `<div class="then"><h5>${label}</h5><div class="sub">그 무렵 일지가 아직 없어요. 오늘 일지를 쓰면 ${label}에 여기서 다시 만나요</div></div>`;
      const e = N.journal[d], s = e.snap, nowK = K && K.kospi ? K.kospi.price : null;
      return `<div class="then"><h5>${label}: ${md(d)}(${wd(d)})</h5>${snapLine(s)}
        ${e.oneLine ? `<div><b>그날 한 줄</b> ${esc(e.oneLine)}</div>` : ""}${e.tomorrow ? `<div><b>그때 볼 것이라 한 것</b> ${esc(e.tomorrow)}</div>` : ""}${e.mood ? `<div><b>마음</b> ${e.mood}</div>` : ""}
        ${s && nowK ? `<div class="sub" style="margin-top:6px">코스피는 그 뒤 ${nf(s.kospi, 2)}에서 ${nf(nowK, 2)}, <b class="${cls(nowK - s.kospi)}">${pct((nowK / s.kospi - 1) * 100)}</b></div>` : ""}
        <button class="link" data-jgo="${d}">일지 열기 →</button></div>`;
    };
    $("#rvThen").innerHTML = thenBox("1주 전", nearest(7)) + thenBox("1달 전", nearest(30));

    const trades = [];
    days.forEach(d => (N.journal[d].trades || []).forEach(t => { if (t.name) trades.push({ ...t, d }); }));
    $("#rvTrades").innerHTML = trades.length ? `<thead><tr><th>날짜</th><th class="l">종목</th><th>구분</th><th>매매가</th><th>지금</th><th>그 뒤</th><th class="l">그때 이유</th></tr></thead><tbody>` +
      trades.reverse().slice(0, 40).map(t => { const now = t.code ? priceOf(t.code) : null, r = now && t.price ? (now / t.price - 1) * 100 : null; const good = r == null ? "" : t.side === "매수" ? cls(r) : cls(-r);
        return `<tr><td>${md(t.d)}</td><td class="l">${t.code ? `<a href="${stockUrl(t.code)}" target="_blank" rel="noopener">${esc(t.name)}</a>` : esc(t.name)}</td><td>${t.side}</td><td>${nf(t.price)}</td><td>${nf(now)}</td><td class="${good}">${r == null ? "-" : pct(r, 1)}${r != null && t.side === "매도" ? (r > 0 ? " 판 뒤 오름" : " 잘 팜") : ""}</td><td class="l sub">${esc(t.reason || "")}</td></tr>`; }).join("") + "</tbody>"
      : `<tbody><tr><td class="sub">투자 일지에 매매를 적으면 여기서 그 뒤 가격과 비교돼요</td></tr></tbody>`;

    const done = N.ideas.filter(i => ["closed", "drop"].includes(i.status));
    $("#rvIdeas").innerHTML = done.length ? `<thead><tr><th class="l">아이디어</th><th>결과</th><th>수익률</th><th>기간</th><th class="l">배운 점</th></tr></thead><tbody>` +
      done.map(i => `<tr><td class="l">${esc(i.title || i.name)}</td><td>${i.status === "drop" ? "폐기" : RESULT[i.result] || "-"}</td><td class="${cls(ideaRet(i))}">${pct(ideaRet(i), 1)}</td><td>${daysBetween(i.created.slice(0, 10), (i.closedAt || i.updates.slice(-1)[0]?.t || i.created).slice(0, 10))}일</td><td class="l sub">${esc(i.lesson || "")}</td></tr>`).join("") + "</tbody>"
      : `<tbody><tr><td class="sub">아이디어를 종료하거나 폐기하면 결과와 배운 점이 여기에 쌓여요</td></tr></tbody>`;
    doSearch();
  }
  function doSearch() {
    const q = ($("#rvSearch").value || "").trim().toLowerCase(), out = [];
    if (q) {
      Object.keys(N.journal).sort().reverse().forEach(d => { const e = N.journal[d]; const txt = [e.oneLine, e.saw, e.good, e.bad, e.tomorrow, ...Object.values(e.answers || {}), ...Object.values(e.memos || {}), ...(e.trades || []).map(t => t.name + " " + t.reason), e.snap && e.snap.theme].join(" "); if (txt.toLowerCase().includes(q)) out.push(`<div class="found" data-jgo="${d}"><b>일지 ${md(d)}</b>${esc(cut(txt, q))}</div>`); });
      N.ideas.forEach(i => { const txt = [i.title, i.name, i.thesis, i.evidence, i.lesson, (i.tags || []).join(" ")].join(" "); if (txt.toLowerCase().includes(q)) out.push(`<div class="found" data-go="ideas"><b>아이디어</b>${esc(i.title || i.name)}, ${esc(cut(txt, q))}</div>`); });
    }
    $("#rvFound").innerHTML = q ? (out.join("") || `<div class="sub">찾은 기록이 없어요</div>`) : "";
  }
  const cut = (t, q) => { const i = t.toLowerCase().indexOf(q); return (i > 30 ? "…" : "") + t.slice(Math.max(0, i - 30), i + 60).replace(/\s+/g, " ") + "…"; };
  $("#rvSearch").oninput = doSearch;
  document.addEventListener("click", e => { const b = e.target.closest("[data-jgo]"); if (b) { jDate = b.dataset.jgo; showView("journal"); } });

  /* ═════════ 화면 전환, 그리기 ═════════ */
  function fillNotes() {
    $$("details[data-notes]").forEach(d => { const n = KR_NOTES[d.dataset.notes]; if (n) d.insertAdjacentHTML("beforeend", "<dl>" + n.map(([t, b]) => `<dt>${t}</dt><dd>${b}</dd>`).join("") + "</dl>"); });
  }
  function showView(v) {
    if (!VIEWS[v]) v = "today";
    view = v; localStorage.setItem("hn:view", v);
    $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
    $$("section[data-view]").forEach(s => (s.hidden = s.dataset.view !== v));
    $("#crumb").textContent = VIEWS[v][0]; $("#title").textContent = VIEWS[v][1];
    renderAll(true); window.scrollTo(0, 0);
  }
  $("#nav").onclick = e => { const b = e.target.closest("button[data-v]"); if (b) showView(b.dataset.v); };
  $("#mktSeg").onclick = e => { const b = e.target.closest("button"); if (b) { mkt = b.dataset.m; renderFlow(); } };
  function typing() { const a = document.activeElement; return a && /TEXTAREA|INPUT|SELECT/.test(a.tagName); }
  function renderAll(force) {
    if (!force && typing()) return; // 쓰는 중엔 화면을 다시 그리지 않음
    const hasData = K && K.kospi;
    if (view === "today" && hasData) renderToday();
    if (view === "flow" && hasData) renderFlow();
    if (view === "radar" && hasData) renderRadar();
    if (view === "cal") renderCal();
    if (view === "dict") renderDict();
    if (view === "ideas" && $("#ideaForm").hidden) renderIdeas();
    if (view === "journal") renderJournal();
    if (view === "review") renderReview();
  }

  /* ═════════ 자료 불러오기 ═════════ */
  const b64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  async function openEnc(url, pw) {
    const env = await fetch(url + "?t=" + Date.now(), { cache: "no-store" }).then(r => { if (!r.ok) throw new Error("http"); return r.json(); });
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
    const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(env.salt), iterations: env.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(env.iv) }, k, b64(env.ct))));
  }
  const PWKEY = "ms:pw";
  const getPw = () => sessionStorage.getItem(PWKEY) || localStorage.getItem(PWKEY);
  async function fetchAll() {
    if (LOCAL) return fetch("/api/all", { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null);
    const pw = getPw(); return pw ? openEnc("data.enc", pw).catch(() => null) : null;
  }
  async function load() {
    if (past) return;
    const dot = $("#dot"), st = $("#stamp");
    const P = await fetchAll();
    if (past) return;
    if (!P || P.loading) { st.textContent = LOCAL ? (P && P.loading ? "첫 자료 모으는 중" : "서버가 꺼져 있어요") : "자료를 못 받았어요"; dot.className = "dot off"; if (P && P.loading) setTimeout(load, 8000); return; }
    K = P.korea; Q = P.quotes || {}; X = P.extra || {}; indexStocks();
    const d = new Date(P._fetched * 1000);
    st.textContent = `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    dot.className = "dot";
    const e = N.journal[todayISO()]; if (e) touchToday(e);
    renderAll();
  }
  let ARCH = null;
  async function loadHistory() {
    const A = LOCAL ? await fetch("/api/archive").then(r => r.json()).catch(() => ({})) : await openEnc("archive.enc", getPw()).catch(() => ({}));
    ARCH = A.days || {}; FLOWS = A.themeFlow || {}; EVS = A.themeEvents || {};
    if (view === "radar" && K) renderFlow();
    const days = Object.keys(ARCH || {}).sort().reverse();
    $("#daySel").innerHTML = `<option value="">실시간</option>` + days.map(d => `<option value="${d}">${dayLabel(d)} 장마감</option>`).join("");
  }
  $("#daySel").onchange = e => {
    const d = e.target.value;
    if (!d) { past = false; load(); return; }
    const snap = ARCH && ARCH[d]; if (!snap) return;
    past = true; K = snap.korea; Q = snap.quotes || {};
    $("#stamp").textContent = dayLabel(d) + " 기록 보는 중"; $("#dot").className = "dot past";
    renderAll(true);
  };
  $("#reload").onclick = () => { if (!past) load(); };

  async function start() {
    await loadNotes();
    showView(view);
    load(); loadHistory();
    setInterval(load, LOCAL ? 60000 : 180000);
  }
  fillNotes();
  if (LOCAL) start();
  else if (getPw()) openEnc("data.enc", getPw()).then(start).catch(() => { localStorage.removeItem(PWKEY); sessionStorage.removeItem(PWKEY); $("#lock").hidden = false; });
  else $("#lock").hidden = false;
  $("#lockForm").onsubmit = async e => {
    e.preventDefault();
    const pw = $("#pw").value.trim();
    $("#lockErr").textContent = "확인하는 중";
    try {
      await openEnc("data.enc", pw);
      ($("#remember").checked ? localStorage : sessionStorage).setItem(PWKEY, pw);
      $("#lock").hidden = true; $("#lockErr").textContent = ""; start();
    } catch (err) { $("#lockErr").textContent = "비밀번호가 맞지 않아요"; }
  };
})();
