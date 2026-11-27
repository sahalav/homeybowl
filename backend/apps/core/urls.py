from django.urls import path

from apps.core.views import HealthView, WebsiteSettingsView


app_name = "core"

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path(
        "website-settings/",
        WebsiteSettingsView.as_view(),
        name="website-settings",
    ),
]
