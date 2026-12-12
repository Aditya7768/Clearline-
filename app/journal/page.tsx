"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { BookOpen } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button, EmptyState } from "@/components/ui";
import { useStore } from "@/lib/store";

export default function JournalIndexPage() {
  const router = useRouter();
  const {
    hydrated,
    activeTrades,
    setAddTradeModalOpen,
    setAddTradeModalTab,
  } = useStore();

  useEffect(() => {
    if (hydrated && activeTrades.length > 0) {
      router.replace(`/trades/${activeTrades[0].id}`);
    }
  }, [hydrated, activeTrades, router]);

  return (
    <AppShell title="Journal">
      <EmptyState
        icon={<BookOpen className="w-6 h-6" />}
        title="No trades to journal yet"
        description="Log or import your first trade to open its journal entry, tag your setup and emotion, and review rule checks."
        action={
          <Button
            variant="primary"
            onClick={() => {
              setAddTradeModalTab("manual");
              setAddTradeModalOpen(true);
            }}
          >
            Add your first trade
          </Button>
        }
      />
    </AppShell>
  );
}
