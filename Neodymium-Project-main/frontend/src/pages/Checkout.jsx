import { useEffect, useState } from "react";
import { apiGet, apiPost, money } from "../api";
import useDebounced from "../useDebounced";
import BookCard from "../components/BookCard";
import BookCover from "../components/BookCover";
import { useToast } from "../components/Toast";

export default function Checkout() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [cardId, setCardId] = useState("");
  const [borrower, setBorrower] = useState(null);
  const [borrowerError, setBorrowerError] = useState(null);
  const [working, setWorking] = useState(false);
  const debouncedQuery = useDebounced(query);
  const debouncedCard = useDebounced(cardId, 400);
  const toast = useToast();

  useEffect(() => {
    if (!debouncedQuery.trim()) {
      setResults([]);
      return;
    }
    apiGet(`/api/books/?q=${encodeURIComponent(debouncedQuery)}`)
      .then((d) => setResults(d.results))
      .catch(() => {});
  }, [debouncedQuery]);

  useEffect(() => {
    setBorrower(null);
    setBorrowerError(null);
    if (!debouncedCard.trim()) return;
    apiGet(`/api/borrower/?card_id=${encodeURIComponent(debouncedCard)}`)
      .then(setBorrower)
      .catch((e) => setBorrowerError(e.message));
  }, [debouncedCard]);

  async function doCheckout() {
    setWorking(true);
    try {
      const res = await apiPost("/api/checkout/", {
        isbn: selected.isbn,
        card_id: cardId,
      });
      toast(`“${res.loan.title}” checked out to ${res.loan.card_id} — due ${res.loan.due_date}.`);
      setSelected(null);
      setCardId("");
      setBorrower(null);
      // refresh availability badges in the result grid
      setResults((rows) =>
        rows.map((r) =>
          r.isbn === res.loan.isbn ? { ...r, status: "OUT", borrower_id: res.loan.card_id } : r
        )
      );
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setWorking(false);
    }
  }

  const canConfirm =
    selected && borrower && borrower.active_loans < 3 && borrower.unpaid_fines === 0 && !working;

  return (
    <>
      <h1 className="page-title">Check out a book</h1>
      <p className="page-blurb">
        Find the book, pick it from the shelf, then enter the borrower’s card.
      </p>

      <div className="search-wrap">
        <div className="search-box">
          <span className="glass">🔍</span>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a book by title, author, or ISBN…"
          />
        </div>
      </div>

      <div className="checkout-grid">
        <div className="book-grid">
          {results.map((b) => (
            <BookCard
              key={b.isbn}
              book={b}
              selected={selected?.isbn === b.isbn}
              onClick={
                b.status === "IN"
                  ? () => setSelected(selected?.isbn === b.isbn ? null : b)
                  : undefined
              }
            />
          ))}
          {query.trim() !== "" && results.length === 0 && (
            <p className="empty-note">No matches yet…</p>
          )}
        </div>

        <div className="panel">
          <h2>Checkout slip</h2>
          {!selected ? (
            <p className="empty-note">Click an available book to place it on the slip.</p>
          ) : (
            <>
              <BookCover isbn={selected.isbn} title={selected.title} />
              <p className="book-title" style={{ marginTop: 10 }}>{selected.title}</p>
              <p className="book-authors">{selected.authors}</p>
              <p className="book-isbn">ISBN {selected.isbn}</p>

              <label className="field">
                Borrower card ID
                <input
                  value={cardId}
                  onChange={(e) => setCardId(e.target.value)}
                  placeholder="e.g. ID000123 or just 123"
                />
              </label>

              {borrowerError && <div className="inline-error">{borrowerError}</div>}
              {borrower && (
                <div className="borrower-note">
                  <strong>{borrower.name}</strong> · {borrower.card_id}
                  <br />
                  {borrower.active_loans}/3 books out
                  {borrower.unpaid_fines > 0 && (
                    <>
                      <br />
                      <span style={{ color: "var(--brick)" }}>
                        owes {money(borrower.unpaid_fines)} in fines — must pay first
                      </span>
                    </>
                  )}
                  {borrower.active_loans >= 3 && (
                    <>
                      <br />
                      <span style={{ color: "var(--brick)" }}>at the 3-book limit</span>
                    </>
                  )}
                </div>
              )}

              <button className="btn" disabled={!canConfirm} onClick={doCheckout}>
                {working ? "Stamping the card…" : "Check out (due in 14 days)"}
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
