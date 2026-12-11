const PDF_SOURCE = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
const get = id => document.getElementById(id);

const book = get('book');
const stage = get('stage');
const left = get('left');
const right = get('right');
const leaf = get('leaf');
const previous = get('prev');
const next = get('next');
const progress = get('progress');
const status = get('status');

let spreads = [];
let current = 0;
let totalPages = 0;
let busy = false;
let pointerStart;

async function prepare(index) {
  await Promise.all(spreads[index].map(async side => {
    if (!side?.load || side.yellow || side.src) return;
    side.src = await side.load();
  }));
}

function paint(slot, side, visible = true) {
  slot.replaceChildren();
  slot.hidden = !visible;
  slot.classList.toggle('endpaper', Boolean(side?.yellow));

  if (side?.src) {
    const image = new Image();
    image.src = side.src;
    image.alt = side.label;
    image.draggable = false;
    slot.append(image);
  }
}

function offset(index) {
  if (index === 0) return 'translateX(-25%)';
  if (index === spreads.length - 1) return 'translateX(25%)';
  return 'translateX(0)';
}

function show(index) {
  current = index;
  const last = spreads.length - 1;
  const [leftSide, rightSide] = spreads[index];

  paint(left, leftSide, index !== 0);
  paint(right, rightSide, index !== last);
  book.style.transform = offset(index);
  book.dataset.view = index === 0 ? 'front' : index === last ? 'back' : 'open';
  get('spine-edge').hidden = index !== 0 && index !== last;

  progress.value = index;
  previous.disabled = index === 0;
  next.disabled = index === last;

  const numbers = [leftSide?.number, rightSide?.number].filter(Boolean);
  const label = numbers.length
    ? numbers.join('–') + ' / ' + totalPages
    : (leftSide || rightSide).label;

  get('position').textContent = label;
  progress.setAttribute('aria-valuetext', label);
}

async function go(target, animate = false) {
  if (busy || !spreads[target] || target === current) {
    progress.value = current;
    return;
  }

  busy = true;
  const animations = [];

  try {
    await prepare(target);

    const duration = parseFloat(getComputedStyle(book)
      .getPropertyValue('--turn-duration'));

    if (animate && duration > 0) {
      const before = Math.min(current, target);
      const after = Math.max(current, target);

      paint(left, spreads[before][0], before !== 0);
      paint(right, spreads[after][1], after !== spreads.length - 1);
      paint(get('front-face'), spreads[before][1]);
      paint(get('back-face'), spreads[after][0]);

      get('spine-edge').hidden = true;
      leaf.hidden = false;

      const angles = target > current ? [0, -180] : [-180, 0];
      const options = { duration, easing: 'cubic-bezier(.35,.08,.3,1)', fill: 'both' };

      animations.push(
        book.animate([{ transform: offset(current) }, { transform: offset(target) }], options),
        leaf.animate(angles.map(angle => ({ transform: 'rotateY(' + angle + 'deg)' })), options)
      );

      await Promise.all(animations.map(animation => animation.finished));
    }

    show(target);
    status.textContent = '';
  } catch (error) {
    console.error(error);
    show(current);
    status.textContent = '쪽을 불러오지 못했습니다. 다시 시도해 주세요.';
  } finally {
    leaf.hidden = true;
    animations.forEach(animation => animation.cancel());
    busy = false;
  }
}

previous.addEventListener('click', () => go(current - 1, true));
next.addEventListener('click', () => go(current + 1, true));
progress.addEventListener('input', () => go(Number(progress.value)));
get('spine-button').addEventListener('click', () => get('spine-dialog').showModal());

document.addEventListener('keydown', event => {
  if (get('reader').hidden || get('spine-dialog').open || event.target === progress) return;
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  go(current + (event.key === 'ArrowRight' ? 1 : -1), true);
});

stage.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
  stage.setPointerCapture(event.pointerId);
});

stage.addEventListener('pointercancel', () => { pointerStart = undefined; });

stage.addEventListener('pointerup', event => {
  if (event.pointerId !== pointerStart?.id) return;
  const dx = event.clientX - pointerStart.x;
  const dy = event.clientY - pointerStart.y;
  pointerStart = undefined;

  if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) {
    go(current + (dx < 0 ? 1 : -1), true);
  } else if (Math.hypot(dx, dy) < 12) {
    const { left, width } = stage.getBoundingClientRect();
    let direction = event.clientX < left + width / 2 ? -1 : 1;
    if (current === 0) direction = 1;
    if (current === spreads.length - 1) direction = -1;
    go(current + direction, true);
  }
});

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
