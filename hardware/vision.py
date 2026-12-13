"""Local OpenCV worker. One JSON request per process over private pipes."""
import os
os.environ["OPENCV_IO_MAX_IMAGE_PIXELS"] = "16000000"
import base64
import json
import sys
import cv2 as cv
import numpy as np


def decode(raw):
    image = cv.imdecode(np.frombuffer(raw, np.uint8), cv.IMREAD_COLOR)
    if image is None:
        raise ValueError("Invalid image")
    return image


def resize(img, side):
    scale = min(1, side / max(img.shape[:2]))
    return cv.resize(img, None, fx=scale, fy=scale, interpolation=cv.INTER_AREA)


def jpeg(img, side=800):
    for quality in (87, 72, 50):
        buf = cv.imencode(".jpg", resize(img, side), [cv.IMWRITE_JPEG_QUALITY, quality])[1]
        if len(buf) < 250000:
            return "data:image/jpeg;base64," + base64.b64encode(buf).decode()
    raise ValueError("Image too large")


def phash(gray):
    dct = cv.dct(cv.resize(gray, (32, 32), interpolation=cv.INTER_AREA).astype(np.float32))
    values = dct[:8, :8].flatten()[1:]
    return values > np.median(values)


def compare(original, capture):
    a, b = [resize(x, 960) for x in (original, capture)]
    clahe = cv.createCLAHE(2.0, (8, 8))
    x, y = [clahe.apply(cv.cvtColor(z, cv.COLOR_BGR2GRAY)) for z in (a, b)]
    distance = min(int(np.count_nonzero(phash(x) != phash(np.rot90(y, i)))) for i in range(4))
    orb = cv.ORB_create(nfeatures=2400, fastThreshold=12)
    ka, da = orb.detectAndCompute(x, None)
    kb, db = orb.detectAndCompute(y, None)
    matches, inliers = [], []
    spread = 0
    if min(len(ka), len(kb)) >= 2:
        matcher = cv.BFMatcher(cv.NORM_HAMMING)
        pairs = matcher.knnMatch(da, db, k=2)
        reverse = {m.queryIdx:m.trainIdx for m in matcher.match(db, da)}
        matches = [m for m,n in pairs if m.distance < .75*n.distance and reverse[m.trainIdx] == m.queryIdx]
    if len(matches) >= 8:
        p = np.float32([ka[m.queryIdx].pt for m in matches])
        q = np.float32([kb[m.trainIdx].pt for m in matches])
        H, mask = cv.findHomography(p, q, cv.RANSAC, 4)
        if H is not None and np.isfinite(H).all():
            keep = mask.ravel().astype(bool)
            inliers = [m for m,good in zip(matches, keep) if good]
            if len(inliers) >= 4:
                spread = min(cv.contourArea(cv.convexHull(points[keep])) / area
                             for points,area in [(p,x.size),(q,y.size)])
    result = "MANUAL REVIEW REQUIRED"
    if (len(inliers) >= (20 if distance <= 18 else 38) and
            len(inliers) >= .55*len(matches) and spread >= .06):
        result = "VISUALLY CONSISTENT"
    elif min(len(ka),len(kb)) >= 300 and len(matches) <= 15 and len(inliers) <= 5 and distance >= 24:
        result = "OBJECT MISMATCH"
    report = dict(result=result, features_a=len(ka), features_b=len(kb), matches=len(matches),
                  inliers=len(inliers), hash_distance=distance, method="ORB + Hamming + RANSAC homography + DCT pHash",
                  manual_review=result!="VISUALLY CONSISTENT")
    if inliers:
        overlay = cv.drawMatches(a,ka,b,kb,sorted(inliers,key=lambda m:m.distance)[:36],None,
                                 matchColor=(0,255,190),flags=cv.DrawMatchesFlags_NOT_DRAW_SINGLE_POINTS)
        report["visualization"] = jpeg(overlay, 960)
    return report


if __name__ == "__main__":
    pair = json.load(sys.stdin)
    print(json.dumps(compare(*(decode(base64.b64decode(raw)) for raw in pair))))
