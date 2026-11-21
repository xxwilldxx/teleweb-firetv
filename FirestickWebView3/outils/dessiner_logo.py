# Dessine l'icône (192x192) et la bannière Fire TV (320x180) : un rectangle uni avec le nom du site.
# Usage : python3 outils/dessiner_logo.py <dossier> <texte> <couleur fond> <couleur texte> [echelle]
#   texte : « ANIME|SAMA » = deux lignes sur l'icône, une seule sur la bannière
#   echelle 2 = 384x384 et 640x360 pour res/drawable-xhdpi (le stick est en 320 dpi)
#   ex. : python3 outils/dessiner_logo.py res/drawable ODRAB "#4C7B81" "#FFFFFF"
import sys
from PIL import Image, ImageDraw, ImageFont

SORTIE, TEXTE, FOND, ENCRE = sys.argv[1:5]
K = float(sys.argv[5]) if len(sys.argv) > 5 else 1
F = 4                                   # suréchantillonnage pour l'anticrénelage
POLICE = "/usr/share/fonts/truetype/ubuntu/Ubuntu[wdth,wght].ttf"

def police_grasse(taille):
    p = ImageFont.truetype(POLICE, int(taille))
    try:
        p.set_variation_by_name("Bold")
    except Exception:
        pass
    return p

def dessiner(largeur, hauteur, fichier, lignes):
    W, H = largeur * F, hauteur * F
    img = Image.new("RGB", (W, H), FOND)
    d = ImageDraw.Draw(img)
    # Plus grande taille telle que la ligne la plus large tienne dans 80 % de la largeur
    # et que l'ensemble des lignes tienne dans 70 % de la hauteur (45 % pour une seule ligne)
    taille = H * 0.45
    while True:
        p = police_grasse(taille)
        boites = [d.textbbox((0, 0), l, font=p) for l in lignes]
        larg = max(b[2] - b[0] for b in boites)
        haut = sum(b[3] - b[1] for b in boites) + (len(lignes) - 1) * taille * 0.18
        if larg <= W * 0.80 and haut <= H * (0.45 if len(lignes) == 1 else 0.70):
            break
        taille -= 2
    y = (H - haut) / 2
    for l, b in zip(lignes, boites):
        d.text(((W - (b[2] - b[0])) / 2 - b[0], y - b[1]), l, font=p, fill=ENCRE)
        y += (b[3] - b[1]) + taille * 0.18
    img.resize((largeur, hauteur), Image.LANCZOS).save(f"{SORTIE}/{fichier}")

# « ANIME|SAMA » : l'icône carrée (affichée en 80 px sur l'accueil du Fire TV) met chaque mot sur sa ligne,
# la bannière les met côte à côte.
MOTS = TEXTE.split("|")
dessiner(int(192 * K), int(192 * K), "icone.png", MOTS)
dessiner(int(320 * K), int(180 * K), "banniere.png", [" ".join(MOTS)])
print("ok")
