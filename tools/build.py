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
js = js.replace("MF.APP_NAME = 'Meu Financeiro';", "MF.APP_NAME = 'Meu Financeiro';\nMF.BUILD = '" + BUILD + "';", 1)
css = open(os.path.join(SRC, 'styles.css'), encoding='utf-8').read()
assert '</script' not in js.lower() and '</style' not in css.lower()
h = lambda s: "'sha256-" + base64.b64encode(hashlib.sha256(s.encode('utf-8')).digest()).decode() + "'"
CONNECT = "'self' https://api.coingecko.com https://api.github.com https://gist.githubusercontent.com https://brapi.dev https://api.bcb.gov.br https://financas-api.drmateussoares.com"
csp_meta = (f"default-src 'none'; script-src 'self' {h(js)}; style-src {h(css)}; img-src 'self' data: blob:; font-src 'none'; "
            f"connect-src {CONNECT}; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'")
html = open(os.path.join(SRC, 'template.html'), encoding='utf-8').read()
html = html.replace('__CSP__', csp_meta).replace('__CSS__', css).replace('__JS__', js)
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)
build_id = BUILD
ver = re.search(r"MF.APP_VERSION = '([^']+)'", js).group(1)
json.dump({'build': BUILD, 'version': ver}, open(os.path.join(OUT, 'version.json'), 'w'))

# ---- ícones (gradiente + linha de tendência) ----
def icon(size, maskable=False):
    S = 1024; im = Image.new('RGB', (S, S))
    px = im.load()
    c1, c2, c3 = (79, 70, 229), (124, 58, 237), (14, 165, 233)
    grad = Image.new('RGB', (S, S)); d = ImageDraw.Draw(grad)
    for y in range(S):
        t = y / S
        col = tuple(int(c1[i] * (1 - t) + c2[i] * t) for i in range(3)) if t < .6 else tuple(int(c2[i] * (1 - (t - .6) / .4) + c3[i] * ((t - .6) / .4)) for i in range(3))
        d.line([(0, y), (S, y)], fill=col)
    im = grad
    d = ImageDraw.Draw(im)
    pad = 0 if maskable else 0
    pts = [(230, 690), (420, 500), (560, 600), (800, 330)]
    glow = Image.new('L', (S, S), 0); gd = ImageDraw.Draw(glow); gd.line(pts, fill=255, width=90, joint='curve'); glow = glow.filter(ImageFilter.GaussianBlur(30))
    im = Image.composite(Image.new('RGB', (S, S), (255, 255, 255)), im, glow.point(lambda v: int(v * .25)))
    d = ImageDraw.Draw(im)
    d.line(pts, fill=(255, 255, 255), width=64, joint='curve')
    for p in pts: d.ellipse([p[0] - 32, p[1] - 32, p[0] + 32, p[1] + 32], fill=(255, 255, 255))
    d.polygon([(800 - 10, 330 - 120), (800 + 110, 330 - 20 + 10), (800 - 40, 330 + 70)], fill=(255, 255, 255))
    d.rounded_rectangle([230, 760, 794, 800], radius=20, fill=(255, 255, 255, 180))
    return im.resize((size, size), Image.LANCZOS)
for name, sz in [('icon-192.png', 192), ('icon-512.png', 512), ('apple-touch-icon.png', 180), ('icon-maskable-512.png', 512)]:
    icon(sz, 'maskable' in name).save(os.path.join(OUT, name))

manifest = {"name": "Meu Financeiro", "short_name": "Finanças", "lang": "pt-BR", "start_url": "./", "scope": "./", "display": "standalone",
            "orientation": "any", "background_color": "#0b1020", "theme_color": "#4f46e5", "description": "Sistema financeiro pessoal criptografado",
            "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"},
                      {"src": "icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}
json.dump(manifest, open(os.path.join(OUT, 'manifest.webmanifest'), 'w'), ensure_ascii=False, indent=1)

# bibliotecas de terceiros (pdf.js) — copiadas como estão, carregadas só quando necessárias
VSRC = os.path.join(SRC, 'vendor')
if os.path.isdir(VSRC):
    shutil.copytree(VSRC, os.path.join(OUT, 'vendor'), dirs_exist_ok=True)

sw = f"""/* Service worker — funciona offline. Não guarda dados financeiros (eles ficam só no IndexedDB, criptografados). */
const CACHE = 'mfin-{build_id}';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './icon-maskable-512.png'];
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
