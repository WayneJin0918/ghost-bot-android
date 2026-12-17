#!/usr/bin/env python3
"""Zero-dependency LAN / Tailscale reverse proxy for connecting Ghost Bot Android APK
to a local `the-harness` Host (which binds only to 127.0.0.1 by default).

Usage:
    python3 harness_mobile_bridge.py
    python3 harness_mobile_bridge.py --port 8765 --target http://127.0.0.1:41234 --token YOUR_TOKEN
"""
from __future__ import annotations

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request


def detect_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def discover_local_host() -> tuple[str, str]:
    candidates = []
    for env_key in ("HARNESS_DATA", "HARNESS_HOME"):
        val = os.environ.get(env_key)
        if val:
            candidates.append(Path(val) / "host.json")
    home = Path.home()
    candidates.extend([
        home / ".local" / "share" / "the-harness" / "host.json",
        home / ".harness" / "host.json",
        home / "Library" / "Application Support" / "the-harness" / "host.json",
        home / "AppData" / "Local" / "the-harness" / "host.json",
    ])
    for path in candidates:
        if not path.is_file():
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        url = str(data.get("url") or "").strip().rstrip("/")
        token = str(data.get("token") or data.get("key") or "").strip()
        if url:
            return url, token
    return "", ""


def make_handler(target_base: str, expected_token: str):
    parsed_target = urllib.parse.urlparse(target_base)

    class ProxyHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt, *args):
            pass

        def _is_authorized(self) -> tuple[bool, bool]:
            """Returns (authorized, via_query_token)."""
            parsed_path = urllib.parse.urlparse(self.path)
            if parsed_path.path.startswith("/static/"):
                return True, False
            if not expected_token:
                return True, False
            q = urllib.parse.parse_qs(parsed_path.query)
            if expected_token in q.get("token", []):
                return True, True
            for hdr in ("X-Session-API-Key", "X-Harness-Token"):
                if self.headers.get(hdr) == expected_token:
                    return True, False
            cookie = self.headers.get("Cookie", "")
            if expected_token in cookie:
                return True, False
            return False, False

        def _proxy(self):
            authed, via_query = self._is_authorized()
            if not authed:
                body = b'{"error":"unauthorized: missing session token"}'
                self.send_response(401)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            length = int(self.headers.get("Content-Length", "0") or "0")
            body = self.rfile.read(length) if length > 0 else None

            upstream_url = f"{target_base}{self.path}"
            req_headers = {}
            for k, v in self.headers.items():
                if k.lower() in ("host", "connection", "accept-encoding"):
                    continue
                req_headers[k] = v
            req_headers["Host"] = parsed_target.netloc
            if expected_token:
                req_headers.setdefault("X-Session-API-Key", expected_token)
                req_headers.setdefault("X-Harness-Token", expected_token)

            req = urllib.request.Request(upstream_url, data=body, headers=req_headers, method=self.command)
            try:
                resp = urllib.request.urlopen(req, timeout=120)
            except urllib.error.HTTPError as err:
                resp = err
            except Exception as exc:
                msg = json.dumps({"error": f"upstream host unreachable: {exc}"}).encode("utf-8")
                self.send_response(502)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(msg)))
                self.end_headers()
                self.wfile.write(msg)
                return

            with resp:
                self.send_response(resp.status)
                is_sse = "text/event-stream" in str(resp.headers.get("Content-Type", "")).lower()
                has_content_length = False
                for k, v in resp.headers.items():
                    kl = k.lower()
                    if kl in ("transfer-encoding", "connection"):
                        continue
                    if kl == "content-length":
                        has_content_length = True
                    self.send_header(k, v)
                if via_query and expected_token:
                    self.send_header("Set-Cookie", f"ghost_bridge_token={expected_token}; Path=/; HttpOnly; SameSite=Lax")
                if is_sse:
                    self.send_header("Cache-Control", "no-cache")
                    self.send_header("Connection", "close")
                    self.close_connection = True
                elif not has_content_length:
                    self.send_header("Connection", "close")
                    self.close_connection = True
                self.end_headers()

                if is_sse:
                    while True:
                        line = resp.readline()
                        if not line:
                            break
                        try:
                            self.wfile.write(line)
                            self.wfile.flush()
                        except BrokenPipeError:
                            break
                else:
                    while True:
                        chunk = resp.read(16384)
                        if not chunk:
                            break
                        try:
                            self.wfile.write(chunk)
                        except BrokenPipeError:
                            break

        def do_GET(self): self._proxy()
        def do_POST(self): self._proxy()
        def do_PUT(self): self._proxy()
        def do_PATCH(self): self._proxy()
        def do_DELETE(self): self._proxy()
        def do_OPTIONS(self): self._proxy()

    return ProxyHandler


def print_qr_if_available(url: str) -> None:
    try:
        import qrcode  # type: ignore
        qr = qrcode.QRCode(border=1)
        qr.add_data(url)
        qr.print_ascii(invert=True)
    except Exception:
        print("(提示: 安装 `pip install qrcode` 可在终端直接打印二维码；也可直接复制下方链接到手机 App)")


def main() -> None:
    parser = argparse.ArgumentParser(description="LAN/Tailscale bridge for Ghost Bot Android APK")
    parser.add_argument("--bind", default="0.0.0.0", help="Interface to bind (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8765, help="Bridge listen port (default: 8765)")
    parser.add_argument("--target", default="", help="Local the-harness host URL (auto-discovered if omitted)")
    parser.add_argument("--token", default="", help="Session token (auto-discovered if omitted)")
    parser.add_argument("--no-qr", action="store_true", help="Skip printing terminal QR code")
    args = parser.parse_args()

    target, token = args.target.strip().rstrip("/"), args.token.strip()
    if not target:
        target, auto_token = discover_local_host()
        token = token or auto_token
    if not target:
        sys.exit("未自动发现运行中的 the-harness Host。请先启动桌面端，或用 --target http://127.0.0.1:<端口> --token <token> 指定。")

    lan_ip = detect_lan_ip()
    pair_url = f"http://{lan_ip}:{args.port}/" + (f"?token={urllib.parse.quote(token)}" if token else "")
    print("\n=== Ghost Bot Android 配对桥接已启动 ===")
    print(f"上游本地 Host : {target}")
    print(f"手机连接地址  : {pair_url}\n")
    if not args.no_qr:
        print_qr_if_available(pair_url)
    print("\n在手机 Ghost Bot ->「连接与设置」中扫码或粘贴上方链接即可接入（Ctrl+C 退出）。", flush=True)

    server = ThreadingHTTPServer((args.bind, args.port), make_handler(target, token))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止桥接服务。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
