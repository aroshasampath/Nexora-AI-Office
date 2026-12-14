"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase";

function getRoomBg(pathname: string): string {
  if (["/conversations", "/meetings", "/tasks", "/workflows"].includes(pathname)) return 'url("/bg-boardroom.jpg")';
  if (["/clients", "/approvals", "/audit"].includes(pathname)) return 'url("/bg-cyber.jpg")';
  if (["/opportunities", "/ventures", "/crm"].includes(pathname)) return 'url("/bg-ventures.jpg")';
  if (["/finance", "/reports", "/usage"].includes(pathname)) return 'url("/bg-finance.jpg")';
  if (pathname === "/memory") return 'url("/bg-memory.jpg")';
  return 'url("/office-bg.jpg")';
}

const NAV_GROUPS = [
  {
    label: "Daily Office",
    items: [
      { href: "/", label: "Overview" },
      { href: "/live", label: "Live Office" },
      { href: "/conversations", label: "Conversations" },
      { href: "/tasks", label: "Tasks" },
    ],
  },
  {
    label: "Organization",
    items: [
      { href: "/departments", label: "Departments" },
      { href: "/employees", label: "Employees" },
      { href: "/meetings", label: "Meetings" },
    ],
  },
  {
    label: "Business & Clients",
    items: [
      { href: "/opportunities", label: "Opportunities" },
      { href: "/ventures", label: "Business Ventures" },
      { href: "/crm", label: "CRM" },
      { href: "/clients", label: "Clients & Security" },
      { href: "/finance", label: "Finance" },
    ],
  },
  {
    label: "Governance",
    items: [
      { href: "/approvals", label: "Approvals" },
      { href: "/workflows", label: "Workflows" },
      { href: "/memory", label: "Memory Center" },
      { href: "/reports", label: "Reports" },
      { href: "/usage", label: "AI Usage" },
      { href: "/audit", label: "Audit Logs" },
      { href: "/settings", label: "Settings" },
    ],
  },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [light, setLight] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.documentElement.style.setProperty("--page-bg", getRoomBg(pathname));
  }, [pathname]);

  const toggleTheme = () => {
    const next = !light;
    setLight(next);
    document.documentElement.setAttribute("data-theme", next ? "light" : "dark");
  };

  const signOut = async () => {
    await getSupabaseBrowser().auth.signOut();
    router.push("/login");
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">NEXORA AI OFFICE</div>
        <nav className="nav" aria-label="Primary">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="nav-section">
              <div className="nav-group">{group.label}</div>
              {group.items.map((item) => (
                <Link key={item.href} href={item.href} className={pathname === item.href ? "active" : ""}>
                  {item.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div style={{ marginTop: "auto", paddingTop: 12, position: "relative" }}>
          {menuOpen && (
            <div
              className="card"
              style={{
                position: "absolute",
                bottom: 48,
                left: 0,
                width: 190,
                padding: 8,
                display: "grid",
                gap: 6,
                zIndex: 20,
              }}
            >
              <button type="button" className="btn" onClick={() => { toggleTheme(); setMenuOpen(false); }}>
                {light ? "Dark Theme" : "Light Theme"}
              </button>
              <Link href="/settings" className="btn" style={{ textAlign: "center" }} onClick={() => setMenuOpen(false)}>
                Office Settings
              </Link>
              <button type="button" className="btn danger" onClick={signOut}>
                Sign Out
              </button>
            </div>
          )}
          <button
            type="button"
            aria-label="Menu"
            onClick={() => setMenuOpen((o) => !o)}
            style={{
              width: 38,
              height: 38,
              borderRadius: "999px",
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              color: "var(--text)",
              display: "grid",
              placeItems: "center",
              fontWeight: 700,
              fontSize: 15,
              cursor: "pointer",
            }}
          >
            N
          </button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
