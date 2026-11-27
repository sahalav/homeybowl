import json
from decimal import Decimal
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.catalog.models import Category, Product


DATA_PATH = (
    Path(__file__).resolve().parents[2]
    / "fixtures"
    / "frontend_menu_products.json"
)

PRODUCT_CATEGORY_NAMES = {
    "kerala-porotta": "Breakfast",
    "chapathi": "Breakfast",
    "appam": "Breakfast",
    "idiyappam": "Breakfast",
    "chicken-curry": "Dinner",
    "chicken-fry": "Dinner",
    "chicken-roast": "Dinner",
    "chicken-65": "Snacks",
    "beef-fry": "Dinner",
    "malabar-chicken-biriyani": "Lunch",
    "beef-biriyani": "Lunch",
    "ghee-rice": "Lunch",
    "kerala-meals": "Lunch",
    "malabar-special-chicken-curry": "Dinner",
    "fish-curry": "Dinner",
    "beef-roast-special": "Dinner",
    "neypathal": "Breakfast",
    "unnakaya": "Snacks",
    "pazham-pori": "Snacks",
    "chicken-cutlet": "Snacks",
    "samosa": "Snacks",
    "chicken-roll": "Snacks",
    "fresh-lime": "Juice",
    "watermelon-juice": "Juice",
    "mango-juice": "Juice",
    "pineapple-juice": "Juice",
    "fresh-fruit-shake": "Juice",
}


class Command(BaseCommand):
    help = "Safely import the Homey Bowl frontend menu products."

    def add_arguments(self, parser):
        parser.add_argument(
            "--apply",
            action="store_true",
            help="Create products. Without this option, only report what would happen.",
        )

    def handle(self, *args, **options):
        products = self.load_products()
        self.validate_products(products)
        categories = self.get_categories(products)

        if options["apply"]:
            created, skipped = self.import_products(products, categories)
            self.stdout.write(
                self.style.SUCCESS(
                    f"Import complete: created {created}, skipped {skipped} existing."
                )
            )
            return

        self.report_dry_run(products, categories)

    def load_products(self):
        try:
            with DATA_PATH.open(encoding="utf-8") as data_file:
                products = json.load(data_file)
        except (OSError, json.JSONDecodeError) as exc:
            raise CommandError(f"Could not load product data: {exc}") from exc

        if not isinstance(products, list) or not products:
            raise CommandError("Product data must be a non-empty JSON list.")
        return products

    def validate_products(self, products):
        required_fields = {
            "id",
            "name",
            "category",
            "price",
            "description",
            "image_url",
            "image_credit",
            "is_veg",
            "is_popular",
            "rating",
        }
        ids = set()
        for product in products:
            if not isinstance(product, dict) or not required_fields.issubset(product):
                raise CommandError(
                    "Every product must be an object containing all required fields."
                )
            if product["id"] in ids:
                raise CommandError(f"Duplicate frontend product ID: {product['id']}")
            ids.add(product["id"])
            if len(product["id"]) > 180:
                raise CommandError(f"Product ID is too long: {product['id']}")
            if not isinstance(product["is_veg"], bool) or not isinstance(
                product["is_popular"], bool
            ):
                raise CommandError(
                    f"Product flags must be booleans: {product['id']}"
                )
            try:
                price = Decimal(product["price"])
                rating = Decimal(product["rating"])
            except (ArithmeticError, TypeError, ValueError) as exc:
                raise CommandError(
                    f"Invalid price or rating for product {product['id']}."
                ) from exc
            if price <= 0 or not Decimal("0") <= rating <= Decimal("5"):
                raise CommandError(
                    f"Price or rating is out of range for product {product['id']}."
                )

    def get_categories(self, products):
        product_ids = {product["id"] for product in products}
        unmapped = sorted(product_ids - PRODUCT_CATEGORY_NAMES.keys())
        if unmapped:
            raise CommandError(
                "Import stopped before writing products; no Django category "
                f"mapping exists for: {', '.join(unmapped)}."
            )

        names = {PRODUCT_CATEGORY_NAMES[product_id] for product_id in product_ids}
        matches = {}
        for category in Category.objects.filter(name__in=names):
            matches.setdefault(category.name, []).append(category)

        missing = sorted(names - matches.keys())
        duplicates = sorted(name for name in names & matches.keys() if len(matches[name]) > 1)
        inactive = sorted(
            name
            for name in names & matches.keys()
            if len(matches[name]) == 1 and not matches[name][0].is_active
        )
        if missing or duplicates or inactive:
            problems = []
            if missing:
                problems.append(f"missing categories: {', '.join(missing)}")
            if duplicates:
                problems.append(
                    f"duplicate category names: {', '.join(duplicates)}"
                )
            if inactive:
                problems.append(f"inactive categories: {', '.join(inactive)}")
            raise CommandError(
                "Import stopped before writing products; " + "; ".join(problems) + "."
            )
        return {name: matches[name][0] for name in names}

    def find_existing(self, product, category):
        existing = Product.objects.filter(slug=product["id"]).first()
        if existing:
            return existing
        return Product.objects.filter(
            name=product["name"],
            category=category,
        ).first()

    def plan_import(self, products, categories):
        plan = []
        for product in products:
            category = categories[PRODUCT_CATEGORY_NAMES[product["id"]]]
            existing = self.find_existing(product, category)
            plan.append((product, category, existing))
        return plan

    def report_dry_run(self, products, categories):
        created = 0
        skipped = 0
        self.stdout.write("Dry run only; no product records will be changed.")
        self.stdout.write(
            "Product | Frontend category | Django category | Planned action"
        )
        for product, category, existing in self.plan_import(products, categories):
            if existing:
                skipped += 1
                action = f"skip existing ({existing.name})"
            else:
                created += 1
                action = "would create"
            self.stdout.write(
                f"{product['name']} | {product['category']} | "
                f"{category.name} | {action}"
            )
        self.stdout.write(
            f"Summary: {created} would be created; {skipped} existing would be skipped."
        )
        self.stdout.write("No import was performed. Use --apply only after approval.")

    def import_products(self, products, categories):
        created = 0
        skipped = 0
        with transaction.atomic():
            for product in products:
                category = categories[PRODUCT_CATEGORY_NAMES[product["id"]]]
                if self.find_existing(product, category):
                    skipped += 1
                    continue
                _, was_created = Product.objects.get_or_create(
                    slug=product["id"],
                    defaults={
                        "name": product["name"],
                        "category": category,
                        "price": Decimal(product["price"]),
                        "description": product["description"],
                        "image_url": product["image_url"],
                        "image_credit": product["image_credit"],
                        "is_veg": product["is_veg"],
                        "is_popular": product["is_popular"],
                        "rating": Decimal(product["rating"]),
                    },
                )
                if was_created:
                    created += 1
                else:
                    skipped += 1
        return created, skipped
