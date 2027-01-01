// Feith Apps catalogue: search + category filter + pagination over window.FEITH_APPS.
// Trilingual: every visible string is rendered as <span lang="es">…</span><span lang="en">…</span><span lang="pt">…</span>
// and the existing CSS shows only the active language. Search uses the active language.
(() => {
  const PER_PAGE = 12;
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const grid = $('cat-rejilla'), count = $('cat-cuenta'), pager = $('cat-paginas');
  const filters = $('cat-filtros'), empty = $('cat-vacio'), input = $('cat-q');
  const dialog = $('cat-detalle'), detail = $('det-in');
  if (!grid) return;

  const CATS = {
    all: ['Todas', 'All', 'Todos'],
    tools: ['Herramientas', 'Tools', 'Ferramentas'],
    money: ['Dinero', 'Money', 'Dinheiro'],
    business: ['Negocio', 'Business', 'Negócios'],
    health: ['Salud y sueño', 'Health & sleep', 'Saúde e sono'],
    music: ['Música', 'Music', 'Música'],
    photo: ['Foto', 'Photo', 'Foto'],
    home: ['Hogar y ocio', 'Home & leisure', 'Casa e lazer'],
  };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // pt falls back to es when a string has no Portuguese yet
  const bi = (es, en, pt) => `<span lang="es">${esc(es)}</span><span lang="en">${esc(en)}</span><span lang="pt">${esc(pt ?? es)}</span>`;
  const biObj = (o) => bi(o.es, o.en, o.pt);
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const lang = () => (['en', 'pt'].includes(root.dataset.lang) ? root.dataset.lang : 'es');
  const LI = { es: 0, en: 1, pt: 2 };

  // Data, plus any legacy HTML cards other tools may still append to the section.
  const apps = (window.FEITH_APPS || []).slice();
  const known = new Set(apps.map((a) => a.slug));
  document.querySelectorAll('#google-play .play-tarjeta--app').forEach((card) => {
    const pair = (el) => {
      if (!el) return { es: '', en: '', pt: '' };
      const es = el.querySelector('[lang="es"]'), en = el.querySelector('[lang="en"]');
      return es ? { es: es.textContent.trim(), en: (en || es).textContent.trim() } : { es: el.textContent.trim(), en: el.textContent.trim() };
    };
    const priv = card.querySelector('a[href*="priva"]');
    const slug = priv ? priv.getAttribute('href').split('/')[0] : '';
    if (slug && !known.has(slug)) {
      const play = card.querySelector('a[href*="play.google.com"]');
      const m = /--app:\s*([\d ]+)/.exec(card.getAttribute('style') || '');
      const shots = {};
      card.querySelectorAll('.play-movil img').forEach((i) => { shots[i.lang] = { src: i.getAttribute('src'), alt: i.alt }; });
      apps.push({
        slug, name: (card.querySelector('h3') || {}).textContent || slug,
        icon: (card.querySelector('.app-icono') || {}).getAttribute?.('src') || '',
        color: m ? m[1].trim() : '0 230 118', tagline: pair(card.querySelector('.lead')),
        features: [...card.querySelectorAll('.app-rasgos li')].map(pair),
        privacy: priv.getAttribute('href'), shots, live: !!play,
        pkg: play ? (/id=([\w.]+)/.exec(play.href) || [])[1] : '', category: 'tools',
      });
      known.add(slug);
    }
    card.remove();
  });

  // Search index per language
  apps.forEach((a) => {
    const cat = CATS[a.category] || CATS.tools;
    a._idx = {
      es: norm([a.name, a.tagline.es, cat[0], ...a.features.map((f) => f.es)].join(' ')),
      en: norm([a.name, a.tagline.en, cat[1], ...a.features.map((f) => f.en)].join(' ')),
      pt: norm([a.name, a.tagline.pt || a.tagline.es, cat[2], ...a.features.map((f) => f.pt || f.es)].join(' ')),
    };
  });

  const state = { q: '', cat: 'all', page: 1 };

  // Apps per row (4/3/2/1), capped by the available width, remembered in localStorage
  const view = $('cat-vista');
  const VIEW_LABELS = { 4: ['4 apps por fila', '4 apps per row', '4 apps por linha'], 3: ['3 apps por fila', '3 apps per row', '3 apps por linha'], 2: ['2 apps por fila', '2 apps per row', '2 apps por linha'], 1: ['1 app por fila', '1 app per row', '1 app por linha'] };
  const mq = [[4, '(min-width: 74.01rem)'], [3, '(min-width: 54.01rem)'], [2, '(min-width: 0px)']].map(([n, q]) => [n, matchMedia(q)]);
  const maxCols = () => mq.find(([, m]) => m.matches)[0];
  let chosen = null;
  try { chosen = Number(localStorage.getItem('feithapps-cols')) || null; } catch (e) {}
  let cols = 4;
  const applyCols = () => {
    const max = maxCols();
    const def = max === 2 && !matchMedia('(min-width: 36.01rem)').matches ? 1 : max;
    cols = Math.min(chosen || def, max);
    grid.dataset.cols = String(cols);
    view.querySelectorAll('[data-cols]').forEach((b) => {
      const n = Number(b.dataset.cols);
      b.hidden = n > max;
      b.setAttribute('aria-pressed', String(n === cols));
    });
  };

  // Category chips (only categories that have apps)
  const used = new Set(apps.map((a) => a.category));
  filters.innerHTML = Object.entries(CATS)
    .filter(([k]) => k === 'all' || used.has(k))
    .map(([k, [es, en, pt]]) => {
      const n = k === 'all' ? apps.length : apps.filter((a) => a.category === k).length;
      return `<button type="button" class="cat-chip" data-cat="${k}" aria-pressed="${k === 'all'}">${bi(es, en, pt)} <span class="cat-chip-n num" aria-hidden="true">${n}</span></button>`;
    }).join('');

  const playUrl = (a) => `https://play.google.com/store/apps/details?id=${encodeURIComponent(a.pkg)}`;

  const card = (a, i) => {
    const cat = CATS[a.category] || CATS.tools;
    const chips = a.features.map((f) => `<li>${biObj(f)}</li>`).join('');
    const shot = (l) => `<img lang="${l}" src="${esc(a.shots[l].src)}" width="600" height="1333" alt="${esc(a.shots[l].alt)}" loading="lazy" decoding="async">`;
    const phone = cols === 1 && a.shots && a.shots.es && a.shots.en
      ? `<figure class="cat-movil">${shot('es')}${shot('en')}</figure>` : '';
    const store = a.live
      ? `<a class="btn cat-play" href="${playUrl(a)}" target="_blank" rel="noopener">${bi('Descargar en Google Play', 'Get it on Google Play', 'Baixar no Google Play')}<span class="sr"> (${esc(a.name)})</span></a>`
      : `<span class="cat-pronto"><span class="app-pronto-punto" aria-hidden="true"></span>${bi('Próximamente', 'Coming soon', 'Em breve')}<span class="sr"> (${esc(a.name)})</span></span>`;
    return `<li class="cat-app${a.live ? ' cat-app--live' : ''}" style="--app: ${esc(a.color)}">
      <article class="cat-tarjeta" aria-labelledby="app-${esc(a.slug)}">
       <div class="cat-cuerpo">
        <div class="cat-cabeza">
          <img class="cat-icono" src="${esc(a.icon)}" width="64" height="64" alt="" loading="lazy" decoding="async">
          <div>
            <h3 id="app-${esc(a.slug)}">${esc(a.name)}</h3>
            <p class="cat-tipo">${bi(cat[0], cat[1], cat[2])}${a.live ? ` · <span class="cat-vivo">${bi('En Google Play', 'On Google Play', 'No Google Play')}</span>` : ''}</p>
          </div>
        </div>
        <p class="cat-lema">${biObj(a.tagline)}</p>
        <ul class="cat-rasgos">${chips}</ul>
        <div class="cat-acciones">
          ${store}
          <div class="cat-enlaces">
            <a href="${esc(a.privacy)}">${bi('Privacidad', 'Privacy', 'Privacidade')}<span class="sr"> (${esc(a.name)})</span></a>
            <button type="button" data-detalle="${i}" aria-haspopup="dialog">${bi('Ver detalles', 'Details', 'Ver detalhes')}<span class="sr"> (${esc(a.name)})</span></button>
          </div>
        </div>
       </div>
       ${phone}
      </article>
    </li>`;
  };

  let current = [];
  const filtered = () => {
    const q = norm(state.q.trim());
    const words = q ? q.split(/\s+/) : [];
    const l = lang();
    return apps.filter((a) => (state.cat === 'all' || a.category === state.cat)
      && words.every((w) => a._idx[l].includes(w)));
  };

  const pageList = (n, p) => {
    if (n <= 7) return Array.from({ length: n }, (_, i) => i + 1);
    const out = [1];
    const lo = Math.max(2, p - 1), hi = Math.min(n - 1, p + 1);
    if (lo > 2) out.push('…');
    for (let i = lo; i <= hi; i++) out.push(i);
    if (hi < n - 1) out.push('…');
    out.push(n);
    return out;
  };

  const render = (focusGrid) => {
    current = filtered();
    const pages = Math.max(1, Math.ceil(current.length / PER_PAGE));
    state.page = Math.min(Math.max(1, state.page), pages);
    const from = (state.page - 1) * PER_PAGE;
    const slice = current.slice(from, from + PER_PAGE);
    grid.innerHTML = slice.map((a) => card(a, apps.indexOf(a))).join('');
    empty.hidden = current.length > 0;

    const total = current.length;
    count.innerHTML = total
      ? (total === 1 ? bi('1 app', '1 app') : bi(`${from + 1}–${from + slice.length} de ${total} apps`, `${from + 1}–${from + slice.length} of ${total} apps`, `${from + 1}–${from + slice.length} de ${total} apps`))
      : bi('0 apps', '0 apps');

    if (pages <= 1) { pager.innerHTML = ''; }
    else {
      const prev = `<button type="button" class="cat-pag cat-pag--flecha" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}><span aria-hidden="true">←</span> ${bi('Anterior', 'Prev', 'Anterior')}</button>`;
      const next = `<button type="button" class="cat-pag cat-pag--flecha" data-page="${state.page + 1}" ${state.page === pages ? 'disabled' : ''}>${bi('Siguiente', 'Next', 'Próxima')} <span aria-hidden="true">→</span></button>`;
      const nums = pageList(pages, state.page).map((p) => (p === '…'
        ? '<span class="cat-pag-gap" aria-hidden="true">…</span>'
        : `<button type="button" class="cat-pag num" data-page="${p}" ${p === state.page ? 'aria-current="page"' : ''}><span class="sr">${bi('Página ', 'Page ', 'Página ')}</span>${p}</button>`)).join('');
      pager.innerHTML = `${prev}<div class="cat-pag-nums">${nums}</div>${next}`;
    }
    if (focusGrid) {
      $('google-play').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      grid.focus({ preventScroll: true });
    }
  };

  // Events
  view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cols]');
    if (!b) return;
    chosen = Number(b.dataset.cols);
    try { localStorage.setItem('feithapps-cols', String(chosen)); } catch (e2) {}
    applyCols(); render(false);
  });
  mq.forEach(([, m]) => m.addEventListener('change', () => { const before = cols; applyCols(); if (cols !== before) render(false); }));
  let t;
  input.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => { state.q = input.value; state.page = 1; render(false); }, 80);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && input.value) { input.value = ''; state.q = ''; state.page = 1; render(false); } });
  filters.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    state.cat = b.dataset.cat; state.page = 1;
    filters.querySelectorAll('[data-cat]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    render(false);
  });
  pager.addEventListener('click', (e) => {
    const b = e.target.closest('[data-page]');
    if (!b || b.disabled) return;
    state.page = Number(b.dataset.page);
    render(true);
  });
  $('cat-limpiar').addEventListener('click', () => {
    input.value = ''; state.q = ''; state.cat = 'all'; state.page = 1;
    filters.querySelectorAll('[data-cat]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.cat === 'all')));
    render(false); input.focus();
  });

  // Detail dialog (screenshot is only loaded when opened)
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-detalle]');
    if (!b) return;
    const a = apps[Number(b.dataset.detalle)];
    const shot = (l) => (a.shots && a.shots[l]
      ? `<img lang="${l}" src="${esc(a.shots[l].src)}" width="600" height="1333" alt="${esc(a.shots[l].alt)}" decoding="async">` : '');
    const store = a.live
      ? `<a class="btn btn--claro" href="${playUrl(a)}" target="_blank" rel="noopener">${bi('Descargar en Google Play', 'Get it on Google Play', 'Baixar no Google Play')}</a>`
      : `<span class="cat-pronto"><span class="app-pronto-punto" aria-hidden="true"></span>${bi('Próximamente en Google Play', 'Coming soon to Google Play', 'Em breve no Google Play')}</span>`;
    detail.innerHTML = `
      <button type="button" class="det-cerrar" data-cerrar>${'<span aria-hidden="true">×</span>'}<span class="sr">${bi('Cerrar', 'Close', 'Fechar')}</span></button>
      <div class="det-texto">
        <div class="cat-cabeza">
          <img class="cat-icono" src="${esc(a.icon)}" width="64" height="64" alt="">
          <h3 id="det-h">${esc(a.name)}</h3>
        </div>
        <p class="det-lema">${biObj(a.tagline)}</p>
        <ul class="cat-rasgos">${a.features.map((f) => `<li>${biObj(f)}</li>`).join('')}</ul>
        <div class="det-acciones">${store}<a class="btn btn--borde" href="${esc(a.privacy)}">${bi('Privacidad', 'Privacy', 'Privacidade')}</a></div>
      </div>
      ${a.shots && (a.shots.es || a.shots.en) ? `<figure class="det-movil">${shot('es')}${shot('en')}</figure>` : ''}`;
    dialog.style.setProperty('--app', a.color);
    dialog.showModal();
    detail.querySelector('[data-cerrar]').focus();
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-cerrar]')) dialog.close();
  });

  // Language toggle: update placeholder and re-run the search in the new language
  const syncLang = () => {
    const l = LI[lang()];
    input.placeholder = input.dataset[['phEs', 'phEn', 'phPt'][l]] || input.dataset.phEs;
    view.querySelectorAll('[data-cols]').forEach((b) => {
      const label = VIEW_LABELS[b.dataset.cols][l];
      b.setAttribute('aria-label', label); b.title = label;
    });
    render(false);
  };
  new MutationObserver(syncLang).observe(root, { attributes: true, attributeFilter: ['data-lang'] });
  applyCols();
  syncLang();
})();
