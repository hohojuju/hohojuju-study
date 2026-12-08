# 호호주주 스터디 노트 - 내 PC에서 볼 때 쓰는 서버 (GitHub 사이트와 같은 화면)
# 실행: python server.py  →  http://localhost:8830
# 1분마다 collect.build_all() 을 돌려 최신 자료를 만들고, 기록은 data/state.json 에 쌓습니다.
import json, os, time, threading, urllib.parse
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import collect

PORT = int(os.environ.get("PORT", "8830"))
ROOT = os.path.dirname(os.path.abspath(__file__))
STATE = os.path.join(ROOT, "data", "state.json")
NOTES = os.path.join(ROOT, "data", "notes.json")   # 아이디어, 투자 일지, 내 일정 (이 PC에 파일로 저장, OneDrive로 백업됨)
os.makedirs(os.path.dirname(STATE), exist_ok=True)
LATEST = {"payload": None}


def load_state():
    try:
        with open(STATE, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def loop():
    state = load_state()
    while True:
        try:
            payload, state = collect.build_all(state)
            LATEST["payload"] = payload
            with open(STATE, "w", encoding="utf-8") as f:
                json.dump(state, f, ensure_ascii=False)
        except Exception as e:
            print("수집 오류:", e)
        time.sleep(60)


GH = r"C:\Program Files\GitHub CLI\gh.exe"


def kick():
    # GitHub 예약 실행은 자주 밀리거나 빠져서, 이 PC가 켜져 있으면 직접 갱신을 부탁한다
    # 평일 장중(09:00~16:00)은 10분마다, 그 밖에는 1시간마다
    import subprocess
    last = 0
    while True:
        t = time.localtime()
        market = t.tm_wday < 5 and 9 <= t.tm_hour < 16
        gap = 600 if market else 3600
        if time.time() - last >= gap:
            try:
                subprocess.run([GH, "workflow", "run", "update.yml", "-R", "hohojuju/hohojuju-study"],
                               capture_output=True, timeout=60)
                last = time.time()
            except Exception as e:
                print("GitHub 갱신 요청 실패:", e)
        time.sleep(30)


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass

    def end_headers(self):
        if "Cache-Control" not in "".join(str(h) for h in getattr(self, "_headers_buffer", [])):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_json(self, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        p = urllib.parse.urlparse(self.path)
        if p.path == "/api/all":
            return self.send_json(LATEST["payload"] or {"loading": True})
        if p.path == "/api/notes":
            try:
                with open(NOTES, encoding="utf-8") as f:
                    return self.send_json(json.load(f))
            except Exception:
                return self.send_json({})
        if p.path == "/api/archive":
            st = load_state()
            return self.send_json({"days": st.get("days", {}), "themeFlow": st.get("themeFlow", {}), "themeEvents": st.get("themeEvents", {})})
        if p.path in ("/", "/index.html"):  # 화면 파일에 버전 꼬리표를 붙여 브라우저가 옛 파일을 쓰지 않게
            html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
            for f in ("app.js", "notes.js", "style.css"):
                html = html.replace(f'"{f}"', f'"{f}?v={int(os.path.getmtime(os.path.join(ROOT, f)))}"')
            body = html.encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        if p.path.startswith(("/data/", "/public/")) or p.path.endswith(".py"):
            self.send_error(404)
            return
        return super().do_GET()

    def do_POST(self):
        # 다른 사이트가 몰래 덮어쓰지 못하게 이 페이지만 붙이는 머리말을 확인 (다른 출처는 브라우저가 미리 막음)
        if urllib.parse.urlparse(self.path).path != "/api/notes" or self.headers.get("X-Notes") != "1":
            self.send_error(404)
            return
        n = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(n).decode("utf-8"))
        if os.path.exists(NOTES):  # 덮어쓰기 전에 하루 한 번 백업
            bak = os.path.join(ROOT, "data", "notes-backup-" + time.strftime("%Y%m%d") + ".json")
            if not os.path.exists(bak):
                os.replace(NOTES, bak)
        tmp = NOTES + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(body, f, ensure_ascii=False, indent=1)
        os.replace(tmp, NOTES)
        self.send_json({"ok": True, "saved": int(time.time())})


if __name__ == "__main__":
    threading.Thread(target=loop, daemon=True).start()
    if os.path.exists(GH) and os.environ.get("NO_KICK") != "1":
        threading.Thread(target=kick, daemon=True).start()
    print(f"호호주주 스터디 노트: http://localhost:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
