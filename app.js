/* Derde Ronde flashcards — no build step, no dependencies. */
(() => {
  'use strict';

  const MANIFEST_URL = 'data/chapters.json';
  const RANDOM_COUNT = 25;
  // A missed card comes back after this many other cards (plus a little randomness),
  // so it isn't shown again immediately unless it's the only one left.
  const REQUEUE_GAP_MIN = 3;
  const REQUEUE_GAP_JITTER = 3;

  // Chapter files may come from different chats, so accept many key names.
  const FRONT_KEYS = ['front', 'dutch', 'nl', 'nederlands', 'term', 'word', 'woord', 'question', 'prompt'];
  const BACK_KEYS = ['back', 'english', 'en', 'engels', 'translation', 'definition', 'meaning', 'answer'];
  const NOTE_KEYS = ['notes', 'note', 'example', 'voorbeeld', 'hint', 'context', 'explanation'];
  const CARD_LIST_KEYS = ['cards', 'flashcards', 'vocabulary', 'vocab', 'words', 'items', 'entries'];

  const $ = (id) => document.getElementById(id);

  let chapters = [];      // [{ id, title, cards: [{ id, front, back, notes, chapterTitle }] }]
  let labels = { front: 'Dutch', back: 'English' };
  let lastDeck = [];      // the deck used for the most recent session, for "Same set again"
  let session = null;

  // ---------- Loading ----------

  function pick(obj, keys) {
    for (const k of keys) {
      for (const actual of Object.keys(obj)) {
        if (actual.toLowerCase() === k && obj[actual] != null && String(obj[actual]).trim() !== '') {
          return String(obj[actual]).trim();
        }
      }
    }
    return '';
  }

  function extractCardArray(data) {
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object') {
      for (const k of CARD_LIST_KEYS) if (Array.isArray(data[k])) return data[k];
      // Fall back to the first array property we find.
      for (const v of Object.values(data)) if (Array.isArray(v)) return v;
    }
    return [];
  }

  function normalizeCards(raw, chapterId, chapterTitle) {
    const out = [];
    extractCardArray(raw).forEach((item, i) => {
      let front = '', back = '', notes = '', type = '', forms = '', flag = false;
      if (Array.isArray(item)) {
        [front, back, notes] = item.map((x) => (x == null ? '' : String(x).trim()));
      } else if (item && typeof item === 'object') {
        front = pick(item, FRONT_KEYS);
        back = pick(item, BACK_KEYS);
        notes = pick(item, NOTE_KEYS);
        type = pick(item, ['type', 'pos', 'word_type']);
        forms = pick(item, ['irregular_forms', 'forms']);
        flag = item.check_meaning === true;
        // Put de/het in front of nouns so the article gets practised too.
        const article = pick(item, ['article', 'lidwoord']).toLowerCase();
        if (front && article && !front.toLowerCase().startsWith(article + ' ')) {
          front = `${article} ${front}`;
        }
        if (item.separable === true && !/separable/i.test(notes + forms)) {
          type = type ? `${type}, separable` : 'separable';
        }
      }
      if (front && back) {
        out.push({ id: `${chapterId}#${i}`, front, back, notes, type, forms, flag, chapterTitle });
      }
    });
    return out;
  }

  async function fetchJSON(url) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res.json();
  }

  async function loadAll() {
    const manifest = await fetchJSON(MANIFEST_URL);
    if (manifest.frontLabel) labels.front = manifest.frontLabel;
    if (manifest.backLabel) labels.back = manifest.backLabel;
    const entries = Array.isArray(manifest) ? manifest : manifest.chapters || [];

    const problems = [];
    const loaded = await Promise.all(entries.map(async (entry, idx) => {
      const e = typeof entry === 'string' ? { file: entry } : (entry || {});
      if (!e.file) { problems.push(`chapters.json entry ${idx + 1} has no "file"`); return null; }
      const file = e.file.includes('/') ? e.file : `data/${e.file}`;
      try {
        const data = await fetchJSON(file);
        const title = e.title || (data && !Array.isArray(data) && (data.title || data.chapter_title || data.name))
          || e.file.replace(/\.json$/i, '');
        const id = e.id || `ch${idx}`;
        const cards = normalizeCards(data, id, title);
        if (!cards.length) problems.push(`${e.file}: no cards found`);
        return { id, title, cards };
      } catch (err) {
        problems.push(err.message);
        return null;
      }
    }));

    chapters = loaded.filter((c) => c && c.cards.length);
    if (problems.length) showError(`Some chapters couldn't load: ${problems.join('; ')}`);
  }

  function showError(msg) {
    const el = $('load-error');
    el.textContent = msg;
    el.hidden = false;
  }

  // ---------- Home ----------

  function renderHome() {
    $('dir-front-label').textContent = `${labels.front} → ${labels.back}`;
    $('dir-back-label').textContent = `${labels.back} → ${labels.front}`;

    const saved = localStorage.getItem('direction');
    if (saved) {
      const r = document.querySelector(`input[name="direction"][value="${saved}"]`);
      if (r) r.checked = true;
    }

    const list = $('chapter-list');
    list.replaceChildren();
    if (!chapters.length) {
      const li = document.createElement('li');
      li.className = 'hint';
      li.textContent = 'No chapters yet. Add a JSON file to data/ and list it in data/chapters.json.';
      list.append(li);
    }
    for (const ch of chapters) {
      const li = document.createElement('li');
      const label = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = ch.id;
      cb.addEventListener('change', updateHomeButtons);
      const title = document.createElement('span');
      title.className = 'title';
      title.textContent = ch.title;
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = `${ch.cards.length} cards`;
      label.append(cb, title, count);
      li.append(label);
      list.append(li);
    }
    updateHomeButtons();
  }

  function selectedChapterIds() {
    return [...document.querySelectorAll('#chapter-list input:checked')].map((cb) => cb.value);
  }

  function updateHomeButtons() {
    const sel = selectedChapterIds();
    const n = chapters.filter((c) => sel.includes(c.id)).reduce((s, c) => s + c.cards.length, 0);
    $('start-chapters').disabled = !n;
    $('start-chapters').textContent = n ? `Study selected (${n} cards)` : 'Study selected';
    $('start-random').disabled = !chapters.length;
    const boxes = document.querySelectorAll('#chapter-list input');
    $('toggle-all').textContent = boxes.length && sel.length === boxes.length ? 'Select none' : 'Select all';
  }

  function currentDirection() {
    return document.querySelector('input[name="direction"]:checked')?.value || 'front';
  }

  // ---------- Session ----------

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function startSession(deck) {
    if (!deck.length) return;
    lastDeck = deck;
    const direction = currentDirection();
    session = {
      queue: shuffle(deck).map((card) => ({
        card,
        // In mixed mode each card gets a fixed random side for the whole session.
        showBack: direction === 'back' || (direction === 'mixed' && Math.random() < 0.5),
      })),
      total: deck.length,
      mastered: 0,
      misses: new Map(),
      current: null,
      flipped: false,
    };
    show('study');
    nextCard();
  }

  function nextCard() {
    if (!session.queue.length) return finishSession();
    session.current = session.queue.shift();
    session.flipped = false;
    renderCard();
  }

  function renderCard() {
    const { card, showBack } = session.current;
    $('card-chapter').textContent = [card.chapterTitle, card.type].filter(Boolean).join(' · ');
    $('card-front').textContent = showBack ? card.back : card.front;
    $('card-back').textContent = showBack ? card.front : card.back;
    $('card-forms').textContent = card.forms;
    $('card-notes').textContent = card.notes;

    const f = session.flipped;
    $('card-divider').hidden = !f;
    $('card-back').hidden = !f;
    $('card-forms').hidden = !f || !card.forms;
    $('card-notes').hidden = !f || !card.notes;
    $('card-flag').hidden = !f || !card.flag;
    $('card-tap').hidden = f;
    $('grade').hidden = !f;

    const misses = session.misses.get(card.id) || 0;
    $('progress-text').textContent =
      `${session.mastered} / ${session.total} learned` + (misses ? ` · missed ${misses}×` : '');
    $('progress-bar').style.width = `${(session.mastered / session.total) * 100}%`;
  }

  function flip() {
    if (!session || session.flipped) return;
    session.flipped = true;
    renderCard();
  }

  function grade(correct) {
    if (!session || !session.flipped) return;
    const item = session.current;
    if (correct) {
      session.mastered++;
    } else {
      session.misses.set(item.card.id, (session.misses.get(item.card.id) || 0) + 1);
      const gap = REQUEUE_GAP_MIN + Math.floor(Math.random() * REQUEUE_GAP_JITTER);
      session.queue.splice(Math.min(gap, session.queue.length), 0, item);
    }
    nextCard();
  }

  function finishSession() {
    const missedCards = lastDeck
      .filter((c) => session.misses.has(c.id))
      .sort((a, b) => session.misses.get(b.id) - session.misses.get(a.id));

    const firstTry = session.total - missedCards.length;
    $('done-summary').textContent =
      `${session.total} cards learned · ${firstTry} right on the first try`;

    const list = $('missed-list');
    list.replaceChildren();
    for (const c of missedCards) {
      const li = document.createElement('li');
      const pair = document.createElement('span');
      pair.className = 'pair';
      const b = document.createElement('b');
      b.textContent = c.front;
      const s = document.createElement('span');
      s.textContent = ` — ${c.back}`;
      pair.append(b, s);
      const tries = document.createElement('span');
      tries.className = 'tries';
      tries.textContent = `missed ${session.misses.get(c.id)}×`;
      li.append(pair, tries);
      list.append(li);
    }
    $('missed-panel').hidden = !missedCards.length;
    $('retry-missed').onclick = () => startSession(missedCards);

    session = null;
    show('done');
  }

  // ---------- Navigation & input ----------

  function show(screen) {
    for (const id of ['home', 'study', 'done']) $(id).hidden = id !== screen;
    window.scrollTo(0, 0);
  }

  function bind() {
    document.querySelectorAll('input[name="direction"]').forEach((r) =>
      r.addEventListener('change', () => localStorage.setItem('direction', currentDirection())));

    $('toggle-all').addEventListener('click', () => {
      const boxes = [...document.querySelectorAll('#chapter-list input')];
      const allOn = boxes.every((b) => b.checked);
      boxes.forEach((b) => { b.checked = !allOn; });
      updateHomeButtons();
    });

    $('start-chapters').addEventListener('click', () => {
      const sel = selectedChapterIds();
      startSession(chapters.filter((c) => sel.includes(c.id)).flatMap((c) => c.cards));
    });

    $('start-random').addEventListener('click', () => {
      const all = chapters.flatMap((c) => c.cards);
      startSession(shuffle(all).slice(0, RANDOM_COUNT));
    });

    $('card').addEventListener('click', flip);
    $('right').addEventListener('click', () => grade(true));
    $('wrong').addEventListener('click', () => grade(false));

    $('quit').addEventListener('click', () => {
      if (session && session.mastered > 0 && !confirm('Quit this session?')) return;
      session = null;
      show('home');
    });
    $('restart').addEventListener('click', () => startSession(lastDeck));
    $('home-btn').addEventListener('click', () => show('home'));

    document.addEventListener('keydown', (e) => {
      if (!session || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        flip();
      } else if (e.key === 'ArrowRight' || e.key === '2') {
        grade(true);
      } else if (e.key === 'ArrowLeft' || e.key === '1') {
        grade(false);
      }
    });
  }

  // ---------- Boot ----------

  bind();
  loadAll()
    .catch((err) => showError(`Couldn't load chapters: ${err.message}`))
    .finally(renderHome);
})();
