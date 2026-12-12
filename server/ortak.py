"""Dış servisler için ortak parçalar: .env, istek, bellek, kota, rota çizgisi.

Buradaki bellek yalnızca çalışan süreçte durur: Google verisi diske yazılmaz.
Diske yazılan tek şey kendi istek sayacımız.
"""

import json
import os
import threading
import time
import urllib.request
from datetime import datetime

KLASOR = os.path.dirname(os.path.abspath(__file__))
SAYAC_YOLU = os.path.join(KLASOR, "data", "sayac.json")


class ServisYok(Exception):
    """Anahtar yok, kota doldu ya da dış servis cevap vermedi: çağıran yedeğe döner."""


ENV_YOLU = os.path.join(KLASOR, ".env")


def _env_oku(yol: str) -> dict:
    try:
        with open(yol, encoding="utf-8-sig") as f:
            satirlar = f.read().splitlines()
    except OSError:
        return {}
    ciftler = (s.strip().partition("=") for s in satirlar)
    return {ad.strip(): deger.strip().strip("\"'") for ad, ayrac, deger in ciftler if ayrac and not ad.startswith("#")}


def env_yukle(yol: str = ENV_YOLU) -> None:
    """server/.env satırlarını ortama ekler; ortamda zaten olanı ezmez."""
    for ad, deger in _env_oku(yol).items():
        os.environ.setdefault(ad, deger)


def env_degeri(ad: str) -> str:
    """Ortam, yoksa server/.env; ortamı değiştirmez. Uygulama kurulurken gereken ayarlar için."""
    return os.environ.get(ad) or _env_oku(ENV_YOLU).get(ad, "")


def istek(url: str, govde: dict | None = None, basliklar: dict | None = None) -> dict:
    veri = None if govde is None else json.dumps(govde).encode()
    r = urllib.request.Request(url, data=veri, headers={"Content-Type": "application/json", **(basliklar or {})})
    try:
        with urllib.request.urlopen(r, timeout=20) as yanit:
            return json.loads(yanit.read().decode("utf-8"))
    except (OSError, ValueError) as e:
        # Adres günlüğe yazılmaz: içinde anahtar olabilir. Yalnızca durum kodu.
        print(f"Dış servis hatası: {url.split('/')[2]} {getattr(e, 'code', type(e).__name__)}")
        raise ServisYok from None


_kilit = threading.Lock()


def kotadan_al(ad: str, sinir: int, donem: str) -> None:
    """Bu dönemdeki (donem: strftime biçimi) istek sayısını artırır; sınır dolduysa ServisYok."""
    simdiki = datetime.now().strftime(donem)
    with _kilit:
        try:
            with open(SAYAC_YOLU, encoding="utf-8") as f:
                sayac = json.load(f)
        except (OSError, ValueError):
            sayac = {}
        kayit = sayac.get(ad) or {}
        adet = kayit.get("adet", 0) if kayit.get("donem") == simdiki else 0
        if adet >= sinir:
            raise ServisYok
        sayac[ad] = {"donem": simdiki, "adet": adet + 1}
        os.makedirs(os.path.dirname(SAYAC_YOLU), exist_ok=True)
        with open(SAYAC_YOLU, "w", encoding="utf-8") as f:
            json.dump(sayac, f)


def kota_dolu(ad: str, sinir: int, donem: str) -> bool:
    """Sayaca dokunmadan: bu dönemin hakkı bitti mi?"""
    try:
        with open(SAYAC_YOLU, encoding="utf-8") as f:
            kayit = json.load(f).get(ad) or {}
    except (OSError, ValueError):
        return False
    return kayit.get("donem") == datetime.now().strftime(donem) and kayit.get("adet", 0) >= sinir


_bellek: dict = {}


def bellekte(anahtar):
    """Süresi dolmamış kayıt; yoksa None."""
    kayit = _kayit(anahtar)
    return kayit[1] if kayit else None


def _kayit(anahtar):
    kayit = _bellek.get(anahtar)
    return kayit if kayit and kayit[0] > time.monotonic() else None


def bellege(anahtar, sure_sn: float, deger) -> None:
    an = time.monotonic()
    for k in [k for k, v in list(_bellek.items()) if v[0] <= an]:
        _bellek.pop(k, None)
    _bellek[anahtar] = (an + sure_sn, deger)


def bellekten(anahtar, sure_sn: float, uret):
    """uret() sonucunu sure_sn boyunca bellekte tutar. Hata saklanmaz."""
    kayit = _kayit(anahtar)
    if kayit:
        return kayit[1]  # None da bir sonuçtur (ör. alınamayan trafik bilgisi)
    deger = uret()
    bellege(anahtar, sure_sn, deger)
    return deger


def bellegi_bosalt() -> None:
    _bellek.clear()


# --- Rota çizgisi: Google'ın "encoded polyline" biçimi, 5 ondalık ---

def cizgi_yap(noktalar: list) -> str:
    parcalar, once = [], (0, 0)
    for lat, lon in noktalar:
        simdiki = (round(lat * 1e5), round(lon * 1e5))
        for fark in (simdiki[0] - once[0], simdiki[1] - once[1]):
            v = ~(fark << 1) if fark < 0 else fark << 1
            while v >= 0x20:
                parcalar.append(chr((0x20 | (v & 0x1F)) + 63))
                v >>= 5
            parcalar.append(chr(v + 63))
        once = simdiki
    return "".join(parcalar)


def cizgi_coz(metin: str) -> list:
    """Bozuk metinde ValueError."""
    sayilar, v, kaydirma = [], 0, 0
    for harf in metin:
        b = ord(harf) - 63
        if not 0 <= b < 64:
            raise ValueError("bozuk rota çizgisi")
        v |= (b & 0x1F) << kaydirma
        kaydirma += 5
        if b < 0x20:
            sayilar.append(~(v >> 1) if v & 1 else v >> 1)
            v, kaydirma = 0, 0
    if kaydirma or len(sayilar) % 2:
        raise ValueError("bozuk rota çizgisi")
    noktalar, lat, lon = [], 0, 0
    for i in range(0, len(sayilar), 2):
        lat += sayilar[i]
        lon += sayilar[i + 1]
        if abs(lat) > 90e5 or abs(lon) > 180e5:
            raise ValueError("bozuk rota çizgisi")
        noktalar.append([lat / 1e5, lon / 1e5])
    return noktalar
