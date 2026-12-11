import json
from django.core.exceptions import ValidationError
from django.test import TestCase
from .models import Activity, Feedback
from .services import recommend, validate_prefs

BASE = dict(time=20, budget=0, setting='indoor', group='solo', interests=[], energy=None)


def make(title, **kw):
    d = dict(title=title, description='d', categories='Chill', duration_minutes=10, estimated_cost=0,
             setting='indoor', group_type='both', energy='low')
    d.update(kw)
    return Activity.objects.create(**d)


class RecommenderTests(TestCase):
    def setUp(self):
        Activity.objects.all().delete()

    def test_T01_valid_preferences_return_explained_results(self):
        make('A'); r = recommend(BASE)
        self.assertTrue(r and r[0]['why'])

    def test_T02_no_match_returns_empty(self):
        make('A', setting='outdoor'); self.assertEqual(recommend(BASE), [])

    def test_T03_higher_match_ranks_first(self):
        make('Low', categories='Chill'); make('High', categories='Creative')
        r = recommend({**BASE, 'interests': ['Creative']}); self.assertEqual(r[0]['title'], 'High')

    def test_T04_duration_constraint(self):
        make('Long', duration_minutes=30); self.assertEqual(recommend({**BASE, 'time': 15}), [])

    def test_T05_budget_constraint(self):
        make('Pricey', estimated_cost=200); self.assertEqual(recommend(BASE), [])

    def test_T06_reason_mentions_time_limit(self):
        make('A'); self.assertIn('20-minute', recommend(BASE)[0]['why'][0])

    def test_T07_dismissed_not_repeated(self):
        a = make('A'); make('B')
        self.assertNotIn(a.id, [x['id'] for x in recommend(BASE, dismissed=[a.id])])

    def test_T08_negative_values_rejected(self):
        a = Activity(title='X', categories='Chill', duration_minutes=0, estimated_cost=0, setting='indoor')
        with self.assertRaises(ValidationError): a.full_clean()

    def test_T09_guest_flow_stores_no_profile(self):
        a = make('A')
        self.client.post('/api/feedback', json.dumps({'action': 'save', 'activity_id': a.id}), content_type='application/json')
        self.assertEqual(Feedback.objects.count(), 0)

    def test_T10_inactive_activity_hidden(self):
        make('A', active=False); self.assertEqual(recommend(BASE), [])

    def test_invalid_prefs_rejected_by_api(self):
        r = self.client.post('/api/recommend', json.dumps({**BASE, 'time': -5}), content_type='application/json')
        self.assertEqual(r.status_code, 400)

    def test_report_is_stored_for_admin_review(self):
        a = make('A')
        self.client.post('/api/feedback', json.dumps({'action': 'report', 'activity_id': a.id}), content_type='application/json')
        self.assertEqual(Feedback.objects.filter(action='report').count(), 1)
