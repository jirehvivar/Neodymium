import { useEffect, useState } from "react";
import { apiGet, apiPost } from "../api";
import useDebounced from "../useDebounced";
import SortableTable from "../components/SortableTable";
import Badge from "../components/Badge";
import { useToast } from "../components/Toast";

export default function Checkin() {
  const [query, setQuery] = useState("");
  const [loans, setLoans] = useState([]);
  const [picked, setPicked] = useState(new Set());
  const [working, setWorking] = useState(false);
  const debounced = useDebounced(query);
  const toast = useToast();

  useEffect(() => {
    setPicked(new Set());
    if (!debounced.trim()) {
      setLoans([]);
      return;
    }
    apiGet(`/api/loans/?q=${encodeURIComponent(debounced)}`)
      .then((d) => setLoans(d.results))
      .catch(() => {});
  }, [debounced]);

  function toggle(loanId) {
    setPicked((prev) => {
      const next = new Set(prev);
      next.has(loanId) ? next.delete(loanId) : next.add(loanId);
      return next;
    });
  }

  async function doCheckin() {
    setWorking(true);
    try {
      const res = await apiPost("/api/checkin/", { loan_ids: [...picked] });
      toast(
        `Checked in ${res.checked_in.length} book${res.checked_in.length === 1 ? "" : "s"} — welcome home.`
      );
      setLoans((rows) =>
        rows.map((r) => {
          const hit = res.checked_in.find((c) => c.loan_id === r.loan_id);
          return hit ? { ...r, date_in: hit.date_in } : r;
        })
      );
      setPicked(new Set());
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setWorking(false);
    }
  }

  const columns = [
    {
      key: "pick",
      label: "",
      sortable: false,
      render: (r) =>
        r.date_in ? null : (
          <input
            type="checkbox"
            checked={picked.has(r.loan_id)}
            onChange={() => toggle(r.loan_id)}
          />
        ),
    },
    { key: "loan_id", label: "Loan", numeric: true },
    { key: "title", label: "Title" },
    { key: "borrower", label: "Borrower" },
    { key: "card_id", label: "Card ID" },
    { key: "date_out", label: "Out" },
    { key: "due_date", label: "Due" },
    {
      key: "date_in",
      label: "Returned",
      render: (r) =>
        r.date_in ? <Badge tone="good">✓ {r.date_in}</Badge> : <Badge tone="warning">still out</Badge>,
    },
  ];

  return (
    <>
      <h1 className="page-title">Check in returns</h1>
      <p className="page-blurb">
        Search by ISBN, card ID, or borrower name, then tick the books coming back.
      </p>

      <div className="search-wrap">
        <div className="search-box">
          <span className="glass">🔍</span>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. “Warren”, “ID000002”, or an ISBN…"
          />
        </div>
      </div>

      {loans.length > 0 && (
        <div className="panel">
          <div className="toggle-row">
            <span>{loans.length} loan{loans.length === 1 ? "" : "s"} found</span>
            <button className="btn small" disabled={picked.size === 0 || working} onClick={doCheckin}>
              {working ? "Shelving…" : `Check in selected (${picked.size})`}
            </button>
          </div>
          <SortableTable
            columns={columns}
            rows={loans}
            rowKey={(r) => r.loan_id}
            initialSort={{ key: "due_date", dir: "asc" }}
          />
        </div>
      )}

      {debounced.trim() !== "" && loans.length === 0 && (
        <p className="empty-note">No loans matched that search.</p>
      )}
    </>
  );
}
