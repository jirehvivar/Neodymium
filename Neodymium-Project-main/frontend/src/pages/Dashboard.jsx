import { useEffect, useState } from "react";
import { apiGet, money, compact } from "../api";
import StatTile from "../components/StatTile";
import SortableTable from "../components/SortableTable";
import { DueBadge } from "../components/Badge";

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    apiGet("/api/stats/").then(setStats).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="inline-error">{error}</div>;
  if (!stats) return <p className="loading-note">Opening the ledger…</p>;

  const columns = [
    { key: "title", label: "Title" },
    { key: "borrower", label: "Borrower" },
    { key: "card_id", label: "Card ID" },
    { key: "date_out", label: "Checked out" },
    { key: "due_date", label: "Due" },
    {
      key: "status",
      label: "Status",
      sortValue: (r) => r.due_date,
      render: (r) => <DueBadge dueDate={r.due_date} today={stats.today} />,
    },
  ];

  return (
    <>
      <h1 className="page-title">Front desk</h1>
      <p className="page-blurb">The library at a glance, as of {stats.today}.</p>

      <div className="stat-row">
        <StatTile
          label="Books in collection"
          value={compact(stats.total_books)}
          sub={`${compact(stats.total_borrowers)} registered borrowers`}
          tone="accent"
        />
        <StatTile label="Books on loan" value={compact(stats.active_loans)} tone="good" />
        <StatTile
          label="Overdue loans"
          value={compact(stats.overdue_loans)}
          sub={stats.overdue_loans > 0 ? "need attention" : "all on time"}
          tone={stats.overdue_loans > 0 ? "serious" : "good"}
        />
        <StatTile
          label="Unpaid fines"
          value={money(stats.unpaid_fines)}
          sub="at $0.25 per day"
          tone={stats.unpaid_fines > 0 ? "warning" : "good"}
        />
      </div>

      <div className="panel">
        <h2>
          On loan, soonest due first{" "}
          <span className="count">(showing {stats.due_soon.length})</span>
        </h2>
        {stats.due_soon.length === 0 ? (
          <p className="empty-note">Every book is on its shelf tonight.</p>
        ) : (
          <SortableTable
            columns={columns}
            rows={stats.due_soon}
            rowKey={(r) => r.loan_id}
            initialSort={{ key: "due_date", dir: "asc" }}
          />
        )}
      </div>
    </>
  );
}
