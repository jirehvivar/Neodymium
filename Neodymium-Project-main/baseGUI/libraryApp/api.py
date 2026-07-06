"""JSON API endpoints for the React frontend.

Each endpoint wraps the existing core/db_* modules so the business logic
stays in one place. POST bodies are JSON. CSRF is exempted because the
API is consumed by the SPA in local development.
"""
import json
import sqlite3
from datetime import date, datetime
from decimal import Decimal

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from core.db_search import search
from core.db_checkout import checkout_gui
from core.db_check_in import get_loan_entries, check_in2
from core.db_borrower import create_borrower
from core.db_fines import list_fines, pay_fines, refresh_fines
from core.card_utils import normalize_card_id

DB_PATH = "library.db"
MAX_SEARCH_RESULTS = 100


def _connect():
    return sqlite3.connect(DB_PATH)


def _json_body(req):
    try:
        return json.loads(req.body.decode("utf-8") or "{}")
    except (ValueError, UnicodeDecodeError):
        return {}


def _money(value):
    if value is None:
        return 0.0
    return float(Decimal(str(value)).quantize(Decimal("0.01")))


@require_GET
def stats(req):
    refresh_fines()
    today = date.today().isoformat()
    connection = _connect()
    cursor = connection.cursor()

    cursor.execute("SELECT COUNT(*) FROM book")
    total_books = cursor.fetchone()[0]
    cursor.execute("SELECT COUNT(*) FROM borrower")
    total_borrowers = cursor.fetchone()[0]
    cursor.execute("SELECT COUNT(*) FROM book_loans WHERE Date_in IS NULL")
    active_loans = cursor.fetchone()[0]
    cursor.execute(
        "SELECT COUNT(*) FROM book_loans WHERE Date_in IS NULL AND Due_date < ?",
        (today,),
    )
    overdue_loans = cursor.fetchone()[0]
    cursor.execute("SELECT SUM(CAST(Fine_amt AS NUMERIC)) FROM fines WHERE Paid = 0")
    unpaid_fines = cursor.fetchone()[0]

    cursor.execute(
        """
        SELECT bl.Loan_id, bl.Isbn, b.Title, bl.Card_id, br.Bname, bl.Date_out, bl.Due_date
        FROM book_loans bl
        JOIN book b ON bl.Isbn = b.Isbn
        JOIN borrower br ON bl.Card_id = br.Card_id
        WHERE bl.Date_in IS NULL
        ORDER BY bl.Due_date ASC
        LIMIT 8
        """
    )
    due_soon = [
        {
            "loan_id": row[0],
            "isbn": row[1],
            "title": row[2],
            "card_id": row[3],
            "borrower": row[4],
            "date_out": row[5],
            "due_date": row[6],
        }
        for row in cursor.fetchall()
    ]
    connection.close()

    return JsonResponse(
        {
            "today": today,
            "total_books": total_books,
            "total_borrowers": total_borrowers,
            "active_loans": active_loans,
            "overdue_loans": overdue_loans,
            "unpaid_fines": _money(unpaid_fines),
            "due_soon": due_soon,
        }
    )


@require_GET
def books(req):
    query = req.GET.get("q", "").strip()
    if not query:
        return JsonResponse({"query": "", "total": 0, "results": []})

    rows = search(query)
    results = [
        {
            "isbn": row["Isbn"],
            "title": row["Title"],
            "authors": row["authors"],
            "status": row["status"],
            "borrower_id": row["Borrower_id"],
        }
        for row in rows[:MAX_SEARCH_RESULTS]
    ]
    return JsonResponse({"query": query, "total": len(rows), "results": results})


@require_GET
def loans(req):
    query = req.GET.get("q", "").strip()
    if not query:
        return JsonResponse({"results": []})

    entries = get_loan_entries(query)

    # Enrich the raw loan tuples with book titles and borrower names.
    connection = _connect()
    cursor = connection.cursor()
    results = []
    for loan_id, isbn, card_id, date_out, due_date, date_in in entries:
        cursor.execute("SELECT Title FROM book WHERE Isbn = ?", (isbn,))
        title_row = cursor.fetchone()
        cursor.execute("SELECT Bname FROM borrower WHERE Card_id = ?", (card_id,))
        name_row = cursor.fetchone()
        results.append(
            {
                "loan_id": loan_id,
                "isbn": isbn,
                "title": title_row[0] if title_row else "",
                "card_id": card_id,
                "borrower": name_row[0] if name_row else "",
                "date_out": date_out,
                "due_date": due_date,
                "date_in": date_in,
            }
        )
    connection.close()
    return JsonResponse({"results": results})


@csrf_exempt
@require_POST
def checkin(req):
    body = _json_body(req)
    loan_ids = body.get("loan_ids", [])
    loan_ids = [str(x) for x in loan_ids if str(x).isdigit()]
    if not loan_ids:
        return JsonResponse({"error": "No valid loan IDs given."}, status=400)

    checked_in = check_in2(loan_ids) or []
    return JsonResponse(
        {"checked_in": [{"loan_id": lid, "date_in": din} for lid, din in checked_in]}
    )


@csrf_exempt
@require_POST
def checkout(req):
    body = _json_body(req)
    isbn = str(body.get("isbn", "")).strip()
    card_id = str(body.get("card_id", "")).strip()
    if not isbn or not card_id:
        return JsonResponse({"error": "ISBN and Card ID are required."}, status=400)

    result = checkout_gui(isbn, card_id)
    if isinstance(result, dict) and "error" in result:
        return JsonResponse({"error": result["error"]}, status=400)

    out_isbn, out_card, date_out, due_date, title = result
    return JsonResponse(
        {
            "loan": {
                "isbn": out_isbn,
                "card_id": out_card,
                "date_out": date_out,
                "due_date": due_date,
                "title": title,
            }
        }
    )


@require_GET
def borrower_detail(req):
    card_id = normalize_card_id(req.GET.get("card_id", ""))
    if not card_id:
        return JsonResponse({"error": "Card ID is required."}, status=400)

    connection = _connect()
    cursor = connection.cursor()
    cursor.execute("SELECT Bname, Address, Phone FROM borrower WHERE Card_id = ?", (card_id,))
    row = cursor.fetchone()
    if not row:
        connection.close()
        return JsonResponse({"error": f"No borrower found for Card ID {card_id}."}, status=404)

    cursor.execute(
        "SELECT COUNT(*) FROM book_loans WHERE Card_id = ? AND Date_in IS NULL", (card_id,)
    )
    active = cursor.fetchone()[0]
    cursor.execute(
        """
        SELECT SUM(CAST(f.Fine_amt AS NUMERIC))
        FROM fines f JOIN book_loans bl ON f.Loan_id = bl.Loan_id
        WHERE bl.Card_id = ? AND f.Paid = 0
        """,
        (card_id,),
    )
    unpaid = cursor.fetchone()[0]
    connection.close()

    return JsonResponse(
        {
            "card_id": card_id,
            "name": row[0],
            "address": row[1],
            "phone": row[2],
            "active_loans": active,
            "unpaid_fines": _money(unpaid),
        }
    )


@csrf_exempt
@require_POST
def borrower_create(req):
    body = _json_body(req)
    name = str(body.get("name", "")).strip()
    ssn = str(body.get("ssn", "")).strip()
    address = str(body.get("address", "")).strip()
    phone = str(body.get("phone", "")).strip() or None

    try:
        success, message = create_borrower(name, ssn, address, phone)
    except Exception as exc:
        return JsonResponse({"error": str(exc)}, status=500)

    if not success:
        return JsonResponse({"error": message}, status=400)
    return JsonResponse({"message": message})


@require_GET
def fines(req):
    include_paid = req.GET.get("include_paid", "0") == "1"
    card_id_value = req.GET.get("card_id", "").strip()
    normalized_card = normalize_card_id(card_id_value) if card_id_value else None

    grouped = [
        {"card_id": cid, "borrower": name, "total": _money(total), "paid": paid}
        for cid, name, total, paid in list_fines(include_paid=include_paid, card_id=normalized_card)
    ]

    borrower_name = None
    current_loans = []
    user_fines = []
    error = None

    connection = _connect()
    cursor = connection.cursor()
    if normalized_card:
        cursor.execute("SELECT Bname FROM borrower WHERE Card_id = ?", (normalized_card,))
        row = cursor.fetchone()
        if row:
            borrower_name = row[0]
            cursor.execute(
                """
                SELECT bl.Loan_id, bl.Isbn, b.Title, bl.Date_out, bl.Due_date
                FROM book_loans bl JOIN book b ON bl.Isbn = b.Isbn
                WHERE bl.Card_id = ? AND bl.Date_in IS NULL
                ORDER BY bl.Due_date ASC
                """,
                (normalized_card,),
            )
            current_loans = [
                {"loan_id": r[0], "isbn": r[1], "title": r[2], "date_out": r[3], "due_date": r[4]}
                for r in cursor.fetchall()
            ]

            paid_clause = "" if include_paid else " AND f.Paid = 0"
            cursor.execute(
                f"""
                SELECT bl.Loan_id, bk.Title, bl.Date_out, bl.Due_date, f.Fine_amt, f.Paid
                FROM fines f
                JOIN book_loans bl ON f.Loan_id = bl.Loan_id
                JOIN book bk ON bl.Isbn = bk.Isbn
                WHERE bl.Card_id = ?{paid_clause}
                ORDER BY bl.Due_date ASC
                """,
                (normalized_card,),
            )
            user_fines = [
                {
                    "loan_id": r[0],
                    "title": r[1],
                    "date_out": r[2],
                    "due_date": r[3],
                    "amount": _money(r[4]),
                    "paid": bool(r[5]),
                }
                for r in cursor.fetchall()
            ]
        else:
            error = f"No borrower found for Card ID {normalized_card}."

    paid_clause = "" if include_paid else " WHERE f.Paid = 0"
    cursor.execute(
        f"""
        SELECT bl.Loan_id, bl.Card_id, br.Bname, bk.Title, bl.Date_out, bl.Due_date, f.Fine_amt, f.Paid
        FROM fines f
        JOIN book_loans bl ON f.Loan_id = bl.Loan_id
        JOIN borrower br ON bl.Card_id = br.Card_id
        JOIN book bk ON bl.Isbn = bk.Isbn
        {paid_clause}
        ORDER BY bl.Card_id, bl.Loan_id
        """
    )
    all_fines = [
        {
            "loan_id": r[0],
            "card_id": r[1],
            "borrower": r[2],
            "title": r[3],
            "date_out": r[4],
            "due_date": r[5],
            "amount": _money(r[6]),
            "paid": bool(r[7]),
        }
        for r in cursor.fetchall()
    ]

    cursor.execute(
        """
        SELECT bl.Loan_id, bl.Card_id, br.Bname, bk.Title, bl.Date_out, bl.Due_date
        FROM book_loans bl
        JOIN borrower br ON bl.Card_id = br.Card_id
        JOIN book bk ON bl.Isbn = bk.Isbn
        WHERE bl.Date_in IS NULL
        ORDER BY bl.Due_date ASC
        """
    )
    checked_out = [
        {
            "loan_id": r[0],
            "card_id": r[1],
            "borrower": r[2],
            "title": r[3],
            "date_out": r[4],
            "due_date": r[5],
        }
        for r in cursor.fetchall()
    ]
    connection.close()

    return JsonResponse(
        {
            "today": date.today().isoformat(),
            "include_paid": include_paid,
            "card_id": normalized_card,
            "borrower_name": borrower_name,
            "error": error,
            "grouped": grouped,
            "current_loans": current_loans,
            "user_fines": user_fines,
            "all_fines": all_fines,
            "checked_out": checked_out,
        }
    )


@csrf_exempt
@require_POST
def fines_pay(req):
    body = _json_body(req)
    card_id = str(body.get("card_id", "")).strip()
    if not card_id:
        return JsonResponse({"error": "Card ID is required to pay fines."}, status=400)

    paid, message = pay_fines(card_id)
    if not paid:
        return JsonResponse({"error": message}, status=400)
    return JsonResponse({"message": message})


@csrf_exempt
@require_POST
def fines_refresh(req):
    refresh_fines()
    return JsonResponse({"message": "Fines have been refreshed."})


@csrf_exempt
@require_POST
def loan_update(req):
    body = _json_body(req)
    loan_id = str(body.get("loan_id", "")).strip()
    date_out_str = str(body.get("date_out", "")).strip()
    due_date_str = str(body.get("due_date", "")).strip()
    date_in_str = str(body.get("date_in", "") or "").strip()

    if not loan_id.isdigit():
        return JsonResponse({"error": "Valid loan ID is required."}, status=400)
    try:
        datetime.strptime(date_out_str, "%Y-%m-%d")
        datetime.strptime(due_date_str, "%Y-%m-%d")
        if date_in_str:
            datetime.strptime(date_in_str, "%Y-%m-%d")
    except ValueError:
        return JsonResponse({"error": "Dates must be in YYYY-MM-DD format."}, status=400)

    connection = _connect()
    cursor = connection.cursor()
    cursor.execute(
        """
        UPDATE book_loans
        SET Date_out = ?, Due_date = ?, Date_in = ?
        WHERE Loan_id = ?
        """,
        (date_out_str, due_date_str, date_in_str if date_in_str else None, loan_id),
    )
    connection.commit()
    connection.close()
    refresh_fines()
    return JsonResponse({"message": f"Updated loan {loan_id} and recalculated fines."})
