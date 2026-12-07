/* 호호주주 스터디 노트 - 화면 */
(function () {
  let K = null, Q = {}, X = {}, past = false, calStar = 1, openWhy = null, tab = localStorage.getItem("ms:tab") || "brief", mkt = "kospi", openId = null;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const items = {};
  GROUPS.forEach(g => g.items.forEach(it => (items[it.id] = it)));

  /* ───── 숫자 ───── */
  const nf = (v, d = 0) => v == null || isNaN(v) ? "-" : Number(v).toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const sgn = (v, d = 0) => v == null ? "-" : (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), d);
  const cls = v => v > 0 ? "up" : v < 0 ? "down" : "";
  const eok = m => m / 100; // 백만원 → 억
  const money = m => { const e = eok(m); return e >= 10000 ? nf(e / 10000, 1) + "조" : nf(e) + "억"; };
  const pct = (v, d = 2) => (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), d) + "%";
  const moved = (v, done) => v > 0 ? `${nf(v, 2)}% 올라${done ? "" : " 있고"}` : v < 0 ? `${nf(-v, 2)}% 내려${done ? "" : " 있고"}` : "보합이고";
  const stockLink = (s, label) => `<a href="https://m.stock.naver.com/domestic/stock/${s.code}/total" target="_blank" rel="noopener">${label || s.name}</a>`;
  const kstHM = ts => { const d = new Date((ts + 9 * 3600) * 1000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const dayLabel = d => d ? `${+d.slice(4, 6)}.${+d.slice(6, 8)}` : "";

  /* ───── 상관계수(커플링) ───── */
  function corr(a, b) {
    const n = Math.min(a.length, b.length);
    if (n < 5) return null;
    const ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
    let sab = 0, sa = 0, sb = 0;
    for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; }
    return sa && sb ? sab / Math.sqrt(sa * sb) : null;
  }
  const coupWord = r => r == null ? ["기록 부족", ""] : r >= 0.5 ? ["높음", "up"] : r >= 0.2 ? ["보통", ""] : r > -0.2 ? ["낮음", ""] : ["역상관", "down"];

  /* ───── 선 그래프 ───── */
  function lineChart(series, o) {
    const W = 900, H = 200, L = 46, R = 10, T = 10, B = 22;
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
      g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${Math.abs(v) < step / 1e6 ? "#c9ccd2" : "#eef0ec"}" />`;
      g += `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#9aa0a8">${o.yfmt(v)}</text>`;
    }
    (o.xticks || []).forEach(([v, lb]) => { g += `<text x="${x(v)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#9aa0a8">${lb}</text>`; });
    const paths = series.map(s => {
      const d = s.pts.map((p, i) => (i ? "L" : "M") + x(p[0]).toFixed(1) + " " + y(p[1]).toFixed(1)).join("");
      const last = s.pts[s.pts.length - 1];
      return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>` +
        (last ? `<circle cx="${x(last[0])}" cy="${y(last[1])}" r="3.5" fill="${s.color}"/>` : "");
    }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}${paths}</svg>`;
  }
  function niceStep(r) { const p = 10 ** Math.floor(Math.log10(r || 1)), f = r / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; }
  const timeTicks = () => [10, 11, 12, 13, 14, 15].map(h => [h * 60, h + "시"]);

  /* ───── 메모 ───── */
  function bindMemos() {
    const day = (K && K.day) || "today";
    $$("textarea[data-memo]").forEach(ta => {
      const key = `ms:${ta.dataset.memo}:${day}`;
      if (document.activeElement !== ta) ta.value = localStorage.getItem(key) || "";
      let tm;
      ta.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { localStorage.setItem(key, ta.value); ta.parentElement.querySelector(".saved").textContent = "저장됨"; }, 400); };
    });
  }
  function fillNotes() {
    $$("details[data-notes]").forEach(d => {
      d.insertAdjacentHTML("beforeend", "<dl>" + KR_NOTES[d.dataset.notes].map(([t, b]) => `<dt>${t}</dt><dd>${b}</dd>`).join("") + "</dl>");
    });
  }

  /* ───── 거래대금 띠 ───── */
  function renderTicker() {
    const top = (K && Array.isArray(K.top)) ? K.top.slice(0, 10) : [];
    $("#ticker").innerHTML = `<span class="lb">거래대금</span>` + (top.length ? top.map((s, i) =>
      `<a class="tk" href="https://m.stock.naver.com/domestic/stock/${s.code}/total" target="_blank" rel="noopener"><em>${i + 1}</em><b>${esc(s.name)}</b><i>${money(s.value)}</i><span class="${cls(s.chg)}">${s.limit ? "상한가" : pct(s.chg, 1)}</span></a>`).join("") : `<span class="note">불러오는 중</span>`);
  }

  /* ───── 1분 시황 ───── */
  const actor = { personal: "개인", foreign: "외국인", inst: "기관" };
  function flowSentence(f, market) {
    const arr = Object.keys(actor).map(k => ({ k, v: f[k] })).filter(a => a.v != null).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
    if (!arr.length) return "";
    const [m, ...rest] = arr;
    return `${market}에서 ${actor[m.k]}이 ${nf(Math.abs(m.v))}억 ${m.v < 0 ? "순매도" : "순매수"}했고, ` +
      rest.map(a => Math.abs(a.v) < 10 ? `${actor[a.k]}은 거의 0` : `${actor[a.k]}은 ${nf(Math.abs(a.v))}억 ${a.v < 0 ? "순매도" : "순매수"}`).join(", ") + "입니다";
  }

  function renderBrief() {
    if (!K || !K.kospi || K.kospi.error) { $("#brief").innerHTML = `<li><span></span>국장 자료를 아직 못 받았어요</li>`; return; }
    const kp = K.kospi, kq = K.kosdaq, done = kp.status !== "OPEN";
    const I = K.intraday || {};
    $("#briefTime").textContent = (past ? dayLabel(K.day) + " 장마감 기록" : done ? dayLabel(K.day) + " 장마감" : dayLabel(K.day) + " 장중 " + (kp.time || "").slice(11, 16));
    const fx = Q.usdkrw || {};
    $("#briefKpi").innerHTML = [
      ["코스피", nf(kp.price, 2), pct(kp.chg), cls(kp.chg)],
      ["코스닥", nf(kq.price, 2), pct(kq.chg), cls(kq.chg)],
      ["외국인 코스피", sgn(kp.flow.foreign) + "억", "기관 " + sgn(kp.flow.inst) + " · 개인 " + sgn(kp.flow.personal), cls(kp.flow.foreign)],
      ["원/달러", nf(fx.price, 2), fx.chg != null ? pct(fx.chg) : "", cls(fx.chg)],
    ].map(([n, v, s, c]) => `<div class="kpi"><div class="n">${n}</div><div class="v num ${n.startsWith("외국인") ? c : c}">${v}</div><div class="s num ${n.startsWith("외국인") ? "" : c}">${s}</div></div>`).join("");

    const lines = [];
    // 지수
    const mv = (v, x) => done
      ? (v > 0 ? `${nf(v, 2)}% 오른 ${x}에 마감` : v < 0 ? `${nf(-v, 2)}% 내린 ${x}에 마감` : `보합인 ${x}에 마감`)
      : (v > 0 ? `${nf(v, 2)}% 올라 ${x}에 있` : v < 0 ? `${nf(-v, 2)}% 내려 ${x}에 있` : `보합인 ${x}에 있`);
    let idx = `코스피는 ${mv(kp.chg, nf(kp.price, 2))}${done ? "했" : ""}고, 코스닥은 ${mv(kq.chg, nf(kq.price, 2))}${done ? "했" : ""}습니다.`;
    const ik = I.kospi || {};
    if (ik.high && kp.price) {
      const fromHi = (kp.price / ik.high - 1) * 100, fromLo = (kp.price / ik.low - 1) * 100;
      if (fromHi <= -1) idx += ` 코스피 장중 고점 ${nf(ik.high, 2)}에서 ${nf(-fromHi, 1)}% 밀린 자리입니다.`;
      else if (fromLo >= 1) idx += ` 코스피 장중 저점 ${nf(ik.low, 2)}에서 ${nf(fromLo, 1)}% 올라온 자리입니다.`;
    }
    lines.push(["지수", idx]);
    // 수급
    lines.push(["수급", flowSentence(kp.flow, "코스피") + ". " + flowSentence(kq.flow, "코스닥") + "."]);
    // 돈
    const top = Array.isArray(K.top) ? K.top : [];
    if (top.length) {
      const t3 = top.slice(0, 3);
      let s = `거래대금 1위는 ${stockLink(t3[0])} ${money(t3[0].value)}로 ${t3[0].chg >= 0 ? nf(t3[0].chg, 1) + "% 올랐고" : nf(-t3[0].chg, 1) + "% 내렸고"}, ` +
        t3.slice(1).map(x => `${stockLink(x)} ${money(x.value)}`).join(", ") + " 순입니다.";
      const hot = top.filter(x => x.chg >= 15);
      if (hot.length) s += ` 상위 30종목 가운데 15% 넘게 오른 종목은 ${hot.slice(0, 3).map(x => stockLink(x)).join(", ")}${hot.length > 3 ? " 등 " + hot.length + "개" : ""}입니다.`;
      lines.push(["돈 몰린 곳", s]);
    }
    // 테마
    const th = Array.isArray(K.themes) ? K.themes : [];
    if (th.length) {
      const lead = t => (t.stocks || []).find(s => s.chg > 0);
      const a = th[0], la = lead(a);
      let s = `돈이 가장 많이 몰린 테마는 ${esc(a.name)}로, 3% 넘게 오른 ${a.hotCount}개 종목에 ${money(a.money)}가 들어왔습니다.`;
      if (la) s += ` 대장주는 ${stockLink(la)}로 ${la.limit ? "상한가" : nf(la.chg, 1) + "% 상승"}입니다.`;
      if (th[1]) { const lb = lead(th[1]); s += ` 두 번째는 ${esc(th[1].name)}${lb ? ", 대장주 " + stockLink(lb) : ""}입니다.`; }
      if (a.run > 1) s += ` 이 테마는 ${a.run}일째 상위 5위 안에 있습니다.`;
      lines.push(["주도 테마", s]);
    }
    // 외국인 종목
    const fs = X.foreignStocks;
    if (fs && fs.buy && fs.buy.length) {
      lines.push(["외국인 종목", `${dayLabel(fs.bizdate)} 외국인은 ${fs.buy.slice(0, 2).map(r => `${esc(r.name)} ${nf(r.f1)}억`).join(", ")} 순으로 많이 샀고, ${fs.sell.slice(0, 2).map(r => `${esc(r.name)} ${nf(-r.f1)}억`).join(", ")} 순으로 많이 팔았습니다.`]);
    }
    // 바깥
    const nqp = I.nq && I.nq.pts && I.nq.pts.length ? I.nq.pts[I.nq.pts.length - 1][1] : null;
    const ext = [];
    const ud = v => `${nf(Math.abs(v), 2)}% ${v > 0 ? "상승" : v < 0 ? "하락" : "보합"}`;
    if (Q.nasdaq) ext.push(`나스닥은 ${ud(Q.nasdaq.chg)}`);
    if (Q.sox) ext.push(`반도체지수 SOX는 ${ud(Q.sox.chg)}`);
    let es = ext.length ? "직전 미국장은 " + ext.join(", ") + "으로 마감했습니다." : "";
    if (nqp != null) es += ` 지금 나스닥선물은 ${nqp >= 0 ? nf(nqp, 2) + "% 올라" : nf(-nqp, 2) + "% 내려"} 있습니다.`;
    if (fx.price) es += ` 원/달러는 ${nf(fx.price, 1)}원입니다.`;
    lines.push(["바깥", es]);
    // 체크
    const flags = [];
    if (Q.sox && Math.abs(Q.sox.chg) >= 3) flags.push(`SOX ${nf(Math.abs(Q.sox.chg), 1)}% ${Q.sox.chg > 0 ? "급등" : "급락"}`);
    if (Q.vix && (Q.vix.price >= 20 || Q.vix.chg >= 10)) flags.push(`VIX ${nf(Q.vix.price, 1)}`);
    if (fx.chg != null && Math.abs(fx.chg) >= 0.5) flags.push(`환율 ${fx.chg > 0 ? "급등" : "급락"} ${nf(Math.abs(fx.chg), 2)}%`);
    if (Math.abs(kp.flow.foreign) >= 5000) flags.push(`외국인 코스피 ${nf(Math.abs(kp.flow.foreign))}억 ${kp.flow.foreign < 0 ? "순매도" : "순매수"}`);
    if (Math.abs(kp.chg) >= 2) flags.push(`코스피 ${nf(Math.abs(kp.chg), 1)}% ${kp.chg > 0 ? "급등" : "급락"}`);
    if (Q.us10y && Q.us10y.chg != null) { const bp = (Q.us10y.price - Q.us10y.price / (1 + Q.us10y.chg / 100)) * 100; if (Math.abs(bp) >= 8) flags.push(`미국채 10년 ${nf(Math.abs(bp), 0)}bp ${bp > 0 ? "급등" : "급락"}`); }
    const hotBig = top.filter(x => x.chg >= 15 && eok(x.value) >= 2000).length;
    if (hotBig) flags.push(`2,000억 넘는 급등주 ${hotBig}개`);
    lines.push(["체크할 점", `<div class="flags">${flags.length ? flags.map(f => `<span class="flag">${f}</span>`).join("") : `<span class="flag calm">평소보다 큰 움직임 없음</span>`}</div>`]);
    $("#brief").innerHTML = lines.map(([l, t]) => `<li><span>${l}</span><div>${t}</div></li>`).join("");
  }

  /* ───── 지수·수급 ───── */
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
    ].map(([n, v, s, c]) => `<div class="kpi"><div class="n">${n}</div><div class="v num ${c}">${v}</div><div class="s num ${c}">${s}</div></div>`).join("");

    // 장중 그래프: 오늘 09:00 ~ 15:30 (KST)
    const main = (im.pts || []).map(([t, v]) => [kstHM(t), v]).filter(p => p[0] >= 540 && p[0] <= 935);
    const nqs = (nq.pts || []).filter(([t]) => !im.pts || !im.pts.length || (t >= im.pts[0][0] - 300 && t <= im.pts[im.pts.length - 1][0] + 300)).map(([t, v]) => [kstHM(t), v]).filter(p => p[0] >= 540 && p[0] <= 935);
    $("#intraChart").innerHTML = lineChart([{ pts: nqs, color: "#c08a2b" }, { pts: main, color: "#1d2129" }],
      { xmin: 540, xmax: 930, xticks: timeTicks(), yfmt: v => (v > 0 ? "+" : "") + v.toFixed(1) + "%", zero: true, empty: "장중 자료가 아직 없어요" });

    // 커플링
    const ret = pts => { const m = {}; for (let i = 1; i < pts.length; i++) m[pts[i][0]] = pts[i][1] - pts[i - 1][1]; return m; };
    const rm = ret(main), rn = ret(nqs), ks = Object.keys(rm).filter(k => k in rn);
    const rNq = corr(ks.map(k => rm[k]), ks.map(k => rn[k]));
    const hist = (K.flowHist || []).map(h => h[mkt]).filter(Boolean);
    const dif = key => hist.slice(1).map((h, i) => h[key] - hist[i][key]);
    const di = dif("idx");
    const cells = [["나스닥선물", rNq], ["외국인", corr(di, dif("foreign"))], ["기관", corr(di, dif("inst"))], ["개인", corr(di, dif("personal"))]];
    $("#coup").innerHTML = cells.map(([n, r]) => { const [w, c] = coupWord(r); return `<div>${name}와 ${n}<b class="${c}">${w}${r != null ? ` <span style="font-size:12px;color:#9aa0a8;font-weight:500">${r.toFixed(2)}</span>` : ""}</b></div>`; }).join("");

    // 수급 표
    const f = M.flow;
    const last = hist[hist.length - 1];
    const ago = (() => { if (!hist.length) return null; const [h, m] = K.flowHist[K.flowHist.length - 1].t.split(":").map(Number); const target = h * 60 + m - 30; let pick = null; K.flowHist.forEach(x => { const [a, b] = x.t.split(":").map(Number); if (a * 60 + b <= target) pick = x[mkt]; }); return pick; })();
    const hours = (K.flowHist || []).filter(x => x.t.endsWith(":00") && +x.t.slice(0, 2) >= 10);
    const cols = ["personal", "foreign", "inst"];
    let tb = `<thead><tr><th></th><th>개인</th><th>외국인</th><th>기관</th></tr></thead><tbody>`;
    tb += `<tr><td>지금</td>${cols.map(c => `<td class="${cls(f[c])}"><b>${sgn(f[c])}</b></td>`).join("")}</tr>`;
    if (ago) tb += `<tr><td>최근 30분</td>${cols.map(c => `<td class="${cls(f[c] - ago[c])}">${sgn(f[c] - ago[c])}</td>`).join("")}</tr>`;
    hours.forEach(h => { tb += `<tr><td>${+h.t.slice(0, 2)}시</td>${cols.map(c => `<td>${sgn(h[mkt][c])}</td>`).join("")}</tr>`; });
    $("#flowTable").innerHTML = tb + "</tbody>";
    $("#flowCap").textContent = `${name}, ${dayLabel(f.bizdate)} ${past ? "장마감 기록" : "기준"}${hist.length ? `, 서버 기록 ${hist.length}개` : ""}`;
    const fs = (K.flowHist || []).map(x => { const [a, b] = x.t.split(":").map(Number); return [a * 60 + b, x[mkt]]; });
    $("#flowChart").innerHTML = fs.length >= 2 ? lineChart([
      { pts: fs.map(([t, h]) => [t, h.personal]), color: "#e5383b" },
      { pts: fs.map(([t, h]) => [t, h.foreign]), color: "#2f6fe4" },
      { pts: fs.map(([t, h]) => [t, h.inst]), color: "#3bb273" },
    ], { xmin: 540, xmax: 930, xticks: timeTicks(), yfmt: v => sgn(Math.round(v)), zero: true })
      : `<div class="empty">시간별 수급 그래프는 서버가 장중에 켜져 있는 동안 5분마다 기록이 쌓이면 그려집니다. 지금 기록 ${fs.length}개</div>`;
  }

  /* ───── 주도테마 ───── */
  const enc = encodeURIComponent;
  function linkSet(name) {
    const tg = (X.tg || []).map(ch => `<a href="https://t.me/s/${ch}?q=${enc(name)}" target="_blank" rel="noopener">텔레그램 ${ch}</a>`).join("");
    return `<div class="links">
      <a href="https://search.naver.com/search.naver?where=news&sort=1&query=${enc(name)}" target="_blank" rel="noopener">네이버 뉴스</a>
      <a href="https://www.google.com/search?q=${enc(name + " 특징주")}&tbm=nws" target="_blank" rel="noopener">구글 뉴스</a>
      <a href="https://yeouidonews.com/?q=${enc(name)}" target="_blank" rel="noopener">여의도뉴스</a>${tg}</div>`;
  }
  function badges(code) {
    const st = K && K.streaks && K.streaks[code];
    if (!st) return "";
    const b = [];
    if (st.money >= 1) b.push(`<span class="bdg ${st.money >= 2 && st.money < 25 ? "hot" : ""}">돈 ${st.money >= 25 ? "25일+" : st.money + "일째"}</span>`);
    if (st.up >= 2) b.push(`<span class="bdg hot">상승 ${st.up}일째</span>`);
    if (st.ratio) b.push(`<span class="bdg ${st.ratio >= 2 ? "hot" : ""}">평소 ${nf(st.ratio, 1)}배</span>`);
    return b.join("");
  }
  function whyPanel(code, name) {
    const w = (K && K.why && K.why[code]) || { news: [], tg: [] };
    const fmtDt = d => d ? `${+d.slice(4, 6)}.${+d.slice(6, 8)} ${d.slice(8, 10)}:${d.slice(10, 12)}` : "";
    const st = K.streaks && K.streaks[code];
    const hist = st && st.last5 ? `<h5>최근 5거래일 거래대금</h5><div class="num" style="font-size:12px">${st.last5.map(([d, v, c]) => `${d.replace("-", ".")} <b>${nf(v)}억</b> <span class="${cls(c)}">${pct(c, 1)}</span>`).join(" · ")}</div>` : "";
    return `<div class="why">
      <h5>네이버 기사</h5>${w.news.length ? w.news.map(n => `<a href="${n.url}" target="_blank" rel="noopener">${esc(n.title)}<span class="src">${esc(n.office || "")} ${fmtDt(n.dt)}</span></a>`).join("") : `<div class="note">최근 기사 없음</div>`}
      <h5>텔레그램 최근 언급</h5>${w.tg.length ? w.tg.map(t => `<a href="${t.url}" target="_blank" rel="noopener">${esc(t.text)}<span class="src">${t.ch} ${t.dt.slice(5, 10).replace("-", ".")}</span></a>`).join("") : `<div class="note">최근 나흘 안 언급 없음</div>`}
      ${hist}
      ${linkSet(name)}
    </div>`;
  }
  function renderTheme() {
    const th = K && Array.isArray(K.themes) ? K.themes : [];
    $("#themes").innerHTML = th.length ? th.slice(0, 10).map((t, i) => {
      const lead = (t.stocks || []).find(s => s.chg > 0);
      return `<div class="th">
      <div class="hd"><div><span class="rk">${i < 2 ? "주도" + (i + 1) : i + 1}</span><b>${esc(t.name)}</b></div><span class="${cls(t.chg)} num">${pct(t.chg)}</span></div>
      ${t.alias && t.alias.length ? `<div class="alias" style="margin-top:4px">같은 흐름: ${t.alias.map(esc).join(", ")}</div>` : ""}
      <div class="meta">3%↑ ${t.hotCount}종목에 ${money(t.money)} · 상승 ${t.rise} 하락 ${t.fall} / 전체 ${t.total}${t.run > 1 ? ` · <b class="up">${t.run}일째 상위권</b>` : ""}</div>
      ${lead ? `<div class="badges"><span class="bdg">대장주 ${esc(lead.name)}</span>${badges(lead.code)}</div>` : ""}
      <ul>${(t.stocks || []).slice(0, 5).map(s => `<li>${stockLink(s, esc(s.name))}<span class="num ${cls(s.chg)}">${s.limit ? "상한가" : pct(s.chg, 1)}</span><span class="num">${money(s.value)}</span></li>`).join("")}</ul>
      ${lead ? `<button class="whybtn" data-why="${lead.code}" data-name="${esc(lead.name)}">${openWhy === lead.code ? "▲ 접기" : "▼ 왜 움직였나 (" + esc(lead.name) + ")"}</button>${openWhy === lead.code ? whyPanel(lead.code, lead.name) : ""}` : ""}
    </div>`;
    }).join("") : `<div class="empty">테마 자료를 불러오는 중이에요</div>`;
    const top = K && Array.isArray(K.top) ? K.top : [];
    $("#valueTable").innerHTML = `<thead><tr><th>#</th><th>종목</th><th>등락률</th><th>거래대금</th><th>연속</th></tr></thead><tbody>` +
      top.map((s, i) => {
        const st = K.streaks && K.streaks[s.code];
        const run = st ? [st.money >= 25 ? "돈 25+" : st.money ? "돈 " + st.money : "", st.up >= 2 ? "↑" + st.up : ""].filter(Boolean).join(" ") : "";
        return `<tr class="${s.chg >= 15 && eok(s.value) >= 2000 ? "y" : ""}"><td>${i + 1}</td><td>${stockLink(s, esc(s.name))}${K.why && K.why[s.code] ? ` <button class="whybtn" style="padding:0" data-why="${s.code}" data-name="${esc(s.name)}">왜?</button>` : ""}${openWhy === s.code && !th.slice(0, 10).some(t => (t.stocks || []).find(x => x.chg > 0)?.code === s.code) ? whyPanel(s.code, s.name) : ""}</td><td class="${cls(s.chg)}">${s.limit ? "상한가" : pct(s.chg)}</td><td>${money(s.value)}</td><td style="color:#9aa0a8;font-size:12px">${run}</td></tr>`;
      }).join("") + "</tbody>";
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-why]");
    if (!b) return;
    openWhy = openWhy === b.dataset.why ? null : b.dataset.why;
    renderTheme();
  });

  /* ───── 외국인 수급 ───── */
  function fTable(rows, key) {
    return `<thead><tr><th>#</th><th>종목</th><th>${key === "f1" ? "외국인" : "5일 합"}</th><th>${key === "f1" ? "기관" : "산 날"}</th></tr></thead><tbody>` +
      rows.map((r, i) => `<tr><td>${i + 1}</td><td>${stockLink(r, esc(r.name))}</td><td class="${cls(r[key])}">${sgn(r[key])}</td><td>${key === "f1" ? `<span class="${cls(r.o1)}">${sgn(r.o1)}</span>` : r.fdays + "/5"}</td></tr>`).join("") + "</tbody>";
  }
  function renderForeign() {
    const fd = X.foreignDays || {}, days = Object.keys(fd).sort().reverse();
    const sum = (m, n) => days.slice(0, n).reduce((a, d) => a + ((fd[d][m] || {}).foreign || 0), 0);
    let h = `<table class="ftable num"><thead><tr><th></th><th>코스피 외국인</th><th>코스닥 외국인</th></tr></thead><tbody>`;
    days.slice(0, 7).forEach(d => { h += `<tr><td>${dayLabel(d)}${fd[d].final ? "" : " 장중"}</td><td class="${cls(fd[d].kospi.foreign)}">${sgn(fd[d].kospi.foreign)}</td><td class="${cls(fd[d].kosdaq.foreign)}">${sgn(fd[d].kosdaq.foreign)}</td></tr>`; });
    if (days.length >= 2) h += `<tr><td>${Math.min(5, days.length)}일 누적</td><td class="${cls(sum("kospi", 5))}"><b>${sgn(sum("kospi", 5))}</b></td><td class="${cls(sum("kosdaq", 5))}"><b>${sgn(sum("kosdaq", 5))}</b></td></tr>`;
    if (days.length >= 6) h += `<tr><td>${Math.min(20, days.length)}일 누적</td><td class="${cls(sum("kospi", 20))}"><b>${sgn(sum("kospi", 20))}</b></td><td class="${cls(sum("kosdaq", 20))}"><b>${sgn(sum("kosdaq", 20))}</b></td></tr>`;
    h += "</tbody></table>";
    if (days.length < 5) h += `<div class="note">시장 전체 외국인 기록은 ${days.length}일째 쌓는 중입니다. 5일이 지나면 누적 흐름이 보입니다</div>`;
    $("#fMarket").innerHTML = h;
    const fs = X.foreignStocks;
    if (!fs) { ["#fBuy", "#fSell", "#fBuy5", "#fSell5"].forEach(id => ($(id).innerHTML = "")); $("#fNote").textContent = "종목별 외국인 자료를 불러오는 중이에요"; return; }
    $("#fBuy").innerHTML = fTable(fs.buy.slice(0, 10), "f1");
    $("#fSell").innerHTML = fTable(fs.sell.slice(0, 10), "f1");
    $("#fBuy5").innerHTML = fTable(fs.buy5, "f5");
    $("#fSell5").innerHTML = fTable(fs.sell5, "f5");
    $("#fNote").textContent = `${dayLabel(fs.bizdate)} 기준, 거래대금과 시가총액 상위 ${fs.count}종목 대상. 금액은 순매수 수량 곱하기 종가로 어림한 값`;
  }

  /* ───── 일정 ───── */
  function renderCal() {
    const ev = (X.calendar || []).filter(e => e.star >= calStar);
    $$("#calSeg button").forEach(b => b.classList.toggle("on", +b.dataset.s === calStar));
    const by = {};
    ev.forEach(e => (by[e.date] = by[e.date] || []).push(e));
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const wd = "일월화수목금토";
    $("#calList").innerHTML = Object.keys(by).length ? Object.keys(by).sort().map(d => {
      const dt = new Date(d + "T00:00:00+09:00"), dd = Math.round((dt - new Date(today + "T00:00:00+09:00")) / 864e5);
      return `<div class="cal-day ${d === today ? "today" : ""}"><div class="dd">${+d.slice(5, 7)}.${+d.slice(8)}(${wd[dt.getDay()]})<small>${dd === 0 ? "오늘" : "D-" + dd}</small></div><div>${by[d].map(e =>
        `<div class="ev"><span class="st">${"★".repeat(e.star)}</span><span class="tm">${e.time || ""}</span><span>${esc(e.title)}</span><span class="kd">${e.kind}</span>${e.forecast || e.previous ? `<span class="fc">예상 ${e.forecast || "-"} / 이전 ${e.previous || "-"}</span>` : ""}</div>`).join("")}</div></div>`;
    }).join("") : `<div class="empty">일정을 불러오는 중이에요</div>`;
  }
  $("#calSeg").onclick = e => { const b = e.target.closest("button"); if (b) { calStar = +b.dataset.s; renderCal(); } };

  /* ───── 매크로 카드 ───── */
  function fmtVal(it, q) {
    if (it.mdd) return q && q.high1y ? nf((q.price / q.high1y - 1) * 100, 2) + "%" : "-";
    if (!q || q.price == null) return "-";
    switch (it.fmt) {
      case "pct2": return nf(q.price, 2) + "%";
      case "pct3": return nf(q.price, 3) + "%";
      case "usd2": return "$" + nf(q.price, 2);
      case "usd0": return "$" + nf(q.price, 0);
      case "tril": return "$" + nf(q.price, 2) + "T";
      default: return nf(q.price, 2);
    }
  }
  function subLine(it, q) {
    if (it.link && !it.src) return { t: it.sub, c: "" };
    if (!q || q.error) return { t: "자료 없음", c: "" };
    if (it.mdd) { const d = q.high1yTime ? new Date(q.high1yTime * 1000) : null; return { t: "1년 고점 " + nf(q.high1y, 2) + (d ? " (" + (d.getMonth() + 1) + "." + d.getDate() + ")" : ""), c: "" }; }
    if (it.bp) { const bp = Math.round((q.price - q.prevVal) * 100); return { t: (bp > 0 ? "▲" : bp < 0 ? "▼" : "") + Math.abs(bp) + "bp · " + q.date.slice(5).replace("-", "."), c: cls(bp) }; }
    if (it.pcr) return { t: `5일 평균 ${nf(q.avg5, 2)} · 주식 ${nf(q.equity, 2)} · ${q.date.slice(5).replace("-", ".")}`, c: "" };
    if (it.fmt === "tril") { const b = Math.round((q.price - q.prevVal) * 1000); return { t: (b > 0 ? "▲$" : b < 0 ? "▼$" : "$") + Math.abs(b) + "B 전주 대비 · " + q.date.slice(5).replace("-", "."), c: cls(b) }; }
    const c = q.chg;
    if (c == null) return { t: it.sub, c: "" };
    let t = (c > 0 ? "▲" : c < 0 ? "▼" : "") + nf(Math.abs(c), 2) + "%";
    if (it.bpFromChg) { const bp = (q.price - q.price / (1 + c / 100)) * 100; t = (bp > 0 ? "▲" : "▼") + nf(Math.abs(bp), 1) + "bp"; }
    return { t, c: cls(c) };
  }
  function card(it) {
    const q = it.src ? Q[it.src] : null, s = subLine(it, q);
    const big = !it.mdd && q && q.chg != null && Math.abs(q.chg) >= 3;
    const val = it.link && !it.src ? "보러 가기" : fmtVal(it, q);
    const memo = localStorage.getItem("ms:memo:" + it.id) ? "<i>메모</i>" : "";
    return `<button class="card${big ? " hl" : ""}${openId === it.id ? " on" : ""}" data-id="${it.id}"><div class="nm">${it.name}${memo}</div><div class="v ${it.mdd ? "" : s.c}">${val}</div><div class="s ${s.c}">${s.t}</div></button>`;
  }
  function sparkSvg(arr) {
    if (!arr || arr.length < 2) return "";
    const w = 600, h = 90, p = 4, mn = Math.min(...arr), mx = Math.max(...arr), r = mx - mn || 1;
    const pts = arr.map((v, i) => [p + i * (w - 2 * p) / (arr.length - 1), h - p - (v - mn) / r * (h - 2 * p)]);
    const d = pts.map((x, i) => (i ? "L" : "M") + x[0].toFixed(1) + " " + x[1].toFixed(1)).join("");
    const col = arr[arr.length - 1] >= arr[0] ? "#e5383b" : "#2f6fe4";
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="${d} L${w - p} ${h} L${p} ${h}Z" fill="${col}" opacity=".07"/><path d="${d}" fill="none" stroke="${col}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function detail(it) {
    const q = it.src ? Q[it.src] : null, arr = q && q.spark;
    const per = it.src === "pcr" ? "최근 거래일 (일간)" : it.src === "hy" ? "최근 1년 (일간)" : it.src === "netliq" ? "최근 60주 (주간)" : "최근 1년 (일간 종가)";
    const sp = arr ? `<div class="spark">${sparkSvg(arr)}<div class="cap"><span>${per}</span><span>저 ${nf(Math.min(...arr), 2)} · 고 ${nf(Math.max(...arr), 2)}</span></div></div>` : "";
    const memo = localStorage.getItem("ms:memo:" + it.id) || "";
    const t = new Date();
    return `<div class="detail" id="detail">
      <div class="top"><div><h4>${it.name}</h4><div class="sub">${it.sub}${it.src && q ? " · 지금 " + fmtVal(it, q) : ""}</div></div><button class="x" id="close">접기</button></div>
      ${sp}
      <div class="sec">
        ${it.note ? `<div class="box wide tip"><b>안내</b>${it.note}</div>` : ""}
        <div class="box wide"><b>이게 뭔가요</b>${it.what}</div>
        <div class="box upb"><b>${it.mdd ? "0%에 가까우면" : "오르면"}</b>${it.up}</div>
        <div class="box dnb"><b>${it.mdd ? "깊어지면" : "내리면"}</b>${it.down}</div>
        <div class="box wide"><b>국장과 연결</b>${it.kr}</div>
        <div class="box wide tip"><b>공부 포인트</b>${it.tip}</div>
      </div>
      ${it.link ? `<a class="ext" href="${it.link}" target="_blank" rel="noopener">${it.linkLabel} ↗</a>` : ""}
      <div class="memo"><label>내 메모 <span class="saved"></span></label><textarea id="cardMemo" placeholder="${t.getMonth() + 1}.${t.getDate()} 왜 움직였는지 내 말로 한 줄">${esc(memo)}</textarea></div>
    </div>`;
  }
  function renderMacro() {
    const box = $("#macro");
    box.innerHTML = `<h2>매크로 한눈에 <small>${Q._fetched ? new Date(Q._fetched * 1000).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) + " 기준" : ""}</small></h2>` +
      GROUPS.map(g => `<section class="grp"><h3>${g.name}</h3><div class="gd">${g.desc}</div><div class="grid">${g.items.map(card).join("")}</div></section>`).join("");
    if (!openId) return;
    const c = box.querySelector(`.card[data-id="${openId}"]`);
    if (!c) return;
    const grid = c.parentElement, cards = [...grid.children], cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const idx = cards.indexOf(c), end = Math.min(cards.length - 1, Math.floor(idx / cols) * cols + cols - 1);
    cards[end].insertAdjacentHTML("afterend", detail(items[openId]));
    $("#close").onclick = () => { openId = null; renderMacro(); };
    const ta = $("#cardMemo"); let tm;
    ta.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { localStorage.setItem("ms:memo:" + openId, ta.value); ta.parentElement.querySelector(".saved").textContent = "저장됨"; }, 400); };
  }
  $("#macro").addEventListener("click", e => {
    const c = e.target.closest(".card"); if (!c) return;
    openId = openId === c.dataset.id ? null : c.dataset.id;
    renderMacro();
    if (openId) $("#detail").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  /* ───── 탭, 불러오기 ───── */
  function showTab(t) {
    tab = t; localStorage.setItem("ms:tab", t);
    $$("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === t));
    $$("section[data-view]").forEach(s => (s.hidden = s.dataset.view !== t));
    renderAll();
  }
  $("#tabs").onclick = e => { const b = e.target.closest("button"); if (b) showTab(b.dataset.tab); };
  $("#mktSeg").onclick = e => { const b = e.target.closest("button"); if (b) { mkt = b.dataset.m; renderFlow(); } };

  function busy() { const a = document.activeElement; return a && a.tagName === "TEXTAREA"; }
  function renderAll() {
    renderTicker(); bindMemos();
    if (tab === "brief") renderBrief();
    if (tab === "flow") { renderFlow(); renderForeign(); }
    if (tab === "cal") renderCal();
    if (tab === "theme") renderTheme();
    if (tab === "macro" && !busy()) renderMacro();
  }

  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.port === "8830";
  let KEYS = {};
  const b64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  async function deriveKey(pw, salt, iter) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  }
  async function openEnc(url, pw) {
    const env = await fetch(url + "?t=" + Date.now(), { cache: "no-store" }).then(r => { if (!r.ok) throw new Error("http"); return r.json(); });
    const k = await deriveKey(pw, b64(env.salt), env.iter);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(env.iv) }, k, b64(env.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  const PWKEY = "ms:pw";
  function getPw() { return sessionStorage.getItem(PWKEY) || localStorage.getItem(PWKEY); }
  async function fetchAll() {
    if (LOCAL) return fetch("/api/all", { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null);
    const pw = getPw();
    if (!pw) return null;
    return openEnc("data.enc", pw).catch(() => null);
  }
  async function fetchArchive() {
    if (LOCAL) return fetch("/api/archive").then(r => r.json()).then(j => j.days).catch(() => ({}));
    return openEnc("archive.enc", getPw()).then(j => j.days || {}).catch(() => ({}));
  }

  async function load() {
    if (past) return;
    const dot = $("#dot"), st = $("#stamp");
    const P = await fetchAll();
    if (past) return;
    if (!P || P.loading) { st.textContent = LOCAL ? (P && P.loading ? "첫 자료 모으는 중 (1분 안팎)" : "서버가 꺼져 있어요 (실행.bat 확인)") : "자료를 못 받았어요"; dot.className = "dot off"; if (P && P.loading) setTimeout(load, 8000); return; }
    K = P.korea; Q = P.quotes || {}; X = P.extra || {};
    const d = new Date(P._fetched * 1000);
    st.textContent = `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} 기준`;
    dot.className = "dot";
    if (!busy() || tab !== "macro") renderAll();
  }
  let ARCH = null;
  async function loadHistory() {
    ARCH = await fetchArchive();
    const days = Object.keys(ARCH || {}).sort().reverse();
    $("#daySel").innerHTML = `<option value="">오늘 실시간</option>` + days.map(d => `<option value="${d}">${dayLabel(d)} 장마감 기록</option>`).join("");
  }
  $("#daySel").onchange = e => {
    const d = e.target.value;
    if (!d) { past = false; load(); return; }
    const snap = ARCH && ARCH[d];
    if (!snap) return;
    past = true; K = snap.korea; Q = snap.quotes || {};
    $("#stamp").textContent = dayLabel(d) + " 장마감 기록 보는 중"; $("#dot").className = "dot past";
    renderAll();
  };
  $("#reload").onclick = () => { if (!past) load(); };

  function start() {
    showTab(tab);
    load(); loadHistory();
    setInterval(load, LOCAL ? 60000 : 180000);
  }
  fillNotes();
  if (LOCAL) start();
  else if (getPw()) {
    openEnc("data.enc", getPw()).then(() => start()).catch(() => { localStorage.removeItem(PWKEY); sessionStorage.removeItem(PWKEY); $("#lock").hidden = false; });
  } else $("#lock").hidden = false;
  $("#lockForm").onsubmit = async e => {
    e.preventDefault();
    const pw = $("#pw").value.trim();
    $("#lockErr").textContent = "확인하는 중";
    try {
      await openEnc("data.enc", pw);
      ($("#remember").checked ? localStorage : sessionStorage).setItem(PWKEY, pw);
      $("#lock").hidden = true; $("#lockErr").textContent = "";
      start();
    } catch (err) { $("#lockErr").textContent = "비밀번호가 맞지 않아요"; }
  };
})();
