"""Outbound polling only. No listening port or cloud access to the camera."""
import base64
import hashlib
import hmac
from ipaddress import IPv4Address
import json
from pathlib import Path
import re
import secrets
import subprocess
import sys
import time
from urllib.parse import urlparse
import requests
import zxingcpp
from urllib3.exceptions import HTTPError as TransportError
from vision import cv, decode, jpeg

ROOT = Path(__file__).parent


def read_artwork_qr(image):
    """Read only artwork codes. Keep scanning past unrelated phone and ticket QRs."""
    gray = cv.cvtColor(image, cv.COLOR_BGR2GRAY)

    def variants():
        yield gray
        # Mild unsharp mask for soft edges from a fixed-focus camera.
        sharp = cv.addWeighted(gray, 2, cv.GaussianBlur(gray, (0, 0), 1.4), -1, 0)
        yield sharp
        # Enlarge small modules on the native 800x600 frame before binarization.
        if max(gray.shape) <= 1024:
            yield cv.resize(sharp, None, fx=2, fy=2, interpolation=cv.INTER_CUBIC)
        yield cv.adaptiveThreshold(gray, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C,
                                   cv.THRESH_BINARY, 31, 5)

    for frame in variants():
        codes = zxingcpp.read_barcodes(frame, formats=zxingcpp.BarcodeFormat.QRCode)
        matches = {code.bytes for code in codes if re.fullmatch(rb"FV1-[0-9a-f]{48}", code.bytes)}
        if matches:
            return matches.pop().decode("ascii") if len(matches) == 1 else None
    return None


def vision(original, frame):
    pair = [base64.b64encode(raw).decode() for raw in (original, frame)]
    proc = subprocess.run([sys.executable, str(ROOT/"vision.py")], input=json.dumps(pair),
                          capture_output=True, text=True, check=True, timeout=20)
    return json.loads(proc.stdout)


def trusted(url):
    u = urlparse(url)
    return u.scheme == "https" or (u.scheme == "http" and u.hostname in ("127.0.0.1","localhost"))


class Bridge:
    def __init__(self, cfg):
        self.cfg = cfg
        self.ip = IPv4Address(cfg["camera_ip"])
        self.api = cfg["backend"].rstrip("/") + "/api/public-routes/camera"
        if not trusted(self.api) or not self.ip.is_private or self.ip.is_loopback:
            raise ValueError("Use HTTPS or local FANVAULT and a private LAN camera")
        if min(len(cfg[k]) for k in ("camera_token","bridge_token")) < 32 or cfg["camera_token"] == cfg["bridge_token"]:
            raise ValueError("Set two different tokens with at least 32 characters")
        self.http = requests.Session()
        self.http.trust_env = False
        self.previous = None
        self.pending = None
        self.failed_scan = None
        self.failures = 0

    def send(self, body):
        data = json.dumps(body, separators=(",",":")).encode()
        stamp = str(int(time.time()*1000))
        device = self.cfg["device"]
        sig = hmac.new(self.cfg["bridge_token"].encode(), (device+"."+stamp+".").encode()+data, hashlib.sha256)
        response = self.http.post(self.api, data=data, timeout=10, allow_redirects=False,
            headers={"X-Device":device,"X-Time":stamp,"X-Signature":sig.hexdigest(),"Content-Type":"application/json"})
        if response.status_code == 409:
            self.pending = None
        if response.status_code != 200:
            raise ValueError("Backend HTTP "+str(response.status_code))
        return response.json()

    def camera(self, test, challenge=None):
        nonce = challenge or secrets.token_hex(16)
        with self.http.get("http://"+str(self.ip)+("/status" if test else "/capture"),
                headers={"Authorization":"Bearer "+self.cfg["camera_token"],"X-Frame-Nonce":nonce},
                stream=True, allow_redirects=False,timeout=self.cfg["timeout"]) as r:
            if r.status_code != 200:
                raise ValueError("Camera refused")
            if test and r.json().get("ready") is True:
                return
            raw = r.raw.read(1500001)
            if (r.headers.get("X-Frame-Nonce") != nonce or len(raw)>1500000 or
                    not raw.startswith(b"\xff\xd8") or not raw.endswith(b"\xff\xd9")):
                raise ValueError("Invalid frame")
            return raw

    def process(self, job):
        phase = job["phase"]
        result = dict(id=job["id"],phase=phase,address=str(self.ip))
        error = "Camera unavailable"
        try:
            if phase == "capture":
                result["challenge"] = job["challenge"]
                error = "Original unavailable"
                url = job["original"]
                if not trusted(url):
                    raise ValueError()
                with self.http.get(url,timeout=10,stream=True,allow_redirects=False) as r:
                    original = r.raw.read(8388609)
                    if r.status_code != 200 or len(original)>8388608:
                        raise ValueError()
                error = "Camera unavailable"
            raw = self.camera(phase=="test",job.get("challenge"))
            if phase=="test":
                return result
            digest = hashlib.sha256(raw).digest()
            if phase=="capture" and self.previous == digest:
                raise ValueError("Stale camera frame")
            self.previous = digest
            image = decode(raw)
            if phase=="scan":
                value = read_artwork_qr(image)
                if value:
                    result["token"] = value
                    return result
            result["preview"] = jpeg(image,800 if phase in ("capture","photo") else 480)
            if phase=="capture":
                error = "Comparison unavailable"
                result["comparison"] = vision(original,raw)
        except (ValueError, KeyError, requests.RequestException, TransportError, OSError,
                subprocess.SubprocessError, cv.error, RuntimeError):
            result["error"] = error
            print(error,flush=True)
        return result

    def poll(self):
        if self.pending is None:
            job = self.send(None)
            if not job:
                return False
            result = self.process(job)
            if job["phase"] == "scan" and result.get("error") == "Camera unavailable":
                # Re-poll before retrying so a stop or expiry takes effect.
                self.failures = self.failures + 1 if self.failed_scan == job["id"] else 1
                self.failed_scan = job["id"]
                if self.failures < 3:
                    return False
            self.failed_scan = None
            self.pending = result
        scanning = self.pending["phase"] == "scan" and "preview" in self.pending
        self.send(self.pending)
        self.pending = None
        return scanning

    def run(self):
        print("Polling FANVAULT. Start a session in Hardware Settings.",flush=True)
        while True:
            scanning = False
            try:
                scanning = self.poll()
            except (ValueError, requests.RequestException, TransportError) as exc:
                print(str(exc) if str(exc).startswith("Backend HTTP") else "Backend unavailable",flush=True)
            time.sleep(.2 if scanning else max(.5,self.cfg["interval"]))


def configure_camera(path, cfg, address):
    """Only save an operator-supplied LAN address after checking camera readiness."""
    candidate = dict(cfg, camera_ip=str(IPv4Address(address)))
    client = Bridge(candidate)
    client.camera(True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(candidate, indent=2), encoding="utf-8")
    tmp.replace(path)
    return client


if __name__=="__main__":
    config_path = Path.home()/".fanvault/bridge.json"
    config = json.loads(config_path.read_text(encoding="utf-8-sig"))
    if "--configure-camera" in sys.argv:
        address = input("ESP32-CAM IP from Serial Monitor (115200 baud): ").strip()
        try:
            bridge = configure_camera(config_path, config, address)
        except (ValueError, OSError, requests.RequestException):
            sys.exit("Camera not ready. Check IP, Wi-Fi, camera init and token. Address not saved.")
        print("Camera ready. Saved", bridge.ip)
    else:
        bridge = Bridge(config)
    bridge.run()
