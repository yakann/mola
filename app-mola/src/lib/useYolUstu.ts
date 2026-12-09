// Yol üstü listesi: sunucudan gerçek yerler, olmazsa örnek.
import { useEffect, useState } from 'react';
import type { YolUstuYaniti } from '../data/tipler';

export type Liste<T> = { yerler: T[]; gercek: boolean } | null; // null: aranıyor

export function useYolUstu<T>(getir: () => Promise<YolUstuYaniti<T> | null>, ornek: () => T[], anahtar: string): Liste<T> {
  const [sonuc, setSonuc] = useState<{ anahtar: string; liste: Liste<T> } | null>(null);
  useEffect(() => {
    let guncel = true;
    getir().then((y) => {
      if (!guncel) return;
      const gercek = y?.kaynak === 'google';
      setSonuc({ anahtar, liste: { yerler: gercek ? y.yerler : ornek(), gercek } });
    });
    return () => {
      guncel = false;
    };
  }, [anahtar]); // getir ve ornek her çizimde yeni; arama yalnızca anahtar değişince
  return sonuc?.anahtar === anahtar ? sonuc.liste : null;
}
