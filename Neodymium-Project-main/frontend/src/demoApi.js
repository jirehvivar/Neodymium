// Client-side stand-in for the Django API, used for the static GitHub Pages
// demo (VITE_DEMO=1). It loads a snapshot of library.db and mirrors the
// business rules in core/db_*: 3-loan limit, unpaid fines block checkout,
// $0.25/day fines, paid fines never recalculated. Changes live in memory
// and reset on refresh.

const DAILY_RATE = 0.25;
const DAY_MS = 86_400_000;

let store = null;

async function loadStore() {
  if (store) return store;
  const res = await fetch(`${import.meta.env.BASE_URL}demo-data.json`);
  const raw = await res.json();
  store = {
    books: new Map(raw.books.map(([isbn, title, authors]) => [isbn, { isbn, title, authors }])),
    borrowers: new Map(raw.borrowers.map(([card_id, name]) => [card_id, { card_id, name }])),
    loans: raw.loans.map(([loan_id, isbn, card_id, date_out, due_date, date_in]) => ({
      loan_id, isbn, card_id, date_out, due_date, date_in,
    })),
    fines: new Map(raw.fines.map(([loan_id, amount, paid]) => [loan_id, { amount, paid }])),
    usedSsns: new Set(),
  };
  return store;
}

const todayIso = () => new Date().toISOString().slice(0, 10);
const cents = (n) => Math.round(n * 100) / 100;

function normalizeCardId(raw) {
  if (!raw) return null;
  const cleaned = String(raw).trim().toUpperCase();
  if (!cleaned) return null;
  const m = cleaned.match(/^ID?(\d+)$/);
  if (m) return `ID${m[1].padStart(6, "0")}`;
  if (/^\d+$/.test(cleaned)) return `ID${cleaned.padStart(6, "0")}`;
  return cleaned;
}

function activeLoanFor(isbn) {
  return store.loans.find((l) => l.isbn === isbn && !l.date_in) || null;
}

function refreshFines() {
  const today = todayIso();
  for (const loan of store.loans) {
    const ref = loan.date_in || today;
    const daysLate = Math.round((Date.parse(ref) - Date.parse(loan.due_date)) / DAY_MS);
    if (daysLate <= 0) continue;
    const amount = cents(DAILY_RATE * daysLate);
    const existing = store.fines.get(loan.loan_id);
    if (existing) {
      if (!existing.paid) existing.amount = amount;
    } else {
      store.fines.set(loan.loan_id, { amount, paid: false });
    }
  }
}

function unpaidTotal(cardId) {
  let sum = 0;
  for (const [loanId, fine] of store.fines) {
    if (fine.paid) continue;
    const loan = store.loans.find((l) => l.loan_id === loanId);
    if (loan && loan.card_id === cardId) sum += fine.amount;
  }
  return cents(sum);
}

/* ── endpoint implementations ─────────────────────────────────────── */

function statsEndpoint() {
  refreshFines();
  const today = todayIso();
  const active = store.loans.filter((l) => !l.date_in);
  let unpaid = 0;
  for (const fine of store.fines.values()) if (!fine.paid) unpaid += fine.amount;

  const dueSoon = [...active]
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 8)
    .map((l) => ({
      loan_id: l.loan_id,
      isbn: l.isbn,
      title: store.books.get(l.isbn)?.title || l.isbn,
      card_id: l.card_id,
      borrower: store.borrowers.get(l.card_id)?.name || l.card_id,
      date_out: l.date_out,
      due_date: l.due_date,
    }));

  return {
    today,
    total_books: store.books.size,
    total_borrowers: store.borrowers.size,
    active_loans: active.length,
    overdue_loans: active.filter((l) => l.due_date < today).length,
    unpaid_fines: cents(unpaid),
    due_soon: dueSoon,
  };
}

function booksEndpoint(params) {
  const q = (params.get("q") || "").trim().toLowerCase();
  if (!q) return { query: "", total: 0, results: [] };

  const matches = [];
  for (const book of store.books.values()) {
    if (
      book.isbn.toLowerCase().includes(q) ||
      book.title.toLowerCase().includes(q) ||
      (book.authors || "").toLowerCase().includes(q)
    ) {
      matches.push(book);
    }
  }
  const results = matches.slice(0, 100).map((b) => {
    const out = activeLoanFor(b.isbn);
    return {
      isbn: b.isbn,
      title: b.title,
      authors: b.authors,
      status: out ? "OUT" : "IN",
      borrower_id: out ? out.card_id : null,
    };
  });
  return { query: q, total: matches.length, results };
}

function loansEndpoint(params) {
  const q = (params.get("q") || "").trim();
  if (!q) return { results: [] };

  let isbn = null, cardId = null, name = null;
  for (const part of q.split(/\s+/)) {
    if (/^\d{9}[\dX]$/i.test(part)) isbn = part.toUpperCase();
    else if (/^(ID)?\d+$/i.test(part)) cardId = normalizeCardId(part);
    else if (/^[A-Za-z]+$/.test(part)) name = part.toLowerCase();
  }

  const results = store.loans
    .filter((l) => {
      const borrowerName = (store.borrowers.get(l.card_id)?.name || "").toLowerCase();
      if (isbn && l.isbn !== isbn) return false;
      if (cardId && l.card_id !== cardId) return false;
      if (name && !borrowerName.includes(name)) return false;
      return isbn || cardId || name;
    })
    .map((l) => ({
      loan_id: l.loan_id,
      isbn: l.isbn,
      title: store.books.get(l.isbn)?.title || "",
      card_id: l.card_id,
      borrower: store.borrowers.get(l.card_id)?.name || "",
      date_out: l.date_out,
      due_date: l.due_date,
      date_in: l.date_in,
    }));
  return { results };
}

function checkinEndpoint(body) {
  const ids = (body.loan_ids || []).map(Number).filter(Number.isInteger);
  if (!ids.length) throw { status: 400, error: "No valid loan IDs given." };
  const today = todayIso();
  const checkedIn = [];
  for (const id of ids) {
    const loan = store.loans.find((l) => l.loan_id === id);
    if (loan) {
      loan.date_in = today;
      checkedIn.push({ loan_id: id, date_in: today });
    }
  }
  refreshFines();
  return { checked_in: checkedIn };
}

function checkoutEndpoint(body) {
  const isbn = String(body.isbn || "").trim();
  const cardId = normalizeCardId(body.card_id);
  if (!isbn || !cardId) throw { status: 400, error: "ISBN and Card ID are required." };

  refreshFines();
  if (!store.borrowers.has(cardId))
    throw { status: 400, error: `Borrower with Card_id ${cardId} does not exist.` };
  if (!store.books.has(isbn))
    throw { status: 400, error: `Book with ISBN ${isbn} does not exist.` };
  if (unpaidTotal(cardId) > 0)
    throw {
      status: 400,
      error: "Borrower has unpaid fines. Please pay fines before checking out new books.",
    };
  const activeCount = store.loans.filter((l) => l.card_id === cardId && !l.date_in).length;
  if (activeCount >= 3)
    throw {
      status: 400,
      error: `Borrower already has ${activeCount} active loan(s). Maximum allowed is 3.`,
    };
  if (activeLoanFor(isbn))
    throw { status: 400, error: "Book is currently checked out and not available." };

  const dateOut = todayIso();
  const dueDate = new Date(Date.now() + 14 * DAY_MS).toISOString().slice(0, 10);
  const loanId = Math.max(0, ...store.loans.map((l) => l.loan_id)) + 1;
  store.loans.push({
    loan_id: loanId, isbn, card_id: cardId, date_out: dateOut, due_date: dueDate, date_in: null,
  });
  return {
    loan: {
      isbn,
      card_id: cardId,
      date_out: dateOut,
      due_date: dueDate,
      title: store.books.get(isbn).title,
    },
  };
}

function borrowerDetailEndpoint(params) {
  const cardId = normalizeCardId(params.get("card_id"));
  if (!cardId) throw { status: 400, error: "Card ID is required." };
  const borrower = store.borrowers.get(cardId);
  if (!borrower) throw { status: 404, error: `No borrower found for Card ID ${cardId}.` };
  return {
    card_id: cardId,
    name: borrower.name,
    address: "—",
    phone: "—",
    active_loans: store.loans.filter((l) => l.card_id === cardId && !l.date_in).length,
    unpaid_fines: unpaidTotal(cardId),
  };
}

function borrowerCreateEndpoint(body) {
  const name = String(body.name || "").trim();
  const ssn = String(body.ssn || "").trim();
  const address = String(body.address || "").trim();
  if (!name || !ssn || !address)
    throw { status: 400, error: "Name, SSN, and Address are required fields." };
  if (!/^\d{9}$/.test(ssn)) throw { status: 400, error: "SSN must be exactly 9 digits." };
  if (store.usedSsns.has(ssn))
    throw { status: 400, error: "A borrower with this SSN already exists." };

  let maxNum = 0;
  for (const cardId of store.borrowers.keys()) {
    const num = parseInt(cardId.slice(2), 10);
    if (Number.isInteger(num) && num > maxNum) maxNum = num;
  }
  const newId = `ID${String(maxNum + 1).padStart(6, "0")}`;
  store.borrowers.set(newId, { card_id: newId, name });
  store.usedSsns.add(ssn);
  return { message: `Successfully created new borrower. Card ID: ${newId}` };
}

function finesEndpoint(params) {
  refreshFines();
  const includePaid = params.get("include_paid") === "1";
  const rawCard = (params.get("card_id") || "").trim();
  const cardId = rawCard ? normalizeCardId(rawCard) : null;
  const today = todayIso();

  const fineRows = [];
  for (const [loanId, fine] of store.fines) {
    if (!includePaid && fine.paid) continue;
    const loan = store.loans.find((l) => l.loan_id === loanId);
    if (!loan) continue;
    fineRows.push({ loan, fine });
  }

  const groupMap = new Map();
  for (const { loan, fine } of fineRows) {
    if (cardId && loan.card_id !== cardId) continue;
    const key = `${loan.card_id}|${fine.paid}`;
    const entry = groupMap.get(key) || {
      card_id: loan.card_id,
      borrower: store.borrowers.get(loan.card_id)?.name || loan.card_id,
      total: 0,
      paid: fine.paid,
    };
    entry.total = cents(entry.total + fine.amount);
    groupMap.set(key, entry);
  }

  let borrowerName = null;
  let currentLoans = [];
  let userFines = [];
  let error = null;
  if (cardId) {
    const borrower = store.borrowers.get(cardId);
    if (!borrower) {
      error = `No borrower found for Card ID ${cardId}.`;
    } else {
      borrowerName = borrower.name;
      currentLoans = store.loans
        .filter((l) => l.card_id === cardId && !l.date_in)
        .sort((a, b) => a.due_date.localeCompare(b.due_date))
        .map((l) => ({
          loan_id: l.loan_id,
          isbn: l.isbn,
          title: store.books.get(l.isbn)?.title || "",
          date_out: l.date_out,
          due_date: l.due_date,
        }));
      userFines = fineRows
        .filter(({ loan }) => loan.card_id === cardId)
        .map(({ loan, fine }) => ({
          loan_id: loan.loan_id,
          title: store.books.get(loan.isbn)?.title || "",
          date_out: loan.date_out,
          due_date: loan.due_date,
          amount: fine.amount,
          paid: fine.paid,
        }));
    }
  }

  const allFines = fineRows.map(({ loan, fine }) => ({
    loan_id: loan.loan_id,
    card_id: loan.card_id,
    borrower: store.borrowers.get(loan.card_id)?.name || loan.card_id,
    title: store.books.get(loan.isbn)?.title || "",
    date_out: loan.date_out,
    due_date: loan.due_date,
    amount: fine.amount,
    paid: fine.paid,
  }));

  const checkedOut = store.loans
    .filter((l) => !l.date_in)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .map((l) => ({
      loan_id: l.loan_id,
      card_id: l.card_id,
      borrower: store.borrowers.get(l.card_id)?.name || l.card_id,
      title: store.books.get(l.isbn)?.title || "",
      date_out: l.date_out,
      due_date: l.due_date,
    }));

  return {
    today,
    include_paid: includePaid,
    card_id: cardId,
    borrower_name: borrowerName,
    error,
    grouped: [...groupMap.values()],
    current_loans: currentLoans,
    user_fines: userFines,
    all_fines: allFines,
    checked_out: checkedOut,
  };
}

function finesPayEndpoint(body) {
  refreshFines();
  const cardId = normalizeCardId(body.card_id);
  if (!cardId) throw { status: 400, error: "Card ID is required to pay fines." };

  const unpaid = [];
  for (const [loanId, fine] of store.fines) {
    if (fine.paid) continue;
    const loan = store.loans.find((l) => l.loan_id === loanId);
    if (loan && loan.card_id === cardId) unpaid.push({ loan, fine });
  }
  if (!unpaid.length) throw { status: 400, error: `No unpaid fines for Card ID ${cardId}.` };
  if (unpaid.some(({ loan }) => !loan.date_in))
    throw {
      status: 400,
      error: "Cannot accept payment: at least one fined book is not yet returned.",
    };

  const total = cents(unpaid.reduce((sum, { fine }) => sum + fine.amount, 0));
  for (const { fine } of unpaid) fine.paid = true;
  return {
    message: `Payment accepted. Cleared $${total.toFixed(2)} in fines for Card ID ${cardId}.`,
  };
}

function loanUpdateEndpoint(body) {
  const loanId = Number(body.loan_id);
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const dateOut = String(body.date_out || "").trim();
  const dueDate = String(body.due_date || "").trim();
  const dateIn = String(body.date_in || "").trim();

  if (!Number.isInteger(loanId)) throw { status: 400, error: "Valid loan ID is required." };
  if (!isDate(dateOut) || !isDate(dueDate) || (dateIn && !isDate(dateIn)))
    throw { status: 400, error: "Dates must be in YYYY-MM-DD format." };

  const loan = store.loans.find((l) => l.loan_id === loanId);
  if (loan) {
    loan.date_out = dateOut;
    loan.due_date = dueDate;
    loan.date_in = dateIn || null;
  }
  refreshFines();
  return { message: `Updated loan ${loanId} and recalculated fines.` };
}

/* ── router ───────────────────────────────────────────────────────── */

export async function handleDemoRequest(method, path, body) {
  await loadStore();
  const url = new URL(path, "http://demo.local");
  const params = url.searchParams;
  const route = `${method} ${url.pathname}`;

  try {
    switch (route) {
      case "GET /api/stats/": return statsEndpoint();
      case "GET /api/books/": return booksEndpoint(params);
      case "GET /api/loans/": return loansEndpoint(params);
      case "POST /api/checkin/": return checkinEndpoint(body);
      case "POST /api/checkout/": return checkoutEndpoint(body);
      case "GET /api/borrower/": return borrowerDetailEndpoint(params);
      case "POST /api/borrowers/": return borrowerCreateEndpoint(body);
      case "GET /api/fines/": return finesEndpoint(params);
      case "POST /api/fines/pay/": return finesPayEndpoint(body);
      case "POST /api/fines/refresh/": refreshFines(); return { message: "Fines have been refreshed." };
      case "POST /api/loans/update/": return loanUpdateEndpoint(body);
      default: throw { status: 404, error: `Unknown demo endpoint: ${route}` };
    }
  } catch (e) {
    throw new Error(e.error || e.message || "Demo request failed.");
  }
}
