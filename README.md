# Kipino — IRL Smart AI-Based Activity Recommender

A Django-hosted, IRL smart AI-based activity recommender with a neo-arcade UI, 1-tap mood presets, and sober metro city radar.

## Run locally

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

Open http://127.0.0.1:8000/ . If you are replacing an older copy, stop the old server, copy this project over it, restart `runserver`, then hard-refresh the browser with Ctrl+F5.

## What's included

- Full-width responsive dashboard with floating 3D emoji, animated gradients, glass panels, cursor-friendly motion and confetti.
- Activity finder backed by the existing Django recommendation API, saved activities, skip/exclude and ratings.
- Mood check-in that adjusts the energy filter.
- Daily quests, local streak tracker and Kipino XP.
- Animated spin-the-wheel activity picker.
- Friends idea board with shareable room snapshots. It is link-based snapshot sharing, not live real-time collaboration; copy a fresh link after votes to sync the latest board.
- Per-activity countdown timers and rating controls.
- Bright, permanently light appearance with colorful illustrations, floating emoji and a cheerful game-zone preview. PWA manifest/service worker for Add to Home Screen where supported.
- Personal points display and sample leaderboard entries. Scores are currently stored in the browser, not a global cross-user ranking.
- Game arcade: Memory Match, Tic-Tac-Toe, reaction-time test and 2048 mini.

## Notes

Daily progress, points, mood-related UI preferences and the friends board use browser local storage. The existing Django API continues to handle recommendations and saved activity feedback. Use a production database and HTTPS before public deployment. For a public PWA deployment, configure Django static files and HTTPS.
