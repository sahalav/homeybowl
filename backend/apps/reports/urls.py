from django.urls import path

from apps.reports.views import ReportsView


app_name = "reports"

urlpatterns = [
    path("", ReportsView.as_view(), name="reports"),
]
