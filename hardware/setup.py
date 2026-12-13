"""Initialize local-only secrets without printing them or replacing existing values."""
from pathlib import Path
import json
import re
import secrets
import shutil

root = Path(__file__).resolve().parents[1]
env = root / ".env.local"
local = Path.home() / ".fanvault"
config = local / "bridge.json"
header = local / "FanVault/config.h"
header.parent.mkdir(parents=True,exist_ok=True)
if config.exists() or header.exists():
    raise SystemExit("Existing hardware configuration left untouched.")
for name in ("FanVault.ino","pins.h","config.example.h"):
    shutil.copyfile(root/"firmware/FanVault"/name,header.parent/name)
text = env.read_text(encoding="utf-8-sig") if env.exists() else ""
cfg = json.loads((root / "hardware/bridge.example.json").read_text())
cfg["camera_token"] = secrets.token_hex(32)
for name, default in [("HARDWARE_BRIDGE_TOKEN", secrets.token_hex(32)),
                      ("HARDWARE_DEVICE",cfg["device"]), ("HARDWARE_DEMO","true")]:
    match = re.search("^"+name+"=(.*)$",text,re.M)
    value = match.group(1).strip().strip('"') if match else default
    if not value:
        raise SystemExit("Remove blank "+name+" line first.")
    if not match:
        with env.open("a",encoding="utf-8") as file:
            file.write("\n"+name+"="+value+"\n")
    if name=="HARDWARE_BRIDGE_TOKEN":
        cfg["bridge_token"]=value
    if name=="HARDWARE_DEVICE":
        cfg["device"]=value
config.write_text(json.dumps(cfg,indent=2),encoding="utf-8")
template=(header.parent/"config.example.h").read_text()
header.write_text(template.replace('CAMERA_TOKEN ""','CAMERA_TOKEN "'+cfg["camera_token"]+'"'),encoding="utf-8")
print("Set Wi-Fi in",header,"and camera_ip in",config)
