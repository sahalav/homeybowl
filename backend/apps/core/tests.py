from io import BytesIO
from pathlib import Path
import tempfile

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from apps.core.models import CallRequest, WebsiteSettings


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



class CallRequestApiTests(APITestCase):
    url = "/api/v1/call-requests/"

    def setUp(self):
        user_model = get_user_model()
        self.admin = user_model.objects.create_user(
            username="calls-admin",
            password="Secure-test-password-2026!",
            role="admin",
            is_staff=True,
        )
        self.manager = user_model.objects.create_user(
            username="calls-manager",
            password="Secure-test-password-2026!",
            role="manager",
            is_staff=True,
        )
        self.operator = user_model.objects.create_user(
            username="calls-operator",
            password="Secure-test-password-2026!",
            role="operator",
            is_staff=True,
        )

    def test_customer_can_submit_valid_call_request(self):
        response = self.client.post(
            self.url,
            {
                "name": "  Amina Nair  ",
                "phone_number": "+91 98765 43210",
                "message": "Please call regarding catering for 20 guests.",
                "status": "completed",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["name"], "Amina Nair")
        self.assertEqual(response.data["phone_number"], "+91 98765 43210")
        self.assertEqual(response.data["status"], CallRequest.Status.PENDING)
        self.assertEqual(CallRequest.objects.count(), 1)

    def test_empty_and_invalid_phone_submissions_are_rejected(self):
        invalid_payloads = [
            {"name": "   ", "phone_number": "9876543210", "message": "Hello"},
            {"name": "Amina", "phone_number": "12345", "message": "Hello"},
            {"name": "Amina", "phone_number": "98765abc10", "message": "Hello"},
            {"name": "Amina", "phone_number": "9876543210", "message": "   "},
        ]

        for payload in invalid_payloads:
            response = self.client.post(self.url, payload, format="json")
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        self.assertEqual(CallRequest.objects.count(), 0)

    def test_admin_and_manager_can_view_search_update_and_delete(self):
        first = CallRequest.objects.create(
            name="Amina Nair",
            phone_number="9876543210",
            message="Catering inquiry",
        )
        second = CallRequest.objects.create(
            name="Rohan Menon",
            phone_number="9123456789",
            message="Table reservation",
            status=CallRequest.Status.CONTACTED,
        )

        self.assertEqual(
            self.client.get(self.url).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.client.force_authenticate(self.operator)
        self.assertEqual(
            self.client.get(self.url).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(self.manager)
        list_response = self.client.get(self.url, {"search": "Amina"})
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(list_response.data["count"], 1)
        self.assertEqual(list_response.data["results"][0]["id"], first.pk)

        status_response = self.client.get(self.url, {"status": "contacted"})
        self.assertEqual(status_response.status_code, status.HTTP_200_OK)
        self.assertEqual(status_response.data["count"], 1)
        self.assertEqual(status_response.data["results"][0]["id"], second.pk)

        patch_response = self.client.patch(
            f"{self.url}{first.pk}/",
            {"status": CallRequest.Status.COMPLETED},
            format="json",
        )
        self.assertEqual(patch_response.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_response.data["status"], CallRequest.Status.COMPLETED)
        self.assertEqual(patch_response.data["status_display"], "Completed")

        self.client.force_authenticate(self.admin)
        delete_response = self.client.delete(f"{self.url}{second.pk}/")
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(CallRequest.objects.filter(pk=second.pk).exists())