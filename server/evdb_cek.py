"""ev-database.org araç sayfalarını toplar.

EV Database'in genel kullanım izni otomatik toplamayı kapsamıyor (12 Aralık 2026).
Betik yalnızca yazılı onay alındıktan sonra, EVDB_IZIN=yazili ile çalışır.

    EVDB_IZIN=yazili python3 evdb_cek.py             # tüm araçlar, en yeniden eskiye (yaklaşık 9 saat), data/evdb.json yazar
    EVDB_IZIN=yazili python3 evdb_cek.py --limit 5   # deneme

İndirilen sayfalar data/evdb/ içinde saklanır; yarıda kalırsa kaldığı yerden sürer.
"""
import argparse
import gzip
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser

SITE = "https://ev-database.org"
BEKLEME_SN = 20  # istekler arası; 3 saniyede site 429 ile durdurdu
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
SAYFA_DIR = os.path.join(DATA_DIR, "evdb")
OUT_PATH = os.path.join(DATA_DIR, "evdb.json")


def _duz(parcalar):
    return " ".join("".join(parcalar).split())


class _Sayfa(HTMLParser):
    """<main> içindeki her tabloyu üstündeki h2/h3 başlığıyla toplar."""

    def __init__(self):
        super().__init__()
        self.ad = self.durum = ""
        self.bolumler, self.tablolar = {}, {}
        self.h2 = self.h3 = ""
        self.main = self.baslik_alani = False
        self.etiket = None   # metni toplanan öğe
        self.metin = []
        self.satir = []
        self.ic = 0          # başlığın içindeki alt öğe derinliği

    def handle_starttag(self, tag, attrs):
        if tag == "main":
            self.main = True
        if not self.main:
            return
        if tag == "header":
            self.baslik_alani = True
        if tag in ("h1", "h2", "h3", "td", "th") or (tag == "span" and self.baslik_alani and not self.etiket):
            self._bitir()
            self.etiket, self.metin, self.ic = tag, [], 0
        elif self.etiket in ("h2", "h3") and tag in ("span", "div"):
            self.ic += 1     # "between 325 - 660 km", yıldız puanı: başlığa katılmaz
        elif tag in ("tr", "table"):
            self._satir_bitir()

    def handle_endtag(self, tag):
        if tag == "main":
            self._satir_bitir()
            self.main = False
        if tag == "header":
            self.baslik_alani = False
        if self.etiket in ("h2", "h3") and tag in ("span", "div") and self.ic:
            self.ic -= 1
        elif tag == self.etiket:
            self._bitir()
        elif tag in ("tr", "table"):
            self._satir_bitir()

    def handle_data(self, data):
        if self.etiket and not self.ic:
            self.metin.append(data)

    def _bitir(self):
        etiket, metin = self.etiket, _duz(self.metin)
        self.etiket = None
        if etiket == "h1":
            self.ad = self.ad or metin
        elif etiket == "span":
            self.durum = self.durum or metin
        elif etiket == "h2":
            self.h2, self.h3 = metin, ""
        elif etiket == "h3":
            self.h3 = metin
        elif etiket in ("td", "th"):
            self.satir.append(metin)

    def _satir_bitir(self):
        self._bitir()
        satir, self.satir = self.satir, []
        if not self.h2 or not any(satir):
            return
        bolum = f"{self.h2} / {self.h3}" if self.h3 else self.h2
        if len(satir) == 2 and satir[0]:
            alanlar = self.bolumler.setdefault(bolum, {})
            anahtar = asil = satir[0].rstrip("* ")
            n = 2
            while anahtar in alanlar:
                anahtar, n = f"{asil} ({n})", n + 1
            alanlar[anahtar] = satir[1]
        else:
            self.tablolar.setdefault(bolum, []).append(satir)


def ayristir(html):
    s = _Sayfa()
    s.feed(html)
    s.close()
    return {"ad": s.ad, "durum": s.durum, "bolumler": s.bolumler, "tablolar": s.tablolar}


def _indir(url):
    req = urllib.request.Request(url, headers={"User-Agent": "mola-arac-toplayici/0.1"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return resp.read()
    finally:
        time.sleep(BEKLEME_SN)


def _sayfa(url, arac_id):
    yol = os.path.join(SAYFA_DIR, f"{arac_id}.html.gz")
    if os.path.exists(yol):
        with gzip.open(yol, "rt", encoding="utf-8") as f:
            return f.read()
    govde = _indir(url)
    with gzip.open(yol + ".tmp", "wb") as f:
        f.write(govde)
    os.replace(yol + ".tmp", yol)  # yarım dosya önbelleğe girmesin
    return govde.decode("utf-8")


def main():
    if os.environ.get("EVDB_IZIN") != "yazili":
        sys.exit("EV Database'den toplama durduruldu: sitenin genel şartları otomatik toplamaya izin vermiyor.\n"
                 "Yazılı onay aldıysan EVDB_IZIN=yazili ile çalıştır. Hiçbir istek atılmadı.")
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int)
    args = ap.parse_args()
    os.makedirs(SAYFA_DIR, exist_ok=True)

    harita = _indir(f"{SITE}/sitemap.xml").decode("utf-8")
    adresler = sorted(set(re.findall(rf"<loc>\s*({SITE}/car/(\d+)/[^<\s]+)", harita)), key=lambda a: int(a[1]), reverse=True)  # güncel araçlar önce
    if not adresler:
        sys.exit("Site haritasında araç adresi bulunamadı.")
    adresler = adresler[:args.limit]

    araclar, hatalar = [], []
    for n, (url, arac_id) in enumerate(adresler, 1):
        try:
            arac = ayristir(_sayfa(url, arac_id))
        except urllib.error.HTTPError as e:
            if e.code in (403, 429):
                sys.exit(f"Site isteği reddetti ({e.code}). Duruldu; izni site sahibiyle kontrol edin.")
            hatalar.append(f"{url}: {e.code}")
            continue
        except (urllib.error.URLError, TimeoutError) as e:
            hatalar.append(f"{url}: {e}")
            continue
        if not arac["ad"] or not arac["bolumler"]:
            hatalar.append(f"{url}: veri okunamadı")
            continue
        araclar.append({"id": int(arac_id), "url": url, **arac})
        if n % 50 == 0:
            print(f"{n}/{len(adresler)}", flush=True)

    # Deneme çalıştırması tam listenin üstüne yazmasın.
    yol = OUT_PATH.replace(".json", "_deneme.json") if args.limit else OUT_PATH
    with open(yol, "w", encoding="utf-8") as f:
        json.dump({"kaynak": SITE, "uretim": time.strftime("%Y-%m-%d"), "araclar": araclar}, f, ensure_ascii=False)
    print(f"{len(araclar)}/{len(adresler)} araç {yol} dosyasına yazıldı. Hata: {len(hatalar)}")
    for h in hatalar[:20]:
        print(" ", h)


if __name__ == "__main__":
    main()
