# Homey Bowl – Food Ordering Website

Homey Bowl is a full-stack food ordering website developed to help customers explore food items, place orders, and track their orders online.

The project includes a customer-facing website and an admin dashboard for managing restaurant operations.

## Features

### Customer Features
- Browse food products and categories
- View product details and prices
- Add products to cart
- Place orders with Cash on Delivery (COD)
- Choose delivery or takeaway
- Apply discount coupons
- Track orders
- Submit ratings and reviews

### Admin Features
- Admin authentication and role-based access
- Product and category management
- Order management and status updates
- Customer management
- Delivery area and charge management
- Offers and discount management
- Reviews and ratings management
- Website settings management
- Sales and order reports
- Dashboard with business statistics

## Technology Stack

**Frontend**
- React.js
- Vite
- JavaScript
- CSS

**Backend**
- Python
- Django
- Django REST Framework

**Database**
- PostgreSQL

**Tools**
- Visual Studio Code
- Git
- GitHub
- Postman

## Project Structure

```text
homeybowl/
├── backend/
│   ├── apps/
│   ├── config/
│   ├── manage.py
│   └── requirements.txt
├── src/
│   ├── components/
│   ├── pages/
│   ├── services/
│   └── context/
├── package.json
├── vite.config.js
└── README.md
```

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/sahalav/homeybowl.git
cd homeybowl
```

### 2. Frontend Setup

```bash
npm install
npm run dev
```

### 3. Backend Setup

Open a terminal inside the backend folder:

```bash
cd backend
```

Create and activate a Python virtual environment, install dependencies, configure your environment variables and PostgreSQL database.

Run migrations:

```bash
python manage.py migrate
```

Start the Django development server:

```bash
python manage.py runserver
```

## Security

- Environment variables are used for sensitive configuration.
- Actual secret keys and database credentials should never be committed to GitHub.
- Use `.env.example` as a reference for local configuration.

## Project Status

Core customer ordering and restaurant administration modules have been implemented and tested.

## Author

Sahala V

GitHub: https://github.com/sahalav
