"use client";

import React, { useState } from "react";
import {
  Check,
  Download,
  Edit2,
  Link2,
  Plus,
  RefreshCw,
  Trash2,
  Unplug,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  FormField,
  Modal,
  Tabs,
  inputBaseClass,
} from "@/components/ui";
import { formatDateTimeInTz } from "@/lib/format";
import { useStore } from "@/lib/store";

export default function SettingsPage() {
  const {
    profile,
    updateProfile,
    activeTrades,
    tags,
    addTag,
    renameTag,
    deleteTag,
    brokerConnections,
    connectBroker,
    syncBrokerNow,
    disconnectBroker,
    deleteAccountAndReset,
    pushToast,
  } = useStore();

  const [tab, setTab] = useState<
    "profile" | "tags" | "connections" | "billing"
  >("profile");

  // Profile form state
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [currency, setCurrency] = useState(profile.currency);
  const [accountSize, setAccountSize] = useState(String(profile.accountSize));
  const [timezone, setTimezone] = useState(profile.timezone);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  // Tags state
  const [newSetup, setNewSetup] = useState("");
  const [newEmotion, setNewEmotion] = useState("");
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagName, setEditingTagName] = useState("");

  // Broker connect form
  const [platform, setPlatform] = useState<"MT4" | "MT5" | "cTrader">("MT5");
  const [accountLogin, setAccountLogin] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [connecting, setConnecting] = useState(false);

  const setupTags = tags.filter((t) => t.kind === "setup");
  const emotionTags = tags.filter((t) => t.kind === "emotion");

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const sizeNum = Number(accountSize);
    if (!Number.isFinite(sizeNum) || sizeNum <= 0) {
      pushToast({
        tone: "negative",
        title: "Invalid account size",
        message: "Account size must be greater than zero.",
      });
      return;
    }
    updateProfile({
      name: name.trim() || "Trader",
      email: email.trim(),
      currency,
      accountSize: sizeNum,
      timezone,
    });
    pushToast({
      tone: "positive",
      title: "Profile updated",
      message: "Risk percentages and rule previews updated.",
    });
  }

  function handleExportAllDataCsv() {
    const headers = [
      "ID",
      "Ticket",
      "Symbol",
      "Direction",
      "OpenTimeUTC",
      "CloseTimeUTC",
      "Entry",
      "Exit",
      "StopLoss",
      "Lots",
      "Fees",
      "PnL",
      "RiskPct",
      "RMultiple",
      "Setup",
      "Emotion",
      "FollowedPlan",
      "EntryMethod",
      "BrokeRules",
      "Notes",
    ];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = activeTrades.map((t) =>
      [
        t.id,
        t.ticket ?? "",
        t.symbol,
        t.direction,
        t.openTime,
        t.closeTime ?? "",
        t.entry,
        t.exit ?? "",
        t.stopLoss ?? "",
        t.lots,
        t.fees,
        t.pnl ?? "",
        t.riskPct ?? "",
        t.rMultiple ?? "",
        t.setupTag ?? "",
        t.emotionTag ?? "",
        t.followedPlan ?? "",
        t.entryMethod,
        t.brokeRules.map((b) => b.label).join("; "),
        t.notes,
      ]
        .map(esc)
        .join(",")
    );

    const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
      type: "text/csv",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "clearline_all_trades_export.csv";
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      tone: "positive",
      title: "Exported CSV",
      message: `${activeTrades.length} trades downloaded.`,
    });
  }

  async function handleConnectBroker(e: React.FormEvent) {
    e.preventDefault();
    if (!accountLogin.trim() || !apiToken.trim()) return;
    setConnecting(true);
    await connectBroker({
      platform,
      accountLogin,
      token: apiToken,
    });
    setAccountLogin("");
    setApiToken("");
    setConnecting(false);
  }

  return (
    <AppShell title="Settings">
      <Card className="pt-2 pb-0">
        <Tabs
          ariaLabel="Settings sections"
          activeKey={tab}
          onChange={(k) =>
            setTab(k as "profile" | "tags" | "connections" | "billing")
          }
          tabs={[
            { key: "profile", label: "Profile" },
            { key: "tags", label: "Tags" },
            { key: "connections", label: "Connections" },
            { key: "billing", label: "Billing" },
          ]}
        />
      </Card>

      {/* Tab 1: Profile & Data */}
      {tab === "profile" && (
        <div className="flex flex-col gap-4">
          <Card>
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
              <h2 className="font-headline text-[18px] font-semibold">
                Account profile
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Full name" htmlFor="prof-name">
                  <input
                    id="prof-name"
                    className={inputBaseClass}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </FormField>
                <FormField label="Email" htmlFor="prof-email">
                  <input
                    id="prof-email"
                    type="email"
                    className={inputBaseClass}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </FormField>
                <FormField label="Account currency" htmlFor="prof-cur">
                  <select
                    id="prof-cur"
                    className={inputBaseClass}
                    value={currency}
                    onChange={(e) =>
                      setCurrency(e.target.value as "USD" | "EUR" | "GBP")
                    }
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </FormField>
                <FormField label="Account size" htmlFor="prof-size">
                  <input
                    id="prof-size"
                    type="number"
                    className={`${inputBaseClass} font-mono tabular-nums`}
                    value={accountSize}
                    onChange={(e) => setAccountSize(e.target.value)}
                  />
                </FormField>
                <div className="sm:col-span-2">
                  <FormField label="Time zone" htmlFor="prof-tz">
                    <select
                      id="prof-tz"
                      className={inputBaseClass}
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                    >
                      <option value="America/Los_Angeles">
                        America/Los_Angeles (PST/PDT)
                      </option>
                      <option value="America/New_York">
                        America/New_York (EST/EDT)
                      </option>
                      <option value="Europe/London">
                        Europe/London (GMT/BST)
                      </option>
                      <option value="UTC">UTC</option>
                    </select>
                  </FormField>
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary">
                  Save profile
                </Button>
              </div>
            </form>
          </Card>

          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-title text-[15px] font-semibold">
                Data & account
              </h3>
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Download all imported trades and journal notes as CSV, or permanently delete your account and rows.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={handleExportAllDataCsv}
              >
                <Download className="w-4 h-4" />
                Export all data (CSV)
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => setDeleteModalOpen(true)}
              >
                Delete account
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 2: Tags (Setup & Emotion — add, rename, delete) */}
      {tab === "tags" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              title: "Setup tags",
              kind: "setup" as const,
              list: setupTags,
              inputVal: newSetup,
              setInputVal: setNewSetup,
              placeholder: "Add setup tag...",
            },
            {
              title: "Emotion tags",
              kind: "emotion" as const,
              list: emotionTags,
              inputVal: newEmotion,
              setInputVal: setNewEmotion,
              placeholder: "Add emotion tag...",
            },
          ].map((sec) => (
            <Card key={sec.kind} className="flex flex-col gap-3">
              <h2 className="font-headline text-[18px] font-semibold">
                {sec.title}
              </h2>
              <div className="flex gap-2">
                <input
                  className={inputBaseClass}
                  placeholder={sec.placeholder}
                  value={sec.inputVal}
                  onChange={(e) => sec.setInputVal(e.target.value)}
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (sec.inputVal.trim()) {
                      addTag(sec.kind, sec.inputVal);
                      sec.setInputVal("");
                    }
                  }}
                >
                  <Plus className="w-4 h-4" />
                  Add
                </Button>
              </div>
              <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {sec.list.map((tag) => (
                  <li
                    key={tag.id}
                    className="py-2 flex items-center justify-between gap-2"
                  >
                    {editingTagId === tag.id ? (
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          className={inputBaseClass}
                          value={editingTagName}
                          onChange={(e) => setEditingTagName(e.target.value)}
                        />
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            renameTag(tag.id, editingTagName);
                            setEditingTagId(null);
                          }}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <>
                        <span className="font-label text-[13px] font-semibold">
                          {tag.name}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Rename ${tag.name}`}
                            onClick={() => {
                              setEditingTagId(tag.id);
                              setEditingTagName(tag.name);
                            }}
                            className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${tag.name}`}
                            onClick={() => deleteTag(tag.id)}
                            className="p-1.5 rounded hover:bg-negative-container text-negative cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {/* Tab 3: Connections (Token-based broker auto-sync, never passwords) */}
      {tab === "connections" && (
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <div>
              <h2 className="font-headline text-[18px] font-semibold">
                Connect MT4 / MT5 / cTrader via bridge token
              </h2>
              <p className="font-body text-[13px] text-light-on-surface-variant mt-0.5">
                Connect through a licensed bridge such as MetaApi using an encrypted read-only access token. Broker passwords are never requested or stored.
              </p>
            </div>
            <form
              onSubmit={handleConnectBroker}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <FormField label="Platform" htmlFor="brk-plat">
                <select
                  id="brk-plat"
                  className={inputBaseClass}
                  value={platform}
                  onChange={(e) =>
                    setPlatform(e.target.value as "MT4" | "MT5" | "cTrader")
                  }
                >
                  <option value="MT5">MetaTrader 5</option>
                  <option value="MT4">MetaTrader 4</option>
                  <option value="cTrader">cTrader</option>
                </select>
              </FormField>
              <FormField label="Account login / ID" htmlFor="brk-login">
                <input
                  id="brk-login"
                  className={`${inputBaseClass} font-mono`}
                  placeholder="e.g. 50842910"
                  value={accountLogin}
                  onChange={(e) => setAccountLogin(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Bridge API token" htmlFor="brk-token">
                <input
                  id="brk-token"
                  type="password"
                  className={`${inputBaseClass} font-mono`}
                  placeholder="MetaApi token"
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  required
                />
              </FormField>
              <Button type="submit" variant="primary" disabled={connecting}>
                <Link2 className="w-4 h-4" />
                {connecting ? "Connecting..." : "Connect account"}
              </Button>
            </form>
          </Card>

          <Card className="flex flex-col gap-3">
            <h3 className="font-headline text-[16px] font-semibold">
              Broker connections
            </h3>
            {brokerConnections.length === 0 ? (
              <p className="text-[13px] text-light-on-surface-variant">
                No broker connections configured.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {brokerConnections.map((conn) => (
                  <div
                    key={conn.id}
                    className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-title text-[15px] font-semibold">
                          {conn.platform} · #{conn.accountLogin}
                        </span>
                        <Badge
                          tone={
                            conn.status === "connected"
                              ? "positive"
                              : conn.status === "syncing"
                              ? "warning"
                              : "neutral"
                          }
                        >
                          {conn.status}
                        </Badge>
                      </div>
                      <p className="font-mono text-[12px] text-light-on-surface-variant mt-1">
                        Last sync:{" "}
                        {conn.lastSyncAt
                          ? formatDateTimeInTz(
                              conn.lastSyncAt,
                              profile.timezone
                            )
                          : "Never synced"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={conn.status === "syncing"}
                        onClick={() => syncBrokerNow(conn.id)}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Sync now
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => disconnectBroker(conn.id)}
                      >
                        <Unplug className="w-3.5 h-3.5" />
                        Disconnect
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Tab 4: Billing (Placeholder per PRD 6.8) */}
      {tab === "billing" && (
        <Card className="flex flex-col gap-2">
          <h2 className="font-headline text-[18px] font-semibold">
            Billing & plan
          </h2>
          <p className="font-body text-[14px] text-light-on-surface-variant">
            Billing is coming soon. Everyone is currently on the single free plan with no trade limits.
          </p>
        </Card>
      )}

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Delete your account?"
        subtitle="This removes all your trades, rule versions, tags, and profile data."
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => setDeleteModalOpen(false)}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setDeleteModalOpen(false);
              deleteAccountAndReset();
            }}
          >
            Permanently delete
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
