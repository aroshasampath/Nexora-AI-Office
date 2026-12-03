"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/live", label: "Live Office" },
  { href: "/departments", label: "Departments" },
  { href: "/employees", label: "Employees" },
  { href: "/conversations", label: "Conversations" },
  { href: "/meetings", label: "Meetings" },
  { href: "/tasks", label: "Tasks" },
  { href: "/workflows", label: "Workflows" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/ventures", label: "Business Ventures" },
  { href: "/crm", label: "CRM" },
  { href: "/clients", label: "Clients & Security" },
  { href: "/finance", label: "Finance" },
  { href: "/reports", label: "Reports" },
  { href: "/approvals", label: "Approvals" },
  { href: "/memory", label: "Memory Center" },
  { href: "/usage", label: "AI Usage" },
  { href: "/audit", label: "Audit Logs" },
  { href: "/settings", label: "Settings" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [light, setLight] = useState(false);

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
          {NAV_ITEMS.map((item) => (
            <Link key={item.href} href={item.href} className={pathname === item.href ? "active" : ""}>
              {item.label}
            </Link>
          ))}
        </nav>
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
          <button type="button" className="btn" onClick={toggleTheme}>
            {light ? "Dark Theme" : "Light Theme"}
          </button>
          <button type="button" className="btn" onClick={signOut}>
            Sign Out
          </button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}

