#!/usr/bin/env python3
# Versions LÉGÈRES des images du site (Yarone, 29 nov 2026 : « toutes les pages doivent être rapides »).
# Les fichiers d'origine NE SONT PAS modifiés : ils servent aussi aux reçus CERFA, aux mails et aux aperçus de partage.
# Chaque version web = 3 × sa taille sur téléphone et au moins 2 × sa taille sur ordinateur (net sur les écrans haute définition), en WebP.
# À relancer si un logo ou une image ci-dessous change :  python3 scripts/images-web.py
import os
from PIL import Image
P = os.path.join(os.path.dirname(__file__), '..', 'public')
# source → (destination, largeur en px)        plus grande taille affichée (téléphone / ordinateur)
IMAGES = [
    ('logo.png',                         'logo-web.webp',                         460),  # 208 px (ne pas agrandir : source 460 px)
    ('logo-complet-accueil.png',         'logo-complet-accueil-web.webp',         410),  # 136 px téléphone (×3), 190 px ordinateur (×2)
    ('logo-complet.png',                 'logo-complet-web.webp',                 420),  # 132 px
    ('carte-de-visite/logo-complet.png', 'carte-de-visite/logo-complet-web.webp', 520),  # 172 px téléphone (×3)
    ('logo-complet-transparent.png',     'logo-complet-transparent-web.webp',     300),  # 95 px
    ('colis/chabbat.jpg',                'colis/chabbat-web.webp',                660),  # 220 px téléphone (×3), 240 px ordinateur
    # page de don (local-stripe-test/public)
    ('../local-stripe-test/public/logo.png',          '../local-stripe-test/public/logo-web.webp',          300),  # 84 px (chargement), 34 px (barre)
    ('../local-stripe-test/public/logo-complet.png',  '../local-stripe-test/public/logo-complet-web.webp',  420),  # 108 × 170 px
    ('../local-stripe-test/public/logo-complet-accueil.png', '../local-stripe-test/public/logo-complet-accueil-web.webp', 570),  # pages campagne
    ('../local-stripe-test/public/logo-asso.png',     '../local-stripe-test/public/logo-asso-web.webp',     300),  # 83 × 130 px
]
# vignettes des fêtes (96 px sur la page de don) : <nom>-vignette.webp à côté de chaque image ; la page reprend l'originale si la vignette manque
import glob
for f in sorted(glob.glob(os.path.join(P, '..', 'local-stripe-test', 'public', 'fetes', '*.jpg'))):
    if not f.endswith('-vignette.jpg'):
        IMAGES.append((os.path.relpath(f, P), os.path.relpath(f, P)[:-4] + '-vignette.webp', 300))
# pochettes de musique (automatique pour chaque nouvelle musique) : <titre>-web.webp (lecteur, « À la une » : 344 px téléphone, 440 px ordinateur)
# et <titre>-vignette.webp (liste et mini-lecteur : 54 px). Réduction proportionnelle : le ratio de la pochette ne change jamais (règle n° 1).
for f in sorted(glob.glob(os.path.join(P, 'musique', '*.jpg'))):
    r = os.path.relpath(f, P)[:-4]
    IMAGES += [(r + '.jpg', r + '-web.webp', 1000), (r + '.jpg', r + '-vignette.webp', 180)]
for src, dst, w in IMAGES:
    im = Image.open(os.path.join(P, src))
    if im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)   # réduction proportionnelle : le ratio ne bouge pas
    im.save(os.path.join(P, dst), 'WEBP', quality=88, method=6)
    print(f'{dst:45} {im.width}×{im.height}  {os.path.getsize(os.path.join(P, dst)) // 1024} Ko  (au lieu de {os.path.getsize(os.path.join(P, src)) // 1024} Ko)')
