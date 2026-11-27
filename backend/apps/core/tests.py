from io import BytesIO
from pathlib import Path
import tempfile

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from apps.core.models import WebsiteSettings


class HealthApiTests(APITestCase):
    def test_health_endpoint_is_public_and_returns_status(self):
        response = self.client.get("/api/v1/health/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {"status": "ok"})


class WebsiteSettingsApiTests(APITestCase):
    url = "/api/v1/website-settings/"

    def setUp(self):
        self.user_model = get_user_model()
        self.admin = self.user_model.objects.create_user(
            username="settings-admin",
            password="test-password",
            role="admin",
            is_staff=True,
        )
        self.manager = self.user_model.objects.create_user(
            username="settings-manager",
            password="test-password",
            role="manager",
            is_staff=True,
        )

    @staticmethod
    def make_png_upload(name="homey-bowl.png"):
        image_buffer = BytesIO()
        Image.new("RGB", (1, 1), color="white").save(image_buffer, format="PNG")
        return SimpleUploadedFile(
            name,
            image_buffer.getvalue(),
            content_type="image/png",
        )

    def test_public_read_returns_existing_business_defaults_without_writing(self):
        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["business_name"], "Homey Bowl")
        self.assertEqual(response.data["whatsapp_number"], "917510165163")
        self.assertEqual(response.data["delivery_timings"], "")
        self.assertEqual(response.data["estimated_delivery_time"], "")
        self.assertIsNone(response.data["minimum_order_amount"])
        self.assertEqual(response.data["delivery_policy"], "")
        self.assertEqual(response.data["cancellation_policy"], "")
        self.assertEqual(WebsiteSettings.objects.count(), 0)

    def test_public_read_returns_admin_delivery_information(self):
        WebsiteSettings.objects.create(
            delivery_timings="Daily, 11 AM–10 PM",
            estimated_delivery_time="30–45 minutes",
            minimum_order_amount="250.00",
            delivery_policy="Free delivery within listed areas.",
            cancellation_policy="Contact us promptly to cancel.",
        )

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["delivery_timings"], "Daily, 11 AM–10 PM")
        self.assertEqual(response.data["estimated_delivery_time"], "30–45 minutes")
        self.assertEqual(response.data["minimum_order_amount"], "250.00")
        self.assertEqual(
            response.data["delivery_policy"],
            "Free delivery within listed areas.",
        )
        self.assertEqual(
            response.data["cancellation_policy"],
            "Contact us promptly to cancel.",
        )

    def test_only_admin_can_update_settings(self):
        self.client.force_authenticate(self.manager)
        response = self.client.patch(
            self.url,
            {"delivery_policy": "Unauthorized policy change"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(WebsiteSettings.objects.exists())

    def test_admin_can_update_delivery_information(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            self.url,
            {
                "delivery_timings": "Daily, 11 AM–10 PM",
                "estimated_delivery_time": "30–45 minutes",
                "minimum_order_amount": "250.00",
                "delivery_policy": "Free delivery within listed areas.",
                "cancellation_policy": "Contact us promptly to cancel.",
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )
        self.assertEqual(response.data["delivery_timings"], "Daily, 11 AM–10 PM")
        self.assertEqual(response.data["estimated_delivery_time"], "30–45 minutes")
        self.assertEqual(response.data["minimum_order_amount"], "250.00")
        self.assertEqual(
            response.data["delivery_policy"],
            "Free delivery within listed areas.",
        )
        self.assertEqual(
            response.data["cancellation_policy"],
            "Contact us promptly to cancel.",
        )
        self.assertEqual(WebsiteSettings.objects.count(), 1)

    def test_admin_cannot_save_negative_minimum_order_amount(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            self.url,
            {"minimum_order_amount": "-1.00"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("minimum_order_amount", response.data)
        self.assertFalse(WebsiteSettings.objects.exists())

        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            self.url,
            {
                "business_name": "Homey Bowl Updated",
                "whatsapp_number": "917510165163",
                "email": "",
            },
            format="json",
        )
        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )
        self.assertEqual(response.data["business_name"], "Homey Bowl Updated")
        self.assertEqual(response.data["whatsapp_number"], "917510165163")
        self.assertEqual(response.data["email"], "")
        self.assertEqual(WebsiteSettings.objects.count(), 1)

    def test_unauthenticated_user_cannot_update_settings(self):
        response = self.client.patch(
            self.url,
            {"business_name": "Unauthenticated Attempt"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(WebsiteSettings.objects.exists())

    def test_admin_cannot_save_invalid_whatsapp_number(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            self.url,
            {"whatsapp_number": "not-a-number"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("whatsapp_number", response.data)
        self.assertFalse(WebsiteSettings.objects.exists())

    def test_admin_can_upload_raster_logo(self):
        image = self.make_png_upload()
        temp_media = tempfile.TemporaryDirectory()
        self.addCleanup(temp_media.cleanup)

        self.client.force_authenticate(self.admin)
        with override_settings(MEDIA_ROOT=temp_media.name):
            response = self.client.patch(
                self.url,
                {"logo": image},
                format="multipart",
            )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("website/logos/", response.data["logo"])
        self.assertTrue(response.data["logo"].endswith(".png"))

    def test_admin_can_remove_existing_logo(self):
        temp_media = tempfile.TemporaryDirectory()
        self.addCleanup(temp_media.cleanup)
        self.client.force_authenticate(self.admin)

        with override_settings(MEDIA_ROOT=temp_media.name):
            upload_response = self.client.patch(
                self.url,
                {"logo": self.make_png_upload()},
                format="multipart",
            )
            self.assertEqual(upload_response.status_code, status.HTTP_200_OK)
            logo_relative_path = upload_response.data["logo"].split(
                "/media/",
                1,
            )[1]
            logo_path = Path(temp_media.name) / logo_relative_path
            self.assertTrue(logo_path.is_file())

            with self.captureOnCommitCallbacks(execute=True):
                response = self.client.patch(
                    self.url,
                    {"clear_logo": "true"},
                    format="multipart",
                )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.data["logo"])
        self.assertFalse(logo_path.exists())

    def test_logo_upload_is_limited_to_five_megabytes(self):
        image = SimpleUploadedFile(
            "large.png",
            b"x" * (5 * 1024 * 1024 + 1),
            content_type="image/png",
        )
        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            self.url,
            {"logo": image},
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Logo file size cannot exceed 5 MB.", str(response.data))
        self.assertFalse(WebsiteSettings.objects.exists())

    def test_logo_upload_rejects_non_image_files(self):
        image = SimpleUploadedFile(
            "not-an-image.png",
            b"not an image",
            content_type="image/png",
        )
        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            self.url,
            {"logo": image},
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("logo", response.data)
        self.assertFalse(WebsiteSettings.objects.exists())
