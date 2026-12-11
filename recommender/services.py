"""Transparent rule-based recommender: hard-constraint filter, then weighted scoring."""
from datetime import date
from django.db.models import Q
from .models import Activity, CATEGORIES, CITIES

WEIGHTS = {'interest': 3.0, 'energy': 2.0, 'time_fit': 1.5, 'city': 5.0, 'diversity_penalty': 1.2, 'learn_cap': 3}
LIMIT = 4
VALID_ENERGIES = (None, 'drained', 'low', 'medium', 'high', 'hyper')
VALID_CITIES = {c[0] for c in CITIES} | {'any'}


def validate_prefs(p):
    errors = {}
    if not isinstance(p.get('time'), int) or not 1 <= p['time'] <= 600:
        errors['time'] = 'Time must be between 1 and 600 minutes.'
    if not isinstance(p.get('budget'), int) or p['budget'] < 0:
        errors['budget'] = 'Budget must be 0 or more.'
    if p.get('setting') not in ('indoor', 'outdoor', 'any'):
        errors['setting'] = 'Choose indoor, outdoor or either.'
    if p.get('group') not in ('solo', 'group'):
        errors['group'] = 'Choose solo or group.'
    if p.get('energy') not in VALID_ENERGIES:
        errors['energy'] = 'Invalid energy choice.'
    if not set(p.get('interests', [])) <= set(CATEGORIES):
        errors['interests'] = 'Unknown interest category.'
    if p.get('city', '') not in VALID_CITIES:
        errors['city'] = 'Unknown city.'
    if p.get('date'):
        try:
            date.fromisoformat(p['date'])
        except (TypeError, ValueError):
            errors['date'] = 'Invalid date.'
    return errors


def activity_dict(a):
    return {
        'id': a.id,
        'title': a.title,
        'description': a.description,
        'categories': a.category_list(),
        'duration': a.duration_minutes,
        'cost': a.estimated_cost,
        'setting': a.setting,
        'group': a.group_type,
        'energy': a.energy,
        'city': a.city,
        'venue': a.venue,
        'event_date': a.event_date.isoformat() if a.event_date else None,
        'event_end_date': a.event_end_date.isoformat() if a.event_end_date else None,
        'event_url': a.event_url,
        'note': a.safety_notes,
    }


def hard_filter(p, dismissed, excluded):
    qs = Activity.objects.filter(active=True, duration_minutes__lte=p['time'], estimated_cost__lte=p['budget'])
    if p['setting'] != 'any':
        qs = qs.filter(setting=p['setting'])
    qs = qs.filter(group_type__in=['both', p['group']])
    city = p.get('city') or ''
    if city and city != 'any':
        qs = qs.filter(Q(city='') | Q(city=city))
    return qs.exclude(id__in=set(dismissed) | set(excluded))


def score(a, p, learn):
    s, why = 0.0, ['fits your %s window' % ('2+ hour' if p['time'] >= 120 else '%d-minute' % p['time'])]
    hits = [c for c in a.category_list() if c in p.get('interests', [])]
    if hits:
        s += WEIGHTS['interest'] * len(hits)
        why.append('matches your interest in ' + ' and '.join(h.lower() for h in hits))
    if p.get('energy') and a.energy == p['energy']:
        s += WEIGHTS['energy']
        why.append('suits your %s energy' % p['energy'])
    city = p.get('city') or ''
    if city and city != 'any' and a.city == city:
        s += WEIGHTS['city']
        why.append('happening in ' + city.title())
    s += min(a.duration_minutes / p['time'], 1) * WEIGHTS['time_fit']
    if p['setting'] != 'any':
        why.append('is ' + a.setting)
    if a.estimated_cost == 0:
        why.append('costs nothing')
    boost = sum(learn.get(c, 0) for c in a.category_list())
    if boost:
        s += boost
        why.append('is similar to things you liked' if boost > 0 else 'is less like things you skipped')
    return s, why


def recommend(p, dismissed=(), excluded=(), learn=None, limit=LIMIT):
    learn = learn or {}
    pool = [(a, *score(a, p, learn)) for a in hard_filter(p, dismissed, excluded)]
    out, used = [], {}
    while pool and len(out) < limit:  # greedy pick with category-diversity penalty
        def value(x):
            return x[1] - sum(used.get(c, 0) for c in x[0].category_list()) * WEIGHTS['diversity_penalty']
        best = max(pool, key=value)
        pool.remove(best)
        for c in best[0].category_list():
            used[c] = used.get(c, 0) + 1
        out.append({**activity_dict(best[0]), 'score': round(best[1], 2), 'why': best[2][:3]})
    return out
