"""Chạy toàn bộ test trong Edge/Chrome ẩn: python tools/run_tests.py

Mã thoát: 0 khi mọi test đạt, 1 khi có test sai, 2 khi không chạy được.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

from serve import Handler

TIMEOUT_SECONDS = 60
done = threading.Event()
report = {}


class ReportHandler(Handler):
    def do_POST(self):
        if self.path != "/__report":
            self.send_error(404)
            return
        body = self.rfile.read(int(self.headers["Content-Length"]))
        self.send_response(204)
        self.end_headers()
        report.update(json.loads(body))
        done.set()

    def log_message(self, *args):
        pass


def find_browser():
    roots = [os.environ.get(k) for k in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")]
    for part in ("Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"):
        for root in filter(None, roots):
            if (Path(root) / part).is_file():
                return str(Path(root) / part)
    names = ("msedge", "google-chrome", "chromium")
    return next((path for path in map(shutil.which, names) if path), None)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    browser = find_browser()
    if not browser:
        print("Không tìm thấy Edge hoặc Chrome. Chạy tools/serve.py rồi mở /tests/ bằng tay.")
        return 2

    server = ThreadingHTTPServer(("127.0.0.1", 0), ReportHandler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/tests/?report=1"
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        process = subprocess.Popen(
            [browser, "--headless=new", "--disable-gpu", "--no-first-run",
             "--remote-debugging-port=0", f"--user-data-dir={profile}", url],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        finished = done.wait(TIMEOUT_SECONDS)
        process.terminate()
        process.wait()
    server.shutdown()

    if not finished or not report.get("results"):
        print("Trình duyệt không trả kết quả test.")
        return 2

    failed = [r for r in report["results"] if not r["ok"]]
    for row in report["results"]:
        print(f"ĐẠT  {row['name']}" if row["ok"] else f"SAI  {row['name']}: {row['error']}")
    for case in report["cases"]:
        print(f"\n{case['name']}")
        for key, value in case["result"].items():
            print(f"  {key}: {value}")
    print(f"\nTổng: {len(report['results']) - len(failed)} đạt, {len(failed)} sai")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
