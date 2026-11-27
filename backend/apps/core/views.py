from drf_spectacular.utils import extend_schema
from django.db import transaction
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdministrator
from apps.core.models import WebsiteSettings
from apps.core.serializers import WebsiteSettingsSerializer


class HealthSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["ok"])


class HealthView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=HealthSerializer)
    def get(self, request):
        return Response({"status": "ok"})


class WebsiteSettingsView(APIView):
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    def get_permissions(self):
        if self.request.method in {"GET", "HEAD", "OPTIONS"}:
            return [AllowAny()]
        return [IsAdministrator()]

    def get_object(self):
        return WebsiteSettings.objects.filter(pk=1).first() or WebsiteSettings(pk=1)

    def get(self, request):
        serializer = WebsiteSettingsSerializer(
            self.get_object(),
            context={"request": request},
        )
        return Response(serializer.data)

    def put(self, request):
        return self._update(request, partial=False)

    def patch(self, request):
        return self._update(request, partial=True)

    def _update(self, request, *, partial):
        settings = self.get_object()
        serializer = WebsiteSettingsSerializer(
            settings,
            data=request.data,
            partial=partial,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            settings, _ = WebsiteSettings.objects.get_or_create(pk=1)
            serializer.instance = settings
            settings = serializer.save()
        return Response(
            WebsiteSettingsSerializer(
                settings,
                context={"request": request},
            ).data,
            status=status.HTTP_200_OK,
        )
