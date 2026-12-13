"""Protocol test using JPEG fixtures and simulated HTTP responses."""
import io
from unittest.mock import patch
import qrcode
from requests import Response
from bridge import Bridge
from vision import cv, np
from skimage import data

client = Bridge(dict(camera_ip="192.168.3.2", camera_token="x"*32,
                     bridge_token="y"*32, backend="http://localhost:5173", timeout=3))
token = "FV1-" + "ab"*24
qr = np.array(qrcode.make(token).convert("RGB"))
photo = data.coffee()
challenge="d"*32


def response(image, nonce):
    r = Response()
    r.status_code = 200
    r.raw = io.BytesIO(cv.imencode(".jpg",image)[1].tobytes())
    r.headers["X-Frame-Nonce"]=nonce
    return r


def request(url, **kwargs):
    if url=="https://example.test/original":
        return response(photo, "")
    assert kwargs["headers"]["Authorization"]=="Bearer "+"x"*32
    return response(current,kwargs["headers"]["X-Frame-Nonce"])


with patch.object(client.http,"get",side_effect=request):
    current=qr
    assert client.process(dict(id="test",phase="scan"))["token"]==token
    current=photo
    job=dict(id="test",phase="capture",original="https://example.test/original",challenge=challenge)
    result=client.process(job)
    assert result["comparison"]["result"]=="VISUALLY CONSISTENT"
    assert result["challenge"]==challenge
    print("Expect one camera rejection for intentionally repeated JPEG")
    assert client.process(job)["error"]=="Camera unavailable"
    current=data.astronaut()
    assert client.process(job)["comparison"]["manual_review"]
print("Simulated camera protocol passed")
