"""Prépare les photos de la carte : fond assombri, produit intact, puis vignettes.

Usage :
  python tools/import_photos.py DOSSIER              toutes les photos <ID>.webp du dossier
  python tools/import_photos.py DOSSIER --tel-quel   sans assombrir le fond
(opencv-python requis)

Le dossier contient les originaux, carrés, nommés par produit (MOJ-003.webp). Une seule photo
suffit : les autres produits gardent la leur. Les originaux ne sont jamais modifiés.
"""
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "catalog.js"
THUMB = 288
GLASS = {"COF", "ICE", "MAT", "MOJ", "MIL"}


def product_mask(im, pid):
    """Sépare le produit du décor (GrabCut), avec des repères selon la forme : verre, tasse ou assiette."""
    h, w = im.shape[:2]
    glass = pid[:3] in GLASS or pid == "DES-006"
    cup = pid[:3] == "HOT"
    m = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    rx, ry = (.27, .42) if glass else (.36, .42) if cup else (.40, .46)
    cv2.ellipse(m, (w // 2, int(h * .56)), (int(w * rx), int(h * ry)), 0, 0, 360, cv2.GC_PR_FGD, -1)
    cv2.ellipse(m, (w // 2, int(h * .60)), (int(w * .15), int(h * .20)), 0, 0, 360, cv2.GC_FGD, -1)
    corners = np.zeros((h, w), np.uint8)
    for side in (0, w):
        inner = abs(side - int(w * (.30 if glass or cup else .20)))
        cv2.fillConvexPoly(corners, np.array([[side, int(h * .70)], [side, h], [inner, h]]), 1)
    m[corners == 1] = cv2.GC_BGD
    m[int(h * .955):] = cv2.GC_BGD
    m[:int(h * .02)] = cv2.GC_BGD
    m[:int(h * .16), :int(w * .2)] = cv2.GC_BGD
    m[:int(h * .16), int(w * .82):] = cv2.GC_BGD
    if glass or cup:
        m[int(h * .45):, :int(w * .05)] = cv2.GC_BGD
        m[int(h * .45):, int(w * .95):] = cv2.GC_BGD
    if pid == "HOT-004":  # chaise claire derrière la tasse
        m[:int(h * .40)] = cv2.GC_BGD
        m[:int(h * .56), :int(w * .28)] = cv2.GC_BGD
    cv2.grabCut(im, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    f = np.isin(m, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    f = cv2.morphologyEx(f, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    f = cv2.morphologyEx(f, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(f)
    if count > 1:
        f = (labels == 1 + np.argmax(stats[1:, 4])).astype(np.uint8)
    return cv2.GaussianBlur(f.astype(np.float32), (0, 0), 5)[..., None]


def darken(im, pid):
    a = product_mask(im, pid)
    h, w = im.shape[:2]
    x = im.astype(np.float32) / 255
    hsv = cv2.cvtColor(np.clip((x - .5) * 1.10 + .5, 0, 1), cv2.COLOR_BGR2HSV)
    hsv[..., 1] = np.clip(hsv[..., 1] * 1.10, 0, 1)
    front = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)
    back = x ** 1.9 * np.array([.44, .62, .78], np.float32)  # plus sombre et plus chaud, les lampes restent visibles
    y = np.linspace(0, 1, h)[:, None, None]
    s = np.linspace(-1, 1, w)[None, :, None]
    back *= (1 - .35 * np.clip((y - .72) / .28, 0, 1)) * (1 - .35 * s ** 2)
    r = np.sqrt(s ** 2 * .8 + np.clip((y - .55) / .45, 0, 1) ** 2)
    front *= 1 - .45 * np.clip((r - .75) / .6, 0, 1)
    return (np.clip(front * a + back * (1 - a), 0, 1) * 255).astype(np.uint8)


def process(job):
    source, pid, as_is = job
    cv2.setNumThreads(1)
    im = cv2.imdecode(np.fromfile(source, np.uint8), cv2.IMREAD_COLOR)
    if not as_is:
        im = darken(im, pid)
    small = cv2.resize(im, (THUMB, THUMB), interpolation=cv2.INTER_AREA)
    for folder, image, quality in (("products", im, 86), ("thumbs", small, 78)):
        cv2.imencode(".webp", image, [cv2.IMWRITE_WEBP_QUALITY, quality])[1].tofile(ROOT / f"assets/{folder}/{pid.lower()}.webp")


def main():
    folder, as_is = Path(sys.argv[1]), "--tel-quel" in sys.argv
    text = CATALOG.read_text(encoding="utf-8")
    products = json.loads(text.split("window.FRIO_CATALOG =")[1].strip().rstrip(";"))["products"]
    ids = [p["id"] for p in products if (folder / f"{p['id']}.webp").exists()]
    (ROOT / "assets/thumbs").mkdir(exist_ok=True)
    with ProcessPoolExecutor(4) as pool:
        list(pool.map(process, [(folder / f"{pid}.webp", pid, as_is) for pid in ids]))
    for pid in ids:
        line = re.compile(rf'^(    \{{"id": "{pid}".*?"image": )(?:null|"[^"]*")(, "imageStatus": )"[^"]*"', re.M)
        text, count = line.subn(rf'\g<1>"assets/products/{pid.lower()}.webp"\g<2>"illustrative"', text)
        if count != 1:
            raise SystemExit(f"{pid} : ligne introuvable dans catalog.js")
    CATALOG.write_text(text, encoding="utf-8", newline="\n")
    print(f"{len(ids)} photos préparées")


if __name__ == "__main__":
    main()
