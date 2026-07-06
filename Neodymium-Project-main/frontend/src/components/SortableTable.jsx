import { useMemo, useState } from "react";

/**
 * columns: [{ key, label, render?(row), sortValue?(row), numeric?, sortable? }]
 * rows:    array of objects
 */
export default function SortableTable({ columns, rows, rowKey, initialSort }) {
  const [sort, setSort] = useState(initialSort || null); // { key, dir }

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    const value = col.sortValue || ((row) => row[col.key]);
    return [...rows].sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av ?? "").localeCompare(String(bv ?? ""));
      return sort.dir === "asc" ? cmp : -cmp;
    });
  }, [rows, sort, columns]);

  function toggleSort(col) {
    if (col.sortable === false) return;
    setSort((s) =>
      s && s.key === col.key
        ? { key: col.key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key: col.key, dir: "asc" }
    );
  }

  return (
    <div className="table-scroll">
      <table className="ledger">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={`${col.sortable === false ? "" : "sortable"} ${col.numeric ? "num" : ""}`}
                onClick={() => toggleSort(col)}
              >
                {col.label}
                {sort && sort.key === col.key && (
                  <span className="sort-arrow"> {sort.dir === "asc" ? "▲" : "▼"}</span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((col) => (
                <td key={col.key} className={col.numeric ? "num" : ""}>
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
