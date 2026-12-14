"""İl sınırları: OSM'den bir kez çıkarılır (data/il_sinirlari.json), koordinatın ili nokta-poligonla bulunur.

Veri © OpenStreetMap katkıcıları (ODbL). Yalnızca osm_istasyon.py kullanır.
"""

# Plaka sırasıyla: ILLER[0] = 01. EPDK'nın "ilPlakaKodu" alanı bu koddur.
ILLER = tuple("""Adana Adıyaman Afyonkarahisar Ağrı Amasya Ankara Antalya Artvin Aydın Balıkesir Bilecik Bingöl
Bitlis Bolu Burdur Bursa Çanakkale Çankırı Çorum Denizli Diyarbakır Edirne Elazığ Erzincan Erzurum Eskişehir
Gaziantep Giresun Gümüşhane Hakkari Hatay Isparta Mersin İstanbul İzmir Kars Kastamonu Kayseri Kırklareli
Kırşehir Kocaeli Konya Kütahya Malatya Manisa Kahramanmaraş Mardin Muğla Muş Nevşehir Niğde Ordu Rize Sakarya
Samsun Siirt Sinop Sivas Tekirdağ Tokat Trabzon Tunceli Şanlıurfa Uşak Van Yozgat Zonguldak Aksaray Bayburt
Karaman Kırıkkale Batman Şırnak Bartın Ardahan Iğdır Yalova Karabük Kilis Osmaniye Düzce""".split())

TOLERANS = 0.001  # derece, ~100 m: sadeleştirmede sınırın en çok bu kadar kayması


def buyuk(il: str) -> str:
    """EPDK istasyon verisindeki yazım: "İstanbul" -> "İSTANBUL"."""
    return il.replace("i", "İ").replace("ı", "I").upper()


def sadelestir(halka: list, tolerans: float = TOLERANS) -> list:
    """Douglas–Peucker: düz giden ara noktaları atar."""
    if len(halka) < 3:
        return halka
    tut = {0, len(halka) - 1}
    yigin = [(0, len(halka) - 1)]
    while yigin:
        a, b = yigin.pop()
        (ax, ay), (bx, by) = halka[a], halka[b]
        dx, dy = bx - ax, by - ay
        boy = dx * dx + dy * dy
        en_uzak, sira = tolerans ** 2, None
        for i in range(a + 1, b):
            px, py = halka[i][0] - ax, halka[i][1] - ay
            t = max(0, min(1, (px * dx + py * dy) / boy)) if boy else 0
            uzaklik = (px - t * dx) ** 2 + (py - t * dy) ** 2
            if uzaklik > en_uzak:
                en_uzak, sira = uzaklik, i
        if sira is not None:
            tut.add(sira)
            yigin += [(a, sira), (sira, b)]
    return [halka[i] for i in sorted(tut)]


def il_bul(lat: float, lon: float, sinirlar: list) -> str | None:
    """Noktanın ili; hiçbir sınırın içinde değilse None.

    Çift-tek kuralı bütün halkalara birlikte uygulanır: delikler de doğru sayılır."""
    for il in sinirlar:
        icinde = False
        for halka in il["halkalar"]:
            for (y1, x1), (y2, x2) in zip(halka, halka[1:]):
                if (y1 > lat) != (y2 > lat) and lon < x1 + (lat - y1) * (x2 - x1) / (y2 - y1):
                    icinde = not icinde
        if icinde:
            return il["il"]
    return None


def cikar(pbf: str) -> list[dict]:
    """Dökümdeki 81 ilin sınırı (admin_level=4, ISO3166-2 "TR-.."): [{il, plaka, halkalar: [[lat, lon]]}]."""
    import osmium

    sonuc = []
    suzgec = osmium.filter.TagFilter(("boundary", "administrative"))
    for o in osmium.FileProcessor(pbf).with_areas(suzgec):
        if not o.is_area() or o.tags.get("admin_level") != "4":
            continue
        kod = o.tags.get("ISO3166-2", "")
        if not kod.startswith("TR-"):
            continue  # komşu ülkelerin illeri
        plaka = int(kod[3:])
        halkalar = []
        for dis in o.outer_rings():
            for halka in (dis, *o.inner_rings(dis)):
                noktalar = sadelestir([(round(n.lat, 5), round(n.lon, 5)) for n in halka])
                halkalar.append(noktalar)
        sonuc.append({"il": buyuk(ILLER[plaka - 1]), "plaka": plaka, "halkalar": halkalar})
    return sorted(sonuc, key=lambda i: i["plaka"])
