/* Book Slider: page-turning engine
   1 setup   2 sound   3 building the book (two-page or one-page layout)   4 resting state and labels
   5 page turns   6 pointer lift   7 input: clicks, keys, swipes   8 start

   The book is a pile of sheets ("leaves"). `turned` counts how many sheets lie on the left. Turning forward
   lifts the top sheet of the right-hand pile and lays it on the left pile; turning back does the opposite.
   Every change goes through go(), which refuses to move past the front or back cover. One turn runs at a
   time; presses during a turn are queued (at most two) and run in order. */

'use strict';

(() => {
  /* ---------- 1. Setup ---------- */
  const $ = (selector, root = document) => root.querySelector(selector);
  const book = $('[data-book]');
  if (!book) return;

  const authoredLeaves = [...book.querySelectorAll(':scope > .leaf')];
  const faces = authoredLeaves.flatMap((leaf) => [$('.page--front', leaf), $('.page--back', leaf)]);
  const castLeft = $('.cast--left', book);
  const castRight = $('.cast--right', book);
  const stackLeft = $('.stack--left', book);
  const stackRight = $('.stack--right', book);
  const zonePrev = $('.zone--prev', book);
  const zoneNext = $('.zone--next', book);
  const prevButtons = [...document.querySelectorAll('[data-prev]')];
  const nextButtons = [...document.querySelectorAll('[data-next]')];
  const label = $('[data-label]');
  const count = $('[data-count]');
  const hint = $('[data-hint]');

  // Same media query as section 8 of style.css
  const onePageQuery = window.matchMedia('(max-width: 767px) and (orientation: portrait)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const touchFirst = window.matchMedia('(hover: none), (pointer: coarse)');

  const TURN_MS = { spread: 820, single: 700 };
  const LIFT_DEG = 9;        // how far a page lifts when the mouse rests on it
  const MAX_QUEUE = 2;

  let layout = null;         // 'spread' (two pages) or 'single' (one page)
  let leaves = [];           // { el, front, back, angle, frame }
  let turned = 0;            // sheets on the left: the resting state
  let target = 0;            // where the current turn will end
  let busy = false;          // a turn is running
  let queue = [];            // directions pressed during a turn
  let turnsDone = 0;
  let shells = null;         // wrappers used by the one-page layout

  const ease = (p) => 0.5 - 0.5 * Math.cos(Math.PI * p);   // gentle start and landing, quicker in the middle
  const lastState = () => (layout === 'spread' ? leaves.length : leaves.length - 1);
  const canGo = (dir, from = turned) => (dir > 0 ? from < lastState() : from > 0);

  /* ---------- 2. Sound (a soft paper rustle, can be switched off) ---------- */
  const sound = (() => {
    const audio = $('[data-turn-sound]');
    const button = $('[data-sound]');
    let on = true;
    let failed = !audio;
    try { on = window.localStorage.getItem('book-slider-sound') !== 'off'; } catch { /* storage unavailable */ }
    const show = () => {
      if (!button) return;
      button.setAttribute('aria-pressed', String(on));
      button.hidden = failed;
    };
    if (audio) audio.addEventListener('error', () => { failed = true; show(); });
    if (button) {
      button.addEventListener('click', () => {
        on = !on;
        try { window.localStorage.setItem('book-slider-sound', on ? 'on' : 'off'); } catch { /* ignore */ }
        show();
      });
    }
    show();
    return {
      play() {
        if (!on || failed) return;
        const copy = audio.cloneNode(); // a copy per turn, so quick turns can overlap
        copy.volume = 0.5;
        const attempt = copy.play();
        if (attempt) attempt.catch(() => {});
      },
    };
  })();

  /* ---------- 3. Building the book ----------
     Two-page layout: the leaves as written in index.html (front on the right, back on the left).
     One-page layout: every page becomes its own sheet with a blank back, read in the same order. */
  function build(nextLayout, face) {
    stopEverything();
    layout = nextLayout;

    if (layout === 'single') {
      if (!shells) {
        shells = faces.map(() => {
          const el = document.createElement('div');
          el.className = 'leaf';
          const blank = document.createElement('div');
          blank.className = 'page page--back page--blank';
          blank.setAttribute('aria-hidden', 'true');
          el.append(blank);
          return { el, blank };
        });
      }
      authoredLeaves.forEach((leaf) => leaf.remove());
      shells.forEach((shell, i) => {
        const page = faces[i];
        if (page.classList.contains('page--back')) {   // every page faces forward in this layout
          page.classList.replace('page--back', 'page--front');
          page.dataset.side = 'back';
        }
        shell.el.prepend(page);
        castLeft.before(shell.el);
      });
      leaves = shells.map((shell, i) => ({ el: shell.el, front: faces[i], back: shell.blank, angle: 0, frame: 0 }));
      turned = Math.min(face, leaves.length - 1);
    } else {
      if (shells) shells.forEach((shell) => shell.el.remove());
      authoredLeaves.forEach((leaf, i) => {
        const back = faces[2 * i + 1];
        if (back.dataset.side === 'back') {
          back.classList.replace('page--front', 'page--back');
          delete back.dataset.side;
        }
        leaf.append(faces[2 * i], back);
        castLeft.before(leaf);
      });
      leaves = authoredLeaves.map((el, i) => ({ el, front: faces[2 * i], back: faces[2 * i + 1], angle: 0, frame: 0 }));
      turned = Math.ceil(face / 2);
    }

    target = turned;
    book.classList.toggle('is-single', layout === 'single');
    book.style.setProperty('--turn-ms', `${TURN_MS[layout]}ms`);

    // put everything in place without animating the book's re-centring
    book.style.transition = 'none';
    rest();
    void book.offsetWidth;
    book.style.transition = '';
  }

  // The page the reader is on, counted from the front cover (0) to the back cover
  function currentFace(state = turned) {
    if (layout === 'single') return state;
    if (state === 0) return 0;
    if (state === leaves.length) return faces.length - 1;
    return 2 * state - 1;
  }

  function stopEverything() {
    leaves.forEach((leaf) => cancelAnimationFrame(leaf.frame));
    if (busy) turned = target;  // a turn in progress counts as done
    busy = false;
    queue = [];
  }

  /* ---------- 4. Resting state and labels ---------- */
  function apply(leaf) {
    leaf.el.style.transform = `rotateY(${leaf.angle}deg)`;
    // the sheet darkens as it rises towards the reader and brightens again as it lands
    const shade = 0.42 * Math.sin((-leaf.angle * Math.PI) / 180);
    leaf.el.style.setProperty('--shade', Math.max(0, shade).toFixed(3));
  }

  function setStacks(left, right) {
    stackLeft.style.setProperty('--count', left);
    stackRight.style.setProperty('--count', right);
    stackLeft.classList.toggle('is-empty', left === 0 || layout === 'single');
    stackRight.classList.toggle('is-empty', right === 0);
  }

  function stackCounts(state) {
    return layout === 'spread' ? [state, leaves.length - state] : [0, leaves.length - 1 - state];
  }

  // Left pile: the last sheet laid down is on top. Right pile: the next sheet to turn is on top.
  function restingZ(i) {
    return i < turned ? i + 1 : leaves.length - i;
  }

  // Everything in its place for the current state: angles, stacking order, piles, labels, controls
  function rest() {
    const n = leaves.length;
    leaves.forEach((leaf, i) => {
      cancelAnimationFrame(leaf.frame);
      leaf.frame = 0;
      const isTurned = i < turned;
      leaf.angle = isTurned ? -180 : 0;
      apply(leaf);
      leaf.el.style.zIndex = String(restingZ(i));
      leaf.el.classList.toggle('is-gone', isTurned);
    });
    castLeft.style.opacity = '0';
    castRight.style.opacity = '0';
    setStacks(...stackCounts(turned));
    book.style.setProperty('--shift', layout === 'spread' ? String(turned === 0 ? -1 : turned === n ? 1 : 0) : '0');
    describe(turned);
  }

  // Labels, controls and screen-reader visibility for a state (shown as soon as a turn starts)
  function describe(state) {
    const last = lastState();
    const total = last + 1;
    let text;
    if (state === 0) text = 'Cover';
    else if (state === last) text = 'Back cover';
    else if (layout === 'spread') text = `Pages ${2 * state - 1}–${2 * state}`;
    else text = `Page ${state}`;
    label.textContent = text;
    count.textContent = `${state + 1} / ${total}`;

    const atStart = state === 0;
    const atEnd = state === last;
    prevButtons.forEach((button) => { button.disabled = atStart; });
    nextButtons.forEach((button) => { button.disabled = atEnd; });
    zoneNext.setAttribute('aria-label', atStart ? 'Open the book' : 'Next page');
    zoneNext.classList.toggle('on-cover', atStart);
    zonePrev.classList.toggle('on-cover', layout === 'spread' ? atEnd : false);

    // only the pages in view are read out by screen readers
    const visible = new Set(layout === 'spread'
      ? [state > 0 ? faces[2 * state - 1] : null, state < leaves.length ? faces[2 * state] : null]
      : [faces[state]]);
    faces.forEach((face) => face.setAttribute('aria-hidden', String(!visible.has(face))));
  }

  /* ---------- 5. Page turns ---------- */
  // Animate one sheet to an angle. Returns at once (and calls done) when motion is reduced.
  function animate(leaf, to, ms, { cast = false, done = null } = {}) {
    cancelAnimationFrame(leaf.frame);
    const from = leaf.angle;
    if (ms <= 0 || from === to) {
      leaf.angle = to;
      apply(leaf);
      if (cast) castShadow(to);
      if (done) done();
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / ms);
      leaf.angle = from + (to - from) * ease(p);
      apply(leaf);
      if (cast) castShadow(leaf.angle);
      if (p < 1) {
        leaf.frame = requestAnimationFrame(step);
      } else {
        leaf.frame = 0;
        if (done) done();
      }
    };
    leaf.frame = requestAnimationFrame(step);
  }

  // The turning sheet's shadow on the page beneath it: widest and faintest when the sheet is nearly flat,
  // narrow and darker near the spine when it stands up.
  function castShadow(angle) {
    const theta = Math.min(180, Math.max(0, -angle));
    const rad = (theta * Math.PI) / 180;
    const strength = Math.sin(rad);
    const reach = Math.min(1, Math.abs(Math.cos(rad)) * 1.04 + 0.06);
    const onRight = theta < 90;
    const lit = onRight ? castRight : castLeft;
    const other = onRight ? castLeft : castRight;
    lit.style.transform = `scaleX(${reach.toFixed(4)})`;
    lit.style.opacity = (0.6 * strength).toFixed(3);
    other.style.opacity = '0';
  }

  function go(dir) {
    if (busy) {
      // remember the press; a change of direction replaces what was waiting
      if (queue.length && queue[queue.length - 1] !== dir) queue = [];
      const from = queue.reduce((state, d) => state + d, target);
      if (queue.length < MAX_QUEUE && canGo(dir, from)) queue.push(dir);
      return;
    }
    if (!canGo(dir)) return;   // never past the front or back cover
    turn(dir);
  }

  function turn(dir) {
    const leaf = dir > 0 ? leaves[turned] : leaves[turned - 1];
    const n = leaves.length;
    busy = true;
    target = turned + dir;
    turnsDone += 1;
    updateHint();
    sound.play();

    leaf.el.style.zIndex = '100';           // the turning sheet passes over everything
    leaf.el.classList.remove('is-gone');
    const [left, right] = stackCounts(target);
    if (dir > 0) setStacks(stackCounts(turned)[0], right); // it leaves the right pile now...
    else setStacks(left, stackCounts(turned)[1]);         // ...or the left pile
    if (layout === 'spread') book.style.setProperty('--shift', String(target === 0 ? -1 : target === n ? 1 : 0));
    describe(target);

    const to = dir > 0 ? -180 : 0;
    const ms = reducedMotion.matches ? 0 : (TURN_MS[layout] * Math.abs(to - leaf.angle)) / 180;
    animate(leaf, to, ms, {
      cast: true,
      done: () => {
        turned = target;
        busy = false;
        rest();                              // ...and lands on the other pile
        const next = queue.shift();
        if (next !== undefined && canGo(next)) {
          go(next);
        } else {
          queue = [];
          reLift();
        }
      },
    });
  }

  /* ---------- 6. Pointer lift: the page corner rises a little under the mouse ---------- */
  let hovered = 0;   // 1: over the right page, -1: over the left page

  function lift(dir, raise) {
    if (busy || reducedMotion.matches || !canGo(dir)) return;
    if (layout === 'single' && dir < 0) return;      // the previous sheet is off-screen in this layout
    const index = dir > 0 ? turned : turned - 1;
    const leaf = leaves[index];
    const restAngle = dir > 0 ? 0 : -180;
    const to = raise ? restAngle - dir * LIFT_DEG : restAngle;
    if (raise) leaf.el.style.zIndex = '100';   // above its own shadow on the page beneath
    animate(leaf, to, 260, {
      cast: true,
      done: raise ? null : () => { if (!busy) leaf.el.style.zIndex = String(restingZ(index)); },
    });
  }

  function reLift() {
    if (hovered && finePointer.matches) lift(hovered, true);
  }

  /* ---------- 7. Input ---------- */
  let swipe = null;
  let swipedAt = -Infinity;

  [[zoneNext, 1], [zonePrev, -1]].forEach(([zone, dir]) => {
    zone.addEventListener('click', () => {
      if (performance.now() - swipedAt < 450) return;   // this click came from a swipe that already turned
      go(dir);
    });
    zone.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse') return;
      hovered = dir;
      lift(dir, true);
    });
    zone.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'mouse') return;
      if (hovered === dir) hovered = 0;
      lift(dir, false);
    });
  });

  prevButtons.filter((b) => !book.contains(b)).forEach((button) => button.addEventListener('click', () => go(-1)));
  nextButtons.filter((b) => !book.contains(b)).forEach((button) => button.addEventListener('click', () => go(1)));

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const dir = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[event.key];
    if (!dir) return;
    event.preventDefault();
    go(dir);
  });

  // Swipe with a finger or pen: left for the next page, right for the previous one
  book.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
  });
  book.addEventListener('pointerup', (event) => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    const quick = event.timeStamp - swipe.time < 900;
    swipe = null;
    if (quick && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      swipedAt = performance.now();
      go(dx < 0 ? 1 : -1);
    }
  });
  book.addEventListener('pointercancel', () => { swipe = null; });

  function updateHint() {
    if (!hint) return;
    const touch = touchFirst.matches;
    if (turnsDone === 0) {
      hint.textContent = touch ? 'Tap the cover to open the book' : 'Click the cover to open the book';
    } else if (turnsDone === 1) {
      hint.textContent = touch ? 'Tap a page or swipe to turn it' : 'Click a page to turn it · ← → keys work too';
    } else {
      hint.classList.add('is-done');
    }
  }

  /* ---------- 8. Start ---------- */
  const layoutFor = () => (onePageQuery.matches ? 'single' : 'spread');
  build(layoutFor(), 0);
  updateHint();

  onePageQuery.addEventListener('change', () => {
    const face = currentFace(busy ? target : turned);
    hovered = 0;
    build(layoutFor(), face);
  });

  // for testing and debugging: the book's state, read-only
  book.bookState = () => ({ layout, turned, target, busy, queued: queue.length, last: lastState(), angles: leaves.map((l) => l.angle) });
})();
