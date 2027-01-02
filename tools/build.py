"""Build: src/ -> arquivos publicados na raiz do repositório (GitHub Pages).
Gera: index.html (HTML+CSS+JS com CSP por hash), sw.js, manifest.webmanifest, ícones, version.json, _headers.
Uso: python3 tools/build.py   (requer Pillow: pip install pillow)"""
import base64, hashlib, json, os, re, shutil, sys, zipfile
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'src'), os.environ.get('MF_OUT', ROOT)
os.makedirs(OUT, exist_ok=True)
js = '\n'.join(open(os.path.join(SRC, 'js', f), encoding='utf-8').read() for f in sorted(os.listdir(os.path.join(SRC, 'js'))) if f.endswith('.js'))
js = js.replace("if (typeof module !== 'undefined') module.exports = MF;", '') + "\nMF.app.boot();\n"
BUILD = hashlib.sha256((js + open(os.path.join(SRC, 'styles.css'), encoding='utf-8').read()).encode()).hexdigest()[:12]
js = js.replace("MF.APP_NAME = 'Lobeira';", "MF.APP_NAME = 'Lobeira';\nMF.BUILD = '" + BUILD + "';", 1)
css = open(os.path.join(SRC, 'styles.css'), encoding='utf-8').read()
for w in ('300', '500'):  # Spectral (licença OFL, src/fonts): embutida para funcionar sem internet e igual em todos os aparelhos
    css = css.replace(f'__SPECTRAL_{w}__', 'data:font/woff2;base64,' + base64.b64encode(open(os.path.join(SRC, 'fonts', f'spectral-{w}.woff2'), 'rb').read()).decode())
assert '</script' not in js.lower() and '</style' not in css.lower()
h = lambda s: "'sha256-" + base64.b64encode(hashlib.sha256(s.encode('utf-8')).digest()).decode() + "'"
CONNECT = "'self' https://api.coingecko.com https://api.github.com https://gist.githubusercontent.com https://brapi.dev https://api.bcb.gov.br https://financas-api.drmateussoares.com"
csp_meta = (f"default-src 'none'; script-src 'self' {h(js)}; style-src {h(css)}; img-src 'self' data: blob:; font-src data:; "
            f"connect-src {CONNECT}; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'")
html = open(os.path.join(SRC, 'template.html'), encoding='utf-8').read()
html = html.replace('__CSP__', csp_meta).replace('__CSS__', css).replace('__JS__', js)
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)
build_id = BUILD
ver = re.search(r"MF.APP_VERSION = '([^']+)'", js).group(1)
json.dump({'build': BUILD, 'version': ver}, open(os.path.join(OUT, 'version.json'), 'w'))

# ---- ícones: marca Lobeira (lobo-guará na lobeira), a partir de src/brand/ ----
BR = os.path.join(SRC, 'brand')
base = Image.open(os.path.join(BR, 'icone-1024.png')).convert('RGB')
mask = Image.open(os.path.join(BR, 'icone-maskable-1024.png')).convert('RGB')
for name, sz in [('icon-192.png', 192), ('icon-512.png', 512), ('apple-touch-icon.png', 180)]:
    base.resize((sz, sz), Image.LANCZOS).save(os.path.join(OUT, name))
mask.resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, 'icon-maskable-512.png'))
for fav in ('favicon-32.png', 'favicon-64.png'):
    shutil.copyfile(os.path.join(BR, fav), os.path.join(OUT, fav))

manifest = {"name": "Lobeira Finanças", "short_name": "Lobeira", "lang": "pt-BR", "start_url": "./", "scope": "./", "display": "standalone",
            "orientation": "any", "background_color": "#0e1a2b", "theme_color": "#0e1a2b", "description": "Organização financeira pessoal, criptografada. Plante hoje. Viva livre.",
            "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"},
                      {"src": "icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}
json.dump(manifest, open(os.path.join(OUT, 'manifest.webmanifest'), 'w'), ensure_ascii=False, indent=1)

# bibliotecas de terceiros (pdf.js) — copiadas como estão, carregadas só quando necessárias
VSRC = os.path.join(SRC, 'vendor')
if os.path.isdir(VSRC):
    shutil.copytree(VSRC, os.path.join(OUT, 'vendor'), dirs_exist_ok=True)

sw = f"""/* Service worker — funciona offline. Não guarda dados financeiros (eles ficam só no IndexedDB, criptografados). */
const CACHE = 'mfin-{build_id}';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './icon-maskable-512.png', './favicon-32.png', './favicon-64.png'];
self.addEventListener('install', e => {{ e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); }});
self.addEventListener('activate', e => {{ e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); }});
self.addEventListener('fetch', e => {{
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;            // APIs externas: direto na rede
  if (/dados-iniciais|backup|version\\.json/i.test(u.pathname)) return;               // versão sempre da rede                               // nunca cachear arquivos de dados
  if (e.request.mode === 'navigate') {{                                                 // HTML: rede primeiro (atualizações), cache se offline
    e.respondWith(fetch(e.request).then(r => {{ const cp = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', cp)); return r; }}).catch(() => caches.match('./index.html')));
    return;
  }}
  if (u.pathname.includes('/vendor/')) {{                                               // bibliotecas versionadas: guarda após o 1º uso
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {{ if (res.ok) {{ const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }} return res; }})));
    return;
  }}
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
}});
"""
open(os.path.join(OUT, 'sw.js'), 'w').write(sw)
csp_hdr = csp_meta + "; frame-ancestors 'none'"
open(os.path.join(OUT, '_headers'), 'w').write(f"""/*
  Content-Security-Policy: {csp_hdr}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Cross-Origin-Opener-Policy: same-origin
/sw.js
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
""")
open(os.path.join(OUT, 'robots.txt'), 'w').write("User-agent: *\nDisallow: /\n")
print('build', build_id, 'index.html', len(html) // 1024, 'KB; js', len(js) // 1024, 'KB')
