from decimal import Decimal
from io import BytesIO, StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import CommandError
from django.core.management import call_command
from django.test import override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import AdminUser
from apps.catalog.models import Category, Product


class CatalogApiTests(APITestCase):
    def setUp(self):
        self.media_directory = TemporaryDirectory()
        self.media_settings = override_settings(
            MEDIA_ROOT=self.media_directory.name,
        )
        self.media_settings.enable()

        user_model = get_user_model()
        self.admin = user_model.objects.create_superuser(
            username="catalog-admin",
            email="catalog-admin@example.test",
            password="Secure-test-password-2026!",
        )
        self.manager = user_model.objects.create_user(
            username="catalog-manager",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.MANAGER,
            is_staff=True,
        )
        self.operator = user_model.objects.create_user(
            username="catalog-operator",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.OPERATOR,
            is_staff=True,
        )
        self.category = Category.objects.create(name="Rice & Biryani")

    def tearDown(self):
        self.media_settings.disable()
        self.media_directory.cleanup()

    @staticmethod
    def make_image_upload(name="food.png", image_format="PNG"):
        stream = BytesIO()
        Image.new("RGB", (4, 4), color=(200, 80, 40)).save(
            stream,
            format=image_format,
        )
        content_types = {
            "JPEG": "image/jpeg",
            "PNG": "image/png",
            "WEBP": "image/webp",
        }
        return SimpleUploadedFile(
            name,
            stream.getvalue(),
            content_type=content_types[image_format],
        )

    def create_product(self, **overrides):
        values = {
            "name": "Malabar Chicken Biryani",
            "category": self.category,
            "description": "Kaima rice with chicken and spices.",
            "price": Decimal("240.00"),
            "is_veg": False,
            "is_popular": True,
            "rating": Decimal("4.90"),
        }
        values.update(overrides)
        return Product.objects.create(**values)

    def test_public_reads_only_active_categories_and_available_products(self):
        inactive_category = Category.objects.create(
            name="Hidden Category",
            is_active=False,
        )
        available = self.create_product()
        unavailable = self.create_product(
            name="Unavailable Dish",
            is_available=False,
        )
        inactive = self.create_product(
            name="Inactive Dish",
            is_active=False,
        )
        hidden_category_product = self.create_product(
            name="Hidden Category Dish",
            category=inactive_category,
        )

        products_response = self.client.get("/api/v1/catalog/products/")
        category_response = self.client.get("/api/v1/catalog/categories/")

        self.assertEqual(products_response.status_code, status.HTTP_200_OK)
        self.assertEqual(category_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in products_response.data["results"]],
            [available.pk],
        )
        self.assertEqual(
            [item["slug"] for item in category_response.data["results"]],
            [self.category.slug],
        )
        self.assertNotIn(unavailable.pk, [item["id"] for item in products_response.data["results"]])
        self.assertNotIn(inactive.pk, [item["id"] for item in products_response.data["results"]])
        self.assertNotIn(
            hidden_category_product.pk,
            [item["id"] for item in products_response.data["results"]],
        )

    def test_admin_and_manager_can_create_update_and_delete_catalog_records(self):
        for user in (self.manager, self.admin):
            self.client.force_authenticate(user=user)
            category_response = self.client.post(
                "/api/v1/catalog/categories/",
                {"name": f"Category {user.username}", "display_order": 3},
                format="json",
            )
            self.assertEqual(category_response.status_code, status.HTTP_201_CREATED)
            category_slug = category_response.data["slug"]

            category_detail = self.client.get(
                f"/api/v1/catalog/categories/{category_slug}/"
            )
            category_update = self.client.patch(
                f"/api/v1/catalog/categories/{category_slug}/",
                {"description": f"Managed by {user.username}"},
                format="json",
            )
            self.assertEqual(category_detail.status_code, status.HTTP_200_OK)
            self.assertEqual(category_update.status_code, status.HTTP_200_OK)
            self.assertEqual(
                category_update.data["description"],
                f"Managed by {user.username}",
            )

            product_response = self.client.post(
                "/api/v1/catalog/products/",
                {
                    "name": f"Dish {user.username}",
                    "category": category_slug,
                    "price": "12.50",
                    "description": "Freshly prepared.",
                    "is_veg": True,
                    "is_popular": False,
                    "is_available": True,
                    "is_active": True,
                },
                format="json",
            )
            self.assertEqual(product_response.status_code, status.HTTP_201_CREATED)
            product_slug = product_response.data["slug"]

            product_detail = self.client.get(
                f"/api/v1/catalog/products/{product_slug}/"
            )
            self.assertEqual(product_detail.status_code, status.HTTP_200_OK)

            update_response = self.client.patch(
                f"/api/v1/catalog/products/{product_slug}/",
                {"is_available": False},
                format="json",
            )
            self.assertEqual(update_response.status_code, status.HTTP_200_OK)
            self.assertFalse(update_response.data["is_available"])

            delete_product_response = self.client.delete(
                f"/api/v1/catalog/products/{product_slug}/"
            )
            self.assertEqual(
                delete_product_response.status_code,
                status.HTTP_204_NO_CONTENT,
            )
            self.assertFalse(Product.objects.filter(slug=product_slug).exists())

            delete_category_response = self.client.delete(
                f"/api/v1/catalog/categories/{category_slug}/"
            )
            self.assertEqual(
                delete_category_response.status_code,
                status.HTTP_204_NO_CONTENT,
            )
            self.assertFalse(Category.objects.filter(slug=category_slug).exists())

    def test_operator_and_anonymous_users_cannot_write_catalog(self):
        payload = {
            "name": "Restricted Dish",
            "category": self.category.slug,
            "price": "10.00",
        }
        self.client.force_authenticate(user=self.operator)
        operator_response = self.client.post(
            "/api/v1/catalog/products/",
            payload,
            format="json",
        )
        self.assertEqual(
            operator_response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(user=None)
        anonymous_response = self.client.post(
            "/api/v1/catalog/products/",
            payload,
            format="json",
        )
        self.assertEqual(
            anonymous_response.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_admin_and_manager_can_read_inactive_and_unavailable_records(self):
        unavailable = self.create_product(is_available=False)
        inactive = self.create_product(name="Inactive Item", is_active=False)

        self.client.force_authenticate(user=self.manager)
        response = self.client.get("/api/v1/catalog/products/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = {item["id"] for item in response.data["results"]}
        self.assertIn(unavailable.pk, ids)
        self.assertIn(inactive.pk, ids)

    def test_search_category_and_product_filters(self):
        chicken = self.create_product()
        self.create_product(
            name="Fresh Lime Cooler",
            description="Fresh lime and mint.",
            price=Decimal("40.00"),
            is_veg=True,
            is_popular=False,
        )

        response = self.client.get(
            "/api/v1/catalog/products/",
            {
                "search": "chicken",
                "category": self.category.slug,
                "is_veg": "false",
                "is_popular": "true",
                "min_price": "200",
                "max_price": "250",
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in response.data["results"]],
            [chicken.pk],
        )

    def test_invalid_filter_values_return_validation_errors(self):
        invalid_boolean = self.client.get(
            "/api/v1/catalog/products/",
            {"is_veg": "sometimes"},
        )
        invalid_price = self.client.get(
            "/api/v1/catalog/products/",
            {"min_price": "NaN"},
        )
        invalid_range = self.client.get(
            "/api/v1/catalog/products/",
            {"min_price": "20", "max_price": "10"},
        )
        invalid_page_size = self.client.get(
            "/api/v1/catalog/products/",
            {"page_size": "zero"},
        )

        self.assertEqual(invalid_boolean.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(invalid_price.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(invalid_range.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            invalid_page_size.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_product_validation_rejects_bad_price_slug_and_inactive_category(self):
        self.client.force_authenticate(user=self.manager)
        inactive_category = Category.objects.create(
            name="Inactive",
            is_active=False,
        )
        payload = {
            "name": "Invalid Dish",
            "category": self.category.slug,
            "price": "0",
        }
        invalid_price = self.client.post(
            "/api/v1/catalog/products/",
            payload,
            format="json",
        )
        self.assertEqual(invalid_price.status_code, status.HTTP_400_BAD_REQUEST)

        inactive_assignment = self.client.post(
            "/api/v1/catalog/products/",
            {
                "name": "Inactive Category Dish",
                "category": inactive_category.slug,
                "price": "5.00",
            },
            format="json",
        )
        self.assertEqual(
            inactive_assignment.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        Category.objects.create(name="Existing Slug", slug="existing-slug")
        duplicate_slug = self.client.post(
            "/api/v1/catalog/categories/",
            {"name": "Other Category", "slug": "existing-slug"},
            format="json",
        )
        self.assertEqual(
            duplicate_slug.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_category_delete_is_blocked_while_products_reference_it(self):
        product = self.create_product()
        self.client.force_authenticate(user=self.manager)

        response = self.client.delete(
            f"/api/v1/catalog/categories/{self.category.slug}/"
        )

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertTrue(Category.objects.filter(pk=self.category.pk).exists())
        self.assertTrue(Product.objects.filter(pk=product.pk).exists())

    def test_image_upload_serving_and_product_delete_cleanup(self):
        self.client.force_authenticate(user=self.manager)
        response = self.client.post(
            "/api/v1/catalog/products/",
            {
                "name": "Image Dish",
                "category": self.category.slug,
                "price": "15.00",
                "image": self.make_image_upload(),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        product = Product.objects.get(slug=response.data["slug"])
        image_path = Path(product.image.path)
        self.assertTrue(image_path.exists())

        self.assertTrue(
            urlsplit(response.data["image"]).path.startswith(
                "/media/catalog/products/"
            )
        )

        with self.captureOnCommitCallbacks(execute=True):
            delete_response = self.client.delete(
                f"/api/v1/catalog/products/{product.slug}/"
            )
        self.assertEqual(
            delete_response.status_code,
            status.HTTP_204_NO_CONTENT,
        )
        self.assertFalse(image_path.exists())

    def test_image_upload_rejects_invalid_and_oversized_files(self):
        self.client.force_authenticate(user=self.manager)
        invalid_image = SimpleUploadedFile(
            "not-an-image.png",
            b"not an image",
            content_type="image/png",
        )
        invalid_response = self.client.post(
            "/api/v1/catalog/products/",
            {
                "name": "Invalid Image Dish",
                "category": self.category.slug,
                "price": "15.00",
                "image": invalid_image,
            },
            format="multipart",
        )
        self.assertEqual(
            invalid_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        oversized_image = SimpleUploadedFile(
            "oversized.png",
            b"x" * (5 * 1024 * 1024 + 1),
            content_type="image/png",
        )
        oversized_response = self.client.post(
            "/api/v1/catalog/products/",
            {
                "name": "Oversized Image Dish",
                "category": self.category.slug,
                "price": "15.00",
                "image": oversized_image,
            },
            format="multipart",
        )
        self.assertEqual(
            oversized_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )


class FrontendProductImportTests(APITestCase):
    def setUp(self):
        for name in ("Breakfast", "Lunch", "Dinner", "Snacks", "Juice"):
            Category.objects.create(name=name)

    def run_import(self, *args):
        output = StringIO()
        call_command("import_frontend_products", *args, stdout=output)
        return output.getvalue()

    def test_import_defaults_to_dry_run(self):
        output = self.run_import()

        self.assertIn("Kerala Porotta | porotta-breads | Breakfast | would create", output)
        self.assertIn(
            "Malabar Chicken Biryani | rice-biryani | Lunch | would create",
            output,
        )
        self.assertIn("Chicken 65 | chicken-meat | Snacks | would create", output)
        self.assertIn(
            "Summary: 27 would be created; 0 existing would be skipped.",
            output,
        )
        self.assertEqual(Product.objects.count(), 0)

    def test_apply_imports_fields_and_repeat_skips_without_overwriting(self):
        first_output = self.run_import("--apply")
        product = Product.objects.get(slug="kerala-porotta")
        product.name = "Manually edited name"
        product.save()

        second_output = self.run_import("--apply")

        self.assertEqual(Product.objects.count(), 27)
        self.assertIn("created 27, skipped 0", first_output)
        self.assertIn("created 0, skipped 27", second_output)
        product.refresh_from_db()
        self.assertEqual(product.name, "Manually edited name")
        self.assertEqual(
            product.image_url,
            "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/"
            "Kerala_Porotta_05.jpg/960px-Kerala_Porotta_05.jpg",
        )
        self.assertEqual(
            product.image_credit,
            "Photo by Vis M, Wikimedia Commons, CC BY-SA 4.0. "
            "https://commons.wikimedia.org/wiki/File:Kerala_Porotta_05.jpg",
        )
        self.assertEqual(product.category.name, "Breakfast")
        self.assertEqual(product.price, Decimal("15.00"))
        self.assertTrue(product.is_veg)
        self.assertTrue(product.is_popular)
        self.assertEqual(product.rating, Decimal("4.90"))

    def test_import_stops_before_writing_if_category_is_missing(self):
        Category.objects.filter(name="Snacks").delete()

        with self.assertRaisesMessage(CommandError, "missing categories: Snacks"):
            self.run_import("--apply")

        self.assertEqual(Product.objects.count(), 0)
