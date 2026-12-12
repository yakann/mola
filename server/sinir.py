"""Korumalar: IP başına hız sınırı ve beklenmeyen hatalar için sade yanıt.

Sayaçlar bellekte durur; sunucu yeniden başlayınca sıfırlanır.
ponytail: tek süreç varsayılır. Birden çok süreç ya da makine olunca sınır süreç başına
işler; o zaman ortak bir depo (ör. Redis) ya da vekil sunucuda sınır gerekir.
"""

import os
import threading
import time
import traceback
from collections import deque

from starlette.responses import JSONResponse

GENEL_DK = 60            # IP başına dakikada, bütün uçlar
PLAN_DK = 10             # IP başına dakikada, /plan ve /rota-onizleme (ikisi ortak)
PLAN_GUN = 60            # IP başına 24 saatte, /plan ve /rota-onizleme (ortak)
GOOGLE_GUN = 100         # IP başına 24 saatte, aşağıdaki uçlar ortak
PLAN_UCLARI = {"/plan", "/rota-onizleme"}
GOOGLE_UCLARI = {"/adres-ara", "/yakindaki-yemek", "/tuvaletler", "/yer", "/yakindaki-sarj", "/istasyona-rota"}
EN_COK_KAYIT = 10_000    # bu kadar kayıt birikince boşalanlar silinir

_istekler: dict[tuple[str, str], deque] = {}
_kilit = threading.Lock()


def sifirla() -> None:
    _istekler.clear()


def _kurallar(yol: str) -> list[tuple[str, int, int, str]]:
    kurallar = [("genel", GENEL_DK, 60, "Çok sık istek gönderdin. Bir dakika sonra tekrar dene.")]
    if yol in PLAN_UCLARI:
        kurallar.append(("plan", PLAN_DK, 60, "Bir dakikada çok fazla plan istedin. Biraz bekleyip tekrar dene."))
        kurallar.append(("plan-gun", PLAN_GUN, 86400, "Bugünlük plan hakkın doldu. Yarın tekrar dene."))
    if yol in GOOGLE_UCLARI:
        kurallar.append(("google", GOOGLE_GUN, 86400, "Bugünlük yer arama hakkın doldu. Yarın tekrar dene."))
    return kurallar


def asildi(ip: str, yol: str, an: float | None = None) -> tuple[str, int] | None:
    """Sınır dolduysa (mesaj, kaç sn sonra); dolmadıysa isteği sayar ve None döndürür."""
    an = time.monotonic() if an is None else an
    with _kilit:
        if len(_istekler) > EN_COK_KAYIT:
            for k in [k for k, v in _istekler.items() if v[-1] <= an - (86400 if k[0] in ("google", "plan-gun") else 60)]:
                del _istekler[k]
        sayilacak = []
        for ad, sinir, sure, mesaj in _kurallar(yol):
            zamanlar = _istekler.get((ad, ip)) or deque()
            while zamanlar and zamanlar[0] <= an - sure:
                zamanlar.popleft()
            if len(zamanlar) >= sinir:
                return mesaj, int(zamanlar[0] + sure - an) + 1
            sayilacak.append(((ad, ip), zamanlar))
        # Reddedilen istek hiçbir sayaca yazılmaz.
        for anahtar, zamanlar in sayilacak:
            zamanlar.append(an)
            _istekler[anahtar] = zamanlar
    return None


def istemci_ip(dogrudan: str, x_forwarded_for: str | None) -> str:
    """Doğrudan bağlantı adresi. X-Forwarded-For yalnızca istek MOLA_GUVENILIR_VEKIL
    adreslerinden birinden geliyorsa okunur: sağdan ilk güvenilmeyen adres."""
    vekiller = {a.strip() for a in os.environ.get("MOLA_GUVENILIR_VEKIL", "").split(",") if a.strip()}
    if dogrudan in vekiller and x_forwarded_for:
        for adres in reversed([a.strip() for a in x_forwarded_for.split(",")]):
            if adres and adres not in vekiller:
                return adres
    return dogrudan


async def koru(istek, sonraki):
    if istek.method != "OPTIONS":  # CORS ön isteği sayılmaz
        ip = istemci_ip(istek.client.host if istek.client else "?", istek.headers.get("x-forwarded-for"))
        dolu = asildi(ip, istek.url.path.rstrip("/"))
        if dolu:
            return JSONResponse({"detail": dolu[0]}, 429, {"Retry-After": str(dolu[1])})
    try:
        return await sonraki(istek)
    except Exception as e:
        # Günlüğe yalnızca hatanın türü ve yeri: ileti koordinat ya da anahtar taşıyabilir.
        yer = traceback.extract_tb(e.__traceback__)[-1]
        print(f"Beklenmeyen hata: {type(e).__name__} {os.path.basename(yer.filename)}:{yer.lineno}")
        return JSONResponse({"detail": "Sunucuda bir sorun oldu. Biraz sonra tekrar dene."}, 500)
