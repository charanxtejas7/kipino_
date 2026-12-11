from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

CATEGORIES = [
    'Creative', 'Active', 'Outdoors', 'Mind', 'Social',
    'Chill', 'Learn', 'Music', 'Foodie', 'Books',
]

CITIES = [
    ('', 'Anywhere'),
    ('bengaluru', 'Bengaluru'),
    ('delhi', 'Delhi'),
    ('mumbai', 'Mumbai'),
    ('hyderabad', 'Hyderabad'),
    ('chennai', 'Chennai'),
    ('kolkata', 'Kolkata'),
]


class Activity(models.Model):
    SETTINGS = [('indoor', 'Indoor'), ('outdoor', 'Outdoor')]
    GROUPS = [('solo', 'Solo only'), ('group', 'Group only'), ('both', 'Solo or group')]
    ENERGY = [
        ('drained', 'Drained'),
        ('low', 'Low'),
        ('medium', 'Medium'),
        ('high', 'High'),
        ('hyper', 'Hyper'),
    ]

    title = models.CharField(max_length=120, unique=True)
    description = models.TextField(blank=True)
    categories = models.CharField(max_length=160, help_text='Comma-separated, e.g. Creative,Chill')
    duration_minutes = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    estimated_cost = models.PositiveIntegerField(default=0, help_text='In rupees; 0 = free')
    setting = models.CharField(max_length=10, choices=SETTINGS)
    group_type = models.CharField(max_length=10, choices=GROUPS, default='both')
    energy = models.CharField(max_length=10, choices=ENERGY, default='medium')
    city = models.CharField(max_length=20, choices=CITIES, blank=True, default='')
    venue = models.CharField(max_length=140, blank=True, default='')
    event_date = models.DateField(null=True, blank=True)
    event_end_date = models.DateField(null=True, blank=True)
    event_url = models.URLField(max_length=300, blank=True, default='')
    safety_notes = models.CharField(max_length=200, blank=True)
    active = models.BooleanField(default=True)

    class Meta:
        verbose_name_plural = 'activities'

    def category_list(self):
        return [c.strip() for c in self.categories.split(',') if c.strip()]

    def __str__(self):
        return self.title


class Feedback(models.Model):
    """Anonymous feedback. Rows for save/skip/rate are only stored with consent."""
    ACTIONS = [('save', 'Save'), ('skip', 'Skip'), ('rate', 'Rate'), ('exclude', 'Exclude'), ('report', 'Report')]
    activity = models.ForeignKey(Activity, on_delete=models.CASCADE)
    action = models.CharField(max_length=10, choices=ACTIONS)
    rating = models.PositiveSmallIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed = models.BooleanField(default=False)

    class Meta:
        ordering = ['-created_at']


class UserProfile(models.Model):
    """Persists saved activities, recommendation state, XP, streak, and daily quests per user."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='kipino_profile')
    saved_activities = models.ManyToManyField(Activity, blank=True, related_name='saved_by')
    dismissed_ids = models.JSONField(default=list, blank=True)
    excluded_ids = models.JSONField(default=list, blank=True)
    learn = models.JSONField(default=dict, blank=True)
    points = models.PositiveIntegerField(default=0)
    streak = models.PositiveIntegerField(default=0)
    last_done = models.CharField(max_length=16, blank=True, default='')
    completed_days = models.JSONField(default=list, blank=True)
    completed_quests = models.JSONField(default=dict, blank=True)

    def __str__(self):
        return f'Profile({self.user})'


def get_profile(user):
    profile, _ = UserProfile.objects.get_or_create(user=user)
    return profile
