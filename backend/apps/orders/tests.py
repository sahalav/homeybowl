from decimal import Decimal
from datetime import timedelta

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import AdminUser
from apps.catalog.models import Category, Product
from apps.orders.models import Customer, DeliveryArea, Order


class OrderApiTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.admin = user_model.objects.create_superuser(
            username="orders-admin",
            email="orders-admin@example.test",
            password="Secure-test-password-2026!",
        )
        self.manager = user_model.objects.create_user(
            username="orders-manager",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.MANAGER,
            is_staff=True,
        )
        self.operator = user_model.objects.create_user(
            username="orders-operator",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.OPERATOR,
            is_staff=True,
        )
        self.customer = user_model.objects.create_user(
            username="orders-customer",
            password="Secure-test-password-2026!",
        )
        category = Category.objects.create(name="Orders test category")
        self.product = Product.objects.create(
            name="Chicken Cutlet",
            category=category,
            description="Test product",
            price=Decimal("45.50"),
        )
        self.delivery_area = DeliveryArea.objects.create(
            name="Central",
            pincode="673001",
            delivery_charge=Decimal("8.50"),
        )

    def create_order(self, **overrides):
        payload = {
            "customer_name": "A Customer",
            "customer_phone": "+91 98765 43210",
            "delivery_address": "10 Main Road",
            "delivery_area": self.delivery_area.pk,
            "order_type": "delivery",
            "items": [{"product": self.product.slug, "quantity": 2}],
        }
        payload.update(overrides)
        if payload["order_type"] == "takeaway" and "delivery_area" not in overrides:
            payload.pop("delivery_area")
        return self.client.post("/api/v1/orders/", payload, format="json")

    def test_public_checkout_creates_cod_order_with_database_prices(self):
        response = self.create_order(
            customer_email="customer@example.test",
            total_amount="0.01",
            delivery_fee="0.01",
            payment_method="upi",
            payment_status="paid",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["subtotal"], "91.00")
        self.assertEqual(response.data["delivery_area"], "Central (673001)")
        self.assertEqual(response.data["delivery_fee"], "8.50")
        self.assertEqual(response.data["total_amount"], "99.50")
        self.assertEqual(
            response.data["items"],
            [
                {
                    "product": self.product.pk,
                    "product_name": "Chicken Cutlet",
                    "quantity": 2,
                    "unit_price": "45.50",
                    "subtotal": "91.00",
                }
            ],
        )
        order = Order.objects.get(order_number=response.data["order_number"])
        item = order.items.get()
        self.assertEqual(order.customer_name, "A Customer")
        self.assertEqual(order.customer_phone, "+91 98765 43210")
        self.assertEqual(order.customer_email, "customer@example.test")
        self.assertEqual(order.delivery_address, "10 Main Road")
        self.assertEqual(order.delivery_area, self.delivery_area)
        self.assertEqual(order.status, Order.Status.NEW)
        self.assertEqual(
            order.payment_method,
            Order.PaymentMethod.CASH_ON_DELIVERY,
        )
        self.assertEqual(order.payment_status, Order.PaymentStatus.PENDING)
        self.assertEqual(item.product, self.product)
        self.assertEqual(item.product_name, "Chicken Cutlet")
        self.assertEqual(item.quantity, 2)
        self.assertEqual(item.unit_price, Decimal("45.50"))
        self.assertEqual(item.subtotal, Decimal("91.00"))
        self.assertEqual(order.subtotal, Decimal("91.00"))
        self.assertEqual(order.delivery_fee, Decimal("8.50"))
        self.assertEqual(order.total_amount, Decimal("99.50"))

    def test_public_checkout_rejects_unavailable_products(self):
        self.product.is_available = False
        self.product.save(update_fields=["is_available"])

        response = self.create_order()

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Order.objects.count(), 0)

    def test_public_checkout_requires_valid_customer_and_available_items(self):
        invalid_payloads = (
            {"delivery_address": ""},
            {"customer_phone": "invalid"},
            {"customer_email": "not-an-email"},
            {"items": [{"product": self.product.slug, "quantity": 0}]},
            {"items": [{"product": "missing-product", "quantity": 1}]},
            {"delivery_area": None},
            {"delivery_area": 999999},
        )
        for override in invalid_payloads:
            with self.subTest(override=override):
                response = self.create_order(**override)
                self.assertEqual(
                    response.status_code,
                    status.HTTP_400_BAD_REQUEST,
                )
        self.assertEqual(Order.objects.count(), 0)

    def test_takeaway_does_not_require_delivery_address(self):
        response = self.create_order(
            order_type="takeaway",
            delivery_address="",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            Order.objects.get(order_number=response.data["order_number"]).delivery_address,
            "",
        )
        order = Order.objects.get(order_number=response.data["order_number"])
        self.assertIsNone(order.delivery_area)
        self.assertEqual(order.delivery_fee, Decimal("0.00"))
        self.assertEqual(order.total_amount, Decimal("91.00"))

    def test_delivery_checkout_rejects_an_inactive_area(self):
        area = DeliveryArea.objects.create(
            name="Inactive",
            pincode="673002",
            delivery_charge=Decimal("10.00"),
            is_active=False,
        )

        response = self.create_order(delivery_area=area.pk)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Order.objects.count(), 0)

    def test_takeaway_checkout_rejects_a_delivery_area(self):
        response = self.create_order(
            order_type="takeaway",
            delivery_address="",
            delivery_area=self.delivery_area.pk,
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Order.objects.count(), 0)

    def test_tracking_token_only_returns_its_order_and_reflects_status_updates(self):
        first_response = self.create_order(customer_name="First Customer")
        second_response = self.create_order(customer_name="Second Customer")
        first_order = Order.objects.get(
            order_number=first_response.data["order_number"]
        )
        first_order.status = Order.Status.PREPARING
        first_order.payment_status = Order.PaymentStatus.PAID
        first_order.save(update_fields=("status", "payment_status"))

        first_tracked = self.client.post(
            "/api/v1/orders/track/",
            {"tracking_token": first_response.data["tracking_token"]},
            format="json",
        )
        second_tracked = self.client.post(
            "/api/v1/orders/track/",
            {"tracking_token": second_response.data["tracking_token"]},
            format="json",
        )
        invalid_token = self.client.post(
            "/api/v1/orders/track/",
            {"tracking_token": "not-a-valid-tracking-token"},
            format="json",
        )

        self.assertEqual(first_tracked.status_code, status.HTTP_200_OK)
        self.assertEqual(
            first_tracked.data["order_number"],
            first_response.data["order_number"],
        )
        self.assertEqual(first_tracked.data["status"], Order.Status.PREPARING)
        self.assertEqual(
            first_tracked.data["payment_status"],
            Order.PaymentStatus.PAID,
        )
        self.assertEqual(len(first_tracked.data["items"]), 1)
        self.assertEqual(first_tracked.data["subtotal"], "91.00")
        self.assertEqual(first_tracked.data["offer_code"], "")
        self.assertEqual(first_tracked.data["discount_amount"], "0.00")
        self.assertEqual(first_tracked.data["delivery_fee"], "8.50")
        self.assertEqual(first_tracked.data["total_amount"], "99.50")
        self.assertNotIn("customer_phone", first_tracked.data)
        self.assertNotIn("customer_email", first_tracked.data)
        self.assertNotIn("delivery_address", first_tracked.data)
        self.assertEqual(second_tracked.status_code, status.HTTP_200_OK)
        self.assertEqual(
            second_tracked.data["order_number"],
            second_response.data["order_number"],
        )
        self.assertNotEqual(
            first_tracked.data["order_number"],
            second_tracked.data["order_number"],
        )
        self.assertEqual(
            invalid_token.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_order_listing_and_detail_require_order_view_capability(self):
        order_response = self.create_order()
        order = Order.objects.get(order_number=order_response.data["order_number"])

        for user in (None, self.customer):
            self.client.force_authenticate(user=user)
            list_response = self.client.get("/api/v1/orders/")
            detail_response = self.client.get(f"/api/v1/orders/{order.pk}/")
            self.assertIn(
                list_response.status_code,
                (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
            )
            self.assertIn(
                detail_response.status_code,
                (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
            )

        for user in (self.operator, self.manager, self.admin):
            self.client.force_authenticate(user=user)
            list_response = self.client.get("/api/v1/orders/")
            detail_response = self.client.get(f"/api/v1/orders/{order.pk}/")
            self.assertEqual(list_response.status_code, status.HTTP_200_OK)
            self.assertEqual(detail_response.status_code, status.HTTP_200_OK)
            self.assertEqual(
                detail_response.data["customer_phone"],
                "+91 98765 43210",
            )

    def test_status_updates_use_order_status_capability(self):
        order_response = self.create_order()
        order = Order.objects.get(order_number=order_response.data["order_number"])
        payload = {"status": Order.Status.CONFIRMED}

        self.client.force_authenticate(user=self.customer)
        denied = self.client.patch(
            f"/api/v1/orders/{order.pk}/status/",
            payload,
            format="json",
        )
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)

        for user in (self.operator, self.manager, self.admin):
            self.client.force_authenticate(user=user)
            response = self.client.patch(
                f"/api/v1/orders/{order.pk}/status/",
                payload,
                format="json",
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(response.data["status"], Order.Status.CONFIRMED)

        self.client.force_authenticate(user=self.operator)
        invalid = self.client.patch(
            f"/api/v1/orders/{order.pk}/status/",
            {"status": "unknown"},
            format="json",
        )
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)

    def test_only_order_managers_can_update_payment_status(self):
        order_response = self.create_order()
        order = Order.objects.get(order_number=order_response.data["order_number"])
        payload = {"payment_status": Order.PaymentStatus.PAID}

        self.client.force_authenticate(user=self.operator)
        denied = self.client.patch(
            f"/api/v1/orders/{order.pk}/payment-status/",
            payload,
            format="json",
        )
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)

        for user in (self.manager, self.admin):
            self.client.force_authenticate(user=user)
            response = self.client.patch(
                f"/api/v1/orders/{order.pk}/payment-status/",
                payload,
                format="json",
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(
                response.data["payment_status"],
                Order.PaymentStatus.PAID,
            )

        invalid = self.client.patch(
            f"/api/v1/orders/{order.pk}/payment-status/",
            {"payment_status": "refunded"},
            format="json",
        )
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)

    def test_orders_can_be_filtered_by_status_and_cannot_be_deleted(self):
        order_response = self.create_order()
        order = Order.objects.get(order_number=order_response.data["order_number"])
        self.client.force_authenticate(user=self.manager)

        filtered = self.client.get(
            "/api/v1/orders/",
            {"status": Order.Status.NEW},
        )
        invalid_filter = self.client.get(
            "/api/v1/orders/",
            {"status": "not-a-status"},
        )
        delete_response = self.client.delete(f"/api/v1/orders/{order.pk}/")

        self.assertEqual(filtered.status_code, status.HTTP_200_OK)
        self.assertEqual(filtered.data["count"], 1)
        self.assertEqual(
            invalid_filter.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            delete_response.status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )
        self.assertTrue(Order.objects.filter(pk=order.pk).exists())


class DeliveryAreaApiTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.admin = user_model.objects.create_superuser(
            username="delivery-admin",
            email="delivery-admin@example.test",
            password="Secure-test-password-2026!",
        )
        self.manager = user_model.objects.create_user(
            username="delivery-manager",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.MANAGER,
            is_staff=True,
        )
        self.operator = user_model.objects.create_user(
            username="delivery-operator",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.OPERATOR,
            is_staff=True,
        )
        self.non_staff = user_model.objects.create_user(
            username="delivery-customer",
            password="Secure-test-password-2026!",
        )
        self.active_area = DeliveryArea.objects.create(
            name="Central",
            pincode="673001",
            delivery_charge=Decimal("8.50"),
        )
        self.inactive_area = DeliveryArea.objects.create(
            name="West",
            pincode="673002",
            delivery_charge=Decimal("12.00"),
            is_active=False,
        )

    def test_public_area_list_only_includes_active_areas(self):
        response = self.client.get("/api/v1/delivery/areas/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(
            response.data[0],
            {
                "id": self.active_area.pk,
                "name": "Central",
                "pincode": "673001",
                "delivery_charge": "8.50",
                "is_active": True,
            },
        )

    def test_staff_with_delivery_view_can_see_inactive_areas(self):
        self.client.force_authenticate(user=self.operator)

        response = self.client.get("/api/v1/delivery/areas/")
        detail = self.client.get(
            f"/api/v1/delivery/areas/{self.inactive_area.pk}/"
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            {area["id"] for area in response.data},
            {self.active_area.pk, self.inactive_area.pk},
        )
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data["is_active"], False)

    def test_managers_and_admins_can_create_edit_and_deactivate_areas(self):
        for user in (self.manager, self.admin):
            with self.subTest(role=user.role):
                self.client.force_authenticate(user=user)
                created = self.client.post(
                    "/api/v1/delivery/areas/",
                    {
                        "name": f"North {user.pk}",
                        "pincode": "673003",
                        "delivery_charge": "15.25",
                        "is_active": True,
                    },
                    format="json",
                )
                self.assertEqual(created.status_code, status.HTTP_201_CREATED)

                updated = self.client.patch(
                    f"/api/v1/delivery/areas/{created.data['id']}/",
                    {"delivery_charge": "18.00"},
                    format="json",
                )
                deactivated = self.client.patch(
                    f"/api/v1/delivery/areas/{created.data['id']}/",
                    {"is_active": False},
                    format="json",
                )
                self.assertEqual(updated.status_code, status.HTTP_200_OK)
                self.assertEqual(updated.data["delivery_charge"], "18.00")
                self.assertEqual(deactivated.status_code, status.HTTP_200_OK)
                self.assertFalse(deactivated.data["is_active"])

    def test_non_managers_cannot_change_delivery_areas_or_delete_them(self):
        self.client.force_authenticate(user=self.operator)
        denied_create = self.client.post(
            "/api/v1/delivery/areas/",
            {
                "name": "Unauthorized",
                "pincode": "673003",
                "delivery_charge": "5.00",
            },
            format="json",
        )
        denied_update = self.client.patch(
            f"/api/v1/delivery/areas/{self.active_area.pk}/",
            {"is_active": False},
            format="json",
        )
        self.client.force_authenticate(user=self.manager)
        delete_response = self.client.delete(
            f"/api/v1/delivery/areas/{self.active_area.pk}/"
        )

        self.assertEqual(denied_create.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(denied_update.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            delete_response.status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )
        self.assertTrue(
            DeliveryArea.objects.filter(pk=self.active_area.pk).exists()
        )

    def test_invalid_pin_code_and_negative_charge_are_rejected(self):
        self.client.force_authenticate(user=self.manager)
        invalid_pin = self.client.post(
            "/api/v1/delivery/areas/",
            {
                "name": "Invalid PIN",
                "pincode": "67301",
                "delivery_charge": "5.00",
            },
            format="json",
        )
        negative_charge = self.client.post(
            "/api/v1/delivery/areas/",
            {
                "name": "Negative Charge",
                "pincode": "673003",
                "delivery_charge": "-1.00",
            },
            format="json",
        )

        self.assertEqual(invalid_pin.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            negative_charge.status_code,
            status.HTTP_400_BAD_REQUEST,
        )


class CustomerApiTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.admin = user_model.objects.create_superuser(
            username="customers-admin",
            email="customers-admin@example.test",
            password="Secure-test-password-2026!",
        )
        self.manager = user_model.objects.create_user(
            username="customers-manager",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.MANAGER,
            is_staff=True,
        )
        self.operator = user_model.objects.create_user(
            username="customers-operator",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.OPERATOR,
            is_staff=True,
        )
        self.non_staff = user_model.objects.create_user(
            username="customers-non-staff",
            password="Secure-test-password-2026!",
        )
        self.phone = "+91 98765 43210"
        first = self.create_order(
            name="Samira Khan",
            email="samira@example.test",
            amount="120.00",
            when=timezone.now() - timedelta(days=2),
        )
        self.create_order(
            name="Samira K.",
            email="",
            amount="80.00",
            when=timezone.now() - timedelta(days=1),
            phone="+91-98765-43210",
        )
        cancelled = self.create_order(
            name="Samira K.",
            email="",
            amount="40.00",
            when=timezone.now(),
        )
        cancelled.status = Order.Status.CANCELLED
        cancelled.save(update_fields=("status",))
        self.other_order = self.create_order(
            name="Another Customer",
            phone="+91 91234 56789",
            email="other@example.test",
            amount="55.00",
            when=timezone.now(),
        )
        self.customer_id = first.pk

    def create_order(self, *, name, amount, when, phone=None, email=""):
        order = Order.objects.create(
            customer_name=name,
            customer_phone=phone or self.phone,
            customer_email=email,
            total_amount=Decimal(amount),
        )
        Order.objects.filter(pk=order.pk).update(created_at=when)
        order.refresh_from_db()
        return order

    def test_customer_list_aggregates_history_email_and_non_cancelled_spend(self):
        self.client.force_authenticate(user=self.manager)

        response = self.client.get("/api/v1/customers/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)
        customer = next(
            item for item in response.data["results"]
            if item["phone"] == self.phone
        )
        self.assertEqual(customer["id"], self.customer_id)
        self.assertEqual(customer["name"], "Samira K.")
        self.assertEqual(customer["email"], "samira@example.test")
        self.assertEqual(customer["order_count"], 3)
        self.assertEqual(customer["total_spending"], "200.00")

    def test_customer_search_matches_name_or_phone_without_truncating_totals(self):
        self.client.force_authenticate(user=self.operator)

        name_result = self.client.get(
            "/api/v1/customers/",
            {"search": "Samira Khan"},
        )
        phone_result = self.client.get(
            "/api/v1/customers/",
            {"search": "98765"},
        )

        self.assertEqual(name_result.status_code, status.HTTP_200_OK)
        self.assertEqual(name_result.data["count"], 1)
        self.assertEqual(name_result.data["results"][0]["order_count"], 3)
        self.assertEqual(phone_result.data["count"], 1)
        self.assertEqual(phone_result.data["results"][0]["total_spending"], "200.00")

    def test_customer_detail_includes_order_history(self):
        self.client.force_authenticate(user=self.admin)

        response = self.client.get(
            f"/api/v1/customers/{self.customer_id}/"
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["orders"]), 3)
        self.assertEqual(
            response.data["orders"][0]["customer_phone"],
            self.phone,
        )

    def test_customer_api_requires_customer_view_capability(self):
        for user in (None, self.non_staff):
            self.client.force_authenticate(user=user)
            response = self.client.get("/api/v1/customers/")
            self.assertIn(
                response.status_code,
                (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
            )

        for user in (self.operator, self.manager, self.admin):
            self.client.force_authenticate(user=user)
            response = self.client.get("/api/v1/customers/")
            self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_customer_detail_returns_not_found_for_unknown_order_id(self):
        self.client.force_authenticate(user=self.manager)

        response = self.client.get("/api/v1/customers/999999/")

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_admin_lists_one_customer_per_phone_with_totals_and_order_history(self):
        self.client.force_login(self.admin)

        index = self.client.get("/admin/")
        listing = self.client.get("/admin/orders/customer/")
        customer = next(
            item
            for item in listing.context["cl"].result_list
            if item.customer_key == "919876543210"
        )
        details = self.client.get(
            f"/admin/orders/customer/{customer.pk}/change/"
        )

        self.assertTrue(admin.site.is_registered(Customer))
        self.assertTrue(Customer._meta.proxy)
        self.assertEqual(Customer._meta.db_table, Order._meta.db_table)
        self.assertContains(index, "Customers")
        self.assertEqual(listing.status_code, status.HTTP_200_OK)
        self.assertContains(listing, "200.00")
        customers = list(listing.context["cl"].result_list)
        self.assertEqual(len(customers), 2)
        self.assertEqual(
            sum(item.customer_key == customer.customer_key for item in customers),
            1,
        )
        self.assertEqual(customer.customer_order_count, 3)
        self.assertEqual(customer.customer_total_spending, Decimal("200.00"))
        self.assertEqual(details.status_code, status.HTTP_200_OK)
        self.assertContains(details, "Total orders")
        self.assertContains(details, "Total spending")
        for order in Order.objects.filter(
            customer_phone__in=(self.phone, "+91-98765-43210")
        ):
            self.assertContains(details, order.order_number)

    def test_admin_customer_proxy_cannot_create_or_delete_customer_records(self):
        self.client.force_login(self.admin)

        add_response = self.client.get("/admin/orders/customer/add/")
        delete_response = self.client.get(
            f"/admin/orders/customer/{self.customer_id}/delete/"
        )

        self.assertEqual(add_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(delete_response.status_code, status.HTTP_403_FORBIDDEN)


class DashboardApiTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.admin = user_model.objects.create_superuser(
            username="dashboard-admin",
            email="dashboard-admin@example.test",
            password="Secure-test-password-2026!",
        )
        self.manager = user_model.objects.create_user(
            username="dashboard-manager",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.MANAGER,
            is_staff=True,
        )
        self.operator = user_model.objects.create_user(
            username="dashboard-operator",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.OPERATOR,
            is_staff=True,
        )
        self.non_staff = user_model.objects.create_user(
            username="dashboard-non-staff",
            password="Secure-test-password-2026!",
        )

        now = timezone.now()
        self.create_order(
            "Today Pending",
            "100.00",
            Order.Status.NEW,
            now - timedelta(minutes=5),
        )
        self.create_order(
            "Today Delivered",
            "250.00",
            Order.Status.DELIVERED,
            now - timedelta(minutes=10),
        )
        self.create_order(
            "Today Cancelled",
            "999.00",
            Order.Status.CANCELLED,
            now - timedelta(minutes=15),
        )
        self.create_order(
            "Older Preparing",
            "400.00",
            Order.Status.PREPARING,
            now - timedelta(days=1),
        )

    def create_order(self, customer_name, amount, order_status, created_at):
        order = Order.objects.create(
            customer_name=customer_name,
            customer_phone="9876543210",
            total_amount=Decimal(amount),
            status=order_status,
        )
        Order.objects.filter(pk=order.pk).update(created_at=created_at)
        return order

    def test_dashboard_returns_status_counts_revenue_and_recent_orders(self):
        self.client.force_authenticate(user=self.manager)

        response = self.client.get("/api/v1/dashboard/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total_orders"], 4)
        self.assertEqual(response.data["today_orders"], 3)
        self.assertEqual(response.data["total_revenue"], "750.00")
        self.assertEqual(response.data["today_revenue"], "350.00")
        self.assertEqual(response.data["pending_orders"], 1)
        self.assertEqual(response.data["confirmed_orders"], 0)
        self.assertEqual(response.data["preparing_orders"], 1)
        self.assertEqual(response.data["delivered_orders"], 1)
        self.assertEqual(response.data["cancelled_orders"], 1)
        self.assertEqual(len(response.data["recent_orders"]), 4)
        self.assertEqual(
            response.data["recent_orders"][0]["customer_name"],
            "Today Pending",
        )
        self.assertEqual(
            response.data["recent_orders"][0]["status_display"],
            "New",
        )

    def test_dashboard_is_limited_to_report_capability(self):
        for user in (None, self.non_staff, self.operator):
            self.client.force_authenticate(user=user)
            response = self.client.get("/api/v1/dashboard/")
            self.assertIn(
                response.status_code,
                (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
            )

        for user in (self.manager, self.admin):
            self.client.force_authenticate(user=user)
            response = self.client.get("/api/v1/dashboard/")
            self.assertEqual(response.status_code, status.HTTP_200_OK)
