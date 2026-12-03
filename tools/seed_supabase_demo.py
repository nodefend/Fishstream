"""Tạo hai tài khoản dùng thử và nạp dữ liệu mẫu lên Supabase (Chặng 7).

Chạy ở thư mục gốc:  python -B tools/seed_supabase_demo.py

Cần SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY (biến môi trường hoặc tệp .env ở thư mục gốc).
Chỉ dùng thư viện chuẩn: gọi Supabase Auth Admin API và PostgREST bằng urllib.
Chạy lại an toàn: tài khoản đã có thì giữ, đặt lại mật khẩu mẫu; dữ liệu được ghi đè và version tăng 1,
nên các tab đang mở sẽ thấy xung đột và tải lại bản mới.

Khóa service_role bỏ qua Row Level Security: chỉ dùng trên máy của bạn, không đưa vào app hay Git.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEMO_PASSWORD = "Demo@123456"
STATES = ROOT / "supabase" / "demo-states.json"


def load_env():
    """Đọc .env đơn giản (KEY=VALUE); biến môi trường đã đặt thì được ưu tiên."""
    env_file = ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))
    url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not url or not key:
        sys.exit("Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY (đặt biến môi trường hoặc điền .env).")
    return url, key


class Api:
    def __init__(self, url, key):
        self.url = url
        self.headers = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}

    def call(self, method, path, body=None, headers=None):
        data = None if body is None else json.dumps(body).encode("utf-8")
        request = urllib.request.Request(self.url + path, data=data, method=method,
                                         headers={**self.headers, **(headers or {})})
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                raw = response.read().decode("utf-8")
                return response.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as error:
            raw = error.read().decode("utf-8", "replace")
            try:
                return error.code, json.loads(raw)
            except ValueError:
                return error.code, raw

    def find_user(self, email):
        page = 1
        while True:
            status, body = self.call("GET", f"/auth/v1/admin/users?page={page}&per_page=200")
            if status != 200:
                raise RuntimeError(f"Không đọc được danh sách người dùng: {status} {body}")
            users = body.get("users", []) if isinstance(body, dict) else body
            for user in users:
                if user.get("email", "").lower() == email.lower():
                    return user
            if len(users) < 200:
                return None
            page += 1

    def ensure_user(self, email):
        status, body = self.call("POST", "/auth/v1/admin/users",
                                 {"email": email, "password": DEMO_PASSWORD, "email_confirm": True})
        if status in (200, 201):
            return body["id"], "tạo mới"
        user = self.find_user(email)
        if not user:
            raise RuntimeError(f"Không tạo được {email}: {status} {body}")
        status, body = self.call("PUT", f"/auth/v1/admin/users/{user['id']}",
                                 {"password": DEMO_PASSWORD, "email_confirm": True})
        if status != 200:
            raise RuntimeError(f"Không đặt lại mật khẩu cho {email}: {status} {body}")
        return user["id"], "đã có, đặt lại mật khẩu mẫu"

    def upsert_state(self, user_id, state):
        query = urllib.parse.urlencode({"user_id": f"eq.{user_id}", "select": "version"})
        status, rows = self.call("GET", f"/rest/v1/user_states?{query}")
        if status != 200:
            raise RuntimeError(f"Không đọc được user_states (đã chạy supabase/schema.sql chưa?): {status} {rows}")
        if rows:
            version = rows[0]["version"] + 1
            status, body = self.call("PATCH", f"/rest/v1/user_states?user_id=eq.{user_id}",
                                     {"state_json": state, "version": version}, {"Prefer": "return=minimal"})
        else:
            version = 1
            status, body = self.call("POST", "/rest/v1/user_states",
                                     {"user_id": user_id, "state_json": state, "version": version},
                                     {"Prefer": "return=minimal"})
        if status not in (200, 201, 204):
            raise RuntimeError(f"Không ghi được user_states: {status} {body}")
        return version


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    url, key = load_env()
    accounts = json.loads(STATES.read_text(encoding="utf-8"))["accounts"]
    api = Api(url, key)
    for account in accounts:
        user_id, note = api.ensure_user(account["email"])
        version = api.upsert_state(user_id, account["state"])
        plan = account["state"]["plan"]
        balance = f"{plan['balance']:,}".replace(",", ".")
        print(f"{account['email']}: {note}; dữ liệu mẫu version {version} "
              f"(số dư {balance} đ, {len(plan['transactions'])} giao dịch, thực đơn {plan['menu']['days']} ngày)")
    print(f"Xong. Mật khẩu cả hai tài khoản: {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
