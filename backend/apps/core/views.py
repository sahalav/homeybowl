from drf_spectacular.utils import extend_schema
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import Capability, HasRoleCapability, IsAdministrator
from apps.core.models import CallRequest, WebsiteSettings
from apps.core.serializers import (
    CallRequestAdminSerializer,
    CallRequestCreateSerializer,
    WebsiteSettingsSerializer,
)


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



class CallRequestPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class CallRequestListCreateView(APIView):
    required_capability = Capability.CALL_REQUESTS_VIEW

    def get_permissions(self):
        if self.request.method == "POST":
            return [AllowAny()]
        return [HasRoleCapability()]

    def post(self, request):
        serializer = CallRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        call_request = serializer.save()
        return Response(
            CallRequestCreateSerializer(call_request).data,
            status=status.HTTP_201_CREATED,
        )

    def get(self, request):
        queryset = CallRequest.objects.all()
        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(phone_number__icontains=search)
                | Q(message__icontains=search)
            )

        status_filter = request.query_params.get("status", "").strip().lower()
        if status_filter:
            if status_filter not in CallRequest.Status.values:
                return Response(
                    {"status": ["Select a valid call request status."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            queryset = queryset.filter(status=status_filter)

        paginator = CallRequestPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = CallRequestAdminSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class CallRequestDetailView(APIView):
    permission_classes = (HasRoleCapability,)

    @property
    def required_capability(self):
        if self.request.method in {"GET", "HEAD", "OPTIONS"}:
            return Capability.CALL_REQUESTS_VIEW
        return Capability.CALL_REQUESTS_MANAGE

    def get_object(self, pk):
        return get_object_or_404(CallRequest, pk=pk)

    def get(self, request, pk):
        call_request = self.get_object(pk)
        return Response(CallRequestAdminSerializer(call_request).data)

    def patch(self, request, pk):
        return self._update(request, pk, partial=True)

    def put(self, request, pk):
        return self._update(request, pk, partial=False)

    def _update(self, request, pk, *, partial):
        call_request = self.get_object(pk)
        serializer = CallRequestAdminSerializer(
            call_request,
            data=request.data,
            partial=partial,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        call_request = self.get_object(pk)
        call_request.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)