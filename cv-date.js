/* =========================================================================
   Актуальная дата в скачиваемом PDF
   -------------------------------------------------------------------------
   Перехватывает клик по ссылке с атрибутом data-cv-date, подставляет в PDF
   сегодняшнюю дату (дату скачивания) в строку «Обновлено …» и отдаёт файл.

   Ничего не делает, если библиотеки/шрифт не загрузились — тогда ссылка
   работает как обычная и скачивается исходный PDF.
   ========================================================================= */
(function () {
  'use strict';

  /* В совсем старых браузерах ничего не перехватываем — пусть скачивается
     обычный PDF по ссылке. */
  if (!window.fetch || !window.Promise || !window.Blob ||
      !window.URL || !URL.createObjectURL) return;

  var PDF_URL = 'Gants_Anastasia_CV.pdf';
  var FONT_URL = 'fonts/cv-date.ttf';

  var MONTHS = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];

  /* Геометрия строки «Обновлено 7 декабря 2026 · …» в текущем PDF.
     Всё в пунктах PDF. Страница A4: 594.96 × 841.92.
     Если PDF переверстают, эти числа нужно перемерить
     (или просто убрать data-cv-date у ссылки). */
  var LAYOUT = {
    pageWidth: 594.96,
    pageHeight: 841.92,
    x: 257.4,            // левый край даты (после «Обновлено »)
    baseline: 805.25,    // базовая линия строки
    fontSize: 6.9,       // кегль даты (6.75 в PDF; 6.9 — чтобы ширина совпала)
    maxWidth: 54.6,      // столько места занимает «7 декабря 2026»
    erase: { x: 256.2, y: 803.5, w: 55.6, h: 7.9 }, // закрашиваем старое
    paper: [0.98039, 0.98431, 0.97647], // фон страницы #FAFBF9
    ink: [0.396, 0.451, 0.424]          // цвет строки #65736C
  };

  var libsPromise = null;
  var fontPromise = null;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Не удалось загрузить ' + src)); };
      document.head.appendChild(s);
    });
  }

  function ensureLibs() {
    if (!libsPromise) {
      libsPromise = Promise.all([
        window.PDFLib ? Promise.resolve() : loadScript('vendor/pdf-lib.min.js'),
        window.fontkit ? Promise.resolve() : loadScript('vendor/fontkit.umd.min.js')
      ]).then(function () {
        if (!window.PDFLib || !window.fontkit) throw new Error('pdf-lib не загрузился');
      });
      libsPromise.catch(function () { libsPromise = null; });
    }
    return libsPromise;
  }

  function ensureFont() {
    if (!fontPromise) {
      fontPromise = fetch(FONT_URL, { cache: 'force-cache' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + FONT_URL);
        return r.arrayBuffer();
      });
      fontPromise.catch(function () { fontPromise = null; });
    }
    return fontPromise;
  }

  function formatDate(date) {
    return date.getDate() + ' ' + MONTHS[date.getMonth()] + ' ' + date.getFullYear();
  }

  function buildPdf() {
    return Promise.all([ensureLibs(), ensureFont()]).then(function (res) {
      var PDFLib = window.PDFLib;
      var fontBytes = res[1];

      return fetch(PDF_URL, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + PDF_URL);
        return r.arrayBuffer();
      }).then(function (pdfBytes) {
        return PDFLib.PDFDocument.load(pdfBytes).then(function (doc) {
          doc.registerFontkit(window.fontkit);
          return doc.embedFont(fontBytes, { subset: true }).then(function (font) {
            var page = doc.getPage(0);
            if (Math.abs(page.getWidth() - LAYOUT.pageWidth) > 2 ||
                Math.abs(page.getHeight() - LAYOUT.pageHeight) > 2) {
              throw new Error('Неожиданный формат страницы — PDF не изменён');
            }

            var text = formatDate(new Date());
            var size = LAYOUT.fontSize;
            var width = font.widthOfTextAtSize(text, size);
            if (width > LAYOUT.maxWidth) {
              size = size * LAYOUT.maxWidth / width;
            }

            page.drawRectangle({
              x: LAYOUT.erase.x,
              y: LAYOUT.erase.y,
              width: LAYOUT.erase.w,
              height: LAYOUT.erase.h,
              color: PDFLib.rgb(LAYOUT.paper[0], LAYOUT.paper[1], LAYOUT.paper[2])
            });

            page.drawText(text, {
              x: LAYOUT.x,
              y: LAYOUT.baseline,
              size: size,
              font: font,
              color: PDFLib.rgb(LAYOUT.ink[0], LAYOUT.ink[1], LAYOUT.ink[2])
            });

            return doc.save();
          });
        });
      });
    });
  }

  function savePdf(bytes) {
    var blob = new Blob([bytes], { type: 'application/pdf' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'Gants_Anastasia_CV.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  /* Обычное скачивание исходного файла — без нашего перехвата. */
  function saveOriginal(link) {
    var a = document.createElement('a');
    a.href = link.getAttribute('href');
    a.download = link.getAttribute('download') || '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function setBusy(link, busy) {
    var caption = link.querySelector('span');
    var menu = link.closest ? link.closest('.dl') : null;
    var button = menu ? menu.querySelector('button') : null;
    var buttonText = button && button.firstChild && button.firstChild.nodeType === 3
      ? button.firstChild : null;

    if (busy) {
      link.setAttribute('aria-busy', 'true');
      link.style.pointerEvents = 'none';
      link.style.opacity = '.75';
      if (caption) {
        link.dataset.cvCaption = caption.textContent;
        caption.textContent = 'Готовим PDF с сегодняшней датой…';
      }
      if (buttonText) {
        button.dataset.cvLabel = buttonText.nodeValue;
        buttonText.nodeValue = '↓ Готовим PDF… ';
      }
    } else {
      link.removeAttribute('aria-busy');
      link.style.pointerEvents = '';
      link.style.opacity = '';
      if (caption && link.dataset.cvCaption) {
        caption.textContent = link.dataset.cvCaption;
        delete link.dataset.cvCaption;
      }
      if (buttonText && button.dataset.cvLabel) {
        buttonText.nodeValue = button.dataset.cvLabel;
        delete button.dataset.cvLabel;
      }
    }
  }

  function onClick(event) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    var link = event.target.closest ? event.target.closest('a[data-cv-date]') : null;
    if (!link || link.dataset.cvBusy) return;

    event.preventDefault();
    link.dataset.cvBusy = '1';
    setBusy(link, true);

    buildPdf().then(function (bytes) {
      savePdf(bytes);
    }).catch(function (err) {
      if (window.console && console.warn) {
        console.warn('[cv-date] Не удалось подставить дату, скачиваем исходный PDF:', err);
      }
      saveOriginal(link);
    }).then(function () {
      delete link.dataset.cvBusy;
      setBusy(link, false);
    });
  }

  document.addEventListener('click', onClick);

  /* Для отладки/проверки. */
  window.__buildDatedPdf = buildPdf;
})();
