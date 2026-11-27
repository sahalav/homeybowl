from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.accounts.permissions import Capability, HasRoleCapability
from apps.promotions.models import Offer
from apps.promotions.serializers import OfferSerializer, OfferValidateSerializer


class OfferViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Offer.objects.all()
    serializer_class = OfferSerializer

    def get_permissions(self):
        if self.action == "validate":
            return [AllowAny()]
        return [HasRoleCapability()]

    @property
    def required_capability(self):
        if self.action in {"list", "retrieve"}:
            return Capability.PROMOTIONS_VIEW
        return Capability.PROMOTIONS_MANAGE

    @action(detail=True, methods=("patch",), url_path="deactivate")
    def deactivate(self, request, pk=None):
        offer = self.get_object()
        if not offer.is_active:
            return Response(OfferSerializer(offer).data)
        offer.is_active = False
        offer.save(update_fields=("is_active", "updated_at"))
        return Response(OfferSerializer(offer).data)

    @action(detail=False, methods=("post",), url_path="validate")
    def validate(self, request):
        serializer = OfferValidateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        offer = serializer.validated_data["_offer"]
        subtotal = serializer.validated_data["_subtotal"]
        discount = serializer.validated_data["_discount"]
        return Response(
            {
                "code": offer.code,
                "name": offer.name,
                "discount_type": offer.discount_type,
                "discount_value": offer.discount_value,
                "subtotal": subtotal,
                "discount_amount": discount,
                "discounted_subtotal": subtotal - discount,
            },
            status=status.HTTP_200_OK,
        )
