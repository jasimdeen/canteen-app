"""
End-to-end tests for the canteen app. They use a throwaway database, so your real data is never touched.

Run from the project folder:   python -m unittest discover -s tests -v
"""
import io
import json
import os
import sys
import tempfile
import unittest

TMP = tempfile.mkdtemp(prefix="canteen-test-")
os.environ["CANTEEN_DB"] = os.path.join(TMP, "test.db")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app as core  # noqa: E402
import seed  # noqa: E402

PNG_1PX = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
           b"\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82")


class CanteenTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.path.exists(core.DB_PATH):
            os.remove(core.DB_PATH)
        core.init_db()
        seed.seed(core.DB_PATH)
        cls.app = core.create_app({"TESTING": True})

    # ---------- helpers ----------
    def client(self, email=None, password=None):
        c = self.app.test_client()
        if email:
            r = c.post("/api/auth/login", json={"email": email, "password": password})
            self.assertEqual(r.status_code, 200, r.get_json())
        return c

    def student(self):
        """A customer (the person who orders food)."""
        return self.client("customer@annaadarsh.edu.in", "customer123")

    def staff(self):
        """The sales counter."""
        return self.client("sales@annaadarsh.edu.in", "sales123")

    def rider(self, n=1):
        return self.client("delivery@annaadarsh.edu.in" if n == 1 else "delivery2@annaadarsh.edu.in", "delivery123")

    def admin(self):
        return self.client("admin@annaadarsh.edu.in", "admin123")

    def setting(self, **kw):
        r = self.admin().put("/api/admin/settings", json=kw)
        self.assertEqual(r.status_code, 200, r.get_json())

    def item(self, c, name):
        items = c.get("/api/menu").get_json()["items"]
        return next(i for i in items if i["name"] == name)

    def slot(self, c, ids, idx=0):
        r = c.get("/api/slots?items=" + ",".join(str(i) for i in ids)).get_json()
        free = [s for s in r["slots"] if not s["full"]]
        self.assertTrue(free, "no free slots")
        return free[min(idx, len(free) - 1)]["value"]

    def place(self, c, items, order_type="pickup", pay="cod", slot=None, **extra):
        ids = [i for i, _ in items]
        body = {"items": [{"id": i, "qty": q} for i, q in items], "order_type": order_type, "payment_method": pay,
                "slot": slot or self.slot(c, ids, 3)}
        if pay == "upi":
            body["upi_ref"] = "123456789012"
        if order_type == "delivery":
            body.update(block="Science Block", floor="1", room="S104")
        body.update(extra)
        return c.post("/api/orders", json=body)

    def otp(self, c, oid):
        return c.get(f"/api/orders/{oid}").get_json()["order"]["otp"]

    # ---------- pages & auth ----------
    def test_01_pages_and_role_redirects(self):
        c = self.client()
        self.assertEqual(c.get("/").status_code, 302)
        r = c.get("/login")
        self.assertEqual(r.status_code, 200)
        self.assertIn(b"Anna Adarsh College for Women", r.data)
        self.assertEqual(c.get("/customer").status_code, 302)
        self.assertEqual(c.get("/api/menu").status_code, 401)
        for path in ("/static/css/style.css", "/static/js/common.js", "/static/js/customer.js", "/static/js/sales.js", "/static/js/menu.js",
                     "/static/js/delivery.js", "/static/js/admin.js", "/static/img/logo.png"):
            with c.get(path) as r:
                self.assertEqual(r.status_code, 200, path)
        pages = {"customer@annaadarsh.edu.in": ("customer123", "/customer"), "sales@annaadarsh.edu.in": ("sales123", "/sales"),
                 "delivery@annaadarsh.edu.in": ("delivery123", "/delivery"), "admin@annaadarsh.edu.in": ("admin123", "/admin")}
        for email, (pw, home) in pages.items():
            c = self.client()
            r = c.post("/api/auth/login", json={"email": email, "password": pw}).get_json()
            self.assertEqual(r["redirect"], home)
            page = c.get(home)
            self.assertEqual(page.status_code, 200, home)
            self.assertIn(b"Anna Adarsh College for Women", page.data)
            self.assertEqual(c.get("/").headers["Location"].rstrip("/").split("/")[-1], home.strip("/"))
        # old addresses still work
        c = self.student()
        self.assertEqual(c.get("/student").headers["Location"].split("/")[-1], "customer")
        # a customer can't open sales or admin screens
        s = self.student()
        self.assertEqual(s.get("/admin").status_code, 302)
        self.assertEqual(s.get("/api/staff/orders").status_code, 403)
        self.assertEqual(s.get("/api/admin/users").status_code, 403)
        self.assertEqual(self.rider().get("/api/admin/reports").status_code, 403)
        self.assertEqual(self.staff().get("/api/admin/reports").status_code, 403)
        self.assertEqual(s.get("/sales").status_code, 302)
        self.assertEqual(self.rider().get("/sales").status_code, 302)
        self.assertEqual(self.rider().get("/api/staff/orders").status_code, 403)
        self.assertEqual(self.staff().get("/api/admin/users").status_code, 403)
        self.assertEqual(self.staff().get("/admin").status_code, 302)
        self.assertEqual(self.admin().get("/sales").status_code, 200)
        self.assertEqual(self.admin().get("/delivery").status_code, 200)

    def test_02_register_login_profile(self):
        c = self.client()
        bad = c.post("/api/auth/register", json={"name": "A", "email": "x", "phone": "1", "password": "1"})
        self.assertEqual(bad.status_code, 400)
        classes = c.get("/api/classes").get_json()["classes"]
        self.assertGreaterEqual(len(classes), 10)
        bcom = next(k for k in classes if k["name"] == "B.Com 1st Year")
        data = {"name": "Divya Test", "email": "divya.test@annaadarsh.edu.in", "phone": "9876543210", "password": "secret1",
                "roll_no": "23bcom099"}
        self.assertIn("class", c.post("/api/auth/register", json=data).get_json()["error"].lower())
        data["class_id"] = bcom["id"]
        # nobody can sign themselves up as staff
        r = c.post("/api/auth/register", json=dict(data, role="admin"))
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(r.get_json()["redirect"], "/customer")
        u = r.get_json()["user"]
        self.assertEqual((u["role"], u["class_name"], u["roll_no"]), ("customer", "B.Com 1st Year", "23BCOM099"))
        self.assertEqual(c.post("/api/auth/register", json=data).status_code, 409)
        self.assertEqual(c.get("/customer").status_code, 200)
        self.assertEqual(c.get("/api/config").get_json()["my_class"]["name"], "B.Com 1st Year")
        n = c.get("/api/notifications").get_json()
        self.assertEqual(n["unread"], 1)
        c.post("/api/notifications/read")
        self.assertEqual(c.get("/api/notifications").get_json()["unread"], 0)
        r = c.put("/api/me", json={"name": "Divya T", "phone": "12"})
        self.assertEqual(r.status_code, 400)
        bca = next(k for k in classes if k["name"] == "BCA 2nd Year")
        r = c.put("/api/me", json={"name": "Divya T", "phone": "9000000001", "class_id": bca["id"]})
        self.assertEqual(r.get_json()["user"]["class_name"], "BCA 2nd Year")
        self.assertEqual(c.put("/api/me", json={"class_id": 99999}).status_code, 400)
        self.assertEqual(c.put("/api/me/password", json={"current": "wrong", "new": "abcdef"}).status_code, 400)
        self.assertEqual(c.put("/api/me/password", json={"current": "secret1", "new": "secret2"}).status_code, 200)
        c.post("/api/auth/logout")
        self.assertEqual(c.get("/api/me").status_code, 401)
        self.assertEqual(c.post("/api/auth/login", json={"email": data["email"], "password": "secret1"}).status_code, 401)
        self.assertEqual(c.post("/api/auth/login", json={"email": data["email"], "password": "secret2"}).status_code, 200)

    def test_03_menu_config_slots(self):
        c = self.student()
        m = c.get("/api/menu").get_json()
        self.assertGreaterEqual(len(m["items"]), 30)
        self.assertEqual(len(m["categories"]), 6)
        self.assertTrue(m["popular"])
        cfg = c.get("/api/config").get_json()
        self.assertEqual(cfg["college"], "Anna Adarsh College for Women")
        self.assertEqual(len(cfg["locations"]), 5)
        s = c.get("/api/slots").get_json()["slots"]
        self.assertTrue(s)
        self.assertTrue(all({"value", "time", "period", "day_label", "full"} <= set(x) for x in s))
        days = {x["date"] for x in s}
        self.assertLessEqual(len(days), 2)
        # slots respect the longest preparation time in the cart
        biryani = self.item(c, "Veg Biryani with Raita")
        first_plain = s[0]["value"]
        first_biryani = c.get(f"/api/slots?items={biryani['id']}").get_json()["slots"][0]["value"]
        self.assertGreaterEqual(first_biryani, first_plain)

    # ---------- order flows ----------
    def test_04_pickup_cash_full_flow(self):
        st, kitchen = self.student(), self.staff()
        dosa = self.item(st, "Masala Dosa")
        stock0 = dosa["stock"]
        r = self.place(st, [(dosa["id"], 2)], "pickup", "cod", instructions="Less spicy please")
        self.assertEqual(r.status_code, 201, r.get_json())
        o = r.get_json()["order"]
        self.assertEqual(o["status"], "placed")
        self.assertEqual(o["payment_status"], "pending")
        self.assertEqual(o["total"], dosa["price"] * 2)
        self.assertRegex(o["otp"], r"^\d{4}$")
        self.assertRegex(o["order_no"], r"^AAC-\d{4}-\d{4}$")
        self.assertEqual(self.item(st, "Masala Dosa")["stock"], stock0 - 2)
        # staff sees it but not the code
        live = kitchen.get("/api/staff/orders?scope=active").get_json()["orders"]
        mine = next(x for x in live if x["id"] == o["id"])
        self.assertNotIn("otp", mine)
        self.assertTrue(any(n["title"].startswith("New order") for n in kitchen.get("/api/notifications").get_json()["notifications"]))
        # illegal jump
        self.assertEqual(kitchen.post(f"/api/staff/orders/{o['id']}/status", json={"status": "ready"}).status_code, 409)
        for s in ("accepted", "preparing", "ready"):
            r = kitchen.post(f"/api/staff/orders/{o['id']}/status", json={"status": s})
            self.assertEqual(r.status_code, 200, r.get_json())
            self.assertEqual(r.get_json()["order"]["status"], s)
        # student can no longer cancel
        self.assertEqual(st.post(f"/api/orders/{o['id']}/cancel").status_code, 400)
        # a pickup order can't be sent out for delivery
        self.assertEqual(kitchen.post(f"/api/staff/orders/{o['id']}/status", json={"status": "out_for_delivery"}).status_code, 409)
        # handover: wrong code, then right code without cash, then with cash
        self.assertEqual(kitchen.post(f"/api/staff/orders/{o['id']}/complete", json={"code": "xxxx"}).status_code, 400)
        r = kitchen.post(f"/api/staff/orders/{o['id']}/complete", json={"code": o["otp"]})
        self.assertEqual(r.status_code, 400)
        self.assertIn("Collect", r.get_json()["error"])
        r = kitchen.post(f"/api/staff/orders/{o['id']}/complete", json={"code": o["otp"], "cash_collected": True})
        self.assertEqual(r.status_code, 200, r.get_json())
        done = r.get_json()["order"]
        self.assertEqual(done["status"], "completed")
        self.assertEqual(done["payment_status"], "paid")
        self.assertEqual([e["status"] for e in done["events"]], ["placed", "accepted", "preparing", "ready", "completed"])
        # student notifications and rating
        titles = [n["title"] for n in st.get("/api/notifications").get_json()["notifications"]]
        self.assertTrue(any("Collected" in t for t in titles))
        self.assertEqual(st.post(f"/api/orders/{o['id']}/rate", json={"rating": 9}).status_code, 400)
        r = st.post(f"/api/orders/{o['id']}/rate", json={"rating": 5, "feedback": "Crispy dosa!"})
        self.assertEqual(r.get_json()["order"]["rating"], 5)

    def test_05_delivery_upi_full_flow(self):
        st, kitchen = self.student(), self.staff()
        tea, puff = self.item(st, "Masala Tea"), self.item(st, "Veg Puff")
        bad = self.place(st, [(tea["id"], 1)], "delivery", "upi", upi_ref="12ab")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(self.place(st, [(tea["id"], 1)], "delivery", "cod", block="Nowhere").status_code, 400)
        self.assertEqual(self.place(st, [(tea["id"], 1)], "delivery", "cod", floor="9").status_code, 400)
        self.assertEqual(self.place(st, [(tea["id"], 1)], "delivery", "cod", room="").status_code, 400)
        r = self.place(st, [(tea["id"], 2), (puff["id"], 1)], "delivery", "upi")
        self.assertEqual(r.status_code, 201, r.get_json())
        o = r.get_json()["order"]
        self.assertEqual(o["payment_status"], "paid")
        self.assertEqual(o["delivery_fee"], 10)
        self.assertEqual(o["total"], tea["price"] * 2 + puff["price"] + 10)
        oid = o["id"]
        kitchen.post(f"/api/staff/orders/{oid}/status", json={"status": "accepted"})
        kitchen.post(f"/api/staff/orders/{oid}/status", json={"status": "preparing"})
        kitchen.post(f"/api/staff/orders/{oid}/status", json={"status": "ready"})
        # can't send out before a rider is assigned
        r = kitchen.post(f"/api/staff/orders/{oid}/status", json={"status": "out_for_delivery"})
        self.assertEqual(r.status_code, 409)
        people = kitchen.get("/api/staff/delivery-staff").get_json()["people"]
        self.assertEqual(len(people), 2)
        rider1_id = next(p["id"] for p in people if p["name"] == "Murugan K")
        r = kitchen.post(f"/api/staff/orders/{oid}/assign", json={"delivery_staff_id": rider1_id})
        self.assertEqual(r.get_json()["order"]["delivery_name"], "Murugan K")
        # rider 2 can't see or touch it
        r2 = self.rider(2)
        self.assertNotIn(oid, [x["id"] for x in r2.get("/api/delivery/orders").get_json()["orders"]])
        self.assertEqual(r2.post(f"/api/delivery/orders/{oid}/pickup").status_code, 404)
        r1 = self.rider(1)
        self.assertIn(oid, [x["id"] for x in r1.get("/api/delivery/orders").get_json()["orders"]])
        self.assertNotIn("otp", r1.get(f"/api/orders/{oid}").get_json()["order"])
        self.assertEqual(r1.post(f"/api/delivery/orders/{oid}/deliver", json={"otp": "0000"}).status_code, 409)
        self.assertEqual(r1.post(f"/api/delivery/orders/{oid}/pickup").status_code, 200)
        self.assertEqual(st.get(f"/api/orders/{oid}").get_json()["order"]["status"], "out_for_delivery")
        code = self.otp(st, oid)
        wrong = "0000" if code != "0000" else "1111"
        self.assertEqual(r1.post(f"/api/delivery/orders/{oid}/deliver", json={"otp": wrong}).status_code, 400)
        r = r1.post(f"/api/delivery/orders/{oid}/deliver", json={"otp": code})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(r.get_json()["order"]["status"], "delivered")
        self.assertIn(oid, [x["id"] for x in r1.get("/api/delivery/orders?scope=done").get_json()["orders"]])

    def test_06_delivery_cash_needs_collection_and_auto_assign(self):
        st, kitchen = self.student(), self.staff()
        idli = self.item(st, "Idli (2 pcs) with Sambar")
        o = self.place(st, [(idli["id"], 1)], "delivery", "cod").get_json()["order"]
        r = kitchen.post(f"/api/staff/orders/{o['id']}/assign", json={"delivery_staff_id": "auto"})
        self.assertEqual(r.status_code, 200)
        rider_name = r.get_json()["order"]["delivery_name"]
        for s in ("accepted", "preparing", "ready", "out_for_delivery"):
            self.assertEqual(kitchen.post(f"/api/staff/orders/{o['id']}/status", json={"status": s}).status_code, 200, s)
        rc = self.rider(1 if rider_name == "Murugan K" else 2)
        r = rc.post(f"/api/delivery/orders/{o['id']}/deliver", json={"otp": o["otp"]})
        self.assertEqual(r.status_code, 400)
        r = rc.post(f"/api/delivery/orders/{o['id']}/deliver", json={"otp": o["otp"], "cash_collected": True})
        self.assertEqual(r.get_json()["order"]["payment_status"], "paid")

    def test_07_cancel_and_reject_restore_stock_and_refund(self):
        st, kitchen = self.student(), self.staff()
        coffee = self.item(st, "Filter Coffee")
        s0 = coffee["stock"]
        o = self.place(st, [(coffee["id"], 3)], "pickup", "upi").get_json()["order"]
        self.assertEqual(self.item(st, "Filter Coffee")["stock"], s0 - 3)
        r = st.post(f"/api/orders/{o['id']}/cancel")
        self.assertEqual(r.get_json()["order"]["status"], "cancelled")
        self.assertEqual(r.get_json()["order"]["payment_status"], "refunded")
        self.assertEqual(self.item(st, "Filter Coffee")["stock"], s0)
        # another student can't see or cancel my order
        other = self.client("divya@annaadarsh.edu.in", "customer123")
        self.assertEqual(other.get(f"/api/orders/{o['id']}").status_code, 404)
        o2 = self.place(st, [(coffee["id"], 2)], "pickup", "upi").get_json()["order"]
        self.assertEqual(kitchen.post(f"/api/staff/orders/{o2['id']}/status", json={"status": "rejected"}).status_code, 400)
        r = kitchen.post(f"/api/staff/orders/{o2['id']}/status", json={"status": "rejected", "reason": "Milk ran out"})
        self.assertEqual(r.get_json()["order"]["status"], "rejected")
        self.assertEqual(r.get_json()["order"]["payment_status"], "refunded")
        self.assertEqual(r.get_json()["order"]["reject_reason"], "Milk ran out")
        self.assertEqual(self.item(st, "Filter Coffee")["stock"], s0)

    def test_08_order_validation_rules(self):
        st = self.student()
        samosa = self.item(st, "Veg Samosa (2 pcs)")
        self.assertEqual(st.post("/api/orders", json={"items": []}).status_code, 400)
        self.assertEqual(self.place(st, [(samosa["id"], 1)], slot="2020-01-01 10:00:00").status_code, 409)
        self.assertEqual(self.place(st, [(samosa["id"], 11)]).status_code, 400)       # over max per dish
        self.assertEqual(self.place(st, [(999999, 1)]).status_code, 409)
        self.assertEqual(self.place(st, [(samosa["id"], 1)], pay="card").status_code, 400)
        # stock limit
        kitchen = self.staff()
        kitchen.put(f"/api/staff/menu/{samosa['id']}", json={"stock": 1})
        r = self.place(st, [(samosa["id"], 2)])
        self.assertEqual(r.status_code, 409)
        self.assertIn("Only 1", r.get_json()["error"])
        kitchen.put(f"/api/staff/menu/{samosa['id']}", json={"stock": 0})
        self.assertIn("sold out", self.place(st, [(samosa["id"], 1)]).get_json()["error"])
        kitchen.put(f"/api/staff/menu/{samosa['id']}", json={"stock": 60})
        # slot capacity
        self.setting(slot_capacity=1)
        slot = self.slot(st, [samosa["id"]], 5)
        self.assertEqual(self.place(st, [(samosa["id"], 1)], slot=slot).status_code, 201)
        full = [s for s in st.get("/api/slots").get_json()["slots"] if s["value"] == slot][0]
        self.assertTrue(full["full"])
        r = self.place(st, [(samosa["id"], 1)], slot=slot)
        self.assertEqual(r.status_code, 409)
        self.assertIn("full", r.get_json()["error"])
        self.setting(slot_capacity=15)
        # delivery paused, canteen closed
        self.setting(delivery_enabled=False)
        self.assertIn("paused", self.place(st, [(samosa["id"], 1)], "delivery").get_json()["error"])
        self.assertEqual(self.place(st, [(samosa["id"], 1)], "pickup").status_code, 201)
        self.setting(delivery_enabled=True, canteen_open=False)
        self.assertIn("not taking orders", self.place(st, [(samosa["id"], 1)]).get_json()["error"])
        self.setting(canteen_open=True)

    # ---------- menu management ----------
    def test_09_menu_management(self):
        k, st, sales = self.admin(), self.student(), self.staff()
        cats = k.get("/api/staff/menu").get_json()["categories"]
        self.assertEqual(k.post("/api/staff/menu", json={"name": "X"}).status_code, 400)
        self.assertEqual(k.post("/api/staff/menu", json={"name": "Pani Puri", "category_id": cats[0]["id"], "price": -5}).status_code, 400)
        r = k.post("/api/staff/menu", json={"name": "Pani Puri", "category_id": cats[0]["id"], "price": 30, "stock": 20,
                                            "prep_minutes": 5, "emoji": "🥟", "description": "Six crisp puris"})
        self.assertEqual(r.status_code, 201, r.get_json())
        iid = r.get_json()["item"]["id"]
        self.assertTrue(any(i["id"] == iid for i in st.get("/api/menu").get_json()["items"]))
        # sales sees products and can change stock and availability, but not create, edit or delete dishes
        self.assertTrue(any(i["id"] == iid for i in sales.get("/api/staff/menu").get_json()["items"]))
        self.assertEqual(sales.post("/api/staff/menu", json={"name": "Sneaky", "category_id": cats[0]["id"], "price": 10}).status_code, 403)
        self.assertEqual(sales.put(f"/api/staff/menu/{iid}", json={"price": 1}).status_code, 403)
        self.assertEqual(sales.delete(f"/api/staff/menu/{iid}").status_code, 403)
        self.assertEqual(sales.post("/api/staff/categories", json={"name": "Nope"}).status_code, 403)
        r = sales.put(f"/api/staff/menu/{iid}", json={"stock": 12})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(r.get_json()["item"]["stock"], 12)
        k.put(f"/api/staff/menu/{iid}", json={"available": False})
        self.assertFalse(any(i["id"] == iid for i in st.get("/api/menu").get_json()["items"]))
        k.put(f"/api/staff/menu/{iid}", json={"available": True, "price": 35, "is_special": True})
        it = next(i for i in st.get("/api/menu").get_json()["items"] if i["id"] == iid)
        self.assertEqual((it["price"], it["is_special"]), (35, 1))
        # photo upload: real PNG accepted, fake rejected
        r = k.post(f"/api/staff/menu/{iid}/image", data={"image": (io.BytesIO(PNG_1PX), "puri.png")},
                   content_type="multipart/form-data")
        self.assertEqual(r.status_code, 200, r.get_json())
        url = r.get_json()["item"]["image"]
        with self.client().get(url) as img:
            self.assertEqual(img.status_code, 200)
        r = k.post(f"/api/staff/menu/{iid}/image", data={"image": (io.BytesIO(b"not an image"), "x.png")},
                   content_type="multipart/form-data")
        self.assertEqual(r.status_code, 400)
        r = k.post(f"/api/staff/menu/{iid}/image", data={"image": (io.BytesIO(b"<?php"), "x.php")},
                   content_type="multipart/form-data")
        self.assertEqual(r.status_code, 400)
        # an order that used the dish keeps its line after the dish is deleted
        o = self.place(st, [(iid, 1)]).get_json()["order"]
        self.assertEqual(k.delete(f"/api/staff/menu/{iid}").status_code, 200)
        kept = st.get(f"/api/orders/{o['id']}").get_json()["order"]["items"][0]
        self.assertEqual((kept["name"], kept["menu_item_id"]), ("Pani Puri", None))
        # categories
        r = k.post("/api/staff/categories", json={"name": "Chaat Corner", "icon": "🥗"})
        self.assertEqual(r.status_code, 201)
        self.assertEqual(k.post("/api/staff/categories", json={"name": "Chaat Corner"}).status_code, 409)
        self.assertEqual(st.post("/api/staff/categories", json={"name": "Hack"}).status_code, 403)
        cid = next(c["id"] for c in k.get("/api/staff/menu").get_json()["categories"] if c["name"] == "Chaat Corner")
        r = k.put(f"/api/admin/categories/{cid}", json={"name": "Chaat & Snacks", "icon": "🥙"})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(sales.put(f"/api/admin/categories/{cid}", json={"name": "X"}).status_code, 403)
        self.assertEqual(k.delete(f"/api/admin/categories/{cats[0]['id']}").status_code, 409)   # still has dishes
        self.assertEqual(k.delete(f"/api/admin/categories/{cid}").status_code, 200)
        os.remove(os.path.join(core.UPLOAD_DIR, url.split("/")[-1]))

    def test_10_staff_summary_and_today(self):
        k = self.staff()
        s = k.get("/api/staff/summary").get_json()
        for key in ("today_orders", "today_revenue", "active", "pending_cash", "to_prepare", "low_stock"):
            self.assertIn(key, s)
        self.assertGreater(s["active"], 0)
        today = k.get("/api/staff/orders?scope=today").get_json()["orders"]
        self.assertTrue(all(o["scheduled_for"][:10] == core.now().strftime("%Y-%m-%d") for o in today))

    # ---------- admin ----------
    def test_11_admin_users(self):
        a = self.admin()
        r = a.get("/api/admin/users").get_json()
        self.assertGreaterEqual(r["counts"]["customer"], 10)
        self.assertEqual({x["id"] for x in r["roles"]}, {"admin", "sales", "delivery", "customer"})
        self.assertTrue(r["classes"])
        self.assertNotIn("password_hash", r["users"][0])
        self.assertTrue(all(u["role"] == "delivery" for u in a.get("/api/admin/users?role=delivery").get_json()["users"]))
        self.assertEqual(len(a.get("/api/admin/users?q=priya").get_json()["users"]), 1)
        all_classes = r["classes"]
        r = a.post("/api/admin/users", json={"name": "Ravi S", "email": "ravi@annaadarsh.edu.in", "role": "delivery",
                                             "password": "ravi123", "phone": "9000011111"})
        self.assertEqual(r.status_code, 201, r.get_json())
        uid = r.get_json()["user"]["id"]
        self.assertEqual(a.post("/api/admin/users", json={"name": "Ravi S", "email": "ravi@annaadarsh.edu.in", "role": "delivery",
                                                          "password": "ravi123"}).status_code, 409)
        self.assertEqual(self.client("ravi@annaadarsh.edu.in", "ravi123").get("/delivery").status_code, 200)
        a.put(f"/api/admin/users/{uid}", json={"active": 0})
        self.assertEqual(self.client().post("/api/auth/login", json={"email": "ravi@annaadarsh.edu.in", "password": "ravi123"}).status_code, 403)
        a.put(f"/api/admin/users/{uid}", json={"active": 1, "password": "newpass1"})
        self.assertEqual(self.client().post("/api/auth/login", json={"email": "ravi@annaadarsh.edu.in", "password": "newpass1"}).status_code, 200)
        me = a.get("/api/me").get_json()["user"]["id"]
        self.assertEqual(a.put(f"/api/admin/users/{me}", json={"active": 0}).status_code, 400)
        self.assertEqual(a.put(f"/api/admin/users/{me}", json={"role": "customer"}).status_code, 400)
        self.assertEqual(a.post("/api/admin/users", json={"name": "X Y", "email": "xy@annaadarsh.edu.in", "role": "student", "password": "abcdef"}).status_code, 400)
        # every role can be created by the admin, and lands on its own screen
        cls = all_classes[0]
        for role, home in (("sales", "/sales"), ("admin", "/admin"), ("customer", "/customer")):
            body = {"name": f"New {role}", "email": f"new.{role}@annaadarsh.edu.in", "role": role, "password": "pass123"}
            if role == "customer":
                body["class_id"] = cls["id"]
            made = a.post("/api/admin/users", json=body)
            self.assertEqual(made.status_code, 201, made.get_json())
            self.assertEqual(made.get_json()["user"]["role"], role)
            c = self.client(body["email"], "pass123")
            self.assertEqual(c.get("/").headers["Location"].rstrip("/").split("/")[-1], home.strip("/"))
            if role == "customer":
                self.assertEqual(made.get_json()["user"]["class_name"], cls["name"])
                self.assertTrue(any(u["email"] == body["email"] for u in
                                    a.get(f"/api/admin/users?class_id={cls['id']}").get_json()["users"]))
        # promote a customer to sales and back
        cust = next(u for u in a.get("/api/admin/users?role=customer&q=new.customer").get_json()["users"])
        self.assertEqual(a.put(f"/api/admin/users/{cust['id']}", json={"role": "sales"}).status_code, 200)
        self.assertEqual(self.client("new.customer@annaadarsh.edu.in", "pass123").get("/api/staff/orders").status_code, 200)
        # deactivating a rider removes him from the assignment list
        a.put(f"/api/admin/users/{uid}", json={"active": 0})
        self.assertNotIn(uid, [p["id"] for p in self.staff().get("/api/staff/delivery-staff").get_json()["people"]])

    def test_12_admin_orders_reports_csv(self):
        a = self.admin()
        allo = a.get("/api/admin/orders").get_json()["orders"]
        self.assertGreater(len(allo), 100)
        dl = a.get("/api/admin/orders?type=delivery&payment=upi").get_json()["orders"]
        self.assertTrue(dl and all(o["order_type"] == "delivery" and o["payment_method"] == "upi" for o in dl))
        cancelled = a.get("/api/admin/orders?status=cancelled").get_json()["orders"]
        self.assertTrue(all(o["status"] == "cancelled" for o in cancelled))
        no = allo[0]["order_no"]
        self.assertEqual(a.get("/api/admin/orders?q=" + no).get_json()["orders"][0]["order_no"], no)
        day = core.now().strftime("%Y-%m-%d")
        self.assertTrue(all(o["scheduled_for"][:10] >= day for o in a.get(f"/api/admin/orders?from={day}").get_json()["orders"]))
        csv = a.get("/api/admin/orders.csv?type=pickup")
        self.assertEqual(csv.status_code, 200)
        self.assertIn("text/csv", csv.content_type)
        text = csv.data.decode("utf-8-sig")
        self.assertTrue(text.startswith("Order No,"))
        self.assertGreater(len(text.splitlines()), 20)
        rep = a.get("/api/admin/reports?days=14").get_json()
        self.assertEqual(len(rep["series"]), 14)
        self.assertGreater(rep["kpis"]["revenue"], 0)
        self.assertEqual(len(rep["peak_hours"]), 9)
        for key in ("top_items", "by_category", "by_type", "by_payment", "by_block", "by_department", "by_class", "recent_feedback"):
            self.assertTrue(rep[key], key)
        self.assertEqual(len(a.get("/api/admin/reports?days=30").get_json()["series"]), 30)
        self.assertGreaterEqual(rep["kpis"]["classes"], 10)
        self.assertIn("Class", text.splitlines()[0])
        bca = a.get("/api/admin/orders?class=BCA 2nd Year").get_json()["orders"]
        self.assertTrue(bca and all(o["class_name"] == "BCA 2nd Year" for o in bca))

    def test_13_admin_settings_and_blocks(self):
        a = self.admin()
        s = a.get("/api/admin/settings").get_json()
        self.assertEqual(len(s["locations"]), 5)
        self.assertEqual(a.put("/api/admin/settings", json={"open_time": "18:00", "close_time": "09:00"}).status_code, 400)
        self.assertEqual(a.put("/api/admin/settings", json={"delivery_fee": 500}).status_code, 400)
        self.assertEqual(a.put("/api/admin/settings", json={"working_days": []}).status_code, 400)
        self.assertEqual(a.put("/api/admin/settings", json={"periods": [{"name": "P1", "start": "10:00", "end": "09:00"}]}).status_code, 400)
        r = a.put("/api/admin/settings", json={"delivery_fee": 15})
        self.assertEqual(self.student().get("/api/config").get_json()["delivery_fee"], 15)
        periods = r.get_json()["settings"]["periods"]
        periods.append({"name": "Evening study", "start": "16:00", "end": "16:30"})
        r = a.put("/api/admin/settings", json={"periods": periods})
        self.assertEqual(r.get_json()["settings"]["periods"][-1]["name"], "Evening study")
        a.put("/api/admin/settings", json={"delivery_fee": 10})
        r = a.post("/api/admin/locations", json={"block": "Library Block", "floors": 2})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(a.post("/api/admin/locations", json={"block": "Library Block", "floors": 2}).status_code, 409)
        lid = next(l["id"] for l in r.get_json()["locations"] if l["block"] == "Library Block")
        a.put(f"/api/admin/locations/{lid}", json={"active": 0})
        blocks = [l["block"] for l in self.student().get("/api/config").get_json()["locations"]]
        self.assertNotIn("Library Block", blocks)
        self.assertEqual(a.put(f"/api/admin/locations/{lid}", json={"floors": 99}).status_code, 400)

        # branding
        self.assertEqual(a.put("/api/admin/settings", json={"brand_name": "X"}).status_code, 400)
        a.put("/api/admin/settings", json={"brand_name": "Adarsh Eats", "announcement": "Biryani Friday!"})
        cfg = self.student().get("/api/config").get_json()
        self.assertEqual((cfg["app"], cfg["announcement"]), ("Adarsh Eats", "Biryani Friday!"))
        self.assertIn(b"Adarsh Eats", self.client().get("/login").data)
        a.put("/api/admin/settings", json={"brand_name": "Adarsh Bites", "announcement": ""})

    # ---------- classes ----------
    def test_14_admin_classes(self):
        a, st, sales = self.admin(), self.student(), self.staff()
        self.assertEqual(sales.get("/api/admin/classes").status_code, 403)
        self.assertEqual(st.post("/api/admin/classes", json={"name": "Hack"}).status_code, 403)
        r = a.get("/api/admin/classes").get_json()
        bca2 = next(c for c in r["classes"] if c["name"] == "BCA 2nd Year")
        self.assertGreaterEqual(bca2["members"], 2)
        self.assertEqual(a.post("/api/admin/classes", json={"name": "b"}).status_code, 400)
        self.assertEqual(a.post("/api/admin/classes", json={"name": "bca 2nd year"}).status_code, 409)
        self.assertEqual(a.post("/api/admin/classes", json={"name": "BBA 1st Year", "block": "Mars"}).status_code, 400)
        self.assertEqual(a.post("/api/admin/classes", json={"name": "BBA 1st Year", "block": "Science Block", "floor": "9"}).status_code, 400)
        r = a.post("/api/admin/classes", json={"name": "BBA 1st Year", "department": "BBA", "year": "I Year",
                                                "block": "Science Block", "floor": "1", "room": "S110"})
        self.assertEqual(r.status_code, 201, r.get_json())
        cid = r.get_json()["class"]["id"]
        self.assertIn("BBA 1st Year", [c["name"] for c in self.client().get("/api/classes").get_json()["classes"]])
        # a customer in the class gets the classroom filled in for delivery
        c = self.client()
        c.post("/api/auth/register", json={"name": "Bala Test", "email": "bala@annaadarsh.edu.in", "phone": "9876500000",
                                           "password": "secret1", "roll_no": "24BBA001", "class_id": cid})
        mine = c.get("/api/config").get_json()["my_class"]
        self.assertEqual((mine["block"], mine["room"]), ("Science Block", "S110"))
        tea = self.item(c, "Masala Tea")
        o = self.place(c, [(tea["id"], 1)], "delivery", "cod").get_json()["order"]
        self.assertEqual(o["class_name"], "BBA 1st Year")
        self.assertTrue(any(x["id"] == o["id"] for x in sales.get("/api/staff/orders?scope=active").get_json()["orders"]
                            if x["class_name"] == "BBA 1st Year"))
        # rename keeps past orders and members in step
        r = a.put(f"/api/admin/classes/{cid}", json={"name": "BBA I Year", "department": "B.B.A"})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(c.get(f"/api/orders/{o['id']}").get_json()["order"]["class_name"], "BBA I Year")
        self.assertEqual(c.get("/api/me").get_json()["user"]["department"], "B.B.A")
        # hidden classes disappear from sign-up; a class with customers can't be deleted
        a.put(f"/api/admin/classes/{cid}", json={"active": 0})
        self.assertNotIn(cid, [k["id"] for k in self.client().get("/api/classes").get_json()["classes"]])
        self.assertEqual(a.delete(f"/api/admin/classes/{cid}").status_code, 409)
        empty = a.post("/api/admin/classes", json={"name": "Temp Class"}).get_json()["class"]["id"]
        self.assertEqual(a.delete(f"/api/admin/classes/{empty}").status_code, 200)
        self.assertEqual(sales.delete(f"/api/admin/classes/{cid}").status_code, 403)

    def test_15_old_database_is_upgraded(self):
        """A database from the earlier version (roles student/staff, no classes) upgrades on start."""
        import sqlite3
        path = os.path.join(TMP, "old.db")
        con = sqlite3.connect(path)
        con.executescript("""
            CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
              phone TEXT, password_hash TEXT NOT NULL,
              role TEXT NOT NULL CHECK (role IN ('student','staff','delivery','admin')),
              department TEXT, year TEXT, roll_no TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
            CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, order_no TEXT, student_id INTEGER REFERENCES users(id),
              status TEXT, scheduled_for TEXT);
        """)
        con.execute("INSERT INTO users(name,email,password_hash,role,created_at) VALUES ('Old S','olds@x.in','h','student','2025-01-01')")
        con.execute("INSERT INTO users(name,email,password_hash,role,created_at) VALUES ('Old K','oldk@x.in','h','staff','2025-01-01')")
        con.execute("INSERT INTO orders(order_no, student_id) VALUES ('AAC-1', 1)")
        con.commit()
        con.close()
        core.init_db(path)
        con = sqlite3.connect(path)
        roles = dict(con.execute("SELECT email, role FROM users").fetchall())
        self.assertEqual(roles, {"olds@x.in": "customer", "oldk@x.in": "sales"})
        cols = [r[1] for r in con.execute("PRAGMA table_info(orders)")]
        self.assertIn("class_name", cols)
        self.assertIn("class_id", [r[1] for r in con.execute("PRAGMA table_info(users)")])
        fk = con.execute("SELECT sql FROM sqlite_master WHERE name='orders'").fetchone()[0]
        self.assertIn("REFERENCES users", fk)
        con.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
