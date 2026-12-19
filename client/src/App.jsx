import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Button } from "./components/ui/Button";
import { UserAvatar } from "./components/ui/UserAvatar";
import { useAuth } from "./contexts/use-auth";

export default function App() {
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const [openDisclosure, setOpenDisclosure] = useState(null);
  const navigationButtonRef = useRef(null);
  const accountButtonRef = useRef(null);

  const navigationOpen = openDisclosure === "navigation";
  const accountOpen = openDisclosure === "account";
  const accountLabel = user?.name || user?.email || "You";

  useEffect(() => {
    if (!openDisclosure) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key !== "Escape") {
        return;
      }

      event.preventDefault();
      const buttonRef =
        openDisclosure === "navigation"
          ? navigationButtonRef
          : accountButtonRef;
      setOpenDisclosure(null);
      buttonRef.current?.focus();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [openDisclosure]);

  function closeDisclosure() {
    setOpenDisclosure(null);
  }

  async function handleLogout() {
    closeDisclosure();
    await logout();
    navigate("/login");
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <Link to="/" className="brand">
          <span aria-hidden="true" className="brand-mark">
            d
          </span>
          <span>devtrack</span>
        </Link>
        <Button
          aria-controls="app-navigation"
          aria-expanded={navigationOpen}
          aria-label={
            navigationOpen ? "Close navigation" : "Menu, open navigation"
          }
          className="app-nav-toggle"
          onClick={() =>
            setOpenDisclosure(navigationOpen ? null : "navigation")
          }
          ref={navigationButtonRef}
          size="small"
          variant="secondary"
        >
          {navigationOpen ? "Close" : "Menu"}
        </Button>
        <nav
          aria-label="Primary"
          className="app-nav"
          data-open={navigationOpen}
          id="app-navigation"
        >
          <NavLink className="nav-link" end onClick={closeDisclosure} to="/">
            Projects
          </NavLink>
        </nav>
        <div className="app-user">
          <Button
            aria-controls="app-account-panel"
            aria-expanded={accountOpen}
            className="app-account__trigger"
            onClick={() => setOpenDisclosure(accountOpen ? null : "account")}
            ref={accountButtonRef}
            aria-label={`${accountOpen ? "Close" : "Open"} account menu for ${accountLabel}`}
            variant="quiet"
            size="small"
          >
            <UserAvatar user={user} size="small" />
            <span className="app-account__name">{accountLabel}</span>
            <span aria-hidden="true" className="app-account__chevron">
              ▾
            </span>
          </Button>
          <div
            className="app-account__panel"
            hidden={!accountOpen}
            id="app-account-panel"
          >
            <p className="app-account__email">{user?.email}</p>
            <Link
              className="app-account__link"
              onClick={closeDisclosure}
              to="/profile"
            >
              Your profile
            </Link>
            <Button
              className="app-account__signout"
              onClick={handleLogout}
              variant="quiet"
              size="small"
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <Outlet />
    </main>
  );
}
