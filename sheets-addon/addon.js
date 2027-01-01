// Language switch for the Fórmulas LatAm pages (ES / PT / EN).
(() => {
  const root = document.documentElement;
  const buttons = document.querySelectorAll('[data-set-lang]');
  const titles = JSON.parse(root.dataset.titles || '{}');
  const apply = (lang) => {
    root.dataset.lang = lang;
    root.lang = lang === 'pt' ? 'pt-BR' : lang;
    if (titles[lang]) document.title = titles[lang];
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)));
  };
  let saved = null;
  try { saved = localStorage.getItem('feithapps-lang'); } catch (e) {}
  const nav = (navigator.language || 'es').toLowerCase();
  const guess = nav.startsWith('pt') ? 'pt' : nav.startsWith('en') ? 'en' : 'es';
  apply(['es', 'pt', 'en'].includes(saved) ? saved : guess);
  buttons.forEach((b) => b.addEventListener('click', () => {
    apply(b.dataset.setLang);
    try { localStorage.setItem('feithapps-lang', b.dataset.setLang); } catch (e) {}
  }));
})();
