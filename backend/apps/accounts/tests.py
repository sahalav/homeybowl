from django.contrib import admin
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase, APIRequestFactory
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import AdminUser
from apps.accounts.permissions import (
    Capability,
    HasRoleCapability,
    IsAdministrator,
)
from django.conf import settings


class AdminAuthenticationTests(APITestCase):
    def setUp(self):
        cache.clear()
        user_model = get_user_model()
        self.admin = user_model.objects.create_superuser(
            username="homey-admin",
            email="admin@example.test",
            password="Secure-test-password-2026!",
        )
        self.customer = user_model.objects.create_user(
            username="non-admin",
            password="Secure-test-password-2026!",
        )
        self.manager = user_model.objects.create_user(
            username="manager",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.MANAGER,
            is_staff=True,
        )
        self.operator = user_model.objects.create_user(
            username="operator",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.OPERATOR,
            is_staff=True,
        )

    def permission_allows(self, user, capability):
        request = APIRequestFactory().get("/")
        request.user = user
        view = type("CapabilityView", (), {"required_capability": capability})()
        return HasRoleCapability().has_permission(request, view)

    def test_staff_user_can_log_in_and_receive_admin_identity(self):
        response = self.client.post(
            "/api/v1/auth/token/",
            {"username": "homey-admin", "password": "Secure-test-password-2026!"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["user"]["role"], "admin")
        self.assertNotIn("password", response.data["user"])

    def test_manager_and_operator_can_log_in_with_their_role(self):
        for user in (self.manager, self.operator):
            response = self.client.post(
                "/api/v1/auth/token/",
                {
                    "username": user.username,
                    "password": "Secure-test-password-2026!",
                },
                format="json",
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(response.data["user"]["role"], user.role)

    def test_staff_login_accepts_preflight_from_vite_port_5174(self):
        for origin in (
            "http://localhost:5174",
            "http://127.0.0.1:5174",
        ):
            with self.subTest(origin=origin):
                response = self.client.options(
                    "/api/v1/auth/token/",
                    HTTP_ORIGIN=origin,
                    HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
                    HTTP_ACCESS_CONTROL_REQUEST_HEADERS="content-type",
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(
                    response["Access-Control-Allow-Origin"],
                    origin,
                )

    def test_non_staff_user_cannot_log_in(self):
        response = self.client.post(
            "/api/v1/auth/token/",
            {"username": "non-admin", "password": "Secure-test-password-2026!"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertNotIn("access", response.data)

    def test_invalid_password_does_not_issue_tokens(self):
        response = self.client.post(
            "/api/v1/auth/token/",
            {"username": "homey-admin", "password": "incorrect-password"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertNotIn("access", response.data)

    def test_admin_identity_endpoint_requires_jwt(self):
        anonymous_response = self.client.get("/api/v1/auth/me/")
        self.assertEqual(
            anonymous_response.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        token = RefreshToken.for_user(self.admin).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        response = self.client.get("/api/v1/auth/me/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["username"], "homey-admin")
        self.assertEqual(response.data["role"], "admin")

    def test_non_staff_jwt_cannot_access_admin_identity(self):
        access = str(RefreshToken.for_user(self.customer).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        response = self.client.get("/api/v1/auth/me/")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_manager_and_operator_can_access_their_own_identity(self):
        for user in (self.manager, self.operator):
            refresh = RefreshToken.for_user(user)
            token = refresh.access_token
            self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
            response = self.client.get("/api/v1/auth/me/")

            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(response.data["role"], user.role)

            refresh_response = self.client.post(
                "/api/v1/auth/token/refresh/",
                {"refresh": str(refresh)},
                format="json",
            )
            self.assertEqual(
                refresh_response.status_code,
                status.HTTP_200_OK,
            )

    def test_staff_user_with_unknown_role_cannot_obtain_jwt(self):
        unknown_role = get_user_model().objects.create_user(
            username="unknown-role",
            password="Secure-test-password-2026!",
            role="unknown",
            is_staff=True,
        )

        response = self.client.post(
            "/api/v1/auth/token/",
            {
                "username": unknown_role.username,
                "password": "Secure-test-password-2026!",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertNotIn("access", response.data)

    def test_api_schema_and_docs_require_admin_access(self):
        anonymous_response = self.client.get("/api/schema/")
        self.assertEqual(
            anonymous_response.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        access = str(RefreshToken.for_user(self.admin).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        schema_response = self.client.get("/api/schema/")
        docs_response = self.client.get("/api/docs/")

        self.assertEqual(schema_response.status_code, status.HTTP_200_OK)
        self.assertEqual(docs_response.status_code, status.HTTP_200_OK)

    def test_admin_user_is_registered_and_staff_can_view_user_list(self):
        self.assertTrue(admin.site.is_registered(AdminUser))

        self.client.force_login(self.admin)
        response = self.client.get("/admin/accounts/adminuser/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertContains(response, self.admin.username)

    def test_manager_and_operator_cannot_manage_staff_accounts(self):
        for user in (self.manager, self.operator):
            self.client.force_login(user)
            response = self.client.get("/admin/accounts/adminuser/")

            self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
            self.client.logout()

    def test_role_capabilities_follow_the_approved_policy(self):
        self.assertTrue(
            self.permission_allows(self.manager, Capability.CATALOG_MANAGE)
        )
        self.assertTrue(
            self.permission_allows(self.manager, Capability.PAYMENTS_VIEW)
        )
        self.assertFalse(
            self.permission_allows(self.manager, Capability.ADMIN_USERS_MANAGE)
        )
        self.assertFalse(
            self.permission_allows(self.manager, Capability.SETTINGS_MANAGE)
        )

        self.assertTrue(
            self.permission_allows(self.operator, Capability.ORDERS_VIEW)
        )
        self.assertTrue(
            self.permission_allows(
                self.operator,
                Capability.ORDERS_STATUS_UPDATE,
            )
        )
        self.assertTrue(
            self.permission_allows(
                self.operator,
                Capability.DELIVERY_STATUS_UPDATE,
            )
        )
        self.assertFalse(
            self.permission_allows(self.operator, Capability.CATALOG_MANAGE)
        )
        self.assertFalse(
            self.permission_allows(self.operator, Capability.PAYMENTS_VIEW)
        )

    def test_administrator_role_can_manage_accounts_and_all_capabilities(self):
        request = APIRequestFactory().get("/")
        request.user = self.admin
        self.assertTrue(IsAdministrator().has_permission(request, None))
        self.assertTrue(
            self.permission_allows(self.admin, Capability.SETTINGS_MANAGE)
        )

    def test_api_default_permission_is_administrator_only(self):
        self.assertEqual(
            settings.REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"],
            ["apps.accounts.permissions.IsAdministrator"],
        )

    def test_refresh_rotates_and_blacklists_previous_refresh_token(self):
        refresh = str(RefreshToken.for_user(self.admin))
        response = self.client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": refresh},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertNotEqual(response.data["refresh"], refresh)

        reused_response = self.client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": refresh},
            format="json",
        )
        self.assertEqual(reused_response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_is_denied_after_user_loses_admin_access(self):
        refresh = str(RefreshToken.for_user(self.admin))
        self.admin.is_staff = False
        self.admin.save(update_fields=["is_staff"])

        response = self.client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": refresh},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_malformed_refresh_token_is_rejected(self):
        response = self.client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": "not-a-valid-token"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_blacklists_the_callers_refresh_token(self):
        refresh = str(RefreshToken.for_user(self.admin))
        access = str(RefreshToken.for_user(self.admin).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        response = self.client.post(
            "/api/v1/auth/logout/",
            {"refresh": refresh},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_205_RESET_CONTENT)

        refresh_response = self.client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": refresh},
            format="json",
        )
        self.assertEqual(
            refresh_response.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_logout_rejects_another_users_refresh_token(self):
        own_access = str(RefreshToken.for_user(self.admin).access_token)
        other_refresh = str(RefreshToken.for_user(self.customer))
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {own_access}")

        response = self.client.post(
            "/api/v1/auth/logout/",
            {"refresh": other_refresh},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
