from django.db.models import CharField, Func, Value


def customer_phone_key():
    return Func(
        "customer_phone",
        Value("[^0-9]"),
        Value(""),
        Value("g"),
        function="REGEXP_REPLACE",
        output_field=CharField(),
    )
