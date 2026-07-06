import { useEffect, useState } from "react";
import { apiGet } from "../api";
import useDebounced from "../useDebounced";
import BookCard from "../components/BookCard";
import SortableTable from "../components/SortableTable";
import Badge from "../components/Badge";

export default function Search() {
  const [query, setQuery] = useState("");
  const [data, setData] = useState({ total: 0, results: [] });
  const [searching, setSearching] = useState(false);
  const [view, setView] = useState("cards");
  const debounced = useDebounced(query);

  useEffect(() => {
    if (!debounced.trim()) {
      setData({ total: 0, results: [] });
      return;
    }
    let stale = false;
    setSearching(true);
    apiGet(`/api/books/?q=${encodeURIComponent(debounced)}`)
      .then((d) => {
        if (!stale) setData(d);
      })
      .catch(() => {})
      .finally(() => {
        if (!stale) setSearching(false);
      });
    return () => {
      stale = true;
    };
  }, [debounced]);

  const columns = [
    { key: "title", label: "Title" },
    { key: "authors", label: "Authors" },
    { key: "isbn", label: "ISBN" },
    {
      key: "status",
      label: "Availability",
      render: (r) =>
        r.status === "IN" ? (
          <Badge tone="good">✓ Available</Badge>
        ) : (
          <Badge tone="serious">✗ Out · {r.borrower_id}</Badge>
        ),
    },
  ];

  return (
    <>
      <h1 className="page-title">Browse the stacks</h1>
      <p className="page-blurb">Results appear as you type — search by title, author, or ISBN.</p>

      <div className="search-wrap">
        <div className="search-box">
          <span className="glass">🔍</span>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Try “mockingbird”, “Harper Lee”, or an ISBN…"
          />
        </div>
      </div>

      {query.trim() && (
        <div className="toggle-row">
          <span>
            {searching
              ? "Leafing through the catalog…"
              : `${data.total.toLocaleString()} match${data.total === 1 ? "" : "es"}` +
                (data.total > data.results.length ? ` (showing first ${data.results.length})` : "")}
          </span>
          <button
            className="btn quiet small"
            onClick={() => setView(view === "cards" ? "table" : "cards")}
          >
            {view === "cards" ? "☰ Table view" : "▦ Card view"}
          </button>
        </div>
      )}

      {query.trim() && !searching && data.results.length === 0 && (
        <p className="empty-note">No books matched — perhaps it’s in another library.</p>
      )}

      {view === "cards" ? (
        <div className="book-grid">
          {data.results.map((b) => (
            <BookCard key={b.isbn} book={b} />
          ))}
        </div>
      ) : (
        data.results.length > 0 && (
          <div className="panel">
            <SortableTable
              columns={columns}
              rows={data.results}
              rowKey={(r) => r.isbn}
              initialSort={{ key: "title", dir: "asc" }}
            />
          </div>
        )
      )}
    </>
  );
}
