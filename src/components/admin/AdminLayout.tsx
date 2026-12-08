import { Suspense, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { AdminSidebar } from "./AdminSidebar";
import { AdminHeader } from "./AdminHeader";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useOrderNotificationSound } from "@/hooks/useOrderNotificationSound";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2 } from "lucide-react";

export function AdminLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, role, isLoading } = useAuth();
  const isAdmin = role === "admin";
  
  // Listen for new order notifications with sound
  useOrderNotificationSound();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-card flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) return <Navigate to="/admin/login" replace />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  return (
    <div className="min-h-screen bg-card overflow-hidden">
      {/* Desktop/Tablet Sidebar - visible on md and up */}
      <div className="hidden md:block">
        <AdminSidebar
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        />
      </div>

      {/* Mobile Sidebar - only on small screens */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" className="p-0 w-64">
          <AdminSidebar collapsed={false} onToggle={() => setMobileMenuOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* Main Content */}
      <div
        className={cn(
          "min-h-screen h-screen flex flex-col transition-all duration-300",
          "md:ml-52",
          sidebarCollapsed && "md:ml-[56px]"
        )}
      >
        <AdminHeader onMobileMenuToggle={() => setMobileMenuOpen(true)} />
        <main className="flex-1 min-h-0 overflow-y-auto bg-[#f8f8ff] p-3 lg:p-4">
          <Suspense fallback={<div role="status" aria-label="Loading page" className="h-full space-y-4"><div className="h-8 w-48 animate-pulse rounded bg-muted" /><div className="h-48 animate-pulse rounded bg-muted" /></div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
