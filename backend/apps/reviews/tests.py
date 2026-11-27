from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import AdminUser
from apps.catalog.models import Category, Product
from apps.orders.models import DeliveryArea, Order
from apps.reviews.models import Review


class ReviewApiTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.admin = user_model.objects.create_superuser(
            username="reviews-admin",
            email="reviews-admin@example.test",
            password="Secure-test-password-2026!",
        )
        self.manager = user_model.objects.create_user(
            username="reviews-manager",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.MANAGER,
            is_staff=True,
        )
        self.operator = user_model.objects.create_user(
            username="reviews-operator",
            password="Secure-test-password-2026!",
            role=AdminUser.Role.OPERATOR,
            is_staff=True,
        )
        self.customer = user_model.objects.create_user(
            username="reviews-customer",
            password="Secure-test-password-2026!",
        )
        category = Category.objects.create(name="Reviews test category")
        self.product = Product.objects.create(
            name="Reviews test dish",
            category=category,
            price=Decimal("45.50"),
        )
        self.delivery_area = DeliveryArea.objects.create(
            name="Reviews Central",
            pincode="673001",
            delivery_charge=Decimal("8.50"),
        )

    def create_order(self):
        response = self.client.post(
            "/api/v1/orders/",
            {
                "customer_name": "Review Customer",
                "customer_phone": "+91 98765 43210",
                "delivery_address": "10 Main Road",
                "delivery_area": self.delivery_area.pk,
                "order_type": "delivery",
                "items": [{"product": self.product.slug, "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order = Order.objects.get(order_number=response.data["order_number"])
        return order, response.data["tracking_token"]

    def submit_review(self, tracking_token, **overrides):
        payload = {
            "tracking_token": tracking_token,
            "rating": 5,
            "comment": "Fresh and delicious.",
        }
        payload.update(overrides)
        return self.client.post(
            "/api/v1/reviews/submit/",
            payload,
            format="json",
        )

    def test_only_order_token_owner_can_submit_one_review_after_delivery(self):
        order, tracking_token = self.create_order()
        before_delivery = self.submit_review(tracking_token)
        self.assertEqual(before_delivery.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Review.objects.exists())

        order.status = Order.Status.DELIVERED
        order.save(update_fields=("status",))
        eligibility = self.client.post(
            "/api/v1/reviews/order-status/",
            {"tracking_token": tracking_token},
            format="json",
        )
        submitted = self.submit_review(tracking_token)
        duplicate = self.submit_review(tracking_token)

        self.assertEqual(eligibility.status_code, status.HTTP_200_OK)
        self.assertEqual(eligibility.data, {"can_review": True, "review_status": None})
        self.assertEqual(submitted.status_code, status.HTTP_201_CREATED)
        self.assertEqual(submitted.data["status"], Review.Status.PENDING)
        self.assertEqual(duplicate.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(Review.objects.filter(order=order).count(), 1)

        after_submission = self.client.post(
            "/api/v1/reviews/order-status/",
            {"tracking_token": tracking_token},
            format="json",
        )
        self.assertEqual(after_submission.data["can_review"], False)
        self.assertEqual(after_submission.data["review_status"], Review.Status.PENDING)

    def test_invalid_tokens_ratings_and_empty_reviews_are_rejected(self):
        order, tracking_token = self.create_order()
        order.status = Order.Status.DELIVERED
        order.save(update_fields=("status",))

        invalid_token = self.submit_review("invalid-token")
        invalid_rating_low = self.submit_review(tracking_token, rating=0)
        invalid_rating_high = self.submit_review(tracking_token, rating=6)
        empty_comment = self.submit_review(tracking_token, comment="   ")

        self.assertEqual(invalid_token.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(invalid_rating_low.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(invalid_rating_high.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(empty_comment.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Review.objects.exists())

    def test_only_approved_reviews_are_returned_publicly(self):
        first_order, first_token = self.create_order()
        second_order, second_token = self.create_order()
        for order, token in (
            (first_order, first_token),
            (second_order, second_token),
        ):
            order.status = Order.Status.DELIVERED
            order.save(update_fields=("status",))
            self.assertEqual(
                self.submit_review(token).status_code,
                status.HTTP_201_CREATED,
            )

        pending_review = Review.objects.get(order=first_order)
        approved_review = Review.objects.get(order=second_order)
        approved_review.status = Review.Status.APPROVED
        approved_review.save(update_fields=("status", "updated_at"))

        public_response = self.client.get("/api/v1/reviews/")

        self.assertEqual(public_response.status_code, status.HTTP_200_OK)
        self.assertEqual(public_response.data["count"], 1)
        self.assertEqual(public_response.data["results"][0]["id"], approved_review.pk)
        self.assertNotIn("order_number", public_response.data["results"][0])

        self.client.force_authenticate(user=self.manager)
        self.client.post(
            f"/api/v1/reviews/admin/{approved_review.pk}/hide/",
            {},
            format="json",
        )
        self.assertFalse(
            self.client.get("/api/v1/reviews/").data["results"]
        )
        self.assertTrue(Review.objects.filter(pk=pending_review.pk).exists())

    def test_review_moderation_requires_review_capability(self):
        order, tracking_token = self.create_order()
        order.status = Order.Status.DELIVERED
        order.save(update_fields=("status",))
        self.submit_review(tracking_token)
        review = Review.objects.get(order=order)
        endpoint = f"/api/v1/reviews/admin/{review.pk}/"

        self.client.force_authenticate(user=self.operator)
        self.assertEqual(
            self.client.get("/api/v1/reviews/admin/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(f"{endpoint}approve/", {}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(user=self.manager)
        listed = self.client.get("/api/v1/reviews/admin/")
        approved = self.client.post(
            f"{endpoint}approve/",
            {},
            format="json",
        )
        hidden = self.client.post(
            f"{endpoint}hide/",
            {},
            format="json",
        )
        self.assertEqual(listed.status_code, status.HTTP_200_OK)
        self.assertEqual(approved.data["status"], Review.Status.APPROVED)
        self.assertEqual(hidden.data["status"], Review.Status.HIDDEN)

        self.client.force_authenticate(user=self.admin)
        deleted = self.client.delete(endpoint)
        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Review.objects.filter(pk=review.pk).exists())
