from django.contrib import admin
from .models import Activity, Feedback


@admin.action(description='Deactivate selected activities')
def deactivate(modeladmin, request, queryset):
    queryset.update(active=False)


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ('title', 'duration_minutes', 'estimated_cost', 'setting', 'group_type', 'active')
    list_filter = ('active', 'setting', 'group_type', 'energy')
    search_fields = ('title', 'categories')
    actions = [deactivate]


@admin.register(Feedback)
class FeedbackAdmin(admin.ModelAdmin):
    list_display = ('activity', 'action', 'rating', 'created_at', 'reviewed')
    list_filter = ('action', 'reviewed')
