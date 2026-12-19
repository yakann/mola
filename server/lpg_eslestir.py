"""EPDK LPG bayilik lisanslarını OSM akaryakıt istasyonlarıyla eşleştirir.

Eşleşme yalnız adresle olur: aynı il + ilçe + mahalle + cadde adı (+ varsa aynı kapı no) ve bu anahtara
uyan TEK istasyon. Marka eşlemesi yok: Opet ya da Shell tabelalı istasyon Aygaz otogazı satabilir.
Güven düşükse (adres eksik, birden çok aday, kapı no farklı) eşleştirilmez. Ayrıntı: NOTLAR.md.
"""

import re

from yakit import lpg_kaynagi

ADRES_EKLERI = {"mahallesi", "mah", "mh", "caddesi", "cadde", "cad", "cd", "bulvari", "bulvar", "blv", "sokak", "sokagi",
                "sk", "sok", "yolu", "yol", "no", "mevkii", "mevki", "koyu", "beldesi", "belde"}


def sade(m) -> str:
    """Türkçe harfleri ve büyük/küçük farkını yok eder: "ŞİŞLİ" == "Şişli" == "sisli"."""
    m = str(m or "").replace("İ", "i").replace("I", "ı").casefold()
    return m.translate(str.maketrans("ıöüçşğâîû", "ioucsgaiu"))


def anahtar(m) -> str:
    """"Cumhuriyet Mahallesi" -> "cumhuriyet"; yol/cadde/mahalle eki ve noktalama atılır."""
    return " ".join(k for k in re.findall(r"[a-z0-9]+", sade(m)) if k not in ADRES_EKLERI)


def kapi_no(m) -> str | None:
    bul = re.search(r"\d+", str(m or ""))
    return bul.group() if bul else None


MAHALLE = re.compile(r"\bmahalle(?:si)?\b|\bmah\b\.?", re.IGNORECASE)
KAPI = re.compile(r"\bno\s*:", re.IGNORECASE)


def epdk_adresi(adres) -> tuple[str, str, str | None] | None:
    """"Belediye Evleri Mahallesi Türkmenbaşı Bulvarı  No:37" -> ("belediye evleri", "turkmenbasi", "37").

    Mahalle ya da cadde okunamıyorsa None: o lisans eşleştirilmez."""
    parca = MAHALLE.split(str(adres or ""), maxsplit=1)
    if len(parca) < 2:
        return None
    kalan = KAPI.split(parca[1], maxsplit=1)
    mahalle, cadde = anahtar(parca[0]), anahtar(kalan[0])
    return (mahalle, cadde, kapi_no(kalan[1]) if len(kalan) > 1 else None) if mahalle and cadde else None


def osm_anahtari(s: dict) -> tuple | None:
    if not (s.get("city") and s.get("ilce") and s.get("mahalle") and s.get("cadde")):
        return None
    return sade(s["city"]), anahtar(s["ilce"]), anahtar(s["mahalle"]), anahtar(s["cadde"])


def esle(istasyonlar: list[dict], lisanslar: list[dict]) -> dict:
    """İstasyonlara `lpgKaynak` ("epdk" | "osm" | "aday" | None) yazar; epdk eşleşmesinde `lpg` True olur.

    Döndürür: sayılar ve eşleşmeyen lisansların il dağılımı."""
    kutu: dict = {}
    for s in istasyonlar:
        a = osm_anahtari(s)
        if a:
            kutu.setdefault(a, []).append(s)
    eslesen, eslesmeyen_il, ayni_istasyon = set(), {}, {}
    adresli = 0
    for k in lisanslar:
        ad = epdk_adresi(k.get("adres"))
        aday = []
        if ad and k.get("il") and k.get("ilce"):
            adresli += 1
            aday = kutu.get((sade(k["il"]), anahtar(k["ilce"]), ad[0], ad[1]), [])
            if ad[2]:  # iki tarafta da kapı no varsa aynı olmalı
                aday = [s for s in aday if not kapi_no(s.get("no")) or kapi_no(s.get("no")) == ad[2]]
        if len(aday) == 1:
            eslesen.add(k["no"])
            ayni_istasyon.setdefault(aday[0]["id"], aday[0])["lpgKaynak"] = "epdk"
        else:
            eslesmeyen_il[k.get("il")] = eslesmeyen_il.get(k.get("il"), 0) + 1
    for s in istasyonlar:
        if s.get("lpgKaynak") == "epdk":
            s["lpg"] = True  # lisans kaydı OSM'deki "fuel:lpg=no"yu da geçer
        else:
            s["lpgKaynak"] = lpg_kaynagi({**s, "lpgKaynak": None})
    return {"lisans": len(lisanslar), "adresiOkunan": adresli, "eslesen": len(eslesen),
            "istasyon": len(ayni_istasyon), "eslesmeyenIl": dict(sorted(eslesmeyen_il.items(), key=lambda x: -x[1]))}
