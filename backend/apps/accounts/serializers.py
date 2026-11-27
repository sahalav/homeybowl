from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import (
    TokenObtainPairSerializer,
    TokenRefreshSerializer,
)
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import AdminUser


class AdminTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        if (
            not self.user.is_active
            or not self.user.is_staff
            or self.user.role not in AdminUser.Role.values
        ):
            raise AuthenticationFailed(
                "Admin access is not available for this account.",
                code="no_admin_access",
            )
        data["user"] = {
            "id": self.user.pk,
            "username": self.user.get_username(),
            "email": self.user.email,
            "role": self.user.role,
        }
        return data


class AdminTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        try:
            token = RefreshToken(attrs["refresh"])
        except TokenError as exc:
            raise InvalidToken("Token is invalid or expired.") from exc
        user_id = token.get(api_settings.USER_ID_CLAIM)
        user_model = get_user_model()
        has_admin_access = user_model.objects.filter(
            pk=user_id,
            is_active=True,
            is_staff=True,
            role__in=AdminUser.Role.values,
        ).exists()
        if not has_admin_access:
            raise AuthenticationFailed(
                "Admin access is not available for this account.",
                code="no_admin_access",
            )
        return super().validate(attrs)


class AdminLogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class AdminIdentitySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    email = serializers.EmailField(allow_blank=True)
    role = serializers.ChoiceField(choices=["admin", "manager", "operator"])
