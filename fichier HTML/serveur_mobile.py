#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Serveur Wi-Fi local pour l'application mobile PWA Névaris.
- Sert les 4 pages (Dés, Persos, Comptes, Noms) + comptes_data.js sans cache
- Synchronise en temps réel les données entre PC et Android via /api/sync
- Génère un QR Code SVG local sur /api/qr.svg (zéro dépendance externe)
"""

import hashlib
import http.server
import json
import os
import queue
import socket
import socketserver
import threading
import time
import urllib.parse

PORT = int(os.environ.get("NEVARIS_PORT", "8765"))
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
SYNC_FILE = os.path.join(ROOT_DIR, "sync_state.json")
SYNC_LOCK = threading.Lock()
ROLLS_LOCK = threading.Lock()
DICE_ROLLS_BY_ROOM = {}
ROLL_SUBSCRIBERS = []
MANIFEST_CACHE = {}
APK_VERSION_CODE = 7
MAX_POST_BYTES = 5 * 1024 * 1024

OTA_WEB_FILES = [
    "index.html",
    "instances.js",
    "comptes.html",
    "comptes_data.js",
    "personnages.html",
    "lancer_de_dé.html",
    "generateur_noms.html",
    "carte.html",
    "nevaris_atlas_geo.js",
    "univers.html",
    "codex_data.js",
    "mobile.html",
    "pwa.css",
    "pwa.js",
    "manifest.webmanifest",
    "icon.svg",
    "icon-192.png",
    "icon-512.png",
]

ALLOWED_STATIC_FILES = set(OTA_WEB_FILES) | {"sw.js", "NevarisRP.apk", "icon.ico"}
VALID_LOGICAL_SYNC_KEYS = {
    "nevaris_instances_v1",
    "state",
    "nevaris_characters_v1",
    "nevaris_accounts_v1",
    "nevaris_fav_names",
    "nevaris_dice_room_v1",
    "nevaris_dice_rolls_v1",
    "nevaris_world_v1",
    "nevaris_notes_v1",
    "nevaris_grimoire_v1",
    "nevaris_journal_v1",
    "nevaris_chronicle_v1",
    "nevaris_map_v1",
}


def is_valid_sync_key(k):
    if not isinstance(k, str) or len(k) > 120:
        return False
    if k in VALID_LOGICAL_SYNC_KEYS:
        return True
    if k.startswith("inst_") and "__" in k:
        inst_part, logical = k[5:].split("__", 1)
        if inst_part and logical in VALID_LOGICAL_SYNC_KEYS and logical != "nevaris_instances_v1":
            return True
    return False


def is_allowed_origin(origin):
    if not origin or origin == "null":
        return False
    try:
        u = urllib.parse.urlparse(origin)
        host = (u.hostname or "").lower()
        if host in ("localhost", "127.0.0.1", "::1", "app.nevaris.local"):
            return True
        if host.startswith("192.168.") or host.startswith("10."):
            return True
        if host.startswith("172."):
            parts = host.split(".")
            if len(parts) == 4 and parts[1].isdigit() and 16 <= int(parts[1]) <= 31:
                return True
    except Exception:
        pass
    return False


def build_app_manifest():
    files = []
    bundle_h = hashlib.sha256()
    for name in OTA_WEB_FILES:
        full = os.path.join(ROOT_DIR, name)
        try:
            st = os.stat(full)
        except OSError:
            continue
        sig = (st.st_mtime_ns, st.st_size)
        cached = MANIFEST_CACHE.get(name)
        if cached and cached[0] == sig:
            sha, size = cached[1], cached[2]
        else:
            try:
                with open(full, "rb") as f:
                    data = f.read()
                sha = hashlib.sha256(data).hexdigest()[:16]
                size = len(data)
                MANIFEST_CACHE[name] = (sig, sha, size)
            except Exception:
                continue
        bundle_h.update(f"{name}:{sha};".encode("utf-8"))
        files.append({
            "name": name,
            "url": "/" + urllib.parse.quote(name),
            "sha": sha,
            "size": size,
        })
    return {
        "bundleHash": bundle_h.hexdigest()[:16],
        "apkVersionCode": APK_VERSION_CODE,
        "fileCount": len(files),
        "files": files,
    }


def load_sync_state():
    if os.path.exists(SYNC_FILE):
        try:
            with open(SYNC_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, dict) and "keys" in data:
                    return data
        except Exception:
            pass
    return {"version": 0, "updatedAt": 0, "keys": {}}


SYNC_STATE = load_sync_state()

# Pré-charger l'historique des derniers jets de dés si présent dans sync_state.json
try:
    _saved_rolls = SYNC_STATE.get("keys", {}).get("nevaris_dice_rolls_v1")
    if isinstance(_saved_rolls, str):
        _parsed_rolls = json.loads(_saved_rolls)
        if isinstance(_parsed_rolls, list):
            for _r in _parsed_rolls[:20]:
                if isinstance(_r, dict) and _r.get("id"):
                    _rm = str(_r.get("room") or "default").strip().lower() or "default"
                    DICE_ROLLS_BY_ROOM.setdefault(_rm, []).append(_r)
except Exception:
    pass


def record_and_broadcast_roll(roll):
    if not isinstance(roll, dict) or not roll.get("id"):
        return False
    room = str(roll.get("room") or "default").strip().lower() or "default"
    with ROLLS_LOCK:
        bucket = DICE_ROLLS_BY_ROOM.setdefault(room, [])
        if any(r.get("id") == roll["id"] for r in bucket):
            return False
        bucket.insert(0, roll)
        del bucket[20:]
        subs = list(ROLL_SUBSCRIBERS)
    for sub_room, q in subs:
        if sub_room and sub_room != room:
            continue
        try:
            q.put_nowait(roll)
        except Exception:
            pass
    return True


def save_sync_state():
    tmp = SYNC_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(SYNC_STATE, f, ensure_ascii=False, indent=2)
    os.replace(tmp, SYNC_FILE)


def get_all_lan_ips():
    ips = []
    # Récupérer toutes les IPv4 locales privées (192.168.x.x, 172.16-31.x.x) en évitant les VPN 10.x si 192.168 existe
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip.startswith("127.") or ip.startswith("169.254."):
                continue
            if ip not in ips:
                ips.append(ip)
    except Exception:
        pass
    # Détecter l'IP de la route par défaut (toujours prioritaire sur VirtualBox/Docker/WSL)
    def_ip = None
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        cand = s.getsockname()[0]
        if cand and not cand.startswith("127.") and not cand.startswith("169.254."):
            def_ip = cand
    except Exception:
        pass
    finally:
        s.close()
    # Prioriser les IP 192.168.x.x (réseau box domestique) devant les interfaces VPN/virtuelles
    lan = [ip for ip in ips if ip.startswith("192.168.") or ip.startswith("172.")]
    other = [ip for ip in ips if ip not in lan]
    ordered = lan + other
    if def_ip:
        if def_ip in ordered:
            ordered.remove(def_ip)
        ordered.insert(0, def_ip)
    return ordered or ["127.0.0.1"]


def get_lan_ip():
    return get_all_lan_ips()[0]


# ---------- Générateur QR Code pur Python (Mode Byte, ECC L, Versions 1 à 4) ----------
def _gf_mul(x, y):
    r = 0
    while y:
        if y & 1:
            r ^= x
        x <<= 1
        if x & 0x100:
            x ^= 0x11d
        y >>= 1
    return r


def _rs_encode(data, ec_len):
    gen = [1]
    for i in range(ec_len):
        p = [1, 1]
        for _ in range(i):
            p[1] = _gf_mul(p[1], 2)
        ng = [0] * (len(gen) + 1)
        for j, gj in enumerate(gen):
            ng[j] ^= _gf_mul(gj, p[0])
            ng[j + 1] ^= _gf_mul(gj, p[1])
        gen = ng
    rem = list(data) + [0] * ec_len
    for i in range(len(data)):
        coef = rem[i]
        if coef != 0:
            for j in range(len(gen)):
                rem[i + j] ^= _gf_mul(gen[j], coef)
    return rem[len(data):]


def make_qr_matrix(text):
    raw = text.encode("utf-8")
    # (version, total_codewords, ec_codewords, align_pos) — ECC L (single block for V1-V4)
    specs = [
        (1, 26, 7, []),
        (2, 44, 10, [18]),
        (3, 70, 15, [22]),
        (4, 100, 20, [26]),
    ]
    spec = None
    for sp in specs:
        data_cap = sp[1] - sp[2]
        if len(raw) + 2 <= data_cap:
            spec = sp
            break
    if spec is None:
        return None

    ver, total_cw, ec_cw, aligns = spec
    data_cw = total_cw - ec_cw
    size = 17 + 4 * ver

    # Flux de bits : mode Byte (0100), longueur (8 bits), octets, terminateur
    bits = [0, 1, 0, 0]
    for b in range(7, -1, -1):
        bits.append((len(raw) >> b) & 1)
    for byte in raw:
        for b in range(7, -1, -1):
            bits.append((byte >> b) & 1)
    for _ in range(min(4, data_cw * 8 - len(bits))):
        bits.append(0)
    while len(bits) % 8 != 0:
        bits.append(0)

    cw = []
    for i in range(0, len(bits), 8):
        val = 0
        for b in bits[i:i + 8]:
            val = (val << 1) | b
        cw.append(val)
    pads = [0xEC, 0x11]
    pi = 0
    while len(cw) < data_cw:
        cw.append(pads[pi % 2])
        pi += 1

    all_cw = cw + _rs_encode(cw, ec_cw)
    all_bits = []
    for c in all_cw:
        for b in range(7, -1, -1):
            all_bits.append((c >> b) & 1)

    mat = [[None] * size for _ in range(size)]
    func = [[False] * size for _ in range(size)]

    def set_fn(r, c, v):
        if 0 <= r < size and 0 <= c < size:
            mat[r][c] = 1 if v else 0
            func[r][c] = True

    def finder(r0, c0):
        for r in range(-1, 8):
            for c in range(-1, 8):
                rr, cc = r0 + r, c0 + c
                if 0 <= rr < size and 0 <= cc < size:
                    in_border = (0 <= r <= 6 and 0 <= c <= 6) and (
                        r in (0, 6) or c in (0, 6) or (2 <= r <= 4 and 2 <= c <= 4)
                    )
                    set_fn(rr, cc, in_border)

    finder(0, 0)
    finder(0, size - 7)
    finder(size - 7, 0)

    for a in aligns:
        for r in range(-2, 3):
            for c in range(-2, 3):
                set_fn(a + r, a + c, max(abs(r), abs(c)) != 1)

    for i in range(8, size - 8):
        set_fn(6, i, i % 2 == 0)
        set_fn(i, 6, i % 2 == 0)

    # Réserver les zones de format (AVANT le module sombre obligatoire)
    for i in range(9):
        if i != 6:
            set_fn(8, i, False)
            set_fn(i, 8, False)
    for i in range(8):
        set_fn(8, size - 1 - i, False)
    for i in range(7):
        set_fn(size - 1 - i, 8, False)

    # Module sombre obligatoire (ISO/IEC 18004)
    set_fn(4 * ver + 9, 8, True)

    # Remplissage zigzag
    bi = 0
    col = size - 1
    up = True
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if up else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not func[r][c]:
                    bit = all_bits[bi] if bi < len(all_bits) else 0
                    bi += 1
                    # Masque 0 : (r + c) % 2 == 0
                    mat[r][c] = bit ^ (1 if (r + c) % 2 == 0 else 0)
        col -= 2
        up = not up

    # Format bits pour ECC L (01) + Masque 0 (000) -> 01000 -> BCH + XOR 101010000010010 = 111011111000100
    fmt = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0]
    coords1 = [(8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8), (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8)]
    coords2 = [(size - 1, 8), (size - 2, 8), (size - 3, 8), (size - 4, 8), (size - 5, 8), (size - 6, 8), (size - 7, 8),
               (8, size - 8), (8, size - 7), (8, size - 6), (8, size - 5), (8, size - 4), (8, size - 3), (8, size - 2), (8, size - 1)]
    for i, b in enumerate(fmt):
        r1, c1 = coords1[i]
        r2, c2 = coords2[i]
        mat[r1][c1] = b
        mat[r2][c2] = b

    return mat


def qr_to_svg(text):
    mat = make_qr_matrix(text)
    if not mat:
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 20"><text y="15" font-size="10">URL trop longue</text></svg>'
    n = len(mat)
    quiet = 3
    dim = n + 2 * quiet
    rects = []
    for r in range(n):
        for c in range(n):
            if mat[r][c]:
                rects.append(f'<rect x="{c + quiet}" y="{r + quiet}" width="1" height="1"/>')
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {dim} {dim}" shape-rendering="crispEdges">'
        f'<rect width="{dim}" height="{dim}" fill="#ffffff"/>'
        f'<g fill="#1b1426">{"".join(rects)}</g></svg>'
    )


class NevarisHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        origin = self.headers.get("Origin") if hasattr(self, "headers") and self.headers else None
        if origin and is_allowed_origin(origin):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def _is_allowed_static_path(self, raw_path):
        clean = urllib.parse.unquote(raw_path).lstrip("/")
        if "/" in clean or "\\" in clean or ".." in clean:
            return False
        return clean in ALLOWED_STATIC_FILES

    def do_HEAD(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path in ("/", ""):
            self.send_response(302)
            self.send_header("Location", "/index.html")
            self.end_headers()
            return
        if not self._is_allowed_static_path(parsed.path):
            self.send_error(403, "Acces refuse")
            return
        return super().do_HEAD()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def guess_type(self, path):
        if path.endswith(".apk"):
            return "application/vnd.android.package-archive"
        if path.endswith(".webmanifest"):
            return "application/manifest+json; charset=utf-8"
        if path.endswith(".js"):
            return "application/javascript; charset=utf-8"
        if path.endswith(".svg"):
            return "image/svg+xml"
        return super().guess_type(path)

    def _send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path in ("/", ""):
            self.send_response(302)
            self.send_header("Location", "/index.html")
            self.end_headers()
            return

        if parsed.path == "/api/app-manifest":
            self._send_json(build_app_manifest())
            return

        if parsed.path == "/api/info":
            ips = get_all_lan_ips()
            ip = ips[0]
            with SYNC_LOCK:
                ver = SYNC_STATE["version"]
            self._send_json({
                "ip": ip,
                "ips": ips,
                "port": PORT,
                "lanOrigin": f"http://{ip}:{PORT}",
                "lanUrl": f"http://{ip}:{PORT}/index.html",
                "syncVersion": ver
            })
            return

        if parsed.path == "/api/qr.svg":
            qs = urllib.parse.parse_qs(parsed.query)
            req_ip = qs.get("ip", [None])[0]
            target = qs.get("target", ["app"])[0]
            ips = get_all_lan_ips()
            ip = req_ip if req_ip in ips else ips[0]
            path_part = "/NevarisRP.apk" if target == "apk" else "/index.html"
            url = f"http://{ip}:{PORT}{path_part}"
            svg = qr_to_svg(url).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "image/svg+xml; charset=utf-8")
            self.send_header("Content-Length", str(len(svg)))
            self.end_headers()
            self.wfile.write(svg)
            return

        if parsed.path == "/api/rolls":
            qs = urllib.parse.parse_qs(parsed.query)
            room = (qs.get("room", [""])[0] or "").strip().lower()
            with ROLLS_LOCK:
                if room:
                    rolls_copy = list(DICE_ROLLS_BY_ROOM.get(room, []))
                else:
                    rolls_copy = []
                    for lst in DICE_ROLLS_BY_ROOM.values():
                        rolls_copy.extend(lst)
                    rolls_copy.sort(key=lambda r: r.get("ts", 0), reverse=True)
                    rolls_copy = rolls_copy[:20]
            self._send_json({"rolls": rolls_copy})
            return

        if parsed.path == "/api/rolls/stream":
            qs = urllib.parse.parse_qs(parsed.query)
            room = (qs.get("room", [""])[0] or "").strip().lower()
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            q = queue.Queue(maxsize=50)
            sub_entry = (room, q)
            with ROLLS_LOCK:
                ROLL_SUBSCRIBERS.append(sub_entry)
                recent = list(reversed(DICE_ROLLS_BY_ROOM.get(room, [])[:10])) if room else []
            try:
                self.wfile.write(b": connected\n\n")
                for r in recent:
                    line = f"data: {json.dumps(r, ensure_ascii=False)}\n\n".encode("utf-8")
                    self.wfile.write(line)
                self.wfile.flush()
                while True:
                    try:
                        roll = q.get(timeout=20)
                        line = f"data: {json.dumps(roll, ensure_ascii=False)}\n\n".encode("utf-8")
                        self.wfile.write(line)
                        self.wfile.flush()
                    except queue.Empty:
                        self.wfile.write(b": ping\n\n")
                        self.wfile.flush()
            except Exception:
                pass
            finally:
                with ROLLS_LOCK:
                    if sub_entry in ROLL_SUBSCRIBERS:
                        ROLL_SUBSCRIBERS.remove(sub_entry)
            return

        if parsed.path == "/api/sync":
            qs = urllib.parse.parse_qs(parsed.query)
            try:
                since = int(qs.get("since", ["-1"])[0])
            except (ValueError, TypeError):
                since = -1
            with SYNC_LOCK:
                cur_v = SYNC_STATE["version"]
                is_empty = (cur_v == 0 and not SYNC_STATE["keys"])
                if is_empty:
                    self._send_json({"version": 0, "empty": True, "changed": False, "keys": {}})
                elif since >= cur_v and since > 0:
                    self._send_json({"version": cur_v, "empty": False, "changed": False})
                else:
                    self._send_json({
                        "version": cur_v,
                        "empty": False,
                        "changed": True,
                        "updatedAt": SYNC_STATE["updatedAt"],
                        "keys": SYNC_STATE["keys"]
                    })
            return

        if not self._is_allowed_static_path(parsed.path):
            self.send_error(403, "Acces refuse")
            return

        return super().do_GET()

    def _read_post_body(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except (ValueError, TypeError):
            return None, "invalid Content-Length"
        if length < 0 or length > MAX_POST_BYTES:
            return None, "payload size out of bounds"
        return (self.rfile.read(length) if length > 0 else b"{}"), None

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/rolls":
            raw, err = self._read_post_body()
            if err:
                self._send_json({"error": err}, 413 if "size" in err else 400)
                return
            try:
                roll = json.loads(raw.decode("utf-8"))
                added = record_and_broadcast_roll(roll)
                self._send_json({"ok": True, "added": added})
            except Exception as e:
                self._send_json({"error": str(e)}, 400)
            return

        if parsed.path == "/api/sync":
            raw, err = self._read_post_body()
            if err:
                self._send_json({"error": err}, 413 if "size" in err else 400)
                return
            try:
                body = json.loads(raw.decode("utf-8"))
                incoming = body.get("keys", {})
                if not isinstance(incoming, dict):
                    self._send_json({"error": "invalid keys"}, 400)
                    return
                with SYNC_LOCK:
                    changed = False
                    for k, v in incoming.items():
                        if not is_valid_sync_key(k):
                            continue
                        if v is None:
                            if k in SYNC_STATE["keys"]:
                                del SYNC_STATE["keys"][k]
                                changed = True
                        elif isinstance(v, str):
                            if SYNC_STATE["keys"].get(k) != v:
                                SYNC_STATE["keys"][k] = v
                                changed = True
                    if changed:
                        SYNC_STATE["version"] += 1
                        SYNC_STATE["updatedAt"] = int(time.time() * 1000)
                        save_sync_state()
                    ver = SYNC_STATE["version"]
                self._send_json({"ok": True, "version": ver, "changed": changed})
            except Exception as e:
                self._send_json({"error": str(e)}, 400)
            return

        self.send_error(404)

    def log_message(self, format, *args):
        # Logs discrets (ignorer le polling /api/sync et comptes_data.js pour garder la console lisible)
        msg = format % args
        if "/api/sync" in msg or "/api/rolls" in msg or "/api/app-manifest" in msg or "comptes_data.js" in msg:
            return
        try:
            print(f"  [HTTP] {self.address_string()} - {msg}")
        except Exception:
            pass


class ThreadedHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def is_port_in_use(port):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(0.4)
    try:
        return s.connect_ex(("127.0.0.1", port)) == 0
    finally:
        s.close()


def safe_print(text):
    try:
        print(text)
    except Exception:
        pass


def main():
    if is_port_in_use(PORT):
        safe_print(f"Serveur Nevaris deja actif sur le port {PORT}.")
        return

    ip = get_lan_ip()
    safe_print("=" * 62)
    safe_print("   NEVARIS — SERVEUR APP MOBILE & SYNCHRO WI-FI EN DIRECT")
    safe_print("=" * 62)
    safe_print(f"  Sur ce PC        : http://localhost:{PORT}/index.html")
    safe_print(f"  Sur ton Android  : http://{ip}:{PORT}/index.html")
    safe_print(f"  Aide & QR Code   : http://localhost:{PORT}/mobile.html")
    safe_print("=" * 62)
    safe_print("  Laisse cette fenetre ouverte pendant ta session de jeu.")
    safe_print("  Appuie sur Ctrl+C pour arreter le serveur.\n")

    try:
        with open(os.path.join(ROOT_DIR, ".serveur_mobile.pid"), "w", encoding="utf-8") as f:
            f.write(str(os.getpid()))
    except Exception:
        pass

    try:
        server = ThreadedHTTPServer(("0.0.0.0", PORT), NevarisHandler)
    except OSError:
        safe_print(f"Le port {PORT} est deja utilise.")
        return

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        safe_print("\nArret du serveur Nevaris.")
        server.server_close()


if __name__ == "__main__":
    main()

