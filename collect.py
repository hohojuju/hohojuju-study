# 호호주주 스터디 노트 - 자료 수집기
#  로컬: server.py 가 이 파일의 build_all() 을 불러 실시간으로 씀
#  GitHub: python collect.py publish  →  public/ 에 비밀번호로 잠근 data.enc, archive.enc 와 화면 파일을 만듦
#          (이전 기록은 이미 올라가 있는 사이트에서 받아와 이어 붙임)
import json, time, os, re, sys, html, base64, shutil, urllib.request, urllib.parse
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor

UA = {"User-Agent": "Mozilla/5.0 (personal study page)"}
KST = timezone(timedelta(hours=9))
NAVER = "https://m.stock.naver.com/api"
ROOT = os.path.dirname(os.path.abspath(__file__))
TG_CHANNELS = ["getfeed", "HANAchina", "growthresearch", "donsan4"]

YAHOO = {
    "kospi": "^KS11", "kosdaq": "^KQ11",
    "vix": "^VIX", "nasdaq": "^IXIC", "sp500": "^GSPC", "sox": "^SOX", "ewy": "EWY",
    "dow": "^DJI", "nikkei": "^N225", "hangseng": "^HSI", "shanghai": "000001.SS", "taiwan": "^TWII",
    "usdkrw": "KRW=X", "dxy": "DX-Y.NYB", "usdjpy": "JPY=X", "us10y": "^TNX",
    "gold": "GC=F", "copper": "HG=F", "wti": "CL=F", "btc": "BTC-USD",
}


def get(url, timeout=12):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def getj(url):
    return json.loads(get(url))


def num(s):
    if s is None:
        return None
    try:
        return float(str(s).replace(",", "").replace("+", "").replace("%", ""))
    except ValueError:
        return None


def safe(fn, *a, default=None):
    try:
        return fn(*a)
    except Exception as e:
        print("  ! ", getattr(fn, "__name__", "fn"), e, file=sys.stderr)
        return default


def pmap(fn, items, n=8):
    with ThreadPoolExecutor(n) as ex:
        return list(ex.map(lambda x: safe(fn, x), items))


def now_kst():
    return datetime.now(KST)


# ───────────────────────── 해외 지표 ─────────────────────────
def yahoo(key):
    sym = YAHOO[key]
    d = getj("https://query1.finance.yahoo.com/v8/finance/chart/" + urllib.parse.quote(sym) + "?range=1y&interval=1d")["chart"]["result"][0]
    m = d["meta"]
    pts = [(t, c) for t, c in zip(d.get("timestamp") or [], (d.get("indicators", {}).get("quote") or [{}])[0].get("close") or []) if c is not None]
    price = m.get("regularMarketPrice") or (pts[-1][1] if pts else None)
    chg = m.get("regularMarketChangePercent")
    if chg is None and len(pts) >= 2:
        chg = (price / pts[-2][1] - 1) * 100
    hi = max([c for _, c in pts] + [price]) if pts else price
    hi_t = max(pts, key=lambda p: p[1])[0] if pts else None
    step = max(1, len(pts) // 80)
    spark = [round(c, 4) for _, c in pts[::step]]
    if pts and spark[-1] != round(pts[-1][1], 4):
        spark.append(round(pts[-1][1], 4))
    return {"price": price, "chg": chg, "time": m.get("regularMarketTime"), "high1y": hi, "high1yTime": hi_t, "spark": spark}


def fred_rows(series):
    rows = [r.split(",") for r in get("https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + series).strip().splitlines()[1:]]
    return [(d, float(v)) for d, v in rows if v not in (".", "")]


def fred_hy():
    hy = fred_rows("BAMLH0A0HYM2")
    return {"price": hy[-1][1], "prevVal": hy[-2][1], "date": hy[-1][0], "spark": [v for _, v in hy[-260:][::3]]}


def fred_netliq():
    walcl, tga, rrp = fred_rows("WALCL"), dict(fred_rows("WTREGEN")), dict(fred_rows("RRPONTSYD"))
    rd = sorted(rrp)

    def rrp_on(d):
        c = [x for x in rd if x <= d]
        return rrp[c[-1]] if c else 0

    net = [(d, (w - tga[d] - rrp_on(d) * 1000) / 1e6) for d, w in walcl[-60:] if d in tga]
    return {"price": net[-1][1], "prevVal": net[-2][1], "date": net[-1][0], "spark": [round(v, 3) for _, v in net]}


def cboe_pcr():
    """CBOE 공식 일별 풋콜 비율. 최근 거래일 10개를 모아 5일 평균까지 계산"""
    rows, d = [], now_kst().date()
    for i in range(16):
        if len(rows) >= 10:
            break
        day = d - timedelta(days=i)
        if day.weekday() >= 5:
            continue
        try:
            j = getj(f"https://cdn.cboe.com/data/us/options/market_statistics/daily/{day.isoformat()}_daily_options")
            r = {x["name"]: num(x["value"]) for x in j.get("ratios", [])}
            rows.append({"date": day.isoformat(), "total": r.get("TOTAL PUT/CALL RATIO"), "equity": r.get("EQUITY PUT/CALL RATIO")})
        except Exception:
            pass
    if not rows:
        raise RuntimeError("no cboe")
    tot = [r["total"] for r in rows[:5] if r["total"] is not None]
    return {"price": rows[0]["total"], "equity": rows[0]["equity"], "date": rows[0]["date"],
            "avg5": sum(tot) / len(tot) if tot else None, "prevVal": rows[1]["total"] if len(rows) > 1 else None,
            "spark": [r["total"] for r in reversed(rows)]}


def build_quotes():
    keys = list(YAHOO)
    with ThreadPoolExecutor(10) as ex:
        ys = list(ex.map(lambda k: safe(yahoo, k), keys))
        hy, nl, pcr = ex.submit(safe, fred_hy), ex.submit(safe, fred_netliq), ex.submit(safe, cboe_pcr)
        out = {k: v for k, v in zip(keys, ys) if v}
        out["hy"], out["netliq"], out["pcr"] = hy.result() or {"error": 1}, nl.result() or {"error": 1}, pcr.result() or {"error": 1}
    out["_fetched"] = int(time.time())
    return out


# ───────────────────────── 국장 ─────────────────────────
def stock_row(s):
    return {"code": s.get("itemCode"), "name": s.get("stockName"), "price": num(s.get("closePrice")),
            "chg": num(s.get("fluctuationsRatio")),
            "limit": (s.get("compareToPreviousPrice") or {}).get("name") == "UPPER_LIMIT",
            "value": num(s.get("accumulatedTradingValue")),  # 백만원
            "mkt": "코스닥" if s.get("sosok") == "1" else "코스피",
            "etf": s.get("stockEndType") in ("etf", "etn") or "ETN" in (s.get("stockName") or "")}


def naver_index(code):
    b, t = getj(f"{NAVER}/index/{code}/basic"), getj(f"{NAVER}/index/{code}/trend")
    return {"price": num(b.get("closePrice")), "diff": num(b.get("compareToPreviousClosePrice")), "chg": num(b.get("fluctuationsRatio")),
            "status": b.get("marketStatus"), "time": b.get("localTradedAt"),
            "flow": {"bizdate": t.get("bizdate"), "personal": num(t.get("personalValue")), "foreign": num(t.get("foreignValue")), "inst": num(t.get("institutionalValue"))}}


def universe():
    urls = [f"{NAVER}/stocks/{t}/{m}?page=1&pageSize=100" for t in ("marketValue", "up", "quantTop", "searchTop") for m in ("KOSPI", "KOSDAQ")]
    seen, mcap = {}, {"KOSPI": [], "KOSDAQ": []}
    for u, res in zip(urls, pmap(lambda u: getj(u).get("stocks", []), urls)):
        for i, s in enumerate(res or []):
            r = stock_row(s)
            if r["value"] is not None and not r["etf"]:
                seen[r["code"]] = r
                if "/marketValue/" in u and i < 60:
                    mcap["KOSPI" if u.endswith("KOSPI?page=1&pageSize=100") else "KOSDAQ"].append(r["code"])
    return sorted(seen.values(), key=lambda r: -r["value"]), mcap


def all_stocks():
    """코스피, 코스닥 전 종목 현재가 (아이디어, 매매 기록의 수익률 계산과 종목 검색용). [코드, 이름, 현재가, 등락률, 시장]"""
    jobs = []
    for m, n in (("KOSPI", 2500), ("KOSDAQ", 1900)):
        first = getj(f"{NAVER}/stocks/marketValue/{m}?page=1&pageSize=100")
        total = min(first.get("totalCount") or n, 3000)
        jobs += [(m, p) for p in range(2, (total + 99) // 100 + 1)]
        jobs.append((m, first))
    out = {}

    def page(job):
        m, p = job
        d = p if isinstance(p, dict) else getj(f"{NAVER}/stocks/marketValue/{m}?page={p}&pageSize=100")
        return m, d.get("stocks", [])

    for res in pmap(page, jobs, 10):
        if not res:
            continue
        m, stocks = res
        for s in stocks:
            if s.get("stockEndType") != "stock":
                continue
            out[s["itemCode"]] = [s["itemCode"], s["stockName"], num(s.get("closePrice")), num(s.get("fluctuationsRatio")), 1 if m == "KOSDAQ" else 0]
    return list(out.values())


def themes():
    groups = getj(f"{NAVER}/stocks/theme?page=1&pageSize=25").get("groups", [])

    def detail(g):
        st = [stock_row(s) for s in getj(f"{NAVER}/stocks/theme/{g['no']}?page=1&pageSize=60").get("stocks", [])]
        st = [s for s in st if s["value"] is not None]
        hot = [s for s in st if (s["chg"] or 0) >= 3]
        st.sort(key=lambda s: -(s["value"] if (s["chg"] or 0) > 0 else 0))
        return {"no": g["no"], "name": g["name"], "chg": num(g.get("changeRate")), "total": g.get("totalCount"),
                "rise": g.get("riseCount"), "fall": g.get("fallCount"), "money": sum(s["value"] for s in hot),
                "hotCount": len(hot), "stocks": st[:8], "codes": [s["code"] for s in hot]}

    out = [d for d in pmap(detail, groups) if d]
    out.sort(key=lambda t: -t["money"])
    # 같은 종목이 많이 겹치는 테마는 위 테마에 묶기 (3%↑ 종목의 절반 넘게 겹치면)
    kept = []
    for t in out:
        host = next((k for k in kept if t["codes"] and len(set(t["codes"]) & set(k["codes"])) / len(t["codes"]) > 0.5), None)
        if host:
            host.setdefault("alias", []).append(t["name"])
        else:
            kept.append(t)
    for t in kept:
        t.pop("codes", None)
    return kept[:10]


def intraday():
    out = {}
    for key, sym in (("kospi", "^KS11"), ("kosdaq", "^KQ11"), ("nq", "NQ=F")):
        try:
            d = getj("https://query1.finance.yahoo.com/v8/finance/chart/" + urllib.parse.quote(sym) + "?range=1d&interval=5m")["chart"]["result"][0]
            m = d["meta"]
            prev = m.get("chartPreviousClose") or m.get("previousClose")
            q = d["indicators"]["quote"][0]
            out[key] = {"prev": prev, "price": m.get("regularMarketPrice"), "high": m.get("regularMarketDayHigh"), "low": m.get("regularMarketDayLow"),
                        "pts": [[t, round((c / prev - 1) * 100, 3)] for t, c in zip(d.get("timestamp") or [], q.get("close") or []) if c is not None]}
        except Exception as e:
            out[key] = {"error": str(e)}
    return out


# ───────────────────────── 왜 움직였나: 뉴스, 텔레그램 ─────────────────────────
def stock_news(code):
    items = []
    for blk in getj(f"{NAVER}/news/stock/{code}?pageSize=4&page=1") or []:
        for it in blk.get("items", []):
            items.append({"title": html.unescape(re.sub("<[^>]+>", "", it.get("title", ""))), "office": it.get("officeName"),
                          "dt": it.get("datetime"), "url": f"https://n.news.naver.com/mnews/article/{it.get('officeId')}/{it.get('articleId')}"})
    items.sort(key=lambda x: x["dt"] or "", reverse=True)
    return items[:3]


def tg_search(args):
    ch, q = args
    page = get(f"https://t.me/s/{ch}?q={urllib.parse.quote(q)}")
    out = []
    for m in re.finditer(r'data-post="([^"]+)".*?<div class="tgme_widget_message_text[^>]*>(.*?)</div>.*?<time datetime="([^"]+)"', page, re.S):
        txt = html.unescape(re.sub(r"<br\s*/?>", " ", m.group(2)))
        txt = re.sub("<[^>]+>", "", txt).strip()
        out.append({"ch": ch, "url": "https://t.me/" + m.group(1), "text": txt[:110], "dt": m.group(3)})
    cutoff = (datetime.now(timezone.utc) - timedelta(days=4)).isoformat()
    return [x for x in out if x["dt"] >= cutoff][-2:]


def why_block(codes_names):
    """종목별 최근 뉴스 3건 + 텔레그램 채널 최근 언급"""
    news = dict(zip([c for c, _ in codes_names], pmap(lambda cn: stock_news(cn[0]), codes_names)))
    tg_jobs = [(ch, n) for _, n in codes_names[:6] for ch in TG_CHANNELS]
    tg_res = pmap(tg_search, tg_jobs)
    tg = {}
    for (ch, n), res in zip(tg_jobs, tg_res):
        code = next(c for c, nm in codes_names if nm == n)
        tg.setdefault(code, []).extend(res or [])
    for c in tg:
        tg[c].sort(key=lambda x: x["dt"], reverse=True)
        tg[c] = tg[c][:4]
    return {c: {"news": news.get(c) or [], "tg": tg.get(c, [])} for c, _ in codes_names}


# ───────────────────────── 주도주 며칠째 ─────────────────────────
def streak(row):
    """일별 시세로 '거래대금 1,000억 넘은 날' 연속일과 '오른 날' 연속일, 평소 대비 배수 계산 (과거 거래대금은 종가×거래량 추정)"""
    code = row["code"]
    days = getj(f"{NAVER}/stock/{code}/price?pageSize=25&page=1")
    vals = []
    for i, d in enumerate(days):
        v = (num(d.get("closePrice")) or 0) * (num(d.get("accumulatedTradingVolume")) or 0) / 1e8  # 억
        vals.append({"d": d.get("localTradedAt"), "v": v, "chg": num(d.get("fluctuationsRatio"))})
    today = now_kst().strftime("%Y-%m-%d")
    if vals and vals[0]["d"] == today and row.get("value"):
        vals[0]["v"] = row["value"] / 100
    money_run = 0
    for x in vals:
        if x["v"] >= 1000:
            money_run += 1
        else:
            break
    up_run = 0
    for x in vals:
        if (x["chg"] or 0) > 0:
            up_run += 1
        else:
            break
    base = [x["v"] for x in vals[1:21]]
    avg = sum(base) / len(base) if base else 0
    return {"money": money_run, "up": up_run, "ratio": round(vals[0]["v"] / avg, 1) if avg else None,
            "last5": [[x["d"][5:], round(x["v"]), x["chg"]] for x in vals[:5]]}


# ───────────────────────── 외국인 종목별 수급 ─────────────────────────
def foreign_stock(args):
    code, name, mkt = args
    rows = getj(f"{NAVER}/stock/{code}/trend?pageSize=5")
    out = []
    for r in rows:
        px = num(r.get("closePrice")) or 0
        out.append({"d": r.get("bizdate"), "f": (num(r.get("foreignerPureBuyQuant")) or 0) * px / 1e8,
                    "o": (num(r.get("organPureBuyQuant")) or 0) * px / 1e8, "hold": r.get("foreignerHoldRatio")})
    return {"code": code, "name": name, "mkt": mkt, "rows": out}


def foreign_block(top, mcap):
    pick = {}
    for r in top[:40]:
        pick[r["code"]] = (r["code"], r["name"], r["mkt"])
    names = {r["code"]: r for r in top}
    for m, codes in mcap.items():
        for c in codes[: (50 if m == "KOSPI" else 20)]:
            if c in names:
                pick.setdefault(c, (c, names[c]["name"], names[c]["mkt"]))
    res = [x for x in pmap(foreign_stock, list(pick.values())) if x and x["rows"]]
    if not res:
        return None
    biz = max(x["rows"][0]["d"] for x in res)
    rows = []
    for x in res:
        if x["rows"][0]["d"] != biz:
            continue
        rows.append({"code": x["code"], "name": x["name"], "mkt": x["mkt"], "f1": round(x["rows"][0]["f"]), "o1": round(x["rows"][0]["o"]),
                     "f5": round(sum(r["f"] for r in x["rows"])), "hold": x["rows"][0]["hold"],
                     "fdays": sum(1 for r in x["rows"] if r["f"] > 0)})
    rows.sort(key=lambda r: -r["f1"])
    return {"bizdate": biz, "count": len(rows), "buy": rows[:12], "sell": sorted(rows, key=lambda r: r["f1"])[:12],
            "buy5": sorted(rows, key=lambda r: -r["f5"])[:8], "sell5": sorted(rows, key=lambda r: r["f5"])[:8]}


# ───────────────────────── 일정 ─────────────────────────
KO = [
    ("FOMC Statement", "FOMC 성명 발표"), ("FOMC Press Conference", "파월 의장 기자회견"), ("FOMC Economic Projections", "FOMC 경제전망(점도표)"),
    ("Federal Funds Rate", "미국 기준금리 결정"), ("FOMC Meeting Minutes", "FOMC 의사록"), ("Core CPI", "근원 소비자물가(CPI)"), ("CPI", "소비자물가(CPI)"),
    ("Core PPI", "근원 생산자물가(PPI)"), ("PPI", "생산자물가(PPI)"), ("Core PCE", "근원 PCE 물가"), ("Non-Farm Employment", "비농업 고용"),
    ("Unemployment Rate", "실업률"), ("Unemployment Claims", "신규 실업수당 청구"), ("Retail Sales", "소매판매"), ("ISM Manufacturing PMI", "ISM 제조업 PMI"),
    ("ISM Services PMI", "ISM 서비스업 PMI"), ("Advance GDP", "GDP 속보치"), ("Prelim GDP", "GDP 잠정치"), ("Final GDP", "GDP 확정치"),
    ("JOLTS", "JOLTS 구인건수"), ("Fed Chair", "연준 의장 발언"), ("BOJ", "일본은행"), ("Monetary Policy Statement", "통화정책 발표"),
    ("Cash Rate", "기준금리"), ("Policy Rate", "기준금리"), ("Overnight Rate", "기준금리"), ("Rate Statement", "금리 성명"),
    ("Press Conference", "기자회견"), ("Main Refinancing Rate", "ECB 기준금리"), ("Trade Balance", "무역수지"), ("GDP", "GDP"),
    ("Industrial Production", "산업생산"), ("Consumer Sentiment", "소비자심리"), ("Bank Rate", "기준금리"),
]
CTRY = {"USD": "美", "CNY": "中", "JPY": "日", "EUR": "유로", "GBP": "英", "AUD": "호주", "NZD": "뉴질", "CAD": "캐나다", "CHF": "스위스"}


def ko_title(t):
    for en, ko in KO:
        if en.lower() in t.lower():
            suf = " 전월비" if "m/m" in t else " 전년비" if "y/y" in t else ""
            return ko + suf
    return t


def econ_calendar():
    ev = []
    try:
        for e in json.loads(get("https://nfs.faireconomy.media/ff_calendar_thisweek.json")):
            if e.get("impact") != "High" and not (e.get("country") == "USD" and e.get("impact") == "Medium"):
                continue
            dt = datetime.fromisoformat(e["date"]).astimezone(KST)
            ev.append({"date": dt.strftime("%Y-%m-%d"), "time": dt.strftime("%H:%M"), "title": f"{CTRY.get(e['country'], e['country'])}) {ko_title(e['title'])}",
                       "en": e["title"], "star": 3 if e.get("impact") == "High" and e["country"] == "USD" else 2, "kind": "경제지표",
                       "forecast": e.get("forecast"), "previous": e.get("previous")})
    except Exception as ex:
        print("  ! ff", ex, file=sys.stderr)
    return ev


def earnings(days=10, min_cap=50e9):
    ev, d0 = [], now_kst().date()
    for i in range(days):
        d = d0 + timedelta(days=i)
        if d.weekday() >= 5:
            continue
        try:
            rows = (getj(f"https://api.nasdaq.com/api/calendar/earnings?date={d.isoformat()}").get("data") or {}).get("rows") or []
        except Exception:
            continue
        for r in rows:
            cap = num((r.get("marketCap") or "").replace("$", "")) or 0
            if cap >= min_cap:
                when = "장전" if "pre" in (r.get("time") or "") else "장후" if "after" in (r.get("time") or "") else ""
                kd = d + timedelta(days=1) if when == "장후" else d  # 미국 장후 발표는 한국 시간 다음 날 아침
                ev.append({"date": kd.isoformat(), "time": "", "title": f"美) {r.get('name')} 실적 ({r.get('symbol')}, 미국 {when or '발표'})",
                           "star": 3 if cap >= 300e9 else 2, "kind": "실적", "cap": cap})
    return ev


def korea_dates(months=2):
    """옵션만기(매달 둘째 목요일), 동시만기(3·6·9·12월), 정기변경(6·12월 동시만기 다음 날)"""
    ev, d = [], now_kst().date().replace(day=1)
    for _ in range(months):
        first = d.replace(day=1)
        thu = first + timedelta(days=(3 - first.weekday()) % 7 + 7)
        quad = first.month in (3, 6, 9, 12)
        ev.append({"date": thu.isoformat(), "time": "", "title": "선물옵션 동시만기일" if quad else "옵션 만기일", "star": 3 if quad else 2, "kind": "국내 수급"})
        if first.month in (6, 12):
            ev.append({"date": (thu + timedelta(days=1)).isoformat(), "time": "", "title": "코스피200, 코스닥150 정기변경 반영일", "star": 3, "kind": "국내 수급"})
        d = (first + timedelta(days=32)).replace(day=1)
    return ev


def calendar():
    today = now_kst().strftime("%Y-%m-%d")
    ev = econ_calendar() + earnings() + korea_dates()
    ev = [e for e in ev if e["date"] >= today]
    ev.sort(key=lambda e: (e["date"], e["time"] or "99", -e["star"]))
    return ev[:60]


# ───────────────────────── 한 번에 모으기 ─────────────────────────
def build_all(state):
    """state: {'flow': {day: [...]}, 'days': {day: {...}}, 'themeTop': {day: [...]}, 'foreignDays': {day: {...}}, 'foreignStocks': {...}, 'cal': {...}}"""
    t0 = time.time()
    with ThreadPoolExecutor(6) as ex:
        fk, fq = ex.submit(naver_index, "KOSPI"), ex.submit(naver_index, "KOSDAQ")
        fu, fth, fi, fqu = ex.submit(universe), ex.submit(themes), ex.submit(intraday), ex.submit(build_quotes)
        fall = ex.submit(safe, all_stocks)
        kospi, kosdaq = fk.result(), fq.result()
        top_all, mcap = safe(fu.result, default=([], {"KOSPI": [], "KOSDAQ": []})) or ([], {"KOSPI": [], "KOSDAQ": []})
        th, intra, quotes = safe(fth.result, default=[]) or [], safe(fi.result, default={}) or {}, safe(fqu.result, default={}) or {}
    top = top_all[:30]
    day = kospi["flow"]["bizdate"]
    now = now_kst()
    is_today = day == now.strftime("%Y%m%d")

    # 장중 수급 기록 (10분 단위로 이어 붙이기)
    flow = {d: v for d, v in (state.get("flow") or {}).items() if d >= (now - timedelta(days=7)).strftime("%Y%m%d")}
    slot = now.strftime("%H:") + f"{now.minute // 5 * 5:02d}"
    if is_today and "09:00" <= slot <= "15:35":
        hist = flow.setdefault(day, [])
        snap = {"t": slot, "kospi": {**kospi["flow"], "idx": kospi["price"], "chg": kospi["chg"]}, "kosdaq": {**kosdaq["flow"], "idx": kosdaq["price"], "chg": kosdaq["chg"]}}
        if hist and hist[-1]["t"] == slot:
            hist[-1] = snap
        else:
            hist.append(snap)

    # 왜 움직였나: 주도 테마 대장주 + 거래대금 상위
    want = []
    for t in th[:6]:
        lead = next((s for s in t["stocks"] if (s["chg"] or 0) > 0), None)
        if lead:
            want.append((lead["code"], lead["name"]))
    for r in top[:15]:
        if (r["chg"] or 0) >= 5:
            want.append((r["code"], r["name"]))
    want = list(dict.fromkeys(want))[:12]
    why = safe(why_block, want, default={}) or {}

    # 주도주 며칠째
    st_rows = {r["code"]: r for r in top[:15]}
    for t in th[:6]:
        for s in t["stocks"][:3]:
            st_rows.setdefault(s["code"], s)
    streaks = dict(zip(st_rows, pmap(streak, list(st_rows.values()))))

    # 테마 연속 (매일 상위 5개 테마를 기록)
    theme_top = state.get("themeTop") or {}
    if is_today and th:
        theme_top[day] = [t["name"] for t in th[:5]]
    theme_top = dict(sorted(theme_top.items())[-60:])
    days_sorted = sorted(theme_top, reverse=True)
    for t in th:
        run = 0
        for d in days_sorted:
            if t["name"] in theme_top[d] or any(a in theme_top[d] for a in t.get("alias", [])):
                run += 1
            else:
                break
        t["run"] = run

    # 외국인 수급: 시장 전체 (날마다 쌓기), 종목별 (하루 한 번)
    fdays = state.get("foreignDays") or {}
    if is_today:
        fdays[day] = {"kospi": kospi["flow"], "kosdaq": kosdaq["flow"], "final": kospi.get("status") != "OPEN"}
    fdays = dict(sorted(fdays.items())[-60:])
    fst = state.get("foreignStocks")
    after = now.hour >= 16
    if not fst or fst.get("checkedDay") != now.strftime("%Y%m%d") or (after and not fst.get("after")):
        new = safe(foreign_block, top_all, mcap)
        if new:
            new["checkedDay"], new["after"] = now.strftime("%Y%m%d"), after
            fst = new

    # 일정 (3시간마다)
    cal = state.get("cal") or {}
    if not cal.get("t") or time.time() - cal["t"] > 3 * 3600:
        ev = safe(calendar, default=None)
        if ev is not None:
            cal = {"t": time.time(), "events": ev}

    korea = {"kospi": kospi, "kosdaq": kosdaq, "top": top, "themes": th, "intraday": intra, "flowHist": flow.get(day, []), "day": day,
             "why": why, "streaks": streaks, "_fetched": int(time.time())}
    extra = {"foreignDays": fdays, "foreignStocks": fst, "calendar": cal.get("events", []), "tg": TG_CHANNELS,
             "stocks": fall.result() or []}
    payload = {"korea": korea, "quotes": quotes, "extra": extra, "_fetched": int(time.time()), "_took": round(time.time() - t0, 1)}

    # 장마감 기록 (15:40 이후 한 번)
    days = state.get("days") or {}
    if is_today and now.hour * 100 + now.minute >= 1540 and kospi.get("status") != "OPEN" and day not in days:
        days[day] = {"korea": korea, "quotes": quotes}
    days = dict(sorted(days.items())[-20:])

    new_state = {"flow": flow, "days": days, "themeTop": theme_top, "foreignDays": fdays, "foreignStocks": fst, "cal": cal}
    return payload, new_state


# ───────────────────────── 비밀번호 잠금 (GitHub용) ─────────────────────────
ITER = 250000


def _key(pw, salt):
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
    from cryptography.hazmat.primitives import hashes
    return PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=ITER).derive(pw.encode())


def encrypt(obj, pw):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    salt, iv = os.urandom(16), os.urandom(12)
    ct = AESGCM(_key(pw, salt)).encrypt(iv, json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode(), None)
    b = lambda x: base64.b64encode(x).decode()
    return {"v": 1, "iter": ITER, "salt": b(salt), "iv": b(iv), "ct": b(ct)}


def decrypt(env, pw):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    d = lambda x: base64.b64decode(x)
    return json.loads(AESGCM(_key(pw, d(env["salt"]))).decrypt(d(env["iv"]), d(env["ct"]), None))


def publish():
    pw = os.environ["SITE_PASSWORD"]
    site = os.environ.get("SITE_URL", "").rstrip("/")
    state = {}
    if site:
        try:
            state = decrypt(getj(site + "/archive.enc?t=" + str(int(time.time()))), pw)
            print("이전 기록 받음:", {k: len(v) if isinstance(v, (dict, list)) else 1 for k, v in state.items()})
        except Exception as e:
            print("이전 기록 없음:", e)
    payload, new_state = build_all(state)
    out = os.path.join(ROOT, "public")
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    for f in ("index.html", "app.js", "notes.js", "style.css"):
        shutil.copy(os.path.join(ROOT, f), out)
    with open(os.path.join(out, "data.enc"), "w") as f:
        json.dump(encrypt(payload, pw), f)
    with open(os.path.join(out, "archive.enc"), "w") as f:
        json.dump(encrypt(new_state, pw), f)
    open(os.path.join(out, ".nojekyll"), "w").close()
    print("완료", payload["_took"], "초, 장마감 기록", len(new_state["days"]), "일")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "publish":
        publish()
    else:
        p, s = build_all({})
        print(json.dumps({k: (list(v.keys()) if isinstance(v, dict) else v) for k, v in p.items()}, ensure_ascii=False)[:2000])
