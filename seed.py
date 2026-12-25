"""Demo data for the canteen system: menu, users, classroom blocks and two weeks of order history.

Run on its own to rebuild the database from scratch:   python seed.py --reset
"""
import os
import random
import sqlite3
import sys
from datetime import timedelta

from werkzeug.security import generate_password_hash

import app as core

CATEGORIES = [
    ("Breakfast", "🍳", "#fdf0e1"),
    ("Meals & Rice", "🍛", "#fbe7e7"),
    ("Snacks", "🥟", "#fff4d6"),
    ("Chinese & Fast Food", "🍜", "#e9f4ea"),
    ("Beverages", "☕", "#e8f0fb"),
    ("Desserts", "🍨", "#f4e9fb"),
]

# name, category, price, veg, emoji, prep minutes, stock, special, description
MENU = [
    ("Idli (2 pcs) with Sambar", "Breakfast", 30, 1, "🍚", 5, 80, 0, "Soft steamed idlis with sambar and coconut chutney"),
    ("Ghee Roast Dosa", "Breakfast", 55, 1, "🥞", 10, 40, 1, "Crisp dosa roasted in ghee, with chutney and sambar"),
    ("Masala Dosa", "Breakfast", 50, 1, "🌯", 10, 40, 0, "Dosa filled with spiced potato masala"),
    ("Ven Pongal", "Breakfast", 40, 1, "🍲", 5, 35, 0, "Rice and moong dal pongal with pepper and ghee"),
    ("Poori Masala (2 pcs)", "Breakfast", 45, 1, "🫓", 10, 30, 0, "Fluffy pooris with potato masala"),
    ("Medu Vada (2 pcs)", "Breakfast", 30, 1, "🍩", 5, 50, 0, "Crisp urad dal vadas with chutney"),
    ("South Indian Veg Meals", "Meals & Rice", 80, 1, "🍛", 10, 60, 1, "Rice, sambar, rasam, poriyal, kootu, curd, appalam"),
    ("Veg Biryani with Raita", "Meals & Rice", 85, 1, "🍚", 15, 40, 0, "Fragrant seeraga samba biryani with onion raita"),
    ("Curd Rice", "Meals & Rice", 40, 1, "🥣", 5, 50, 0, "Tempered curd rice with pickle"),
    ("Lemon Rice", "Meals & Rice", 40, 1, "🍋", 5, 45, 0, "Tangy lemon rice with peanuts"),
    ("Sambar Rice", "Meals & Rice", 45, 1, "🍲", 5, 45, 0, "Comforting sambar rice with potato fry"),
    ("Egg Fried Rice", "Meals & Rice", 75, 0, "🍳", 12, 25, 0, "Wok-tossed rice with egg and vegetables"),
    ("Veg Samosa (2 pcs)", "Snacks", 25, 1, "🥟", 5, 60, 0, "Crisp samosas with mint chutney"),
    ("Veg Puff", "Snacks", 20, 1, "🥐", 3, 60, 0, "Flaky bakery puff with spiced vegetables"),
    ("Egg Puff", "Snacks", 25, 0, "🥚", 3, 30, 0, "Flaky puff with masala egg"),
    ("Onion Bajji (4 pcs)", "Snacks", 25, 1, "🧅", 8, 40, 0, "Hot bajjis with coconut chutney"),
    ("Veg Sandwich", "Snacks", 40, 1, "🥪", 8, 30, 0, "Grilled sandwich with veggies and cheese"),
    ("Masala Pori", "Snacks", 20, 1, "🥗", 3, 40, 0, "Chennai-style spiced puffed rice"),
    ("Veg Fried Rice", "Chinese & Fast Food", 70, 1, "🍚", 12, 35, 0, "Indo-Chinese fried rice"),
    ("Gobi Manchurian", "Chinese & Fast Food", 60, 1, "🥦", 12, 30, 1, "Crispy cauliflower in tangy Manchurian sauce"),
    ("Veg Hakka Noodles", "Chinese & Fast Food", 70, 1, "🍜", 12, 30, 0, "Stir-fried noodles with vegetables"),
    ("Paneer Kathi Roll", "Chinese & Fast Food", 70, 1, "🌯", 10, 25, 0, "Paneer tikka wrapped in a soft paratha"),
    ("Filter Coffee", "Beverages", 15, 1, "☕", 2, 150, 0, "Classic South Indian filter coffee"),
    ("Masala Tea", "Beverages", 12, 1, "🍵", 2, 150, 0, "Ginger and cardamom tea"),
    ("Rose Milk", "Beverages", 30, 1, "🌹", 2, 50, 0, "Chilled rose milk"),
    ("Badam Milk", "Beverages", 35, 1, "🥛", 2, 40, 0, "Hot or chilled almond milk"),
    ("Fresh Lime Juice", "Beverages", 25, 1, "🍋", 3, 50, 0, "Sweet or salted lime juice"),
    ("Buttermilk (Neer Mor)", "Beverages", 15, 1, "🥤", 2, 60, 0, "Spiced buttermilk with curry leaves"),
    ("Rava Kesari", "Desserts", 25, 1, "🍮", 3, 30, 0, "Semolina sweet with ghee and cashews"),
    ("Gulab Jamun (2 pcs)", "Desserts", 30, 1, "🍡", 2, 40, 0, "Soft jamuns in rose syrup"),
    ("Fruit Bowl", "Desserts", 40, 1, "🍉", 5, 25, 0, "Seasonal cut fruits"),
    ("Ice Cream Cup", "Desserts", 30, 1, "🍨", 1, 40, 0, "Vanilla, chocolate or strawberry"),
]

MENU_IMAGES = {
    "Idli (2 pcs) with Sambar": "/uploads/idli_sambar.jpg",
    "Ghee Roast Dosa": "/uploads/ghee_roast_dosa.jpg",
    "Masala Dosa": "/uploads/masala_dosa.jpg",
    "Ven Pongal": "/uploads/ven_pongal.jpg",
    "Poori Masala (2 pcs)": "/uploads/poori_masala.jpg",
    "Medu Vada (2 pcs)": "/uploads/medu_vada.jpg",
    "South Indian Veg Meals": "/uploads/south_indian_veg_meals.jpg",
    "Veg Biryani with Raita": "/uploads/veg_biryani.jpg",
    "Curd Rice": "/uploads/curd_rice.jpg",
    "Lemon Rice": "/uploads/lemon_rice.jpg",
    "Sambar Rice": "/uploads/sambar_rice.jpg",
    "Egg Fried Rice": "/uploads/egg_fried_rice.jpg",
    "Veg Samosa (2 pcs)": "/uploads/veg_samosa.jpg",
    "Veg Puff": "/uploads/veg_puff.jpg?v=3",
    "Egg Puff": "/uploads/egg_puff.jpg",
    "Onion Bajji (4 pcs)": "/uploads/onion_bajji.jpg",
    "Veg Sandwich": "/uploads/veg_sandwich.jpg?v=2",
    "Masala Pori": "/uploads/masala_pori.jpg",
    "Veg Fried Rice": "/uploads/veg_fried_rice.jpg",
    "Gobi Manchurian": "/uploads/gobi_manchurian.jpg",
    "Veg Hakka Noodles": "/uploads/veg_hakka_noodles.jpg?v=2",
    "Paneer Kathi Roll": "/uploads/paneer_kathi_roll.jpg",
    "Filter Coffee": "/uploads/filter_coffee.jpg",
    "Masala Tea": "/uploads/masala_tea.jpg?v=3",
    "Rose Milk": "/uploads/rose_milk.jpg?v=3",
    "Badam Milk": "/uploads/badam_milk.jpg",
    "Fresh Lime Juice": "/uploads/fresh_lime_juice.jpg?v=2",
    "Buttermilk (Neer Mor)": "/uploads/buttermilk.jpg",
    "Rava Kesari": "/uploads/rava_kesari.jpg",
    "Gulab Jamun (2 pcs)": "/uploads/gulab_jamun.jpg",
    "Fruit Bowl": "/uploads/fruit_bowl.jpg",
    "Ice Cream Cup": "/uploads/ice_cream_cup.jpg?v=3",
}

BLOCKS = [("Main Block", 4), ("Science Block", 3), ("Commerce Block", 3), ("PG & Research Block", 3), ("Computer Science Block", 2)]

# name, department, year, block, floor, room  (block/floor/room = the class's usual classroom)
CLASSES = [
    ("BCA 1st Year", "BCA", "1st Year", "Computer Science Block", "0", "CS-G02"),
    ("BCA 2nd Year", "BCA", "2nd Year", "Computer Science Block", "1", "CS-104"),
    ("BCA 3rd Year", "BCA", "3rd Year", "Computer Science Block", "1", "CS-108"),
    ("B.Sc Computer Science 2nd Year", "B.Sc Computer Science", "2nd Year", "Computer Science Block", "1", "CS-112"),
    ("B.Com 1st Year", "B.Com", "1st Year", "Commerce Block", "0", "C-012"),
    ("B.Com (CS) 3rd Year", "B.Com (Corporate Secretaryship)", "3rd Year", "Commerce Block", "2", "C-207"),
    ("B.A English 2nd Year", "B.A English", "2nd Year", "Main Block", "2", "M-214"),
    ("B.Sc Mathematics 3rd Year", "B.Sc Mathematics", "3rd Year", "Science Block", "2", "S-203"),
    ("B.Sc Psychology 1st Year", "B.Sc Psychology", "1st Year", "Science Block", "1", "S-104"),
    ("B.Sc Nutrition 2nd Year", "B.Sc Nutrition & Dietetics", "2nd Year", "Science Block", "0", "S-006"),
    ("M.Com 1st Year", "M.Com", "1st Year", "PG & Research Block", "1", "PG-101"),
    ("M.A Public Admin 2nd Year", "M.A Public Administration", "2nd Year", "PG & Research Block", "2", "PG-204"),
]

DEPARTMENTS = ["B.Sc Computer Science", "BCA", "B.Com", "B.Com (Corporate Secretaryship)", "B.A English", "B.Sc Mathematics",
               "B.Sc Psychology", "B.Sc Nutrition & Dietetics", "M.Com", "M.A Public Administration"]

STAFF = [
    ("Lakshmi Narayanan", "admin@annaadarsh.edu.in", "admin123", "admin", "9840011111"),
    ("Kavitha Raman", "sales@annaadarsh.edu.in", "sales123", "sales", "9840022222"),
    ("Saranya Devi", "sales2@annaadarsh.edu.in", "sales123", "sales", "9840022223"),
    ("Murugan K", "delivery@annaadarsh.edu.in", "delivery123", "delivery", "9840033333"),
    ("Selvi P", "delivery2@annaadarsh.edu.in", "delivery123", "delivery", "9840033334"),
]

# Customers (students who order food): name, email, class, roll number. Password: customer123
CUSTOMERS = [
    ("Priya Ramesh", "customer@annaadarsh.edu.in", "BCA 2nd Year", "23BCA041"),
    ("Divya Srinivasan", "divya@annaadarsh.edu.in", "BCA 3rd Year", "22BCA017"),
    ("Aishwarya Kumar", "aishwarya@annaadarsh.edu.in", "B.Com 1st Year", "24BCO102"),
    ("Fathima Rizwana", "fathima@annaadarsh.edu.in", "B.A English 2nd Year", "23BAE023"),
    ("Keerthana Mohan", "keerthana@annaadarsh.edu.in", "B.Sc Mathematics 3rd Year", "22BMA009"),
    ("Sneha Venkatesh", "sneha@annaadarsh.edu.in", "B.Sc Psychology 1st Year", "24BPS031"),
    ("Harini Balaji", "harini@annaadarsh.edu.in", "M.Com 1st Year", "24MCO005"),
    ("Nandhini Arul", "nandhini@annaadarsh.edu.in", "B.Sc Nutrition 2nd Year", "23BND014"),
    ("Meena Krishnan", "meena@annaadarsh.edu.in", "B.Com (CS) 3rd Year", "22BCS088"),
    ("Swetha Prakash", "swetha@annaadarsh.edu.in", "M.A Public Admin 2nd Year", "23MPA011"),
    ("Kavya Suresh", "kavya@annaadarsh.edu.in", "BCA 2nd Year", "23BCA052"),
    ("Janani Ravi", "janani@annaadarsh.edu.in", "B.Sc Computer Science 2nd Year", "23BCS019"),
]

FEEDBACK = ["Hot and tasty, delivered right on time!", "Loved the filter coffee.", "Quick pickup, no queue at all.",
            "Food was good, a little late.", "Perfect for the lunch break.", "Biryani was amazing.",
            "Packing could be better.", "Super convenient during exams."]


def seed(path=None, history_days=21, rng_seed=7):
    rnd = random.Random(rng_seed)
    db = core.connect(path)
    created = core.ts()
    for i, (name, icon, color) in enumerate(CATEGORIES):
        db.execute("INSERT OR IGNORE INTO categories(name, icon, color, sort) VALUES (?,?,?,?)", (name, icon, color, i + 1))
    cats = {r["name"]: r["id"] for r in db.execute("SELECT id, name FROM categories")}
    for name, cat, price, veg, emoji, prep, stock, special, desc in MENU:
        db.execute("INSERT INTO menu_items(category_id, name, description, price, is_veg, emoji, image, prep_minutes, stock, "
                   "available, is_special, created_at) VALUES (?,?,?,?,?,?,?,?,?,1,?,?)",
                   (cats[cat], name, desc, price, veg, emoji, MENU_IMAGES.get(name), prep, stock, special, created))
    for block, floors in BLOCKS:
        db.execute("INSERT OR IGNORE INTO locations(block, floors) VALUES (?,?)", (block, floors))

    for i, (name, dept, year, block, floor, room) in enumerate(CLASSES):
        db.execute("INSERT OR IGNORE INTO classes(name, department, year, block, floor, room, sort, created_at) "
                   "VALUES (?,?,?,?,?,?,?,?)", (name, dept, year, block, floor, room, i + 1, created))
    classes = {r["name"]: dict(r) for r in db.execute("SELECT * FROM classes")}

    for name, email, pw, role, phone in STAFF:
        db.execute("INSERT INTO users(name,email,phone,password_hash,role,created_at) VALUES (?,?,?,?,?,?)",
                   (name, email, phone, generate_password_hash(pw), role, created))
    pw = generate_password_hash("customer123")
    for i, (name, email, cls_name, roll) in enumerate(CUSTOMERS):
        c = classes[cls_name]
        db.execute("INSERT INTO users(name,email,phone,password_hash,role,department,year,roll_no,class_id,created_at) "
                   "VALUES (?,?,?,?,'customer',?,?,?,?,?)",
                   (name, email, f"98{40050000 + i:08d}", pw, c["department"], c["year"], roll, c["id"], created))
    db.commit()

    students = [dict(r) for r in db.execute(
        "SELECT u.*, c.name AS class_name, c.block AS c_block, c.floor AS c_floor, c.room AS c_room "
        "FROM users u LEFT JOIN classes c ON c.id=u.class_id WHERE role='customer'")]
    riders = [r["id"] for r in db.execute("SELECT id FROM users WHERE role='delivery'")]
    staff_id = db.execute("SELECT id FROM users WHERE role='sales' LIMIT 1").fetchone()["id"]
    items = [dict(r) for r in db.execute("SELECT * FROM menu_items")]
    settings = core.get_settings(db)
    blocks = [dict(r) for r in db.execute("SELECT * FROM locations")]
    weights = [3 if i["is_special"] else (2 if i["price"] <= 40 else 1) for i in items]
    slot_times = ["10:30", "10:45", "11:00", "12:30", "12:45", "13:00", "13:15", "15:00", "15:30", "09:00", "11:30"]
    slot_weights = [6, 8, 3, 8, 10, 7, 4, 3, 2, 2, 2]
    working = {int(x) for x in settings["working_days"].split(",")}
    today = core.now().date()
    seq = {}

    def make_order(day, hhmm, status, student=None, when_created=None):
        student = student or rnd.choice(students)
        lines = {}
        for _ in range(rnd.choice([1, 1, 2, 2, 3])):
            it = rnd.choices(items, weights=weights)[0]
            lines[it["id"]] = (it, lines.get(it["id"], (it, 0))[1] + rnd.choice([1, 1, 1, 2]))
        otype = "delivery" if rnd.random() < 0.55 else "pickup"
        pay = "upi" if rnd.random() < 0.6 else "cod"
        h, m = map(int, hhmm.split(":"))
        sched = core.datetime(day.year, day.month, day.day, h, m)
        subtotal = sum(it["price"] * q for it, q in lines.values())
        fee = float(settings["delivery_fee"]) if otype == "delivery" else 0
        key = day.strftime("%m%d")
        seq[key] = seq.get(key, 0) + 1
        order_no = f"AAC-{key}-{seq[key]:04d}"
        placed = when_created or (sched - timedelta(minutes=rnd.randint(20, 90)))
        blk = next((b for b in blocks if b["block"] == student["c_block"]), None) or rnd.choice(blocks)
        own_room = blk["block"] == student["c_block"] and rnd.random() < 0.8
        final = status in ("delivered", "completed")
        pay_status = "paid" if pay == "upi" or final else "pending"
        if status in ("cancelled", "rejected") and pay == "upi":
            pay_status = "refunded"
        if otype == "pickup" and status == "delivered":
            status = "completed"
        if otype == "delivery" and status == "completed":
            status = "delivered"
        rating = feedback = None
        if final and rnd.random() < 0.45:
            rating = rnd.choices([5, 4, 3, 2], weights=[6, 4, 1, 0.3])[0]
            feedback = rnd.choice(FEEDBACK) if rnd.random() < 0.6 else None
        rider = rnd.choice(riders) if otype == "delivery" and status not in ("placed", "cancelled", "rejected") else None
        cur = db.execute(
            "INSERT INTO orders(order_no, student_id, order_type, scheduled_for, block, floor, room, period, class_name, "
            "instructions, status, payment_method, payment_status, upi_ref, subtotal, delivery_fee, total, delivery_staff_id, "
            "otp, reject_reason, rating, feedback, created_at, updated_at, ready_at, completed_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (order_no, student["id"], otype, core.ts(sched),
             blk["block"] if otype == "delivery" else None,
             (student["c_floor"] if own_room else str(rnd.randint(0, blk["floors"] - 1))) if otype == "delivery" else None,
             (student["c_room"] if own_room else f"{rnd.choice('ABCD')}{rnd.randint(1, 3)}{rnd.randint(0, 2)}{rnd.randint(1, 9)}")
             if otype == "delivery" else None,
             core.period_for(sched, settings), student["class_name"], "", status, pay, pay_status,
             f"{rnd.randint(10 ** 11, 10 ** 12 - 1)}" if pay == "upi" else None,
             subtotal, fee, subtotal + fee, rider, f"{rnd.randint(0, 9999):04d}",
             "Item ran out" if status == "rejected" else None, rating, feedback,
             core.ts(placed), core.ts(sched if final else placed),
             core.ts(sched - timedelta(minutes=3)) if final else None,
             core.ts(sched + timedelta(minutes=rnd.randint(1, 8))) if final else None))
        oid = cur.lastrowid
        for it, q in lines.values():
            db.execute("INSERT INTO order_items(order_id, menu_item_id, name, price, qty, is_veg, emoji) VALUES (?,?,?,?,?,?,?)",
                       (oid, it["id"], it["name"], it["price"], q, it["is_veg"], it["emoji"]))
        flow = {"delivered": ["placed", "accepted", "preparing", "ready", "out_for_delivery", "delivered"],
                "completed": ["placed", "accepted", "preparing", "ready", "completed"],
                "cancelled": ["placed", "cancelled"], "rejected": ["placed", "rejected"],
                "placed": ["placed"], "accepted": ["placed", "accepted"],
                "preparing": ["placed", "accepted", "preparing"], "ready": ["placed", "accepted", "preparing", "ready"],
                "out_for_delivery": ["placed", "accepted", "preparing", "ready", "out_for_delivery"]}[status]
        step = timedelta(minutes=4)
        for i, st in enumerate(flow):
            actor = student["id"] if st in ("placed", "cancelled") else (rider if st in ("out_for_delivery", "delivered") and rider else staff_id)
            db.execute("INSERT INTO order_events(order_id, status, note, actor_id, created_at) VALUES (?,?,?,?,?)",
                       (oid, st, "", actor, core.ts(placed + step * i)))
        return oid

    # Order history for past working days
    for back in range(history_days, 0, -1):
        day = today - timedelta(days=back)
        if day.weekday() not in working:
            continue
        for _ in range(rnd.randint(9, 18)):
            st = rnd.choices(["delivered", "completed", "cancelled", "rejected"], weights=[46, 46, 5, 3])[0]
            make_order(day, rnd.choices(slot_times, weights=slot_weights)[0], st)

    # A few live orders in upcoming slots so the kitchen board and delivery screen have work to show
    upcoming = core.compute_slots(db, settings, 0)
    demo_student = students[0]
    live = [("placed", demo_student), ("placed", None), ("accepted", None), ("preparing", None), ("ready", None)]
    for i, (st, stu) in enumerate(live):
        if not upcoming:
            break
        slot = upcoming[min(i, len(upcoming) - 1)]
        dt = core.parse_ts(slot["value"])
        make_order(dt.date(), dt.strftime("%H:%M"), st, student=stu, when_created=core.now() - timedelta(minutes=5 + i))
    # make sure at least one live delivery order exists and is assigned, for the delivery demo
    r = db.execute("SELECT id FROM orders WHERE status='ready' ORDER BY id DESC LIMIT 1").fetchone()
    if r:
        db.execute("UPDATE orders SET order_type='delivery', block='Science Block', floor='1', room='S104', "
                   "delivery_fee=?, total=subtotal+?, delivery_staff_id=? WHERE id=?",
                   (float(settings["delivery_fee"]), float(settings["delivery_fee"]), riders[0], r["id"]))

    sid = demo_student["id"]
    db.execute("INSERT INTO notifications(user_id, title, body, link, created_at) VALUES (?,?,?,?,?)",
               (sid, f"Welcome to {core.brand(settings)}!", "Order from your classroom and skip the canteen queue.", "#/menu", created))
    db.commit()
    db.close()


if __name__ == "__main__":
    if "--reset" in sys.argv and os.path.exists(core.DB_PATH):
        os.remove(core.DB_PATH)
    core.init_db()
    _db = sqlite3.connect(core.DB_PATH)
    has_users = _db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    _db.close()
    if has_users:
        print("The database already has data:", core.DB_PATH)
        print("Run  python seed.py --reset  to wipe it and load fresh demo data.")
        sys.exit(0)
    seed(core.DB_PATH)
    print("Demo data loaded into", core.DB_PATH)
