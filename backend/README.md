# Homey Bowl API — Phase 1

Phase 1 provides the Django REST Framework foundation, PostgreSQL configuration,
staff JWT authentication with role-aware authorization, and initial versioned
API routes. It does not modify the existing React application.

## Requirements

- Python 3.12 or newer
- PostgreSQL 15 or newer

## Local setup (PowerShell)

From the project root:

```powershell
py -3 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
```

Edit `backend\.env` with a unique Django secret, a separate JWT signing key,
and the local PostgreSQL connection URL. Do not commit `.env`.

### Create the development database and local environment

Run the bootstrap helper from the project root:

```powershell
backend\.venv\Scripts\python.exe backend\setup_local_postgres.py
```

The helper prompts for your local PostgreSQL administrator role, host, port,
maintenance database, and administrator password. The password prompt is hidden.
It refuses to overwrite an existing `backend\.env` or an existing target role
or database. It creates only the `homeybowl_dev` login role and database; it
does not grant superuser privileges or drop/alter existing objects.

The helper generates a database password, Django `SECRET_KEY`, and separate
`JWT_SIGNING_KEY` locally, writes them only to the ignored `backend\.env`, and
verifies a connection as the application role. It never prints credential
values. If interrupted after creating `.env`, resume with:

```powershell
backend\.venv\Scripts\python.exe backend\setup_local_postgres.py --resume
```

`backend\.env.example` contains placeholders only and is not used as a real
environment file.

### Apply migrations and create the first administrator

The connection check confirms Django can reach PostgreSQL. Migrations create
the application and JWT blacklist tables. `createsuperuser` stores a password
hash in the database; it does not store the raw password.

```powershell
backend\.venv\Scripts\python.exe backend\manage.py check
backend\.venv\Scripts\python.exe backend\manage.py shell -c "from django.db import connection; connection.ensure_connection(); print(connection.vendor)"
backend\.venv\Scripts\python.exe backend\manage.py migrate
backend\.venv\Scripts\python.exe backend\manage.py createsuperuser
```

The connection check should print `postgresql`. Enter the new administrator's
password only in the local hidden Django prompt, never in chat.

Verify the real admin login and protected JWT endpoint without printing access
or refresh tokens:

```powershell
backend\.venv\Scripts\python.exe backend\verify_admin_auth.py
```

Run the API:

```powershell
backend\.venv\Scripts\python.exe backend\manage.py runserver
```

## Phase 1 endpoints

- `GET /api/v1/health/` — public liveness check
- `POST /api/v1/auth/token/` — staff-only login; returns access/refresh tokens and admin identity
- `POST /api/v1/auth/token/refresh/` — refresh-token rotation
- `POST /api/v1/auth/logout/` — authenticated refresh-token revocation
- `GET /api/v1/auth/me/` — authenticated admin identity
- `GET /api/schema/` and `GET /api/docs/` — protected OpenAPI schema and Swagger UI

## Customer management

Customer profiles are computed from existing orders and grouped by the phone
number's digits, ignoring spaces and punctuation; no customer table or
duplicate user accounts are created. The latest order supplies the displayed name, and the
most recent non-empty email is shown. Existing orders without an email remain
visible with an empty email value. New checkout orders may include the
optional `customer_email` field; this value is stored on the existing `Order`
record. Order tracking responses do not include the email address.

| Method | Endpoint | Access |
| --- | --- | --- |
| `GET` | `/api/v1/customers/` | Staff with `customers.view` |
| `GET` | `/api/v1/customers/{id}/` | Staff with `customers.view` |

The list supports `search` (name or phone number), `page`, and `page_size`
(maximum 100). Results include the number of orders, non-cancelled order
spending, and most recent order timestamp. The detail endpoint returns the
complete order history. Customer `id` is the primary key of that phone
number's earliest order and does not create a new database identity.

The React staff interface is available at `/admin/customers` and uses the
existing staff JWT login endpoint. Its access token is kept in memory and is
not persisted in browser storage.

The Django Admin also includes a read-only **Customers** list under
`/admin/orders/customer/`. It uses a proxy over `Order` records, so customer
rows are grouped for display without creating a customer table or copies of
customer data. Selecting a customer shows their order history, total order
count, and non-cancelled spending.

## Admin dashboard

The staff dashboard is available at `/admin/dashboard` in the React app.
`GET /api/v1/dashboard/` provides order and revenue totals, counts for pending
(`new`), confirmed, preparing, delivered, and cancelled orders, plus the 10
most recent orders. Today's totals use the configured local timezone. Revenue
sums `Order.total_amount` and excludes cancelled orders; counts include them.
Access requires the `reports.view` capability (Admin and Manager roles).

## Reports API

`GET /api/v1/reports/` returns a date-bounded report using existing orders and
order items. It supports `period=daily`, `period=weekly`, or `period=monthly`,
with an optional `date=YYYY-MM-DD` anchor (defaults to the configured local
date). Weekly periods run Monday through Sunday; monthly periods use calendar
month boundaries. For a custom inclusive range, use
`period=custom&start_date=YYYY-MM-DD&end_date=YYYY-MM-DD`.

The response includes total orders, non-cancelled revenue, cancelled order
count, Delivery and Takeaway order counts and revenue, the top 10 products by
quantity sold, and a daily breakdown including zero-order days. Order counts
include cancelled orders; revenue and product quantities exclude them.
Product names come from each order item's saved name, including when its
product relation is unavailable. Access requires `reports.view` (Admin and
Manager roles).

The DRF default permission is administrator-only. Explicit public exceptions
are the health check, token endpoints, and read-only active catalog data.
Authentication uses
`Authorization: Bearer <access-token>`. Access tokens expire after 15 minutes;
refresh tokens expire after 1 day, rotate on use, and are blacklisted after
rotation/logout.

## Delivery management

The staff delivery-area screen is available at `/admin/delivery` and reuses the
shared staff session. Admin and Manager roles can add, edit, activate, and
deactivate areas. Operators can view area records but cannot change them.
Deactivation preserves areas referenced by existing orders; deleting areas is
not supported.

| Method | Endpoint | Access |
| --- | --- | --- |
| `GET` | `/api/v1/delivery/areas/` | Public active areas; staff with `delivery.view` see all |
| `POST` | `/api/v1/delivery/areas/` | Staff with `delivery.manage` |
| `GET` | `/api/v1/delivery/areas/{id}/` | Staff with `delivery.view` |
| `PUT`, `PATCH` | `/api/v1/delivery/areas/{id}/` | Staff with `delivery.manage` |

Areas store a name, six-digit PIN code, non-negative delivery charge, and active
status. Checkout displays active areas and the selected charge. Delivery orders
must include an active area; the backend calculates and saves the charge and
final total using the current database values. Client-supplied prices and fees
are ignored. Takeaway orders remain area-free and incur no delivery charge.
The existing `Order.delivery_fee` stores the charge snapshot and a nullable
foreign key links new delivery orders to the selected area; existing orders
remain intact and keep their current fee and total. COD remains the only
payment method.

## Catalog endpoints

The catalog is backed by PostgreSQL models; the existing React menu data is
not imported or modified.

| Method | Endpoint | Access |
| --- | --- | --- |
| `GET` | `/api/v1/catalog/categories/` | Public active categories; Admin/Manager can view all |
| `POST` | `/api/v1/catalog/categories/` | Admin/Manager |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/v1/catalog/categories/{slug}/` | Public retrieval of active categories; Admin/Manager for writes and all records |
| `GET` | `/api/v1/catalog/products/` | Public active, available products; Admin/Manager can view all |
| `POST` | `/api/v1/catalog/products/` | Admin/Manager |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/v1/catalog/products/{slug}/` | Public retrieval of active, available products; Admin/Manager for writes and all records |

Product listing supports `search` (name, description, or category), `category`
(category slug), `is_veg`, `is_popular`, `is_available`, `is_active`,
`min_price`, `max_price`, `ordering`, `page`, and `page_size` (maximum 100).
`is_active` and `is_available` only expand or narrow the caller's visible
catalog; public requests never include hidden products.

Products accept multipart image uploads (JPEG, PNG, or WebP, maximum 5 MB).
Images are validated by content and stored under `backend\media\`; they are
served by Django only in DEBUG mode. Configure the production web server or
storage service to serve `MEDIA_ROOT` in production. Product deletion removes
its uploaded image after the database transaction commits. Category deletion
returns `409 Conflict` while any product references that category.

The Homey Bowl React menu can be imported with
`python backend\manage.py import_frontend_products`. The command is a dry run
unless `--apply` is supplied; its report lists each product, its frontend
category, the mapped Django category, and whether it would be created or
skipped. It requires the existing active categories named `Breakfast`, `Lunch`,
`Dinner`, `Snacks`, and `Juice`; it does not create categories. Imported remote
image URLs are stored in `image_url`; the existing `image` field remains for
uploaded files. Existing products are skipped, not updated or deleted. Apply
the catalog migration before running the command.

## Role-based access

- **Admin:** all defined capabilities; can manage staff accounts and restaurant settings.
- **Manager:** manage catalog, orders, customers, delivery, promotions, reviews, and gallery; view payments and reports. Cannot manage staff accounts or global settings.
- **Operator:** view orders and customers; view delivery details and update order/delivery status. Cannot manage catalog/prices, payments, promotions, reviews, gallery, reports, staff accounts, or settings.

The API default permission is administrator-only. Authenticated users with a
valid staff role can still use their own identity/logout endpoints. The API
schema and documentation remain administrator-only. Future module views must
explicitly use `HasRoleCapability` and set their required capability; an
example is `required_capability = Capability.ORDERS_STATUS_UPDATE`. The
current backend does not yet contain restaurant-management APIs, so these
module capabilities are permission rules for the upcoming modules rather than
endpoints already available.

## Tests

Tests use a separate PostgreSQL database so they never run against the
development database. Create the empty test database once as a PostgreSQL
administrator (skip creation if it already exists):

In pgAdmin's Query Tool, run this SQL once (only if the database does not
already exist):

```sql
CREATE DATABASE homeybowl_rbac_test OWNER homeybowl_dev;
```

The test database is retained with `--keepdb`; do not point it at the production
or development database. Configure `backend\.env`, then run:

```powershell
backend\.venv\Scripts\python.exe backend\manage.py check
backend\.venv\Scripts\python.exe backend\manage.py shell -c "from django.db import connection; connection.ensure_connection(); print(connection.vendor)"
backend\.venv\Scripts\python.exe backend\manage.py migrate --check
backend\.venv\Scripts\python.exe backend\manage.py test apps.accounts apps.core apps.catalog apps.orders --settings=config.test_settings --keepdb
```

`--keepdb` retains the dedicated test database. The test cases use transactional
fixtures and do not target or reset the development database.

The test suite checks catalog CRUD, public visibility, Admin/Manager writes,
Operator restrictions, image upload validation and cleanup, search and
filters, category deletion protection, authentication roles, token rotation
and revocation, malformed credentials, and the health endpoint.
