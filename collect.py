# 호호주주 투자 노트 - 자료 수집기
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
# 내 텔레그램 구독 채널 중 국내 주식 관련 (2026-12-07 구독 목록에서 고름, 공개 미리보기 t.me/s 로 읽음)
TG_CHANNELS = {
    "shmstory": "시황맨", "hedgecat0301": "키움 한지영", "dada_news2": "단독 속보 콜렉터", "chunjonghyun": "전종현의 인사이트",
    "Avec_insight2": "아베크 투자인사이트", "morefaternews": "HTS보다 빠른 뉴스", "ilpyung": "일평 실전투자방", "FastStockNews": "주식 급등일보",
    "Badonions": "나쁜양파", "growthresearch": "그로쓰리서치", "tazastock": "타점 읽어주는 여자", "davidstocknew": "주식소리통",
    "sharpha": "주식클라쓰 하창봉", "darthacking": "AWAKE 공시", "cahier_de_market": "카이에 de market", "stock_messenger": "번개맞은뉴스",
    "Yeouido_Lab": "여의도 톺아보기", "infodart": "알음다트", "Ten_level": "텐렙", "awake_realtimeCheck": "AWAKE 신고가",
    "SerendipityKR": "세렌디피티", "hyperspect": "역외 첩보망", "KimchiTerminal": "김치터미널", "hslpartners": "IT의 신 이형수",
    "bornlupin": "루팡", "free_life59": "프리라이프", "bulls_pirates": "불스해적단", "sejongdata2013": "세종기업데이터",
    "daegurr": "똥밭에 굴러도 주식판", "realtime_stock_news": "실시간 주식 뉴스", "governmentpolicynews": "정부정책 알리미",
    "sunstudy111": "선진짱 주식공부방", "teamctrine": "CTRINE", "YeouidoStory2": "여의도스토리", "hogniel": "호그니엘",
    "getfeed": "석학들의 마켓", "gaoshoukorea": "재야의 고수들", "mootda": "묻따방", "stockhasoo": "재야의 괴수들",
    "beluga_investment": "벨루가", "moneythemestock": "머니서퍼", "namssa12345": "하루살이", "ssenepoddresearch": "SSENEPODD",
    "bbanjil": "뺀지뤼 SKLab", "hedgehara": "Pluto Research", "jake8lee": "잠실개미", "upper_limit_price": "쩜상리서치",
    "one_going": "요약하는 고잉", "KiwoomResearch": "키움 리서치센터", "merITz_tech": "메리츠 Tech", "ihresearch": "IH Research",
    "triple_stock": "테크밸리", "investment_delicious": "투자하는 범", "d_ticker": "딘스티커", "EarlyStock1": "조기주식회",
    "survival_DoPB": "도PB의 생존투자", "rassiro_gongsi": "씽크풀 실적분석", "guroguru": "최선생네 반지하", "small_stock": "소형주 투자자",
    "huhpharm": "허혜민 제약바이오", "rafikiresearch": "Rafiki research", "gatubang": "가투방", "tenbeggers": "운송이의 주식 스터디",
    "stocktrip": "Stock Trip", "comvestment": "투자콤", "growth_semi": "반도체 소부장", "thebio111": "더바이오 뉴스룸",
    "egzion": "이그전", "investment_puzzle": "빅 픽처 퍼즐", "Trillion_labs": "트릴리온", "aicorporateanalysisdeepdive": "AI 리서치 딥다이브",
    "habit4117": "습관이 부자를 만든다", "bbong_tta": "돼지바",
}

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


THEME_TAGS = {}


def themes():
    groups = getj(f"{NAVER}/stocks/theme?page=1&pageSize=25").get("groups", [])

    def detail(g):
        st = [stock_row(s) for s in getj(f"{NAVER}/stocks/theme/{g['no']}?page=1&pageSize=60").get("stocks", [])]
        st = [s for s in st if s["value"] is not None]
        hot = [s for s in st if (s["chg"] or 0) >= 3]
        st.sort(key=lambda s: -(s["value"] if (s["chg"] or 0) > 0 else 0))
        return {"no": g["no"], "name": g["name"], "chg": num(g.get("changeRate")), "total": g.get("totalCount"),
                "rise": g.get("riseCount"), "fall": g.get("fallCount"), "money": sum(s["value"] for s in hot),
                "hotCount": len(hot), "stocks": st[:8], "codes": [s["code"] for s in hot], "all": [s["code"] for s in st]}

    out = [d for d in pmap(detail, groups) if d]
    out.sort(key=lambda t: -t["money"])
    THEME_TAGS.clear()
    for t in out:  # 돈이 많이 들어온 테마부터, 종목마다 테마 이름 붙이기
        for s in t["all"]:
            THEME_TAGS.setdefault(s, []).append(t["name"])
    for t in out:
        t.pop("all", None)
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


# ───────────────────────── 왜 움직였나: 기사, 여의도뉴스, 내 텔레그램 ─────────────────────────
def clean(t):
    t = html.unescape(re.sub(r"<br\s*/?>", "\n", t or ""))
    return re.sub("<[^>]+>", "", t).strip()


def one_line(text, name=None, n=90):
    """본문에서 한 줄: 종목 이름이 나온 문장, 없으면 첫 문장"""
    text = re.sub(r"[ \t]+", " ", text or "").strip()
    parts = [p.strip(" -•·▶■□◆◇☞※#\"'") for p in re.split(r"(?<=[다요음함됨\.!?])\s+|\n+", text)]
    parts = [p for p in parts if len(p) >= 8 and not p.startswith("http")]
    pick = next((p for p in parts if name and name in p), parts[0] if parts else "")
    if len(pick) > n:
        i = pick.find(name) if name and name in pick else 0
        st = max(0, min(i - 25, len(pick) - n))
        pick = ("…" if st else "") + pick[st:st + n] + "…"
    return pick


ALIAS = {"삼성에스디에스": ["삼성SDS"], "SK하이닉스": ["하이닉스"], "LG에너지솔루션": ["LG엔솔"],
         "삼성바이오로직스": ["삼성바이오"], "한화에어로스페이스": ["한화에어로"], "HD현대중공업": ["현대중공업"]}


def names_of(name):
    base = re.sub(r"(우|우B|\(전환\))$", "", name) if len(name) > 3 else name
    return [name] + ([base] if base != name else []) + ALIAS.get(name, []) + ALIAS.get(base, [])


def about(name, *texts):
    """기사 제목이나 요약에 종목 이름(별칭 포함)이 실제로 나오는지"""
    t = " ".join(texts)
    return any(n in t for n in names_of(name))


def fix_year(mmddhhmm):
    """연도 없는 'MMDDhhmm' 에 올해를 붙이되, 미래가 되면 작년으로"""
    nw = now_kst()
    dt = f"{nw.year}{mmddhhmm}"
    return dt if dt <= nw.strftime("%Y%m%d%H%M") else f"{nw.year - 1}{mmddhhmm}"


def naver_news(code, name):
    out = []
    for blk in getj(f"{NAVER}/news/stock/{code}?pageSize=5&page=1") or []:
        for it in blk.get("items", []):
            title, body = clean(it.get("title")), clean(it.get("body"))
            if not about(name, title, body):
                continue
            out.append({"src": it.get("officeName") or "네이버", "title": title, "line": one_line(body, name),
                        "dt": it.get("datetime") or "", "url": f"https://n.news.naver.com/mnews/article/{it.get('officeId')}/{it.get('articleId')}"})
    return out


def google_news(code, name):
    xml = get(f"https://news.google.com/rss/search?q={urllib.parse.quote(chr(34) + name + chr(34))}+when:3d&hl=ko&gl=KR&ceid=KR:ko")
    out = []
    for m in list(re.finditer(r"<item>(.*?)</item>", xml, re.S))[:12]:
        it = m.group(1)
        g = lambda tag: html.unescape((re.search(f"<{tag}[^>]*>(.*?)</{tag}>", it, re.S) or [None, ""])[1])
        title, srcn = g("title"), clean(g("source"))
        if srcn and title.endswith(" - " + srcn):
            title = title[: -len(srcn) - 3]
        try:
            dt = datetime.strptime(g("pubDate"), "%a, %d %b %Y %H:%M:%S %Z").replace(tzinfo=timezone.utc).astimezone(KST).strftime("%Y%m%d%H%M")
        except ValueError:
            dt = ""
        if about(name, title):
            out.append({"src": srcn or "구글 뉴스", "title": title, "line": "", "dt": dt, "url": g("link")})
    return out


def yeouido(code, name):
    page = get(f"https://yeouidonews.com/?stock={code}")
    out = []
    for m in re.finditer(r'<a class="pc" href="(/(?:p|go)/\d+)">(.*?)</a>', page, re.S):
        b = m.group(2)
        g = lambda c: clean((re.search(f'class="{c}"[^>]*>(.*?)</div>', b, re.S) or [None, ""])[1])
        tm = re.search(r"(\d{2})\.(\d{2}) (\d{2}):(\d{2})", b)
        dt = fix_year(f"{tm[1]}{tm[2]}{tm[3]}{tm[4]}") if tm else ""
        src = clean((re.search(r'class="srcl"[^>]*>(.*?)</span>', b, re.S) or [None, ""])[1]).replace("↗", "").strip()
        out.append({"src": src or "여의도뉴스", "title": g("tt"), "line": one_line(g("sm"), name), "dt": dt,
                    "url": "https://yeouidonews.com" + m.group(1).replace("/go/", "/p/"), "_hit": name in (g("tt") + g("sm"))})
    today = now_kst().strftime("%Y%m%d")
    out = [x for x in out if x.pop("_hit") and x["dt"][:8] == today]  # 오늘 올라온, 이 종목 이름이 나오는 글만
    out.sort(key=lambda x: x["dt"], reverse=True)
    return out[:4]


def tg_channel(ch):
    page = get(f"https://t.me/s/{ch}", timeout=10)
    out = []
    for m in re.finditer(r'data-post="([^"]+)".*?<div class="tgme_widget_message_text[^>]*>(.*?)</div>.*?<time datetime="([^"]+)"', page, re.S):
        out.append([m.group(1), m.group(3)[:19], clean(m.group(2))[:400]])
    return out


def tg_refresh(state):
    """구독 채널 최신 글을 모아 3일치 보관 (5분에 한 번)"""
    cache = state.get("tgPosts") or {}
    if time.time() - (state.get("tgT") or 0) >= 290:
        for res in pmap(tg_channel, list(TG_CHANNELS), n=10):
            for post, dt, text in res or []:
                cache[post] = [dt, text]
        state["tgT"] = time.time()
    cut = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat()[:19]
    keep = sorted(((k, v) for k, v in cache.items() if v[0] >= cut), key=lambda kv: kv[1][0], reverse=True)[:3000]
    return dict(keep)


def name_re(name):
    return re.compile(r"(?<![가-힣A-Za-z0-9])" + re.escape(name) + r"(?![가-힣A-Za-z0-9]|[가-힣]{2})|(?<![가-힣A-Za-z0-9])" + re.escape(name) + r"(?=[은는이가을를의에도와과로만])")


def why_news(c, n):
    """한 종목의 기사(네이버+구글)와 여의도뉴스"""
    nv, gg, yd = (safe(f, c, n) for f in (naver_news, google_news, yeouido))
    seen, news = set(), []
    for it in sorted((nv or []) + (gg or []), key=lambda x: x["line"] == ""):
        key = re.sub(r"\W", "", it["title"])[:18]
        if key and key not in seen:
            seen.add(key)
            news.append(it)
    news.sort(key=lambda x: x["dt"], reverse=True)
    today = now_kst().strftime("%Y%m%d")
    todays = [x for x in news if x["dt"][:8] == today]
    if todays:
        return {"news": todays[:8], "yd": yd or []}
    return {"news": news[:3], "yd": yd or [], "newsOld": True}  # 오늘 기사가 없으면 가장 최근 3개만, 화면에 표시


def why_block(codes_names, tg_posts, cache, fresh=600, cap=40):
    """종목별 기사, 여의도뉴스, 내 텔레그램 언급. 기사는 10분 캐시(한 번에 최대 cap종목 새로 받기), 텔레그램은 매번 다시 찾기"""
    nowt = time.time()
    stale = [(c, n) for c, n in codes_names if nowt - (cache.get(c) or [0])[0] >= fresh]
    stale.sort(key=lambda cn: (cache.get(cn[0]) or [0])[0])
    got = pmap(lambda cn: why_news(*cn), stale[:cap], n=12)
    for (c, n), r in zip(stale[:cap], got):
        if r is not None:
            cache[c] = [nowt, r]
    out = {}
    for c, n in codes_names:
        base = (cache.get(c) or [0, {"news": [], "yd": []}])[1]
        rxs, hits = [name_re(x) for x in names_of(n)], []
        today_utc = (now_kst().replace(hour=0, minute=0, second=0) - timedelta(hours=9)).strftime("%Y-%m-%dT%H:%M:%S")
        for post, (dt, text) in tg_posts.items():
            if dt >= today_utc and any(rx.search(text) for rx in rxs):  # 오늘(한국 시간) 올라온 글만
                ch = post.split("/")[0]
                hits.append({"src": TG_CHANNELS.get(ch, ch), "line": one_line(text, n), "dt": dt, "url": "https://t.me/" + post})
        hits.sort(key=lambda x: x["dt"], reverse=True)
        out[c] = {"news": base["news"], "yd": base["yd"], "newsOld": base.get("newsOld", False), "tg": hits[:6], "tgCount": len(hits)}
    return out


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
CAL_V = 2  # 번역표를 고치면 올려서 일정 캐시를 바로 새로 받기
FED_CHAIR = "워시"  # 2026년 5월부터 연준 의장 케빈 워시
FED_KO = {"Warsh": "워시", "Powell": "파월", "Waller": "월러", "Williams": "윌리엄스", "Bowman": "보우먼", "Jefferson": "제퍼슨",
          "Cook": "쿡", "Barr": "바", "Miran": "미런", "Goolsbee": "굴스비", "Logan": "로건", "Hammack": "해맥", "Kashkari": "카시카리",
          "Daly": "데일리", "Musalem": "무살렘", "Schmid": "슈미드", "Bostic": "보스틱", "Collins": "콜린스", "Paulson": "폴슨",
          "Barkin": "바킨", "Harker": "하커", "Lagarde": "라가르드", "Bailey": "베일리", "Ueda": "우에다", "Macklem": "맥클럼", "Bullock": "불럭"}
KO = [
    ("FOMC Statement", "FOMC 성명 발표"), ("FOMC Press Conference", f"{FED_CHAIR} 연준 의장 기자회견"), ("FOMC Economic Projections", "FOMC 경제전망(점도표)"),
    ("Federal Funds Rate", "미국 기준금리 결정"), ("FOMC Meeting Minutes", "FOMC 의사록"), ("Beige Book", "베이지북"),
    ("Core CPI", "근원 소비자물가(CPI)"), ("CPI", "소비자물가(CPI)"), ("Core PPI", "근원 생산자물가(PPI)"), ("PPI", "생산자물가(PPI)"),
    ("Core PCE", "근원 PCE 물가"), ("PCE Price", "PCE 물가"), ("Personal Spending", "개인소비지출"), ("Personal Income", "개인소득"),
    ("ADP Non-Farm", "ADP 민간고용"), ("Non-Farm Employment", "비농업 고용"), ("Average Hourly Earnings", "시간당 평균임금"),
    ("Employment Cost Index", "고용비용지수"), ("Unemployment Rate", "실업률"), ("Unemployment Claims", "신규 실업수당 청구"),
    ("JOLTS", "JOLTS 구인건수"), ("Core Retail Sales", "근원 소매판매"), ("Retail Sales", "소매판매"),
    ("ISM Manufacturing PMI", "ISM 제조업 PMI"), ("ISM Services PMI", "ISM 서비스업 PMI"), ("Flash Manufacturing PMI", "제조업 PMI 예비치"),
    ("Flash Services PMI", "서비스업 PMI 예비치"), ("Manufacturing PMI", "제조업 PMI"), ("Services PMI", "서비스업 PMI"),
    ("Empire State", "뉴욕 제조업지수"), ("Philly Fed", "필라델피아 제조업지수"), ("Core Durable Goods", "근원 내구재 주문"),
    ("Durable Goods", "내구재 주문"), ("Building Permits", "건축허가"), ("Housing Starts", "주택착공"), ("Existing Home Sales", "기존주택 판매"),
    ("New Home Sales", "신규주택 판매"), ("Pending Home Sales", "주택 계약"), ("CB Consumer Confidence", "콘퍼런스보드 소비자신뢰"),
    ("UoM Consumer Sentiment", "미시간대 소비자심리"), ("UoM Inflation Expectations", "미시간대 기대인플레이션"),
    ("Crude Oil Inventories", "원유 재고"), ("Natural Gas Storage", "천연가스 재고"), ("Treasury Currency Report", "환율보고서"),
    ("Advance GDP", "GDP 속보치"), ("Prelim GDP", "GDP 잠정치"), ("Final GDP", "GDP 확정치"), ("GDP Price Index", "GDP 물가지수"),
    ("Main Refinancing Rate", "기준금리"), ("Cash Rate", "기준금리"), ("Policy Rate", "기준금리"), ("Overnight Rate", "기준금리"),
    ("Bank Rate", "기준금리"), ("Rate Statement", "금리 성명"), ("Monetary Policy Statement", "통화정책 발표"),
    ("Monetary Policy Assessment", "통화정책 발표"), ("Monetary Policy Summary", "통화정책 요지"), ("MPC Official Bank Rate Votes", "금통위 표결"),
    ("Outlook Report", "경제전망 보고서"), ("Press Conference", "중앙은행 기자회견"), ("Trade Balance", "무역수지"), ("GDP", "GDP"),
    ("Industrial Production", "산업생산"), ("Fixed Asset Investment", "고정자산투자"), ("Consumer Sentiment", "소비자심리"),
    ("Claimant Count", "실업수당 청구"), ("Employment Change", "고용 변화"), ("Tankan", "단칸 지수"),
]
CTRY = {"USD": "美", "CNY": "中", "JPY": "日", "EUR": "유로", "GBP": "英", "AUD": "호주", "NZD": "뉴질", "CAD": "캐나다", "CHF": "스위스"}


def ko_title(t):
    m = re.search(r"(Fed Chair|FOMC Member|ECB President|BOE Gov|BOJ Gov|BOC Gov|RBA Gov)\s+(\w+)\s+(Speaks|Testifies)", t)
    if m:
        who = FED_KO.get(m.group(2), m.group(2))
        role = {"Fed Chair": "연준 의장", "FOMC Member": "연준 위원", "ECB President": "ECB 총재"}.get(m.group(1), "중앙은행 총재")
        return f"{who} {role} {'의회 증언' if m.group(3) == 'Testifies' else '발언'}"
    for en, ko in KO:
        if en.lower() in t.lower():
            suf = " 전월비" if "m/m" in t else " 전년비" if "y/y" in t else " 전분기비" if "q/q" in t else ""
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


CO_KO = {"NVDA": "엔비디아", "AAPL": "애플", "MSFT": "마이크로소프트", "GOOGL": "알파벳", "AMZN": "아마존", "META": "메타", "TSLA": "테슬라",
         "AVGO": "브로드컴", "ORCL": "오라클", "MU": "마이크론", "ADBE": "어도비", "COST": "코스트코", "NKE": "나이키", "SNPS": "시놉시스",
         "AZO": "오토존", "ACN": "액센츄어", "CTAS": "신타스", "HEI": "헤이코", "BHP": "BHP", "FDX": "페덱스", "GIS": "제너럴밀스",
         "CRM": "세일즈포스", "AMD": "AMD", "NFLX": "넷플릭스", "JPM": "JP모건", "GS": "골드만삭스", "MS": "모건스탠리", "BAC": "뱅크오브아메리카",
         "WMT": "월마트", "HD": "홈디포", "LOW": "로우스", "TGT": "타깃", "INTC": "인텔", "QCOM": "퀄컴", "TXN": "텍사스인스트루먼트",
         "PLTR": "팔란티어", "CSCO": "시스코", "IBM": "IBM", "DELL": "델", "HPE": "HPE", "MRVL": "마벨", "LULU": "룰루레몬",
         "KMX": "카맥스", "CCL": "카니발", "PAYX": "페이첵스", "LEN": "레나", "KBH": "KB홈", "DRI": "다든", "CAG": "코나그라",
         "TSM": "TSMC", "ASML": "ASML", "SAP": "SAP", "TM": "도요타", "SONY": "소니", "UNH": "유나이티드헬스", "LLY": "일라이릴리",
         "V": "비자", "MA": "마스터카드", "KO": "코카콜라", "PEP": "펩시코", "PG": "P&G", "DIS": "디즈니", "BA": "보잉", "CAT": "캐터필러"}


def co_name(name, sym):
    if sym in CO_KO:
        return CO_KO[sym]
    return re.sub(r",?\s+(Inc\.?|Corporation|Corp\.?|plc|Limited|Ltd\.?|Company|Co\.|Holdings|N\.V\.|S\.A\.)$", "", name or sym).strip()


def earnings(days=10, min_cap=50e9):
    ev, d0, seen = [], now_kst().date(), set()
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
            sym = (r.get("symbol") or "").split(".")[0].split("/")[0]
            if sym in seen:
                continue
            if cap >= min_cap:
                when = "장전" if "pre" in (r.get("time") or "") else "장후" if "after" in (r.get("time") or "") else ""
                kd = d + timedelta(days=1) if when == "장후" else d  # 미국 장후 발표는 한국 시간 다음 날 아침
                seen.add(sym)
                ev.append({"date": kd.isoformat(), "time": "", "title": f"美) {co_name(r.get('name'), sym)} 실적 ({sym}, 미국 {when or '발표'})",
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


# ───────────────────────── 지금 많이 보는 종목 (네이버 인기 검색) ─────────────────────────
def popular():
    d = getj("https://m.stock.naver.com/front-api/domestic/stock/list/popular?marketType=all&page=1&pageSize=30")
    out = []
    for it in (d.get("result") or {}).get("items", []):
        if it.get("stockEndType") != "stock":
            continue
        out.append({"code": it["itemCode"], "name": it["name"], "price": it.get("currentPrice"), "chg": num(it.get("fluctuationsRatio")),
                    "limit": it.get("fluctuationsType") == "UPPER_LIMIT", "value": round((it.get("accumulatedTradingValue") or 0) / 1e6),
                    "mkt": "코스닥" if it.get("marketType") == "KOSDAQ" else "코스피"})
    return out[:20]


def deal_last(code):
    """가장 최근 확정된 외국인, 기관 순매수 (억원, 종가 x 수량으로 환산)"""
    rows = getj(f"{NAVER}/stock/{code}/trend?pageSize=1")
    if not rows:
        return None
    r = rows[0]
    px = num(r.get("closePrice")) or 0
    return {"d": r.get("bizdate"), "f": round((num(r.get("foreignerPureBuyQuant")) or 0) * px / 1e8), "o": round((num(r.get("organPureBuyQuant")) or 0) * px / 1e8)}


# ───────────────────────── 주도 테마 흐름과 히스토리 ─────────────────────────
def theme_snap(th, why, slot):
    """지금 이 순간의 테마 판도 한 장: 상위 6개 테마의 돈, 비중, 대표 기사, 앞선 종목 3개"""
    pool = th[:10]
    total = sum(t["money"] for t in pool) or 1
    out = []
    for t in pool[:6]:
        ups = [x for x in t["stocks"] if (x["chg"] or 0) > 0][:3]
        lead = ups[0] if ups else None
        news = None
        if lead and why.get(lead["code"]) and why[lead["code"]]["news"] and not why[lead["code"]].get("newsOld"):
            n = why[lead["code"]]["news"][0]
            news = [n["title"], n["url"], n["src"]]
        out.append({"n": t["name"], "m": round(t["money"] / 100), "sh": round(t["money"] / total * 100), "chg": t["chg"],
                    "news": news, "st": [[x["code"], x["name"], x["chg"], x["price"], x["value"], 1 if x["limit"] else 0] for x in ups]})
    return {"t": slot, "total": round(total / 100), "th": out}


def theme_events(snaps, prev_ev, top, slot, limit_t):
    """앞뒤 판도를 비교해 '사건'을 적는다: 순위 역전, 30분 새 돈 유입, 새로 5위 안, 상한가, 오전 1,500억+15%"""
    ev = list(prev_ev)
    have = {(e["k"], e.get("key")) for e in ev}
    def add(kind, key, text, theme=None, code=None, name=None):
        if (kind, key) in have:
            return
        have.add((kind, key))
        ev.append({"t": slot, "k": kind, "key": key, "text": text, "theme": theme, "code": code, "name": name})
    if len(snaps) >= 2:
        cur, prv = snaps[-1], snaps[-2]
        pr = {x["n"]: i for i, x in enumerate(prv["th"])}
        for i, x in enumerate(cur["th"][:3]):
            j = pr.get(x["n"])
            if j is not None and j > i:
                beaten = prv["th"][i]["n"]
                add("rank", f'{x["n"]}>{beaten}@{i}', f'{x["n"]} {i + 1}위로, {beaten} 제침 (테마 대금 {x["m"]:,}억)', x["n"])
            elif j is None and i < 5:
                add("new", f'{x["n"]}@{slot[:4]}', f'{x["n"]} 새로 {i + 1}위', x["n"])
        # 30분 새 유입: 30분 전 판도와 비교, 가장 많이 늘어난 테마 하나 (500억 이상)
        old = next((s for s in reversed(snaps[:-1]) if mins(cur["t"]) - mins(s["t"]) >= 30), None)
        if old:
            om = {x["n"]: x["m"] for x in old["th"]}
            gain = max(((x["m"] - om.get(x["n"], 0), x) for x in cur["th"]), key=lambda g: g[0], default=(0, None))
            if gain[1] and gain[0] >= 500:
                x = gain[1]
                last = max((mins(e["t"]) for e in ev if e["k"] == "flow" and e["theme"] == x["n"]), default=-99)
                if mins(slot) - last >= 30:
                    ld = x["st"][0] if x["st"] else None
                    ev.append({"t": slot, "k": "flow", "key": f'{x["n"]}@{slot}', "theme": x["n"], "code": ld and ld[0], "name": ld and ld[1],
                               "text": f'{x["n"]} 30분 새 {gain[0]:,}억 유입' + (f', {ld[1]} 선두' if ld else "")})
    for x in (snaps[-1]["th"] if snaps else []):
        for c, n, chg, px, val, lim in x["st"]:
            if lim:
                limit_t.setdefault(c, slot)
                add("limit", c, f'{n} 상한가 ({x["n"]})', x["n"], c, n)
    if slot <= "12:00":
        for r in top:
            if (r["value"] or 0) >= 150000 and (r["chg"] or 0) >= 15:
                add("am", r["code"], f'{r["name"]} 오전 1,500억+15% 달성 ({r["chg"]:.1f}%)', None, r["code"], r["name"])
    return ev[-80:]


def mins(hhmm):
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


# ───────────────────────── 한 번에 모으기 ─────────────────────────
def build_all(state):
    """state: {'flow': {day: [...]}, 'days': {day: {...}}, 'themeTop': {day: [...]}, 'foreignDays': {day: {...}}, 'foreignStocks': {...}, 'cal': {...}}"""
    t0 = time.time()
    with ThreadPoolExecutor(6) as ex:
        fk, fq = ex.submit(naver_index, "KOSPI"), ex.submit(naver_index, "KOSDAQ")
        fu, fth, fi, fqu = ex.submit(universe), ex.submit(themes), ex.submit(intraday), ex.submit(build_quotes)
        fall = ex.submit(safe, all_stocks)
        fpop = ex.submit(safe, popular)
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

    # 왜 움직였나: 테마 레이더에 보이는 종목 전부 (테마 10개 x 5종목 + 돈이 몰린 종목 30)
    want = []
    for t in th[:10]:
        for x in t["stocks"][:5]:
            want.append((x["code"], x["name"]))
    for r in top[:30]:
        want.append((r["code"], r["name"]))
    pop = fpop.result() or []
    for r in pop:
        want.append((r["code"], r["name"]))
    want = list(dict.fromkeys(want))
    wc = {c: v for c, v in (state.get("whyCache2") or {}).items() if time.time() - v[0] < 86400}
    tgp = safe(tg_refresh, state, default={}) or {}
    why = safe(why_block, want, tgp, wc, default={}) or {}

    # 지금 많이 보는 종목: 순위 변화(30분 전 대비), 테마 이름, 최근 확정 수급
    pop_hist = {d: v for d, v in (state.get("popHist") or {}).items() if d == day}
    ph = pop_hist.setdefault(day, [])
    if pop and is_today and "08:00" <= slot <= "20:00":
        if ph and ph[-1]["t"] == slot:
            ph[-1] = {"t": slot, "c": [x["code"] for x in pop]}
        else:
            ph.append({"t": slot, "c": [x["code"] for x in pop]})
    base_pop = next((h for h in reversed(ph) if mins(slot) - mins(h["t"]) >= 30), ph[0] if ph else None)
    dc = state.get("dealCache") or {}
    want_deal = [x["code"] for x in pop if (dc.get(x["code"]) or {}).get("chk") != now.strftime("%Y%m%d") + ("1" if now.hour >= 16 else "0")]
    for c, r in zip(want_deal, pmap(deal_last, want_deal)):
        if r:
            r["chk"] = now.strftime("%Y%m%d") + ("1" if now.hour >= 16 else "0")
            dc[c] = r
    dc = dict(list(dc.items())[-300:])
    for i, x in enumerate(pop):
        x["tags"] = (THEME_TAGS.get(x["code"]) or [])[:2]
        if base_pop and base_pop is not (ph[-1] if ph else None):
            x["was"] = base_pop["c"].index(x["code"]) + 1 if x["code"] in base_pop["c"] else None
        x["deal"] = {k: v for k, v in (dc.get(x["code"]) or {}).items() if k in ("d", "f", "o")} or None

    # 주도 테마 흐름 (5분마다 한 장) + 테마 히스토리
    tflow = {d: v for d, v in (state.get("themeFlow") or {}).items() if d >= (now - timedelta(days=14)).strftime("%Y%m%d")}
    tev = {d: v for d, v in (state.get("themeEvents") or {}).items() if d in tflow or d == day}
    lim_t = (state.get("limitT") or {}).get(day, {}) if is_today else {}
    if is_today and th and "09:00" <= slot <= "15:35":
        snaps = tflow.setdefault(day, [])
        snap = theme_snap(th, why, slot)
        if snaps and snaps[-1]["t"] == slot:
            snaps[-1] = snap
        else:
            snaps.append(snap)
        tev[day] = theme_events(snaps, tev.get(day, []), top_all[:60], slot, lim_t)
    for x in pop:
        if lim_t.get(x["code"]):
            x["limitT"] = lim_t[x["code"]]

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
    if not cal.get("t") or time.time() - cal["t"] > 3 * 3600 or cal.get("v") != CAL_V:
        ev = safe(calendar, default=None)
        if ev is not None:
            cal = {"t": time.time(), "events": ev, "v": CAL_V}

    korea = {"kospi": kospi, "kosdaq": kosdaq, "top": top, "themes": th, "intraday": intra, "flowHist": flow.get(day, []), "day": day,
             "why": why, "streaks": streaks, "popular": pop, "themeFlow": tflow.get(day, []), "themeEvents": tev.get(day, []),
             "limitT": lim_t, "_fetched": int(time.time())}
    extra = {"foreignDays": fdays, "foreignStocks": fst, "calendar": cal.get("events", []), 
             "stocks": fall.result() or []}
    payload = {"korea": korea, "quotes": quotes, "extra": extra, "_fetched": int(time.time()), "_took": round(time.time() - t0, 1)}

    # 장마감 기록 (15:40 이후 한 번)
    days = state.get("days") or {}
    if is_today and now.hour * 100 + now.minute >= 1540 and kospi.get("status") != "OPEN" and day not in days:
        days[day] = {"korea": korea, "quotes": quotes}
    days = dict(sorted(days.items())[-20:])

    new_state = {"flow": flow, "days": days, "themeTop": theme_top, "foreignDays": fdays, "foreignStocks": fst, "cal": cal,
                 "tgPosts": tgp, "tgT": state.get("tgT"), "whyCache2": wc,
                 "popHist": pop_hist, "dealCache": dc, "themeFlow": tflow, "themeEvents": tev, "limitT": {day: lim_t} if lim_t else {}}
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
    import hashlib
    ver = hashlib.md5(b"".join(open(os.path.join(ROOT, f), "rb").read() for f in ("app.js", "notes.js", "style.css"))).hexdigest()[:8]
    for f in ("app.js", "notes.js", "style.css"):
        shutil.copy(os.path.join(ROOT, f), out)
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    for f in ("app.js", "notes.js", "style.css"):  # 휴대폰이 옛 화면 파일을 붙잡고 있지 않게 버전 꼬리표
        html = html.replace(f'"{f}"', f'"{f}?v={ver}"')
    open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(html)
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
