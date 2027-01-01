/**
 * Static pages for the catalogue.
 *
 * The app is a single-page tool: everything lives behind one URL, so search
 * engines can only index the home page. These builders turn the datasets the
 * app already ships (`data/questions.js`, `data/rules.js`) into one real URL per
 * study unit — topic, rule chapter and clarification set — with the text
 * rendered verbatim. Nothing here rewrites the study content, and the app
 * itself is untouched.
 *
 * These surfaces are for reading, so the layout is editorial: one measure-limited
 * column, references in the margin, hairline separators instead of card chrome,
 * and a sticky index where the page is long enough to need one.
 *
 * The module is pure: it returns `{ pages, sitemap }` and never writes files.
 * `seo/build.mjs` does the writing after `vite build`.
 */

import { chips, configureCatalogue, rulesUrl } from '../scripts/data.js'

const SITE_NAME = 'Reglas de balonmano'

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const escapeAttribute = escapeHtml

export const slugify = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const clip = (value, max) => {
  if (value.length <= max) return value
  const cut = value.slice(0, max - 1)
  const boundary = cut.lastIndexOf(' ')
  return `${(boundary > 0 ? cut.slice(0, boundary) : cut).trimEnd()}…`
}

// Spanish agreement for the generated pages. "1 directrices" or "1 párrafos"
// is the kind of slip that makes a whole template read like a machine wrote
// it, and it ships in meta descriptions, so the count and the noun travel
// together here instead of being concatenated at each call site.
const plural = (count, singular, pluralForm) => `${count} ${count === 1 ? singular : pluralForm}`

// "1", "2 y 3", "1, 2 y 3" — a citation list that still reads inside a meta tag.
const listEs = (items) =>
  items.length <= 1 ? String(items[0] ?? '') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`

// "Preguntas de El balón" is not Spanish: the label keeps its article, so the
// preposition contracts ("del balón") and a capitalised label reads as sentence
// case after the preposition ("de tiempo de juego…").
const ofLabel = (label) => {
  const lowered = label.charAt(0).toLowerCase() + label.slice(1)
  return lowered.startsWith('el ') ? `del ${lowered.slice(3)}` : `de ${lowered}`
}

// The official clarification titles ship in caps ("EJECUCIÓN DEL GOLPE FRANCO
// … (2:4-6)") and read as a gray wall in a 15rem column. The article keeps them
// verbatim; the index lowercases them for scanning, keeps the acronyms, and
// moves the trailing reference into its own slot so the entries line up.
const ACRONYMS = /\b(ihf|rfebm|pdf)\b/g

const sentenceCase = (value) =>
  value
    .toLowerCase()
    .replace(/^([a-záéíóúñ])/, (letter) => letter.toUpperCase())
    .replace(ACRONYMS, (word) => word.toUpperCase())

const indexTitle = (title) => {
  const trimmed = title.trim()
  const reference = trimmed.match(/^(.*?)\s*\(([\d:.\-–]+)\)$/)
  const text = (reference ? reference[1] : trimmed).trim()
  const letter = text.match(/^([A-Z])\.\s+/)
  return {
    reference: reference ? reference[2] : letter ? letter[1] : '',
    title: sentenceCase(text.replace(/^[A-Z]\.\s+/, '')),
  }
}

// An index entry has to answer "where does this land?" on its own. A paragraph
// reference alone ("8:1") cannot, so the entry borrows the paragraph's own
// opening words: the colon-led heading plus the first item ("Está permitido:
// utilizar la mano abierta…"), or its first clause when there is no heading.
// It is a scanning cue, not a second copy: one short clause tells 7:1 from 7:2,
// and every extra word competes with the official text sitting next to it.
const paragraphExcerpt = (text, reference, max = 34) => {
  const raw = String(text)
  const body = raw.startsWith(reference) ? raw.slice(reference.length) : raw
  const collapsed = body.replace(/\s+/g, ' ').trim()
  const colon = collapsed.indexOf(':')
  const heading = colon > 0 && colon <= 34 ? collapsed.slice(0, colon + 1) : ''
  const rest = heading ? collapsed.slice(colon + 1).trimStart() : collapsed
  const clause = rest.replace(/^[a-z]\.\s+/i, '').split(/[.;]/)[0].trim()
  return heading ? `${heading} ${clip(clause, max)}` : clip(clause, max)
}

const countByTopic = (questions) => {
  const counts = {}
  questions.forEach((question) => {
    counts[question.topic] = (counts[question.topic] || 0) + 1
  })
  return counts
}

// Theme bootstrap, copied from index.html so the stored preference applies
// before the first paint on every generated page too.
const THEME_BOOTSTRAP = `    if (localStorage.getItem('theme') === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (localStorage.getItem('theme') === 'light') {
      document.documentElement.classList.remove('dark');
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
    }
    var readingSize = localStorage.getItem('study-text-size');
    if (readingSize === 'sm' || readingSize === 'lg') {
      document.documentElement.setAttribute('data-reading', readingSize);
    }`

// The generated pages carry the same header as index.html, so the nav gear
// opens the same preferences modal (theme + text size) here, in plain DOM —
// these pages ship no modules. It mirrors scripts/settings.js: same storage
// keys, same markup, and one entry point for every screen.
const SETTINGS_MODAL = `    (function () {
      var toggle = document.getElementById('settings-toggle');
      if (!toggle) return;

      var SIZE_KEY = 'study-text-size';
      var SIZES = ['sm', 'md', 'lg'];
      var SIGNS = { sm: '\\u2212', md: '', lg: '+' };
      var SIZE_LABELS = { sm: 'Texto m\\u00e1s peque\\u00f1o', md: 'Texto normal', lg: 'Texto m\\u00e1s grande' };
      var SUN_PATH = 'M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z';
      var MOON_PATH = 'M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z';
      var svg = function (path) {
        return '<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + path + '"/></svg>';
      };
      var overlay = null;
      var previousFocus = null;
      var previousOverflow = '';

      var storedSize = function () {
        try {
          var value = localStorage.getItem(SIZE_KEY);
          return value === 'sm' || value === 'lg' ? value : 'md';
        } catch (error) {
          return 'md';
        }
      };

      var applySize = function (size) {
        var root = document.documentElement;
        if (size === 'md') root.removeAttribute('data-reading');
        else root.setAttribute('data-reading', size);
        try {
          localStorage.setItem(SIZE_KEY, size);
        } catch (error) {}
        Array.prototype.forEach.call(document.querySelectorAll('[data-reading-set]'), function (button) {
          button.setAttribute('aria-pressed', button.getAttribute('data-reading-set') === size ? 'true' : 'false');
        });
      };

      var close = function () {
        if (!overlay) return;
        document.removeEventListener('keydown', onKey, true);
        document.body.style.overflow = previousOverflow;
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        overlay = null;
        if (previousFocus && previousFocus.focus) previousFocus.focus();
      };

      var onKey = function (event) {
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
          return;
        }
        if (event.key !== 'Tab' || !overlay) return;
        var focusables = overlay.querySelectorAll('button');
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      };

      var sizeButton = function (value) {
        var sign = SIGNS[value] ? '<span class="settings-size__sign">' + SIGNS[value] + '</span>' : '';
        return '<button type="button" class="settings-size settings-size--' + value + '" data-reading-set="' + value + '" aria-pressed="' + (storedSize() === value ? 'true' : 'false') + '" aria-label="' + SIZE_LABELS[value] + '">' +
          '<span class="settings-size__sample" aria-hidden="true"><span class="settings-size__glyph">A</span>' + sign + '</span></button>';
      };

      var themeButton = function (mode, label, path) {
        var dark = document.documentElement.classList.contains('dark');
        var pressed = (mode === 'dark') === dark ? 'true' : 'false';
        return '<button type="button" class="settings-option" data-settings-theme="' + mode + '" aria-pressed="' + pressed + '">' +
          '<span class="settings-option__icon">' + svg(path) + '</span>' +
          '<span class="settings-option__label">' + label + '</span></button>';
      };

      var open = function () {
        if (overlay) return;
        previousFocus = document.activeElement;
        previousOverflow = document.body.style.overflow;
        overlay = document.createElement('div');
        overlay.className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 sm:p-6';
        overlay.innerHTML =
          '<div role="dialog" aria-modal="true" aria-labelledby="settings-title" class="settings-modal w-full max-w-md rounded-md bg-white p-5 shadow-lift dark:bg-slate-900 sm:p-6">' +
            '<div class="dialog-header flex items-start justify-between gap-4">' +
              '<div><h2 id="settings-title" class="font-display text-xl font-bold text-ink">Preferencias</h2>' +
              '<p class="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">El tema y el tama\\u00f1o se guardan en este navegador.</p></div>' +
              '<button type="button" class="dialog-close" data-settings-close aria-label="Cerrar"><svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
            '</div>' +
            '<div class="mt-5 flex flex-col gap-5 sm:mt-6">' +
              '<div><p id="settings-theme-label" class="settings-modal__label">Tema</p>' +
                '<div role="group" aria-labelledby="settings-theme-label" class="settings-group">' + themeButton('light', 'Claro', SUN_PATH) + themeButton('dark', 'Oscuro', MOON_PATH) + '</div></div>' +
              '<div><p id="settings-size-label" class="settings-modal__label">Tama\\u00f1o del texto</p>' +
                '<div role="group" aria-labelledby="settings-size-label" class="settings-group">' + SIZES.map(sizeButton).join('') + '</div>' +
                '<div class="settings-preview" aria-hidden="true"><p class="settings-preview__text">As\\u00ed se ver\\u00e1 el texto de las preguntas y las reglas.</p></div></div>' +
            '</div>' +
          '</div>';
        document.body.appendChild(overlay);
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', onKey, true);

        overlay.addEventListener('click', function (event) {
          if (event.target === overlay) close();
        });
        Array.prototype.forEach.call(overlay.querySelectorAll('[data-settings-close]'), function (button) {
          button.addEventListener('click', close);
        });
        Array.prototype.forEach.call(overlay.querySelectorAll('[data-settings-theme]'), function (button) {
          button.addEventListener('click', function () {
            var isDark = button.getAttribute('data-settings-theme') === 'dark';
            document.documentElement.classList.toggle('dark', isDark);
            try {
              localStorage.setItem('theme', isDark ? 'dark' : 'light');
            } catch (error) {}
            Array.prototype.forEach.call(overlay.querySelectorAll('[data-settings-theme]'), function (other) {
              other.setAttribute('aria-pressed', other === button ? 'true' : 'false');
            });
          });
        });
        Array.prototype.forEach.call(overlay.querySelectorAll('[data-reading-set]'), function (button) {
          button.addEventListener('click', function () {
            applySize(button.getAttribute('data-reading-set'));
          });
        });

        var first = overlay.querySelector('button');
        if (first) first.focus();
      };

      toggle.addEventListener('click', open);
    }());`

// The header's "Contenido" disclosure is a native <details>; this only adds the
// two dismissals people expect from a menu. The app ships the same listener.
const HEADER_MENU = `    (function () {
      var menu = document.querySelector('[data-content-menu]');
      if (!menu) return;
      document.addEventListener('click', function (event) {
        if (menu.open && !menu.contains(event.target)) menu.open = false;
      });
      document.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape' || !menu.open) return;
        menu.open = false;
        menu.querySelector('summary').focus();
      });
    }());`

// The index marks the paragraph the reader is actually in. It runs on scroll
// with requestAnimationFrame instead of an IntersectionObserver because the
// answer we want ("last heading above the fold") is a position, not a ratio,
// and it must stay correct when two entries share one viewport. Without JS the
// page keeps working: no entry is marked and every link still jumps.
const TOC_SPY = `    (function () {
      var links = Array.prototype.slice.call(document.querySelectorAll('[data-study-toc] a[href^="#"]'));
      if (!links.length) return;
      var pairs = [];
      var targets = [];
      links.forEach(function (link) {
        var target = document.getElementById(link.hash.slice(1));
        if (!target) return;
        pairs.push({ link: link, target: target });
        if (targets.indexOf(target) === -1) targets.push(target);
      });
      if (!targets.length) return;
      var OFFSET = 88;
      // A couple of pixels of slack: fractional layout means a heading the
      // browser just scrolled to can sit at 88.4px instead of 88.
      var SLACK = 8;
      var current = null;
      var frame = 0;
      function update() {
        frame = 0;
        var active = targets[0];
        for (var i = 0; i < targets.length; i += 1) {
          if (targets[i].getBoundingClientRect().top - OFFSET <= SLACK) active = targets[i];
        }
        if (active === current) return;
        current = active;
        pairs.forEach(function (pair) {
          if (pair.target === active) pair.link.setAttribute('aria-current', 'location');
          else pair.link.removeAttribute('aria-current');
        });
        var visible = pairs.filter(function (pair) {
          return pair.target === active && pair.link.offsetParent !== null;
        })[0];
        if (!visible) return;
        var box = visible.link.closest('[data-study-toc]');
        if (!box || box.scrollHeight <= box.clientHeight + 4) return;
        var linkRect = visible.link.getBoundingClientRect();
        var boxRect = box.getBoundingClientRect();
        if (linkRect.top < boxRect.top || linkRect.bottom > boxRect.bottom) {
          box.scrollTop += linkRect.top - boxRect.top - (box.clientHeight - linkRect.height) / 2;
        }
      }
      function schedule() {
        if (!frame) frame = requestAnimationFrame(update);
      }
      window.addEventListener('scroll', schedule, { passive: true });
      window.addEventListener('resize', schedule);
      window.addEventListener('hashchange', schedule);
      update();
    }());`

// The PDF viewer borrowed from the app: same dialog shell, header, iframe and
// keyboard/focus handling, available without loading the SPA bundle. Only links
// marked with data-pdf-viewer use it; modified clicks keep the browser default.
const PDF_MODAL = `    (function () {
      var closeIcon = '<span class="h-4 w-4"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg></span>';
      var docIcon = '<span class="h-4 w-4 shrink-0"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Zm0 0v5h5M9 13h6M9 17h4"/></svg></span>';
      function openPdf(url, title) {
        if (!url || document.getElementById('pdf-dialog')) return;
        var parts = url.split('#');
        var pageMatch = (parts[1] || '').match(/page=(\\d+)/i);
        var page = pageMatch ? Number(pageMatch[1]) : null;
        var file = (parts[0].split('?')[0].split('/').pop() || '');
        try { file = decodeURIComponent(file); } catch (error) {}
        var isRules = /reglamento|reglas de juego|rules of game/i.test(file);
        var heading = (page || isRules) ? 'Reglas de Juego' : (title || file.replace(/\\.pdf$/i, ''));
        var subtitle = file + (page ? ' · página ' + page : '');
        var previousFocus = document.activeElement;
        var previousOverflow = document.body.style.overflow;
        var app = document.getElementById('app');
        var appHidden = app ? app.getAttribute('aria-hidden') : null;
        var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var overlay = document.createElement('div');
        overlay.className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 sm:p-6' + (reduced ? '' : ' animate-fade-in');
        var dialog = document.createElement('div');
        dialog.id = 'pdf-dialog';
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-labelledby', 'pdf-title');
        dialog.className = 'flex h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-md border border-slate-200/80 bg-white shadow-lift dark:border-slate-700 dark:bg-slate-900 sm:h-[88vh] sm:rounded-md' + (reduced ? '' : ' animate-pop-in');
        var header = document.createElement('div');
        header.className = 'dialog-header dialog-header--eyebrow flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-3 dark:border-slate-700';
        var titles = document.createElement('div');
        titles.className = 'min-w-0';
        var eyebrow = document.createElement('p');
        eyebrow.className = 'text-xs font-semibold text-slate-500 dark:text-slate-400';
        eyebrow.textContent = 'Documento';
        var h2 = document.createElement('h2');
        h2.id = 'pdf-title';
        h2.className = 'mt-0.5 font-display text-xl font-bold text-ink';
        h2.textContent = heading;
        var sub = document.createElement('p');
        sub.className = 'mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400';
        sub.textContent = subtitle;
        titles.appendChild(eyebrow);
        titles.appendChild(h2);
        titles.appendChild(sub);
        var actions = document.createElement('div');
        actions.className = 'flex shrink-0 items-center gap-2';
        var tabLink = document.createElement('a');
        tabLink.setAttribute('href', url);
        tabLink.setAttribute('target', '_blank');
        tabLink.setAttribute('rel', 'noopener');
        tabLink.setAttribute('aria-label', 'Abrir el PDF en una pestaña nueva');
        tabLink.className = 'inline-flex h-11 min-w-11 shrink-0 items-center gap-1.5 rounded border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-slate-50 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:text-white';
        tabLink.innerHTML = docIcon + '<span class="hidden sm:inline">Abrir en pestaña</span>';
        var closeButton = document.createElement('button');
        closeButton.setAttribute('type', 'button');
        closeButton.className = 'dialog-close';
        closeButton.setAttribute('aria-label', 'Cerrar');
        closeButton.innerHTML = closeIcon;
        actions.appendChild(tabLink);
        actions.appendChild(closeButton);
        header.appendChild(titles);
        header.appendChild(actions);
        var frame = document.createElement('iframe');
        frame.setAttribute('src', url);
        frame.setAttribute('title', heading + (page ? ', página ' + page : ''));
        frame.setAttribute('loading', 'lazy');
        frame.className = 'min-h-0 w-full flex-1 border-0 bg-slate-100 dark:bg-slate-800';
        dialog.appendChild(header);
        dialog.appendChild(frame);
        overlay.appendChild(dialog);
        function onKeydown(event) {
          if (event.key === 'Escape') {
            event.preventDefault();
            closeDialog();
            return;
          }
          if (event.key !== 'Tab') return;
          var focusables = dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
          if (!focusables.length) return;
          var first = focusables[0];
          var last = focusables[focusables.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
        function closeDialog() {
          if (!overlay.parentNode) return;
          document.removeEventListener('keydown', onKeydown);
          document.body.style.overflow = previousOverflow;
          overlay.parentNode.removeChild(overlay);
          if (app) {
            if (appHidden === null) app.removeAttribute('aria-hidden');
            else app.setAttribute('aria-hidden', appHidden);
          }
          if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
        }
        closeButton.addEventListener('click', closeDialog);
        overlay.addEventListener('click', function (event) {
          if (event.target === overlay) closeDialog();
        });
        document.addEventListener('keydown', onKeydown);
        document.body.style.overflow = 'hidden';
        document.body.appendChild(overlay);
        if (app) app.setAttribute('aria-hidden', 'true');
        closeButton.focus();
      }
      document.addEventListener('click', function (event) {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        var link = event.target && event.target.closest ? event.target.closest('a[data-pdf-viewer][href]') : null;
        if (!link) return;
        if (link.closest('[role="dialog"]')) return;
        event.preventDefault();
        openPdf(link.getAttribute('href'), (link.textContent || '').trim());
      });
    }());`

const SEARCH_SCRIPT = `    (function () {
      var panel = document.querySelector('[data-search]');
      if (!panel || !window.fetch) return;
      var input = panel.querySelector('input[type="search"]');
      var clear = panel.querySelector('[data-search-clear]');
      var list = panel.querySelector('[data-search-results]');
      var status = panel.querySelector('[data-search-status]');
      var index = null;
      var pending = false;
      var timer = 0;
      var filter = panel.getAttribute('data-filter') || '';
      var syncClear = function () {
        if (clear) clear.hidden = !input.value;
      };

      var key = function (value) {
        return String(value)
          .normalize('NFD')
          .replace(/[\\u0300-\\u036f]/g, '')
          .toLowerCase()
          .replace(/\\s+/g, ' ')
          .trim();
      };

      var load = function () {
        if (index || pending) return;
        pending = true;
        fetch(panel.getAttribute('data-index'))
          .then(function (response) {
            if (!response.ok) throw new Error('search');
            return response.json();
          })
          .then(function (data) {
            index = data;
            pending = false;
            if (input.value.trim()) search();
          })
          .catch(function () {
            pending = false;
            status.textContent = 'No se pudo cargar el buscador.';
          });
      };

      var score = function (item, terms) {
        var title = item.title ? key(item.title) : '';
        var total = 0;
        for (var i = 0; i < terms.length; i += 1) {
          var at = item.text.indexOf(terms[i]);
          if (at === -1) return -1;
          total += 1;
          if (title.indexOf(terms[i]) !== -1) total += 3;
          // Statements come before the options, so an early match is a better
          // hit than one buried in an option list.
          total += Math.max(0, 4 - Math.floor(at / 80));
        }
        return total;
      };

      var render = function (hits, total) {
        list.textContent = '';
        if (!hits.length) {
          status.textContent = 'Sin resultados.';
          return;
        }
        status.textContent =
          total > hits.length
            ? 'Mostrando ' + hits.length + ' de ' + total + ' resultados.'
            : total === 1
              ? '1 resultado.'
              : total + ' resultados.';
        hits.forEach(function (item) {
          var row = document.createElement('li');
          var link = document.createElement('a');
          link.href = item.href;
          link.className =
            'group flex flex-col gap-0.5 rounded border border-transparent px-3 py-2 transition hover:border-brand-200 hover:bg-brand-50/60 dark:hover:border-brand-800 dark:hover:bg-brand-950/40';
          var top = document.createElement('span');
          top.className = 'flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400';
          var chip = document.createElement('span');
          chip.className = 'font-display tabular-nums';
          chip.textContent = item.chip;
          top.appendChild(chip);
          if (item.label) {
            var label = document.createElement('span');
            label.className = 'font-display tabular-nums';
            label.textContent = item.label;
            top.appendChild(label);
          }
          var body = document.createElement('span');
          body.className = 'text-[13px] leading-[1.5] text-slate-700 dark:text-slate-300';
          body.textContent = item.excerpt;
          link.appendChild(top);
          link.appendChild(body);
          row.appendChild(link);
          list.appendChild(row);
        });
      };

      var search = function () {
        var query = key(input.value);
        if (!query) {
          list.textContent = '';
          status.textContent = '';
          return;
        }
        if (!index) {
          status.textContent = 'Cargando…';
          load();
          return;
        }
        var terms = query.split(' ').filter(Boolean);
        var hits = [];
        for (var i = 0; i < index.length; i += 1) {
          if (filter && index[i].href.indexOf(filter) !== 0) continue;
          var points = score(index[i], terms);
          if (points >= 0) hits.push({ item: index[i], points: points });
        }
        hits.sort(function (left, right) {
          return right.points - left.points;
        });
        render(
          hits.slice(0, 8).map(function (hit) {
            return hit.item;
          }),
          hits.length,
        );
      };

      var schedule = function () {
        window.clearTimeout(timer);
        timer = window.setTimeout(search, 120);
      };

      input.addEventListener('focus', load);
      input.addEventListener('input', function () {
        syncClear();
        schedule();
      });
      input.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter') return;
        var first = list.querySelector('a');
        if (!first) return;
        event.preventDefault();
        first.click();
      });
      if (clear) {
        clear.addEventListener('click', function () {
          input.value = '';
          syncClear();
          list.textContent = '';
          status.textContent = '';
          input.focus();
        });
      }
      syncClear();
      panel.hidden = false;
    }());`

// --- primitives ----------------------------------------------------------

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 dark:focus-visible:outline-brand-300'

const primaryClass = `inline-flex items-center justify-center gap-2 rounded bg-gradient-to-r from-brand-600 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-lift transition hover:-translate-y-0.5 hover:from-brand-500 hover:to-brand-400 active:translate-y-0 active:brightness-95 ${focusRing}`

const secondaryClass = `inline-flex items-center justify-center gap-2 rounded border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-slate-50 hover:text-brand-700 active:translate-y-px dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-brand-600 dark:hover:bg-slate-800 dark:hover:text-brand-300 ${focusRing}`

const inlineLinkClass =
  'rounded font-medium text-brand-700 underline decoration-brand-300 decoration-1 underline-offset-2 transition hover:text-brand-600 hover:decoration-brand-500 dark:text-brand-300 dark:decoration-brand-700 dark:hover:text-brand-200'

// Paragraph references inside the rule summaries read as pastilles, not as
// underlined links inside a sentence: the number is a locator, not a word.
const referencePillClass = `inline-block rounded bg-slate-100 px-1 py-px align-baseline font-display text-[13px] font-semibold leading-6 tabular-nums text-brand-700 transition hover:bg-brand-100 hover:text-brand-800 dark:bg-slate-800 dark:text-brand-300 dark:hover:bg-brand-900/40 dark:hover:text-brand-200 ${focusRing}`

// `study-prose` is the hook the preferences modal scales; the utilities stay
// as the fallback for engines without the custom property.
const bodyText =
  'max-w-[62ch] text-pretty text-[15px] leading-7 text-slate-700 dark:text-slate-300 sm:text-base sm:leading-7 study-prose'

const mutedText = 'text-[13px] leading-6 text-slate-500 dark:text-slate-400'

const sectionTitle = 'font-display text-xl font-semibold tracking-tight text-ink dark:text-slate-100'

const svg = (path, className) =>
  `<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" class="${className}">${path}</svg>`

const chevronRight = (className = 'h-4 w-4') =>
  svg('<path fill-rule="evenodd" d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.17 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z" clip-rule="evenodd"/>', className)

const chevronLeft = (className = 'h-4 w-4') =>
  svg('<path fill-rule="evenodd" d="M12.79 5.23a.75.75 0 0 1-.02 1.06L8.83 10l3.94 3.71a.75.75 0 1 1-1.04 1.08l-4.5-4.25a.75.75 0 0 1 0-1.08l4.5-4.25a.75.75 0 0 1 1.06.02Z" clip-rule="evenodd"/>', className)

const checkIcon = (className = 'h-3.5 w-3.5') =>
  svg('<path fill-rule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.79 6.8-6.8a1 1 0 0 1 1.4 0Z" clip-rule="evenodd"/>', className)

// Marks a link that leaves the page, so a short "Página 25" label still says
// "opens the rulebook PDF in a new tab" without spelling it out every time.
const externalIcon = (className = 'h-3 w-3') =>
  svg('<path fill-rule="evenodd" d="M5.22 14.78a.75.75 0 0 0 1.06 0l7.22-7.22v5.69a.75.75 0 0 0 1.5 0v-7.5a.75.75 0 0 0-.75-.75h-7.5a.75.75 0 0 0 0 1.5h5.69l-7.22 7.22a.75.75 0 0 0 0 1.06Z" clip-rule="evenodd"/>', className)

// --- page chrome ---------------------------------------------------------

const breadcrumb = (items) => `<nav aria-label="Ruta de navegación">
  <ol class="flex flex-wrap items-center gap-1 text-[13px] text-slate-500 dark:text-slate-400">
${items
    .map((item, index) => {
      const last = index === items.length - 1
      if (last) {
        return `    <li><span aria-current="page" class="px-1 font-medium text-slate-600 dark:text-slate-300">${escapeHtml(item.label)}</span></li>`
      }
      const link = `<a class="inline-flex min-h-6 items-center rounded px-1 transition hover:text-brand-700 dark:hover:text-brand-300 ${focusRing}" href="${escapeAttribute(item.href)}">${escapeHtml(item.label)}</a>`
      return `    <li>${link}</li>
    <li aria-hidden="true" class="text-slate-300 dark:text-slate-600">${chevronRight('h-3.5 w-3.5')}</li>`
    })
    .join('\n')}
  </ol>
</nav>`

const actions = (links) => `<div class="flex flex-wrap items-center gap-2">${links.join('')}</div>`

// Same navy gradient and court line art as the app hero, at the app hero's
// exact scale and placement: these reading pages bind to the product instead
// of looking like a separate microsite.
const courtArt = `<div class="pointer-events-none absolute -right-20 top-1/2 hidden -translate-y-1/2 text-white opacity-[0.15] sm:block">
          <svg viewBox="0 0 400 200" width="820" height="410" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true" focusable="false">
            <rect x="1.5" y="1.5" width="397" height="197"/>
            <line x1="200" y1="1.5" x2="200" y2="198.5"/>
            <path d="M1.5 25 A60 60 0 0 1 60 85 L60 115 A60 60 0 0 1 1.5 175"/>
            <path d="M398.5 25 A60 60 0 0 0 340 85 L340 115 A60 60 0 0 0 398.5 175"/>
            <line x1="1.5" y1="85" x2="1.5" y2="115" stroke-width="9"/>
            <line x1="398.5" y1="85" x2="398.5" y2="115" stroke-width="9"/>
          </svg>
        </div>`

const heroGlow = '<div class="hero-glow pointer-events-none absolute inset-0" aria-hidden="true"></div>'

// The text size lives in the preferences modal in the nav — one place, on every
// page. The hero carries no controls: it stays a hero.

// A single stat aligns with the copy on the left; a row of them centres each
// column, the way the home hero does.
const heroStat = (stat, index, single) => `${index ? '            <span class="hidden h-10 w-px bg-white/15 sm:block" aria-hidden="true"></span>\n' : ''}            <div class="flex flex-col ${single ? 'items-start text-left' : 'items-center text-center'}">
              <span class="font-display text-3xl font-bold leading-none text-white">${escapeHtml(String(stat.value))}</span>
              <span class="mt-1 text-xs font-medium text-brand-200/80">${escapeHtml(stat.label)}</span>
            </div>`

// Every generated page — hubs, chapters, topics, clarifications, legal, 404 —
// opens with the home hero's anatomy: the same gradient, glow and court art,
// full-bleed below the desktop breakpoint with the inset ring above it, and an
// optional big-number stats row with hairlines. One shape, so moving between
// sections never feels like leaving the product. Pages with nothing to count
// keep the hero and drop the row.
const pageHero = ({ title, meta, stats = [], links = [] }) => `      <header class="relative -mx-4 mt-4 overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 text-white sm:-mx-6 lg:mx-0 lg:ring-1 lg:ring-inset lg:ring-white/10">
        ${heroGlow}
        ${courtArt}
        <div class="relative px-4 py-7 sm:px-6 sm:py-10">
          <h1 class="font-display text-4xl font-bold leading-[1.05] text-balance sm:text-5xl">${escapeHtml(title)}</h1>
          ${meta ? `<p class="mt-4 max-w-xl text-sm leading-relaxed text-brand-100/90 sm:text-base">${meta}</p>` : ''}${
  stats.length
    ? `
          <div class="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4 sm:gap-x-10">
${stats.map((stat, index) => heroStat(stat, index, stats.length === 1)).join('\n')}
          </div>`
    : ''
}
        </div>
      </header>
      ${links.length ? `<div class="mt-5">${actions(links)}</div>` : ''}`

const tocEntry = (item) => {
  const hint = item.hint
    ? `
                <span class="mt-0.5 block text-[13px] leading-[1.5] text-slate-500 dark:text-slate-400">${escapeHtml(item.hint)}</span>`
    : ''
  const referenceClass = item.hint
    ? 'font-display text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400'
    : ''
  const indent = item.depth === 1 ? 'pl-6' : 'pl-3'
  return `              <li><a class="study-toc-link -ml-px block border-l border-transparent py-1.5 ${indent} text-[13px] leading-5 text-slate-600 transition hover:border-brand-500 hover:text-brand-700 dark:text-slate-400 dark:hover:border-brand-400 dark:hover:text-brand-300 ${focusRing}" href="#${escapeAttribute(item.id)}">
                <span class="block ${referenceClass}">${escapeHtml(item.label)}</span>${hint}
              </a></li>`
}

const aside = ({ label, items, footer = '' }) => {
  const headingId = `indice-${slugify(label)}`
  return `<aside class="hidden lg:block">
        <div class="sticky top-6">
          <p id="${headingId}" class="text-xs font-semibold text-slate-500 dark:text-slate-400">${escapeHtml(label)}</p>
          <nav aria-labelledby="${headingId}" data-study-toc class="study-aside-scroll mt-3 max-h-[calc(100vh-9rem)] overflow-y-auto overscroll-contain pr-2">
            <ul class="space-y-0.5 border-l border-slate-200 dark:border-slate-800">
${items.map(tocEntry).join('\n')}
            </ul>
          </nav>
          ${footer}
        </div>
      </aside>`
}

const pager = (items, current, base) => {
  const index = items.findIndex((item) => item.route === current)
  if (index === -1) return ''
  const previous = items[index - 1]
  const next = items[index + 1]
  if (!previous && !next) return ''
  const cell = (item, direction) => {
    if (!item) return '        <div></div>'
    const forward = direction === 'next'
    return `        <a class="group flex min-w-0 items-center gap-3 rounded border border-slate-200 bg-white px-4 py-3 transition hover:border-brand-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-700 ${forward ? 'sm:flex-row-reverse sm:text-right' : ''} ${focusRing}" href="${escapeAttribute(item.route)}" rel="${forward ? 'next' : 'prev'}">
          <span class="shrink-0 text-slate-400 transition group-hover:text-brand-600 dark:text-slate-500 dark:group-hover:text-brand-300">${forward ? chevronRight() : chevronLeft()}</span>
          <span class="min-w-0">
            <span class="block text-xs text-slate-500 dark:text-slate-400">${forward ? 'Siguiente' : 'Anterior'}</span>
            <span class="block truncate font-display text-sm font-semibold text-ink group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-300">${escapeHtml(item.label)}</span>
          </span>
        </a>`
  }
  return `      <nav aria-label="Páginas de ${escapeHtml(base)}" class="mt-12 grid gap-3 border-t border-slate-200 pt-6 dark:border-slate-800 sm:grid-cols-2">
${cell(previous, 'prev')}
${cell(next, 'next')}
      </nav>`
}

// --- data helpers --------------------------------------------------------

const pdfUrl = (page) => {
  const url = rulesUrl(page)
  return url ? `/${url}` : null
}

const ruleChapter = (reference) => {
  const match = reference.match(/^(\d{1,2})\s*[:.]/)
  return match ? Number(match[1]) : null
}

// Which rule chapters a question cites, read from the same chips the cards
// render: "8:10a" and "4.11" both name a chapter, while an official annotation
// ("Clarification 3", "comments") names none. Every question counts every
// chapter it cites, not only the first one.
const questionChapters = (question) => {
  const chapters = new Set()
  for (const chip of chips(question)) {
    for (const match of String(chip.raw).matchAll(/(\d{1,2})\s*[:.]\s*\d/g)) chapters.add(Number(match[1]))
  }
  return chapters
}

// One map feeds both directions of internal linking: the topics related to a
// topic, and the topics that cite a rule. Built once per page set so the two
// directions can never disagree.
const topicChapterMap = (data) => {
  const map = new Map(data.topics.map((topic) => [topic.id, new Set()]))
  for (const question of data.questions) {
    const chapters = map.get(question.topic)
    if (!chapters) continue
    for (const chapter of questionChapters(question)) chapters.add(chapter)
  }
  return map
}

// Topics whose questions cite rules this topic also cites. Ranked by how many
// chapters they share, then by catalogue size, so the strongest neighbours come
// first and a page never shows an arbitrary list.
const relatedTopicEntries = ({ chapters, topicEntries, counts, topic, limit = 4 }) => {
  const mine = chapters.get(topic.id)
  if (!mine || mine.size === 0) return []
  const sharedCount = (entry) => [...(chapters.get(entry.topic.id) || [])].filter((chapter) => mine.has(chapter)).length
  return topicEntries
    .filter((entry) => entry.topic.id !== topic.id)
    .map((entry) => ({ entry, shared: sharedCount(entry) }))
    .filter((candidate) => candidate.shared > 0)
    .sort(
      (left, right) =>
        right.shared - left.shared ||
        (counts[right.entry.topic.id] || 0) - (counts[left.entry.topic.id] || 0) ||
        String(left.entry.topic.id).localeCompare(String(right.entry.topic.id)),
    )
    .slice(0, limit)
    .map((candidate) => candidate.entry)
}

// Every topic whose questions cite a chapter, biggest first. The rule page used
// to link only the topic that shares its number, which left the other citing
// topics reachable only through the hub.
const citingTopicEntries = ({ chapters, topicEntries, counts, chapter }) =>
  topicEntries
    .filter((entry) => chapters.get(entry.topic.id)?.has(chapter))
    .sort(
      (left, right) =>
        (counts[right.topic.id] || 0) - (counts[left.topic.id] || 0) ||
        String(left.topic.id).localeCompare(String(right.topic.id)),
    )

// Keys for the same clarification appear twice in the extracted dataset
// ("4A" and "4.A"), and several lettered sub-sections repeat text that the
// parent entry already contains. Both would print the same rule twice on one
// page, so the list keeps the first key and only the entries whose text is not
// already inside a longer one.
const clarificationId = (key) => slugify(key.replace(/\./g, ''))

const keyParts = (key) => key.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part.toLowerCase()))

const compareKeys = (left, right) => {
  const a = keyParts(left)
  const b = keyParts(right)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if (a[index] === undefined) return -1
    if (b[index] === undefined) return 1
    if (a[index] === b[index]) continue
    if (typeof a[index] !== typeof b[index]) return typeof a[index] === 'number' ? -1 : 1
    return a[index] < b[index] ? -1 : 1
  }
  return 0
}

export const clarificationEntries = (rules) => {
  const unique = new Map()
  Object.entries(rules.aclaraciones).forEach(([key, block]) => {
    const id = clarificationId(key)
    if (unique.has(id)) return
    unique.set(id, {
      key,
      id,
      block,
      // "a. existen influencias…" and "1. el equipo…" continue a parent entry;
      // "A. DIRECTRICES…" and "1. OMITIR…" are headings of their own.
      fragment: /^[A-Za-z0-9]+\.\s+[a-záéíóúñ]/.test(block.title.trim()),
    })
  })

  const all = [...unique.values()]
  return all
    .filter(
      (entry) =>
        !all.some(
          (other) =>
            other !== entry &&
            other.block.text.length > entry.block.text.length &&
            other.block.text.includes(entry.block.text),
        ),
    )
    .sort((a, b) => compareKeys(a.key, b.key))
}

const clarificationAnchor = (reference, rules) => {
  const match = reference.match(/(?:clarification|aclaraci[oó]n)\s*(?:no\.?\s*)?(\d{1,2}[A-Za-z0-9.]*)/i)
  if (!match) return null
  const wanted = match[1].replace(/\./g, '').toLowerCase()
  const key = Object.keys(rules.aclaraciones).find(
    (candidate) => candidate.replace(/\./g, '').toLowerCase() === wanted,
  )
  if (!key) return null

  const entries = clarificationEntries(rules)
  const block = rules.aclaraciones[key]
  const owner =
    entries.find((entry) => entry.id === clarificationId(key)) ||
    entries.find((entry) => entry.block.text.includes(block.text))
  return owner ? `aclaracion-${owner.id}` : null
}

const referenceLink = (reference, rules) => {
  const chapter = ruleChapter(reference)
  if (chapter !== null) return `/reglas/${chapter}/`
  const anchor = clarificationAnchor(reference, rules)
  return anchor ? `/aclaraciones/#${anchor}` : null
}

// The paragraph text repeats its own reference ("12:1 Se concede…"). The
// reference moves to the margin, so the body starts at the sentence. Both
// strings are the original text, only their position changes.
const splitReference = (key, text) => {
  if (!text.startsWith(key)) return { reference: key, body: text }
  return { reference: key, body: text.slice(key.length).trimStart() }
}

// Official text is dense with cross references ("ver reglas 4:2-3, 5:5, 6:7b").
// Matching only against the paragraph keys the rules dataset actually ships
// keeps scores and clock times (20:19, 59:26) from becoming links by mistake.
const referencePattern = /\b(\d{1,2}):(\d{1,2})([A-Za-z])?(?:-(\d{1,2}[A-Za-z]?|[A-Za-z]))?\b/g

const linkifyReferences = (text, rules, linkClass = `${inlineLinkClass} ${focusRing}`) => {
  referencePattern.lastIndex = 0
  let output = ''
  let last = 0
  let match

  while ((match = referencePattern.exec(text)) !== null) {
    const [raw, chapter, number] = match
    const key = `${Number(chapter)}:${number}`
    if (!rules.paragraphs[key]) continue
    output += escapeHtml(text.slice(last, match.index))
    output += `<a class="${linkClass}" href="/reglas/${Number(chapter)}/#${slugify(key)}">${escapeHtml(raw)}</a>`
    last = match.index + raw.length
  }

  if (!output) return escapeHtml(text)
  return output + escapeHtml(text.slice(last))
}

// One source link per block, short enough not to read as a sentence between two
// clauses. The full meaning ("PDF, nueva pestaña") moves to the accessible name,
// and the icon tells sighted readers what the label cannot.
const pageLink = (page, className = mutedText) =>
  page
    ? `\n          <a class="inline-flex min-h-6 items-center gap-1 rounded underline decoration-slate-300 decoration-1 underline-offset-4 transition hover:text-brand-700 hover:decoration-brand-400 dark:decoration-slate-600 dark:hover:text-brand-300 ${className} ${focusRing}" href="${escapeAttribute(pdfUrl(page))}" target="_blank" rel="noopener" aria-label="Página ${escapeHtml(String(page))} de las Reglas de Juego (PDF, se abre en una pestaña nueva)">Página ${escapeHtml(String(page))}${externalIcon()}</a>`
    : ''

// Official paragraphs often inline an enumeration ("…cuando: a. …; b. …"). Read
// as one block it is a wall of text; split into a lettered list it becomes
// scannable. No word is added, removed or reordered: the intro keeps its colon,
// the items keep their markers and semicolons.
const enumerationMarkers = (text) => {
  const markers = []
  const pattern = /([a-h])\.\s+/g
  let match
  while ((match = pattern.exec(text)) !== null) {
    const before = match.index === 0 ? ' ' : text[match.index - 1]
    if (!/[\s;:(]/.test(before)) continue
    markers.push({ letter: match[1], start: match.index, body: match.index + match[0].length })
  }
  return markers
}

// Eighteen of the forty official clarifications inline their points as a bullet
// run ("…: • reducir…; • evitar…"), which reads as one wall of text. Split at
// the bullets into a real list, and cut each item at its own terminator so the
// prose that follows a list ("El juego pasivo suele ocurrir…") stays a
// paragraph instead of riding inside the last item. Semicolons inside
// parentheses ("cinco contra seis; cuatro contra seis") do not end an item.
// No word is added, removed or reordered.
const bulletItemEnd = (text) => {
  let depth = 0
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char === '(') depth += 1
    else if (char === ')') depth = Math.max(0, depth - 1)
    else if (depth === 0 && (char === ';' || char === '.')) return index + 1
  }
  return text.length
}

const splitBullets = (text) => {
  const [intro, ...parts] = text.split(/\s*•\s*/)
  const blocks = []
  const start = intro.trim()
  if (start) blocks.push({ type: 'p', text: start })

  let items = []
  const flush = () => {
    if (!items.length) return
    blocks.push({ type: 'list', items })
    items = []
  }

  parts.forEach((part) => {
    const end = bulletItemEnd(part)
    const item = part.slice(0, end).trim()
    const rest = part.slice(end).trim()
    if (item) items.push({ marker: '•', text: item })
    if (rest) {
      flush()
      blocks.push({ type: 'p', text: rest })
    }
  })
  flush()
  return blocks
}

// The official clarifications concatenate their own sub-headings into the body
// ("A. DIRECTRICES GENERALES CONCEPTO GENERAL SOBRE EL JUEGO Con las reglas…").
// A heading is either a title the dataset ships as its own entry, a marker plus
// an all-caps run ("B2. UN JUGADOR RETRASA…"), or a bare all-caps run. They
// print as an h3 so the paragraph starts at the sentence; no word changes.
const headingShape = (title) =>
  /^[A-Z0-9][.)]\s+[A-ZÁÉÍÓÚÑÜ]/.test(title) ||
  /^(?:[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ0-9:()\-.,]*\s+){2,}/.test(title)

// Two titles in the dataset stop mid-phrase ("…CONDUCTA ANTIDEPORTIVA EN LA"),
// because the PDF extraction cut the line. When that happens the inline match,
// which keeps the whole caps run, is the better heading.
const truncatedHeading = /\b(?:DE|DEL|LA|EL|LOS|LAS|EN|POR|PARA|CON|Y|O|AL|A|SOBRE)$/

const inlineApartado =
  /(?:^|\s)((?:[A-Z]\d{0,2}|[0-9]{1,2})\.)\s+((?:[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ0-9:()\-.,]*)(?:\s+[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ0-9:()\-.,]*)+)(?=\s+(?:[A-ZÁÉÍÓÚÑÜ][a-záéíóúñ]|[0-9]{1,2}\.)|\s*$)/g

const headingCache = new WeakMap()

const sectionHeadings = (rules) => {
  const cached = headingCache.get(rules)
  if (cached) return cached
  const list = [
    ...new Set(
      Object.values(rules.aclaraciones || {})
        .map((block) => block.title.trim())
        .filter(headingShape),
    ),
  ].sort((left, right) => right.length - left.length)
  headingCache.set(rules, list)
  return list
}

const findKnownHeading = (text, known, from) => {
  let best = null
  for (const title of known) {
    let at = text.indexOf(title, from)
    while (at !== -1) {
      const before = at === 0 ? ' ' : text[at - 1]
      const after = text[at + title.length]
      if (/[\s.;:)°]/.test(before) && (after === undefined || /\s/.test(after))) {
        if (!best || at < best.index) best = { index: at, text: title }
        break
      }
      at = text.indexOf(title, at + 1)
    }
  }
  return best
}

const takeHeading = (text, known) => {
  const trimmed = text.trim()
  const title = known.find(
    (candidate) =>
      trimmed.startsWith(candidate) &&
      (trimmed.length === candidate.length || /\s/.test(trimmed[candidate.length])),
  )
  if (title) return { text: title, rest: trimmed.slice(title.length).trimStart() }

  const caps = trimmed.match(
    /^((?:[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ0-9:()\-.,]*)(?:\s+(?:[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ0-9:()\-.,]*)){1,})(?=\s+(?:[A-ZÁÉÍÓÚÑÜ][a-záéíóúñ]|[0-9]{1,2}\.)|\s*$)/,
  )
  if (!caps) return null
  return { text: caps[1].replace(/\s+/g, ' '), rest: trimmed.slice(caps[1].length).trimStart() }
}

const hoistHeadings = (blocks, known) =>
  blocks.flatMap((block) => {
    if (block.type !== 'p') return [block]
    const out = []
    let rest = block.text.trim()
    let heading = null
    while ((heading = takeHeading(rest, known))) {
      out.push({ type: 'heading', text: heading.text })
      rest = heading.rest
    }
    if (rest) out.push({ type: 'p', text: rest })
    return out
  })

// The official text puts a whole section on one line: prose, then "B2. UN
// JUGADOR RETRASA LA EJECUCIÓN DE UN SAQUE Ejemplos:". Cutting at the marker
// restores the PDF's division into paragraphs, points and apartados without
// touching a word. A known title wins a tie unless it is one of the truncated
// ones, where the inline run is complete.
const splitApartados = (text, known) => {
  const parts = []
  let cursor = 0
  while (cursor < text.length) {
    const knownHit = findKnownHeading(text, known, cursor)
    inlineApartado.lastIndex = cursor
    const match = inlineApartado.exec(text)
    const inlineHit = match
      ? {
        index: match.index + (match[0].length - match[0].trimStart().length),
        text: `${match[1]} ${match[2]}`.replace(/\s+/g, ' '),
      }
      : null

    let hit = null
    if (knownHit && inlineHit) {
      if (knownHit.index < inlineHit.index) hit = knownHit
      else if (inlineHit.index < knownHit.index) hit = inlineHit
      else hit = truncatedHeading.test(knownHit.text) ? inlineHit : knownHit
    } else {
      hit = knownHit || inlineHit
    }
    if (!hit) break
    if (hit.index > cursor) parts.push({ type: 'text', text: text.slice(cursor, hit.index) })
    parts.push({ type: 'heading', text: hit.text })
    cursor = hit.index + hit.text.length
  }
  if (cursor < text.length) parts.push({ type: 'text', text: text.slice(cursor) })
  return parts
}

const headingLevel = (text, seenLevelOne) => {
  if (/^[A-Z]\d/.test(text)) return 2
  if (/^[A-Z]\./.test(text)) return 1
  if (/^[0-9]{1,2}\./.test(text)) return 2
  return seenLevelOne ? 2 : 1
}

const splitEnumeration = (text, known = []) => {
  let levelOne = false
  const blocks = []
  const pushHeading = (heading) => {
    const level = headingLevel(heading.text, levelOne)
    if (level === 1) levelOne = true
    blocks.push({ type: 'heading', text: heading.text, level })
  }

  for (const part of splitApartados(text, known)) {
    if (part.type === 'heading') {
      pushHeading(part)
      continue
    }
    for (const block of hoistHeadings(parseStatement(part.text), known)) {
      if (block.type === 'heading') pushHeading(block)
      else blocks.push(block)
    }
  }
  return blocks
}

const parseStatement = (text) => {
  const bulletParts = text.split(/\s*•\s*/)
  if (bulletParts.length >= 3) return splitBullets(text)

  const markers = enumerationMarkers(text)
  const runs = []
  let index = 0

  while (index < markers.length) {
    if (markers[index].letter !== 'a') {
      index += 1
      continue
    }
    const run = [markers[index]]
    let next = index + 1
    while (next < markers.length) {
      const expected = String.fromCharCode(run[run.length - 1].letter.charCodeAt(0) + 1)
      if (markers[next].letter !== expected) break
      run.push(markers[next])
      next += 1
    }
    if (run.length < 2) {
      index += 1
      continue
    }
    runs.push({ start: run[0].start, end: next < markers.length ? markers[next].start : text.length, run })
    index = next
  }

  if (!runs.length) return [{ type: 'p', text }]

  const blocks = []
  let cursor = 0
  for (const { start, end, run } of runs) {
    const intro = text.slice(cursor, start).trimEnd()
    if (intro) blocks.push({ type: 'p', text: intro })
    blocks.push({
      type: 'list',
      items: run.map((marker, position) => ({
        marker: `${marker.letter}.`,
        text: text
          .slice(marker.body, position + 1 < run.length ? run[position + 1].start : end)
          .trim(),
      })),
    })
    cursor = end
  }
  const tail = text.slice(cursor).trim()
  if (tail) blocks.push({ type: 'p', text: tail })
  return blocks
}

const renderStatement = (text, rules) =>
  splitEnumeration(text, sectionHeadings(rules))
    .map((block, position) => {
      const spacing = position === 0 ? '' : ' mt-4'
      if (block.type === 'heading') {
        const indent = block.level === 2 ? ' pl-4' : ''
        return `<h3 class="font-display text-[13px] font-semibold leading-6 tracking-wide text-slate-500 dark:text-slate-400${position === 0 ? '' : ' mt-5'}${indent}">${escapeHtml(block.text)}</h3>`
      }
      if (block.type === 'p') {
        return `<p class="${bodyText.replace('max-w-[62ch] ', 'max-w-[70ch] ')}${spacing}">${linkifyReferences(block.text, rules)}</p>`
      }
      const items = block.items
        .map(
          (item) => `                <li class="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 sm:grid-cols-[1.5rem_minmax(0,1fr)]">
                  <span class="font-display text-xs font-semibold tabular-nums leading-7 text-slate-500 dark:text-slate-400">${escapeHtml(item.marker)}</span>
                  <span class="study-prose text-pretty text-[15px] leading-7 text-slate-700 dark:text-slate-300 sm:text-base sm:leading-7">${linkifyReferences(item.text, rules)}</span>
                </li>`,
        )
        .join('\n')
      return `              <ul class="mt-4 max-w-[70ch] space-y-2.5 border-l border-slate-200 pl-3 dark:border-slate-800 sm:pl-4">
${items}
              </ul>`
    })
    .join('\n')

// Jump indexes reuse the quiz screen's pill grammar (tap-sized, tabular,
// neutral until hovered) so navigating a long study page feels like the test.
const indexPill = (href, label) => `<li><a class="inline-flex h-9 min-w-[36px] items-center justify-center rounded bg-slate-100 px-2 text-xs font-bold tabular-nums text-slate-600 transition hover:bg-brand-100 hover:text-brand-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-brand-900/40 dark:hover:text-brand-200 ${focusRing}" href="${escapeAttribute(href)}">${escapeHtml(label)}</a></li>`

const questionIndex = (questions) => `<details class="group mt-4 rounded-md border border-slate-200 bg-white px-4 py-3 shadow-card dark:border-slate-800">
          <summary class="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded text-sm font-semibold text-slate-700 dark:text-slate-200 ${focusRing} [&::-webkit-details-marker]:hidden">
            <span>Índice de preguntas</span>
            <span class="text-slate-400 transition group-open:rotate-90 dark:text-slate-500">${chevronRight()}</span>
          </summary>
          <ol class="mt-3 flex max-w-2xl flex-wrap gap-1.5">
${questions
    .map((question) => `            ${indexPill(`#pregunta-${slugify(question.id)}`, question.id)}`)
    .join('\n')}
          </ol>
        </details>`

const searchPanel = ({ id, label, hint, index, placeholder, filter = '' }) => `      <section data-search data-index="${escapeAttribute(index)}" data-filter="${escapeAttribute(filter)}" hidden class="mt-8 rounded-md border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 sm:p-5">
        <label for="${escapeAttribute(id)}" class="block font-display text-sm font-semibold leading-6 text-ink dark:text-slate-100">${escapeHtml(label)}</label>
        <p id="${escapeAttribute(id)}-hint" class="mt-1 text-[13px] leading-6 text-slate-500 dark:text-slate-400">${escapeHtml(hint)}</p>
        <div class="relative mt-3">
          <input id="${escapeAttribute(id)}" type="search" autocomplete="off" spellcheck="false" placeholder="${escapeAttribute(placeholder)}" aria-describedby="${escapeAttribute(id)}-hint" class="search-input w-full min-h-11 rounded border border-slate-300 bg-white px-3 pr-12 text-sm text-slate-800 transition placeholder:text-slate-500 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400">
          <button type="button" data-search-clear aria-label="Borrar búsqueda" hidden class="group absolute right-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 dark:text-slate-500 dark:focus-visible:outline-brand-300">
            <span class="grid h-8 w-8 place-items-center rounded-full transition-colors group-hover:bg-slate-100 group-hover:text-slate-600 group-focus-visible:bg-slate-100 dark:group-hover:bg-slate-800 dark:group-hover:text-slate-200 dark:group-focus-visible:bg-slate-800">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false" class="h-3.5 w-3.5"><path d="M6 6l12 12M18 6 6 18"/></svg>
            </span>
          </button>
        </div>
        <p data-search-status role="status" aria-live="polite" class="mt-3 text-[13px] leading-6 text-slate-500 dark:text-slate-400"></p>
        <ul data-search-results class="mt-1 space-y-1"></ul>
      </section>`

const backToTop = `<p class="mt-8">
          <a class="inline-flex min-h-11 items-center gap-2 rounded text-[13px] text-slate-500 transition hover:text-brand-700 dark:text-slate-400 dark:hover:text-brand-300 ${focusRing}" href="#main">${chevronLeft('h-3.5 w-3.5 rotate-90')} Volver arriba</a>
        </p>`

const mobileIndex = ({ label, items }) => {
  const entry = (item) => {
    const body = item.hint
      ? `<span class="block font-display text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">${escapeHtml(item.label)}</span>
              <span class="mt-0.5 block text-[13px] leading-[1.5] text-slate-600 dark:text-slate-400">${escapeHtml(item.hint)}</span>`
      : escapeHtml(item.label)
    const indent = item.depth === 1 ? 'pl-6' : 'pl-3'
    return `            <li><a class="study-toc-link -ml-px block border-l border-transparent py-1.5 ${indent} text-[13px] leading-5 text-slate-600 transition hover:border-brand-500 hover:text-brand-700 dark:text-slate-400 dark:hover:border-brand-400 dark:hover:text-brand-300 ${focusRing}" href="#${escapeAttribute(item.id)}">${body}</a></li>`
  }

  return `<details class="group mb-8 rounded-md border border-slate-200 bg-white px-4 py-3 shadow-card dark:border-slate-800 lg:hidden">
          <summary class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded text-sm font-semibold text-slate-700 dark:text-slate-200 ${focusRing} [&::-webkit-details-marker]:hidden">
            ${escapeHtml(label)}
            <span class="text-slate-400 transition group-open:rotate-90 dark:text-slate-500">${chevronRight()}</span>
          </summary>
          <nav aria-label="${escapeAttribute(label)}" data-study-toc class="study-aside-scroll mt-3 max-h-[60vh] overflow-y-auto overscroll-contain">
            <ul class="space-y-0.5 border-l border-slate-200 dark:border-slate-800">
${items.map(entry).join('\n')}
            </ul>
          </nav>
        </details>`
}

// --- content blocks ------------------------------------------------------

// Study question card: same anatomy as the results review card (id badge,
// measure-limited question copy, boxed option rows, tinted answer line) so a
// student who knows the app's review reads these pages with zero new grammar.
const questionItem = (question, rules) => {
  const correct = new Set(question.answer)
  const options = question.options
    .map((option) => {
      const isCorrect = correct.has(option.letter)
      const row = isCorrect ? 'bg-emerald-50/70 dark:bg-emerald-950/30' : ''
      const letter = isCorrect
        ? 'text-emerald-700 dark:text-emerald-300'
        : 'text-slate-500 dark:text-slate-400'
      const text = isCorrect
        ? 'font-medium text-slate-800 dark:text-emerald-50'
        : 'text-slate-600 dark:text-slate-300'
      return `                <li class="flex items-baseline gap-3 rounded px-2 -mx-2 py-2 ${row}">
                  <span class="w-4 shrink-0 font-display text-xs font-semibold ${letter}">${option.letter}</span>
                  <span class="question-option flex-1 ${text}">${escapeHtml(option.text)}</span>
                  ${isCorrect ? `<span class="mt-1.5 shrink-0 self-start text-emerald-600 dark:text-emerald-300">${checkIcon('h-4 w-4')}</span>` : ''}
                </li>`
    })
    .join('\n')

  const referenceClass =
    'font-display underline decoration-slate-300 decoration-1 underline-offset-2 transition hover:text-brand-700 hover:decoration-brand-400 dark:decoration-slate-600 dark:hover:text-brand-300'
  const referenceItems = chips(question).map((chip) => {
    const href = referenceLink(chip.raw, rules) || pdfUrl(chip.page)
    const label = escapeHtml(chip.label.replace(/^Regla\s+/, ''))
    if (!href) return `<span>${label}</span>`
    const external = href.startsWith('/documents/')
    return `<a class="${referenceClass} ${focusRing}" href="${escapeAttribute(href)}" aria-label="${escapeAttribute(chip.label)}"${external ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`
  })
  const references = referenceItems.join(', ')

  return `          <li id="pregunta-${slugify(question.id)}">
            <article class="rounded-md border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 sm:p-5">
              <div class="md:grid md:grid-cols-[minmax(0,1fr)_12rem] md:items-start md:gap-x-8 lg:grid-cols-[minmax(0,1fr)_15rem]">
                <div class="min-w-0">
                  <span class="font-display text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">${escapeHtml(question.id)}</span>
                  <h3 class="question-prompt mt-1.5 max-w-[62ch] font-medium text-ink dark:text-slate-100">${escapeHtml(question.text)}</h3>
                  <ol class="mt-3 max-w-[68ch] divide-y divide-slate-100 dark:divide-slate-800">
${options}
                  </ol>
                </div>
                <aside class="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800 md:mt-0 md:border-t-0 md:pt-0">
                  <dl class="flex flex-wrap items-baseline gap-x-5 gap-y-2 md:flex-col md:items-start md:gap-y-4">
                    <div>
                      <dt class="text-xs text-slate-500 dark:text-slate-400">Respuesta correcta</dt>
                      <dd class="mt-1 font-display text-2xl font-bold leading-none text-emerald-700 dark:text-emerald-300">${escapeHtml(question.answer.join(', '))}</dd>
                    </div>
                    <div class="min-w-0">
                      <dt class="text-xs text-slate-500 dark:text-slate-400">Reglas</dt>
                      <dd class="mt-1 min-w-0 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">${references}</dd>
                    </div>
                  </dl>
                </aside>
              </div>
            </article>
          </li>`
}

const ruleParagraph = (key, block, rules) => {
  const { reference, body } = splitReference(key, block.text)
  const id = slugify(key)
  return `          <article id="${id}" class="rounded-md border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 sm:p-5">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 class="font-display text-sm font-semibold tabular-nums leading-7">
                <a class="inline-flex min-h-6 items-center rounded font-display text-sm font-semibold tabular-nums text-brand-700 transition hover:text-brand-600 hover:underline hover:underline-offset-2 dark:text-brand-300 dark:hover:text-brand-200 ${focusRing}" href="#${id}" aria-label="Párrafo ${escapeAttribute(reference)}">${escapeHtml(reference)}</a>
              </h2>
              ${pageLink(block.page)}
            </div>
            <div class="mt-3 min-w-0">
${renderStatement(body, rules)}
            </div>
          </article>`
}

const guideline = (block, rules) => `          <article class="rounded-md border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 sm:p-5">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 class="max-w-[62ch] text-pretty font-display text-sm font-semibold leading-6 text-ink dark:text-slate-100">${escapeHtml(block.title)}</h3>
              ${pageLink(block.page)}
            </div>
            <div class="mt-3">${renderStatement(block.text, rules)}</div>
          </article>`

const clarification = (entry, rules) => {
  const { id, block, fragment } = entry
  const body = block.text.startsWith(block.title) ? block.text.slice(block.title.length).trimStart() : block.text
  const heading = fragment
    ? ''
    : `<h2 id="aclaracion-${id}" class="flex flex-wrap items-baseline gap-x-2 max-w-[62ch] font-display text-sm font-semibold leading-6 text-ink dark:text-slate-100">
        <span class="font-display text-sm font-semibold tabular-nums text-brand-700 dark:text-brand-300">${escapeHtml(entry.key)}</span>
        ${escapeHtml(block.title)}
      </h2>`
  // The source link rides with the heading, not after the prose: same placement
  // as a rule paragraph, so the official text is the last thing the article says.
  const header =
    heading || block.page
      ? `<div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">${heading}${pageLink(block.page)}</div>`
      : ''
  return `          <article class="rounded-md border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 sm:p-5">
            ${header}
            <div class="${header ? 'mt-3' : ''}">${renderStatement(body, rules)}</div>
          </article>`
}

// Hub listing reads like an index sheet: one shared surface divided by
// hairlines, a display ordinal, the title and its count, and a quiet chevron.
const hubChip = ({ href, ordinal, label, meta }) => `        <li class="bg-white dark:bg-slate-900">
          <a class="hub-row group flex h-full w-full items-center gap-4 px-4 py-4 text-left transition-colors hover:bg-brand-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:hover:bg-brand-950/20 dark:focus-visible:ring-brand-300" href="${escapeAttribute(href)}">
            <span class="w-7 shrink-0 font-display text-lg font-semibold tabular-nums tracking-tight text-brand-700/70 transition-colors group-hover:text-brand-700 dark:text-brand-300/70 dark:group-hover:text-brand-300">${escapeHtml(ordinal)}</span>
            <span class="min-w-0 flex-1">
              <span class="block text-[15px] font-semibold leading-snug text-ink dark:text-slate-100">${escapeHtml(label)}</span>
              <span class="mt-1 block text-xs text-slate-500 dark:text-slate-400">${escapeHtml(meta)}</span>
            </span>
            <span class="shrink-0 text-slate-300 transition duration-200 group-hover:translate-x-0.5 group-hover:text-brand-600 dark:text-slate-600 dark:group-hover:text-brand-300">${chevronRight()}</span>
          </a>
        </li>`

// A secondary index of topic links that reuses the hub's rows, so a topic page
// and a rule page read like the rest of the section instead of inventing a new
// list style for their cross links.
const topicLinksSection = ({ id, title, intro, entries }) => `      <section class="mt-10" aria-labelledby="${escapeAttribute(id)}">
        <h2 id="${escapeAttribute(id)}" class="${sectionTitle}">${escapeHtml(title)}</h2>
        <p class="mt-2 ${mutedText}">${escapeHtml(intro)}</p>
        <ul class="mt-4 grid overflow-hidden rounded-md border border-slate-200/80 bg-slate-200/70 shadow-card dark:border-slate-800 dark:bg-slate-800 sm:grid-cols-2 sm:gap-px">
${entries
    .map((entry) => hubChip({ href: entry.route, ordinal: entry.topic.id, label: entry.label, meta: entry.meta }))
    .join('\n')}
        </ul>
      </section>`

// --- section search ------------------------------------------------------

// One key for both sides of the comparison: built into the haystack at build
// time, rebuilt in the browser from what the reader types.
export const searchKey = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

const searchEntry = ({ href, chip, label = '', title = '', text, excerpt }) => ({
  href,
  chip,
  label,
  title,
  text: searchKey(text),
  excerpt: clip(String(excerpt).replace(/\s+/g, ' ').trim(), 150),
})

const paragraphSearchIndex = (rules) =>
  Object.entries(rules.paragraphs).map(([key, block]) => {
    const chapter = Number(key.split(':')[0])
    const { body } = splitReference(key, block.text)
    return searchEntry({
      href: `/reglas/${chapter}/#${slugify(key)}`,
      chip: `Regla ${chapter}`,
      label: key,
      text: `${key} ${body}`,
      excerpt: body,
    })
  })

// A clarification is indexed once per heading, not per fragment: the fragments
// have no anchor of their own, so their text joins the heading they sit under.
const clarificationSearchIndex = (rules) => {
  const groups = []
  for (const entry of clarificationEntries(rules)) {
    if (!entry.fragment) groups.push({ entry, parts: [entry.block.text] })
    else if (groups.length) groups[groups.length - 1].parts.push(entry.block.text)
  }
  const known = sectionHeadings(rules)
  return groups.map(({ entry, parts }) => {
    const { reference, title } = indexTitle(entry.block.title)
    const { body } = splitReference(entry.block.title, entry.block.text)
    let prose = body
    let heading = null
    while ((heading = takeHeading(prose, known))) prose = heading.rest
    return searchEntry({
      href: `/aclaraciones/#aclaracion-${entry.id}`,
      chip: `Aclaración ${entry.id.replace(/[a-z].*$/, '')}`,
      label: reference,
      title,
      text: parts.join(' '),
      excerpt: prose || body,
    })
  })
}

const questionSearchIndex = (data) => {
  const topics = new Map(data.topics.map((topic) => [topic.id, topic]))
  return data.questions.map((question) => {
    const topic = topics.get(question.topic)
    const route = topic ? slugify(`${topic.id} ${topic.label}`) : `tema-${question.topic}`
    const options = (question.options || []).map((option) => option.text)
    return searchEntry({
      href: `/temas/preguntas/${route}/#pregunta-${slugify(question.id)}`,
      chip: topic ? topic.label : `Tema ${question.topic}`,
      label: question.id,
      text: [question.id, question.text, ...options].join(' '),
      excerpt: question.text,
    })
  })
}

export const buildSearchIndex = ({ data, rules }) => ({
  reglas: paragraphSearchIndex(rules),
  aclaraciones: clarificationSearchIndex(rules),
  preguntas: questionSearchIndex(data),
})

// --- layout --------------------------------------------------------------

const jsonLdScript = (data) =>
  `  <script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`

const breadcrumbData = (site, items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: item.label,
    item: new URL(item.href, site).href,
  })),
})

// Every page on the site is written by the same person and published by the
// project itself. Google reads the author, the publisher logo and the dates to
// treat the page as an article; without them the schema stays decorative.
const AUTHOR = {
  '@type': 'Person',
  name: 'Santi Martínez',
  url: 'https://smartinezdev.com',
}

// The icon lives in `assets/`, which the build copies verbatim, so the schema
// URL never depends on a fingerprint and stays valid across deploys.
const LOGO_PATH = '/assets/icons/non-official-ihf-rule-test-icon.png'

const websiteRef = (home) => ({ '@type': 'WebSite', name: SITE_NAME, url: home })

const publisherData = (site, home) => ({
  '@type': 'Organization',
  name: SITE_NAME,
  url: home,
  logo: { '@type': 'ImageObject', url: new URL(LOGO_PATH, site).href },
})

// datePublished is the day the dataset behind the page was published. The
// git-derived date moves when the page bytes move, and a commit older than the
// dataset (shallow clone, tarball) must never date the page before it existed.
const articleData = ({ site, home, shell, canonical, headline, description, published, modified, about }) => ({
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline,
  description,
  url: canonical,
  mainEntityOfPage: canonical,
  image: shell.ogImage,
  datePublished: published,
  dateModified: modified >= published ? modified : published,
  author: AUTHOR,
  publisher: publisherData(site, home),
  inLanguage: 'es',
  isPartOf: websiteRef(home),
  ...(about ? { about } : {}),
})

// The two section hubs list every child page they link to. Search engines read
// the ItemList as the hub's table of contents instead of guessing it from the
// links.
const collectionPageData = ({ site, home, canonical, name, description, items }) => ({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name,
  description,
  url: canonical,
  inLanguage: 'es',
  isPartOf: websiteRef(home),
  mainEntity: {
    '@type': 'ItemList',
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: new URL(item.route, site).href,
    })),
  },
})

const layout = ({ title, description, canonical, shell, jsonLd = [], scripts = [], robots = 'index, follow', body }) => `<!doctype html>
<html lang="es" class="study-page">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#ffffff">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeAttribute(description)}">
  <meta name="robots" content="${escapeAttribute(robots)}">
  <link rel="canonical" href="${escapeAttribute(canonical)}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${escapeAttribute(canonical)}">
  <meta property="og:site_name" content="${escapeAttribute(SITE_NAME)}">
  <meta property="og:title" content="${escapeAttribute(title)}">
  <meta property="og:description" content="${escapeAttribute(description)}">
  <meta property="og:image" content="${escapeAttribute(shell.ogImage)}">
  <meta property="og:locale" content="es_ES">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeAttribute(title)}">
  <meta name="twitter:description" content="${escapeAttribute(description)}">
  <meta name="twitter:image" content="${escapeAttribute(shell.ogImage)}">
${shell.head}
${jsonLd.map(jsonLdScript).join('\n')}
  <script>
${THEME_BOOTSTRAP}
  </script>
</head>
<body class="bg-slate-50 font-sans text-slate-800 antialiased">
  <div id="app" class="flex flex-col">
    <a href="#main" class="sr-only rounded bg-brand-700 px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50">Saltar al contenido</a>
${shell.header}
    <main id="main" class="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
${body}
    </main>
${shell.footer}
  </div>
  <script>
${SETTINGS_MODAL}
  </script>
  <script>
${HEADER_MENU}
  </script>
  <script>
${TOC_SPY}
  </script>
  <script>
${PDF_MODAL}
  </script>${scripts.map((script) => `\n  <script>\n${script}\n  </script>`).join('')}
</body>
</html>
`

// --- not found -----------------------------------------------------------

// The 404 is a dead end only if it wants to be: it shows the path that was
// requested, searches the catalogue, lists every topic and chapter, and ranks
// the nearest real URL. It still answers 404 and stays out of the index.

// Labels for the fixed pages; topic and rule pages already carry their own.
const NOT_FOUND_LABELS = {
  '/': 'Inicio',
  '/temas/': 'Temas y preguntas',
  '/reglas/': 'Reglas de Juego IHF',
  '/aclaraciones/': 'Aclaraciones a las Reglas',
  '/privacidad/': 'Privacidad',
  '/terminos/': 'Términos de uso',
  '/cookies/': 'Cookies y datos',
}

const notFoundRoutes = (pages) => [
  { path: '/', label: NOT_FOUND_LABELS['/'] },
  ...pages.map((page) => ({
    path: page.route,
    label: page.label
      ? page.route.startsWith('/temas/preguntas/')
        ? `Tema: ${page.label}`
        : page.label
      : NOT_FOUND_LABELS[page.route] || page.route,
  })),
]

// Reads the requested path, then ranks the real routes against it: character
// bigrams for the slug and a number check for the chapter. A rule number that
// does not exist falls back to its hub instead of suggesting a random chapter.
const NOT_FOUND_SCRIPT = `    (function () {
      var path = window.location.pathname;
      var where = document.getElementById('not-found-where');
      var target = document.getElementById('not-found-path');
      if (where && target) {
        target.textContent = path;
        where.hidden = false;
      }
      var data = document.getElementById('not-found-routes');
      var box = document.getElementById('not-found-suggestions');
      var list = box ? box.querySelector('[data-suggestion-list]') : null;
      if (!data || !box || !list) return;
      var routes = null;
      try {
        routes = JSON.parse(data.textContent);
      } catch (error) {
        return;
      }
      if (!routes || !routes.length) return;

      var fold = function (value) {
        return String(value)
          .normalize('NFD')
          .replace(/[\\u0300-\\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
          .trim();
      };
      var bigrams = function (value) {
        var clean = fold(value).replace(/ /g, '');
        var seen = {};
        for (var index = 0; index < clean.length - 1; index += 1) seen[clean.slice(index, index + 2)] = 1;
        return seen;
      };
      var dice = function (left, right) {
        var first = bigrams(left);
        var second = bigrams(right);
        var shared = 0;
        var total = 0;
        for (var key in first) {
          total += 1;
          if (second[key]) shared += 1;
        }
        for (var other in second) total += 1;
        return total === 0 ? 0 : (2 * shared) / total;
      };
      var numbers = function (value) {
        return fold(value).match(/\\d+/g) || [];
      };
      var trimmed = function (value) {
        return String(value).replace(/\\/+$/, '');
      };

      var hits = [];
      for (var index = 0; index < routes.length; index += 1) {
        var route = routes[index];
        var score = dice(path, route.path);
        var wanted = numbers(path);
        var offered = numbers(route.path);
        if (wanted.length && offered.length) {
          score += Number(wanted[0]) === Number(offered[0]) ? 0.35 : -0.5;
        }
        if (trimmed(path) === trimmed(route.path)) score += 1;
        if (score >= 0.45) hits.push({ route: route, score: score });
      }
      hits.sort(function (left, right) {
        return right.score - left.score;
      });
      hits = hits.slice(0, 3);

      if (!hits.length) {
        var hub = null;
        if (path.indexOf('/reglas/') === 0) hub = { path: '/reglas/', label: 'Las 18 reglas de juego' };
        else if (path.indexOf('/temas/') === 0) hub = { path: '/temas/', label: 'Los 19 temas del catálogo' };
        else if (path.indexOf('/aclaraciones/') === 0) hub = { path: '/aclaraciones/', label: 'Las aclaraciones oficiales' };
        if (hub) hits = [{ route: hub, score: 1 }];
      }
      if (!hits.length) return;

      for (var hit = 0; hit < hits.length; hit += 1) {
        var item = document.createElement('li');
        var link = document.createElement('a');
        link.href = hits[hit].route.path;
        link.className =
          'inline-flex min-h-6 items-center gap-2 rounded text-sm font-semibold text-brand-700 underline decoration-brand-300 underline-offset-4 transition hover:text-brand-600 dark:text-brand-300 dark:decoration-brand-700';
        link.textContent = hits[hit].route.label;
        item.appendChild(link);
        list.appendChild(item);
      }
      box.hidden = false;
    }());`

// Directory of every topic and chapter, generated from the datasets so the
// 404 doubles as the site map. Skipped when the caller ships no datasets.
const notFoundDirectory = ({ data, rules }) => {
  if (!data || !rules) return ''
  const counts = countByTopic(data.questions || [])
  const topics = (data.topics || []).map((topic) => ({
    href: `/temas/preguntas/${slugify(`${topic.id} ${topic.label}`)}/`,
    ordinal: topic.id,
    label: topic.label,
    meta: plural(counts[topic.id] || 0, 'pregunta', 'preguntas'),
  }))
  const chapters = [...new Set(Object.keys(rules.paragraphs || {}).map((key) => Number(key.split(':')[0])))]
    .sort((a, b) => a - b)
    .map((chapter) => {
      const topic = (data.topics || []).find((entry) => entry.id === String(chapter))
      const paragraphs = Object.keys(rules.paragraphs).filter((key) => Number(key.split(':')[0]) === chapter).length
      return {
        href: `/reglas/${chapter}/`,
        ordinal: String(chapter).padStart(2, '0'),
        label: topic ? `Regla ${chapter}: ${topic.label}` : `Regla ${chapter}`,
        meta: plural(paragraphs, 'párrafo', 'párrafos'),
      }
    })
  const grid = (items) =>
    items.map((item) => hubChip({ href: item.href, ordinal: item.ordinal, label: item.label, meta: item.meta })).join('\n')

  return `      <section class="mt-10 max-w-3xl" aria-labelledby="temas-404">
        <h2 id="temas-404" class="${sectionTitle}">Temas y preguntas</h2>
        <ul class="mt-4 grid overflow-hidden rounded-md border border-slate-200/80 bg-slate-200/70 shadow-card dark:border-slate-800 dark:bg-slate-800 sm:grid-cols-2 sm:gap-px">
${grid(topics)}
        </ul>
      </section>
      <section class="mt-10 max-w-3xl" aria-labelledby="reglas-404">
        <h2 id="reglas-404" class="${sectionTitle}">Reglas de Juego IHF</h2>
        <ul class="mt-4 grid overflow-hidden rounded-md border border-slate-200/80 bg-slate-200/70 shadow-card dark:border-slate-800 dark:bg-slate-800 sm:grid-cols-2 sm:gap-px">
${grid(chapters)}
        </ul>
      </section>`
}

// Netlify serves `dist/404.html` for any unknown route. It keeps the site
// header and footer so a broken or mistyped link never dead-ends the reader,
// and it stays out of the index because the response is already a 404.
export const buildNotFound = ({ site, shell, data = null, rules = null, pages = [] }) => {
  const canonical = new URL('/404.html', site).href
  const routes = JSON.stringify(notFoundRoutes(pages)).replace(/</g, '\\u003c')
  const chapterCount = rules
    ? new Set(Object.keys(rules.paragraphs || {}).map((key) => Number(key.split(':')[0]))).size
    : 0
  // The site's own size doubles as the recovery map: what exists to look at.
  const stats =
    data && rules
      ? [
        { value: data.questions.length, label: data.questions.length === 1 ? 'Pregunta' : 'Preguntas' },
        { value: data.topics.length, label: data.topics.length === 1 ? 'Tema' : 'Temas' },
        { value: chapterCount, label: chapterCount === 1 ? 'Regla' : 'Reglas' },
      ]
      : []
  const body = `${breadcrumb([{ href: '/', label: 'Inicio' }])}
${pageHero({
    title: 'No encontramos esa página',
    meta: 'El enlace puede estar mal escrito, haber cambiado de nombre o ya no existir. Desde aquí puedes volver al catálogo completo.',
    stats,
  })}
      <div id="not-found-where" hidden class="mt-4 max-w-3xl text-pretty text-[15px] leading-7 text-slate-700 dark:text-slate-300">
        <p>La dirección que pediste es:</p>
        <code id="not-found-path" class="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-display text-sm break-all text-slate-800 dark:bg-slate-800 dark:text-slate-200"></code>
      </div>
      <section id="not-found-suggestions" hidden class="mt-6 max-w-3xl" aria-labelledby="sugerencias-404">
        <h2 id="sugerencias-404" class="${sectionTitle}">Quizá buscabas</h2>
        <ul data-suggestion-list class="mt-3 flex flex-col items-start gap-1"></ul>
      </section>
      <div class="mt-8 flex flex-wrap gap-3">
        <a class="${primaryClass}" href="/">Prepara tu test de reglas de juego</a>
        <a class="inline-flex min-h-11 items-center rounded border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-brand-600 dark:hover:text-white" href="/temas/">Ver los 19 temas</a>
        <a class="inline-flex min-h-11 items-center rounded border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-brand-600 dark:hover:text-white" href="/reglas/">Leer las Reglas de Juego</a>
      </div>
${searchPanel({
    id: 'buscar-404',
    label: 'Buscar en las preguntas',
    hint: 'Escribe una palabra del enunciado, una opción o el número de pregunta.',
    placeholder: 'por ejemplo «portero» o «7.3»',
    index: '/search/preguntas.json',
  })}
${notFoundDirectory({ data, rules })}
      <script type="application/json" id="not-found-routes">${routes}</script>`

  return layout({
    title: 'Página no encontrada · Reglas de balonmano',
    description: 'La página que buscas no existe. Vuelve al catálogo de preguntas de las Reglas de Juego IHF.',
    canonical,
    robots: 'noindex, follow',
    shell,
    body,
    scripts: [SEARCH_SCRIPT, NOT_FOUND_SCRIPT],
  })
}

// --- legal pages ---------------------------------------------------------

// The footer links to these two pages, so they are real URLs with the same
// chrome as the study pages: same measure, same breakpoints, dark mode
// included. There is no cookie table because the site sets no cookies.
const LEGAL_UPDATED = '6 de diciembre de 2026'
const LEGAL_UPDATED_ISO = '2026-12-06'

const legalSection = ({ id, title, paragraphs = [], items = [] }) => `      <section aria-labelledby="${id}">
        <h2 id="${id}" class="${sectionTitle}">${escapeHtml(title)}</h2>
${paragraphs.map((paragraph) => `        <p class="mt-3 ${bodyText}">${paragraph}</p>`).join('\n')}
${items.length ? `        <ul class="mt-3 ${bodyText} list-disc space-y-2 pl-5">
${items.map((item) => `          <li>${item}</li>`).join('\n')}
        </ul>` : ''}
      </section>`

const legalLink = (href, label, external = false) =>
  `<a class="${inlineLinkClass}" href="${escapeAttribute(href)}"${external ? ' target="_blank" rel="noopener"' : ''}>${escapeHtml(label)}</a>`

const legalPage = ({ site, shell, lastmod, route, title, heading, description, intro, sections }) => {
  const canonical = new URL(route, site).href
  const crumb = [{ href: '/', label: 'Inicio' }, { href: route, label: heading }]
  return {
    route,
    lastmod,
    html: layout({
      title,
      description,
      canonical,
      shell,
      jsonLd: [
        breadcrumbData(site, crumb),
        {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: title,
          description,
          url: canonical,
          inLanguage: 'es',
          isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: new URL('/', site).href },
        },
      ],
      body: `${breadcrumb(crumb)}
${pageHero({
    title: heading,
    meta: `${intro} Última revisión: ${LEGAL_UPDATED}.`,
  })}
      <div class="mt-8 space-y-8">
${sections.map(legalSection).join('\n')}
      </div>`,
    }),
  }
}

const buildLegalPages = ({ site, shell, lastmod }) => {
  const repo = 'https://github.com/santimb96/ihf-rule-test/issues'
  // Git gives the real date; the hand constant is the fallback for a build with
  // no history to read.
  const pageLastmod = lastmod || LEGAL_UPDATED_ISO

  return [
    legalPage({
      site,
      shell,
      lastmod: pageLastmod,
      route: '/privacidad/',
      title: 'Privacidad · Reglas de balonmano',
      heading: 'Privacidad',
      description:
        'Qué datos trata Reglas de balonmano, con qué base legal, cuánto tiempo los conserva y cómo ejercer tus derechos de protección de datos.',
      intro: 'Qué datos se tratan, con qué base y cómo ejercer tus derechos.',
      sections: [
        {
          id: 'responsable-y-alcance',
          title: 'Responsable y alcance',
          paragraphs: [
            `Reglas de balonmano es un proyecto personal de estudio creado y mantenido por Santi Martínez. Para cualquier cuestión sobre datos personales puedes abrir una issue en el ${legalLink(repo, 'repositorio del proyecto', true)}.`,
            'El sitio no tiene registro, formularios de contacto, boletines ni áreas privadas: no existe ningún canal por el que envíes datos personales al proyecto.',
          ],
        },
        {
          id: 'que-datos-se-tratan',
          title: 'Qué datos se tratan',
          paragraphs: ['El sitio no recibe ni almacena datos personales en servidores propios. Conviene distinguir tres tratamientos:'],
          items: [
            'Tu progreso, tus estadísticas y tus preferencias se guardan en el almacenamiento local de tu navegador. No viajan a ningún servidor y desaparecen cuando borras los datos del sitio.',
            'El alojamiento registra datos técnicos de la conexión, como la dirección IP, el agente de usuario y la fecha, en sus logs de acceso.',
            'Si abres un enlace externo, el servicio de destino trata tus datos según sus propias políticas.',
          ],
        },
        {
          id: 'para-que-y-con-que-base-legal',
          title: 'Para qué y con qué base legal',
          paragraphs: [
            'El almacenamiento local es técnico y necesario para prestarte el servicio que pides, recordar tus tests y tus preferencias, así que se ampara en la ejecución de ese servicio y no requiere consentimiento.',
            'Los registros del alojamiento se tratan por interés legítimo en mantener el sitio disponible y protegido frente a abusos.',
            'No hay perfilado, publicidad, cesión comercial ni decisiones automatizadas.',
          ],
        },
        {
          id: 'cuanto-tiempo',
          title: 'Cuánto tiempo',
          paragraphs: [
            'Lo que está en tu navegador se conserva hasta que lo borras; el histórico guarda los 200 intentos más recientes. Los logs del alojamiento se conservan según la política de Netlify.',
          ],
        },
        {
          id: 'destinatarios-y-transferencias',
          title: 'Destinatarios y transferencias',
          paragraphs: [
            `El único proveedor que interviene es Netlify, que aloja y sirve el sitio. Netlify puede tratar datos fuera del Espacio Económico Europeo, y su ${legalLink('https://www.netlify.com/privacy/', 'política de privacidad', true)} describe las garantías que aplica a esas transferencias.`,
            'No se ceden datos a terceros con fines comerciales ni se venden.',
          ],
        },
        {
          id: 'tus-derechos',
          title: 'Tus derechos',
          paragraphs: [
            `Puedes ejercer los derechos de acceso, rectificación, supresión, oposición, limitación del tratamiento y portabilidad. Lo que está en tu navegador lo controlas tú: al borrar los datos del sitio desaparece. Para los registros técnicos del alojamiento puedes escribir a través del ${legalLink(repo, 'repositorio del proyecto', true)}, y se trasladará la petición a Netlify. También puedes reclamar ante la ${legalLink('https://www.aepd.es', 'Agencia Española de Protección de Datos', true)}.`,
          ],
        },
        {
          id: 'cookies-y-terminos',
          title: 'Cookies y condiciones',
          paragraphs: [
            `Este sitio no usa cookies; el detalle técnico de lo que se guarda en tu navegador está en el ${legalLink('/cookies/', 'aviso de cookies y datos')}, y las reglas de uso en los ${legalLink('/terminos/', 'términos de uso')}.`,
          ],
        },
        {
          id: 'cambios',
          title: 'Cambios',
          paragraphs: [
            'Si cambia lo que se trata o cómo se trata, esta página lo reflejará y se actualizará la fecha de revisión que figura al principio.',
          ],
        },
      ],
    }),
    legalPage({
      site,
      shell,
      lastmod: pageLastmod,
      route: '/terminos/',
      title: 'Términos de uso · Reglas de balonmano',
      heading: 'Términos de uso',
      description:
        'Condiciones de uso de Reglas de balonmano: herramienta gratuita de estudio, contenido de la IHF, uso personal y sin garantía de resultados.',
      intro: 'Las condiciones de uso de este sitio de estudio independiente.',
      sections: [
        {
          id: 'que-es-este-sitio',
          title: 'Qué es este sitio',
          paragraphs: [
            'Reglas de balonmano es una herramienta gratuita de estudio para preparar los catálogos de preguntas de las Reglas de Juego de la IHF. Puedes usarla sin registro y sin instalar nada: los tests, el reglamento y las estadísticas funcionan en tu navegador.',
            'No es un servicio oficial de la IHF ni de ninguna federación, y no sustituye la formación, los cursos ni la interpretación oficial del reglamento.',
          ],
        },
        {
          id: 'contenido-de-la-ihf',
          title: 'Contenido de la IHF',
          paragraphs: [
            'Las preguntas, las Reglas de Juego y las aclaraciones son de la IHF y se reproducen aquí con fines de estudio e información. Las marcas y los nombres pertenecen a sus titulares, y este sitio no reclama ningún derecho sobre ellos.',
            'El uso previsto es personal y de estudio. No se autoriza la reventa del contenido, su publicación como material propio ni su extracción masiva.',
          ],
        },
        {
          id: 'uso-aceptable',
          title: 'Uso aceptable',
          paragraphs: [
            'Puedes usar el sitio para estudiar y compartir sus enlaces. No puedes intentar interrumpirlo, alterarlo, acceder a partes que no están publicadas, automatizar descargas masivas ni presentarlo como formación oficial.',
          ],
        },
        {
          id: 'exactitud-y-garantias',
          title: 'Exactitud y garantías',
          paragraphs: [
            'El texto de las preguntas y del reglamento se copia de los documentos publicados por la IHF. La transcripción puede contener errores o quedar desfasada cuando la IHF publique una edición nueva, y en caso de duda prevalece el documento oficial.',
            'El sitio se ofrece tal cual, sin garantía de disponibilidad, de resultados en un examen ni de ausencia de errores.',
          ],
        },
        {
          id: 'enlaces-externos',
          title: 'Enlaces externos',
          paragraphs: [
            'El sitio enlaza a GitHub, Ko-fi, Netlify y smartinezdev.com. Esos servicios tienen sus propias condiciones y políticas, y no se responde por su contenido.',
          ],
        },
        {
          id: 'cambios',
          title: 'Cambios',
          paragraphs: [
            'El sitio, el catálogo y estos términos pueden cambiar. La fecha de la última revisión aparece al principio de la página, y seguir usando el sitio después de un cambio supone aceptar la versión vigente.',
          ],
        },
        {
          id: 'legislacion-y-contacto',
          title: 'Legislación y contacto',
          paragraphs: [
            `Estos términos se rigen por la legislación española. Para cualquier duda puedes abrir una issue en el ${legalLink(repo, 'repositorio del proyecto', true)}. Nada de lo anterior limita los derechos que la ley reconozca a las personas consumidoras.`,
          ],
        },
      ],
    }),
    legalPage({
      site,
      shell,
      lastmod: pageLastmod,
      route: '/cookies/',
      title: 'Cookies y datos · Reglas de balonmano',
      heading: 'Cookies y datos',
      description:
        'Reglas de balonmano no usa cookies ni analítica. Esto es lo que se guarda en tu navegador, lo que registra el alojamiento y cómo ejercer tus derechos.',
      intro: 'Qué se guarda en tu navegador y qué registra el alojamiento.',
      sections: [
        {
          id: 'no-usamos-cookies',
          title: 'No usamos cookies',
          paragraphs: [
            'Este sitio no instala cookies propias ni de terceros. No hay analítica, píxeles de seguimiento ni publicidad, así que no verás un banner de cookies.',
          ],
        },
        {
          id: 'lo-que-se-guarda-en-tu-navegador',
          title: 'Lo que se guarda en tu navegador',
          paragraphs: [
            'El progreso, las estadísticas y las preferencias (como el tema o la última modalidad) se guardan en el almacenamiento local del navegador. No son cookies, no viajan al servidor y no los puede leer nadie más que este sitio en tu propio navegador.',
            'Ese almacenamiento es técnico y necesario para recordar tus tests, por lo que no requiere consentimiento. Puedes borrarlo desde el diálogo de estadísticas, con el borrado en dos pasos, o desde los ajustes de tu navegador.',
            'Si descargas el catálogo para usarlo sin conexión, el navegador guarda además los archivos del sitio en su caché, y puedes eliminarlos borrando los datos del sitio.',
          ],
        },
        {
          id: 'que-registra-el-alojamiento',
          title: 'Qué registra el alojamiento',
          paragraphs: [
            `El sitio se aloja en Netlify. Como cualquier servidor, registra datos técnicos de la conexión (dirección IP, agente de usuario, cabeceras y fecha) en sus logs de acceso para servir el sitio y protegerlo de abusos. Puedes consultar cómo lo trata en la ${legalLink('https://www.netlify.com/privacy/', 'política de privacidad de Netlify', true)}.`,
            'Este sitio no recibe ni conserva copia de esos registros.',
          ],
        },
        {
          id: 'enlaces-externos',
          title: 'Enlaces externos',
          paragraphs: [
            'Los PDF del reglamento se sirven desde este mismo dominio. Al abrir Ko-fi, GitHub o smartinezdev.com sales del sitio y se aplican sus propias políticas de cookies y privacidad.',
          ],
        },
        {
          id: 'tus-derechos',
          title: 'Tus derechos',
          paragraphs: [
            'El Reglamento General de Protección de Datos te reconoce los derechos de acceso, rectificación, supresión, oposición, limitación del tratamiento y portabilidad. Lo que está en tu navegador lo controlas tú: al borrar los datos del sitio desaparece.',
            `Para los registros técnicos del alojamiento puedes escribir a través del ${legalLink(repo, 'repositorio del proyecto', true)}, y se trasladará la petición a Netlify. También puedes reclamar ante la ${legalLink('https://www.aepd.es', 'Agencia Española de Protección de Datos', true)}.`,
          ],
        },
        {
          id: 'cambios',
          title: 'Cambios',
          paragraphs: [
            'Si el sitio incorpora en el futuro cookies o analítica, esta página lo explicará antes de activarlas y pedirá el consentimiento que corresponda. La fecha de la última revisión aparece al principio.',
          ],
        },
      ],
    }),
  ]
}

// --- rule summaries -------------------------------------------------------

// What each chapter is about, in three plain lines, above the official text.
// These are reading cues written for the site, not rulebook text: they quote
// paragraph references only, and `linkifyReferences` turns each existing one
// into a link to its paragraph. Rendered only when the dataset still ships the
// chapter; the build throws if a new chapter arrives without a summary.
const RULE_SUMMARIES = {
  1: [
    'Cómo es el campo y la portería: 40 x 20 metros, con sus líneas (1:1 a 1:3).',
    'Las líneas que marcan las distancias: área de portería (6 m), golpe franco (9 m), 7 metros, 4 metros y línea central (1:4 a 1:8).',
    'La zona de saque, la línea de cambios y el área técnica (1:9 a 1:11).',
  ],
  2: [
    'Cómo se reparte el partido: dos tiempos de 30 minutos, descanso de 10 y prórroga si hay empate (2:1 y 2:2).',
    'Cuándo empieza y termina el tiempo, y qué pasa con las infracciones y los lanzamientos en la señal final (2:3 a 2:7).',
    'Los tiempos muertos: cuándo se pueden pedir, cuántos tiene cada equipo y cómo se detiene el reloj (2:8 a 2:10).',
  ],
  3: [
    'Cómo debe ser el balón: esférico, de piel o material sintético, y las tallas y categorías que se usan (3:1 y 3:2).',
    'Cuántos balones tiene que haber disponibles y dónde se colocan los de reserva (3:3).',
    'Quién decide cuándo se juega con un balón de reserva y con qué criterio (3:4).',
  ],
  4: [
    'Cuántos jugadores y oficiales puede tener un equipo y quién está autorizado a participar (4:1 a 4:3).',
    'Cómo se hacen las sustituciones y qué se sanciona si se hacen mal (4:4 a 4:6).',
    'La equipación y el número de los jugadores, la sangre y la atención al lesionado (4:7 a 4:11).',
  ],
  5: [
    'Qué puede hacer el portero dentro de su área: tocar el balón con cualquier parte del cuerpo y desplazarse con él (5:1 y 5:2).',
    'Qué puede hacer fuera del área y cuándo puede salir con el balón (5:3, 5:4 y 5:6).',
    'Lo que no está permitido: poner en peligro al contrario, tocar el balón parado fuera del área, volver a entrar con él o jugarlo con la pierna por debajo de la rodilla (5:5 y 5:7 a 5:9).',
  ],
  6: [
    'Quién puede entrar en el área de portería y qué se decide cuando entra un jugador de campo (6:1 a 6:3).',
    'Cuándo el balón está en juego dentro del área y cómo se reanuda con un saque de portería (6:4 a 6:6).',
    'Qué pasa si un jugador juega el balón hacia su propia área y qué ocurre cuando el balón sale de ella (6:7 y 6:8).',
  ],
  7: [
    'Qué se puede hacer con el balón: lanzarlo, cogerlo, botarlo y pasarlo, con manos, brazos, tronco, muslos o rodillas (7:1 y 7:4 a 7:6).',
    'Los límites: tres segundos con el balón, tres pasos, no tocarlo dos veces seguidas ni con la pierna por debajo de la rodilla (7:2, 7:3, 7:7 y 7:8).',
    'Cuándo el juego es pasivo: la advertencia del árbitro, los cuatro pases y el golpe franco (7:11 y 7:12).',
  ],
  8: [
    'Qué se puede hacer al disputar el balón y qué es falta (8:1 y 8:2).',
    'Qué sanción toca según la gravedad: golpe franco o 7 metros, amonestación, dos minutos y descalificación (8:3 a 8:6).',
    'La conducta antideportiva y el lanzamiento de 7 metros en los últimos 30 segundos (8:7 a 8:11).',
  ],
  9: [
    'Cuándo se consigue un gol: el balón tiene que rebasar por completo la línea de gol sin infracción previa (9:1).',
    'Cuándo un gol concedido ya no se puede anular (9:2).',
    'Quién gana el partido y cuándo se considera empatado (9:3).',
  ],
  10: [
    'Quién ejecuta el saque de centro al comienzo del partido y quién después de cada gol (10:1 y 10:2).',
    'Las dos formas de sacar: desde la línea de centro o desde el área de saque (10:3).',
    'Dónde tienen que estar los jugadores en el saque de inicio de cada parte (10:4).',
  ],
  11: [
    'Cuándo se ordena un saque de banda (11:1).',
    'Quién lo ejecuta, desde dónde y con un pie sobre la línea (11:2 a 11:4).',
    'A qué distancia tienen que estar los contrarios mientras se ejecuta (11:5).',
  ],
  12: [
    'Cuándo se concede un saque de portería (12:1).',
    'Quién lo ejecuta, desde dónde y cuándo se considera ejecutado (12:2).',
    'Que los contrarios pueden colocarse justo fuera del área, pero no tocar el balón hasta que salga (12:2).',
  ],
  13: [
    'Cuándo se señala un golpe franco y cómo se reanuda el juego con él (13:1, 13:3 y 13:4).',
    'La ventaja: el árbitro puede dejar seguir el juego en vez de cortarlo (13:2), y qué pasa con el balón si la falta es del equipo que lo tiene (13:5).',
    'Cómo se ejecuta: desde dónde, sin toque de silbato y con los contrarios a 3 metros (13:6 a 13:8).',
  ],
  14: [
    'Cuándo se ordena un lanzamiento de 7 metros (14:1 y 14:2).',
    'Cómo se ejecuta: tres segundos, dónde se coloca el lanzador y dónde los demás jugadores (14:3 a 14:8).',
    'Cuándo se repite el lanzamiento y qué se sanciona al portero o al lanzador (14:9 y 14:10).',
  ],
  15: [
    'Qué posiciones ocupan el lanzador, sus compañeros y los defensores antes de cualquier lanzamiento (15:1, 15:3 y 15:4).',
    'Cuándo se considera ejecutado el lanzamiento y en qué casos el árbitro hace sonar el silbato (15:2 y 15:5).',
    'Qué se sanciona si alguien se coloca mal y a qué distancia tienen que estar los contrarios (15:6 a 15:9).',
  ],
  16: [
    'Las tres sanciones del árbitro —amonestación, exclusión de dos minutos y descalificación— y cuándo corresponde cada una (16:1, 16:3 y 16:6).',
    'Cómo se señalan, qué pasa con el jugador sancionado y cuándo una tercera exclusión descalifica (16:2, 16:4, 16:5, 16:7 y 16:8).',
    'Qué ocurre con varias infracciones a la vez o con una conducta antideportiva después del partido (16:9 a 16:11).',
  ],
  17: [
    'Quiénes dirigen el partido y qué inspeccionan y controlan antes y durante el juego (17:1 a 17:5).',
    'Qué se hace cuando los dos árbitros señalan una infracción con opiniones distintas, y quién cuenta los goles y el tiempo (17:6 a 17:9).',
    'El acta del partido, las decisiones irrevocables, la suspensión y el vídeo replay (17:10 a 17:14).',
  ],
  18: [
    'Qué controla el cronometrador: el tiempo de juego, los tiempos muertos y las expulsiones de dos minutos (18:1).',
    'Qué controla el anotador: las alineaciones, el acta, quién entra y quién no está autorizado (18:1).',
    'Qué pasa si no hay cronómetro mural con señal automática y cómo se avisan las exclusiones (18:2).',
  ],
}

// The summary reads as a quick index: it shares the reading measure and the
// heading size of the sections below, and its references render as pastilles
// instead of underlined links inside the sentence.
const ruleSummary = ({ chapter, lines, rules }) => `      <section class="mt-6 max-w-[70ch]" aria-labelledby="en-resumen">
        <h2 id="en-resumen" class="${sectionTitle}">La regla ${chapter} habla de:</h2>
        <ol class="mt-2 list-decimal space-y-1.5 pl-5 text-pretty text-[15px] leading-7 text-slate-700 marker:font-display marker:font-semibold marker:text-brand-700 dark:text-slate-300 dark:marker:text-brand-300 sm:text-base sm:leading-7 study-prose">
${lines.map((line) => `          <li>${linkifyReferences(line, rules, referencePillClass)}</li>`).join('\n')}
        </ol>
      </section>`

// --- pages ---------------------------------------------------------------

export const buildPages = ({ data, rules, site, shell, lastmod }) => {
  const counts = countByTopic(data.questions)
  configureCatalogue({ meta: data.meta, topics: data.topics, counts })

  // Topic -> chapters and chapter -> topics both come from this one map.
  const chaptersByTopic = topicChapterMap(data)
  // How many catalogue questions cite each chapter: the chapter hero shows it
  // next to the paragraph and guideline counts.
  const questionsByChapter = new Map()
  for (const question of data.questions) {
    for (const chapter of questionChapters(question)) {
      questionsByChapter.set(chapter, (questionsByChapter.get(chapter) || 0) + 1)
    }
  }

  const pages = []
  // The caller dates the sitemap from git; the dataset date is the fallback so a
  // build without history behaves exactly as before.
  const updated = {
    home: lastmod?.home || data.meta.generated,
    topics: lastmod?.topics || data.meta.generated,
    rules: lastmod?.rules || rules.meta.generated,
    clarifications: lastmod?.clarifications || rules.meta.generated,
    legal: lastmod?.legal || null,
  }
  const ruleChapters = [...new Set(Object.keys(rules.paragraphs).map((key) => Number(key.split(':')[0])))].sort(
    (a, b) => a - b,
  )
  const home = new URL('/', site).href

  const topicEntries = data.topics.map((topic) => ({
    route: `/temas/preguntas/${slugify(`${topic.id} ${topic.label}`)}/`,
    label: topic.label,
    topic,
    meta: plural(counts[topic.id] || 0, 'pregunta', 'preguntas'),
  }))

  const chapterEntries = ruleChapters.map((chapter) => {
    const relatedTopic = data.topics.find((topic) => topic.id === String(chapter))
    return {
      route: `/reglas/${chapter}/`,
      label: `Regla ${chapter}`,
      title: relatedTopic ? `Regla ${chapter}: ${relatedTopic.label}` : `Regla ${chapter}`,
      chapter,
      relatedTopic,
      meta: plural(
        Object.keys(rules.paragraphs).filter((key) => Number(key.split(':')[0]) === chapter).length,
        'párrafo',
        'párrafos',
      ),
    }
  })

  const testAction = `<a class="${primaryClass}" href="/">Prepara tu test de reglas de juego</a>`

  // --- topic hub --------------------------------------------------------
  {
    const canonical = new URL('/temas/', site).href
    const title = 'Temas y preguntas · Reglas de balonmano'
    const description = `${plural(data.topics.length, 'bloque temático', 'bloques temáticos')} del catálogo oficial IHF (ed. julio 2025) con sus preguntas, respuestas correctas y directrices.`
    pages.push({
      route: '/temas/',
      lastmod: updated.topics,
      html: layout({
        title,
        description,
        canonical,
        shell,
        jsonLd: [
          breadcrumbData(site, [{ href: '/', label: 'Inicio' }, { href: '/temas/', label: 'Temas' }]),
          collectionPageData({
            site,
            home,
            canonical,
            name: title,
            description,
            items: topicEntries.map((entry) => ({ name: entry.label, route: entry.route })),
          }),
        ],
        body: `${breadcrumb([{ href: '/', label: 'Inicio' }, { href: '/temas/', label: 'Temas' }])}
${pageHero({
    title: 'Temas y preguntas',
    meta: `Preguntas del catálogo oficial IHF (ed. julio 2025), repartidas en ${plural(data.topics.length, 'bloque temático', 'bloques temáticos')}, con la respuesta correcta y las directrices que la justifican.`,
    stats: [
      { value: data.questions.length, label: 'Preguntas' },
      { value: data.topics.length, label: data.topics.length === 1 ? 'Tema' : 'Temas' },
    ],
    links: [testAction],
  })}
${searchPanel({
    id: 'buscar-preguntas',
    label: 'Buscar en las preguntas',
    hint: 'Escribe una palabra del enunciado, una opción o el número de pregunta.',
    placeholder: 'por ejemplo «portero» o «7.3»',
    index: '/search/preguntas.json',
  })}
      <ul class="mt-6 grid overflow-hidden rounded-md border border-slate-200/80 bg-slate-200/70 shadow-card dark:border-slate-800 dark:bg-slate-800 sm:grid-cols-2 sm:gap-px">
${topicEntries
    .map((entry) => hubChip({ href: entry.route, ordinal: entry.topic.id, label: entry.label, meta: entry.meta }))
    .join('\n')}
      </ul>`,
        scripts: [SEARCH_SCRIPT],
      }),
    })
  }

  // --- topic pages ------------------------------------------------------
  for (const entry of topicEntries) {
    const { topic } = entry
    const questions = data.questions.filter((question) => question.topic === topic.id)
    const count = questions.length
    const canonical = new URL(entry.route, site).href
    const relatedChapter = ruleChapters.includes(Number(topic.id)) ? `/reglas/${Number(topic.id)}/` : null
    const displayTitle = relatedChapter ? `Regla ${topic.id}: ${topic.label}` : topic.label
    const title = `${clip(displayTitle, 38)} · Reglas de balonmano`
    // These 19 pages used to share one sentence and differ only by their label,
    // which is exactly the near-duplicate the search engine rewrites for you.
    // The rules a topic's answers actually cite are the one fact that belongs
    // to this topic alone, so the description is built from them.
    const citedChapters = [
      ...new Set(
        questions
          .map((question) => String(question.rules || '').match(/^(\d+)(?:[.:]|$)/)?.[1])
          .filter(Boolean),
      ),
    ].sort((a, b) => Number(a) - Number(b))
    const citedPhrase =
      citedChapters.length === 0
        ? 'las aclaraciones oficiales'
        : citedChapters.length <= 4
          ? `${citedChapters.length === 1 ? 'la regla' : 'las reglas'} ${listEs(citedChapters)}`
          : `${citedChapters.length} reglas distintas`
    const lead = `${topic.label}: ${plural(count, 'pregunta', 'preguntas')} del catálogo oficial IHF que citan ${citedPhrase}.`
    const tail = ' Respuesta correcta y directrices.'
    // A long topic name would clip the sentence mid-tail. The data sentence is
    // the part that has to survive, so the tail only rides along when it fits.
    const description = lead.length + tail.length <= 158 ? `${lead}${tail}` : clip(lead, 158)
    const pdf = pdfUrl(topic.rulesPage)
    const crumb = [
      { href: '/', label: 'Inicio' },
      { href: '/temas/', label: 'Temas' },
      { href: entry.route, label: displayTitle },
    ]
    const links = [testAction]
    if (pdf) {
      links.push(
        `<a class="${secondaryClass}" href="${escapeAttribute(pdf)}" aria-haspopup="dialog" data-pdf-viewer>Abrir PDF oficial</a>`,
      )
    }
    if (relatedChapter) links.push(`<a class="${secondaryClass}" href="${relatedChapter}">Regla ${escapeHtml(topic.id)}</a>`)
    const related = relatedTopicEntries({ chapters: chaptersByTopic, topicEntries, counts, topic })
    const relatedSection = related.length
      ? `\n${topicLinksSection({
        id: 'temas-relacionados',
        title: 'Temas relacionados',
        intro: 'Otros temas del catálogo cuyas preguntas citan las mismas reglas que este.',
        entries: related,
      })}`
      : ''

    pages.push({
      route: entry.route,
      lastmod: updated.topics,
      // The page title clips a long topic so it fits the SERP; the index keeps
      // the whole name.
      label: topic.label,
      html: layout({
        title,
        description,
        canonical,
        shell,
        jsonLd: [
          breadcrumbData(site, crumb),
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: title,
            description,
            url: canonical,
            inLanguage: 'es',
            isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: home },
            about: { '@type': 'Thing', name: topic.label },
            numberOfItems: count,
            // Each question points at its own card: the anchor already exists
            // in the page, so the list describes what the reader scrolls.
            mainEntity: {
              '@type': 'ItemList',
              numberOfItems: count,
              itemListElement: questions.map((question, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: question.text,
                url: `${canonical}#pregunta-${slugify(question.id)}`,
              })),
            },
          },
        ],
        body: `${breadcrumb(crumb)}
${pageHero({
    title: displayTitle,
    meta: 'Catálogo oficial IHF (ed. julio 2025), con la respuesta correcta y las directrices que la justifican.',
    stats: [
      { value: count, label: count === 1 ? 'Pregunta' : 'Preguntas' },
      ...(citedChapters.length
        ? [
          {
            value: citedChapters.length,
            label: citedChapters.length === 1 ? 'Regla citada' : 'Reglas citadas',
          },
        ]
        : []),
    ],
    links,
  })}
${searchPanel({
    id: `buscar-tema-${slugify(`${topic.id} ${topic.label}`)}`,
    label: 'Buscar en este tema',
    hint: 'Se queda en este bloque: enunciado, opción o número de pregunta.',
    placeholder: 'por ejemplo «portero» o «2.7»',
    index: '/search/preguntas.json',
    filter: entry.route,
  })}
      <section class="mt-10" aria-labelledby="preguntas">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 id="preguntas" class="${sectionTitle}">Preguntas</h2>
          <span class="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">${plural(count, 'pregunta', 'preguntas')}</span>
        </div>
        ${count >= 12 ? questionIndex(questions) : ''}
        <ol class="mt-4 space-y-3">
${questions.map((question) => questionItem(question, rules)).join('\n')}
        </ol>
        ${count >= 12 ? backToTop : ''}
      </section>${relatedSection}${pager(topicEntries, entry.route, 'temas')}`,
        scripts: [SEARCH_SCRIPT],
      }),
    })
  }

  // --- rule hub ---------------------------------------------------------
  {
    const canonical = new URL('/reglas/', site).href
    const title = 'Reglas de Juego IHF · Texto por regla'
    const description = `Reglas de Juego IHF - Septiembre 2025 párrafo a párrafo: ${plural(Object.keys(rules.paragraphs).length, 'párrafo', 'párrafos')} en ${plural(ruleChapters.length, 'regla', 'reglas')}, con sus directrices.`
    const guidelineTotal = Object.values(rules.directrices).flat().length
    pages.push({
      route: '/reglas/',
      lastmod: updated.rules,
      html: layout({
        title,
        description,
        canonical,
        shell,
        jsonLd: [
          breadcrumbData(site, [{ href: '/', label: 'Inicio' }, { href: '/reglas/', label: 'Reglas' }]),
          collectionPageData({
            site,
            home,
            canonical,
            name: title,
            description,
            items: chapterEntries.map((entry) => ({ name: entry.title, route: entry.route })),
          }),
        ],
        body: `${breadcrumb([{ href: '/', label: 'Inicio' }, { href: '/reglas/', label: 'Reglas' }])}
${pageHero({
    title: 'Reglas de Juego IHF',
    meta: escapeHtml(rules.meta.source),
    stats: [
      { value: Object.keys(rules.paragraphs).length, label: 'Párrafos' },
      { value: ruleChapters.length, label: ruleChapters.length === 1 ? 'Regla' : 'Reglas' },
      ...(guidelineTotal
        ? [{ value: guidelineTotal, label: guidelineTotal === 1 ? 'Directriz' : 'Directrices' }]
        : []),
    ],
    links: [
      testAction,
      `<a class="${secondaryClass}" href="/aclaraciones/">Aclaraciones a las Reglas de Juego</a>`,
    ],
  })}
${searchPanel({
    id: 'buscar-reglas',
    label: 'Buscar en las reglas',
    hint: 'Escribe una palabra o una referencia: «juego pasivo», «8:5».',
    placeholder: 'por ejemplo «saque de banda» o «8:5»',
    index: '/search/reglas.json',
  })}
      <ul class="mt-6 grid overflow-hidden rounded-md border border-slate-200/80 bg-slate-200/70 shadow-card dark:border-slate-800 dark:bg-slate-800 sm:grid-cols-2 sm:gap-px">
${chapterEntries
    .map((entry) => hubChip({ href: entry.route, ordinal: String(entry.chapter).padStart(2, '0'), label: entry.title, meta: entry.meta }))
    .join('\n')}
      </ul>`,
        scripts: [SEARCH_SCRIPT],
      }),
    })
  }

  // --- rule chapter pages ----------------------------------------------
  for (const entry of chapterEntries) {
    const { chapter } = entry
    const paragraphs = Object.entries(rules.paragraphs)
      .filter(([key]) => Number(key.split(':')[0]) === chapter)
      .map(([key, block]) => ({ key, ...block }))
    const guidelines = Object.entries(rules.directrices)
      .filter(([key]) => Number(key.split(':')[0]) === chapter)
      .flatMap(([, blocks]) => blocks)
    const { relatedTopic } = entry
    const canonical = new URL(entry.route, site).href
    const title = `Regla ${chapter} · Reglas de Juego IHF`
    const paragraphKeys = paragraphs.map(({ key }) => key)
    // The chapter number, its paragraph span and the true counts already tell
    // these 18 pages apart, so the description names them instead of repeating
    // one formula on every rule.
    const description = clip(
      `${rules.meta.source}. Regla ${chapter}: ${plural(paragraphs.length, 'párrafo', 'párrafos')}${
        paragraphKeys.length ? ` (${paragraphKeys[0]}–${paragraphKeys.at(-1)})` : ''
      }${guidelines.length ? ` y ${plural(guidelines.length, 'directriz', 'directrices')}` : ''}.`,
      158,
    )
    const crumb = [
      { href: '/', label: 'Inicio' },
      { href: '/reglas/', label: 'Reglas' },
      { href: entry.route, label: `Regla ${chapter}` },
    ]
    const links = []
    if (relatedTopic) {
      links.push(
        `<a class="${secondaryClass}" href="/temas/preguntas/${slugify(`${relatedTopic.id} ${relatedTopic.label}`)}/">Preguntas ${escapeHtml(ofLabel(relatedTopic.label))}</a>`,
      )
    }
    if (relatedTopic && pdfUrl(relatedTopic.rulesPage)) {
      links.push(`<a class="${secondaryClass}" href="${escapeAttribute(pdfUrl(relatedTopic.rulesPage))}" target="_blank" rel="noopener">PDF de las reglas</a>`)
    }
    const paragraphItems = paragraphs.map(({ key, text }) => ({
      id: slugify(key),
      label: key,
      hint: paragraphExcerpt(text, key),
    }))
    const citingQuestions = questionsByChapter.get(chapter) || 0
    const stats = [
      { value: paragraphs.length, label: paragraphs.length === 1 ? 'Párrafo' : 'Párrafos' },
      ...(guidelines.length
        ? [{ value: guidelines.length, label: guidelines.length === 1 ? 'Directriz' : 'Directrices' }]
        : []),
      {
        value: citingQuestions,
        label: citingQuestions === 1 ? 'Pregunta que la cita' : 'Preguntas que la citan',
      },
    ]
    const summaryLines = RULE_SUMMARIES[chapter]
    if (!summaryLines) throw new Error(`rule ${chapter} has no summary in RULE_SUMMARIES`)
    const summarySection = ruleSummary({ chapter, lines: summaryLines, rules })
    const citing = citingTopicEntries({ chapters: chaptersByTopic, topicEntries, counts, chapter })
    const citingSection = citing.length
      ? `\n${topicLinksSection({
        id: 'preguntas-por-tema',
        title: 'Preguntas por tema',
        intro: `Temas del catálogo con preguntas que citan la regla ${chapter}.`,
        entries: citing,
      })}`
      : ''
    const guidelinesSection = guidelines.length
      ? `
      <section class="mt-10" aria-labelledby="directrices">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 id="directrices" class="${sectionTitle}">Directrices</h2>
          <span class="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">${plural(guidelines.length, 'directriz', 'directrices')}</span>
        </div>
        <div class="mt-4 space-y-3">
${guidelines.map((block) => guideline(block, rules)).join('\n')}
        </div>
      </section>`
      : ''

    pages.push({
      route: entry.route,
      lastmod: updated.rules,
      label: entry.label,
      html: layout({
        title,
        description,
        canonical,
        shell,
        jsonLd: [
          breadcrumbData(site, crumb),
          articleData({
            site,
            home,
            shell,
            canonical,
            headline: entry.title,
            description,
            published: rules.meta.generated,
            modified: updated.rules,
            about: { '@type': 'Thing', name: relatedTopic ? relatedTopic.label : `Regla ${chapter}` },
          }),
        ],
        body: `${breadcrumb(crumb)}
${pageHero({ title: entry.title, meta: escapeHtml(rules.meta.source), stats, links })}
${summarySection}
${searchPanel({
    id: `buscar-regla-${chapter}`,
    label: `Buscar en la regla ${chapter}`,
    hint: 'Se queda en esta regla: una palabra o una referencia.',
    placeholder: `por ejemplo «saque» o «${chapter}:5»`,
    index: '/search/reglas.json',
    filter: entry.route,
  })}
      <div class="mt-8 grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-16">
${aside({
    label: 'En esta regla',
    items: paragraphItems,
  })}
        <div class="min-w-0">
          ${mobileIndex({ label: 'En esta regla', items: paragraphItems })}
          <div class="space-y-3">
${paragraphs.map(({ key, ...block }) => ruleParagraph(key, block, rules)).join('\n')}
          </div>${guidelinesSection}
        </div>
      </div>${citingSection}${pager(chapterEntries, entry.route, 'reglas')}`,
        scripts: [SEARCH_SCRIPT],
      }),
    })
  }

  // --- clarifications ---------------------------------------------------
  {
    const route = '/aclaraciones/'
    const canonical = new URL(route, site).href
    const entries = clarificationEntries(rules)
    const headings = entries.filter((entry) => !entry.fragment)
    const official = entries.filter((entry) => /^\d+$/.test(entry.key)).length
    const indexLabel = `Aclaraciones · ${official}`
    const indexItems = headings.map((entry) => {
      const { reference, title } = indexTitle(entry.block.title)
      return {
        id: `aclaracion-${entry.id}`,
        label: reference,
        hint: clip(title, 48),
        depth: /^\d+$/.test(entry.key) ? 0 : 1,
      }
    })
    const title = 'Aclaraciones a las Reglas de Juego IHF'
    const description = clip(
      `${rules.meta.source}: ${plural(official, 'aclaración oficial', 'aclaraciones oficiales')} sobre la interpretación de las reglas.`,
      158,
    )
    const crumb = [
      { href: '/', label: 'Inicio' },
      { href: '/reglas/', label: 'Reglas' },
      { href: route, label: 'Aclaraciones' },
    ]
    pages.push({
      route,
      lastmod: updated.clarifications,
      html: layout({
        title,
        description,
        canonical,
        shell,
        jsonLd: [
          breadcrumbData(site, crumb),
          articleData({
            site,
            home,
            shell,
            canonical,
            headline: title,
            description,
            published: rules.meta.generated,
            modified: updated.clarifications,
          }),
        ],
        body: `${breadcrumb(crumb)}
${pageHero({
    title: 'Aclaraciones a las Reglas de Juego IHF',
    meta: escapeHtml(rules.meta.source),
    stats: [
      { value: official, label: official === 1 ? 'Aclaración oficial' : 'Aclaraciones oficiales' },
    ],
    links: [
      testAction,
      `<a class="${secondaryClass}" href="/reglas/">Reglas de Juego</a>`,
    ],
  })}
${searchPanel({
    id: 'buscar-aclaraciones',
    label: 'Buscar en las aclaraciones',
    hint: 'Escribe una palabra o una referencia: «tiempo muerto», «2:8».',
    placeholder: 'por ejemplo «gestoforma» o «2:8»',
    index: '/search/aclaraciones.json',
  })}
      <div class="mt-8 grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16">
${aside({
    label: indexLabel,
    items: indexItems,
  })}
        <div class="min-w-0">
          ${mobileIndex({
    label: indexLabel,
    items: indexItems,
  })}
          <div class="space-y-3">
${entries.map((entry) => clarification(entry, rules)).join('\n')}
          </div>
        </div>
      </div>`,
        scripts: [SEARCH_SCRIPT],
      }),
    })
  }

  pages.push(...buildLegalPages({ site, shell, lastmod: updated.legal }))

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${home}</loc>
    <lastmod>${updated.home}</lastmod>
  </url>
${pages
    .map(
      (page) => `  <url>
    <loc>${new URL(page.route, site).href}</loc>
    <lastmod>${page.lastmod}</lastmod>
  </url>`,
    )
    .join('\n')}
</urlset>
`

  return { pages, sitemap }
}
