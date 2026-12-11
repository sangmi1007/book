from pathlib import Path
from shutil import copyfile

import pymupdf

folder = Path(__file__).resolve().parent
book = folder / "flipbook-local"
assets = book / "assets"

pdfs = {}
for path in folder.glob("*.pdf"):
    with pymupdf.open(path) as pdf:
        pdfs[len(pdf)] = path

if 52 not in pdfs or 3 not in pdfs:
    raise SystemExit("같은 폴더에 내지 PDF(52쪽)와 표지 PDF(3쪽)를 넣어 주세요.")

html = (folder / "index.html").read_text(encoding="utf-8")
js = (folder / "script.js").read_text(encoding="utf-8")
if '<form id="setup">' not in html or "async function renderPDFPage" not in js:
    raise SystemExit("처음 사용하던 PDF 선택 방식의 HTML과 JS가 필요합니다.")

assets.mkdir(parents=True, exist_ok=True)

def save_page(page, name):
    scale = 1500 / page.rect.height
    image = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale))
    image.save(assets / f"{name}.png")

with pymupdf.open(pdfs[52]) as interior:
    for number in range(1, 52):
        save_page(interior[number - 1], f"page-{number:02}")

with pymupdf.open(pdfs[3]) as cover:
    for index, name in enumerate(("back", "spine", "front")):
        save_page(cover[index], name)

start = html.index('    <form id="setup">')
end = html.index('    <p id="status"', start)
html = (html[:start] + html[end:]).replace('type="module"', 'defer')

start = js.index("async function renderPDFPage")
end = js.index("async function prepare", start)
js = js[:start] + js[end:]
js += """

totalPages = 52;

function numberedPage(number) {
  return {
    number,
    label: '내지 ' + number + '쪽',
    yellow: number === 52,
    src: number === 52 ? undefined
      : 'assets/page-' + String(number).padStart(2, '0') + '.png'
  };
}

spreads = [[null, { label: '앞표지', src: 'assets/front.png' }]];
for (let number = 0; number <= 52; number += 2) {
  spreads.push([
    number ? numberedPage(number) : null,
    number < 52 ? numberedPage(number + 1) : null
  ]);
}
spreads.push([{ label: '뒤표지', src: 'assets/back.png' }, null]);

const spine = 'assets/spine.png';
get('spine-image').src = spine;
paint(get('spine-edge'), { label: '', src: spine });
get('spine-button').disabled = false;
get('reader').hidden = false;
progress.max = spreads.length - 1;
show(0);
"""

(book / "index.html").write_text(html, encoding="utf-8")
(book / "script.js").write_text(js, encoding="utf-8")
copyfile(folder / "style.css", book / "style.css")
print("완성! flipbook-local 폴더 안의 index.html을 열어 주세요.")