from rest_framework.permissions import BasePermission

from apps.accounts.models import AdminUser


class Capability:
    CATALOG_VIEW = "catalog.view"
    CATALOG_MANAGE = "catalog.manage"
    ORDERS_VIEW = "orders.view"
    ORDERS_MANAGE = "orders.manage"
    ORDERS_STATUS_UPDATE = "orders.status.update"
    CUSTOMERS_VIEW = "customers.view"
    CUSTOMERS_MANAGE = "customers.manage"
    DELIVERY_VIEW = "delivery.view"
    DELIVERY_MANAGE = "delivery.manage"
    DELIVERY_STATUS_UPDATE = "delivery.status.update"
    PAYMENTS_VIEW = "payments.view"
    PROMOTIONS_VIEW = "promotions.view"
    PROMOTIONS_MANAGE = "promotions.manage"
    REVIEWS_VIEW = "reviews.view"
    REVIEWS_MANAGE = "reviews.manage"
    GALLERY_VIEW = "gallery.view"
    GALLERY_MANAGE = "gallery.manage"
    REPORTS_VIEW = "reports.view"
    CALL_REQUESTS_VIEW = "call_requests.view"
    CALL_REQUESTS_MANAGE = "call_requests.manage"
    SETTINGS_MANAGE = "settings.manage"
    ADMIN_USERS_MANAGE = "admin_users.manage"


ALL_CAPABILITIES = frozenset(
    value
    for name, value in vars(Capability).items()
    if not name.startswith("_") and isinstance(value, str)
)


ROLE_CAPABILITIES = {
    AdminUser.Role.ADMIN: ALL_CAPABILITIES,
    AdminUser.Role.MANAGER: frozenset(
        {
            Capability.CATALOG_VIEW,
            Capability.CATALOG_MANAGE,
            Capability.ORDERS_VIEW,
            Capability.ORDERS_MANAGE,
            Capability.ORDERS_STATUS_UPDATE,
            Capability.CUSTOMERS_VIEW,
            Capability.CUSTOMERS_MANAGE,
            Capability.DELIVERY_VIEW,
            Capability.DELIVERY_MANAGE,
            Capability.DELIVERY_STATUS_UPDATE,
            Capability.PAYMENTS_VIEW,
            Capability.PROMOTIONS_VIEW,
            Capability.PROMOTIONS_MANAGE,
            Capability.REVIEWS_VIEW,
            Capability.REVIEWS_MANAGE,
            Capability.GALLERY_VIEW,
            Capability.GALLERY_MANAGE,
            Capability.REPORTS_VIEW,
            Capability.CALL_REQUESTS_VIEW,
            Capability.CALL_REQUESTS_MANAGE,
        }
    ),
    AdminUser.Role.OPERATOR: frozenset(
        {
            Capability.ORDERS_VIEW,
            Capability.ORDERS_STATUS_UPDATE,
            Capability.CUSTOMERS_VIEW,
            Capability.DELIVERY_VIEW,
            Capability.DELIVERY_STATUS_UPDATE,
        }
    ),
}


def is_active_staff_user(user):
    return bool(
        user
        and user.is_authenticated
        and user.is_active
        and user.is_staff
        and user.role in AdminUser.Role.values
    )


def is_administrator(user):
    return bool(
        is_active_staff_user(user)
        and (user.is_superuser or user.role == AdminUser.Role.ADMIN)
    )


def user_has_capability(user, capability):
    if not is_active_staff_user(user) or not capability:
        return False
    if user.is_superuser or user.role == AdminUser.Role.ADMIN:
        return True
    return capability in ROLE_CAPABILITIES.get(user.role, frozenset())


class IsAdminStaff(BasePermission):
    message = "Active staff access is required."

    def has_permission(self, request, view):
        return is_active_staff_user(request.user)


class IsAdministrator(BasePermission):
    message = "Administrator role is required."

    def has_permission(self, request, view):
        return is_administrator(request.user)


class HasRoleCapability(BasePermission):
    message = "Your role is not permitted to perform this action."

    def has_permission(self, request, view):
        capability = getattr(view, "required_capability", None)
        return user_has_capability(request.user, capability)

    def has_object_permission(self, request, view, obj):
        return self.has_permission(request, view)
