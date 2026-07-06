from django.urls import path
from . import views
from . import api

urlpatterns = [
    path("", views.home, name="home"),
    path("booksearch/", views.booksearch, name="booksearch"),
    path("checkin/", views.checkin, name="checkin"),
    path("checkout/", views.checkout, name="checkout"),
    path("borrowers/", views.borrowers, name="borrowers"),
    path("fines/", views.fines, name="fines"),

    # JSON API for the React frontend
    path("api/stats/", api.stats),
    path("api/books/", api.books),
    path("api/loans/", api.loans),
    path("api/loans/update/", api.loan_update),
    path("api/checkin/", api.checkin),
    path("api/checkout/", api.checkout),
    path("api/borrower/", api.borrower_detail),
    path("api/borrowers/", api.borrower_create),
    path("api/fines/", api.fines),
    path("api/fines/pay/", api.fines_pay),
    path("api/fines/refresh/", api.fines_refresh),
]
