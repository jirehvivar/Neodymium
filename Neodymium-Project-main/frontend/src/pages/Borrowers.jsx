import { useState } from "react";
import { apiPost } from "../api";
import { useToast } from "../components/Toast";

export default function Borrowers() {
  const [form, setForm] = useState({ name: "", ssn: "", address: "", phone: "" });
  const [newCardId, setNewCardId] = useState(null);
  const [working, setWorking] = useState(false);
  const toast = useToast();

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const ssnDigits = form.ssn.replace(/\D/g, "");
  const valid = form.name.trim() && form.address.trim() && ssnDigits.length === 9;

  async function submit(e) {
    e.preventDefault();
    setWorking(true);
    setNewCardId(null);
    try {
      const res = await apiPost("/api/borrowers/", { ...form, ssn: ssnDigits });
      const card = res.message.match(/ID\d+/)?.[0];
      setNewCardId(card || null);
      toast(res.message);
      setForm({ name: "", ssn: "", address: "", phone: "" });
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setWorking(false);
    }
  }

  return (
    <>
      <h1 className="page-title">Register a borrower</h1>
      <p className="page-blurb">One card per person — the SSN keeps memberships unique.</p>

      <div className="panel" style={{ maxWidth: 460 }}>
        <form onSubmit={submit}>
          <label className="field">
            Full name *
            <input value={form.name} onChange={set("name")} placeholder="e.g. Ada Lovelace" />
          </label>
          <label className="field">
            SSN (9 digits) *
            <input
              value={form.ssn}
              onChange={set("ssn")}
              placeholder="123-45-6789"
              inputMode="numeric"
            />
          </label>
          <label className="field">
            Address *
            <input value={form.address} onChange={set("address")} placeholder="1 Library Lane" />
          </label>
          <label className="field">
            Phone (optional)
            <input value={form.phone} onChange={set("phone")} placeholder="(555) 555-5555" />
          </label>
          <button className="btn" disabled={!valid || working}>
            {working ? "Pressing the card…" : "Issue library card"}
          </button>
        </form>

        {newCardId && <div className="card-id-display">🎉 {newCardId}</div>}
      </div>
    </>
  );
}
