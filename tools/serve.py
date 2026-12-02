"""Máy chủ cục bộ: python tools/serve.py [cổng]"""
import sys
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote

from chat_agent import AgentError, answer, enabled

ROOT = Path(__file__).resolve().parent.parent
AGENT_SLOT = threading.BoundedSemaphore(1)


class Handler(SimpleHTTPRequestHandler):
    # Windows có thể khai báo .js là text/plain, khiến trình duyệt từ chối module.
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".css": "text/css",
        ".html": "text/html; charset=utf-8",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def safe_host(self):
        host = self.headers.get('Host', '')
        return host in {f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}'}

    def do_GET(self):
        if not self.safe_host():
            self.send_error(403)
            return
        path = unquote(urlsplit(self.path).path)
        if path == '/api/chat/status':
            self.send_json(200, {'enabled': enabled()})
        elif any(part.startswith('.') for part in path.split('/') if part):
            self.send_error(404)
        else:
            super().do_GET()

    def do_HEAD(self):
        if not self.safe_host() or any(part.startswith('.') for part in unquote(urlsplit(self.path).path).split('/') if part):
            self.send_error(404)
            return
        super().do_HEAD()

    def do_POST(self):
        if urlsplit(self.path).path != '/api/chat':
            self.send_json(404, {'error': 'Không có API này.'})
            return
        if (not self.safe_host() or self.headers.get('X-Fishstream-Client') != '1'
                or self.headers.get('Origin') not in (None, 'http://' + self.headers.get('Host', ''))):
            self.send_json(403, {'error': 'Yêu cầu phải gửi từ Fishstream trên máy này.'})
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            length = 0
        if not 0 < length <= 131072:
            self.send_json(413, {'error': 'Yêu cầu trống hoặc quá lớn.'})
            return
        if not AGENT_SLOT.acquire(blocking=False):
            self.send_json(429, {'error': 'AI đang xử lý một yêu cầu. Hãy chờ rồi thử lại.'})
            return
        try:
            payload = json.loads(self.rfile.read(length))
            self.send_json(200, answer(payload))
        except (ValueError, UnicodeDecodeError):
            self.send_json(400, {'error': 'Dữ liệu JSON không hợp lệ.'})
        except AgentError as error:
            self.send_json(error.status, {'error': str(error)})
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            AGENT_SLOT.release()


class Server(ThreadingHTTPServer):
    # Mặc định 5 làm kết nối phải thử lại khi trình duyệt nạp nhiều module cùng lúc.
    request_queue_size = 128


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"Fishstream: http://127.0.0.1:{port}/", flush=True)
    print('AI OpenAI: ' + ('đã cấu hình' if enabled() else 'chưa cấu hình OPENAI_API_KEY'), flush=True)
    print(f"Trang test: http://127.0.0.1:{port}/tests/")
    try:
        Server(("127.0.0.1", port), Handler).serve_forever()
    except KeyboardInterrupt:
        pass
