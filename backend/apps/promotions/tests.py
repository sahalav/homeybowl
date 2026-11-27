from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import AdminUser
from apps.catalog.models import Category, Product
from apps.orders.models import DeliveryArea, Order
from apps.promotions.models import Offer


class OfferApiTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.admin = user_model.objects.create_superuser(
            username="offers-admin",
            email="offers-admin@example.test",
            password="Secure-test-password-2026!",
        )
        self.manager = user_model.objects.create_user(
            username="offers-manager",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.MANAGER,
            is_staff=True,
        )
        self.operator = user_model.objects.create_user(
            username="offers-operator",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.OPERATOR,
            is_staff=True,
        )
        self.category = Category.objects.create(name="Offers test category")
        self.product = Product.objects.create(
            name="Offer test product",
            category=self.category,
            price=Decimal("100.00"),
        )
        self.delivery_area = DeliveryArea.objects.create(
            name="Offers Central",
            pincode="673001",
            delivery_charge=Decimal("10.00"),
        )
        self.percentage_offer = Offer.objects.create(
            code="SAVE10",
            name="Ten percent off",
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal("10.00"),
            minimum_order_amount=Decimal("50.00"),
            start_at=timezone.now() - timedelta(days=1),
            expires_at=timezone.now() + timedelta(days=1),
        )

    def offer_payload(self, **overrides):
        payload = {
            "code": "NEWCODE",
            "name": "New offer",
            "discount_type": Offer.DiscountType.FIXED,
            "discount_value": "25.00",
            "minimum_order_amount": "100.00",
            "start_at": (timezone.now() - timedelta(hours=1)).isoformat(),
            "expires_at": (timezone.now() + timedelta(days=7)).isoformat(),
            "usage_limit": 5,
            "is_active": True,
        }
        payload.update(overrides)
        return payload

    def create_order_payload(self, **overrides):
        payload = {
            "customer_name": "Offer Customer",
            "customer_phone": "+91 98765 43210",
            "customer_email": "offer@example.test",
            "delivery_address": "10 Main Road",
            "delivery_area": self.delivery_area.pk,
            "order_type": "delivery",
            "items": [{"product": self.product.slug, "quantity": 2}],
        }
        payload.update(overrides)
        return payload

    def test_admin_and_manager_can_create_update_and_deactivate_offers(self):
        for user in (self.manager, self.admin):
            with self.subTest(role=user.role):
                self.client.force_authenticate(user=user)
                created = self.client.post(
                    "/api/v1/offers/",
                    self.offer_payload(code=f"CODE{user.pk}"),
                    format="json",
                )
                self.assertEqual(created.status_code, status.HTTP_201_CREATED)
                offer_id = created.data["id"]

                updated = self.client.patch(
                    f"/api/v1/offers/{offer_id}/",
                    {"name": "Updated offer"},
                    format="json",
                )
                self.assertEqual(updated.status_code, status.HTTP_200_OK)
                self.assertEqual(updated.data["name"], "Updated offer")

                deactivated = self.client.patch(
                    f"/api/v1/offers/{offer_id}/deactivate/",
                    {},
                    format="json",
                )
                self.assertEqual(deactivated.status_code, status.HTTP_200_OK)
                self.assertFalse(deactivated.data["is_active"])

    def test_operator_cannot_manage_offers(self):
        self.client.force_authenticate(user=self.operator)

        created = self.client.post(
            "/api/v1/offers/",
            self.offer_payload(),
            format="json",
        )
        updated = self.client.patch(
            f"/api/v1/offers/{self.percentage_offer.pk}/",
            {"name": "Unauthorized"},
            format="json",
        )
        deactivated = self.client.patch(
            f"/api/v1/offers/{self.percentage_offer.pk}/deactivate/",
            {},
            format="json",
        )

        self.assertEqual(created.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(updated.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(deactivated.status_code, status.HTTP_403_FORBIDDEN)

    def test_offer_crud_requires_customers_only_roles_to_view_or_manage_correctly(self):
        self.client.force_authenticate(user=None)
        list_response = self.client.get("/api/v1/offers/")
        self.assertIn(
            list_response.status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )

        self.client.force_authenticate(user=self.operator)
        list_response = self.client.get("/api/v1/offers/")
        self.assertEqual(list_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_percentage_cannot_exceed_one_hundred(self):
        offer = Offer(
            code="BADPERCENT",
            name="Invalid percentage",
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal("100.01"),
            minimum_order_amount=Decimal("0.00"),
            start_at=timezone.now(),
            expires_at=timezone.now() + timedelta(days=1),
        )
        with self.assertRaises(ValidationError):
            offer.full_clean()

    def test_negative_values_and_invalid_dates_are_rejected(self):
        negative = Offer(
            code="NEGATIVE",
            name="Negative",
            discount_type=Offer.DiscountType.FIXED,
            discount_value=Decimal("-1.00"),
            minimum_order_amount=Decimal("0.00"),
            start_at=timezone.now(),
            expires_at=timezone.now() + timedelta(days=1),
        )
        with self.assertRaises(ValidationError):
            negative.full_clean()

        invalid_dates = Offer(
            code="BADDATES",
            name="Bad dates",
            discount_type=Offer.DiscountType.FIXED,
            discount_value=Decimal("10.00"),
            minimum_order_amount=Decimal("0.00"),
            start_at=timezone.now() + timedelta(days=2),
            expires_at=timezone.now() + timedelta(days=1),
        )
        with self.assertRaises(ValidationError):
            invalid_dates.full_clean()

    def test_validate_rejects_expired_inactive_minimum_and_usage_limit(self):
        expired = Offer.objects.create(
            code="EXPIRED",
            name="Expired",
            discount_type=Offer.DiscountType.FIXED,
            discount_value=Decimal("10.00"),
            start_at=timezone.now() - timedelta(days=2),
            expires_at=timezone.now() - timedelta(days=1),
        )
        inactive = Offer.objects.create(
            code="INACTIVE",
            name="Inactive",
            discount_type=Offer.DiscountType.FIXED,
            discount_value=Decimal("10.00"),
            start_at=timezone.now() - timedelta(days=1),
            expires_at=timezone.now() + timedelta(days=1),
            is_active=False,
        )
        minimum = Offer.objects.create(
            code="MIN500",
            name="Minimum",
            discount_type=Offer.DiscountType.FIXED,
            discount_value=Decimal("10.00"),
            minimum_order_amount=Decimal("500.00"),
            start_at=timezone.now() - timedelta(days=1),
            expires_at=timezone.now() + timedelta(days=1),
        )
        limited = Offer.objects.create(
            code="LIMIT1",
            name="Limited",
            discount_type=Offer.DiscountType.FIXED,
            discount_value=Decimal("10.00"),
            usage_limit=1,
            used_count=1,
            start_at=timezone.now() - timedelta(days=1),
            expires_at=timezone.now() + timedelta(days=1),
        )

        payload = {
            "items": [{"product": self.product.slug, "quantity": 1}],
        }
        for code, offer in (
            ("expired", expired),
            ("inactive", inactive),
            ("minimum", minimum),
            ("limited", limited),
        ):
            with self.subTest(code=code):
                response = self.client.post(
                    "/api/v1/offers/validate/",
                    {**payload, "code": offer.code},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_fixed_offer_cannot_exceed_eligible_subtotal(self):
        offer = Offer.objects.create(
            code="TOOBIG",
            name="Too big",
            discount_type=Offer.DiscountType.FIXED,
            discount_value=Decimal("150.00"),
            start_at=timezone.now() - timedelta(days=1),
            expires_at=timezone.now() + timedelta(days=1),
        )

        response = self.client.post(
            "/api/v1/offers/validate/",
            {
                "code": offer.code,
                "items": [{"product": self.product.slug, "quantity": 1}],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_checkout_calculates_fixed_discount_and_preserves_delivery_fee(self):
        fixed = Offer.objects.create(
            code="FIXED25",
            name="Fixed twenty five",
            discount_type=Offer.DiscountType.FIXED,
            discount_value=Decimal("25.00"),
            start_at=timezone.now() - timedelta(hours=1),
            expires_at=timezone.now() + timedelta(hours=1),
        )

        response = self.client.post(
            "/api/v1/orders/",
            self.create_order_payload(coupon_code=fixed.code),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["subtotal"], "200.00")
        self.assertEqual(response.data["discount_amount"], "25.00")
        self.assertEqual(response.data["delivery_fee"], "10.00")
        self.assertEqual(response.data["total_amount"], "185.00")

    def test_public_validation_calculates_percentage_from_database_product_prices(self):
        response = self.client.post(
            "/api/v1/offers/validate/",
            {
                "code": "save10",
                "items": [{"product": self.product.slug, "quantity": 2}],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["subtotal"], Decimal("200.00"))
        self.assertEqual(response.data["discount_amount"], Decimal("20.00"))
        self.assertEqual(
            response.data["discounted_subtotal"],
            Decimal("180.00"),
        )

    def test_checkout_applies_offer_and_increments_usage_without_changing_cod(self):
        response = self.client.post(
            "/api/v1/orders/",
            self.create_order_payload(coupon_code="SAVE10"),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["subtotal"], "200.00")
        self.assertEqual(response.data["discount_amount"], "20.00")
        self.assertEqual(response.data["delivery_fee"], "10.00")
        self.assertEqual(response.data["total_amount"], "190.00")
        self.assertEqual(response.data["offer_code"], "SAVE10")
        self.assertEqual(response.data["payment_method"], "cash_on_delivery")

        order = Order.objects.get(order_number=response.data["order_number"])
        self.assertEqual(order.offer, self.percentage_offer)
        self.assertEqual(order.offer_code, "SAVE10")
        self.assertEqual(order.discount_amount, Decimal("20.00"))
        self.percentage_offer.refresh_from_db()
        self.assertEqual(self.percentage_offer.used_count, 1)

    def test_checkout_rejects_usage_limit_reached(self):
        limited = Offer.objects.create(
            code="ONEUSE",
            name="One use",
            discount_type=Offer.DiscountType.FIXED,
            discount_value=Decimal("20.00"),
            usage_limit=1,
            used_count=1,
            start_at=timezone.now() - timedelta(hours=1),
            expires_at=timezone.now() + timedelta(hours=1),
        )

        response = self.client.post(
            "/api/v1/orders/",
            self.create_order_payload(coupon_code=limited.code),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Order.objects.count(), 0)
