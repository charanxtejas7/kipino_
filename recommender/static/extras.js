(() => {
  const $ = id => document.getElementById(id);
  const ACTIVITIES = window.KIPINO_ACTIVITIES || [];
  const authUser = () => window.KIPINO_AUTH_USER || localStorage.getItem('kipino_auth_user') || '';
  const nsPrefix = () => 'kipino_' + (authUser() ? authUser() + '_' : '');
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(nsPrefix() + k);
        if (v !== null) return JSON.parse(v);
        if (authUser()) {
          const guestV = localStorage.getItem('kipino_' + k);
          if (guestV !== null) {
            localStorage.setItem(nsPrefix() + k, guestV);
            return JSON.parse(guestV);
          }
        }
        return d;
      } catch { return d; }
    },
    set(k, v) { localStorage.setItem(nsPrefix() + k, JSON.stringify(v)); }
  };
  const today = () => new Date().toLocaleDateString('en-CA');
  const points = () => store.get('points', 0);
  const addPoints = n => { store.set('points', points() + n); updatePoints(); };
  function updatePoints() {
    const p = points();
    if ($('myPoints')) $('myPoints').textContent = p + ' XP';
    if ($('myPointsRow')) $('myPointsRow').textContent = p + ' XP';
    if ($('rankTitle')) {
      const rank = p >= 500 ? 'LVL 5 // MAIN CHARACTER'
        : p >= 300 ? 'LVL 4 // IRL LEGEND'
        : p >= 150 ? 'LVL 3 // CERTIFIED GRASS TOUCHER'
        : p >= 50 ? 'LVL 2 // SIDE-QUEST REGULAR'
        : 'LVL 1 // DOOMSCROLL SURVIVOR';
      $('rankTitle').textContent = rank;
    }
  }
  const now = new Date();
  if ($('todayLabel')) $('todayLabel').textContent = now.toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'}).toUpperCase();

  // Random rotating quote & pro tip on every refresh (avoids repeating last 3)
  function pickFresh(pool, storeKey) {
    const recent = store.get(storeKey, []);
    const avail = pool.map((_, i) => i).filter(i => !recent.includes(i));
    const idx = avail.length ? avail[Math.floor(Math.random() * avail.length)] : Math.floor(Math.random() * pool.length);
    store.set(storeKey, [...recent.slice(-2), idx]);
    return pool[idx];
  }
  const QUOTES = [
    '“Touch grass,<br>hit a gig,<br>or try something new.”',
    '“Close the feed.<br>Main characters<br>live IRL.”',
    '“Less scrolling.<br>More weird<br>side quests.”',
    '“Your feed can wait.<br>Go make<br>something real.”',
    '“Close the tabs.<br>Open a sketchbook<br>or a door.”',
    '“Plot twist:<br>the best stories<br>happen IRL.”',
    '“One real-world hour<br>beats 100 reels<br>every time.”',
  ];
  const PRO_TIPS = [
    'Too lazy to click chips? Hit any Mood Preset above — it auto-picks your loadout and loads activities in one shot.',
    'Tap "Start IRL session" on any card, go do it for real, and claim +10 XP when you get back.',
    'Indecisive? Spin the Fate Wheel in section 02 and commit to whatever it lands on — zero overthinking.',
    'Check Live Radar (03) for concerts, open mics, and flea markets happening in your city this month.',
    'With friends? Drop 3 ideas in the Co-op Board (05) and let everyone vote instead of arguing in the group chat.',
    'Pick "Drained" energy in the Filter Lab when your social battery is at 1% — we’ll only show zero-effort resets.',
    'Knock out all 3 Daily Quests in section 06 for +150 XP and keep your daily streak alive.',
  ];
  if ($('asideQuote')) $('asideQuote').innerHTML = pickFresh(QUOTES, 'recent_quotes');
  if ($('proTipText')) $('proTipText').textContent = pickFresh(PRO_TIPS, 'recent_tips');

  // 1. Mood presets predetermine IRL interests, energy (5 levels), time, setting, group, budget
  const MOOD_PRESETS = {
    rot:        { time: 30, interests: ['Chill', 'Music', 'Books'],      energy: 'drained', budget: 0,   setting: 'indoor',  group: 'solo',  label: 'PRESET // Rot Mode: Chill + Music + Books · 30m · Drained' },
    hyperfocus: { time: 30, interests: ['Mind', 'Learn', 'Books'],       energy: 'medium',  budget: 0,   setting: 'indoor',  group: 'solo',  label: 'PRESET // Hyperfocus: Mind + Learn + Books · 30m' },
    grass:      { time: 45, interests: ['Outdoors', 'Active', 'Chill'],  energy: 'low',     budget: 100, setting: 'outdoor', group: 'solo',  label: 'PRESET // Touch Grass: Outdoors + Active + Chill · 45m' },
    coop:       { time: 60, interests: ['Social', 'Foodie', 'Creative'], energy: 'high',    budget: 500, setting: 'any',     group: 'group', label: 'PRESET // Co-op Chaos: Social + Foodie + Creative · 60m' },
    mainchar:   { time: 30, interests: ['Creative', 'Outdoors', 'Music'],energy: 'low',     budget: 500, setting: 'any',     group: 'solo',  label: 'PRESET // Main Character: Creative + Outdoors + Music · 30m' },
    dopamine:   { time: 20, interests: ['Active', 'Music'],              energy: 'hyper',   budget: 0,   setting: 'any',     group: 'solo',  label: 'PRESET // Dopamine Hit: Active + Music · 20m' },
  };

  document.querySelectorAll('.mood-option').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mood-option').forEach(x => x.classList.remove('chosen'));
      btn.classList.add('chosen');
      const preset = MOOD_PRESETS[btn.dataset.mood];
      if (!preset) return;
      if ($('presetBadge')) $('presetBadge').textContent = preset.label;
      if (window.kipinoApplyPreset) window.kipinoApplyPreset(preset);
    });
  });

  // 2. Metro City Live Radar — in-person events, rolling today -> next month same date
  const cityDateEl = $('cityDate');
  const cityTabsEl = $('cityTabs');
  const cityGridEl = $('cityEventsGrid');
  const cityPrevBtn = $('cityPrev');
  const cityNextBtn = $('cityNext');
  const cityResuggestBtn = $('cityResuggest');
  const cityPageInfo = $('cityPageInfo');
  const citySyncBtn = $('citySyncLoadout');
  let activeCity = localStorage.getItem('kipino_city') || 'all';
  let useLoadoutFilter = false;
  let cityPage = 0;
  let cityPool = [];
  const CITY_PAGE_SIZE = 10;
  const CULTURE_CATS = new Set(['Creative', 'Foodie', 'Books', 'Music', 'Learn']);

  if (cityDateEl && cityTabsEl && cityGridEl) {
    cityTabsEl.querySelectorAll('[data-city]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.city === activeCity)));
    window.kipinoSetCityChip?.(activeCity);
    const iso = d => d.toLocaleDateString('en-CA');
    const fmtShort = d => d.toLocaleDateString(undefined, {month:'short', day:'numeric'}).toUpperCase();
    let lastWindowStart = '', windowEndIso = '';

    function syncCityWindow() {
      const startD = new Date();
      const nextY = startD.getFullYear() + (startD.getMonth() === 11 ? 1 : 0);
      const nextM = (startD.getMonth() + 1) % 12;
      const maxDay = new Date(nextY, nextM + 1, 0).getDate();
      const endD = new Date(nextY, nextM, Math.min(startD.getDate(), maxDay));
      const startIso = iso(startD);
      windowEndIso = iso(endD);
      cityDateEl.min = startIso;
      cityDateEl.max = windowEndIso;
      if (!cityDateEl.value || cityDateEl.value < startIso || cityDateEl.value > windowEndIso || (lastWindowStart && cityDateEl.value === lastWindowStart && lastWindowStart !== startIso)) {
        cityDateEl.value = startIso;
      }
      lastWindowStart = startIso;
      if ($('cityWindowTag')) $('cityWindowTag').textContent = `${fmtShort(startD)} – ${fmtShort(endD)}`;
    }

    function buildCityPool() {
      syncCityWindow();
      const targetIso = cityDateEl.value;
      const seenTitles = new Set();
      const L = useLoadoutFilter ? window.kipinoGetLoadout?.() : null;
      let raw = ACTIVITIES.filter(a => {
        if (!a.city) return false;
        if (seenTitles.has(a.title)) return false;
        seenTitles.add(a.title);
        if (activeCity !== 'all' && a.city !== activeCity) return false;
        if (a.event_date) {
          const end = a.event_end_date || a.event_date;
          if (a.event_date > windowEndIso || end < targetIso) return false;
        }
        if (L) {
          if (a.duration > L.time || a.cost > L.budget) return false;
          if (L.setting !== 'any' && a.setting !== L.setting) return false;
          if (a.group !== 'both' && a.group !== L.group) return false;
        }
        return true;
      });
      if (L) {
        raw = raw.sort((a, b) => {
          const score = x => {
            let s = 0;
            if (L.interests?.length) s += x.categories.filter(c => L.interests.includes(c)).length * 3;
            if (L.energy && x.energy === L.energy) s += 2;
            return s;
          };
          return score(b) - score(a);
        });
      }
      // Guarantee >=3 year-round free any-day events + >=2 ticketed events in the first 10
      const freeAnyDay = raw.filter(a => !a.event_date && a.cost === 0);
      const ticketed = raw.filter(a => Boolean(a.event_url) && (a.event_date || a.cost > 0));
      const others = raw.filter(a => !freeAnyDay.includes(a) && !ticketed.includes(a));
      const picked = new Set();
      const firstBatch = [];
      const take = (arr, n) => {
        for (const item of arr) {
          if (firstBatch.length >= 10 || n <= 0) break;
          if (!picked.has(item.id)) {
            picked.add(item.id);
            firstBatch.push(item);
            n--;
          }
        }
      };
      take(freeAnyDay, 3);
      take(ticketed, 2);
      take(others, 5);
      take(raw, 10 - firstBatch.length);
      return firstBatch;
    }

    function renderCityPage() {
      const total = cityPool.length;
      const startIdx = cityPage * CITY_PAGE_SIZE;
      const list = cityPool.slice(startIdx, startIdx + CITY_PAGE_SIZE);

      if (cityPrevBtn) cityPrevBtn.disabled = (cityPage === 0);
      if (cityNextBtn) cityNextBtn.disabled = (startIdx + CITY_PAGE_SIZE >= total);
      if (cityPageInfo) {
        cityPageInfo.textContent = total ? `${startIdx + 1}–${Math.min(startIdx + CITY_PAGE_SIZE, total)} of ${total}` : '0 results';
      }

      if (!list.length) {
        cityGridEl.innerHTML = '<div class="empty"><p>No events found for that date — try an earlier date or All 6 Cities.</p></div>';
        return;
      }
      cityGridEl.innerHTML = list.map(a => {
        const ticketBtn = a.event_url
          ? `<a class="sm ticket-link" href="${String(a.event_url).replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer">🎟️ Tickets / Event ↗</a>`
          : '';
        const isMonthRound = a.event_date && a.event_end_date && ((new Date(a.event_end_date) - new Date(a.event_date)) / 86400000 >= 20);
        const icsBtn = (a.event_date && !isMonthRound) ? `<button type="button" class="sm" data-ics="${a.id}">📅 Add to Cal</button>` : '';
        return window.kipinoCardHtml(a, '', { hideTimer: true }) +
          `<div class="acts">${ticketBtn}${icsBtn}<button type="button" class="sm" data-invite="${a.id}">📲 Invite</button><button type="button" class="sm" data-act="save" data-id="${a.id}">Save</button></div></article>`;
      }).join('');
    }

    function loadCityEvents() {
      cityPage = 0;
      cityPool = buildCityPool();
      renderCityPage();
    }

    cityPrevBtn?.addEventListener('click', () => {
      if (cityPage > 0) {
        cityPage--;
        renderCityPage();
      }
    });

    cityNextBtn?.addEventListener('click', () => {
      if ((cityPage + 1) * CITY_PAGE_SIZE < cityPool.length) {
        cityPage++;
        renderCityPage();
      }
    });

    cityResuggestBtn?.addEventListener('click', () => {
      syncCityWindow();
      const targetIso = cityDateEl.value;
      const existingIds = new Set(cityPool.map(x => x.id));
      const L = useLoadoutFilter ? window.kipinoGetLoadout?.() : null;
      const CITY_CAP = activeCity === 'all' ? 300 : 50;
      if (cityPool.length >= CITY_CAP) {
        if (cityPageInfo) cityPageInfo.textContent = `${cityPool.length} of ${CITY_CAP} max loaded`;
        return;
      }
      const matchesCityAndDate = a => {
        if (!a.city) return false;
        if (activeCity !== 'all' && a.city !== activeCity) return false;
        if (a.event_date) {
          const end = a.event_end_date || a.event_date;
          if (a.event_date > windowEndIso || end < targetIso) return false;
        }
        if (L) {
          if (a.duration > L.time || a.cost > L.budget) return false;
          if (L.setting !== 'any' && a.setting !== L.setting) return false;
          if (a.group !== 'both' && a.group !== L.group) return false;
        }
        return true;
      };
      const candidates = ACTIVITIES.filter(a => !existingIds.has(a.id) && matchesCityAndDate(a));
      if (!candidates.length) {
        if (cityPageInfo) cityPageInfo.textContent = `All ${cityPool.length} ${activeCity === 'all' ? 'city' : activeCity} picks loaded`;
        return;
      }
      const room = Math.min(CITY_PAGE_SIZE, CITY_CAP - cityPool.length);
      const isCulture = a => a.categories.some(c => CULTURE_CATS.has(c)) || /museum|gallery|art|food|book|indie|heritage|coffee|bakery|vinyl/i.test(a.title + ' ' + a.description);
      const freeAnyDay = candidates.filter(a => !a.event_date && a.cost === 0).sort(() => Math.random() - 0.5);
      const ticketed = candidates.filter(a => Boolean(a.event_url)).sort(() => Math.random() - 0.5);
      const cultureRest = candidates.filter(a => isCulture(a)).sort(() => Math.random() - 0.5);
      const picked = new Set();
      const batch = [];
      const addFrom = (arr, n) => {
        for (const item of arr) {
          if (batch.length >= room || n <= 0) break;
          if (!picked.has(item.id)) {
            picked.add(item.id);
            batch.push(item);
            n--;
          }
        }
      };
      addFrom(freeAnyDay, 3);
      addFrom(ticketed, 2);
      addFrom(cultureRest, 3);
      addFrom(candidates.sort(() => Math.random() - 0.5), room - batch.length);
      cityPool = [...cityPool, ...batch];
      cityPage = Math.floor((cityPool.length - batch.length) / CITY_PAGE_SIZE);
      renderCityPage();
    });

    cityTabsEl.addEventListener('click', e => {
      const btn = e.target.closest('[data-city]');
      if (!btn) return;
      activeCity = btn.dataset.city;
      localStorage.setItem('kipino_city', activeCity);
      cityTabsEl.querySelectorAll('[data-city]').forEach(b => b.setAttribute('aria-pressed', b === btn));
      window.kipinoSetCityChip?.(activeCity);
      loadCityEvents();
    });
    citySyncBtn?.addEventListener('click', () => {
      useLoadoutFilter = !useLoadoutFilter;
      citySyncBtn.setAttribute('aria-pressed', String(useLoadoutFilter));
      loadCityEvents();
    });
    window.kipinoOnLoadoutCityChange = cityId => {
      activeCity = cityId || 'all';
      localStorage.setItem('kipino_city', activeCity);
      cityTabsEl.querySelectorAll('[data-city]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.city === activeCity)));
      loadCityEvents();
    };
    window.kipinoRefreshCityRadar = () => {
      if (useLoadoutFilter) loadCityEvents();
    };
    cityDateEl.addEventListener('change', loadCityEvents);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && iso(new Date()) !== lastWindowStart) loadCityEvents(); });
    setInterval(() => { if (iso(new Date()) !== lastWindowStart) loadCityEvents(); }, 60000);
    loadCityEvents();
  }

  // 3. Up to 3 IRL Daily Side Quests + Streak
  const questPool = [
    ['Solve a paper puzzle', 'Do a print sudoku, crossword, or Rubik’s cube.', '🧩'],
    ['Make a 4-panel absurd comic', 'Draw 4 quick panels on paper about a tiny inconvenience this week.', '🎨'],
    ['20-min color-constraint walk', 'Walk outside and spot everything in one neon color.', '📸'],
    ['Hum or jam an acoustic riff', 'Play an instrument or tap a desk beat — no DAW needed.', '🎧'],
    ['15-min analog brain reset', 'Step away from your desk and stretch or tidy one shelf.', '🌿'],
    ['3-song main-character hype break', 'Queue up three upbeat tracks and move around your room.', '🚀'],
    ['Fold a modular origami cube', 'Lock 6 scrap-paper units into a geometric cube.', '🧶'],
    ['Write a 3-win analog brain dump', 'Jot down 3 wins and 1 weird idea on real paper.', '📖'],
    ['Check out a live metro open mic', 'Pick a live comedy or music drop in your city radar.', '🎤'],
  ];
  const dayNo = Math.floor(Date.now() / 86400000);
  const todaysQuests = [0, 3, 6].map((offset, idx) => ({
    idx,
    icon: questPool[(dayNo + offset) % questPool.length][2],
    title: questPool[(dayNo + offset) % questPool.length][0],
    desc: questPool[(dayNo + offset) % questPool.length][1],
  }));

  const completedDays = store.get('completedDays', []);
  let questDoneToday = store.get('questDone_' + today(), []);
  const last = store.get('lastDone', '');
  let streak = store.get('streak', 0);

  function streakUI() {
    if ($('streakTop')) $('streakTop').textContent = streak;
    if ($('streakCount')) $('streakCount').textContent = streak;
    const dots = $('weekDots');
    if (dots) {
      const d = new Date();
      const day = (d.getDay() + 6) % 7;
      [...dots.children].forEach((el, i) => el.classList.toggle('done', i <= day && completedDays.includes(today())));
    }
  }

  function renderDailyQuests() {
    const container = $('dailyQuestsList');
    if (!container) return;
    container.innerHTML = todaysQuests.map(q => {
      const done = questDoneToday.includes(q.idx);
      return `<article class="daily-card ${done ? 'quest-done' : ''}">
        <div class="daily-top">
          <span class="daily-icon">${q.icon}</span>
          <span class="daily-tag">QUEST 0${q.idx + 1}</span>
          <span class="daily-xp">+50 XP</span>
        </div>
        <h3>${q.title}</h3>
        <p>${q.desc}</p>
        <div class="challenge-progress"><span style="width:${done ? '100%' : '0%'}"></span></div>
        <div class="daily-bottom">
          <small>${done ? 'Completed! +50 XP claimed.' : 'Ready when you are.'}</small>
          <button type="button" class="btn small light" data-quest="${q.idx}" ${done ? 'disabled' : ''}>${done ? 'Claimed ✓' : 'Claim +50 XP ✓'}</button>
        </div>
      </article>`;
    }).join('');
  }

  $('dailyQuestsList')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-quest]');
    if (!btn) return;
    const qIdx = Number(btn.dataset.quest);
    if (questDoneToday.includes(qIdx)) return;
    questDoneToday.push(qIdx);
    store.set('questDone_' + today(), questDoneToday);

    if (!completedDays.includes(today())) {
      const yesterday = new Date(Date.now() - 86400000).toLocaleDateString('en-CA');
      streak = last === yesterday ? streak + 1 : 1;
      store.set('streak', streak);
      store.set('lastDone', today());
      completedDays.push(today());
      store.set('completedDays', completedDays.slice(-30));
    }
    addPoints(50);
    streakUI();
    renderDailyQuests();
    confettiBurst();
  });

  streakUI();
  renderDailyQuests();

  // 4. Fate Wheel
  const wheelItems = [
    ['🎨', 'Create something'],
    ['🏃', 'Move your body'],
    ['🧠', 'Try a brain teaser'],
    ['🎧', 'Listen to a new playlist'],
    ['🌳', 'Explore somewhere nearby'],
    ['🎉', 'Call a friend']
  ];
  let wheelBusy = false;
  $('spinBtn')?.addEventListener('click', () => {
    if (wheelBusy) return;
    wheelBusy = true;
    const idx = Math.floor(Math.random() * wheelItems.length);
    const w = $('activityWheel');
    const deg = 360 * 5 + (360 / 6) * idx + 30;
    w.style.setProperty('--wheel-rot', deg + 'deg');
    w.style.transform = `rotate(${deg}deg)`;
    $('wheelResult').textContent = 'Rolling RNG…';
    setTimeout(() => {
      $('wheelResult').innerHTML = `<b>${wheelItems[idx][0]} ${wheelItems[idx][1]}!</b><br>Now lock your screen and go do it.`;
      wheelBusy = false;
    }, 4200);
  });

  // 5. Co-op Friends Mode
  let ideas = store.get('friendIdeas', []);
  const params = new URLSearchParams(location.search);
  if (params.get('room')) {
    try {
      const incoming = JSON.parse(decodeURIComponent(escape(atob(params.get('room')))));
      if (Array.isArray(incoming)) ideas = incoming.slice(0, 20);
    } catch {}
  } else if (params.get('idea')) {
    ideas.push({name: params.get('idea'), votes: 0});
  }
  function renderIdeas() {
    if (!$('friendIdeas')) return;
    $('friendIdeas').innerHTML = ideas.map((it, i) =>
      `<div class="friend-idea"><span>${it.name.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</span><b>${it.votes || 0} votes</b><button type="button" data-vote="${i}">Vote ↑</button></div>`
    ).join('') || '<small>No ideas yet — drop the first one!</small>';
    store.set('friendIdeas', ideas);
  }
  $('addFriendIdea')?.addEventListener('click', () => {
    const v = $('friendIdea').value.trim();
    if (!v) return;
    ideas.push({name: v, votes: 0});
    $('friendIdea').value = '';
    renderIdeas();
  });
  $('friendIdea')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); $('addFriendIdea')?.click(); }
  });
  $('friendIdeas')?.addEventListener('click', e => {
    const i = e.target.dataset.vote;
    if (i === undefined) return;
    ideas[+i].votes = (ideas[+i].votes || 0) + 1;
    renderIdeas();
  });
  $('shareRoom')?.addEventListener('click', async () => {
    const snapshot = btoa(unescape(encodeURIComponent(JSON.stringify(ideas))));
    const url = location.origin + location.pathname + '?room=' + encodeURIComponent(snapshot);
    try {
      await navigator.clipboard.writeText(url);
      $('shareStatus').textContent = 'Room link copied! Drop it in the group chat.';
    } catch {
      $('shareStatus').textContent = url;
    }
  });
  renderIdeas();
  updatePoints();

  // 6. Start-and-go IRL session (requires >= 1 min before claiming XP)
  document.addEventListener('click', e => {
    const b = e.target.closest('.offline-go');
    if (!b) return;
    const read = b.parentElement.querySelector('.timer-readout');
    const id = b.dataset.id;
    const active = store.get('offline_active', null);
    if (!active || active.id !== id) {
      store.set('offline_active', { id, startedAt: Date.now() });
      b.dataset.state = 'away';
      b.classList.add('on');
      b.textContent = "✓ I'm back — done!";
      read.textContent = 'Go do it IRL! Tap when back.';
      return;
    }
    const elapsedMs = Date.now() - active.startedAt;
    if (elapsedMs < 60000) {
      const left = Math.ceil((60000 - elapsedMs) / 1000);
      read.textContent = `Stay in session ${left}s+ first!`;
      return;
    }
    const mins = Math.max(1, Math.round(elapsedMs / 60000));
    localStorage.removeItem(nsPrefix() + 'offline_active');
    b.disabled = true;
    b.textContent = 'Completed ✓';
    read.textContent = `IRL win (${mins}m) · +10 XP`;
    addPoints(10);
    confettiBurst();
  });

  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; if ($('installBtn')) $('installBtn').hidden = false; });
  $('installBtn')?.addEventListener('click', async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('installBtn').hidden = true; });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('/static/sw.js').catch(() => {});

  window.confettiBurst = confettiBurst;
  function confettiBurst() {
    const layer = document.createElement('div');
    layer.className = 'confetti-layer';
    for (let i = 0; i < 36; i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.setProperty('--fall', (60 + Math.random() * 70) + 'vh');
      p.style.setProperty('--delay', Math.random() * .3 + 's');
      p.textContent = ['✦', '●', '◆', '✧'][i % 4];
      layer.append(p);
    }
    document.body.append(layer);
    setTimeout(() => layer.remove(), 1700);
  }

  const drawer = $('sidebarDrawer'), backdrop = $('sidebarBackdrop'), toggleBtn = $('sidebarToggle'), closeBtn = $('sidebarClose');
  function setDrawer(open) {
    if (!drawer || !backdrop) return;
    drawer.classList.toggle('open', open);
    backdrop.classList.toggle('open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    toggleBtn?.setAttribute('aria-expanded', String(open));
    if (open) closeBtn?.focus();
    else toggleBtn?.focus();
  }
  toggleBtn?.addEventListener('click', () => setDrawer(!drawer?.classList.contains('open')));
  closeBtn?.addEventListener('click', () => setDrawer(false));
  backdrop?.addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setDrawer(false); });

  document.querySelectorAll('[data-scroll]').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.side-link').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    setDrawer(false);
    $(b.dataset.scroll)?.scrollIntoView({behavior: 'smooth', block: 'start'});
  }));
})();
