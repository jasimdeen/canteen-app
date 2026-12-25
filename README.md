# Adarsh Bites

**College Canteen Online Pre-Order and Classroom Delivery Management System**
for **Anna Adarsh College for Women**

The app has **four roles**, and each one sees only what fits their job:

| Role | Who | What they see and do |
|---|---|---|
| **Admin** | Canteen office / college admin | Everything: dashboard and reports, all orders, **classes**, **menu and categories**, **users and roles**, branding and canteen settings. Can also open the Sales and Delivery screens. |
| **Sales** | Counter and kitchen staff | All incoming orders on a live board, order details, today's orders, products with stock and availability, kitchen summary. |
| **Delivery** | Delivery staff | Their assigned classroom deliveries, pickup from the counter, OTP handover, delivered-today list. |
| **Customer** | Students (and anyone who orders food) | All products, cart, pickup or classroom delivery, UPI or cash, live tracking, order history, ratings. |

Every customer belongs to a **class** such as "BCA 2nd Year". Only the admin can add, edit, hide or delete
classes. A class can have its own classroom, so delivery to that room is filled in for its customers,
and the reports and order lists can be grouped and filtered by class.

> Payments are **simulated** for this project. The UPI screen and QR code are a mock and no money moves.

---

## 1. Requirements

- Python 3.9 or newer (tested on Python 3.13)
- Any modern browser (Chrome, Edge, Firefox, Safari). Works on phones too.

Only one package is needed: **Flask** (listed in `requirements.txt`). The database is SQLite, which comes with Python.

## 2. Run it

**Windows:** double-click `run.bat`

**macOS / Linux:**
```
./run.sh
```

**Or by hand:**
```
python -m venv venv
venv\Scripts\activate          (Windows)
source venv/bin/activate       (macOS / Linux)
pip install -r requirements.txt
python app.py
```

Then open **http://127.0.0.1:5000** in your browser.

The first start creates `data/canteen.db` and fills it with a demo menu, 12 classes, demo users for every
role and three weeks of order history so the reports have something to show.

**Upgrading from the earlier version:** just start the new version on your existing `data/canteen.db`.
It upgrades the database by itself: students become **Customers**, canteen staff become **Sales**, and the
new class tables are added. Existing customers have no class until they pick one in their profile
(or the admin sets it). To get the full new demo data instead, run `python seed.py --reset`.

Useful options:

| What | How |
|---|---|
| Use another port | `PORT=8080 python app.py` (Windows: `set PORT=8080` then `python app.py`) |
| Open to phones on the same Wi-Fi | `HOST=0.0.0.0 python app.py`, then open `http://<your-PC-IP>:5000` on the phone |
| Start again with fresh demo data | `python seed.py --reset` |
| Use a different database file | `CANTEEN_DB=/path/to/file.db python app.py` |

## 3. Demo logins

The login page also has one-tap demo buttons.

| Role | Email | Password |
|---|---|---|
| Admin | admin@annaadarsh.edu.in (Lakshmi Narayanan) | admin123 |
| Sales | sales@annaadarsh.edu.in (Kavitha Raman) | sales123 |
| Delivery | delivery@annaadarsh.edu.in (Murugan K) | delivery123 |
| Customer | customer@annaadarsh.edu.in (Priya Ramesh, BCA 2nd Year) | customer123 |

More demo accounts (all `@annaadarsh.edu.in`): a second Sales account `sales2@` (`sales123`), a second
rider `delivery2@` (`delivery123`), and customers `divya@`, `aishwarya@`, `fathima@`, `keerthana@`, `sneha@`,
`harini@`, `nandhini@`, `meena@`, `swetha@`, `kavya@`, `janani@` (password `customer123`), spread over 12 classes.

New customers can sign up from the login page and pick their class. Staff accounts (Admin, Sales,
Delivery) are created only by an admin, from **Users & roles**.

## 4. Features

### Customer (mobile-first)
- Sign up with your class, log in; edit profile (class, roll number, phone); change password
- Menu with 6 categories, photos or emoji placeholders, veg / egg marks, prices, prep time and stock
- Search, "pure veg" switch, popular dishes and chef's specials
- Cart that remembers items, quantity limits, sold-out handling
- **Pickup** at a 15-minute time slot, or **classroom delivery** to block, floor, room and class period
  (your class's own classroom is filled in for you, with a "Use my classroom" shortcut)
- Announcement banner from the admin on the home screen
- Slots respect kitchen prep time, slot capacity, opening hours and working days
- Payment: **mock UPI** (QR screen and 12-digit reference) or **cash on pickup / delivery**
- Live order tracking with progress steps and full timeline, refreshed every few seconds
- 4-digit **pickup code** or **delivery OTP** to hand over the order safely
- Cancel while the order is still new (stock goes back, UPI is marked refunded)
- Rate a finished order with stars and a comment; order history with one-tap reorder
- Notification bell for every status change

### Sales (counter and kitchen)
- Live order board: New → Accepted → Preparing → Ready → On the way, with a beep for new orders
- Accept, reject with a reason, start preparing, mark ready
- Every order card shows the customer's class
- Hand over pickup orders with the customer's code (and confirm cash collected)
- Assign a delivery person (sorted by how busy they are)
- Today's orders list with search; order details with activity log
- Products and stock: see every dish, change stock (± buttons, "morning restock") and switch dishes on or off.
  Adding, editing and deleting dishes is for the admin.
- Kitchen summary: what to prepare now, low-stock warnings, today's numbers

### Delivery
- Phone-friendly list of assigned orders: being prepared, ready to collect, on the way, with the customer's class
- "Picked up" and "Deliver with OTP" (wrong OTP is refused); confirm cash for cash orders
- Delivered today list with totals

### Admin
- Dashboard for the last 7, 14 or 30 days: revenue, orders, average order value, ratings, customers and classes
- Charts: daily revenue and orders, pickup vs delivery, UPI vs cash, sales by category, peak hours,
  top dishes, orders by block and by class, latest feedback
- All orders with filters (date, status, type, payment, class, search) and **CSV export** (with class column)
- **Classes:** add, rename, set department, year and classroom, hide from sign-up, delete (only when empty),
  see how many customers and orders each class has
- **Menu & categories:** add, edit, delete dishes, photos, prices, specials, stock; add, rename and delete categories
- **Users & roles:** add users with one of the four roles, set a customer's class, change roles, filter by
  role or class, deactivate, reset password
- **Branding:** app name, tagline and a customer announcement
- Canteen settings: open / close ordering, pause delivery, opening hours, delivery fee,
  slot length and capacity, minimum notice, max quantity per dish, working days,
  class period timetable, delivery blocks with floors

### Order lifecycle
```
placed → accepted → preparing → ready ─┬─ pickup:   completed   (customer shows 4-digit code)
   │                                   └─ delivery: out_for_delivery → delivered (OTP)
   ├─ cancelled (by customer, only while "placed")
   └─ rejected  (by sales, with a reason)
```

## 5. Folder structure

```
canteen-app/
├── app.py              Flask app: database schema, rules, and all JSON APIs
├── seed.py             Demo data (menu, classes, users for each role, blocks, 3 weeks of orders)
├── requirements.txt
├── run.bat / run.sh    One-click start scripts
├── templates/          HTML pages (login, customer, sales, delivery, admin)
├── static/
│   ├── css/style.css   Design system and layout (responsive)
│   ├── js/common.js    Shared helpers: API calls, toasts, modals, charts, notifications
│   ├── js/customer.js  Customer app (menu, cart, checkout, tracking, orders, profile)
│   ├── js/sales.js     Sales app (order board, today's orders, products & stock, summary)
│   ├── js/menu.js      Products table shared by Sales (stock only) and Admin (full editing)
│   ├── js/delivery.js  Delivery app
│   ├── js/admin.js     Admin panel (dashboard, orders, classes, menu, users & roles, settings)
│   ├── img/logo.svg
│   └── uploads/        Dish photos uploaded by the admin
├── tests/
│   ├── test_app.py     Back-end tests (every API, role rule, classes and the database upgrade)
│   └── ui/ui_test.js   Screen tests in a simulated browser for all four roles
└── data/               Created on first run: canteen.db and the session key
```

## 6. Tests

Back-end tests (no extra packages):
```
python -m unittest discover -s tests -v
```

Screen tests (needs Node.js 18+). Start the app first, then:
```
cd tests/ui
npm install
node ui_test.js http://127.0.0.1:5000
```
The screen tests place real orders, so run them on a fresh database (`python seed.py --reset`).

## 7. Tech stack

- **Back end:** Python, Flask, SQLite, Werkzeug password hashing, cookie sessions, role-based access
- **Front end:** HTML, CSS and plain JavaScript (no build step), hand-drawn SVG charts
- **Data:** 10 tables: users, classes, categories, menu_items, locations, orders, order_items, order_events, notifications, settings

## 8. Notes and limits

- Payments are a simulation for the project. A real deployment would plug in a payment gateway such as Razorpay.
- Updates use polling every few seconds, which is fine for one canteen. Push notifications or WebSockets would be the next step.
- `python app.py` uses Flask's built-in server. For real use, run it behind a production server such as Waitress or Gunicorn.
- Times use Indian Standard Time.
