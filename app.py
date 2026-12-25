"""
Anna Adarsh College for Women
College Canteen Online Pre-Order and Classroom Delivery Management System

Backend: Python 3 + Flask + SQLite (no other dependencies).
Run:     python app.py        (creates and seeds the database on first run)
Open:    http://127.0.0.1:5000
"""
import csv
import io
import json
import os
import random
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from functools import wraps

from flask import (Flask, Response, abort, g, jsonify, redirect,
                   render_template, request, send_from_directory, session,
                   url_for)
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("CANTEEN_DB", os.path.join(BASE_DIR, "data", "canteen.db"))
UPLOAD_DIR = os.path.join(BASE_DIR, "static", "uploads")
COLLEGE_NAME = "Anna Adarsh College for Women"
APP_NAME = "Anna Adarsh College for Women"

# India Standard Time has no daylight saving, so a fixed offset works on every OS
IST = timezone(timedelta(hours=5, minutes=30))

ROLES = ("customer", "sales", "delivery", "admin")
ROLE_LABELS = {"admin": "Admin", "sales": "Sales", "delivery": "Delivery", "customer": "Customer"}
ROLE_HOME = {"customer": "/customer", "sales": "/sales", "delivery": "/delivery", "admin": "/admin"}
STATUSES = ("placed", "accepted", "preparing", "ready", "out_for_delivery",
            "delivered", "completed", "cancelled", "rejected")
ACTIVE_STATUSES = ("placed", "accepted", "preparing", "ready", "out_for_delivery")
FINAL_OK = ("delivered", "completed")
STATUS_LABELS = {
    "placed": "Order placed", "accepted": "Accepted by canteen",
    "preparing": "Being prepared", "ready": "Ready",
    "out_for_delivery": "Out for delivery", "delivered": "Delivered",
    "completed": "Collected", "cancelled": "Cancelled", "rejected": "Rejected",
}

DEFAULT_SETTINGS = {
    "canteen_open": "1",
    "delivery_enabled": "1",
    "delivery_fee": "10",
    "slot_minutes": "15",
    "slot_capacity": "15",
    "open_time": "08:30",
    "close_time": "16:30",
    "min_lead_minutes": "15",
    "working_days": "0,1,2,3,4,5",          # Monday=0 ... Saturday=5
    "max_qty_per_item": "10",
    "brand_name": "Anna Adarsh College for Women",
    "tagline": "Order ahead. Skip the queue. Eat in class.",
    "announcement": "",
    "periods": json.dumps([
        {"name": "Period 1", "start": "09:00", "end": "09:50"},
        {"name": "Period 2", "start": "09:50", "end": "10:40"},
        {"name": "Tea break", "start": "10:40", "end": "10:55"},
        {"name": "Period 3", "start": "10:55", "end": "11:45"},
        {"name": "Period 4", "start": "11:45", "end": "12:35"},
        {"name": "Lunch break", "start": "12:35", "end": "13:20"},
        {"name": "Period 5", "start": "13:20", "end": "14:10"},
        {"name": "Period 6", "start": "14:10", "end": "15:00"},
        {"name": "Period 7", "start": "15:00", "end": "15:50"},
    ]),
}

SCHEMA = """
CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    department TEXT,
    year TEXT,
    block TEXT,
    floor TEXT,
    room TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    sort INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('customer','sales','delivery','admin')),
    department TEXT,
    year TEXT,
    roll_no TEXT,
    class_id INTEGER REFERENCES classes(id),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    icon TEXT,
    color TEXT,
    sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS menu_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL CHECK (price >= 0),
    is_veg INTEGER NOT NULL DEFAULT 1,
    emoji TEXT,
    image TEXT,
    prep_minutes INTEGER NOT NULL DEFAULT 10,
    stock INTEGER NOT NULL DEFAULT 0,
    available INTEGER NOT NULL DEFAULT 1,
    is_special INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    block TEXT NOT NULL UNIQUE,
    floors INTEGER NOT NULL DEFAULT 2,
    active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT NOT NULL UNIQUE,
    student_id INTEGER NOT NULL REFERENCES users(id),
    order_type TEXT NOT NULL CHECK (order_type IN ('pickup','delivery')),
    scheduled_for TEXT NOT NULL,
    block TEXT, floor TEXT, room TEXT, period TEXT,
    class_name TEXT,
    instructions TEXT,
    status TEXT NOT NULL,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('cod','upi')),
    payment_status TEXT NOT NULL DEFAULT 'pending',
    upi_ref TEXT,
    subtotal REAL NOT NULL,
    delivery_fee REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL,
    delivery_staff_id INTEGER REFERENCES users(id),
    otp TEXT NOT NULL,
    reject_reason TEXT,
    rating INTEGER,
    feedback TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    ready_at TEXT,
    completed_at TEXT
);
CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    qty INTEGER NOT NULL,
    is_veg INTEGER NOT NULL DEFAULT 1,
    emoji TEXT
);
CREATE TABLE IF NOT EXISTS order_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    note TEXT,
    actor_id INTEGER,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    body TEXT,
    link TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_student ON orders(student_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_sched ON orders(scheduled_for);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read);
"""


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------
def now():
    return datetime.now(IST).replace(tzinfo=None)


def ts(dt=None):
    return (dt or now()).strftime("%Y-%m-%d %H:%M:%S")


def parse_ts(s):
    return datetime.strptime(s, "%Y-%m-%d %H:%M:%S")


def hm_to_minutes(hm):
    h, m = hm.split(":")
    return int(h) * 60 + int(m)


class ApiError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status


def connect(path=None):
    conn = sqlite3.connect(path or DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def get_db():
    if "db" not in g:
        g.db = connect()
    return g.db


def rows(cur):
    return [dict(r) for r in cur.fetchall()]


def one(cur):
    r = cur.fetchone()
    return dict(r) if r else None


USER_COLS = ("id", "name", "email", "phone", "password_hash", "role", "department", "year", "roll_no",
             "class_id", "active", "created_at")


def migrate(conn):
    """Bring a database made by an older version up to date. Safe to run every start."""
    tables = {r["name"]: r["sql"] for r in conn.execute("SELECT name, sql FROM sqlite_master WHERE type='table'")}
    if "users" in tables and "'customer'" not in (tables["users"] or ""):
        # Old roles were student/staff/delivery/admin. Rebuild the table so the new role list is allowed.
        old_cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)")}
        conn.execute("PRAGMA foreign_keys = OFF")
        users_sql = SCHEMA[SCHEMA.index("CREATE TABLE IF NOT EXISTS users"):]
        users_sql = users_sql[:users_sql.index(");") + 2].replace("IF NOT EXISTS users", "users_new")
        conn.execute("DROP TABLE IF EXISTS users_new")
        conn.execute(users_sql)
        cols = [c for c in USER_COLS if c in old_cols]
        sel = ", ".join("CASE role WHEN 'student' THEN 'customer' WHEN 'staff' THEN 'sales' ELSE role END" if c == "role"
                        else c for c in cols)
        conn.execute(f"INSERT INTO users_new({', '.join(cols)}) SELECT {sel} FROM users")
        conn.execute("DROP TABLE users")
        conn.execute("ALTER TABLE users_new RENAME TO users")
        conn.commit()
        conn.execute("PRAGMA foreign_keys = ON")
    if "orders" in tables:
        ocols = {r["name"] for r in conn.execute("PRAGMA table_info(orders)")}
        if "class_name" not in ocols:
            conn.execute("ALTER TABLE orders ADD COLUMN class_name TEXT")
    conn.commit()


def init_db(path=None):
    os.makedirs(os.path.dirname(path or DB_PATH), exist_ok=True)
    conn = connect(path)
    migrate(conn)
    conn.executescript(SCHEMA)
    for k, v in DEFAULT_SETTINGS.items():
        conn.execute("INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)", (k, v))
    conn.commit()
    conn.close()


def get_settings(db=None):
    db = db or get_db()
    s = {r["key"]: r["value"] for r in db.execute("SELECT key, value FROM settings")}
    for k, v in DEFAULT_SETTINGS.items():
        s.setdefault(k, v)
    return s


def setting_int(s, key):
    try:
        return int(float(s.get(key, DEFAULT_SETTINGS.get(key, 0))))
    except (TypeError, ValueError):
        return int(float(DEFAULT_SETTINGS.get(key, 0)))


def period_for(dt, settings):
    """Name of the college period/break running at datetime dt."""
    minutes = dt.hour * 60 + dt.minute
    try:
        periods = json.loads(settings.get("periods") or "[]")
    except ValueError:
        periods = []
    for p in periods:
        if hm_to_minutes(p["start"]) <= minutes < hm_to_minutes(p["end"]):
            return p["name"]
    if periods and minutes < hm_to_minutes(periods[0]["start"]):
        return "Before classes"
    return "After classes"


def notify(db, user_id, title, body="", link=""):
    db.execute("INSERT INTO notifications(user_id, title, body, link, created_at) VALUES (?,?,?,?,?)",
               (user_id, title, body, link, ts()))


def notify_role(db, roles, title, body="", link=""):
    marks = ",".join("?" * len(roles))
    for r in db.execute(f"SELECT id FROM users WHERE active=1 AND role IN ({marks})", roles).fetchall():
        notify(db, r["id"], title, body, link)


def add_event(db, order_id, status, note="", actor_id=None):
    db.execute("INSERT INTO order_events(order_id, status, note, actor_id, created_at) VALUES (?,?,?,?,?)",
               (order_id, status, note, actor_id, ts()))


def public_user(u):
    if not u:
        return None
    out = {k: u.get(k) for k in ("id", "name", "email", "phone", "role", "department", "year", "roll_no", "class_id",
                                 "class_name", "active", "created_at")}
    out["role_label"] = ROLE_LABELS.get(u.get("role"), u.get("role"))
    return out


def load_user(db, uid):
    return one(db.execute("SELECT u.*, c.name AS class_name FROM users u LEFT JOIN classes c ON c.id=u.class_id "
                          "WHERE u.id=?", (uid,)))


def brand(settings):
    return (settings.get("brand_name") or "").strip() or APP_NAME


def compute_slots(db, settings, lead_minutes=0, days=7):
    """Bookable time slots for today and the next working days."""
    step = max(5, setting_int(settings, "slot_minutes"))
    cap = max(1, setting_int(settings, "slot_capacity"))
    open_m = hm_to_minutes(settings["open_time"])
    close_m = hm_to_minutes(settings["close_time"])
    working = {int(x) for x in settings.get("working_days", "").split(",") if x.strip().isdigit()}
    earliest = now() + timedelta(minutes=max(lead_minutes, setting_int(settings, "min_lead_minutes")))
    counts = {r["scheduled_for"]: r["c"] for r in db.execute(
        "SELECT scheduled_for, COUNT(*) c FROM orders WHERE status NOT IN ('cancelled','rejected') "
        "AND scheduled_for >= ? GROUP BY scheduled_for", (ts(now().replace(hour=0, minute=0, second=0)),))}
    out = []
    day = now().date()
    found_days = 0
    for _ in range(21):
        if found_days >= days:
            break
        if day.weekday() in working:
            day_slots = []
            m = open_m
            while m <= close_m:
                dt = datetime(day.year, day.month, day.day, m // 60, m % 60)
                if dt >= earliest:
                    key = ts(dt)
                    used = counts.get(key, 0)
                    day_slots.append({
                        "value": key,
                        "date": dt.strftime("%Y-%m-%d"),
                        "day_label": "Today" if day == now().date() else (
                            "Tomorrow" if day == now().date() + timedelta(days=1) else dt.strftime("%a %d %b")),
                        "time": dt.strftime("%I:%M %p").lstrip("0"),
                        "period": period_for(dt, settings),
                        "remaining": max(0, cap - used),
                        "full": used >= cap,
                    })
                m += step
            if day_slots:
                out.extend(day_slots)
                found_days += 1
        day = day + timedelta(days=1)
    return out


def next_order_no(db):
    today = now()
    prefix = "AAC-" + today.strftime("%m%d") + "-"
    r = db.execute("SELECT MAX(CAST(substr(order_no, ?) AS INTEGER)) m FROM orders WHERE order_no LIKE ?",
                   (len(prefix) + 1, prefix + "%")).fetchone()
    seq = (r["m"] or 0) + 1
    return f"{prefix}{seq:04d}"


def load_order(db, order_id, with_otp=False):
    o = one(db.execute(
        "SELECT o.*, s.name AS student_name, s.phone AS student_phone, s.department AS student_department, "
        "s.year AS student_year, s.roll_no AS student_roll, d.name AS delivery_name, d.phone AS delivery_phone "
        "FROM orders o JOIN users s ON s.id=o.student_id LEFT JOIN users d ON d.id=o.delivery_staff_id "
        "WHERE o.id=?", (order_id,)))
    if not o:
        return None
    o["items"] = rows(db.execute("SELECT * FROM order_items WHERE order_id=? ORDER BY id", (order_id,)))
    o["events"] = rows(db.execute(
        "SELECT e.*, u.name AS actor_name, u.role AS actor_role FROM order_events e LEFT JOIN users u ON u.id=e.actor_id "
        "WHERE order_id=? ORDER BY e.id", (order_id,)))
    o["status_label"] = STATUS_LABELS.get(o["status"], o["status"])
    o["item_count"] = sum(i["qty"] for i in o["items"])
    if not with_otp:
        o.pop("otp", None)
    return o


def load_orders(db, where="1=1", params=(), order_by="o.scheduled_for ASC, o.id ASC", limit=500, with_otp=False):
    ids = [r["id"] for r in db.execute(
        f"SELECT o.id FROM orders o JOIN users s ON s.id=o.student_id WHERE {where} ORDER BY {order_by} LIMIT {int(limit)}",
        params)]
    return [load_order(db, i, with_otp) for i in ids]


def restore_stock(db, order_id):
    for it in db.execute("SELECT menu_item_id, qty FROM order_items WHERE order_id=?", (order_id,)).fetchall():
        if it["menu_item_id"]:
            db.execute("UPDATE menu_items SET stock = stock + ? WHERE id=?", (it["qty"], it["menu_item_id"]))


# --------------------------------------------------------------------------
# App
# --------------------------------------------------------------------------
def create_app(test_config=None):
    app = Flask(__name__)
    app.config.update(
        SECRET_KEY=os.environ.get("SECRET_KEY") or _load_secret(),
        MAX_CONTENT_LENGTH=3 * 1024 * 1024,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        JSON_SORT_KEYS=False,
    )
    if test_config:
        app.config.update(test_config)

    @app.teardown_appcontext
    def close_db(_exc):
        db = g.pop("db", None)
        if db is not None:
            db.close()

    @app.errorhandler(ApiError)
    def handle_api_error(e):
        return jsonify({"ok": False, "error": e.message}), e.status

    @app.errorhandler(413)
    def too_large(_e):
        return jsonify({"ok": False, "error": "File is too large (max 3 MB)."}), 413

    @app.context_processor
    def inject():
        try:
            s = get_settings()
            name, tagline = brand(s), s.get("tagline") or ""
        except sqlite3.Error:
            name, tagline = APP_NAME, ""
        return {"college_name": COLLEGE_NAME, "app_name": name, "tagline": tagline, "role_labels": ROLE_LABELS}

    # ---------------- auth helpers ----------------
    def current_user():
        uid = session.get("uid")
        if not uid:
            return None
        if "user" not in g:
            u = load_user(get_db(), uid)
            g.user = u if u and u["active"] else None
        return g.user

    def api_auth(*roles):
        def deco(fn):
            @wraps(fn)
            def wrapper(*a, **kw):
                u = current_user()
                if not u:
                    raise ApiError("Please log in to continue.", 401)
                if roles and u["role"] not in roles:
                    raise ApiError("You do not have access to this action.", 403)
                return fn(*a, **kw)
            return wrapper
        return deco

    def page_auth(*roles):
        def deco(fn):
            @wraps(fn)
            def wrapper(*a, **kw):
                u = current_user()
                if not u:
                    return redirect(url_for("login_page"))
                if roles and u["role"] not in roles:
                    return redirect(home_for(u))
                return fn(*a, **kw)
            return wrapper
        return deco

    def home_for(u):
        return ROLE_HOME[u["role"]]

    def body():
        data = request.get_json(silent=True)
        return data if isinstance(data, dict) else {}

    def ok(**kw):
        return jsonify({"ok": True, **kw})

    # ---------------- pages ----------------
    @app.get("/")
    def index():
        u = current_user()
        return redirect(home_for(u)) if u else redirect(url_for("login_page"))

    @app.get("/login")
    def login_page():
        u = current_user()
        if u:
            return redirect(home_for(u))
        return render_template("login.html")

    @app.get("/customer")
    @page_auth("customer")
    def customer_page():
        return render_template("customer.html", user=current_user())

    @app.get("/sales")
    @page_auth("sales", "admin")
    def sales_page():
        return render_template("sales.html", user=current_user())

    @app.get("/student")
    @app.get("/staff")
    def old_pages():
        # Links from the first version of the app
        return redirect("/customer" if request.path == "/student" else "/sales")

    @app.get("/delivery")
    @page_auth("delivery", "admin")
    def delivery_page():
        return render_template("delivery.html", user=current_user())

    @app.get("/admin")
    @page_auth("admin")
    def admin_page():
        return render_template("admin.html", user=current_user())

    @app.get("/uploads/<path:name>")
    def uploads(name):
        return send_from_directory(UPLOAD_DIR, name)

    # ---------------- auth API ----------------
    @app.post("/api/auth/register")
    def register():
        d = body()
        name = (d.get("name") or "").strip()
        email = (d.get("email") or "").strip().lower()
        phone = (d.get("phone") or "").strip()
        password = d.get("password") or ""
        if len(name) < 2:
            raise ApiError("Please enter your full name.")
        if "@" not in email or "." not in email.split("@")[-1]:
            raise ApiError("Please enter a valid email address.")
        if not (phone.isdigit() and len(phone) == 10):
            raise ApiError("Phone number must be 10 digits.")
        if len(password) < 6:
            raise ApiError("Password must be at least 6 characters.")
        if not (d.get("roll_no") or "").strip():
            raise ApiError("Please enter your roll number.")
        db = get_db()
        cls = pick_class(db, d.get("class_id"), required=bool(
            db.execute("SELECT 1 FROM classes WHERE active=1").fetchone()))
        if db.execute("SELECT 1 FROM users WHERE email=?", (email,)).fetchone():
            raise ApiError("An account with this email already exists.", 409)
        cur = db.execute(
            "INSERT INTO users(name,email,phone,password_hash,role,department,year,roll_no,class_id,created_at) "
            "VALUES (?,?,?,?,'customer',?,?,?,?,?)",
            (name, email, phone, generate_password_hash(password),
             (cls or {}).get("department") or (d.get("department") or "").strip(),
             (cls or {}).get("year") or (d.get("year") or "").strip(), (d.get("roll_no") or "").strip().upper(),
             (cls or {}).get("id"), ts()))
        notify(db, cur.lastrowid, f"Welcome to {brand(get_settings(db))}!",
               "Order from your classroom and skip the canteen queue.", "#/menu")
        db.commit()
        session.clear()
        session["uid"] = cur.lastrowid
        u = load_user(db, cur.lastrowid)
        return ok(user=public_user(u), redirect=home_for(u))

    @app.post("/api/auth/login")
    def login():
        d = body()
        email = (d.get("email") or "").strip().lower()
        u = one(get_db().execute("SELECT * FROM users WHERE email=?", (email,)))
        if u:
            u = load_user(get_db(), u["id"])
        if not u or not check_password_hash(u["password_hash"], d.get("password") or ""):
            raise ApiError("Incorrect email or password.", 401)
        if not u["active"]:
            raise ApiError("This account has been deactivated. Please contact the canteen office.", 403)
        session.clear()
        session["uid"] = u["id"]
        return ok(user=public_user(u), redirect=home_for(u))

    @app.post("/api/auth/logout")
    def logout():
        session.clear()
        return ok()

    @app.get("/api/me")
    @api_auth()
    def me():
        return ok(user=public_user(current_user()))

    @app.put("/api/me")
    @api_auth()
    def update_me():
        d = body()
        u = current_user()
        name = (d.get("name") or u["name"]).strip()
        phone = (d.get("phone") or u["phone"] or "").strip()
        if len(name) < 2:
            raise ApiError("Please enter your full name.")
        if phone and not (phone.isdigit() and len(phone) == 10):
            raise ApiError("Phone number must be 10 digits.")
        db = get_db()
        dept = d.get("department") if d.get("department") is not None else u["department"]
        year = d.get("year") if d.get("year") is not None else u["year"]
        class_id = u["class_id"]
        if u["role"] == "customer" and d.get("class_id") not in (None, ""):
            cls = pick_class(db, d.get("class_id"))
            class_id, dept, year = cls["id"], cls["department"] or dept, cls["year"] or year
        db.execute("UPDATE users SET name=?, phone=?, department=?, year=?, class_id=? WHERE id=?",
                   (name, phone, dept, year, class_id, u["id"]))
        db.commit()
        return ok(user=public_user(load_user(db, u["id"])))

    @app.put("/api/me/password")
    @api_auth()
    def change_password():
        d = body()
        u = current_user()
        if not check_password_hash(u["password_hash"], d.get("current") or ""):
            raise ApiError("Your current password is not correct.")
        if len(d.get("new") or "") < 6:
            raise ApiError("New password must be at least 6 characters.")
        db = get_db()
        db.execute("UPDATE users SET password_hash=? WHERE id=?", (generate_password_hash(d["new"]), u["id"]))
        db.commit()
        return ok()

    # ---------------- shared data ----------------
    @app.get("/api/config")
    @api_auth()
    def config():
        db = get_db()
        s = get_settings(db)
        u = current_user()
        my_class = one(db.execute("SELECT * FROM classes WHERE id=?", (u["class_id"],))) if u.get("class_id") else None
        return ok(
            college=COLLEGE_NAME, app=brand(s), tagline=s.get("tagline") or "",
            announcement=(s.get("announcement") or "").strip(), my_class=my_class,
            canteen_open=s["canteen_open"] == "1",
            delivery_enabled=s["delivery_enabled"] == "1",
            delivery_fee=float(s["delivery_fee"]),
            max_qty=setting_int(s, "max_qty_per_item"),
            open_time=s["open_time"], close_time=s["close_time"],
            periods=json.loads(s["periods"]),
            locations=rows(db.execute("SELECT * FROM locations WHERE active=1 ORDER BY block")),
        )

    @app.get("/api/menu")
    @api_auth()
    def menu():
        db = get_db()
        cats = rows(db.execute("SELECT * FROM categories ORDER BY sort, name"))
        items = rows(db.execute(
            "SELECT m.*, c.name AS category FROM menu_items m JOIN categories c ON c.id=m.category_id "
            "WHERE m.available=1 ORDER BY c.sort, m.is_special DESC, m.name"))
        popular = [r["menu_item_id"] for r in db.execute(
            "SELECT oi.menu_item_id, SUM(oi.qty) q FROM order_items oi JOIN orders o ON o.id=oi.order_id "
            "WHERE o.status NOT IN ('cancelled','rejected') AND oi.menu_item_id IS NOT NULL "
            "GROUP BY oi.menu_item_id ORDER BY q DESC LIMIT 6")]
        return ok(categories=cats, items=items, popular=popular)

    @app.get("/api/slots")
    @api_auth()
    def slots():
        db = get_db()
        s = get_settings(db)
        ids = [int(x) for x in (request.args.get("items") or "").split(",") if x.strip().isdigit()]
        lead = 0
        if ids:
            marks = ",".join("?" * len(ids))
            r = db.execute(f"SELECT MAX(prep_minutes) m FROM menu_items WHERE id IN ({marks})", ids).fetchone()
            lead = r["m"] or 0
        return ok(slots=compute_slots(db, s, lead), canteen_open=s["canteen_open"] == "1")

    @app.get("/api/classes")
    def public_classes():
        """Active classes, for the sign-up form and profile. Names only."""
        return ok(classes=rows(get_db().execute(
            "SELECT id, name, department, year FROM classes WHERE active=1 ORDER BY sort, name")))

    # ---------------- customer orders ----------------
    @app.post("/api/orders")
    @api_auth("customer")
    def place_order():
        d = body()
        u = current_user()
        db = get_db()
        s = get_settings(db)
        if s["canteen_open"] != "1":
            raise ApiError("The canteen is not taking orders right now. Please try again later.")
        items_in = d.get("items") or []
        if not isinstance(items_in, list) or not items_in:
            raise ApiError("Your cart is empty.")
        order_type = d.get("order_type")
        if order_type not in ("pickup", "delivery"):
            raise ApiError("Please choose pickup or classroom delivery.")
        if order_type == "delivery" and s["delivery_enabled"] != "1":
            raise ApiError("Classroom delivery is paused right now. Please choose counter pickup.")
        pay = d.get("payment_method")
        if pay not in ("cod", "upi"):
            raise ApiError("Please choose a payment method.")
        upi_ref = (d.get("upi_ref") or "").strip()
        if pay == "upi" and not (upi_ref.isdigit() and len(upi_ref) == 12):
            raise ApiError("Please enter the 12-digit UPI transaction reference.")

        max_qty = setting_int(s, "max_qty_per_item")
        merged = {}
        for it in items_in:
            try:
                iid, qty = int(it.get("id")), int(it.get("qty"))
            except (TypeError, ValueError, AttributeError):
                raise ApiError("Your cart has an invalid item. Please refresh the menu.")
            if qty < 1:
                continue
            merged[iid] = merged.get(iid, 0) + qty
        if not merged:
            raise ApiError("Your cart is empty.")

        lines, subtotal, lead = [], 0.0, 0
        for iid, qty in merged.items():
            m = one(db.execute("SELECT * FROM menu_items WHERE id=?", (iid,)))
            if not m or not m["available"]:
                raise ApiError("One of the items in your cart is no longer on the menu.", 409)
            if qty > max_qty:
                raise ApiError(f"You can order at most {max_qty} of {m['name']}.")
            if m["stock"] < qty:
                left = m["stock"]
                raise ApiError(f"Only {left} {m['name']} left. Please reduce the quantity." if left > 0
                               else f"{m['name']} is sold out.", 409)
            lines.append((m, qty))
            subtotal += m["price"] * qty
            lead = max(lead, m["prep_minutes"])

        slot = d.get("slot") or ""
        valid = {x["value"]: x for x in compute_slots(db, s, lead)}
        if slot not in valid:
            raise ApiError("That time slot is no longer available. Please pick another slot.", 409)
        if valid[slot]["full"]:
            raise ApiError("That time slot is full. Please pick another slot.", 409)

        block = floor = room = None
        if order_type == "delivery":
            block = (d.get("block") or "").strip()
            floor = str(d.get("floor") if d.get("floor") is not None else "").strip()
            room = (d.get("room") or "").strip()
            loc = one(db.execute("SELECT * FROM locations WHERE block=? AND active=1", (block,)))
            if not loc:
                raise ApiError("Please choose your block.")
            if not floor.isdigit() or int(floor) >= loc["floors"]:
                raise ApiError("Please choose a valid floor.")
            if not room or len(room) > 20:
                raise ApiError("Please enter your classroom number.")

        fee = float(s["delivery_fee"]) if order_type == "delivery" else 0.0
        total = round(subtotal + fee, 2)
        slot_dt = parse_ts(slot)
        created = ts()
        order_no = next_order_no(db)
        otp = f"{random.randint(0, 9999):04d}"
        cur = db.execute(
            "INSERT INTO orders(order_no, student_id, order_type, scheduled_for, block, floor, room, period, class_name, "
            "instructions, status, payment_method, payment_status, upi_ref, subtotal, delivery_fee, total, otp, "
            "created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,'placed',?,?,?,?,?,?,?,?,?)",
            (order_no, u["id"], order_type, slot, block, floor, room, period_for(slot_dt, s), u.get("class_name"),
             (d.get("instructions") or "").strip()[:200], pay, "paid" if pay == "upi" else "pending",
             upi_ref or None, round(subtotal, 2), fee, total, otp, created, created))
        oid = cur.lastrowid
        for m, qty in lines:
            db.execute("INSERT INTO order_items(order_id, menu_item_id, name, price, qty, is_veg, emoji) "
                       "VALUES (?,?,?,?,?,?,?)", (oid, m["id"], m["name"], m["price"], qty, m["is_veg"], m["emoji"]))
            db.execute("UPDATE menu_items SET stock = stock - ? WHERE id=?", (qty, m["id"]))
        add_event(db, oid, "placed", "Paid by UPI" if pay == "upi" else "Cash on " + (
            "delivery" if order_type == "delivery" else "pickup"), u["id"])
        when = slot_dt.strftime("%I:%M %p").lstrip("0")
        where = f"{block}, room {room}" if order_type == "delivery" else "counter pickup"
        notify(db, u["id"], f"Order {order_no} placed", f"We'll have it ready for {when} ({where}).", f"#/track/{oid}")
        notify_role(db, ("sales",), f"New order {order_no}",
                    f"{u['name']}{' (' + u['class_name'] + ')' if u.get('class_name') else ''} · {sum(q for _, q in lines)} items · {where} at {when}", "#/orders")
        db.commit()
        return ok(order=load_order(db, oid, with_otp=True)), 201

    @app.get("/api/orders/mine")
    @api_auth("customer")
    def my_orders():
        db = get_db()
        return ok(orders=load_orders(db, "o.student_id=?", (current_user()["id"],),
                                     order_by="o.id DESC", limit=100, with_otp=True))

    @app.get("/api/orders/<int:oid>")
    @api_auth()
    def get_order(oid):
        db = get_db()
        u = current_user()
        o = load_order(db, oid, with_otp=True)
        if not o:
            raise ApiError("Order not found.", 404)
        if u["role"] == "customer" and o["student_id"] != u["id"]:
            raise ApiError("Order not found.", 404)
        if u["role"] == "delivery" and o["delivery_staff_id"] != u["id"]:
            raise ApiError("Order not found.", 404)
        if u["role"] != "customer":
            o.pop("otp", None)       # only the customer sees her handover code
        return ok(order=o)

    @app.post("/api/orders/<int:oid>/cancel")
    @api_auth("customer")
    def cancel_order(oid):
        db = get_db()
        u = current_user()
        o = one(db.execute("SELECT * FROM orders WHERE id=? AND student_id=?", (oid, u["id"])))
        if not o:
            raise ApiError("Order not found.", 404)
        if o["status"] != "placed":
            raise ApiError("This order is already being prepared and can't be cancelled. Please contact the canteen.")
        pay_status = "refunded" if o["payment_status"] == "paid" else o["payment_status"]
        db.execute("UPDATE orders SET status='cancelled', payment_status=?, updated_at=? WHERE id=?",
                   (pay_status, ts(), oid))
        restore_stock(db, oid)
        add_event(db, oid, "cancelled", (body().get("reason") or "Cancelled by customer")[:120], u["id"])
        if pay_status == "refunded":
            notify(db, u["id"], f"Refund for {o['order_no']}", f"₹{o['total']:.0f} will be returned to your UPI account.",
                   f"#/track/{oid}")
        notify_role(db, ("sales",), f"Order {o['order_no']} cancelled", f"{u['name']} cancelled the order.", "#/orders")
        db.commit()
        return ok(order=load_order(db, oid, with_otp=True))

    @app.post("/api/orders/<int:oid>/rate")
    @api_auth("customer")
    def rate_order(oid):
        d = body()
        db = get_db()
        u = current_user()
        o = one(db.execute("SELECT * FROM orders WHERE id=? AND student_id=?", (oid, u["id"])))
        if not o:
            raise ApiError("Order not found.", 404)
        if o["status"] not in FINAL_OK:
            raise ApiError("You can rate an order after you receive it.")
        try:
            rating = int(d.get("rating"))
        except (TypeError, ValueError):
            rating = 0
        if not 1 <= rating <= 5:
            raise ApiError("Please choose 1 to 5 stars.")
        db.execute("UPDATE orders SET rating=?, feedback=?, updated_at=? WHERE id=?",
                   (rating, (d.get("feedback") or "").strip()[:300], ts(), oid))
        db.commit()
        return ok(order=load_order(db, oid, with_otp=True))

    # ---------------- notifications ----------------
    @app.get("/api/notifications")
    @api_auth()
    def notifications():
        db = get_db()
        uid = current_user()["id"]
        items = rows(db.execute("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 30", (uid,)))
        unread = db.execute("SELECT COUNT(*) c FROM notifications WHERE user_id=? AND is_read=0", (uid,)).fetchone()["c"]
        return ok(notifications=items, unread=unread)

    @app.post("/api/notifications/read")
    @api_auth()
    def notifications_read():
        db = get_db()
        db.execute("UPDATE notifications SET is_read=1 WHERE user_id=?", (current_user()["id"],))
        db.commit()
        return ok()

    # ---------------- canteen staff ----------------
    STAFF_FLOW = {
        "placed": ("accepted", "rejected"),
        "accepted": ("preparing", "rejected"),
        "preparing": ("ready",),
        "ready": ("out_for_delivery",),       # pickup orders complete via /complete
    }

    @app.get("/api/staff/orders")
    @api_auth("sales", "admin")
    def staff_orders():
        db = get_db()
        scope = request.args.get("scope", "active")
        if scope == "active":
            marks = ",".join("?" * len(ACTIVE_STATUSES))
            data = load_orders(db, f"o.status IN ({marks})", ACTIVE_STATUSES)
        else:
            day = now().strftime("%Y-%m-%d")
            data = load_orders(db, "substr(o.scheduled_for,1,10)=?", (day,), order_by="o.scheduled_for DESC, o.id DESC")
        return ok(orders=data, server_time=ts())

    @app.post("/api/staff/orders/<int:oid>/status")
    @api_auth("sales", "admin")
    def staff_set_status(oid):
        d = body()
        db = get_db()
        u = current_user()
        o = one(db.execute("SELECT * FROM orders WHERE id=?", (oid,)))
        if not o:
            raise ApiError("Order not found.", 404)
        new = d.get("status")
        if new not in STAFF_FLOW.get(o["status"], ()):
            raise ApiError(f"Can't move an order from '{STATUS_LABELS.get(o['status'])}' to "
                           f"'{STATUS_LABELS.get(new, new)}'.", 409)
        if new == "out_for_delivery":
            if o["order_type"] != "delivery":
                raise ApiError("Pickup orders are completed at the counter.", 409)
            if not o["delivery_staff_id"]:
                raise ApiError("Assign a delivery person first.", 409)
        note = ""
        extra = {}
        if new == "rejected":
            reason = (d.get("reason") or "").strip()
            if not reason:
                raise ApiError("Please give a reason for rejecting the order.")
            note = reason[:150]
            extra["reject_reason"] = note
            restore_stock(db, oid)
            if o["payment_status"] == "paid":
                extra["payment_status"] = "refunded"
        if new == "ready":
            extra["ready_at"] = ts()
        sets = ", ".join(f"{k}=?" for k in extra)
        db.execute(f"UPDATE orders SET status=?, updated_at=?{', ' + sets if sets else ''} WHERE id=?",
                   (new, ts(), *extra.values(), oid))
        add_event(db, oid, new, note, u["id"])
        msgs = {
            "accepted": "The canteen has accepted your order.",
            "preparing": "Your food is being prepared.",
            "ready": ("Your order is ready at the counter. Show your pickup code." if o["order_type"] == "pickup"
                      else "Your order is packed and waiting for the delivery person."),
            "out_for_delivery": f"Your order is on the way to {o['block']}, room {o['room']}. Keep your OTP ready.",
            "rejected": f"Sorry, the canteen couldn't take this order: {note}" + (
                " Your UPI payment will be refunded." if o["payment_status"] == "paid" else ""),
        }
        notify(db, o["student_id"], f"{o['order_no']}: {STATUS_LABELS[new]}", msgs.get(new, ""), f"#/track/{oid}")
        if new == "out_for_delivery" and o["delivery_staff_id"]:
            notify(db, o["delivery_staff_id"], f"Picked up {o['order_no']}", "Marked out for delivery by the canteen.")
        db.commit()
        return ok(order=load_order(db, oid))

    @app.post("/api/staff/orders/<int:oid>/complete")
    @api_auth("sales", "admin")
    def staff_complete_pickup(oid):
        """Hand over a pickup order at the counter after checking the student's pickup code."""
        d = body()
        db = get_db()
        o = one(db.execute("SELECT * FROM orders WHERE id=?", (oid,)))
        if not o:
            raise ApiError("Order not found.", 404)
        if o["order_type"] != "pickup" or o["status"] != "ready":
            raise ApiError("Only pickup orders that are ready can be handed over.", 409)
        if str(d.get("code") or "").strip() != o["otp"]:
            raise ApiError("Pickup code doesn't match. Ask the student to show the code on her order screen.")
        if o["payment_method"] == "cod" and not d.get("cash_collected"):
            raise ApiError(f"Collect ₹{o['total']:.0f} in cash before handing over.")
        db.execute("UPDATE orders SET status='completed', payment_status=CASE WHEN payment_method='cod' THEN 'paid' "
                   "ELSE payment_status END, completed_at=?, updated_at=? WHERE id=?", (ts(), ts(), oid))
        add_event(db, oid, "completed", "Cash collected at counter" if o["payment_method"] == "cod" else "Handed over",
                  current_user()["id"])
        notify(db, o["student_id"], f"{o['order_no']}: Collected", "Enjoy your meal! Tap to rate your order.",
               f"#/track/{oid}")
        db.commit()
        return ok(order=load_order(db, oid))

    @app.get("/api/staff/delivery-staff")
    @api_auth("sales", "admin")
    def delivery_staff_list():
        db = get_db()
        marks = ",".join("?" * len(ACTIVE_STATUSES))
        people = rows(db.execute(
            f"SELECT u.id, u.name, u.phone, (SELECT COUNT(*) FROM orders o WHERE o.delivery_staff_id=u.id "
            f"AND o.status IN ({marks})) AS active_orders FROM users u WHERE u.role='delivery' AND u.active=1 "
            f"ORDER BY active_orders, u.name", ACTIVE_STATUSES))
        return ok(people=people)

    @app.post("/api/staff/orders/<int:oid>/assign")
    @api_auth("sales", "admin")
    def assign_delivery(oid):
        d = body()
        db = get_db()
        o = one(db.execute("SELECT * FROM orders WHERE id=?", (oid,)))
        if not o:
            raise ApiError("Order not found.", 404)
        if o["order_type"] != "delivery":
            raise ApiError("Only classroom delivery orders need a delivery person.", 409)
        if o["status"] not in ("placed", "accepted", "preparing", "ready"):
            raise ApiError("This order can no longer be reassigned.", 409)
        staff_id = d.get("delivery_staff_id")
        if staff_id in (None, "", "auto"):
            marks = ",".join("?" * len(ACTIVE_STATUSES))
            r = db.execute(
                f"SELECT u.id FROM users u WHERE u.role='delivery' AND u.active=1 ORDER BY (SELECT COUNT(*) FROM orders o "
                f"WHERE o.delivery_staff_id=u.id AND o.status IN ({marks})), u.id LIMIT 1", ACTIVE_STATUSES).fetchone()
            if not r:
                raise ApiError("No active delivery staff found.", 409)
            staff_id = r["id"]
        person = one(db.execute("SELECT * FROM users WHERE id=? AND role='delivery' AND active=1", (staff_id,)))
        if not person:
            raise ApiError("Please choose an active delivery person.")
        db.execute("UPDATE orders SET delivery_staff_id=?, updated_at=? WHERE id=?", (person["id"], ts(), oid))
        add_event(db, oid, o["status"], f"Assigned to {person['name']} for delivery", current_user()["id"])
        when = parse_ts(o["scheduled_for"]).strftime("%I:%M %p").lstrip("0")
        notify(db, person["id"], f"New delivery {o['order_no']}", f"{o['block']}, floor {o['floor']}, room {o['room']} at {when}",
               "#/")
        db.commit()
        return ok(order=load_order(db, oid))

    @app.get("/api/staff/summary")
    @api_auth("sales", "admin")
    def staff_summary():
        db = get_db()
        day = now().strftime("%Y-%m-%d")
        q = lambda sql, *p: db.execute(sql, p).fetchone()[0]
        marks = ",".join("?" * len(ACTIVE_STATUSES))
        prep = rows(db.execute(
            f"SELECT oi.name, oi.emoji, oi.is_veg, SUM(oi.qty) qty FROM order_items oi JOIN orders o ON o.id=oi.order_id "
            f"WHERE o.status IN ('placed','accepted','preparing') GROUP BY oi.name ORDER BY qty DESC"))
        low = rows(db.execute("SELECT id, name, stock, emoji FROM menu_items WHERE available=1 AND stock<=5 ORDER BY stock"))
        return ok(
            today_orders=q("SELECT COUNT(*) FROM orders WHERE substr(scheduled_for,1,10)=? AND status NOT IN ('cancelled','rejected')", day),
            today_revenue=q("SELECT COALESCE(SUM(total),0) FROM orders WHERE substr(scheduled_for,1,10)=? AND status IN ('delivered','completed')", day),
            active=q(f"SELECT COUNT(*) FROM orders WHERE status IN ({marks})", *ACTIVE_STATUSES),
            pending_cash=q(f"SELECT COALESCE(SUM(total),0) FROM orders WHERE payment_method='cod' AND payment_status='pending' AND status IN ({marks})", *ACTIVE_STATUSES),
            to_prepare=prep, low_stock=low)

    # ---------------- menu management ----------------
    def clean_item(d, partial=False, existing=None):
        out = {}
        e = existing or {}
        def has(k):
            return k in d and d[k] is not None

        if has("name") or not partial:
            name = (d.get("name") or "").strip()
            if len(name) < 2:
                raise ApiError("Item name is required.")
            out["name"] = name[:60]
        if has("category_id") or not partial:
            try:
                cid = int(d.get("category_id"))
            except (TypeError, ValueError):
                raise ApiError("Please choose a category.")
            if not get_db().execute("SELECT 1 FROM categories WHERE id=?", (cid,)).fetchone():
                raise ApiError("Please choose a category.")
            out["category_id"] = cid
        if has("price") or not partial:
            try:
                price = round(float(d.get("price")), 2)
            except (TypeError, ValueError):
                raise ApiError("Price must be a number.")
            if price <= 0 or price > 5000:
                raise ApiError("Price must be between ₹1 and ₹5000.")
            out["price"] = price
        for k, lo, hi, label in (("stock", 0, 10000, "Stock"), ("prep_minutes", 1, 120, "Preparation time")):
            if has(k) or (not partial and k in d):
                try:
                    v = int(d.get(k))
                except (TypeError, ValueError):
                    raise ApiError(f"{label} must be a whole number.")
                if not lo <= v <= hi:
                    raise ApiError(f"{label} must be between {lo} and {hi}.")
                out[k] = v
        for k in ("is_veg", "available", "is_special"):
            if has(k):
                out[k] = 1 if d.get(k) in (True, 1, "1", "true", "on") else 0
        for k, n in (("description", 200), ("emoji", 8)):
            if has(k):
                out[k] = str(d.get(k)).strip()[:n]
        return out

    @app.get("/api/staff/menu")
    @api_auth("sales", "admin")
    def staff_menu():
        db = get_db()
        return ok(categories=rows(db.execute("SELECT * FROM categories ORDER BY sort, name")),
                  items=rows(db.execute("SELECT m.*, c.name AS category FROM menu_items m JOIN categories c "
                                        "ON c.id=m.category_id ORDER BY c.sort, m.name")))

    @app.post("/api/staff/menu")
    @api_auth("admin")
    def create_item():
        d = body()
        data = clean_item(d)
        data.setdefault("stock", 50)
        data.setdefault("prep_minutes", 10)
        data.setdefault("is_veg", 1)
        data.setdefault("available", 1)
        data.setdefault("emoji", "🍽️")
        data["created_at"] = ts()
        db = get_db()
        cols = ", ".join(data)
        cur = db.execute(f"INSERT INTO menu_items({cols}) VALUES ({','.join('?' * len(data))})", tuple(data.values()))
        db.commit()
        return ok(item=one(db.execute("SELECT * FROM menu_items WHERE id=?", (cur.lastrowid,)))), 201

    @app.put("/api/staff/menu/<int:iid>")
    @api_auth("sales", "admin")
    def update_item(iid):
        db = get_db()
        existing = one(db.execute("SELECT * FROM menu_items WHERE id=?", (iid,)))
        if not existing:
            raise ApiError("Menu item not found.", 404)
        d = body()
        if current_user()["role"] == "sales":
            extra = set(k for k in d if d[k] is not None) - {"stock", "available"}
            if extra:
                raise ApiError("Sales can only change stock and availability. Ask an admin to edit dishes.", 403)
        data = clean_item(d, partial=True, existing=existing)
        if data:
            db.execute(f"UPDATE menu_items SET {', '.join(k + '=?' for k in data)} WHERE id=?", (*data.values(), iid))
            db.commit()
        return ok(item=one(db.execute("SELECT * FROM menu_items WHERE id=?", (iid,))))

    @app.delete("/api/staff/menu/<int:iid>")
    @api_auth("admin")
    def delete_item(iid):
        db = get_db()
        if not db.execute("SELECT 1 FROM menu_items WHERE id=?", (iid,)).fetchone():
            raise ApiError("Menu item not found.", 404)
        db.execute("DELETE FROM menu_items WHERE id=?", (iid,))
        db.commit()
        return ok()

    @app.post("/api/staff/menu/<int:iid>/image")
    @api_auth("admin")
    def upload_image(iid):
        db = get_db()
        if not db.execute("SELECT 1 FROM menu_items WHERE id=?", (iid,)).fetchone():
            raise ApiError("Menu item not found.", 404)
        f = request.files.get("image")
        if not f or not f.filename:
            raise ApiError("Please choose an image file.")
        ext = os.path.splitext(secure_filename(f.filename))[1].lower()
        if ext not in (".png", ".jpg", ".jpeg", ".webp", ".gif"):
            raise ApiError("Image must be PNG, JPG, WEBP or GIF.")
        head = f.stream.read(12)
        f.stream.seek(0)
        sigs = (b"\x89PNG", b"\xff\xd8\xff", b"RIFF", b"GIF8")
        if not any(head.startswith(sg) for sg in sigs):
            raise ApiError("That file doesn't look like an image.")
        os.makedirs(UPLOAD_DIR, exist_ok=True)
        name = f"item{iid}_{secrets.token_hex(4)}{ext}"
        f.save(os.path.join(UPLOAD_DIR, name))
        db.execute("UPDATE menu_items SET image=? WHERE id=?", ("/uploads/" + name, iid))
        db.commit()
        return ok(item=one(db.execute("SELECT * FROM menu_items WHERE id=?", (iid,))))

    @app.post("/api/staff/categories")
    @api_auth("admin")
    def create_category():
        d = body()
        name = (d.get("name") or "").strip()
        if len(name) < 2:
            raise ApiError("Category name is required.")
        db = get_db()
        if db.execute("SELECT 1 FROM categories WHERE name=?", (name,)).fetchone():
            raise ApiError("That category already exists.", 409)
        sort = db.execute("SELECT COALESCE(MAX(sort),0)+1 FROM categories").fetchone()[0]
        cur = db.execute("INSERT INTO categories(name, icon, color, sort) VALUES (?,?,?,?)",
                         (name[:40], (d.get("icon") or "🍽️")[:8], d.get("color") or "#f3e8ee", sort))
        db.commit()
        return ok(category=one(db.execute("SELECT * FROM categories WHERE id=?", (cur.lastrowid,)))), 201

    @app.put("/api/admin/categories/<int:cid>")
    @api_auth("admin")
    def update_category(cid):
        d = body()
        db = get_db()
        if not db.execute("SELECT 1 FROM categories WHERE id=?", (cid,)).fetchone():
            raise ApiError("Category not found.", 404)
        fields = {}
        if "name" in d:
            name = (d.get("name") or "").strip()
            if len(name) < 2:
                raise ApiError("Category name is required.")
            if db.execute("SELECT 1 FROM categories WHERE name=? AND id<>?", (name, cid)).fetchone():
                raise ApiError("That category already exists.", 409)
            fields["name"] = name[:40]
        if "icon" in d:
            fields["icon"] = (d.get("icon") or "🍽️")[:8]
        if "sort" in d:
            try:
                fields["sort"] = int(d["sort"])
            except (TypeError, ValueError):
                raise ApiError("Order must be a whole number.")
        if fields:
            db.execute(f"UPDATE categories SET {', '.join(k + '=?' for k in fields)} WHERE id=?", (*fields.values(), cid))
            db.commit()
        return ok(category=one(db.execute("SELECT * FROM categories WHERE id=?", (cid,))))

    @app.delete("/api/admin/categories/<int:cid>")
    @api_auth("admin")
    def delete_category(cid):
        db = get_db()
        if not db.execute("SELECT 1 FROM categories WHERE id=?", (cid,)).fetchone():
            raise ApiError("Category not found.", 404)
        n = db.execute("SELECT COUNT(*) FROM menu_items WHERE category_id=?", (cid,)).fetchone()[0]
        if n:
            raise ApiError(f"This category still has {n} dish{'es' if n != 1 else ''}. Move or delete them first.", 409)
        db.execute("DELETE FROM categories WHERE id=?", (cid,))
        db.commit()
        return ok()

    # ---------------- classes (admin) ----------------
    def pick_class(db, class_id, required=True):
        if class_id in (None, "", 0, "0"):
            if required:
                raise ApiError("Please choose your class.")
            return None
        try:
            cid = int(class_id)
        except (TypeError, ValueError):
            raise ApiError("Please choose your class.")
        cls = one(db.execute("SELECT * FROM classes WHERE id=? AND active=1", (cid,)))
        if not cls:
            raise ApiError("Please choose a valid class.")
        return cls

    def clean_class(d, db, cid=None):
        out = {}
        if "name" in d or cid is None:
            name = " ".join((d.get("name") or "").split())
            if len(name) < 2:
                raise ApiError("Class name is required, like BCA 2nd Year.")
            if db.execute("SELECT 1 FROM classes WHERE lower(name)=lower(?) AND id<>?", (name, cid or 0)).fetchone():
                raise ApiError("A class with this name already exists.", 409)
            out["name"] = name[:60]
        for k, n in (("department", 60), ("year", 30), ("block", 60), ("room", 20)):
            if k in d:
                out[k] = (str(d.get(k) or "")).strip()[:n]
        if "floor" in d:
            f = str(d.get("floor") if d.get("floor") is not None else "").strip()
            if f and not f.isdigit():
                raise ApiError("Floor must be a number (0 for ground floor).")
            out["floor"] = f
        if out.get("block"):
            loc = one(db.execute("SELECT * FROM locations WHERE block=?", (out["block"],)))
            if not loc:
                raise ApiError("Choose a block from the list.")
            if out.get("floor") and int(out["floor"]) >= loc["floors"]:
                raise ApiError(f"{loc['block']} has floors 0 to {loc['floors'] - 1}.")
        if "active" in d:
            out["active"] = 1 if d["active"] in (1, True, "1", "true") else 0
        if "sort" in d:
            try:
                out["sort"] = int(d["sort"])
            except (TypeError, ValueError):
                raise ApiError("Order must be a whole number.")
        return out

    def classes_payload(db):
        return rows(db.execute(
            "SELECT c.*, (SELECT COUNT(*) FROM users u WHERE u.class_id=c.id) AS members, "
            "(SELECT COUNT(*) FROM orders o WHERE o.class_name=c.name) AS orders "
            "FROM classes c ORDER BY c.sort, c.name"))

    @app.get("/api/admin/classes")
    @api_auth("admin")
    def admin_classes():
        db = get_db()
        return ok(classes=classes_payload(db),
                  locations=rows(db.execute("SELECT * FROM locations WHERE active=1 ORDER BY block")))

    @app.post("/api/admin/classes")
    @api_auth("admin")
    def admin_create_class():
        db = get_db()
        data = clean_class(body(), db)
        data.setdefault("sort", db.execute("SELECT COALESCE(MAX(sort),0)+1 FROM classes").fetchone()[0])
        data["created_at"] = ts()
        cur = db.execute(f"INSERT INTO classes({', '.join(data)}) VALUES ({','.join('?' * len(data))})",
                         tuple(data.values()))
        db.commit()
        return ok(**{"class": one(db.execute("SELECT * FROM classes WHERE id=?", (cur.lastrowid,)))}, classes=classes_payload(db)), 201

    @app.put("/api/admin/classes/<int:cid>")
    @api_auth("admin")
    def admin_update_class(cid):
        db = get_db()
        old = one(db.execute("SELECT * FROM classes WHERE id=?", (cid,)))
        if not old:
            raise ApiError("Class not found.", 404)
        data = clean_class(body(), db, cid)
        if data:
            db.execute(f"UPDATE classes SET {', '.join(k + '=?' for k in data)} WHERE id=?", (*data.values(), cid))
            if data.get("name") and data["name"] != old["name"]:
                db.execute("UPDATE orders SET class_name=? WHERE class_name=?", (data["name"], old["name"]))
            if "department" in data or "year" in data:
                cls = one(db.execute("SELECT * FROM classes WHERE id=?", (cid,)))
                db.execute("UPDATE users SET department=?, year=? WHERE class_id=?", (cls["department"], cls["year"], cid))
            db.commit()
        return ok(**{"class": one(db.execute("SELECT * FROM classes WHERE id=?", (cid,)))}, classes=classes_payload(db))

    @app.delete("/api/admin/classes/<int:cid>")
    @api_auth("admin")
    def admin_delete_class(cid):
        db = get_db()
        if not db.execute("SELECT 1 FROM classes WHERE id=?", (cid,)).fetchone():
            raise ApiError("Class not found.", 404)
        n = db.execute("SELECT COUNT(*) FROM users WHERE class_id=?", (cid,)).fetchone()[0]
        if n:
            raise ApiError(f"{n} customer{'s are' if n != 1 else ' is'} in this class. Move them to another class "
                           "first, or switch the class off instead.", 409)
        db.execute("DELETE FROM classes WHERE id=?", (cid,))
        db.commit()
        return ok(classes=classes_payload(db))

    # ---------------- delivery staff ----------------
    @app.get("/api/delivery/orders")
    @api_auth("delivery", "admin")
    def delivery_orders():
        db = get_db()
        u = current_user()
        scope = request.args.get("scope", "active")
        mine = "o.delivery_staff_id=?" if u["role"] == "delivery" else "o.delivery_staff_id IS NOT NULL AND ?=?"
        params = (u["id"],) if u["role"] == "delivery" else (1, 1)
        if scope == "active":
            data = load_orders(db, f"{mine} AND o.status IN ('placed','accepted','preparing','ready','out_for_delivery')", params)
        else:
            day = now().strftime("%Y-%m-%d")
            data = load_orders(db, f"{mine} AND o.status='delivered' AND substr(o.completed_at,1,10)=?",
                               (*params, day), order_by="o.completed_at DESC")
        return ok(orders=data)

    def own_delivery(oid):
        db = get_db()
        u = current_user()
        o = one(db.execute("SELECT * FROM orders WHERE id=?", (oid,)))
        if not o or (u["role"] == "delivery" and o["delivery_staff_id"] != u["id"]):
            raise ApiError("Order not found.", 404)
        return o

    @app.post("/api/delivery/orders/<int:oid>/pickup")
    @api_auth("delivery", "admin")
    def delivery_pickup(oid):
        db = get_db()
        o = own_delivery(oid)
        if o["status"] != "ready":
            raise ApiError("Wait until the canteen marks this order ready.", 409)
        db.execute("UPDATE orders SET status='out_for_delivery', updated_at=? WHERE id=?", (ts(), oid))
        add_event(db, oid, "out_for_delivery", "Picked up from the canteen", current_user()["id"])
        notify(db, o["student_id"], f"{o['order_no']}: Out for delivery",
               f"{current_user()['name']} is bringing your order to {o['block']}, room {o['room']}. Keep your OTP ready.",
               f"#/track/{oid}")
        db.commit()
        return ok(order=load_order(db, oid))

    @app.post("/api/delivery/orders/<int:oid>/deliver")
    @api_auth("delivery", "admin")
    def delivery_deliver(oid):
        d = body()
        db = get_db()
        o = own_delivery(oid)
        if o["status"] != "out_for_delivery":
            raise ApiError("Mark the order as picked up first.", 409)
        if str(d.get("otp") or "").strip() != o["otp"]:
            raise ApiError("OTP doesn't match. Ask the student for the 4-digit code on her order screen.")
        if o["payment_method"] == "cod" and not d.get("cash_collected"):
            raise ApiError(f"Collect ₹{o['total']:.0f} in cash and tick 'cash collected'.")
        db.execute("UPDATE orders SET status='delivered', payment_status=CASE WHEN payment_method='cod' THEN 'paid' "
                   "ELSE payment_status END, completed_at=?, updated_at=? WHERE id=?", (ts(), ts(), oid))
        add_event(db, oid, "delivered", "OTP verified" + (", cash collected" if o["payment_method"] == "cod" else ""),
                  current_user()["id"])
        notify(db, o["student_id"], f"{o['order_no']}: Delivered", "Enjoy your meal! Tap to rate your order.",
               f"#/track/{oid}")
        db.commit()
        return ok(order=load_order(db, oid))

    # ---------------- admin ----------------
    @app.get("/api/admin/users")
    @api_auth("admin")
    def admin_users():
        db = get_db()
        role = request.args.get("role")
        q = "%" + (request.args.get("q") or "").strip().lower() + "%"
        where, params = ("(lower(u.name) LIKE ? OR lower(u.email) LIKE ? OR lower(COALESCE(u.roll_no,'')) LIKE ?)",
                         [q, q, q])
        if role in ROLES:
            where += " AND u.role=?"
            params.append(role)
        if (request.args.get("class_id") or "").isdigit():
            where += " AND u.class_id=?"
            params.append(int(request.args["class_id"]))
        users = rows(db.execute(
            f"SELECT u.*, c.name AS class_name, (SELECT COUNT(*) FROM orders o WHERE o.student_id=u.id) AS order_count, "
            f"(SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.student_id=u.id AND o.status IN ('delivered','completed')) AS spent "
            f"FROM users u LEFT JOIN classes c ON c.id=u.class_id WHERE {where} "
            f"ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'sales' THEN 1 WHEN 'delivery' THEN 2 ELSE 3 END, u.name", params))
        for u in users:
            u.pop("password_hash", None)
            u["role_label"] = ROLE_LABELS.get(u["role"], u["role"])
        counts = {r["role"]: r["c"] for r in db.execute("SELECT role, COUNT(*) c FROM users GROUP BY role")}
        return ok(users=users, counts=counts, roles=[{"id": r, "label": ROLE_LABELS[r]} for r in ROLES],
                  classes=rows(db.execute("SELECT id, name, active FROM classes ORDER BY sort, name")))

    @app.post("/api/admin/users")
    @api_auth("admin")
    def admin_create_user():
        d = body()
        name = (d.get("name") or "").strip()
        email = (d.get("email") or "").strip().lower()
        role = d.get("role")
        password = d.get("password") or ""
        phone = (d.get("phone") or "").strip()
        if role not in ROLES:
            raise ApiError("Please choose a role.")
        if len(name) < 2:
            raise ApiError("Name is required.")
        if "@" not in email:
            raise ApiError("Please enter a valid email.")
        if phone and not (phone.isdigit() and len(phone) == 10):
            raise ApiError("Phone number must be 10 digits.")
        if len(password) < 6:
            raise ApiError("Password must be at least 6 characters.")
        db = get_db()
        if db.execute("SELECT 1 FROM users WHERE email=?", (email,)).fetchone():
            raise ApiError("An account with this email already exists.", 409)
        cls = pick_class(db, d.get("class_id"), required=False) if role == "customer" else None
        cur = db.execute(
            "INSERT INTO users(name,email,phone,password_hash,role,department,year,roll_no,class_id,created_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?)",
            (name, email, phone, generate_password_hash(password), role,
             (cls or {}).get("department") or d.get("department") or "", (cls or {}).get("year") or d.get("year") or "",
             (d.get("roll_no") or "").strip().upper(), (cls or {}).get("id"), ts()))
        db.commit()
        return ok(user=public_user(load_user(db, cur.lastrowid))), 201

    @app.put("/api/admin/users/<int:uid>")
    @api_auth("admin")
    def admin_update_user(uid):
        d = body()
        db = get_db()
        u = one(db.execute("SELECT * FROM users WHERE id=?", (uid,)))
        if not u:
            raise ApiError("User not found.", 404)
        if uid == current_user()["id"] and (d.get("active") in (0, False, "0") or (d.get("role") and d.get("role") != "admin")):
            raise ApiError("You can't deactivate or demote your own admin account.")
        fields = {}
        if "active" in d:
            fields["active"] = 1 if d["active"] in (1, True, "1") else 0
        if d.get("role") in ROLES:
            fields["role"] = d["role"]
        if d.get("name"):
            fields["name"] = d["name"].strip()[:80]
        if "phone" in d:
            ph = (d.get("phone") or "").strip()
            if ph and not (ph.isdigit() and len(ph) == 10):
                raise ApiError("Phone number must be 10 digits.")
            fields["phone"] = ph
        if d.get("password"):
            if len(d["password"]) < 6:
                raise ApiError("Password must be at least 6 characters.")
            fields["password_hash"] = generate_password_hash(d["password"])
        if "email" in d and (d.get("email") or "").strip().lower() != u["email"]:
            email = (d.get("email") or "").strip().lower()
            if "@" not in email:
                raise ApiError("Please enter a valid email.")
            if db.execute("SELECT 1 FROM users WHERE email=? AND id<>?", (email, uid)).fetchone():
                raise ApiError("An account with this email already exists.", 409)
            fields["email"] = email
        if "roll_no" in d:
            fields["roll_no"] = (d.get("roll_no") or "").strip().upper()[:20]
        if "class_id" in d:
            cls = pick_class(db, d.get("class_id"), required=False)
            fields["class_id"] = cls["id"] if cls else None
            if cls:
                fields["department"], fields["year"] = cls["department"] or u["department"], cls["year"] or u["year"]
        if fields:
            db.execute(f"UPDATE users SET {', '.join(k + '=?' for k in fields)} WHERE id=?", (*fields.values(), uid))
            db.commit()
        return ok(user=public_user(load_user(db, uid)))

    def order_filters():
        a = request.args
        where, params = ["1=1"], []
        if a.get("status") in STATUSES:
            where.append("o.status=?"); params.append(a["status"])
        if a.get("type") in ("pickup", "delivery"):
            where.append("o.order_type=?"); params.append(a["type"])
        if a.get("payment") in ("cod", "upi"):
            where.append("o.payment_method=?"); params.append(a["payment"])
        if a.get("from"):
            where.append("substr(o.scheduled_for,1,10)>=?"); params.append(a["from"])
        if a.get("to"):
            where.append("substr(o.scheduled_for,1,10)<=?"); params.append(a["to"])
        if a.get("class"):
            where.append("o.class_name=?"); params.append(a["class"])
        if a.get("q"):
            q = "%" + a["q"].strip().lower() + "%"
            where.append("(lower(o.order_no) LIKE ? OR lower(s.name) LIKE ? OR lower(COALESCE(o.room,'')) LIKE ?)")
            params += [q, q, q]
        return " AND ".join(where), params

    @app.get("/api/admin/orders")
    @api_auth("admin")
    def admin_orders():
        where, params = order_filters()
        return ok(orders=load_orders(get_db(), where, params, order_by="o.scheduled_for DESC, o.id DESC", limit=300))

    @app.get("/api/admin/orders.csv")
    @api_auth("admin")
    def admin_orders_csv():
        where, params = order_filters()
        orders = load_orders(get_db(), where, params, order_by="o.scheduled_for DESC, o.id DESC", limit=100000)
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["Order No", "Placed At", "Scheduled For", "Customer", "Class", "Department", "Type", "Block", "Floor", "Room",
                    "Period", "Items", "Subtotal", "Delivery Fee", "Total", "Payment", "Payment Status", "Status",
                    "Delivery Staff", "Rating"])
        for o in orders:
            w.writerow([o["order_no"], o["created_at"], o["scheduled_for"], o["student_name"], o["class_name"] or "",
                        o["student_department"],
                        o["order_type"], o["block"] or "", o["floor"] or "", o["room"] or "", o["period"],
                        "; ".join(f"{i['name']} x{i['qty']}" for i in o["items"]), o["subtotal"], o["delivery_fee"],
                        o["total"], o["payment_method"].upper(), o["payment_status"], o["status_label"],
                        o["delivery_name"] or "", o["rating"] or ""])
        return Response("﻿" + buf.getvalue(), mimetype="text/csv",
                        headers={"Content-Disposition": f"attachment; filename=canteen-orders-{now():%Y%m%d}.csv"})

    @app.get("/api/admin/reports")
    @api_auth("admin")
    def admin_reports():
        db = get_db()
        try:
            days = max(1, min(90, int(request.args.get("days", 14))))
        except ValueError:
            days = 14
        start = (now() - timedelta(days=days - 1)).strftime("%Y-%m-%d")
        ok_where = "o.status IN ('delivered','completed') AND substr(o.scheduled_for,1,10)>=?"
        daily = {r["d"]: r for r in rows(db.execute(
            f"SELECT substr(o.scheduled_for,1,10) d, COUNT(*) orders, SUM(o.total) revenue FROM orders o "
            f"WHERE {ok_where} GROUP BY d", (start,)))}
        series = []
        for i in range(days):
            dd = (now() - timedelta(days=days - 1 - i))
            key = dd.strftime("%Y-%m-%d")
            r = daily.get(key, {})
            series.append({"date": key, "label": dd.strftime("%d %b"), "orders": r.get("orders", 0),
                           "revenue": round(r.get("revenue") or 0, 2)})
        q1 = lambda sql, *p: db.execute(sql, p).fetchone()
        tot = q1(f"SELECT COUNT(*) c, COALESCE(SUM(total),0) r, COALESCE(AVG(total),0) a FROM orders o WHERE {ok_where}", start)
        all_orders = q1("SELECT COUNT(*) FROM orders o WHERE substr(o.scheduled_for,1,10)>=?", start)[0]
        cancelled = q1("SELECT COUNT(*) FROM orders o WHERE status IN ('cancelled','rejected') AND substr(o.scheduled_for,1,10)>=?", start)[0]
        rating = q1("SELECT AVG(rating), COUNT(rating) FROM orders o WHERE rating IS NOT NULL AND substr(o.scheduled_for,1,10)>=?", start)
        top = rows(db.execute(
            f"SELECT oi.name, oi.emoji, SUM(oi.qty) qty, SUM(oi.qty*oi.price) revenue FROM order_items oi "
            f"JOIN orders o ON o.id=oi.order_id WHERE {ok_where} GROUP BY oi.name ORDER BY qty DESC LIMIT 8", (start,)))
        by_cat = rows(db.execute(
            f"SELECT COALESCE(c.name,'Other') name, SUM(oi.qty*oi.price) revenue FROM order_items oi "
            f"JOIN orders o ON o.id=oi.order_id LEFT JOIN menu_items m ON m.id=oi.menu_item_id "
            f"LEFT JOIN categories c ON c.id=m.category_id WHERE {ok_where} GROUP BY 1 ORDER BY revenue DESC", (start,)))
        by_type = rows(db.execute(f"SELECT order_type name, COUNT(*) value FROM orders o WHERE {ok_where} GROUP BY order_type", (start,)))
        by_pay = rows(db.execute(f"SELECT upper(payment_method) name, SUM(total) value FROM orders o WHERE {ok_where} GROUP BY payment_method", (start,)))
        by_block = rows(db.execute(
            f"SELECT block name, COUNT(*) value FROM orders o WHERE {ok_where} AND order_type='delivery' GROUP BY block ORDER BY value DESC", (start,)))
        hours = {r["h"]: r["c"] for r in db.execute(
            f"SELECT CAST(substr(o.scheduled_for,12,2) AS INTEGER) h, COUNT(*) c FROM orders o WHERE {ok_where} GROUP BY h", (start,))}
        peak = [{"label": (f"{h % 12 or 12}{'am' if h < 12 else 'pm'}"), "value": hours.get(h, 0)} for h in range(8, 17)]
        by_dept = rows(db.execute(
            f"SELECT COALESCE(NULLIF(s.department,''),'Other') name, COUNT(*) value FROM orders o JOIN users s ON s.id=o.student_id "
            f"WHERE {ok_where} GROUP BY 1 ORDER BY value DESC LIMIT 8", (start,)))
        by_class = rows(db.execute(
            f"SELECT COALESCE(NULLIF(o.class_name,''),'No class') name, COUNT(*) value FROM orders o "
            f"WHERE {ok_where} GROUP BY 1 ORDER BY value DESC LIMIT 8", (start,)))
        day = now().strftime("%Y-%m-%d")
        today = q1("SELECT COUNT(*), COALESCE(SUM(CASE WHEN status IN ('delivered','completed') THEN total END),0) FROM orders "
                   "WHERE substr(scheduled_for,1,10)=? AND status NOT IN ('cancelled','rejected')", day)
        marks = ",".join("?" * len(ACTIVE_STATUSES))
        return ok(
            days=days, series=series,
            kpis={"orders": tot["c"], "revenue": round(tot["r"], 2), "avg_order": round(tot["a"], 2),
                  "all_orders": all_orders, "cancelled": cancelled,
                  "rating": round(rating[0], 2) if rating[0] else None, "ratings": rating[1],
                  "today_orders": today[0], "today_revenue": round(today[1], 2),
                  "active_now": q1(f"SELECT COUNT(*) FROM orders WHERE status IN ({marks})", *ACTIVE_STATUSES)[0],
                  "customers": q1("SELECT COUNT(*) FROM users WHERE role='customer'")[0],
                  "classes": q1("SELECT COUNT(*) FROM classes WHERE active=1")[0]},
            top_items=top, by_category=by_cat, by_type=by_type, by_payment=by_pay, by_block=by_block,
            peak_hours=peak, by_department=by_dept, by_class=by_class,
            recent_feedback=rows(db.execute(
                "SELECT o.order_no, o.rating, o.feedback, s.name student, o.updated_at FROM orders o JOIN users s ON s.id=o.student_id "
                "WHERE o.rating IS NOT NULL ORDER BY o.updated_at DESC LIMIT 6")))

    @app.get("/api/admin/settings")
    @api_auth("admin")
    def admin_get_settings():
        db = get_db()
        s = get_settings(db)
        s["periods"] = json.loads(s["periods"])
        return ok(settings=s, locations=rows(db.execute("SELECT * FROM locations ORDER BY block")))

    @app.put("/api/admin/settings")
    @api_auth("admin")
    def admin_put_settings():
        d = body()
        db = get_db()
        clean = {}
        for k in ("canteen_open", "delivery_enabled"):
            if k in d:
                clean[k] = "1" if d[k] in (True, 1, "1", "true") else "0"
        for k, lo, hi in (("delivery_fee", 0, 200), ("slot_minutes", 5, 60), ("slot_capacity", 1, 500),
                          ("min_lead_minutes", 0, 240), ("max_qty_per_item", 1, 50)):
            if k in d:
                try:
                    v = float(d[k])
                except (TypeError, ValueError):
                    raise ApiError(f"{k.replace('_', ' ').capitalize()} must be a number.")
                if not lo <= v <= hi:
                    raise ApiError(f"{k.replace('_', ' ').capitalize()} must be between {lo} and {hi}.")
                clean[k] = str(int(v)) if k != "delivery_fee" else str(v)
        for k, lo, hi in (("brand_name", 2, 40), ("tagline", 0, 90), ("announcement", 0, 200)):
            if k in d:
                v = " ".join(str(d.get(k) or "").split())
                if not lo <= len(v) <= hi:
                    raise ApiError(f"{k.replace('_', ' ').capitalize()} must be {lo} to {hi} characters.")
                clean[k] = v
        for k in ("open_time", "close_time"):
            if k in d:
                try:
                    datetime.strptime(d[k], "%H:%M")
                except (TypeError, ValueError):
                    raise ApiError("Times must look like 08:30.")
                clean[k] = d[k]
        if "working_days" in d:
            days = d["working_days"] if isinstance(d["working_days"], list) else str(d["working_days"]).split(",")
            days = sorted({int(x) for x in days if str(x).strip().isdigit() and 0 <= int(x) <= 6})
            if not days:
                raise ApiError("Choose at least one working day.")
            clean["working_days"] = ",".join(map(str, days))
        if "periods" in d:
            ps = d["periods"]
            if not isinstance(ps, list) or not ps:
                raise ApiError("Add at least one period.")
            for p in ps:
                try:
                    if not p["name"].strip() or hm_to_minutes(p["start"]) >= hm_to_minutes(p["end"]):
                        raise ValueError
                except (KeyError, ValueError, AttributeError):
                    raise ApiError("Each period needs a name and a start time before its end time.")
            clean["periods"] = json.dumps([{"name": p["name"].strip(), "start": p["start"], "end": p["end"]} for p in ps])
        o_t = clean.get("open_time", get_settings(db)["open_time"])
        c_t = clean.get("close_time", get_settings(db)["close_time"])
        if hm_to_minutes(o_t) >= hm_to_minutes(c_t):
            raise ApiError("Opening time must be before closing time.")
        for k, v in clean.items():
            db.execute("INSERT INTO settings(key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, v))
        db.commit()
        return admin_get_settings()

    @app.post("/api/admin/locations")
    @api_auth("admin")
    def admin_add_location():
        d = body()
        block = (d.get("block") or "").strip()
        try:
            floors = int(d.get("floors"))
        except (TypeError, ValueError):
            floors = 0
        if len(block) < 2 or not 1 <= floors <= 15:
            raise ApiError("Enter a block name and 1 to 15 floors.")
        db = get_db()
        if db.execute("SELECT 1 FROM locations WHERE block=?", (block,)).fetchone():
            raise ApiError("That block already exists.", 409)
        db.execute("INSERT INTO locations(block, floors) VALUES (?,?)", (block, floors))
        db.commit()
        return admin_get_settings()

    @app.put("/api/admin/locations/<int:lid>")
    @api_auth("admin")
    def admin_update_location(lid):
        d = body()
        db = get_db()
        if not db.execute("SELECT 1 FROM locations WHERE id=?", (lid,)).fetchone():
            raise ApiError("Block not found.", 404)
        if "active" in d:
            db.execute("UPDATE locations SET active=? WHERE id=?", (1 if d["active"] in (1, True, "1") else 0, lid))
        if "floors" in d:
            try:
                f = int(d["floors"])
            except (TypeError, ValueError):
                f = 0
            if not 1 <= f <= 15:
                raise ApiError("Floors must be between 1 and 15.")
            db.execute("UPDATE locations SET floors=? WHERE id=?", (f, lid))
        db.commit()
        return admin_get_settings()

    return app


def _load_secret():
    path = os.path.join(BASE_DIR, "data", ".secret_key")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.exists(path):
        with open(path) as f:
            return f.read().strip()
    key = secrets.token_hex(32)
    with open(path, "w") as f:
        f.write(key)
    return key


if __name__ == "__main__":
    fresh = not os.path.exists(DB_PATH)
    init_db()
    if fresh:
        import seed
        seed.seed(DB_PATH)
        print("Database created and filled with demo data.")
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "5000"))
    print(f"\n  {APP_NAME} - {COLLEGE_NAME}\n  Open http://{host}:{port} in your browser\n")
    create_app().run(host=host, port=port, debug=False, threaded=True)
