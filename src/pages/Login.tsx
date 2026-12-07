import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, Lock, Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { SEOHead } from "@/components/SEOHead";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/auth/AuthShell";

// Validate `next` is a same-origin relative path so we can't be tricked into
// redirecting to another site after login.
function safeNext(next: string | null): string | null {
  if (!next) return null;
  if (!next.startsWith("/") || next.startsWith("//")) return null;
  return next;
}

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get("next"));
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { signIn, user, isAdmin: authIsAdmin, isLoading: authLoading } = useAuth();
  const { toast } = useToast();

  // If a session is already active, don't get stuck on /login â€” send them on.
  // (Fixes cases where /login appears blank because the user is already signed
  // in, e.g. after the OAuth consent redirect roundtrip.)
  useEffect(() => {
    if (!authLoading && user) {
      if (authIsAdmin) {
        navigate("/admin", { replace: true });
      } else if (next) {
        navigate(next, { replace: true });
      } else {
        navigate("/", { replace: true });
      }
    }
  }, [authLoading, user, authIsAdmin, next, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const { error } = await signIn(email, password);
    if (error) {
      toast({ title: "Sign In Failed", description: error.message, variant: "destructive" });
      setIsLoading(false);
      return;
    }
    // The AuthContext will hydrate the role automatically.
    // However, since we want to redirect immediately after signIn returns,
    // we fetch the role one-off here to decide where to go.
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      toast({
        title: "Sign In Failed",
        description: "Your account session could not be verified. Please try again.",
        variant: "destructive",
      });
      setIsLoading(false);
      return;
    }

    let isAdmin = false;
    const { data: roles, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (roleError) {
      toast({
        title: "Sign In Failed",
        description: "Your account access could not be verified. Please try again.",
        variant: "destructive",
      });
      setIsLoading(false);
      return;
    }
    isAdmin = roles.some((roleRow) => roleRow.role === "admin");

    toast({ 
      title: isAdmin ? "Welcome Admin!" : "Welcome back!", 
      description: "Signed in successfully." 
    });

    if (isAdmin) {
      navigate("/admin", { replace: true });
    } else if (next) {
      navigate(next, { replace: true });
    } else {
      navigate("/", { replace: true });
    }
    setIsLoading(false);
  };

  return (
    <AuthShell mode="login">
      <style dangerouslySetInnerHTML={{ __html: `
        .auth-grid-row { display: grid; gap: 1rem; width: 100%; }
        @media (min-width: 768px) {
          .auth-grid-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}} />
      <SEOHead title="Sign In" description="Sign in to your desivae account to track orders and check out faster with saved addresses." />
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email Address</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="email" type="email" placeholder="you@example.com" className="pl-10 h-11 bg-[#F5F5F5] border-transparent"
                value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link to="/forgot-password" className="text-xs text-accent hover:underline">Forgot password?</Link>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="password" type={showPassword ? "text" : "password"} placeholder="Your password"
                className="pl-10 pr-10 h-11 bg-[#F5F5F5] border-transparent" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center space-y-6">
            <Button type="submit" className="w-full h-12 bg-accent text-base font-semibold text-accent-foreground hover:bg-accent-hover shadow-md transition-all active:scale-[0.98]" disabled={isLoading}>
              {isLoading ? "Signing In..." : "Login"}
            </Button>
            {/* Promo image is rendered once by AuthShell on mobile; show it here only on desktop. */}
            <img
              src="https://ik.imagekit.io/desivae/Status-scaled.jpg?updatedAt=1787405014112"
              alt="desivae divine offerings"
              loading="lazy"
              decoding="async"
              className="hidden md:block mt-6 w-full max-w-sm rounded-xl object-cover"
            />
          </div>
        </form>
      </motion.div>
    </AuthShell>
  );
}
