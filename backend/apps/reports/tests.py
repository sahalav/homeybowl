import calendar
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import AdminUser
from apps.catalog.models import Category, Product
from apps.orders.models import Order, OrderItem


class ReportsApiTests(APITestCase):
    url = "/api/v1/reports/"

    def setUp(self):
        user_model = get_user_model()
        self.admin = user_model.objects.create_user(
            username="reports-admin",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.ADMIN,
            is_staff=True,
        )
        self.manager = user_model.objects.create_user(
            username="reports-manager",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.MANAGER,
            is_staff=True,
        )
        self.operator = user_model.objects.create_user(
            username="reports-operator",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.OPERATOR,
            is_staff=True,
        )

    @staticmethod
    def local_datetime(report_date):
        return timezone.make_aware(
            datetime.combine(report_date, time(hour=12)),
            timezone.get_current_timezone(),
        )

    def create_order(
        self,
        name,
        report_date,
        amount,
        *,
        order_type=Order.OrderType.DELIVERY,
        order_status=Order.Status.CONFIRMED,
        items=(),
    ):
        order = Order.objects.create(
            customer_name=name,
            customer_phone="9876543210",
            order_type=order_type,
            status=order_status,
            total_amount=Decimal(amount),
        )
        Order.objects.filter(pk=order.pk).update(
            created_at=self.local_datetime(report_date),
        )
        for product_name, quantity in items:
            OrderItem.objects.create(
                order=order,
                product=None,
                product_name=product_name,
                quantity=quantity,
                unit_price=Decimal("10.00"),
                subtotal=Decimal("10.00") * quantity,
            )
        return order

    def test_daily_report_separates_cancelled_revenue_and_order_types(self):
        today = timezone.localdate()
        self.create_order(
            "Delivery",
            today,
            "120.00",
            items=(("Chicken Biryani", 2),),
        )
        self.create_order(
            "Takeaway",
            today,
            "80.00",
            order_type=Order.OrderType.TAKEAWAY,
            items=(("Chicken Biryani", 3), ("Porotta", 1)),
        )
        self.create_order(
            "Cancelled",
            today,
            "75.00",
            order_status=Order.Status.CANCELLED,
            items=(("Chicken Biryani", 99),),
        )
        self.create_order("Yesterday", today - timedelta(days=1), "500.00")

        self.client.force_authenticate(self.manager)
        response = self.client.get(
            self.url,
            {"period": "daily", "date": today.isoformat()},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total_orders"], 3)
        self.assertEqual(response.data["total_revenue"], "200.00")
        self.assertEqual(response.data["cancelled_orders"], 1)
        self.assertEqual(response.data["delivery_orders"], 2)
        self.assertEqual(response.data["delivery_revenue"], "120.00")
        self.assertEqual(response.data["takeaway_orders"], 1)
        self.assertEqual(response.data["takeaway_revenue"], "80.00")
        self.assertEqual(
            response.data["best_selling_products"],
            [
                {
                    "product_id": None,
                    "product_name": "Chicken Biryani",
                    "quantity_sold": 5,
                },
                {
                    "product_id": None,
                    "product_name": "Porotta",
                    "quantity_sold": 1,
                },
            ],
        )
        self.assertEqual(
            response.data["daily_sales"],
            [
                {
                    "date": today.isoformat(),
                    "order_count": 3,
                    "revenue": "200.00",
                    "cancelled_orders": 1,
                },
            ],
        )

    def test_weekly_report_uses_monday_through_sunday(self):
        anchor = timezone.localdate()
        monday = anchor - timedelta(days=anchor.weekday())
        sunday = monday + timedelta(days=6)
        self.create_order("Monday", monday, "10.00")
        self.create_order("Sunday", sunday, "20.00")
        self.create_order("Before", monday - timedelta(days=1), "30.00")
        self.create_order("After", sunday + timedelta(days=1), "40.00")

        self.client.force_authenticate(self.admin)
        response = self.client.get(
            self.url,
            {"period": "weekly", "date": sunday.isoformat()},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["start_date"], monday.isoformat())
        self.assertEqual(response.data["end_date"], sunday.isoformat())
        self.assertEqual(response.data["total_orders"], 2)
        self.assertEqual(len(response.data["daily_sales"]), 7)

    def test_daily_boundaries_use_the_configured_local_timezone(self):
        report_date = timezone.localdate()
        start_order = self.create_order("At start", report_date, "10.00")
        next_day_order = self.create_order(
            "At next start",
            report_date + timedelta(days=1),
            "20.00",
        )
        local_tz = timezone.get_current_timezone()
        Order.objects.filter(pk=start_order.pk).update(
            created_at=timezone.make_aware(
                datetime.combine(report_date, time.min),
                local_tz,
            ),
        )
        Order.objects.filter(pk=next_day_order.pk).update(
            created_at=timezone.make_aware(
                datetime.combine(report_date + timedelta(days=1), time.min),
                local_tz,
            ),
        )

        self.client.force_authenticate(self.manager)
        response = self.client.get(
            self.url,
            {"period": "daily", "date": report_date.isoformat()},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total_orders"], 1)
        self.assertEqual(response.data["total_revenue"], "10.00")

    def test_monthly_report_uses_calendar_month_boundaries(self):
        today = timezone.localdate()
        month_start = today.replace(day=1)
        month_end = today.replace(
            day=calendar.monthrange(today.year, today.month)[1],
        )
        self.create_order("First", month_start, "10.00")
        self.create_order("Last", month_end, "20.00")
        self.create_order("Previous", month_start - timedelta(days=1), "30.00")
        self.create_order("Next", month_end + timedelta(days=1), "40.00")

        self.client.force_authenticate(self.manager)
        response = self.client.get(
            self.url,
            {"period": "monthly", "date": today.isoformat()},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["start_date"], month_start.isoformat())
        self.assertEqual(response.data["end_date"], month_end.isoformat())
        self.assertEqual(response.data["total_orders"], 2)
        self.assertEqual(
            len(response.data["daily_sales"]),
            (month_end - month_start).days + 1,
        )

    def test_custom_range_includes_both_dates_and_validates_bounds(self):
        today = timezone.localdate()
        start_date = today - timedelta(days=2)
        end_date = today - timedelta(days=1)
        self.create_order("Start", start_date, "10.00")
        self.create_order("End", end_date, "20.00")
        self.create_order("Before", start_date - timedelta(days=1), "30.00")

        self.client.force_authenticate(self.admin)
        response = self.client.get(
            self.url,
            {
                "period": "custom",
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total_orders"], 2)
        self.assertEqual(response.data["total_revenue"], "30.00")
        self.assertEqual(len(response.data["daily_sales"]), 2)

        missing_bound = self.client.get(
            self.url,
            {"period": "custom", "start_date": start_date.isoformat()},
        )
        self.assertEqual(missing_bound.status_code, status.HTTP_400_BAD_REQUEST)

        reversed_bounds = self.client.get(
            self.url,
            {
                "period": "custom",
                "start_date": end_date.isoformat(),
                "end_date": start_date.isoformat(),
            },
        )
        self.assertEqual(reversed_bounds.status_code, status.HTTP_400_BAD_REQUEST)

    def test_operators_are_not_permitted_to_view_reports(self):
        self.client.force_authenticate(self.operator)

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class BestSellingProductGroupingTests(APITestCase):
    """
    Regression tests for the best-selling product grouping fix.

    Before the fix, ``.values("product_id", "product_name")`` caused Django to
    GROUP BY both columns.  A product whose name was corrected between two
    orders would therefore appear as two separate rows instead of one.

    After the fix, non-deleted products are grouped by ``product_id`` only,
    so name corrections are transparent to the aggregation.
    """

    url = "/api/v1/reports/"

    def setUp(self):
        user_model = get_user_model()
        self.manager = user_model.objects.create_user(
            username="grouping-manager",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.MANAGER,
            is_staff=True,
        )
        self.category = Category.objects.create(name="Test Category")
        self.product = Product.objects.create(
            name="Chicken Biriyani",  # corrected spelling
            category=self.category,
            price=Decimal("120.00"),
        )

    @staticmethod
    def _make_aware(report_date):
        return timezone.make_aware(
            datetime.combine(report_date, time(hour=12)),
            timezone.get_current_timezone(),
        )

    def _create_order_with_item(self, report_date, product_name, quantity, amount):
        """Create an order and a single OrderItem with the given snapshot name."""
        order = Order.objects.create(
            customer_name="Test Customer",
            customer_phone="9876543210",
            order_type=Order.OrderType.DELIVERY,
            status=Order.Status.CONFIRMED,
            total_amount=Decimal(amount),
        )
        Order.objects.filter(pk=order.pk).update(
            created_at=self._make_aware(report_date),
        )
        OrderItem.objects.create(
            order=order,
            product=self.product,
            product_name=product_name,
            quantity=quantity,
            unit_price=Decimal("60.00"),
            subtotal=Decimal("60.00") * quantity,
        )
        return order

    def test_renamed_product_merges_into_single_best_selling_row(self):
        """
        Two orders for the same product but with different snapshot names
        (simulating a product rename between orders) must appear as one row
        in best_selling_products, with quantities summed.
        """
        today = timezone.localdate()
        # Order placed before the product was renamed ("Chicken Biryani")
        self._create_order_with_item(today, "Chicken Biryani", 2, "120.00")
        # Order placed after the rename ("Chicken Biriyani")
        self._create_order_with_item(today, "Chicken Biriyani", 3, "180.00")

        self.client.force_authenticate(self.manager)
        response = self.client.get(
            self.url,
            {"period": "daily", "date": today.isoformat()},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        products = response.data["best_selling_products"]
        # Must be exactly one entry for this product_id
        self.assertEqual(len(products), 1)
        self.assertEqual(products[0]["product_id"], self.product.pk)
        self.assertEqual(products[0]["quantity_sold"], 5)

    def test_deleted_product_groups_by_snapshot_name(self):
        """
        When a product is deleted (FK becomes NULL), the snapshot name on
        OrderItem is the only identity available.  Items with the same NULL
        product_id but different snapshot names must each form their own row.
        """
        today = timezone.localdate()
        # Simulate two deleted products by using product=None directly
        order = Order.objects.create(
            customer_name="Test Customer",
            customer_phone="9876543210",
            order_type=Order.OrderType.DELIVERY,
            status=Order.Status.CONFIRMED,
            total_amount=Decimal("100.00"),
        )
        Order.objects.filter(pk=order.pk).update(
            created_at=self._make_aware(today),
        )
        OrderItem.objects.create(
            order=order,
            product=None,
            product_name="Deleted Item A",
            quantity=4,
            unit_price=Decimal("25.00"),
            subtotal=Decimal("100.00"),
        )
        OrderItem.objects.create(
            order=order,
            product=None,
            product_name="Deleted Item B",
            quantity=2,
            unit_price=Decimal("25.00"),
            subtotal=Decimal("50.00"),
        )

        self.client.force_authenticate(self.manager)
        response = self.client.get(
            self.url,
            {"period": "daily", "date": today.isoformat()},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        products = response.data["best_selling_products"]
        names = {p["product_name"] for p in products}
        self.assertIn("Deleted Item A", names)
        self.assertIn("Deleted Item B", names)
        a_row = next(p for p in products if p["product_name"] == "Deleted Item A")
        self.assertIsNone(a_row["product_id"])
        self.assertEqual(a_row["quantity_sold"], 4)

    def test_active_and_deleted_products_ranked_together(self):
        """
        Active and deleted products are merged before ranking: a deleted
        product with more quantity should outrank an active one with less.
        """
        today = timezone.localdate()
        # Active product: 1 unit
        self._create_order_with_item(today, "Chicken Biriyani", 1, "60.00")

        # Deleted product: 5 units
        order = Order.objects.create(
            customer_name="Deleted Customer",
            customer_phone="9876543210",
            order_type=Order.OrderType.DELIVERY,
            status=Order.Status.CONFIRMED,
            total_amount=Decimal("100.00"),
        )
        Order.objects.filter(pk=order.pk).update(
            created_at=self._make_aware(today),
        )
        OrderItem.objects.create(
            order=order,
            product=None,
            product_name="Old Favourite",
            quantity=5,
            unit_price=Decimal("20.00"),
            subtotal=Decimal("100.00"),
        )

        self.client.force_authenticate(self.manager)
        response = self.client.get(
            self.url,
            {"period": "daily", "date": today.isoformat()},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        products = response.data["best_selling_products"]
        # Deleted product (5 units) should rank above active product (1 unit)
        self.assertEqual(products[0]["product_name"], "Old Favourite")
        self.assertEqual(products[0]["quantity_sold"], 5)
