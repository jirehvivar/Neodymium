import { NavLink, Route, Routes } from "react-router-dom";
import { DEMO_MODE } from "./api";
import { ToastProvider } from "./components/Toast";
import Dashboard from "./pages/Dashboard";
import Search from "./pages/Search";
import Checkout from "./pages/Checkout";
import Checkin from "./pages/Checkin";
import Borrowers from "./pages/Borrowers";
import Fines from "./pages/Fines";

export default function App() {
  return (
    <ToastProvider>
      <header className="site-header">
        <h1 className="site-title">
          <span className="flourish">✦</span>
          The Neodymium Library
          <span className="flourish">✦</span>
        </h1>
        <p className="site-subtitle">est. 2025 · open late, fines forgiven rarely</p>
        {DEMO_MODE && (
          <p className="demo-banner">
            Demo copy — fully interactive, changes reset on refresh.
          </p>
        )}
        <nav className="site-nav">
          <NavLink to="/" end>Front desk</NavLink>
          <NavLink to="/search">Browse</NavLink>
          <NavLink to="/checkout">Check out</NavLink>
          <NavLink to="/checkin">Check in</NavLink>
          <NavLink to="/borrowers">New card</NavLink>
          <NavLink to="/fines">Fines</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/search" element={<Search />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/checkin" element={<Checkin />} />
          <Route path="/borrowers" element={<Borrowers />} />
          <Route path="/fines" element={<Fines />} />
        </Routes>
      </main>
    </ToastProvider>
  );
}
