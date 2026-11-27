from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.accounts.permissions import Capability, user_has_capability


class CatalogPermission(BasePermission):
    message = "Admin or Manager catalog management access is required."

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return user_has_capability(request.user, Capability.CATALOG_MANAGE)
