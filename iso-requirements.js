(() => {
  const search = document.getElementById('iso-search');
  const category = document.getElementById('iso-category');
  const cards = Array.from(document.querySelectorAll('.iso-card'));
  const count = document.getElementById('iso-count');
  const empty = document.getElementById('iso-empty');
  const normalize = value => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, ' ');
  const index = cards.map(card => normalize(card.textContent + ' ' + card.dataset.keywords));
  function filter() {
    const terms = normalize(search.value).split(' ').filter(Boolean);
    let visible = 0;
    cards.forEach((card, i) => {
      const match = (category.value === 'all' || card.dataset.topic === category.value) &&
        terms.every(term => index[i].includes(term));
      card.hidden = !match;
      if (match) visible++;
    });
    count.textContent = visible + (visible === 1 ? ' topic' : ' topics');
    empty.hidden = visible !== 0;
  }
  search.addEventListener('input', filter);
  category.addEventListener('change', filter);
  document.getElementById('iso-clear').addEventListener('click', () => {
    search.value = '';
    category.value = 'all';
    filter();
    search.focus();
  });
  filter();
})();