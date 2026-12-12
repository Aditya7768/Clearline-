"use client";

import React from "react";
import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button, EmptyState } from "@/components/ui";

export default function ReviewsPage() {
  return (
    <AppShell title="Reviews">
      <EmptyState
        icon={<CalendarClock className="w-6 h-6" />}
        title="Your first weekly review will appear here after a week of trades."
        description="Weekly review generation will summarize your rule adherence, discipline cost, and setup patterns in an upcoming release."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/trades">
              <Button variant="primary">View your trades</Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="secondary">Back to dashboard</Button>
            </Link>
          </div>
        }
      />
    </AppShell>
  );
}
