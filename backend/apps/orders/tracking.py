from django.core import signing


TRACKING_TOKEN_SALT = "homeybowl.orders.tracking"


def create_tracking_token(order_number):
    return signing.dumps(order_number, salt=TRACKING_TOKEN_SALT)


def get_order_number_from_tracking_token(token):
    return signing.loads(token, salt=TRACKING_TOKEN_SALT)
