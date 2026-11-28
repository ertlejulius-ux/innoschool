#!/usr/bin/env python3
"""Erzeugt die App-Symbole (PNG) für die Installation auf dem Startbildschirm.
Aufruf: python3 scripts/icons.py   (benötigt Pillow)"""
from PIL import Image, ImageDraw
import os

BLAU = (29, 95, 209, 255)
WEISS = (255, 255, 255, 255)
ziel = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'pwa')


def zeichnen(groesse, maskierbar):
    s = 4  # Überabtastung für glatte Kanten
    n = groesse * s
    img = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskierbar:
        d.rectangle([0, 0, n, n], fill=BLAU)      # volle Fläche, Betriebssystem schneidet zu
        k = 0.62                                   # Motiv im sicheren Bereich
    else:
        d.rounded_rectangle([0, 0, n - 1, n - 1], radius=int(n * 0.22), fill=BLAU)
        k = 0.78
    m = n * (1 - k) / 2
    w = n * k
    # Kalenderblatt
    d.rounded_rectangle([m, m + w * 0.10, m + w, m + w], radius=w * 0.12, fill=WEISS)
    d.rectangle([m, m + w * 0.34, m + w, m + w * 0.40], fill=BLAU)
    for fx in (0.28, 0.72):                        # Ringe
        d.rounded_rectangle([m + w * fx - w * 0.04, m, m + w * fx + w * 0.04, m + w * 0.22], radius=w * 0.04, fill=WEISS)
        d.rounded_rectangle([m + w * fx - w * 0.025, m + w * 0.015, m + w * fx + w * 0.025, m + w * 0.20], radius=w * 0.025, fill=BLAU)
    # Haken
    pts = [(m + w * 0.28, m + w * 0.68), (m + w * 0.44, m + w * 0.82), (m + w * 0.74, m + w * 0.52)]
    d.line(pts, fill=BLAU, width=int(w * 0.09), joint='curve')
    for x, y in (pts[0], pts[2]):
        r = w * 0.045
        d.ellipse([x - r, y - r, x + r, y + r], fill=BLAU)
    return img.resize((groesse, groesse), Image.LANCZOS)


for name, g, mask in [('icon-192.png', 192, False), ('icon-512.png', 512, False), ('icon-maskable-512.png', 512, True), ('apple-touch-icon.png', 180, True)]:
    zeichnen(g, mask).save(os.path.join(ziel, name))
    print('erzeugt', name)
