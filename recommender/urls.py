from django.urls import path
from . import views

urlpatterns = [
    path('', views.index, name='index'),
    path('api/recommend', views.recommend_view),
    path('api/feedback', views.feedback_view),
    path('api/saved', views.saved_view),
    path('api/progress', views.progress_view),
    path('api/city-events', views.city_events_view),
    path('accounts/signup/', views.signup, name='signup'),
    path('accounts/google/login/', views.google_login, name='google_login'),
    path('accounts/google/callback/', views.google_callback, name='google_callback'),
]
