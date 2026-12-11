<div align="center">
  <img src="recommender/static/kipino-icon.svg" alt="Kipino Logo" width="84" height="84" />
  <h1>kipino_ — IRL Smart AI-Based Activity Recommender</h1>
  <p><code>/kiˈpi.no/</code> · <em>n.</em> · from Finnish <em>kipinä</em> — a sudden burst of energy for real-world plans.</p>

  <p>
    <img src="https://img.shields.io/badge/Django-6.1-092E20?style=for-the-badge&logo=django&logoColor=white" alt="Django 6.1" />
    <img src="https://img.shields.io/badge/Python-3.12%2B-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
    <img src="https://img.shields.io/badge/Frontend-Vanilla%20JS%20%2B%20PWA-c5f36b?style=for-the-badge&labelColor=100d2b" alt="Vanilla JS + PWA" />
    <img src="https://img.shields.io/badge/A11y-WCAG%202.2%20AA-65e4ed?style=for-the-badge&labelColor=100d2b" alt="WCAG 2.2 AA" />
    <img src="https://img.shields.io/badge/Privacy-GDPR%20%26%20DPDP%202023-8d68ff?style=for-the-badge&labelColor=100d2b" alt="GDPR & DPDP Ready" />
  </p>

  <p>
    <strong>Boredom is a bug. Let’s patch it.</strong><br/>
    A neo-arcade, zero-decision-fatigue activity recommender built for teens &amp; young adults (13–25) with 1-tap mood presets, sober metro city event radar across 6 Indian cities, and 100% browser-local persistence.
  </p>
</div>

---

## ✨ What’s Inside

| Module | What It Does |
| :--- | :--- |
| **01 // Instant Mood Presets** | 6 one-tap vibes (*Rot Mode*, *Hyperfocus*, *Touch Grass*, *Co-op Chaos*, *Main Character*, *Dopamine Hit*) that pre-configure interests, energy, time, setting, and budget in one shot. |
| **02 // Spin the Fate Wheel** | Animated 6-slice RNG wheel (*Create, Move, Think, Chill, Explore, Social*) for zero-overthinking micro-adventures. |
| **03 // Live Metro City Radar** | **50 curated IRL picks per city** (**300 city events** across **Bengaluru, Delhi NCR, Mumbai, Hyderabad, Chennai, Kolkata**) — 20 free + 30 paid (`₹100–₹1,000`), strictly sober &amp; smoke-free, rolling `today → +1 month`, with `← Prev`, `Next 10 →`, `＋ Suggest more`, `.ics` calendar export, and direct ticket links. |
| **04 // Customize Loadout (Filter Lab)** | Smart matching across **10 universal categories**, **5 energy levels** (*Drained → Hyper*), **5 budgets** (*Free, Up to ₹100, ₹500, ₹1000, Any*), setting, squad mode, and **26 evergreen IRL picks** (**326 total**). |
| **05 // Co-op Idea Board** | Drop ideas, upvote with friends, and generate shareable snapshot links—no backend database sync required. |
| **06 // Daily Side Quests &amp; Streak** | 3 rotating daily quests, weekly streak tracker, and `+10 XP` IRL session timer on activity cards. |
| **07 // Hall of Main Characters** | Local XP progression from `LVL 1 // DOOMSCROLL SURVIVOR` up to `LVL 5 // MAIN CHARACTER`. |

---

## 🔐 Privacy, Security & Web Standards

- **Local-First Persistence:** Saved picks, ratings, XP, streaks, and Co-op boards live in browser `localStorage` (`kipino_*`). No external database required to browse or save.
- **GDPR &amp; India DPDP Act 2023:** Dedicated [`/privacy/`](recommender/templates/privacy.html) policy with zero third-party ad trackers and a **1-click local data erasure** button.
- **Hardened Production Defaults:** `X-Frame-Options: DENY`, `nosniff`, `SameSite=Lax`, `HttpOnly` sessions, and production HTTPS + HSTS headers (`SECURE_SSL_REDIRECT`, 1-year `SECURE_HSTS_SECONDS`) in [`kipino/settings.py`](kipino/settings.py).
- **WCAG 2.2 AA &amp; SEO:** Skip links, full keyboard navigation (`Escape` drawer close), `aria-live` announcements, `prefers-reduced-motion` support, deferred JS loading, JSON-LD `WebApplication` schema, [`/robots.txt`](recommender/urls.py), and [`/sitemap.xml`](recommender/urls.py).
- **Optional Auth:** Username/password signup &amp; login plus Google OAuth 2.0 Sign-In (with a built-in local dev fallback when OAuth env vars aren’t set).

---

## 🚀 Quickstart

```bash
git clone https://github.com/charanxtejas7/kipino_.git
cd kipino_

python -m venv .venv
# macOS / Linux:
source .venv/bin/activate
# Windows (PowerShell):
# .venv\Scripts\Activate.ps1

pip install -r requirements.txt
python manage.py migrate
python manage.py seed_activities
python manage.py runserver
```

Open **`http://127.0.0.1:8000/`** in your browser.

### Optional: Enable Google OAuth Sign-In

```bash
export GOOGLE_OAUTH_CLIENT_ID="your-client-id.apps.googleusercontent.com"
export GOOGLE_OAUTH_CLIENT_SECRET="your-client-secret"
```

*(Without these set, Kipino runs smoothly with standard username/password auth and a local Google Sign-In dev preview.)*

---

## 🧪 Running Tests

```bash
python manage.py check
python manage.py test
```

---

## 🗂️ Project Structure

```text
kipino_/
├── kipino/                         # Django project config (settings, urls, wsgi/asgi)
├── recommender/
│   ├── management/commands/
│   │   └── seed_activities.py      # Seeds 326 activities & regenerates static/activities.js
│   ├── migrations/                 # Database schema migrations
│   ├── static/
│   │   ├── activities.js           # Client-side activity catalog (326 IRL picks)
│   │   ├── app.js                  # Smart matching engine, cards, saved & .ics export
│   │   ├── extras.js               # Mood presets, Fate Wheel, Live Radar, Quests, XP
│   │   ├── kipino-icon.svg         # Brand & favicon SVG
│   │   ├── manifest.webmanifest    # PWA manifest
│   │   ├── style.css               # Neo-arcade light UI & WCAG 2.2 AA styles
│   │   └── sw.js                   # Service worker shell cache
│   ├── templates/
│   │   ├── index.html              # Main single-page dashboard + JSON-LD SEO
│   │   ├── privacy.html            # GDPR & DPDP Act 2023 privacy center
│   │   └── registration/           # Login, Signup, and Google Auth templates
│   ├── models.py                   # Activity, Feedback & UserProfile models
│   ├── services.py                 # Rule-based recommendation & scoring service
│   ├── tests.py                    # Django unit & integration test suite
│   ├── urls.py                     # App, API, Auth, Privacy, robots.txt & sitemap.xml
│   └── views.py                    # Views, API endpoints & OAuth handlers
├── manage.py
└── requirements.txt
```
