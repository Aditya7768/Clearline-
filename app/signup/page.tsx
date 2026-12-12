"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CandlestickChart } from "lucide-react";
import { Button, Card, FormField, inputBaseClass } from "@/components/ui";
import { useStore } from "@/lib/store";

export default function SignupPage() {
  const router = useRouter();
  const { signUp } = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await signUp({ name, email, password });
    setLoading(false);
    if (!res.ok) {
      setError(res.error ?? "Sign up failed.");
      return;
    }
    router.push("/onboarding");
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
            <h1 className="font-headline text-[20px] font-bold">
              Create your account
            </h1>
            <p className="font-body text-[13px] text-light-on-surface-variant mt-0.5">
              Set your rules once and track every trade against them.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-negative-container text-on-negative-container text-[13px]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <FormField label="Full name" htmlFor="su-name">
              <input
                id="su-name"
                className={inputBaseClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Email" htmlFor="su-email">
              <input
                id="su-email"
                type="email"
                className={inputBaseClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Password (min 6 chars)" htmlFor="su-pw">
              <input
                id="su-pw"
                type="password"
                minLength={6}
                className={inputBaseClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </FormField>
            <Button type="submit" variant="primary" disabled={loading}>
              {loading ? "Creating account..." : "Sign up & start setup"}
            </Button>
          </form>

          <p className="text-center font-body text-[13px] text-light-on-surface-variant">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-semibold text-light-primary dark:text-dark-primary hover:underline"
            >
              Log in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
