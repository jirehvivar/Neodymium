export default function StatTile({ label, value, sub, tone = "accent" }) {
  return (
    <div className={`stat-tile tone-${tone}`}>
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      {sub && <p className="stat-sub">{sub}</p>}
    </div>
  );
}
