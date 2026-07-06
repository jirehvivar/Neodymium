import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost, money } from "../api";
import useDebounced from "../useDebounced";
import SortableTable from "../components/SortableTable";
import Badge, { DueBadge } from "../components/Badge";
import { useToast } from "../components/Toast";

export default function Fines() {
  const [cardId, setCardId] = useState("");
  const [includePaid, setIncludePaid] = useState(false);
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null); // { loan_id, date_out, due_date, date_in }
  const [working, setWorking] = useState(false);
  const debouncedCard = useDebounced(cardId, 400);
  const toast = useToast();

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (debouncedCard.trim()) params.set("card_id", debouncedCard.trim());
    if (includePaid) params.set("include_paid", "1");
    apiGet(`/api/fines/?${params}`).then(setData).catch(() => {});
  }, [debouncedCard, includePaid]);

  useEffect(load, [load]);

  async function act(fn, successPrefix = "") {
    setWorking(true);
    try {
      const res = await fn();
      toast(successPrefix + (res.message || "Done."));
      setEditing(null);
      load();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setWorking(false);
    }
  }

  const payFines = () => act(() => apiPost("/api/fines/pay/", { card_id: debouncedCard }));
  const refreshFines = () => act(() => apiPost("/api/fines/refresh/", {}));
  const checkIn = (loanId) =>
    act(() => apiPost("/api/checkin/", { loan_ids: [loanId] }).then(() => ({
      message: `Checked in loan ${loanId}.`,
    })));
  const saveDates = () => act(() => apiPost("/api/loans/update/", editing));

  const outstanding = data?.grouped
    .filter((g) => !g.paid)
    .reduce((sum, g) => sum + g.total, 0);

  const fineColumns = [
    { key: "loan_id", label: "Loan", numeric: true },
    { key: "card_id", label: "Card ID" },
    { key: "borrower", label: "Borrower" },
    { key: "title", label: "Title" },
    { key: "due_date", label: "Due" },
    { key: "amount", label: "Fine", numeric: true, render: (r) => money(r.amount) },
    {
      key: "paid",
      label: "Status",
      render: (r) => (r.paid ? <Badge tone="good">paid</Badge> : <Badge tone="serious">unpaid</Badge>),
    },
  ];

  return (
    <>
      <h1 className="page-title">Fines & the ledger</h1>
      <p className="page-blurb">
        Late returns cost $0.25 a day. Look up a borrower to take a payment, or tend the whole
        ledger below.
      </p>

      <div className="panel">
        <div className="toggle-row">
          <div className="search-box" style={{ width: 300, padding: "7px 16px" }}>
            <span className="glass">💳</span>
            <input
              value={cardId}
              onChange={(e) => setCardId(e.target.value)}
              placeholder="Borrower card ID…"
            />
          </div>
          <label>
            <input
              type="checkbox"
              checked={includePaid}
              onChange={(e) => setIncludePaid(e.target.checked)}
            />{" "}
            include paid fines
          </label>
          <button className="btn quiet small" onClick={refreshFines} disabled={working}>
            ↻ Recalculate all fines
          </button>
        </div>

        {data?.error && <div className="inline-error">{data.error}</div>}

        {data?.borrower_name && (
          <>
            <h2>
              {data.borrower_name} <span className="count">· {data.card_id}</span>
            </h2>

            {data.user_fines.length > 0 ? (
              <>
                <SortableTable
                  columns={[
                    { key: "loan_id", label: "Loan", numeric: true },
                    { key: "title", label: "Title" },
                    { key: "due_date", label: "Was due" },
                    { key: "amount", label: "Fine", numeric: true, render: (r) => money(r.amount) },
                    {
                      key: "paid",
                      label: "Status",
                      render: (r) =>
                        r.paid ? <Badge tone="good">paid</Badge> : <Badge tone="serious">unpaid</Badge>,
                    },
                  ]}
                  rows={data.user_fines}
                  rowKey={(r) => r.loan_id}
                />
                <div className="toggle-row" style={{ marginTop: 14 }}>
                  <span>
                    Outstanding: <strong>{money(outstanding)}</strong>
                  </span>
                  <button
                    className="btn small"
                    onClick={payFines}
                    disabled={working || !outstanding}
                  >
                    Accept payment
                  </button>
                </div>
              </>
            ) : (
              <p className="empty-note">No fines on this card — a model patron.</p>
            )}

            {data.current_loans.length > 0 && (
              <>
                <h2 style={{ marginTop: 18 }}>Currently borrowing</h2>
                <SortableTable
                  columns={[
                    { key: "title", label: "Title" },
                    { key: "date_out", label: "Out" },
                    { key: "due_date", label: "Due" },
                    {
                      key: "status",
                      label: "Status",
                      sortValue: (r) => r.due_date,
                      render: (r) => <DueBadge dueDate={r.due_date} today={data.today} />,
                    },
                  ]}
                  rows={data.current_loans}
                  rowKey={(r) => r.loan_id}
                />
              </>
            )}
          </>
        )}
      </div>

      {data && (
        <div className="panel">
          <h2>
            All fines <span className="count">({data.all_fines.length})</span>
          </h2>
          {data.all_fines.length === 0 ? (
            <p className="empty-note">The ledger is clean.</p>
          ) : (
            <SortableTable
              columns={fineColumns}
              rows={data.all_fines}
              rowKey={(r) => r.loan_id}
              initialSort={{ key: "amount", dir: "desc" }}
            />
          )}
        </div>
      )}

      {data && (
        <div className="panel">
          <h2>
            Books out right now <span className="count">({data.checked_out.length})</span>
          </h2>
          <div className="table-scroll">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Loan</th>
                  <th>Borrower</th>
                  <th>Title</th>
                  <th>Out</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.checked_out.map((r) => (
                  <FragmentRow
                    key={r.loan_id}
                    row={r}
                    today={data.today}
                    editing={editing}
                    setEditing={setEditing}
                    onCheckIn={() => checkIn(r.loan_id)}
                    onSave={saveDates}
                    working={working}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

function FragmentRow({ row, today, editing, setEditing, onCheckIn, onSave, working }) {
  const isEditing = editing?.loan_id === row.loan_id;
  return (
    <>
      <tr>
        <td className="num">{row.loan_id}</td>
        <td>
          {row.borrower} <span style={{ color: "var(--ink-muted)" }}>· {row.card_id}</span>
        </td>
        <td>{row.title}</td>
        <td>{row.date_out}</td>
        <td>{row.due_date}</td>
        <td>
          <DueBadge dueDate={row.due_date} today={today} />
        </td>
        <td style={{ whiteSpace: "nowrap" }}>
          <button className="btn small" onClick={onCheckIn} disabled={working}>
            Check in
          </button>{" "}
          <button
            className="btn quiet small"
            onClick={() =>
              setEditing(
                isEditing
                  ? null
                  : {
                      loan_id: row.loan_id,
                      date_out: row.date_out,
                      due_date: row.due_date,
                      date_in: "",
                    }
              )
            }
          >
            {isEditing ? "Cancel" : "Backdate"}
          </button>
        </td>
      </tr>
      {isEditing && (
        <tr>
          <td colSpan={7} style={{ background: "var(--paper-deep)" }}>
            <div className="toggle-row" style={{ margin: "4px 0" }}>
              <label>
                out{" "}
                <input
                  type="date"
                  value={editing.date_out}
                  onChange={(e) => setEditing({ ...editing, date_out: e.target.value })}
                />
              </label>
              <label>
                due{" "}
                <input
                  type="date"
                  value={editing.due_date}
                  onChange={(e) => setEditing({ ...editing, due_date: e.target.value })}
                />
              </label>
              <label>
                returned{" "}
                <input
                  type="date"
                  value={editing.date_in}
                  onChange={(e) => setEditing({ ...editing, date_in: e.target.value })}
                />
              </label>
              <button className="btn small" onClick={onSave} disabled={working}>
                Save & recalculate fines
              </button>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
