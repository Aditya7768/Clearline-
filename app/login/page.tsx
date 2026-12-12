"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CandlestickChart } from "lucide-react";
import { Button, Card, FormField, inputBaseClass } from "@/components/ui";
import { useStore } from "@/lib/store";

export default function LoginPage() {
  const router = useRouter();
  const { signIn, loadDemoDataset } = useStore();
  const [email, setEmail] = useState("marcus@vancecapital.io");
  const [password, setPassword] = useState("clearline123");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await signIn(email, password);
    setLoading(false);
    if (!res.ok) {
      setError(res.error ?? "Login failed.");
      return;
    }
    router.push("/dashboard");
  }

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md flex flex-col gap-5">
        <div className="flex items-center justify-center gap-2.5">
          <div className="w-9 h-9 rounded bg-light-primary flex items-center justify-center text-light-on-primary">
            <CandlestickChart className="w-5 h-5" />
          </div>
          <span className="font-headline text-[22px] font-bold tracking-tight">
            Clearline
          </span>
        </div>

        <Card className="flex flex-col gap-4">
          <div>
            <h1 className="font-headline text-[20px] font-bold">Log in</h1>
            <p className="font-body text-[13px] text-light-on-surface-variant mt-0.5">
              Check your trading discipline and daily risk limits.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-negative-container text-on-negative-container text-[13px]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <FormField label="Email" htmlFor="login-email">
              <input
                id="login-email"
                type="email"
                className={inputBaseClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Password" htmlFor="login-pw">
              <input
                id="login-pw"
                type="password"
                className={inputBaseClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </FormField>
            <Button type="submit" variant="primary" disabled={loading}>
              {loading ? "Signing in..." : "Log in"}
            </Button>
          </form>

          <Button
            type="button"
            variant="secondary"
            onClick={async () => {
              await signIn("marcus@vancecapital.io", "clearline123");
              loadDemoDataset();
              router.push("/dashboard");
            }}
          >
            Continue with Google / Demo workspace
          </Button>

          <p className="text-center font-body text-[13px] text-light-on-surface-variant">
            New to Clearline?{" "}
            <Link
              href="/signup"
              className="font-semibold text-light-primary dark:text-dark-primary hover:underline"
            >
              Create an account
            </Link>
          </p>
        </Card>

        <p className="text-center font-body text-[12px] text-light-on-surface-variant">
          Clearline is for educational and informational discipline tracking only. Not financial advice.
        </p>
      </div>
    </div>
  );
}
