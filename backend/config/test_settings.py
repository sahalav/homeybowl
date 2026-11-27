import os

from .settings import *


DEBUG = True
SECURE_SSL_REDIRECT = False
DATABASES["default"].setdefault("TEST", {})["NAME"] = os.getenv(
    "TEST_DATABASE_NAME",
    "homeybowl_rbac_test",
)
