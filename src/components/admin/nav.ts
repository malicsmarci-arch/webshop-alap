import type { Permission } from "@/domain/auth/permissions";

export interface AdminNavItem {
  href: string;
  label: string;
  perm: Permission;
  icon: string; // lucide ikon neve (lásd sidebar.tsx ICONS)
}

export const ADMIN_NAV: Array<{ group: string; items: AdminNavItem[] }> = [
  { group: "Áttekintés", items: [{ href: "/admin", label: "Vezetői dashboard", perm: "dashboard:read", icon: "LayoutDashboard" }] },
  {
    group: "Kereskedelem",
    items: [
      { href: "/admin/rendelesek", label: "Rendelések", perm: "orders:read", icon: "ShoppingCart" },
      { href: "/admin/visszaru", label: "Visszáru és reklamáció", perm: "orders:read", icon: "Undo2" },
      { href: "/admin/ugyfelek", label: "Ügyfelek", perm: "customers:read", icon: "Users" },
      { href: "/admin/partnerek", label: "B2B partnerek", perm: "partners:read", icon: "Building2" },
      { href: "/admin/arlistak", label: "Partneri árlisták", perm: "pricing:write", icon: "Tags" },
    ],
  },
  {
    group: "Katalógus és készlet",
    items: [
      { href: "/admin/termekek", label: "Termékek", perm: "products:read", icon: "Package" },
      { href: "/admin/keszlet", label: "Készlet és mozgások", perm: "inventory:read", icon: "Warehouse" },
    ],
  },
  {
    group: "Marketing",
    items: [
      { href: "/admin/marketing", label: "Kuponok, SEO, konverzió", perm: "marketing:read", icon: "Megaphone" },
      { href: "/admin/tartalom", label: "Tartalomkezelés", perm: "marketing:read", icon: "BookOpen" },
    ],
  },
  {
    group: "Rendszer",
    items: [
      { href: "/admin/beallitasok", label: "Szállítás és beállítások", perm: "settings:write", icon: "Settings" },
      { href: "/admin/integraciok", label: "Integrációk", perm: "integrations:read", icon: "Plug" },
      { href: "/admin/felhasznalok", label: "Felhasználók és szerepek", perm: "users:manage", icon: "ShieldCheck" },
      { href: "/admin/naplo", label: "Auditnapló", perm: "audit:read", icon: "ScrollText" },
      { href: "/admin/postafiok", label: "Demó postafiók", perm: "outbox:read", icon: "Mail" },
    ],
  },
];
