from django.urls import path

from apps.core.views import (
    CallRequestDetailView,
    CallRequestListCreateView,
    HealthView,
    WebsiteSettingsView,
)


app_name = "core"

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path(
        "website-settings/",
        WebsiteSettingsView.as_view(),
        name="website-settings",
    ),
    path(
        "call-requests/",
        CallRequestListCreateView.as_view(),
        name="call-request-list-create",
    ),
    path(
        "call-requests/<int:pk>/",
        CallRequestDetailView.as_view(),
        name="call-request-detail",
    ),
]
