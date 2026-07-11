"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Globe,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Radar,
  Route as RouteIcon,
  UserRound,
  Waypoints,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Toaster } from "@/components/ui/sonner";
import { ThemeToggle } from "@/components/theme-toggle";
import { authQueryKey, useAuth } from "@/hooks/useAuth";
import { logout } from "@/lib/api";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/hosted-zones", label: "Hosted zones", icon: Globe },
  { href: "/traffic-policies", label: "Traffic policies", icon: Waypoints },
  { href: "/health-checks", label: "Health checks", icon: HeartPulse },
  { href: "/resolver", label: "Resolver", icon: Radar },
  { href: "/profiles", label: "Profiles", icon: UserRound },
];

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, router]);

  async function handleLogout() {
    await logout();
    queryClient.setQueryData(authQueryKey, null);
    router.replace("/login");
  }

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f2f3f3] text-sm text-neutral-500 dark:bg-neutral-950 dark:text-neutral-400">
        Loading...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Toaster position="top-right" />
      <header className="flex h-12 shrink-0 items-center justify-between bg-[#232f3e] px-4 text-white">
        <div className="flex items-center gap-2 text-sm">
          <RouteIcon className="size-4" />
          <span className="font-medium">Route 53</span>
          {/* breadcrumb placeholder — populated in Phase 4/5 */}
        </div>

        <div className="flex items-center gap-1">
          <ThemeToggle />

          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-neutral-200 outline-none hover:bg-white/10">
              <UserRound className="size-4" />
              {user?.email}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout}>
                  <LogOut className="size-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="w-60 shrink-0 border-r border-neutral-200 bg-white py-4 dark:border-[#1a2530] dark:bg-[#232f3e]">
          <nav className="flex flex-col gap-0.5 px-2">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2.5 rounded-r-md border-l-2 px-2.5 py-2 text-sm font-medium transition-colors",
                    active
                      ? "border-[#ff9900] bg-neutral-100 text-[#232f3e] dark:bg-white/10 dark:text-white"
                      : "border-transparent text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-white/5 dark:hover:text-white"
                  )}
                >
                  <item.icon className="size-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 bg-[#f2f3f3] p-6 dark:bg-neutral-950">{children}</main>
      </div>
    </div>
  );
}
