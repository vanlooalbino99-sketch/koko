"""Découpe les visages HD des personas (série hd1) dans les 4 planches 4K générées.

Usage : python3 crop-hd.py <dossier des planches> <dossier public/faces>
Planches attendues : friendly.jpg, skeptic.jpg, busy.jpg, negotiator.jpg (4096 × 4096, grille 4 × 4).
Sorties : hd1/<id>.webp (480 px) et hd1-160/<id>.webp (160 px), numéros 1001 à 1064 dans l'ordre des personas
ci-dessous puis des cases (de gauche à droite, de haut en bas). Écrit aussi hd1.json (case et cadrage de chaque visage).
Besoin : Pillow, numpy, opencv-python-headless (détection du visage pour centrer le cadrage).
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageFilter

PERSONAS = ['friendly', 'skeptic', 'busy', 'negotiator']
FIRST_ID = 1001


def runs(profile, threshold=0.97, min_len=200):
    out, start = [], None
    for i, value in enumerate(profile):
        if value < threshold and start is None:
            start = i
        if value >= threshold and start is not None:
            out.append((start, i))
            start = None
    if start is not None:
        out.append((start, len(profile)))
    return [r for r in out if r[1] - r[0] >= min_len]


def cells(img):
    a = np.asarray(img).astype(int)
    white = a.min(axis=2) > 235
    rows, cols = runs(white.mean(axis=1)), runs(white.mean(axis=0))
    if len(rows) != 4 or len(cols) != 4:
        raise SystemExit(f'grille illisible : {len(rows)} lignes, {len(cols)} colonnes')
    inset = 8  # bord blanc de la case
    return [(c0 + inset, r0 + inset, c1 - inset, r1 - inset) for (r0, r1) in rows for (c0, c1) in cols]


def face_box(cell_img, detector):
    gray = cv2.cvtColor(np.asarray(cell_img), cv2.COLOR_RGB2GRAY)
    w = gray.shape[1]
    found = detector.detectMultiScale(gray, scaleFactor=1.08, minNeighbors=6, minSize=(w // 8, w // 8))
    if len(found) == 0:
        return None
    return max(found, key=lambda f: f[2] * f[3])


def square_crop(cell_w, cell_h, face):
    if face is None:
        side = int(min(cell_w, cell_h) * 0.78)
        return ((cell_w - side) // 2, int(cell_h * 0.03), side)
    x, y, w, h = face
    side = int(min(max(w * 2.15, cell_w * 0.5), min(cell_w, cell_h)))
    cx, cy = x + w / 2, y + h / 2
    left = int(round(cx - side / 2))
    top = int(round(cy - side * 0.46))
    left = max(0, min(left, cell_w - side))
    top = max(0, min(top, cell_h - side))
    return (left, top, side)


def main(src_dir, out_dir):
    detector = cv2.CascadeClassifier(os.path.join(cv2.data.haarcascades, 'haarcascade_frontalface_default.xml'))
    os.makedirs(os.path.join(out_dir, 'hd1'), exist_ok=True)
    os.makedirs(os.path.join(out_dir, 'hd1-160'), exist_ok=True)
    manifest = []
    for p, persona in enumerate(PERSONAS):
        img = Image.open(os.path.join(src_dir, f'{persona}.jpg')).convert('RGB')
        for c, (x0, y0, x1, y1) in enumerate(cells(img)):
            face_id = FIRST_ID + p * 16 + c
            cell_img = img.crop((x0, y0, x1, y1))
            face = face_box(cell_img, detector)
            left, top, side = square_crop(cell_img.width, cell_img.height, face)
            crop = cell_img.crop((left, top, left + side, top + side))
            big = crop.resize((480, 480), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=0.8, percent=35, threshold=2))
            small = crop.resize((160, 160), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=0.6, percent=45, threshold=2))
            big.save(os.path.join(out_dir, 'hd1', f'{face_id}.webp'), 'WEBP', quality=84, method=6)
            small.save(os.path.join(out_dir, 'hd1-160', f'{face_id}.webp'), 'WEBP', quality=82, method=6)
            manifest.append({
                'id': face_id,
                'persona': persona,
                'cell': c + 1,
                'crop': [x0 + left, y0 + top, side],
                'faceDetected': face is not None,
            })
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hd1.json'), 'w') as f:
        json.dump(manifest, f, indent=1)
    missed = [m['id'] for m in manifest if not m['faceDetected']]
    print(f'{len(manifest)} visages ; sans visage détecté : {missed or "aucun"}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
