from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0002_alter_websitesettings_email"),
    ]

    operations = [
        migrations.AddField(
            model_name="websitesettings",
            name="delivery_timings",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="websitesettings",
            name="estimated_delivery_time",
            field=models.CharField(blank=True, default="", max_length=100),
        ),
        migrations.AddField(
            model_name="websitesettings",
            name="minimum_order_amount",
            field=models.DecimalField(
                blank=True,
                decimal_places=2,
                default=None,
                max_digits=10,
                null=True,
                validators=[MinValueValidator(Decimal("0.00"))],
            ),
        ),
        migrations.AddField(
            model_name="websitesettings",
            name="delivery_policy",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="websitesettings",
            name="cancellation_policy",
            field=models.TextField(blank=True, default=""),
        ),
    ]
