import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, Eye, EyeOff, CheckCircle, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { SEOHead } from "@/components/SEOHead";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [hasAccess, setHasAccess] = useState(false);
  const [checking, setChecking] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    // Check for recovery token in URL hash
    const hash = window.location.hash;
    if (hash.includes("type=recovery") || hash.includes("access_token")) {
      setHasAccess(true);
    }

    // Also listen for auth state change (Supabase handles token exchange)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setHasAccess(true);
      }
    });

    setChecking(false);
    return () => subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast({ title: "Passwords don't match", variant: "destructive" });
      return;
    }

    if (password.length < 8) {
      toast({ title: "Password too short", description: "Minimum 8 characters required.", variant: "destructive" });
      return;
    }

    setIsLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    const email = user?.email || "unknown";

    // Rate limit check for password change
    const { data: lockout, error: lockoutErr } = await supabase.rpc('check_rate_limit', {
      _key: email,
      _event_type: 'password_change',
      _max_attempts: 3,
      _window_minutes: 60,
      _lockout_minutes: 120
    });

    if (lockout && (lockout as any)[0]?.is_locked) {
      setIsLoading(false);
      toast({ 
        title: "Account Locked", 
        description: "Too many password change attempts. Try again in 2 hours.", 
        variant: "destructive" 
      });
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });
    setIsLoading(false);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {

      // Log password change
      const { data: { user } } = await supabase.auth.getUser();
      await (supabase.rpc as any)("log_security_event", {
        _event_type: "password_change",
        _status: "success",
        _email: user?.email || "Unknown",
        _actor_id: user?.id || null,
        _metadata: { method: "reset_password_page" }
      });

      setSuccess(true);
      setTimeout(() => navigate("/login"), 3000);
    }
  };

  if (checking) return null;

  if (success) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4 bg-background">
        <SEOHead title="Password Reset" description="Your desivae password has been updated successfully. You can now sign in and continue where you left off." noIndex />
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-sm w-full text-center">
          <div className="w-16 h-16 mx-auto rounded-full bg-success/10 flex items-center justify-center mb-6">
            <CheckCircle className="h-8 w-8 text-success" />
          </div>
          <h1 className="text-2xl font-display font-bold text-foreground mb-2">Password Updated!</h1>
          <p className="text-muted-foreground text-sm">Redirecting to login...</p>
        </motion.div>
      </div>
    );
  }

  if (!hasAccess) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4 bg-background">
        <SEOHead title="Reset Password" description="This desivae password-reset link is invalid or expired. Request a new one to set a fresh password for your account." noIndex />
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-sm w-full text-center">
          <div className="w-16 h-16 mx-auto rounded-full bg-warning/10 flex items-center justify-center mb-6">
            <AlertTriangle className="h-8 w-8 text-warning" />
          </div>
          <h1 className="text-2xl font-display font-bold text-foreground mb-2">Invalid or Expired Link</h1>
          <p className="text-muted-foreground text-sm mb-6">
            This password reset link is invalid or has expired. Please request a new one.
          </p>
          <Button onClick={() => navigate("/forgot-password")} className="bg-gradient-accent">
            Request New Link
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-4 bg-background">
      <SEOHead title="Set New Password" description="Choose a new password for your desivae account. Use at least 8 characters with letters and numbers for a stronger password." noIndex />
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-sm w-full">
        <h1 className="text-2xl font-display font-bold text-foreground mb-1">Set New Password</h1>
        <p className="text-muted-foreground text-sm mb-6">Enter your new password below.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-sm">New Password</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Min 8 characters"
                className="pl-10 pr-10 h-11"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmPassword" className="text-sm">Confirm Password</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Re-enter password"
                className="pl-10 h-11"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <Button type="submit" className="w-full bg-gradient-accent hover:opacity-90 h-11 text-sm font-semibold" disabled={isLoading}>
            {isLoading ? "Updating..." : "Update Password"}
          </Button>
        </form>
      </motion.div>
    </div>
  );
}
