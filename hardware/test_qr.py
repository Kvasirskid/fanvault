"""Synthetic ESP32-sized frames only. Run with the same venv as bridge.py."""
import unittest
from unittest.mock import patch

import numpy as np
import qrcode
from urllib3.exceptions import ReadTimeoutError

from bridge import Bridge, cv, read_artwork_qr


TOKEN = "FV1-" + "a4bcde048b1e6f29" * 3


def phone_frame(code, width, blur):
    a, b = 400 - width // 2, 300 - width // 2
    h, w = code.shape
    corners = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    target = np.float32([[a + width * .11, b], [a + width, b + width * .14],
                         [a + width * .9, b + width], [a, b + width * .93]])
    frame = cv.warpPerspective(code, cv.getPerspectiveTransform(corners, target),
                               (800, 600), borderValue=70)
    if blur:
        frame = cv.GaussianBlur(frame, (0, 0), blur)
    return cv.imdecode(cv.imencode(".jpg", frame, [cv.IMWRITE_JPEG_QUALITY, 65])[1], 1)


class ScannerTests(unittest.TestCase):
    def test_tilted_phone(self):
        code = np.array(qrcode.make(TOKEN, box_size=10, border=4).convert("L"))
        for width, blur in [(92, .8), (125, 1.3), (190, 1.9), (260, 2.4)]:
            with self.subTest(width=width, blur=blur):
                self.assertEqual(read_artwork_qr(phone_frame(code, width, blur)), TOKEN)

    def test_unrelated_or_multiple_codes(self):
        def image(value):
            return np.array(qrcode.make(value, box_size=5).convert("RGB"))
        self.assertIsNone(read_artwork_qr(image("ticket")))
        self.assertIsNone(read_artwork_qr(image("FV1-" + "x" * 48)))
        self.assertIsNone(read_artwork_qr(np.hstack([image(TOKEN), image(TOKEN[:-1] + "b")])))

    def test_timeout_recovery(self):
        client = Bridge(dict(camera_ip="192.168.3.2", camera_token="x"*32,
                             bridge_token="y"*32, backend="http://localhost:5173", timeout=3))
        job = dict(id="test", phase="scan")
        timeout = ReadTimeoutError(None, "/capture", "test timeout")
        qr = np.array(qrcode.make(TOKEN).convert("RGB"))
        frame = cv.imencode(".jpg", qr)[1].tobytes()
        with patch.object(client, "send", return_value=job) as send, \
                patch.object(client, "camera", side_effect=[timeout, frame, timeout, timeout, timeout]):
            client.poll()
            send.assert_called_once_with(None)
            client.poll()
            result = send.call_args.args[0]
            self.assertEqual(result["token"], TOKEN)
            self.assertNotIn("preview", result)
            for _ in range(3):
                client.poll()
            self.assertEqual(send.call_args.args[0]["error"], "Camera unavailable")


if __name__ == "__main__":
    unittest.main()
