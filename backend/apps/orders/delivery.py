from rest_framework import mixins, viewsets
from rest_framework.permissions import AllowAny

from apps.accounts.permissions import (
    Capability,
    HasRoleCapability,
    user_has_capability,
)
from apps.orders.models import DeliveryArea
from apps.orders.serializers import DeliveryAreaSerializer


class DeliveryAreaViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = DeliveryAreaSerializer
    pagination_class = None

    def get_permissions(self):
        if self.action == "list":
            return [AllowAny()]
        return [HasRoleCapability()]

    @property
    def required_capability(self):
        if self.action == "retrieve":
            return Capability.DELIVERY_VIEW
        return Capability.DELIVERY_MANAGE

    def get_queryset(self):
        queryset = DeliveryArea.objects.all()
        if user_has_capability(self.request.user, Capability.DELIVERY_VIEW):
            return queryset
        return queryset.filter(is_active=True)
