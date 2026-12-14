// Web dışa aktarımını (dist/) tek bir HTML dosyasına çevirir: onizleme/index.html.
// Alan adı kökünde sunulamayan önizleme adresleri için: JavaScript ve kullanılan
// yazı tipleri sayfanın içine gömülür.
//
// Kullanım: npm run onizleme
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

// EXPO_PUBLIC_API_URL boş: örnek veri. Harita anahtarı da boş: yayınlanan sayfaya anahtar gömülmez.
// (app.json'da asyncRoutes kapalı: ekranlar bölünmez.)
execSync('npx expo export -p web --clear', {
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_API_URL: '', EXPO_PUBLIC_GOOGLE_MAPS_KEY: '', EXPO_PUBLIC_GOOGLE_MAP_ID: '' },
});

const html = readFileSync('dist/index.html', 'utf8');
const betikler = [...html.matchAll(/<script src="([^"]+)"[^>]*><\/script>/g)].map((m) => m[1]);
if (!betikler.length) throw new Error('dist/index.html içinde betik bulunamadı.');

let js = betikler.map((yol) => readFileSync(join('dist', yol), 'utf8')).join('\n;\n');

// Yalnızca uygulamanın kullandığı yazı tipi kalınlıkları gömülür.
const kullanilan = /\/assets\/[^"']*(Manrope_(400Regular|600SemiBold|700Bold|800ExtraBold)|SourceSerif4_600SemiBold_Italic)\.[0-9a-f]+\.ttf/g;
const yazilar = [...new Set(js.match(kullanilan) ?? [])];
if (yazilar.length !== 5) throw new Error(`5 yazı tipi bekleniyordu, ${yazilar.length} bulundu.`);
for (const yol of yazilar) {
  const veri = readFileSync(join('dist', yol)).toString('base64');
  js = js.split(yol).join(`data:font/ttf;base64,${veri}`);
}

// Sayfa hangi adreste açılırsa açılsın yönlendirici "/" görsün.
const basla = "try{history.replaceState(null,'','/')}catch(e){}";

const sayfa = html
  .replace(/<script src="[^"]+"[^>]*><\/script>/g, '')
  .replace(/<link rel="icon"[^>]*>/g, '')
  .replace('lang="en"', 'lang="tr"')
  .replace('</title>', '</title>\n<meta name="claude:search" content="Mola: elektrikli araçla uzun yol için mola planlayıcının örnek verili önizlemesi. Rota planla, şarj molalarını ve tahmini saatleri gör, yolda yemek ya da tuvalet ara.">')
  .replace('</body>', () => `<script>${basla}</script>\n<script>${js.replace(/<\/script/gi, '<\\/script')}</script>\n</body>`);

mkdirSync('onizleme', { recursive: true });
if (/AIza[0-9A-Za-z_-]{35}/.test(sayfa)) throw new Error('Sayfada API anahtarı var; yazılmadı.');
writeFileSync('onizleme/index.html', sayfa);
console.log(`onizleme/index.html yazıldı (${(sayfa.length / 1024 / 1024).toFixed(2)} MB).`);
