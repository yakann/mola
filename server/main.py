"""RoadFuel sunucusu: örnek plan ve rota koridorundaki şarj istasyonları.

Çalıştırma (server/ klasöründe):
    python -m uvicorn main:app --port 8000 --no-proxy-headers

--no-proxy-headers: hız sınırı bağlantının kendi adresine bakar; X-Forwarded-For'u yalnızca
MOLA_GUVENILIR_VEKIL ayarlıysa sunucunun kendisi okur (sinir.py).

İstasyonlar yalnızca data/stations.json dosyasından okunur; sunucu EPDK'yı
çağırmaz (kota çok sıkı, dosya `python epdk_fetch.py` ile ayrıca üretilir).

KVKK: rotalar ve konumlar saklanmaz ve günlüğe yazılmaz. Koordinatlar bu yüzden
adres satırında değil, istek gövdesinde gelir.

Anahtarlar server/.env içinde (git'e girmez). GOOGLE_SERVER_KEY varsa rota Google
Routes'tan, yoksa (ya da kota dolunca) OSRM'nin demo sunucusundan alınır.
"""

import glob
import hashlib
import json
import math
import os
import statistics
import subprocess
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Annotated, Callable, Literal, Optional

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import fiyat
import google_api
import hava
import hesap
import sapma
import sinir
import tomtom_api
import yakit as yakit_plani
import yakit_fiyat
import yol_ustu
from corridor import (STATIONS_PATH, cumulative_km, fetch_route, haversine, point_to_route, simplify,
                      stations_along)
from ortak import ServisYok, bellekten, cizgi_coz, cizgi_yap, env_degeri, env_yukle

CIKIS_YUZDE = 85           # uygulama göndermezse çıkış şarjı
SARJ_HEDEF_YUZDE = 80      # uygulama göndermezse molada şarj hedefi
EN_AZ_VARIS_YUZDE = 20     # tutucu: %15'in altına hiç düşülmesin diye pay
TRAFIK_PAYI = 1.10         # YER TUTUCU: rota süresi trafiksiz; saatlere bu pay eklenir
ON_ISITMA_DK = 20          # moladan bu kadar önce batarya ön ısıtma hatırlatılır
TR = timezone(timedelta(hours=3))  # Türkiye saati; yaz saati yok
YEDEK_EN_AZ_YUZDE = 15     # yedeğe bu payın altında varılacaksa yedek gösterilmez

KORIDOR_KM = 2.0
YAKIT_PATH = os.path.join(os.path.dirname(STATIONS_PATH), "yakit_istasyonlari.json")
DINLENME_PATH = os.path.join(os.path.dirname(STATIONS_PATH), "dinlenme_yerleri.json")
ZIYARET_SAATLERI = ("09:00", "18:00")  # VARSAYIM: müze ve tarihi yere bu saatler dışında varılmaz
SAPMA_SINIR_DK = 12         # gerçek sapması bundan uzun istasyon atlanır
EN_AZ_DC_KW = 100.0
AC_VARSAYILAN_KW = 11.0     # aracın AC gücü bilinmiyorsa
GUC_ETIKETI = {"ac": "AC", "dc": "DC", "120": "120 kW+", "180": "180 kW+"}
# Seçilen güçle yol tamamlanmıyorsa sırayla denenecekler.
ALT_SECENEK = {"180": ("120", "dc", "ac"), "120": ("dc", "ac"), "dc": ("ac",), "ac": ("dc",)}
TERCIH_PENCERESI_KM = 60.0  # menzilin son bu kadarındaki istasyonlar öncelikli


def _surum() -> str:
    """Sunucu kodunun özeti: commit'lenmemiş değişiklik de değiştirir."""
    ozet = hashlib.sha1()
    for yol in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), "*.py"))):
        if os.path.basename(yol).startswith("test_"):
            continue  # sunucu testleri yüklemez
        with open(yol, "rb") as f:
            ozet.update(f.read())
    return ozet.hexdigest()[:10]


def _commit() -> Optional[str]:
    try:
        return subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True, check=True,
                              cwd=os.path.dirname(os.path.abspath(__file__))).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return None


SURUM, COMMIT = _surum(), _commit()  # sunucu başlarken yüklenen kod


class SarjSatiri(BaseModel):
    istasyonKw: float = Field(gt=0, le=1000)
    ortKw: float = Field(gt=0, le=500)


class Arac(BaseModel):
    """Varsayılan değerler ÖRNEK araç: uygulama seçim göndermezse kullanılır."""
    bataryaKwh: float = Field(ge=10, le=250)    # kullanılabilir kapasite
    tuketimKwh100: float = Field(ge=8, le=45)   # otoyol tüketimi, ılık hava
    maksDcKw: float = Field(ge=20, le=500)
    # Aşağıdakiler araç verisinde varsa gelir.
    tuketimSogukKwh100: Optional[float] = Field(default=None, ge=8, le=60)
    ortDcKw: Optional[float] = Field(default=None, gt=0, le=500)  # %10–80 ortalaması
    dcTablo: Optional[list[SarjSatiri]] = Field(default=None, max_length=20)
    soket: Optional[Literal["CCS", "CHAdeMO"]] = None
    onIsitma: bool = False
    acKw: Optional[float] = Field(default=None, gt=0, le=50)


ORNEK_ARAC = Arac(bataryaKwh=77, tuketimKwh100=20, maksDcKw=150)


PlaceId = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{10,300}$")]  # Google adresine yazılır
Oturum = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{8,36}$")]


# Türkiye ve yakın çevresi; dışındaki koordinat 422.
ENLEM_ARALIGI = (34.0, 44.0)
BOYLAM_ARALIGI = (24.0, 47.0)
EN_COK_CIZGI_NOKTASI = 10_000  # 500 m'de bir noktayla ~5.000 km
Enlem = Annotated[float, Field(ge=ENLEM_ARALIGI[0], le=ENLEM_ARALIGI[1])]
Boylam = Annotated[float, Field(ge=BOYLAM_ARALIGI[0], le=BOYLAM_ARALIGI[1])]
Nokta = tuple[Enlem, Boylam]


class Yer(BaseModel):
    """Adres önerisinden seçilen yer."""
    placeId: PlaceId
    oturum: Oturum


class Yolculuk(BaseModel):
    nereden: str = Field(min_length=1, max_length=200)
    nereye: str = Field(min_length=1, max_length=200)
    neredenYer: Optional[Yer] = None
    nereyeYer: Optional[Yer] = None
    neredenKonum: Optional[Nokta] = None  # yolda yeniden planlama; saklanmaz, günlüğe yazılmaz
    arac: Optional[Arac] = None
    cikisYuzde: int = Field(default=CIKIS_YUZDE, ge=1, le=100)
    sarjHedefYuzde: int = Field(default=SARJ_HEDEF_YUZDE, ge=50, le=100)  # molada kaça kadar
    cikis: Optional[datetime] = None  # ISO 8601; dilimsizse Türkiye saati. Yoksa "şimdi".
    guc: Literal["ac", "dc", "120", "180"] = "dc"  # kabul edilen istasyon gücü
    yakit: Optional[yakit_plani.YakitAraci] = None  # doluysa elektrik dışı araç; cikisYuzde depo doluluğu


class Tercihler(Yolculuk):
    yemek: bool
    yemekYeri: Literal["sarjla-ayni", "iyi-bir-yer"]
    dinlenme: bool
    enUcuzSarj: bool  # yalnızca fiyatı bilinen istasyonlar arasında etkili
    gorulecekYerler: bool


class KoridorIstegi(BaseModel):
    rota: Optional[list[Nokta]] = Field(default=None, min_length=2, max_length=50_000)
    baslangic: Optional[Nokta] = None
    bitis: Optional[Nokta] = None
    maxKm: float = Field(default=3.0, gt=0, le=20)
    yalnizDc: bool = False
    minKw: float = Field(default=0.0, ge=0, le=1000)


@lru_cache(maxsize=2)
def _oku(yol: str, degisme: float) -> list[dict]:
    with open(yol, encoding="utf-8") as f:
        return json.load(f)["stations"]


def istasyonlar() -> list[dict]:
    try:
        return _oku(STATIONS_PATH, os.path.getmtime(STATIONS_PATH))
    except (OSError, ValueError, KeyError):
        print("İstasyon verisi yok ya da okunamadı: server/data/stations.json")
        raise HTTPException(503, "İstasyon verisi şu an okunamıyor. Biraz sonra tekrar dene.")


def yakit_istasyonlari() -> Callable:
    """Yalnızca yakıtlı araç isteklerinde okunur: dosya yoksa elektrik akışı etkilenmez."""
    def yukle() -> list[dict]:
        try:
            return _oku(YAKIT_PATH, os.path.getmtime(YAKIT_PATH))
        except (OSError, ValueError, KeyError):
            print("Akaryakıt istasyonu verisi yok ya da okunamadı: server/data/yakit_istasyonlari.json")
            raise HTTPException(503, "Akaryakıt istasyonu verisi şu an okunamıyor. Biraz sonra tekrar dene.")
    return yukle


def dinlenme_yerleri() -> Callable:
    """Dosya yoksa boş liste: dinlenme molası akaryakıt istasyonunda ya da adsız kalır."""
    def yukle() -> list[dict]:
        try:
            return _oku(DINLENME_PATH, os.path.getmtime(DINLENME_PATH))
        except (OSError, ValueError, KeyError):
            return []
    return yukle


def otogaz_servisi() -> Callable:
    return yol_ustu.otogaz_dogrula


OTOGAZ_DOGRULAMA_SINIRI = 2  # plan başına en çok bu kadar Google isteği


def _dinlenme_secici(rota: list, tesisler: list, benzinlikler: list, servis_listesi: list) -> Callable:
    """km listesi -> yakit.tesis_sec sonucu. Sapma ölçümü için plan başına en çok 4 ek rota isteği."""
    noktalar = simplify(rota)
    tesis_yolda, _ = stations_along(rota, tesisler, max_km=KORIDOR_KM)
    benzinlik_yolda, _ = stations_along(rota, benzinlikler, max_km=KORIDOR_KM)
    olcer = sapma.Olcer(servis_listesi)
    olcer.kalan = 4
    return lambda hedefler: yakit_plani.tesis_sec(hedefler, tesis_yolda, benzinlik_yolda, lambda l: olcer.olc(noktalar, l))


def yakit_fiyatlari() -> dict:
    return yakit_fiyat.tablo(yakit_fiyat.oku(), simdi().date())


def _rota(bas, son) -> tuple[list, float]:
    if google_api.anahtar_var():
        try:
            return google_api.rota(bas, son)
        except ServisYok:
            pass  # kota doldu ya da Google cevap vermedi
    return fetch_route(bas, son)


def rota_servisi() -> Callable:
    # Önizleme ve plan aynı rotayı sorar: 10 dk bellekte.
    return lambda bas, son: bellekten(("rota", tuple(bas), tuple(son)), google_api.BELLEK_SN, lambda: _rota(bas, son))


def simdi() -> datetime:
    return datetime.now(TR)


def hava_servisi() -> Callable:
    return hava.rota_sicakligi


def sapma_servisi() -> list:
    return sapma.servisler()


def gezi_servisi() -> Callable:
    return yol_ustu.gezi


def _tr(an: datetime) -> datetime:
    return an.replace(tzinfo=TR) if an.tzinfo is None else an.astimezone(TR)


def _cikis_ani(t: Yolculuk, simdiki: datetime) -> datetime:
    simdiki = _tr(simdiki)
    if t.cikis is None:
        return simdiki
    cikis = _tr(t.cikis)
    # Birkaç dakikalık pay: "şimdi"ye yakın seçim, istek gelene kadar geçmişte kalabilir.
    if cikis < simdiki - timedelta(minutes=5):
        raise HTTPException(400, "Çıkış saati geçmişte kalmış. İleri bir saat seç.")
    return cikis


def fiyatlar() -> dict:
    return fiyat.tablo()


def _fiyat_ekle(p: dict, adaylar: list[dict], tablo: dict, arac: Arac) -> None:
    """Şarj duraklarına fiyat yazar; hepsinin fiyatı biliniyorsa toplam tutarı da."""
    markalar = {s["id"]: s.get("brand") for s in adaylar}
    tutarlar = []
    for d in p["duraklar"]:
        if "sarj" not in d:
            continue
        d["sarj"].update(fiyat.bul(tablo, markalar.get(d["id"])))
        f = d["sarj"]["fiyatTlKwh"]
        kwh = (d["sarj"]["bitisYuzde"] - d["sarj"]["baslangicYuzde"]) / 100 * arac.bataryaKwh
        tutarlar.append(None if f is None else kwh * f)
    if tutarlar and None not in tutarlar:
        p["sarjTutariTl"] = round(sum(tutarlar))


def _rota_al(servis: Callable, baslangic, bitis) -> tuple[list, float]:
    try:
        return servis(baslangic, bitis)
    except (OSError, ValueError, KeyError, IndexError):
        raise HTTPException(502, "Rota alınamadı. Biraz sonra tekrar dene.")


# --- Yer adı çözme: dış servis yok, istasyon verisindeki il/ilçeler kullanılır ---

_SADE = str.maketrans("İIıŞşĞğÜüÖöÇçÂâÎîÛû", "iiissgguuooccaaiiuu")


def _sade(metin: Optional[str]) -> str:
    return (metin or "").translate(_SADE).lower()


def konum_bul(metin: str, liste: list[dict]) -> Optional[tuple[float, float]]:
    """"İstanbul, Kadıköy" -> o ilçedeki (yoksa ildeki) istasyonların orta noktası."""
    kelimeler = _sade(metin).replace(",", " ").split()
    iller = {_sade(s.get("city")) for s in liste} - {""}
    il = next((k for k in kelimeler if k in iller), None)
    if il:
        adaylar = [s for s in liste if _sade(s.get("city")) == il]
        ilcede = [s for s in adaylar if _sade(s.get("district")) in kelimeler]
        adaylar = ilcede or adaylar
    else:
        adaylar = [s for s in liste if _sade(s.get("district")) in kelimeler]
        if len({_sade(s.get("city")) for s in adaylar}) != 1:
            return None  # bulunamadı ya da birden çok ilde aynı ad
    if not adaylar:
        return None
    return (statistics.median(s["lat"] for s in adaylar),
            statistics.median(s["lon"] for s in adaylar))


# --- Örnek plan ---

def _gezi_km(gezi: Optional[dict], bas: float, son: float) -> float:
    """Görülecek yer bu iki km arasındaysa sapmasının fazladan yolu."""
    return gezi["ek_km"] if gezi and bas < gezi["route_km"] <= son else 0


def _yedek(adaylar: list[dict], secilen: dict, konum: float, yuzde: float,
           km_per_yuzde: float, arac: Arac, gezi: Optional[dict] = None) -> Optional[dict]:
    """Seçilen istasyonun önündeki ya da arkasındaki, bataryanın yettiği en yakın istasyon."""
    sinir = konum + (yuzde - YEDEK_EN_AZ_YUZDE) * km_per_yuzde
    uygun = [s for s in adaylar if s["id"] != secilen["id"] and konum + 1 < s["route_km"]
             and s["route_km"] + s.get("ek_km", 0) + _gezi_km(gezi, konum, s["route_km"]) <= sinir and _yakin_sapma(s)]
    if not uygun:
        return None
    y = min(uygun, key=lambda s: abs(s["route_km"] - secilen["route_km"]))
    return {"id": y["id"], "ad": y.get("name") or "[TESİS ADI]", "farkKm": round(y["route_km"] - secilen["route_km"]),
            "kw": round(min(y["max_dc_kw"], arac.maksDcKw))}


def _yakin_sapma(s: dict) -> bool:
    return s.get("sapma_dk", 0) <= SAPMA_SINIR_DK


class SarjYetmiyor(Exception):
    """Çıkış şarjıyla ilk istasyona varılamıyor ama dolu bataryayla varılırdı."""


class Bosluk(HTTPException):
    """Yolun bu iki km'si arasında yetişilebilecek istasyon yok."""

    def __init__(self, bas: float, son: float):
        self.bas, self.son = round(bas), round(son)
        super().__init__(422, f"Yolun {self.bas}. ve {self.son}. km'leri arasında uygun hızlı şarj "
                              "istasyonu bulunamadı; bu rota için plan çıkaramıyoruz.")


def _sarj_duraklari(adaylar: list[dict], toplam_km: float, arac: Arac, cikis_yuzde: int,
                    tuketim: float, fiyatlar: Optional[dict] = None, hedef: int = SARJ_HEDEF_YUZDE,
                    ac: bool = False, gezi: Optional[dict] = None) -> tuple[list[dict], int]:
    """Sırayla durak seçer; (duraklar, varış yüzdesi) döndürür. fiyatlar: ucuz olan öne alınsın."""
    duraklar = []
    km_per_yuzde = arac.bataryaKwh / tuketim

    def oncelik(s):
        f = fiyat.bul(fiyatlar, s.get("brand"))["fiyatTlKwh"] if fiyatlar else None
        # Güç, aracın alabildiği kadar sayılır: fazlası bir üstünlük değil.
        # Sapma tam km'ye yuvarlanır: birkaç yüz metre için erken durulmaz.
        return (_yakin_sapma(s), round(hesap.sarj_gucu(arac, s["max_dc_kw"])), -(f if f is not None else math.inf),
                -round(s["detour_km"]), s["route_km"])
    konum, yuzde = 0.0, cikis_yuzde
    while True:
        menzil = (yuzde - EN_AZ_VARIS_YUZDE) * km_per_yuzde
        kalan_km = toplam_km - konum + _gezi_km(gezi, konum, toplam_km)
        if kalan_km <= menzil:
            return duraklar, math.floor(yuzde - kalan_km / km_per_yuzde)
        sinir = konum + menzil
        # Şarj hedefinin üstünde varılacak kadar yakın istasyonda durmanın anlamı yok.
        erisilen = [s for s in adaylar if konum + 1 < s["route_km"]
                    and s["route_km"] + s.get("ek_km", 0) + _gezi_km(gezi, konum, s["route_km"]) <= sinir
                    and yuzde - (s["route_km"] - konum) / km_per_yuzde < hedef]
        if not erisilen:
            dolu_menzil = (100 - EN_AZ_VARIS_YUZDE) * km_per_yuzde
            if not duraklar and any(s["route_km"] <= dolu_menzil and s["route_km"] > sinir for s in adaylar):
                raise SarjYetmiyor
            raise Bosluk(konum, sinir)
        pencere = [s for s in erisilen if s["route_km"] >= sinir - TERCIH_PENCERESI_KM]
        s = max(pencere or erisilen, key=oncelik)
        ek_km = s.get("ek_km", 0)  # ölçülen sapmanın fazladan yolu da batarya harcar
        gidilen = s["route_km"] + ek_km + _gezi_km(gezi, konum, s["route_km"]) - konum
        varis = math.floor(yuzde - gidilen / km_per_yuzde)
        kw = round(min(s["max_dc_kw"], arac.maksDcKw))
        duraklar.append({
            "id": s["id"],
            "tur": "sarj",
            "ad": s.get("name") or "[TESİS ADI]",
            "yolKm": round(s["route_km"]),
            "sapmaDk": s["sapma_dk"] if "sapma_dk" in s else yol_ustu.sapma_dk(s["detour_km"]),
            "sapmaTahmini": "sapma_dk" not in s,
            "konum": {"lat": s["lat"], "lon": s["lon"]},
            "sarj": {"dakika": hesap.mola_dk(arac, s["max_dc_kw"], varis, hedef, not ac), "baslangicYuzde": varis,
                     "bitisYuzde": hedef, "kw": kw, "fiyatTlKwh": None},
        })
        yedek = _yedek(adaylar, s, konum, yuzde, km_per_yuzde, arac, gezi)
        if yedek:
            duraklar[-1]["yedek"] = yedek
        # Fazladan yolun yarısı şarjdan sonra, rotaya dönerken harcanır.
        konum, yuzde = s["route_km"], hedef - ek_km / 2 / km_per_yuzde


def _saatleri_ekle(duraklar: list[dict], toplam_km: float, surus_dk: float, cikis: datetime) -> int:
    """Her durağa tahmini varış saati yazar; molalar dahil toplam süreyi (dk) döndürür."""
    molada = 0
    for d in duraklar:
        # Sürüş süresi yol boyunca eşit dağılmış sayılır.
        yolda = surus_dk * d["yolKm"] / max(round(toplam_km), 1)
        sapma_dk = d.get("sapmaDk", 0)
        d["varisDk"] = round(yolda) + molada + sapma_dk
        d["varisSaati"] = _saat(cikis, d["varisDk"])
        mola = d.get("sarj") or d.get("yakit") or d.get("dinlenme")
        molada += mola["dakika"] + sapma_dk if mola else d["gezi"]["sapmaDk"] + d["gezi"]["geziDk"]
    return round(surus_dk) + molada


def _ziyaret_disi(p: dict, gezi: dict) -> bool:
    """Müze ya da tarihi yere (park ve manzara değil) ziyaret saatleri dışında mı varılıyor?"""
    saat = next(d["varisSaati"] for d in p["duraklar"] if d["id"] == gezi["id"])
    return gezi["geziDk"] > 20 and not ZIYARET_SAATLERI[0] <= saat <= ZIYARET_SAATLERI[1]


def _saat(cikis: datetime, dk: int) -> str:
    return (cikis + timedelta(minutes=dk)).strftime("%H:%M")


GECE_YEMEGI = "Gece: otoyol tesisi ya da akaryakıt istasyonunda yemek. Açık olduğu doğrulanmadı."


def _yakit_secimi(arac: yakit_plani.YakitAraci, adaylar: list, toplam_km: float, cikis_yuzde: int,
                  fiyat_al: Optional[Callable], olcer: sapma.Olcer, rota: list, gezi: Optional[dict]) -> tuple:
    """Molaları seçer, gerçek sapmalarını ölçer; uzun sapanı atlayıp yeniden seçer (şarjdaki gibi)."""
    bilinen: dict = {}
    while True:
        isaretli = [s | {"sapma_dk": bilinen[s["id"]][0], "ek_km": bilinen[s["id"]][1]}
                    if s["id"] in bilinen else s for s in adaylar]
        sec = lambda liste: yakit_plani.molalar(liste, toplam_km, arac, cikis_yuzde, fiyat_al, gezi)
        try:
            sonuc = sec([s for s in isaretli if _yakin_sapma(s)])
        except yakit_plani.Yetmiyor:
            if all(map(_yakin_sapma, isaretli)):
                raise
            sonuc = sec(isaretli)  # başka aday yok: uzun sapmalı kalır, süresi yazılır
        secilen = [m["istasyon"] for m in sonuc[0]] + [m["yedek"] for m in sonuc[0] if m["yedek"]]
        kimlikle = {s["id"]: s for s in adaylar}
        yeni = [kimlikle[i] for i in dict.fromkeys(s["id"] for s in secilen) if i not in bilinen]
        olculen = olcer.olc(simplify(rota), yeni) if yeni else {}
        if not olculen:
            return sonuc
        bilinen |= olculen


def yakit_duragi(m: dict, arac: yakit_plani.YakitAraci, fiyatlar: dict) -> dict:
    s = m["istasyon"]
    fiyat_bilgisi = yakit_fiyat.bul(fiyatlar, s.get("city"), s.get("brand"), arac.yakitTipi)
    litre = round((100 - m["varis"]) / 100 * arac.depoL)
    f = fiyat_bilgisi["fiyatTlL"]
    d = {"id": s["id"], "tur": "yakit", "ad": s.get("name") or "Akaryakıt istasyonu", "yolKm": round(s["route_km"]),
         "sapmaDk": s["sapma_dk"] if "sapma_dk" in s else yol_ustu.sapma_dk(s["detour_km"]),
         "sapmaTahmini": "sapma_dk" not in s, "konum": {"lat": s["lat"], "lon": s["lon"]},
         "yakit": {**({"lpg": "osm" if s.get("lpg") is True else "dogrulanmadi"} if arac.yakitTipi == "lpg" else {}),
                   "dakika": yakit_plani.DOLUM_DK, "baslangicYuzde": m["varis"], "bitisYuzde": 100, "litre": litre,
                   "marka": s.get("brand"), "il": s.get("city"), "tutarTl": None if f is None else round(litre * f),
                   **fiyat_bilgisi}}
    y = m["yedek"]
    if y:
        d["yedek"] = {"ad": y.get("name") or "Akaryakıt istasyonu", "farkKm": round(y["route_km"] - s["route_km"]),
                      "sapmaTahmini": "sapma_dk" not in y, **({"benzinle": True} if m["yedek_benzinle"] else {})}
    return d


def yakit_plan(t: Tercihler, rota: list, surus_dk: float, cikis: datetime, istasyon_listesi: list, fiyatlar: dict,
               olcer: sapma.Olcer, gezi: Optional[dict], yer_sec: Optional[Callable] = None, dogrula: Optional[Callable] = None) -> dict:
    arac = t.yakit
    adaylar, toplam_km = stations_along(rota, yakit_plani.uygun(istasyon_listesi, arac.yakitTipi), max_km=KORIDOR_KM)
    ucuz = (lambda s: yakit_fiyat.bul(fiyatlar, s.get("city"), s.get("brand"), arac.yakitTipi)["fiyatTlL"]) \
        if t.enUcuzSarj else None
    # Görülecek yere sapmak yolu imkânsız kılıyorsa ya da saati uygun değilse o yer plandan çıkar.
    for g in ([gezi, None] if gezi else [None]):
        try:
            secilen, varis, uyari = _yakit_secimi(arac, adaylar, toplam_km, t.cikisYuzde, ucuz, olcer, rota, g)
        except yakit_plani.Yetmiyor:
            if g:
                continue
            raise
        duraklar = [yakit_duragi(m, arac, fiyatlar) for m in secilen]
        if g:
            duraklar.append({"id": g["id"], "tur": "gezi", "ad": g["ad"], "yolKm": round(g["route_km"]),
                             "konum": {"lat": g["lat"], "lon": g["lon"]},
                             "gezi": {"sapmaDk": g["sapmaDk"], "geziDk": g["geziDk"]}})
        duraklar = yakit_plani.dinlenme_ekle(sorted(duraklar, key=lambda d: d["yolKm"]), toplam_km, surus_dk, yer_sec)
        toplam_dk = _saatleri_ekle(duraklar, toplam_km, surus_dk, cikis)
        if not (g and _ziyaret_disi({"duraklar": duraklar}, g)):
            break
    yakitlar = [d for d in duraklar if "yakit" in d]
    supheli = [m["istasyon"] for m in secilen if arac.yakitTipi == "lpg" and m["istasyon"].get("lpg") is not True]
    for s in supheli[:OTOGAZ_DOGRULAMA_SINIRI] if dogrula else []:
        if dogrula(s):
            next(d for d in yakitlar if d["id"] == s["id"])["yakit"]["lpg"] = "google"
    if yakitlar and t.yemek and t.yemekYeri == "sarjla-ayni":
        gece = not 6 <= int(yakitlar[0]["varisSaati"][:2]) < 22
        yakitlar[0]["yemek"] = GECE_YEMEGI if gece else "[YEMEK YERİ], yakıt molasında"
    for d in duraklar:
        del d["varisDk"]
    tutarlar = [d["yakit"]["tutarTl"] for d in yakitlar]
    return {"nereden": t.nereden, "nereye": t.nereye, "toplamKm": round(toplam_km), "toplamDk": toplam_dk,
            "cikis": cikis.isoformat(timespec="seconds"), "cikisYuzde": t.cikisYuzde, "cikisSaati": _saat(cikis, 0),
            "varisSaati": _saat(cikis, toplam_dk), "sarjTutariTl": None, "varisYuzde": varis, "duraklar": duraklar,
            "yakitTipi": arac.yakitTipi, "uyari": uyari,
            "yakitTutariTl": sum(tutarlar) if tutarlar and None not in tutarlar else None,
            "fiyatBilgisi": {"tabloBos": not fiyatlar, "toplam": len(adaylar),
                             "bilinen": sum(yakit_fiyat.bul(fiyatlar, s.get("city"), s.get("brand"), arac.yakitTipi)
                                            ["fiyatTlL"] is not None for s in adaylar)},
            "ornekVeri": True}


def ornek_plan(t: Tercihler, adaylar: list[dict], toplam_km: float, surus_dk: float, cikis: datetime,
               sicaklik: Optional[float], fiyatlar: dict, gezi: Optional[dict] = None,
               yer_sec: Optional[Callable] = None) -> dict:
    arac = t.arac or ORNEK_ARAC
    ucuz = fiyatlar if t.enUcuzSarj else None
    kullanilan = hesap.tuketim(arac, sicaklik)
    sarj_ayari = {"hedef": t.sarjHedefYuzde, "ac": t.guc == "ac", "gezi": gezi}
    duraklar, varis = _sarj_duraklari(adaylar, toplam_km, arac, t.cikisYuzde, kullanilan, ucuz, **sarj_ayari)
    soguk = sicaklik is not None and sicaklik < hesap.SOGUK_C
    one_alindi = False
    if soguk and duraklar:
        # Ilık havada ilk mola nerede olurdu? "Öne aldık" yalnızca gerçekten öyleyse denir.
        try:
            ilik, _ = _sarj_duraklari(adaylar, toplam_km, arac, t.cikisYuzde, arac.tuketimKwh100, ucuz, **sarj_ayari)
            one_alindi = not ilik or duraklar[0]["yolKm"] < ilik[0]["yolKm"]
        except (SarjYetmiyor, HTTPException):
            pass
    if gezi:
        duraklar.append({"id": gezi["id"], "tur": "gezi", "ad": gezi["ad"], "yolKm": round(gezi["route_km"]),
                         "konum": {"lat": gezi["lat"], "lon": gezi["lon"]},
                         "gezi": {"sapmaDk": gezi["sapmaDk"], "geziDk": gezi["geziDk"]}})
        duraklar.sort(key=lambda d: d["yolKm"])
    duraklar = yakit_plani.dinlenme_ekle(duraklar, toplam_km, surus_dk, yer_sec)
    toplam_dk = _saatleri_ekle(duraklar, toplam_km, surus_dk, cikis)
    sarjlar = [d for d in duraklar if "sarj" in d]
    if sarjlar and t.yemek and t.yemekYeri == "sarjla-ayni":
        # İstasyonda yemek olup olmadığını bilmiyoruz: yer tutucu. Gece varılıyorsa 24 saat açık
        # olabilecek tesislere yönlendirilir; açılış saati burada sorulmaz (pahalı).
        gece = not 6 <= int(sarjlar[0]["varisSaati"][:2]) < 22
        sarjlar[0]["yemek"] = GECE_YEMEGI if gece else "[YEMEK YERİ], şarjla aynı sürede"
    if arac.onIsitma and soguk:
        for d in sarjlar:
            an = cikis + timedelta(minutes=d["varisDk"] - ON_ISITMA_DK)
            if an > cikis:
                d["onIsitmaSaati"], d["onIsitmaZamani"] = an.strftime("%H:%M"), an.isoformat(timespec="seconds")
    for d in duraklar:
        del d["varisDk"]
    return {"nereden": t.nereden, "nereye": t.nereye, "toplamKm": round(toplam_km), "toplamDk": toplam_dk,
            "cikis": cikis.isoformat(timespec="seconds"), "cikisYuzde": t.cikisYuzde, "cikisSaati": _saat(cikis, 0),
            "varisSaati": _saat(cikis, toplam_dk), "sarjTutariTl": None, "varisYuzde": varis, "duraklar": duraklar,
            "hava": {"sicaklikC": None if sicaklik is None else round(sicaklik), "soguk": soguk,
                     "menzilKm": round(arac.bataryaKwh / kullanilan * 100), "molaOneAlindi": one_alindi},
            "ornekVeri": True}


def _sapmali_plan(t: Tercihler, adaylar: list[dict], olcer: Optional[sapma.Olcer], rota: list, *args) -> dict:
    """Seçilen durak ve yedeklerin gerçek sapmasını ölçer; uzun sapanı atlayıp yeniden seçer.

    Ölçülemeyen (servis yok, istek sınırı doldu) istasyon kuş uçuşu tahminle kalır."""
    bilinen: dict = {}
    while True:
        isaretli = [s | {"sapma_dk": bilinen[s["id"]][0], "ek_km": bilinen[s["id"]][1]}
                    if s["id"] in bilinen else s for s in adaylar]
        try:
            p = ornek_plan(t, [s for s in isaretli if _yakin_sapma(s)], *args)
        except (SarjYetmiyor, Bosluk):
            if all(map(_yakin_sapma, isaretli)):
                raise
            p = ornek_plan(t, isaretli, *args)  # başka aday yok: uzun sapmalı kalır, süresi yazılır
        # Önce duraklar, sonra yedekler: istek sınırı dolarsa ölçülemeyen yedek olsun.
        sira = [d["id"] for d in p["duraklar"]] + [d["yedek"]["id"] for d in p["duraklar"] if "yedek" in d]
        kimlikle = {s["id"]: s for s in adaylar}
        yeni = [kimlikle[i] for i in dict.fromkeys(sira) if i in kimlikle and i not in bilinen]
        olculen = olcer.olc(simplify(rota), yeni) if olcer and yeni else {}
        if not olculen:
            break
        bilinen |= olculen
    for d in p["duraklar"]:
        if "yedek" in d:
            d["yedek"]["sapmaTahmini"] = d["yedek"].pop("id") not in bilinen
    return p


def _yakin_istasyonlar(konum: tuple[float, float], liste: list[dict], adet: int = 3) -> list[dict]:
    """Çıkışa kuş uçuşu en yakın DC istasyonlar."""
    uzaklik = sorted(((haversine(konum, (s["lat"], s["lon"])), s) for s in liste if s.get("max_dc_kw", 0) > 0),
                     key=lambda x: x[0])
    return [{"ad": s.get("name") or "[TESİS ADI]", "km": round(km), "kw": round(s["max_dc_kw"])}
            for km, s in uzaklik[:adet]]


def _yakin_yakit(konum: tuple[float, float], liste: list[dict], lpg_araci: bool = False, adet: int = 3) -> list[dict]:
    uzaklik = sorted(((haversine(konum, (s["lat"], s["lon"])), s) for s in liste), key=lambda x: x[0])
    return [{"ad": (s.get("name") or "Akaryakıt istasyonu")
             + (" (LPG doğrulanmadı)" if yakit_plani.muhtemel_lpg(s) and lpg_araci else ""), "km": round(km)}
            for km, s in uzaklik[:adet]]


def _guce_gore(liste: list, arac: Arac, guc: str) -> tuple[Arac, list, tuple]:
    """Seçime uyan araç ayarı, istasyonlar ve sırayla denenecek en düşük güçler."""
    if guc == "ac":
        # AC'de aracın kendi şarj cihazı sınırlar; hesap bunu "güç" olarak görür.
        kw = arac.acKw or AC_VARSAYILAN_KW
        ac = arac.model_copy(update={"maksDcKw": kw, "ortDcKw": kw, "dcTablo": None, "onIsitma": False})
        istasyon_kw = lambda s: max((p.get("kw") or 0 for p in s.get("sockets") or [] if p.get("current") == "AC"),
                                    default=0)
        return ac, [s | {"max_dc_kw": k} for s in liste if (k := istasyon_kw(s))], (0,)
    uygun = hesap.uygun_soketli(liste, arac.soket)
    if guc == "dc":
        # Önce hızlılar (aracı zaten yavaşsa onun gücü), yol çıkmazsa bütün DC'ler.
        return arac, uygun, (min(EN_AZ_DC_KW, arac.maksDcKw), 0)
    return arac, uygun, (float(guc),)


def _sure(dk: int) -> str:
    return " ".join(p for p in (f"{dk // 60} sa" if dk >= 60 else "", f"{dk % 60} dk" if dk % 60 else "") if p)


def _kaba_sarj_sayisi(toplam_km: float, arac: Arac, cikis_yuzde: int, tuketim: float,
                      hedef: int = SARJ_HEDEF_YUZDE) -> int:
    """İstasyonlara bakmadan: menzil hesabıyla kaç şarj molası gerekir."""
    km_per_yuzde = arac.bataryaKwh / tuketim
    kalan = toplam_km - max(cikis_yuzde - EN_AZ_VARIS_YUZDE, 0) * km_per_yuzde
    return max(0, math.ceil(kalan / ((hedef - EN_AZ_VARIS_YUZDE) * km_per_yuzde)))


def _yer_konumu(yer: Optional[Yer]) -> Optional[tuple[float, float]]:
    if yer is None:
        return None
    try:
        return google_api.yer_konumu(yer.placeId, yer.oturum)
    except ServisYok:
        return None  # yazılan metinden bulmayı dene


def _uclar(t: Yolculuk, liste: list[dict]) -> list:
    uclar = []
    for metin, yer, nokta in ((t.nereden, t.neredenYer, t.neredenKonum), (t.nereye, t.nereyeYer, None)):
        konum = nokta or _yer_konumu(yer) or konum_bul(metin, liste)
        if konum is None:
            raise HTTPException(422, f"\"{metin}\" bulunamadı. İl ya da \"il, ilçe\" olarak yaz.")
        uclar.append(konum)
    return uclar


def _rota_cizgisi(rota: list, surus_sn: float) -> dict:
    """Uygulama haritada çizer ve yol üstü sorgularında geri gönderir; sunucu saklamaz."""
    return {"cizgi": cizgi_yap(simplify(rota)), "surusDk": round(surus_sn / 60)}


def _rotada(rota: list, km: float) -> dict:
    """Rotanın km'inci noktası."""
    noktalar = simplify(rota)
    toplamlar = cumulative_km(noktalar)
    i = next((i for i, t in enumerate(toplamlar) if t >= km), len(noktalar) - 1)
    return {"lat": noktalar[i][0], "lon": noktalar[i][1]}


# --- Uç noktalar ---

@asynccontextmanager
async def _baslarken(_):
    env_yukle()  # testler sunucuyu "with" ile açmaz: gerçek anahtar kullanmazlar
    yield


app = FastAPI(title="RoadFuel", lifespan=_baslarken)

def cors_ayari(liste: str) -> dict:
    """MOLA_CORS="https://a,https://b" ayarlıysa (üretim) yalnızca o adresler; boşsa localhost."""
    adresler = [a.strip() for a in liste.split(",") if a.strip()]
    if adresler:
        return {"allow_origins": adresler}
    return {"allow_origin_regex": r"http://(localhost|127\.0\.0\.1)(:\d+)?"}


# Sonra eklenen dışta kalır: CORS başlıkları 429 ve 500 yanıtlarında da olsun.
app.middleware("http")(sinir.koru)
app.add_middleware(CORSMiddleware, allow_methods=["POST"], allow_headers=["Content-Type"],
                   **cors_ayari(env_degeri("MOLA_CORS")))


@app.exception_handler(RequestValidationError)
async def gecersiz_istek(_: Request, hata: RequestValidationError):
    """Gönderilen değeri geri yazmayan, Türkçe 422."""
    ilk = hata.errors()[0]
    yer = [str(p) for p in ilk.get("loc", ()) if p != "body"]
    if ilk.get("type") in ("greater_than_equal", "less_than_equal") and \
            {"konum", "neredenKonum", "rota", "baslangic", "bitis"} & set(yer):
        return JSONResponse({"detail": "Konum Türkiye ve yakın çevresi dışında."}, 422)
    return JSONResponse({"detail": f"İstek geçersiz: {'.'.join(yer) or 'gövde'}."}, 422)


@app.get("/saglik")
def saglik():
    """surum != diskSurum: sunucu eski kodla açık kalmış, yeniden başlatılmalı."""
    return {"surum": SURUM, "diskSurum": _surum(), "commit": COMMIT}


@app.post("/plan")
def plan(t: Tercihler, liste: list = Depends(istasyonlar), servis: Callable = Depends(rota_servisi),
         simdiki: datetime = Depends(simdi), tablo: dict = Depends(fiyatlar),
         sicaklik_al: Callable = Depends(hava_servisi), sapma_listesi: list = Depends(sapma_servisi),
         gezi_bul: Callable = Depends(gezi_servisi), yakit_yukle: Callable = Depends(yakit_istasyonlari),
         yakit_tablosu: dict = Depends(yakit_fiyatlari), tesis_yukle: Callable = Depends(dinlenme_yerleri),
         dogrula: Callable = Depends(otogaz_servisi)):
    cikis = _cikis_ani(t, simdiki)
    arac = t.arac or ORNEK_ARAC
    uclar = _uclar(t, liste)
    rota, surus_sn = _rota_al(servis, *uclar)
    surus_dk = surus_sn / 60 * TRAFIK_PAYI
    sicaklik = sicaklik_al(rota, cikis, surus_dk)

    olcer = sapma.Olcer(sapma_listesi)  # istek sınırı bütün denemeler için ortak
    gezi, gezi_durumu = None, None
    if t.gorulecekYerler:
        try:
            gezi = gezi_bul(simplify(rota), sapma_listesi)
            gezi_durumu = "var" if gezi else "bulunamadi"
        except ServisYok:
            gezi_durumu = "yok"

    try:
        benzinlikler = yakit_yukle()
    except HTTPException:
        if t.yakit:
            raise
        benzinlikler = []  # elektrikli akış bu dosya olmadan da çalışır
    yer_sec = _dinlenme_secici(rota, tesis_yukle(), benzinlikler, sapma_listesi)

    def bitir(p: dict) -> dict:
        p["rota"] = _rota_cizgisi(rota, surus_sn)
        p["surusDk"] = round(surus_dk)  # trafik payı dahil: uygulama canlı kalan süreyi bundan hesaplar
        for d in p["duraklar"]:
            d.setdefault("konum", _rotada(rota, d["yolKm"]))
        return p

    if t.yakit:
        yakitli = benzinlikler
        try:
            p = yakit_plan(t, rota, surus_dk, cikis, yakitli, yakit_tablosu, olcer, gezi, yer_sec, dogrula)
        except yakit_plani.Yetmiyor as e:
            if not e.ilk:
                raise HTTPException(422, f"Yolun {e.bas}. ve {e.son}. km'leri arasında uygun akaryakıt istasyonu "
                                         "bulunamadı; bu rota için plan çıkaramıyoruz.")
            raise HTTPException(422, {
                "kod": "yakit-yetmiyor",
                "mesaj": f"%{t.cikisYuzde} depo ile rotadaki ilk istasyona güvenli payla ulaşamayabilirsin. "
                         "Çıkmadan önce yakıt al ya da rotayı değiştir.",
                "yakinIstasyonlar": _yakin_yakit(uclar[0], yakit_plani.uygun(yakitli, t.yakit.yakitTipi),
                                                 t.yakit.yakitTipi == "lpg"),
            })
        if gezi_durumu:
            p["gezi"] = ("bulunamadi" if gezi and not any(d["tur"] == "gezi" for d in p["duraklar"])
                         else gezi_durumu)
        return bitir(p)

    def dene(guc: str, olc: Optional[sapma.Olcer] = None) -> dict:
        ayar, secilenler, esikler = _guce_gore(liste, arac, guc)
        fiyat_tablosu = {} if guc == "ac" else tablo  # tablodaki fiyatlar DC
        for esik in esikler:
            adaylar, toplam_km = stations_along(rota, secilenler, max_km=KORIDOR_KM, dc_only=True, min_kw=esik)
            # Görülecek yere sapmak yolu imkânsız kılıyorsa ya da saati uygun değilse o yer plandan çıkar.
            for g in ([gezi, None] if gezi else [None]):
                try:
                    p = _sapmali_plan(t.model_copy(update={"arac": ayar}), adaylar, olc, rota, toplam_km, surus_dk,
                                      cikis, sicaklik, fiyat_tablosu, g, yer_sec)
                except (SarjYetmiyor, Bosluk) as e:
                    hata = e
                    continue
                if not (g and _ziyaret_disi(p, g)):
                    break
            else:
                continue
            if gezi_durumu:
                p["gezi"] = "bulunamadi" if gezi and not g else gezi_durumu
            _fiyat_ekle(p, adaylar, fiyat_tablosu, ayar)
            p["fiyatBilgisi"] = fiyat.durum(tablo, adaylar, guc == "ac")
            return p
        raise hata

    try:
        p = dene(t.guc, olcer)
    except (SarjYetmiyor, Bosluk) as e:
        _alt_secenek_oner(t, e, dene)
        if isinstance(e, Bosluk):
            raise
        raise HTTPException(422, {
            "kod": "sarj-yetmiyor",
            "mesaj": f"%{t.cikisYuzde} ile çıkarsan rotadaki ilk hızlı şarj istasyonuna güvenli payla "
                     "ulaşamazsın. Çıkmadan önce şarj et ya da rotayı değiştir.",
            "yakinIstasyonlar": _yakin_istasyonlar(uclar[0], hesap.uygun_soketli(liste, arac.soket)),
        })
    return bitir(p)


def _alt_secenek_oner(t: Tercihler, neden: Exception, dene: Callable) -> None:
    """Başka bir güç seçeneğiyle yol tamamlanıyorsa onu nedeniyle birlikte 422 olarak döndürür."""
    for alt in ALT_SECENEK[t.guc]:
        # Sorun düşük çıkış şarjıysa saatlerce AC beklemek çözüm diye sunulmaz.
        if alt == "ac" and isinstance(neden, SarjYetmiyor):
            continue
        try:
            sarjlar = [d["sarj"] for d in dene(alt)["duraklar"] if "sarj" in d]
        except (SarjYetmiyor, Bosluk):
            continue
        secili = GUC_ETIKETI[t.guc]
        sebep = (f"Yolun {neden.bas}. ve {neden.son}. km'leri arasında yetişebileceğin {secili} istasyon yok."
                 if isinstance(neden, Bosluk) else
                 f"%{t.cikisYuzde} şarjla ilk {secili} istasyona güvenli payla varamıyorsun.")
        raise HTTPException(422, {
            "kod": "guc-yetmiyor",
            "mesaj": f"{sebep} {GUC_ETIKETI[alt]} ile yol tamamlanıyor: {len(sarjlar)} şarj molası, "
                     f"toplam yaklaşık {_sure(sum(s['dakika'] for s in sarjlar))} şarj.",
            "oneri": alt,
        })


@app.post("/rota-onizleme")
def rota_onizleme(t: Yolculuk, liste: list = Depends(istasyonlar), servis: Callable = Depends(rota_servisi),
                  simdiki: datetime = Depends(simdi), sicaklik_al: Callable = Depends(hava_servisi),
                  tablo: dict = Depends(fiyatlar), yakit_yukle: Callable = Depends(yakit_istasyonlari),
                  yakit_tablosu: dict = Depends(yakit_fiyatlari)):
    cikis = _cikis_ani(t, simdiki)
    if t.yakit:
        rota, surus_sn = _rota_al(servis, *_uclar(t, liste))
        toplam_km = cumulative_km(simplify(rota))[-1]
        sayi = yakit_plani.kaba_sayi(toplam_km, t.yakit, t.cikisYuzde)
        surus_dk = round(surus_sn / 60 * TRAFIK_PAYI)
        # Yakıt molası da dinlenmedir: kalan uzun aralıklar kadar dinlenme eklenir (kaba).
        dinlenme = max(math.ceil(surus_dk / yakit_plani.EN_UZUN_SURUS_DK) - 1 - sayi, 0)
        return {"toplamKm": round(toplam_km), "surusDk": round(surus_sn / 60), "sarjSayisi": 0, "yakitSayisi": sayi,
                "fiyatBilgisi": {"tabloBos": not yakit_tablosu, "toplam": 0, "bilinen": 0},
                "geziOnerisi": google_api.kullanilabilir(),
                "varisSaati": _saat(cikis, surus_dk + sayi * yakit_plani.DOLUM_DK + dinlenme * yakit_plani.DINLENME_DK),
                "rota": _rota_cizgisi(rota, surus_sn)}
    # AC seçiliyse süre AC gücüyle
    arac, secilenler, esikler = _guce_gore(liste, t.arac or ORNEK_ARAC, t.guc)
    rota, surus_sn = _rota_al(servis, *_uclar(t, liste))
    toplam_km = cumulative_km(simplify(rota))[-1]
    surus_dk = surus_sn / 60 * TRAFIK_PAYI
    tuketim = hesap.tuketim(arac, sicaklik_al(rota, cikis, surus_dk))
    sayi = _kaba_sarj_sayisi(toplam_km, arac, t.cikisYuzde, tuketim, t.sarjHedefYuzde)
    # İstasyon seçilmeden: her molada %20'den seçilen hedefe, hızlı bir istasyonda.
    mola_dk = hesap.mola_dk(arac, arac.maksDcKw, EN_AZ_VARIS_YUZDE, t.sarjHedefYuzde, t.guc != "ac")
    adaylar, _ = stations_along(rota, secilenler, max_km=KORIDOR_KM, dc_only=True, min_kw=esikler[0])
    return {"toplamKm": round(toplam_km), "surusDk": round(surus_sn / 60), "sarjSayisi": sayi,
            "fiyatBilgisi": fiyat.durum(tablo, adaylar, t.guc == "ac"),
            "geziOnerisi": google_api.kullanilabilir(),
            "varisSaati": _saat(cikis, round(surus_dk) + sayi * mola_dk), "rota": _rota_cizgisi(rota, surus_sn)}


class AdresIstegi(BaseModel):
    metin: str = Field(min_length=3, max_length=120)
    oturum: Oturum


@app.post("/adres-ara")
def adres_ara(i: AdresIstegi):
    try:
        return {"oneriler": google_api.adres_oner(i.metin, i.oturum)}
    except ServisYok:
        return {"oneriler": []}  # öneri yoksa il/ilçe yazarak devam edilir


class YolUstuIstegi(BaseModel):
    cizgi: str = Field(min_length=4, max_length=100_000)  # /plan'ın döndürdüğü rota
    surusDk: int = Field(ge=1, le=10_000)
    konumKm: float = Field(default=0, ge=0, le=5000)


class YemekIstegi(YolUstuIstegi):
    sarjDa: bool
    gece: bool = False  # molaya 22:00–06:00 arasında varılacak
    yakit: Optional[Literal["benzin", "dizel", "lpg", "hibrit"]] = None  # doluysa "sarjDa": yakıt da alınacak


def _noktalar(cizgi: str) -> list:
    try:
        noktalar = cizgi_coz(cizgi)
    except ValueError:
        noktalar = []
    if len(noktalar) < 2:
        raise HTTPException(422, "Rota çizgisi okunamadı.")
    if len(noktalar) > EN_COK_CIZGI_NOKTASI:
        raise HTTPException(422, "Rota çizgisi çok uzun.")
    if not all(ENLEM_ARALIGI[0] <= lat <= ENLEM_ARALIGI[1] and BOYLAM_ARALIGI[0] <= lon <= BOYLAM_ARALIGI[1]
               for lat, lon in noktalar):
        raise HTTPException(422, "Rota Türkiye ve yakın çevresi dışında.")
    return noktalar


# "ornek": anahtar yok, günlük sınır doldu ya da Google cevap vermedi; uygulama örnek listeyi gösterir.
@app.post("/yakindaki-yemek")
def yakindaki_yemek(i: YemekIstegi, liste: list = Depends(istasyonlar), tablo: dict = Depends(fiyatlar),
                    yakit_yukle: Callable = Depends(yakit_istasyonlari),
                    yakit_tablosu: dict = Depends(yakit_fiyatlari)):
    yakit_ayari = (yakit_plani.uygun(yakit_yukle(), i.yakit), yakit_tablosu, i.yakit) if i.yakit and i.sarjDa else None
    try:
        return {"kaynak": "google",
                "yerler": yol_ustu.yemek(_noktalar(i.cizgi), i.surusDk, i.konumKm, i.sarjDa, liste, tablo, i.gece,
                                         yakit_ayari)}
    except ServisYok:
        return {"kaynak": "ornek", "yerler": []}


@app.post("/tuvaletler")
def tuvaletler(i: YolUstuIstegi, liste: list = Depends(istasyonlar)):
    try:
        return {"kaynak": "google", "yerler": yol_ustu.tuvalet(_noktalar(i.cizgi), i.surusDk, i.konumKm, liste)}
    except ServisYok:
        return {"kaynak": "ornek", "yerler": []}


class UyariIstegi(BaseModel):
    cizgi: str = Field(min_length=4, max_length=100_000)
    konumKm: float = Field(default=0, ge=0, le=5000)


@app.post("/yol-uyarilari")
def yol_uyarilari(i: UyariIstegi):
    try:
        return {"kaynak": "tomtom", "uyarilar": tomtom_api.uyarilar(_noktalar(i.cizgi), i.konumKm, i.cizgi)}
    except ServisYok:
        return {"kaynak": "yok", "uyarilar": []}


class YerIstegi(BaseModel):
    placeId: PlaceId
    # İkisi birlikte gelirse gerçek sapma da hesaplanır.
    konum: Optional[Nokta] = None
    cizgi: Optional[str] = Field(default=None, min_length=4, max_length=100_000)


def _yer_sapmasi(i: YerIstegi, servis_listesi: list) -> Optional[int]:
    if not (i.konum and i.cizgi):
        return None
    noktalar = _noktalar(i.cizgi)
    km = point_to_route(i.konum, noktalar, cumulative_km(noktalar))[1]
    yer = {"id": i.placeId, "lat": i.konum[0], "lon": i.konum[1], "route_km": km}
    olculen = sapma.Olcer(servis_listesi).olc(noktalar, [yer]).get(i.placeId)
    return olculen[0] if olculen else None


@app.post("/yer")
def yer_ayrinti(i: YerIstegi, sapma_listesi: list = Depends(sapma_servisi)):
    try:
        return google_api.yer_ayrinti(i.placeId) | {"sapmaDk": _yer_sapmasi(i, sapma_listesi)}
    except ServisYok:
        raise HTTPException(503, "Yer bilgisi şu an alınamıyor.")


YOL_KATSAYISI = 1.3     # yol, kuş uçuşundan ~%30 uzun sayılır
ACIL_VARIS_YUZDE = 10   # yolda şarj ararken: istasyona bu payın altında varılacaksa "yetmeyebilir"


class SarjAramaIstegi(BaseModel):
    konum: Optional[Nokta] = None   # telefonun konumu; yoksa yazılan yer
    nereden: str = Field(default="", max_length=200)
    neredenYer: Optional[Yer] = None
    bataryaYuzde: int = Field(ge=1, le=100)
    arac: Optional[Arac] = None
    ara: str = Field(default="", max_length=80)  # ad, marka, il ya da ilçe


def _varis(yol_km: float, yuzde: int, arac: Arac) -> dict:
    kalan = math.floor(yuzde - yol_km / (arac.bataryaKwh / arac.tuketimKwh100))
    return {"varisYuzde": max(kalan, 0), "yeter": kalan >= ACIL_VARIS_YUZDE}


@app.post("/yakindaki-sarj")
def yakindaki_sarj(i: SarjAramaIstegi, liste: list = Depends(istasyonlar), tablo: dict = Depends(fiyatlar)):
    konum = i.konum or _yer_konumu(i.neredenYer) or konum_bul(i.nereden, liste)
    if konum is None:
        raise HTTPException(422, "Konumunu bulamadık. İl ya da \"il, ilçe\" olarak yaz.")
    arac = i.arac or ORNEK_ARAC
    kelimeler = _sade(i.ara).split()
    hizli = [s for s in hesap.uygun_soketli(liste, arac.soket) if s.get("max_dc_kw", 0) > 0]
    if kelimeler:
        hizli = [s for s in hizli
                 if all(k in _sade(" ".join(str(s.get(a) or "") for a in ("name", "brand", "city", "district")))
                        for k in kelimeler)]
    sirali = sorted(((haversine(konum, (s["lat"], s["lon"])) * YOL_KATSAYISI, s) for s in hizli),
                    key=lambda x: x[0])
    adaylar = [(km, s, _varis(km, i.bataryaYuzde, arac)) for km, s in sirali]
    # Arama yoksa yalnızca yetişilenler; hiçbiri yoksa en yakın üçü, uyarıyla.
    secilen = adaylar[:10] if kelimeler else [a for a in adaylar if a[2]["yeter"]][:10] or adaylar[:3]
    return {"konum": {"lat": konum[0], "lon": konum[1]}, "istasyonlar": [
        {"id": s["id"], "ad": s.get("name") or "[TESİS ADI]", "km": round(km, 1),
         "kw": round(min(s["max_dc_kw"], arac.maksDcKw)), "konum": {"lat": s["lat"], "lon": s["lon"]},
         **varis, **fiyat.bul(tablo, s.get("brand"))}
        for km, s, varis in secilen]}


class YakitAramaIstegi(BaseModel):
    konum: Optional[Nokta] = None
    nereden: str = Field(default="", max_length=200)
    neredenYer: Optional[Yer] = None
    depoYuzde: int = Field(ge=1, le=100)
    yakit: yakit_plani.YakitAraci
    ara: str = Field(default="", max_length=80)


def _depo_varis(yol_km: float, yuzde: int, arac: yakit_plani.YakitAraci) -> dict:
    kalan = math.floor(yuzde - yol_km / yakit_plani.km_per_yuzde(arac))
    return {"varisYuzde": max(kalan, 0), "yeter": kalan >= ACIL_VARIS_YUZDE}


@app.post("/yakindaki-yakit")
def yakindaki_yakit(i: YakitAramaIstegi, liste: list = Depends(istasyonlar),
                    yakit_yukle: Callable = Depends(yakit_istasyonlari),
                    yakit_tablosu: dict = Depends(yakit_fiyatlari)):
    konum = i.konum or _yer_konumu(i.neredenYer) or konum_bul(i.nereden, liste)
    if konum is None:
        raise HTTPException(422, "Konumunu bulamadık. İl ya da \"il, ilçe\" olarak yaz.")
    adaylar = yakit_plani.uygun(yakit_yukle(), i.yakit.yakitTipi)
    kelimeler = _sade(i.ara).split()
    if kelimeler:
        adaylar = [s for s in adaylar
                   if all(k in _sade(" ".join(str(s.get(a) or "") for a in ("name", "brand", "city")))
                          for k in kelimeler)]
    sirali = sorted(((haversine(konum, (s["lat"], s["lon"])) * YOL_KATSAYISI, s) for s in adaylar),
                    key=lambda x: x[0])
    lpg_araci = i.yakit.yakitTipi == "lpg"
    if lpg_araci and not kelimeler:
        # Yetişilebilen LPG kayıtlı istasyon varsa yalnız onlar; yoksa doğrulanmamış adaylar da.
        sirali = [(km, s) for km, s in sirali
                  if s.get("lpg") is True and _depo_varis(km, i.depoYuzde, i.yakit)["yeter"]] or sirali
    sirali = sirali[:10]
    return {"konum": {"lat": konum[0], "lon": konum[1]}, "istasyonlar": [
        {"id": s["id"], "ad": s.get("name") or "Akaryakıt istasyonu", "marka": s.get("brand"), "km": round(km, 1),
         "konum": {"lat": s["lat"], "lon": s["lon"]}, **_depo_varis(km, i.depoYuzde, i.yakit),
         **({"lpg": "osm" if s.get("lpg") is True else "dogrulanmadi"} if lpg_araci else {}),
         **yakit_fiyat.bul(yakit_tablosu, s.get("city"), s.get("brand"), i.yakit.yakitTipi)}
        for km, s in sirali]}


class IstasyonaRotaIstegi(BaseModel):
    baslangic: Nokta
    bitis: Nokta
    bataryaYuzde: int = Field(ge=1, le=100)  # yakıtlı araçta depo yüzdesi
    arac: Optional[Arac] = None
    yakit: Optional[yakit_plani.YakitAraci] = None


@app.post("/istasyona-rota")
def istasyona_rota(i: IstasyonaRotaIstegi, servis: Callable = Depends(rota_servisi)):
    rota, surus_sn = _rota_al(servis, i.baslangic, i.bitis)
    # Birkaç kilometrelik yol: uzun rotadaki 500 m'lik seyreltme virajları düz çizgi yapar.
    noktalar = simplify(rota, 0.02)
    km = cumulative_km(noktalar)[-1]
    return {"km": round(km, 1), "cizgi": cizgi_yap(noktalar), "surusDk": round(surus_sn / 60),
            **(_depo_varis(km, i.bataryaYuzde, i.yakit) if i.yakit
               else _varis(km, i.bataryaYuzde, i.arac or ORNEK_ARAC))}


@app.post("/stations/corridor")
def koridor(istek: KoridorIstegi, liste: list = Depends(istasyonlar), servis: Callable = Depends(rota_servisi)):
    rota = istek.rota
    if rota is None:
        if istek.baslangic is None or istek.bitis is None:
            raise HTTPException(422, "\"rota\" ya da \"baslangic\" ve \"bitis\" gerekli.")
        rota, _ = _rota_al(servis, istek.baslangic, istek.bitis)
    bulunan, toplam_km = stations_along(rota, liste, istek.maxKm, istek.yalnizDc, istek.minKw)
    return {"rotaKm": round(toplam_km, 1), "istasyonlar": bulunan}
