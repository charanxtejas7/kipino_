import calendar
import json
import secrets
from datetime import date
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django.conf import settings
from django.contrib import messages
from django.contrib.auth import get_user_model, login
from django.contrib.auth.forms import UserCreationForm
from django.contrib.auth.signals import user_logged_in
from django.core.management import call_command
from django.db.models import Q
from django.dispatch import receiver
from django.http import HttpResponse, JsonResponse
from django.shortcuts import render, redirect
from django.views.decorators.http import require_GET, require_POST

from .models import Activity, Feedback, CATEGORIES, CITIES, get_profile
from .services import recommend, validate_prefs, activity_dict


def _ensure_seeded():
    if not Activity.objects.exists():
        call_command('seed_activities', verbosity=0)


def index(request):
    _ensure_seeded()
    cities = [{'id': k, 'label': v} for k, v in CITIES if k]
    return render(request, 'index.html', {'categories': CATEGORIES, 'cities': cities})


@require_GET
def privacy_view(request):
    return render(request, 'privacy.html')


@require_GET
def robots_txt(request):
    sitemap_url = request.build_absolute_uri('/sitemap.xml')
    body = f"User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nSitemap: {sitemap_url}\n"
    return HttpResponse(body, content_type='text/plain; charset=utf-8')


@require_GET
def sitemap_xml(request):
    urls = [request.build_absolute_uri('/'), request.build_absolute_uri('/privacy/'), request.build_absolute_uri('/accounts/login/')]
    items = ''.join(f"<url><loc>{u}</loc><changefreq>weekly</changefreq></url>" for u in urls)
    xml = f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{items}</urlset>'
    return HttpResponse(xml, content_type='application/xml; charset=utf-8')


def _json(request):
    try:
        data = json.loads(request.body or '{}')
        return data if isinstance(data, dict) else None
    except ValueError:
        return None


@receiver(user_logged_in)
def _merge_guest_session(sender, request, user, **kwargs):
    """Merge any guest-session saved/skipped/excluded/learn data into the user's persistent profile."""
    profile = get_profile(user)
    s = request.session
    saved_ids = s.get('saved', [])
    if saved_ids:
        profile.saved_activities.add(*Activity.objects.filter(id__in=saved_ids, active=True))
    if s.get('dismissed'):
        profile.dismissed_ids = list(set(profile.dismissed_ids or []) | set(s['dismissed']))
    if s.get('excluded'):
        profile.excluded_ids = list(set(profile.excluded_ids or []) | set(s['excluded']))
    if s.get('learn'):
        merged = dict(profile.learn or {})
        for k, v in s['learn'].items():
            merged[k] = max(-3, min(3, merged.get(k, 0) + v))
        profile.learn = merged
    profile.save()
    s['saved'] = list(profile.saved_activities.values_list('id', flat=True))
    s['dismissed'] = profile.dismissed_ids
    s['excluded'] = profile.excluded_ids
    s['learn'] = profile.learn


@require_POST
def recommend_view(request):
    data = _json(request)
    if data is None:
        return JsonResponse({'error': 'Invalid request body.'}, status=400)
    errors = validate_prefs(data)
    if errors:
        return JsonResponse({'errors': errors}, status=400)
    _ensure_seeded()
    s = request.session
    if request.user.is_authenticated:
        profile = get_profile(request.user)
        if data.get('reset'):
            profile.dismissed_ids = []
            profile.save(update_fields=['dismissed_ids'])
            s['dismissed'] = []
        dismissed = profile.dismissed_ids or []
        excluded = profile.excluded_ids or []
        learn = (profile.learn or {}) if data.get('consent') else {}
    else:
        if data.get('reset'):
            s['dismissed'] = []
        dismissed = s.get('dismissed', [])
        excluded = s.get('excluded', [])
        learn = s.get('learn', {}) if data.get('consent') else {}
    return JsonResponse({'results': recommend(data, dismissed, excluded, learn)})


DELTAS = {'save': 1, 'skip': -1, 'exclude': -1}


@require_POST
def feedback_view(request):
    data = _json(request)
    action, consent = (data or {}).get('action'), (data or {}).get('consent', False)
    rating = (data or {}).get('rating')
    if action not in ('save', 'unsave', 'skip', 'exclude', 'rate', 'report'):
        return JsonResponse({'error': 'Unknown action.'}, status=400)
    try:
        act = Activity.objects.get(pk=data.get('activity_id'), active=True)
    except (Activity.DoesNotExist, TypeError, ValueError):
        return JsonResponse({'error': 'Activity not found.'}, status=404)
    if action == 'rate' and (not isinstance(rating, int) or not 1 <= rating <= 5):
        return JsonResponse({'error': 'Rating must be 1 to 5.'}, status=400)

    s = request.session
    lists = {'save': 'saved', 'unsave': 'saved', 'skip': 'dismissed', 'exclude': 'excluded'}
    if request.user.is_authenticated:
        profile = get_profile(request.user)
        if action == 'save':
            profile.saved_activities.add(act)
        elif action == 'unsave':
            profile.saved_activities.remove(act)
        elif action == 'skip':
            profile.dismissed_ids = list(set(profile.dismissed_ids or []) | {act.id})
        elif action == 'exclude':
            profile.excluded_ids = list(set(profile.excluded_ids or []) | {act.id})
        if consent and action != 'report':
            delta = DELTAS[action] if action in DELTAS else (1 if rating >= 4 else -1 if rating <= 2 else 0) if action == 'rate' else 0
            learn = dict(profile.learn or {})
            for c in act.category_list():
                learn[c] = max(-3, min(3, learn.get(c, 0) + delta))
            profile.learn = learn
        profile.save()
        s['saved'] = list(profile.saved_activities.values_list('id', flat=True))
    else:
        if action in lists:
            cur = set(s.get(lists[action], []))
            (cur.discard if action == 'unsave' else cur.add)(act.id)
            s[lists[action]] = list(cur)
        if consent and action != 'report':
            if action in DELTAS:
                delta = DELTAS[action]
            elif action == 'rate':
                delta = 1 if rating >= 4 else -1 if rating <= 2 else 0
            else:
                delta = 0
            learn = s.get('learn', {})
            for c in act.category_list():
                learn[c] = max(-3, min(3, learn.get(c, 0) + delta))
            s['learn'] = learn
    # Privacy: only reports (needed by admins) or consented feedback is stored.
    if action == 'report' or (consent and action != 'unsave'):
        Feedback.objects.create(activity=act, action=action, rating=rating if action == 'rate' else None)
    return JsonResponse({'ok': True})


@require_GET
def saved_view(request):
    if request.user.is_authenticated:
        acts = get_profile(request.user).saved_activities.filter(active=True)
    else:
        ids = request.session.get('saved', [])
        acts = Activity.objects.filter(id__in=ids, active=True)
    return JsonResponse({'results': [activity_dict(a) for a in acts]})


def progress_view(request):
    if not request.user.is_authenticated:
        return JsonResponse({'authenticated': False})
    profile = get_profile(request.user)
    if request.method == 'POST':
        data = _json(request)
        if data is None:
            return JsonResponse({'error': 'Invalid body'}, status=400)
        merge = bool(data.get('merge'))
        pts = int(data.get('points') or 0)
        stk = int(data.get('streak') or 0)
        ld = str(data.get('last_done') or '')[:16]
        days = [str(x)[:16] for x in (data.get('completed_days') or []) if isinstance(x, str)][-30:]
        quests = data.get('completed_quests') or {}
        if merge:
            profile.points = max(profile.points, pts)
            profile.streak = max(profile.streak, stk)
            if ld > (profile.last_done or ''):
                profile.last_done = ld
            profile.completed_days = sorted(set(profile.completed_days or []) | set(days))[-30:]
            merged_q = dict(profile.completed_quests or {})
            for d_key, q_list in quests.items():
                if isinstance(q_list, list):
                    merged_q[str(d_key)[:16]] = sorted(set(merged_q.get(str(d_key)[:16], [])) | {int(x) for x in q_list})
            profile.completed_quests = merged_q
        else:
            profile.points = max(0, pts)
            profile.streak = max(0, stk)
            profile.last_done = ld
            profile.completed_days = days
            if isinstance(quests, dict):
                profile.completed_quests = quests
        profile.save()
    return JsonResponse({
        'authenticated': True,
        'points': profile.points,
        'streak': profile.streak,
        'last_done': profile.last_done,
        'completed_days': profile.completed_days or [],
        'completed_quests': profile.completed_quests or {},
    })


@require_GET
def city_events_view(request):
    _ensure_seeded()
    city = (request.GET.get('city') or '').lower().strip()
    date_str = (request.GET.get('date') or '').strip()
    today_d = date.today()
    next_y = today_d.year + (1 if today_d.month == 12 else 0)
    next_m = 1 if today_d.month == 12 else today_d.month + 1
    max_d = date(next_y, next_m, min(today_d.day, calendar.monthrange(next_y, next_m)[1]))
    target_d = today_d
    if date_str:
        try:
            target_d = max(today_d, min(max_d, date.fromisoformat(date_str)))
        except ValueError:
            return JsonResponse({'error': 'Invalid date.'}, status=400)
    qs = Activity.objects.filter(active=True).exclude(city='')
    if city and city != 'all':
        qs = qs.filter(city=city)
    qs = qs.filter(
        Q(event_date__isnull=True) |
        Q(event_date__lte=max_d, event_end_date__gte=target_d) |
        Q(event_end_date__isnull=True, event_date__gte=target_d, event_date__lte=max_d)
    )
    items = sorted(
        qs,
        key=lambda a: (
            1 if (a.event_date and a.event_end_date and (a.event_end_date - a.event_date).days >= 20) else 0,
            a.event_date or max_d,
            a.estimated_cost,
        ),
    )
    return JsonResponse({
        'results': [activity_dict(a) for a in items],
        'window': {'start': today_d.isoformat(), 'end': max_d.isoformat(), 'selected': target_d.isoformat()},
    })


def signup(request):
    form = UserCreationForm(request.POST or None)
    if request.method == 'POST' and form.is_valid():
        login(request, form.save())
        return redirect('/')
    return render(request, 'registration/signup.html', {'form': form})


def _login_google_email(request, email, first_name='', last_name=''):
    User = get_user_model()
    user = User.objects.filter(email__iexact=email).first()
    if not user:
        base_name = email.split('@')[0][:24] or 'kipinouser'
        username = base_name
        suffix = 1
        while User.objects.filter(username=username).exists():
            username = f'{base_name}_{suffix}'
            suffix += 1
        user = User.objects.create_user(
            username=username,
            email=email,
            first_name=first_name[:30],
            last_name=last_name[:150],
        )
        user.set_unusable_password()
        user.save()
    login(request, user)


def google_login(request):
    client_id = settings.GOOGLE_OAUTH_CLIENT_ID
    if not client_id or not settings.GOOGLE_OAUTH_CLIENT_SECRET:
        if settings.DEBUG:
            if request.method == 'POST':
                email = (request.POST.get('email') or '').strip().lower()
                name = (request.POST.get('name') or '').strip()
                if '@' in email:
                    _login_google_email(request, email, first_name=name)
                    return redirect('/')
            return render(request, 'registration/google_dev.html')
        messages.error(request, 'Google Sign-In is not configured on this server.')
        return redirect('/accounts/login/')
    state = secrets.token_urlsafe(24)
    request.session['google_oauth_state'] = state
    redirect_uri = request.build_absolute_uri('/accounts/google/callback/')
    params = urlencode({
        'client_id': client_id,
        'redirect_uri': redirect_uri,
        'response_type': 'code',
        'scope': 'openid email profile',
        'state': state,
        'prompt': 'select_account',
    })
    return redirect('https://accounts.google.com/o/oauth2/v2/auth?' + params)


@require_GET
def google_callback(request):
    if request.GET.get('error'):
        messages.error(request, 'Google Sign-In was cancelled.')
        return redirect('/accounts/login/')
    expected_state = request.session.pop('google_oauth_state', None)
    if not expected_state or request.GET.get('state') != expected_state:
        messages.error(request, 'Invalid Google Sign-In state. Please try again.')
        return redirect('/accounts/login/')
    code = request.GET.get('code')
    if not code:
        messages.error(request, 'Missing authorization code from Google.')
        return redirect('/accounts/login/')

    redirect_uri = request.build_absolute_uri('/accounts/google/callback/')
    token_data = urlencode({
        'code': code,
        'client_id': settings.GOOGLE_OAUTH_CLIENT_ID,
        'client_secret': settings.GOOGLE_OAUTH_CLIENT_SECRET,
        'redirect_uri': redirect_uri,
        'grant_type': 'authorization_code',
    }).encode()
    try:
        req = Request('https://oauth2.googleapis.com/token', data=token_data, method='POST')
        with urlopen(req, timeout=10) as resp:
            tokens = json.loads(resp.read().decode())
        access_token = tokens.get('access_token')
        if not access_token:
            raise ValueError('No access token')
        uireq = Request('https://www.googleapis.com/oauth2/v3/userinfo', headers={'Authorization': f'Bearer {access_token}'})
        with urlopen(uireq, timeout=10) as resp:
            info = json.loads(resp.read().decode())
    except (URLError, ValueError, KeyError):
        messages.error(request, 'Could not complete Google Sign-In. Check your OAuth credentials.')
        return redirect('/accounts/login/')

    email = (info.get('email') or '').strip().lower()
    if not email:
        messages.error(request, 'Google account did not return an email address.')
        return redirect('/accounts/login/')

    _login_google_email(
        request,
        email,
        first_name=(info.get('given_name') or ''),
        last_name=(info.get('family_name') or ''),
    )
    return redirect('/')
