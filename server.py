# 호호주주 스터디 노트 - 내 PC에서 볼 때 쓰는 서버 (GitHub 사이트와 같은 화면)
# 실행: python server.py  →  http://localhost:8830
# 1분마다 collect.build_all() 을 돌려 최신 자료를 만들고, 기록은 data/state.json 에 쌓습니다.
import json, os, time, threading, urllib.parse
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import collect

PORT = int(os.environ.get("PORT", "8830"))
ROOT = os.path.dirname(os.path.abspath(__file__))
STATE = os.path.join(ROOT, "data", "state.json")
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


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass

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
        if p.path == "/api/archive":
            return self.send_json({"days": load_state().get("days", {})})
        if p.path.startswith(("/data/", "/public/")) or p.path.endswith(".py"):
            self.send_error(404)
            return
        return super().do_GET()


if __name__ == "__main__":
    threading.Thread(target=loop, daemon=True).start()
    print(f"호호주주 스터디 노트: http://localhost:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
