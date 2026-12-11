const $ = id => document.getElementById(id);
const CATS = JSON.parse($('cats').textContent);
const CITIES = $('cities') ? JSON.parse($('cities').textContent) : [];
const ACTIVITIES = window.KIPINO_ACTIVITIES || [];
const allKnownActivities = () => ACTIVITIES;
const S = {time: 30, interests: [], energy: null, budget: 500, setting: 'any', group: 'solo', city: ''};
const relax = {time: 0, budget: 0};
const OPT = {
  time: [[10,'10 min'],[20,'20 min'],[30,'30 min'],[60,'1 hour'],[120,'2+ hours']],
  energy: [['drained','🪫 Drained'],['low','😌 Low'],['medium','🙂 Medium'],['high','⚡ High'],['hyper','🚀 Hyper']],
  budget: [[0,'Free'],[100,'Up to ₹100'],[500,'Up to ₹500'],[1000,'Up to ₹1000'],[99999,'Any']],
  setting: [['indoor','Indoor'],['outdoor','Outdoor'],['any','Either']],
  group: [['solo','Just me'],['group','With others']],
  city: [['','Anywhere'], ...CITIES.map(c => [c.id, c.label])],
};
let shown = [];
let resultsHistory = [];
let activeTargetBoxId = 'results';

// Sync Django server auth state (if served by Django) with localStorage
if (window.KIPINO_AUTH_USER) {
  localStorage.setItem('kipino_auth_user', window.KIPINO_AUTH_USER);
}
const getAuthUser = () => window.KIPINO_AUTH_USER || localStorage.getItem('kipino_auth_user') || '';
const userStoreKey = () => 'kipino_user_data_' + (getAuthUser() || 'guest');
function getUserData() {
  try {
    return JSON.parse(localStorage.getItem(userStoreKey())) || { saved: [], dismissed: [], excluded: [], learn: {}, ratings: {} };
  } catch {
    return { saved: [], dismissed: [], excluded: [], learn: {}, ratings: {} };
  }
}
function saveUserData(d) {
  localStorage.setItem(userStoreKey(), JSON.stringify(d));
}

// Merge guest saved/preferences into user account on first login
(() => {
  const u = getAuthUser();
  if (!u) return;
  try {
    const guestRaw = localStorage.getItem('kipino_user_data_guest');
    if (!guestRaw) return;
    const g = JSON.parse(guestRaw);
    const ud = getUserData();
    ud.saved = [...new Set([...(ud.saved || []), ...(g.saved || [])])];
    ud.dismissed = [...new Set([...(ud.dismissed || []), ...(g.dismissed || [])])];
    ud.excluded = [...new Set([...(ud.excluded || []), ...(g.excluded || [])])];
    ud.learn = { ...(ud.learn || {}), ...(g.learn || {}) };
    ud.ratings = { ...(ud.ratings || {}), ...(g.ratings || {}) };
    saveUserData(ud);
    localStorage.removeItem('kipino_user_data_guest');
  } catch {}
})();

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), 2000); }

function renderAllChips() {
  chips('time', OPT.time, 'time');
  chips('interests', CATS.map(c => [c, c]), 'interests', true);
  chips('energy', OPT.energy, 'energy');
  chips('budget', OPT.budget, 'budget');
  chips('setting', OPT.setting, 'setting');
  chips('group', OPT.group, 'group');
  if ($('city')) chips('city', OPT.city, 'city');
}

function chips(id, list, key, multi) {
  const el = $(id); if (!el) return;
  el.innerHTML = '';
  const isOn = v => multi ? S[key].includes(v) : S[key] === v;
  list.forEach(([v, l]) => {
    const b = document.createElement('button');
    b.className = 'chip'; b.type = 'button'; b.textContent = l; b.setAttribute('aria-pressed', isOn(v));
    b.onclick = () => {
      if (multi) S[key] = isOn(v) ? S[key].filter(x => x !== v) : [...S[key], v];
      else S[key] = (key === 'energy' && S[key] === v) ? null : v;
      [...el.children].forEach((c, i) => c.setAttribute('aria-pressed', isOn(list[i][0])));
      if (key === 'city') window.kipinoOnLoadoutCityChange?.(S.city);
    };
    el.appendChild(b);
  });
}
renderAllChips();

const consent = () => true;
const payload = reset => ({...S, time: S.time + relax.time, budget: S.budget + relax.budget, consent: consent(), reset});
window.kipinoGetLoadout = () => ({...S, time: S.time + relax.time, budget: S.budget + relax.budget});
window.kipinoSetCityChip = cityId => {
  S.city = (!cityId || cityId === 'all') ? '' : cityId;
  if ($('city')) chips('city', OPT.city, 'city');
};

function stars(id, r = 0) {
  return `<span class="stars">${[1,2,3,4,5].map(n => `<button type="button" class="${n <= r ? 'on' : ''}" data-rate="${id}:${n}" aria-label="${n} stars">★</button>`).join('')}</span>`;
}
const ICONS = {
  Creative:'🎨', Active:'🏃', Outdoors:'🌄', Mind:'🧠', Social:'🎉',
  Chill:'🌿', Learn:'📚', Music:'🎧', Foodie:'🍜', Books:'📖'
};
const CAT_THEME = {
  Creative:'cat-pink', Active:'cat-lime', Outdoors:'cat-lime', Mind:'cat-violet', Social:'cat-cyan',
  Chill:'cat-mint', Learn:'cat-amber', Music:'cat-pink', Foodie:'cat-amber', Books:'cat-mint'
};
const ico = a => ICONS[a.categories[0]] || '✨';
const catCls = a => CAT_THEME[a.categories[0]] || 'cat-violet';
const fmtDate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, {month:'short', day:'numeric'}) : '';

function card(a, extra = '', opts = {}) {
  const isMonthRound = a.event_date && a.event_end_date && ((new Date(a.event_end_date) - new Date(a.event_date)) / 86400000 >= 20);
  const fixedDate = !isMonthRound && a.event_date
    ? (a.event_end_date && a.event_end_date !== a.event_date ? `${fmtDate(a.event_date)} – ${fmtDate(a.event_end_date)}` : fmtDate(a.event_date))
    : '';
  const venueParts = [a.venue ? esc(a.venue) : '', fixedDate ? esc(fixedDate) : ''].filter(Boolean).join(' · ');
  const timerHtml = opts.hideTimer ? '' : `<div class="activity-timer">
      <button type="button" class="sm offline-go" data-id="${a.id}" data-minutes="${a.duration}">⏱️ Start IRL session (${a.duration}m)</button>
      <span class="timer-readout">IRL mode</span>
    </div>`;
  return `<article class="card">
    <div class="activity-visual ${catCls(a)}">
      <span class="av-ico">${ico(a)}</span>
      <div class="av-tags">
        ${a.city ? `<span class="av-cat">📍 ${esc(a.city.toUpperCase())}</span>` : ''}
        <span class="av-cat">${esc(a.categories.slice(0, 2).join(' · '))}</span>
      </div>
    </div>
    <h3>${esc(a.title)}</h3>
    <div class="meta">
      <span class="tag">${a.duration} min</span>
      <span class="tag">${a.cost ? '₹' + a.cost : 'Free'}</span>
      <span class="tag">${a.setting}</span>
      <span class="tag">${a.group === 'both' ? 'solo / squad' : a.group}</span>
    </div>
    ${venueParts ? `<div class="venue-line">📌 ${venueParts}</div>` : ''}
    <p class="card-desc">${esc(a.description)}</p>
    ${timerHtml}
    ${extra}
    ${a.note ? `<div class="note">Heads up: ${esc(a.note)}</div>` : ''}`;
}
window.kipinoCardHtml = card;

// 100% client-side recommender (no server or DB needed)
function recommendLocal(p) {
  const ud = getUserData();
  if (p.reset) {
    ud.dismissed = [];
    saveUserData(ud);
  }
  const blocked = new Set([...(ud.dismissed || []), ...(ud.excluded || [])]);
  const learn = p.consent ? (ud.learn || {}) : {};
  const pool = ACTIVITIES.filter(a => {
    if (blocked.has(a.id)) return false;
    if (a.duration > p.time || a.cost > p.budget) return false;
    if (p.setting !== 'any' && a.setting !== p.setting) return false;
    if (a.group !== 'both' && a.group !== p.group) return false;
    if (p.city && a.city && a.city !== p.city) return false;
    return true;
  }).map(a => {
    let s = 0;
    const why = [`fits your ${p.time >= 120 ? '2+ hour' : p.time + '-minute'} window`];
    const hits = a.categories.filter(c => (p.interests || []).includes(c));
    if (hits.length) {
      s += 3.0 * hits.length;
      why.push('matches your interest in ' + hits.map(h => h.toLowerCase()).join(' and '));
    }
    if (p.energy && a.energy === p.energy) {
      s += 2.0;
      why.push(`suits your ${p.energy} energy`);
    }
    if (p.city && a.city === p.city) {
      s += 5.0;
      why.push('happening in ' + p.city);
    }
    s += Math.min(a.duration / p.time, 1) * 1.5;
    // Time-of-day smart nudge
    const hr = new Date().getHours();
    const titleL = a.title.toLowerCase();
    if (hr >= 22 || hr < 5) {
      if (a.setting === 'indoor' || a.categories.includes('Chill') || a.categories.includes('Music') || a.categories.includes('Writing')) {
        s += 1.4;
        why.push('fits late-night hours');
      } else if (/sunrise|morning/.test(titleL)) {
        s -= 4.0;
      }
    } else if (hr >= 5 && hr < 11) {
      if (/sunrise|morning|walk|coffee|kaapi|run/.test(titleL)) {
        s += 1.6;
        why.push('great for this morning');
      }
    } else if (hr >= 17 && hr < 22) {
      if (/sunset|comedy|mic|concert|night|acoustic/.test(titleL)) {
        s += 1.4;
        why.push('fits this evening');
      }
    }
    if (p.setting !== 'any') why.push('is ' + a.setting);
    if (a.cost === 0) why.push('costs nothing');
    const boost = a.categories.reduce((acc, c) => acc + (learn[c] || 0), 0);
    if (boost) {
      s += boost;
      why.push(boost > 0 ? 'is similar to things you liked' : 'is less like things you skipped');
    }
    return { a, s, why: why.slice(0, 3) };
  });

  const out = [], used = {};
  while (pool.length && out.length < 4) {
    let bestIdx = 0, bestVal = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const pen = pool[i].a.categories.reduce((acc, c) => acc + (used[c] || 0), 0) * 1.2;
      const val = pool[i].s - pen;
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
    const [picked] = pool.splice(bestIdx, 1);
    picked.a.categories.forEach(c => { used[c] = (used[c] || 0) + 1; });
    out.push({ ...picked.a, score: Math.round(picked.s * 100) / 100, why: picked.why });
  }
  return out;
}

function renderResultCard(a) {
  const ud = getUserData();
  const isSaved = (ud.saved || []).includes(a.id);
  const ticketBtn = a.event_url ? `<a class="sm ticket-link" href="${esc(a.event_url)}" target="_blank" rel="noopener noreferrer">🎟️ Tickets / Event ↗</a>` : '';
  return card(a, `<div class="why"><b>Why it fits:</b> It ${a.why.map(esc).join(', ')}.</div>`) +
    `<div class="acts">${ticketBtn}<button type="button" class="sm ${isSaved ? 'on' : ''}" data-act="save" data-id="${a.id}">${isSaved ? 'Saved ✓' : 'Save'}</button><button type="button" class="sm" data-act="swap" data-id="${a.id}">↻ Swap</button><button type="button" class="sm" data-invite="${a.id}">📲 Invite</button><button type="button" class="sm" data-act="exclude" data-id="${a.id}">Not for me</button>${stars(a.id, (ud.ratings || {})[a.id] || 0)}</div></article>`;
}

async function load(reset, restoreList = null, targetId = activeTargetBoxId) {
  activeTargetBoxId = targetId || 'results';
  $('formErr').textContent = '';
  if (reset) resultsHistory = [];
  shown = restoreList || recommendLocal(payload(reset));
  const box = $(activeTargetBoxId);
  if (!box) return;
  box.classList.remove('hidden');
  let h = `<div class="res-head"><div><span class="eyebrow">LIVE MATCHES // ${shown.length} FOUND</span><h2>${shown.length ? 'Your curated picks' : 'Nothing fits yet'}</h2></div><div class="res-head-acts"><button type="button" class="btn ghost small" id="resPrev" ${resultsHistory.length ? '' : 'disabled'}>← Prev</button><button type="button" class="btn ghost small" id="refresh">↻ Shuffle</button></div></div>`;
  if (!shown.length) {
    h += `<div class="card empty"><h3>No exact match</h3><p>Try loosening one filter — we only relax what you choose.</p>
      <div class="acts" style="justify-content:center"><button type="button" class="sm" id="rt">+30 min</button><button type="button" class="sm" id="rb">Allow Any budget</button><button type="button" class="sm" id="rs">Indoor + Outdoor</button></div></div>`;
  } else {
    h += `<div class="res-grid">${shown.map(renderResultCard).join('')}</div>`;
  }
  box.innerHTML = h;
  box.querySelector('#resPrev').onclick = () => {
    if (!resultsHistory.length) return;
    const prev = resultsHistory.pop();
    load(false, prev, activeTargetBoxId);
  };
  box.querySelector('#refresh').onclick = () => {
    resultsHistory.push([...shown]);
    shown.slice(0, 2).forEach(a => send('skip', a.id, null));
    load(false, null, activeTargetBoxId);
  };
  if (box.querySelector('#rt')) box.querySelector('#rt').onclick = () => { relax.time = 30; load(false, null, activeTargetBoxId); };
  if (box.querySelector('#rb')) box.querySelector('#rb').onclick = () => { S.budget = 99999; chips('budget', OPT.budget, 'budget'); load(false, null, activeTargetBoxId); };
  if (box.querySelector('#rs')) box.querySelector('#rs').onclick = () => { S.setting = 'any'; chips('setting', OPT.setting, 'setting'); load(false, null, activeTargetBoxId); };
}

window.kipinoApplyPreset = async preset => {
  relax.time = 0;
  relax.budget = 0;
  S.time = preset.time;
  S.interests = [...preset.interests];
  S.energy = preset.energy;
  S.budget = preset.budget;
  S.setting = preset.setting;
  S.group = preset.group;
  renderAllChips();
  await load(true, null, 'presetResults');
  $('presetResults')?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
};

function requireLoginForSave() {
  if (getAuthUser()) return true;
  toast('Log in to save activities!');
  setTimeout(() => { location.href = '/accounts/login/'; }, 650);
  return false;
}

function send(action, id, rating) {
  if ((action === 'save' || action === 'unsave') && !requireLoginForSave()) return false;
  const ud = getUserData();
  const act = allKnownActivities().find(a => a.id === id);
  if (action === 'save') ud.saved = [...new Set([...(ud.saved || []), id])];
  else if (action === 'unsave') ud.saved = (ud.saved || []).filter(x => x !== id);
  else if (action === 'done') ud.done = [...new Set([...(ud.done || []), id])];
  else if (action === 'skip') ud.dismissed = [...new Set([...(ud.dismissed || []), id])];
  else if (action === 'exclude') ud.excluded = [...new Set([...(ud.excluded || []), id])];
  else if (action === 'rate') {
    ud.ratings = ud.ratings || {};
    ud.ratings[id] = rating;
  }
  if (consent() && act && action !== 'report') {
    const delta = action === 'save' ? 1 : (action === 'skip' || action === 'exclude') ? -1 : (action === 'rate' ? (rating >= 4 ? 1 : rating <= 2 ? -1 : 0) : 0);
    ud.learn = ud.learn || {};
    act.categories.forEach(c => {
      ud.learn[c] = Math.max(-3, Math.min(3, (ud.learn[c] || 0) + delta));
    });
  }
  saveUserData(ud);
  return true;
}

function refreshSaved() {
  if (!getAuthUser()) {
    $('savedCount').textContent = '';
    return [];
  }
  const ids = getUserData().saved || [];
  const seen = new Set();
  const list = allKnownActivities().filter(a => ids.includes(a.id) && !seen.has(a.id) && seen.add(a.id));
  $('savedCount').textContent = list.length ? `(${list.length})` : '';
  return list;
}

function renderSaved(query = '') {
  if (!requireLoginForSave()) return;
  const list = refreshSaved();
  const ud = getUserData();
  const doneSet = new Set(ud.done || []);
  const q = query.trim().toLowerCase();
  const filtered = q ? list.filter(a => (a.title + ' ' + a.description + ' ' + (a.venue || '')).toLowerCase().includes(q)) : list;
  $('saved').innerHTML = list.length
    ? `<div class="res-head"><div><span class="eyebrow">BOOKMARKED (SAVED IN BROWSER)</span><h2>Your saved picks</h2></div></div>
       <div class="saved-toolbar"><input type="search" class="saved-search" id="savedSearch" aria-label="Filter saved picks" placeholder="Filter saved picks…" value="${esc(query)}"></div>
       <div class="res-grid">${filtered.map(a => {
         const isDone = doneSet.has(a.id);
         return card(a) + `<div class="acts"><button type="button" class="sm ${isDone ? 'on' : ''}" data-act="done" data-id="${a.id}">${isDone ? 'Done ✓' : 'Mark Done'}</button><button type="button" class="sm" data-act="unsave" data-id="${a.id}">Remove</button>${stars(a.id, (ud.ratings || {})[a.id] || 0)}</div></article>`;
       }).join('') || '<div class="panel empty"><p>No saved picks match that search.</p></div>'}</div>`
    : '<div class="panel empty"><h2>Nothing saved yet</h2><p>Tap Save on any activity card and it will wait for you here.</p></div>';
  $('savedSearch')?.addEventListener('input', e => {
    const pos = e.target.selectionStart;
    renderSaved(e.target.value);
    const inp = $('savedSearch');
    if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
  });
}

document.addEventListener('click', async e => {
  const inviteBtn = e.target.closest('[data-invite]');
  if (inviteBtn) {
    const a = allKnownActivities().find(x => x.id === +inviteBtn.dataset.invite);
    if (a) {
      const msg = `Up for "${a.title}" (${a.duration}m${a.venue ? ' @ ' + a.venue : ''})? Phones away?`;
      try { await navigator.clipboard.writeText(msg); toast('Squad invite copied!'); } catch { toast(msg); }
    }
    return;
  }
  const icsBtn = e.target.closest('[data-ics]');
  if (icsBtn) {
    const a = allKnownActivities().find(x => x.id === +icsBtn.dataset.ics);
    if (a && a.event_date) {
      const d1 = a.event_date.replace(/-/g, '');
      const endObj = new Date((a.event_end_date || a.event_date) + 'T00:00:00');
      endObj.setDate(endObj.getDate() + 1);
      const d2 = endObj.toLocaleDateString('en-CA').replace(/-/g, '');
      const ics = [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//kipino//EN',
        'BEGIN:VEVENT', `UID:kipino-${a.id}@kipino.local`,
        `DTSTART;VALUE=DATE:${d1}`, `DTEND;VALUE=DATE:${d2}`,
        `SUMMARY:${a.title}`,
        `LOCATION:${a.venue || a.city || ''}`,
        `DESCRIPTION:${(a.description || '').replace(/\n/g, ' ')}`,
        'END:VEVENT', 'END:VCALENDAR'
      ].join('\r\n');
      const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
      const link = document.createElement('a');
      link.href = url; link.download = `kipino-${a.id}.ics`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Calendar invite downloaded!');
    }
    return;
  }
  const actBtn = e.target.closest('[data-act]');
  if (actBtn) {
    const d = actBtn.dataset;
    if (d.act === 'swap') {
      const id = +d.id;
      send('skip', id, null);
      const shownIds = new Set(shown.map(x => x.id));
      const next = recommendLocal(payload(false)).find(x => !shownIds.has(x.id));
      const idx = shown.findIndex(x => x.id === id);
      const cardEl = actBtn.closest('.card');
      if (next && idx !== -1 && cardEl) {
        shown[idx] = next;
        cardEl.outerHTML = renderResultCard(next);
        toast('Swapped!');
      } else {
        load(false);
      }
      return;
    }
    if (!send(d.act, +d.id)) return;
    if (d.act === 'save') toast('Saved to your browser account');
    if (d.act === 'done') { toast('Logged in your activity log!'); renderSaved($('savedSearch')?.value || ''); }
    if (d.act === 'exclude') toast('We won’t suggest this again');
    if (d.act === 'unsave') renderSaved($('savedSearch')?.value || '');
    else if (d.act !== 'done') { if (d.act === 'save') actBtn.classList.add('on'), actBtn.textContent = 'Saved ✓'; else load(false); }
    refreshSaved();
  }
  const rateBtn = e.target.closest('[data-rate]');
  if (rateBtn) {
    const [id, n] = rateBtn.dataset.rate.split(':').map(Number);
    if (send('rate', id, n)) { toast('Thanks for rating'); rateBtn.parentElement.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i < n)); }
  }
});
$('go').onclick = () => { relax.time = relax.budget = 0; load(true, null, 'results'); window.kipinoRefreshCityRadar?.(); $('results').scrollIntoView({behavior: 'smooth', block: 'start'}); };
document.querySelectorAll('[data-tab="saved"]').forEach(b => b.onclick = () => {
  if (!requireLoginForSave()) return;
  $('saved').classList.remove('hidden'); $('saved').scrollIntoView({behavior:'smooth'}); renderSaved();
});
refreshSaved();
