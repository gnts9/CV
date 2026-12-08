/* Мобильная логика: масштаб + синхронный скролл двух колонок. */
(function () {
  'use strict';

  var left = document.querySelector('.left-sidebar');
  var right = document.querySelector('.right-content');
  if (!left || !right) return;

  /* ---------- 1. Обёртка для масштаба ----------
     zoom применяется к внутреннему слою, а не к скролл-контейнеру:
     иначе вместе с текстом выросла бы и высота колонки. */
  function wrap(el) {
    var layer = document.createElement('div');
    layer.className = 'zoom-layer';
    while (el.firstChild) layer.appendChild(el.firstChild);
    el.appendChild(layer);
    return layer;
  }
  var layers = [wrap(left), wrap(right)];

  var z = 1;
  var MIN = 0.6, MAX = 1.8, STEP = 0.1;

  function applyZoom() {
    z = Math.min(MAX, Math.max(MIN, Math.round(z * 100) / 100));
    document.documentElement.style.setProperty('--z', z);
    var out = document.querySelector('.mz-val');
    if (out) out.textContent = Math.round(z * 100) + '%';
  }

  /* ---------- 2. Синхронный скролл ----------
     Включается кнопкой. Позиция считается по доле прокрутки,
     чтобы короткая левая колонка не «дёргала» длинную. */
  var sync = false;
  var lock = false;

  function ratio(el) {
    var max = el.scrollHeight - el.clientHeight;
    return max > 0 ? el.scrollTop / max : 0;
  }

  function mirror(from, to) {
    if (!sync || lock) return;
    lock = true;
    var max = to.scrollHeight - to.clientHeight;
    to.scrollTop = max > 0 ? ratio(from) * max : 0;
    requestAnimationFrame(function () { lock = false; });
  }

  left.addEventListener('scroll', function () { mirror(left, right); }, { passive: true });
  right.addEventListener('scroll', function () { mirror(right, left); }, { passive: true });

  /* ---------- 3. Панель ---------- */
  var bar = document.createElement('div');
  bar.className = 'mz-bar';
  bar.innerHTML =
    '<button type="button" data-a="out" aria-label="Уменьшить">A−</button>' +
    '<span class="mz-val">100%</span>' +
    '<button type="button" data-a="in" aria-label="Увеличить">A+</button>' +
    '<button type="button" data-a="reset" aria-label="Сбросить масштаб">1:1</button>' +
    '<span class="mz-spacer"></span>' +
    '<button type="button" data-a="sync" aria-pressed="false">Синхрон</button>';

  bar.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === 'in') { z += STEP; applyZoom(); }
    else if (a === 'out') { z -= STEP; applyZoom(); }
    else if (a === 'reset') { z = 1; applyZoom(); }
    else if (a === 'sync') {
      sync = !sync;
      b.setAttribute('aria-pressed', String(sync));
      if (sync) mirror(right, left);
    }
  });

  document.body.appendChild(bar);
  applyZoom();

  /* ---------- 4. Гигиена скролла ----------
     Убираем «резинку» страницы: свайп внутри колонки не должен
     утаскивать body и показывать пустой фон под контентом. */
  document.addEventListener('touchmove', function (e) {
    var t = e.target;
    if (!t.closest('.left-sidebar, .right-content, .mz-bar')) {
      e.preventDefault();
    }
  }, { passive: false });

  /* Запоминаем позиции при повороте экрана */
  window.addEventListener('orientationchange', function () {
    setTimeout(function () {
      left.scrollTop = 0;
      right.scrollTop = 0;
    }, 250);
  });
})();
