"""Offline regression and threshold observations, no phone or camera needed."""
from bridge import vision
from vision import cv, np, compare
import qrcode
from skimage import data

images = [cv.cvtColor(im,cv.COLOR_RGB2BGR) for im in [data.astronaut(),data.coffee(),data.chelsea()]]
drawings = []
for k in range(2):
    img = np.full((530,620,3),255,np.uint8)
    rng = np.random.default_rng(128+k)
    for i in range(36):
        centre = tuple(rng.integers(40,485,2))
        if k:
            cv.circle(img, centre, 12+i, (12,60,30),2)
        else:
            cv.line(img, centre, tuple(rng.integers(40,485,2)), (40,10,90),2)
    drawings.append(img)


def shifted(a):
    h,w=a.shape[:2]
    transform=cv.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),
        np.float32([[32,15],[w-18,32],[w-44,h-16],[5,h-33]]))
    return cv.convertScaleAbs(cv.warpPerspective(a,transform,(w,h)),alpha=.76,beta=22)


for group in [images,drawings]:
    for i,a in enumerate(group):
        for same,b in [(True,shifted(a)),(False,group[(i+1)%len(group)])]:
            r=compare(a,b)
            print(i,same,r["matches"],r["inliers"],r["hash_distance"],r["result"])
            assert (r["result"]=="VISUALLY CONSISTENT")==same
assert compare(drawings[0],np.zeros_like(drawings[0]))["manual_review"]
token="FV1-"+"a1"*24
qr=np.array(qrcode.make(token).convert("RGB"))
assert cv.QRCodeDetector().detectAndDecode(cv.imdecode(cv.imencode(".jpg",qr)[1],1))[0]==token
assert vision(*(cv.imencode(".jpg",im)[1].tobytes() for im in drawings))["manual_review"]
print("QR JPEG, sparse input and worker passed")
