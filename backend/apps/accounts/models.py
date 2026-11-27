from django.contrib.auth.models import AbstractUser
from django.contrib.auth.models import UserManager
from django.db import models


class AdminUserManager(UserManager):
    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("role", AdminUser.Role.ADMIN)
        return super().create_superuser(username, email, password, **extra_fields)


class AdminUser(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "admin", "Administrator"
        MANAGER = "manager", "Manager"
        OPERATOR = "operator", "Operator"

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.OPERATOR,
    )

    objects = AdminUserManager()

    def __str__(self):
        return self.username
