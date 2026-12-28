import { ReactNode } from "react";
import { Header } from "@/components/layout/Header";

interface AuthLayoutProps {
  children: ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="h-screen flex flex-col bg-white overflow-hidden">
      <Header />
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2">
        {/* Left — form (centered) */}
        <div className="flex items-center justify-center px-4 sm:px-8 md:px-14 lg:px-20 py-6 overflow-y-auto">
          <div className="w-full max-w-md">{children}</div>
        </div>

        {/* Right — brand panel, shown from tablet and up */}
        <div className="hidden h-full items-center justify-center bg-gradient-hero md:flex" aria-hidden="true">
          <img src="/cdn/desivae-logo-clear.webp" alt="" className="w-56 brightness-0 invert lg:w-72" />
        </div>
      </div>
    </div>
  );
}