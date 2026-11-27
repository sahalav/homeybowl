from django.urls import path

from apps.accounts.views import (
    AdminLogoutView,
    AdminMeView,
    AdminTokenObtainPairView,
    AdminTokenRefreshView,
)


app_name = "accounts"

urlpatterns = [
    path("token/", AdminTokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("token/refresh/", AdminTokenRefreshView.as_view(), name="token_refresh"),
    path("logout/", AdminLogoutView.as_view(), name="logout"),
    path("me/", AdminMeView.as_view(), name="me"),
]
