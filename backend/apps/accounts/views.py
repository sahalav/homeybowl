from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from drf_spectacular.utils import extend_schema

from apps.accounts.serializers import (
    AdminIdentitySerializer,
    AdminLogoutSerializer,
    AdminTokenObtainPairSerializer,
    AdminTokenRefreshSerializer,
)
from apps.accounts.permissions import IsAdminStaff


class AdminAuthThrottle(AnonRateThrottle):
    scope = "admin_auth"


class AdminTokenObtainPairView(TokenObtainPairView):
    permission_classes = [AllowAny]
    throttle_classes = [AdminAuthThrottle]
    serializer_class = AdminTokenObtainPairSerializer


class AdminTokenRefreshView(TokenRefreshView):
    permission_classes = [AllowAny]
    throttle_classes = [AdminAuthThrottle]
    serializer_class = AdminTokenRefreshSerializer


class AdminMeView(APIView):
    permission_classes = [IsAdminStaff]

    @extend_schema(responses=AdminIdentitySerializer)
    def get(self, request):
        user = request.user
        return Response(
            {
                "id": user.pk,
                "username": user.get_username(),
                "email": user.email,
                "role": user.role,
            }
        )


class AdminLogoutView(APIView):
    permission_classes = [IsAdminStaff]

    @extend_schema(
        request=AdminLogoutSerializer,
        responses={status.HTTP_205_RESET_CONTENT: None},
    )
    def post(self, request):
        serializer = AdminLogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = RefreshToken(serializer.validated_data["refresh"])
        except TokenError as exc:
            raise ValidationError({"refresh": "Invalid or expired refresh token."}) from exc

        token_user_id = token.get(api_settings.USER_ID_CLAIM)
        if str(token_user_id) != str(request.user.pk):
            return Response(
                {"detail": "The refresh token does not belong to this account."},
                status=status.HTTP_403_FORBIDDEN,
            )

        token.blacklist()
        return Response(status=status.HTTP_205_RESET_CONTENT)
