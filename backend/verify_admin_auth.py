import os
import sys
from getpass import getpass

import django


os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from rest_framework import status
from rest_framework.test import APIClient


def main():
    username = input("Admin username: ").strip()
    password = getpass("Admin password (hidden): ")

    client = APIClient()
    login_response = client.post(
        "/api/v1/auth/token/",
        {"username": username, "password": password},
        format="json",
    )
    if login_response.status_code != status.HTTP_200_OK:
        print(f"Admin login failed with HTTP {login_response.status_code}.")
        return 1

    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {login_response.data['access']}"
    )
    identity_response = client.get("/api/v1/auth/me/")
    if identity_response.status_code != status.HTTP_200_OK:
        print(
            "JWT-protected identity check failed with "
            f"HTTP {identity_response.status_code}."
        )
        return 1

    identity = identity_response.data
    print("Admin login succeeded; access token accepted.")
    print(f"Authenticated user: {identity['username']} ({identity['role']}).")
    print("Token values were not displayed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
