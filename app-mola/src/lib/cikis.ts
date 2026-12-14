// Kalkış zamanı. Saatler hep Türkiye saati (UTC+3, yaz saati yok): telefonun dilimi karışmaz.

export type CikisGunu = 'simdi' | 'bugun' | 'yarin' | 'baska';
export type CikisSecimi = { gun: CikisGunu; saat: string; tarih: string }; // saat "08:00", tarih "14.12.2026"

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const iki = (n: number) => String(n).padStart(2, '0');
// Türkiye'deki takvim günü, "2026-12-10".
const trGunu = (an: Date, ileri = 0) => new Date(an.getTime() + 3 * 3600_000 + ileri * 86_400_000).toISOString().slice(0, 10);

// iso yoksa "şimdi": saati sunucu koyar.
export function cikisCoz(s: CikisSecimi, simdi = new Date()): { iso: string | undefined } | { hata: string } {
  if (s.gun === 'simdi') return { iso: undefined };
  const saat = s.saat.trim().match(/^([01]?\d|2[0-3])[:.]([0-5]\d)$/);
  if (!saat) return { hata: 'Çıkış saatini 08:00 gibi yaz.' };
  let gun = trGunu(simdi, s.gun === 'yarin' ? 1 : 0);
  if (s.gun === 'baska') {
    const t = s.tarih.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    gun = t ? `${t[3]}-${iki(+t[2])}-${iki(+t[1])}` : '';
    const d = new Date(`${gun}T00:00:00Z`);
    // 31.02 gibi günler Date'te kayar: geri yazınca aynı kalmalı.
    if (!t || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== gun) return { hata: 'Günü 14.12.2026 gibi yaz.' };
  }
  const iso = `${gun}T${iki(+saat[1])}:${saat[2]}:00+03:00`;
  if (new Date(iso).getTime() < simdi.getTime()) return { hata: 'Çıkış saati geçmişte kalmış. İleri bir saat seç.' };
  return { iso };
}

// "bugün 08:00", "yarın 08:00", "14 Aralık 08:00"
export function cikisEtiketi(iso: string, simdi = new Date()): string {
  const an = new Date(iso);
  const gun = trGunu(an);
  const saat = new Date(an.getTime() + 3 * 3600_000).toISOString().slice(11, 16);
  if (gun === trGunu(simdi)) return `bugün ${saat}`;
  if (gun === trGunu(simdi, 1)) return `yarın ${saat}`;
  return `${+gun.slice(8)} ${AYLAR[+gun.slice(5, 7) - 1]} ${saat}`;
}

// Hatırlatma anından molaya kadar (20 dk) gösterilir.
export function onIsitmaZamaniGeldi(zaman: string, simdi = new Date()): boolean {
  const fark = simdi.getTime() - new Date(zaman).getTime();
  return fark >= 0 && fark <= 20 * 60_000;
}

// 22:00–06:00 (Türkiye saati): yemek için 24 saat açık olabilecek tesisler aranır.
export function geceMi(an: Date): boolean {
  const saat = new Date(an.getTime() + 3 * 3600_000).getUTCHours();
  return saat >= 22 || saat < 6;
}

// "Ne zaman?" alanının kısa yazısı: "Şimdi", "Yarın, 08:00", "14 Ara, 08:00".
export function cikisAlani({ gun, saat, tarih }: CikisSecimi): string {
  if (gun === 'simdi') return 'Şimdi';
  const t = tarih.trim().match(/^(\d{1,2})\.(\d{1,2})\./);
  const ay = t ? AYLAR[+t[2] - 1] : undefined;
  const gunAdi = gun === 'bugun' ? 'Bugün' : gun === 'yarin' ? 'Yarın' : ay ? `${+t![1]} ${ay.slice(0, 3)}` : 'Başka gün';
  return saat.trim() ? `${gunAdi}, ${saat.trim()}` : gunAdi;
}
