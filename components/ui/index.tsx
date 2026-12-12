"use client";

import React from "react";

/* ---------------- Button (4 variants: primary, secondary, ghost, danger) ---------------- */
export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded font-label font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:focus-visible:outline-dark-primary disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap";

  const sizes = {
    sm: "px-3 py-1.5 text-[12px] leading-4 min-h-[34px]",
    md: "px-4 py-2 text-[14px] leading-5 min-h-[40px]",
    lg: "px-5 py-2.5 text-[14px] leading-5 min-h-[44px]",
  };

  const variants = {
    primary:
      "bg-light-primary text-light-on-primary hover:bg-light-primary-container dark:bg-dark-primary dark:text-dark-on-primary dark:hover:opacity-90",
    secondary:
      "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low dark:bg-dark-surface-container-low dark:text-dark-on-surface dark:border-dark-outline-variant dark:hover:bg-dark-surface-container-high",
    ghost:
      "bg-transparent text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface",
    danger:
      "bg-negative-container text-on-negative-container hover:opacity-90 border border-negative/20",
  };

  return (
    <button
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------------- Card ---------------- */
export function Card({
  children,
  className = "",
  noPadding = false,
}: {
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}) {
  return (
    <section
      className={`bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl ${
        noPadding ? "" : "p-5"
      } ${className}`}
    >
      {children}
    </section>
  );
}

/* ---------------- StatCard ---------------- */
export function StatCard({
  label,
  value,
  subValue,
  delta,
  deltaPositive,
  icon,
  valueTone = "default",
}: {
  label: string;
  value: string;
  subValue: string;
  delta?: string | null;
  deltaPositive?: boolean;
  icon?: React.ReactNode;
  valueTone?: "default" | "positive" | "negative";
}) {
  const toneClass =
    valueTone === "positive"
      ? "text-positive dark:text-emerald-400"
      : valueTone === "negative"
      ? "text-negative dark:text-red-400"
      : "text-light-on-surface dark:text-dark-on-surface";

  return (
    <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col justify-between gap-2">
      <header className="flex items-center justify-between gap-2">
        <h3 className="font-label text-[12px] font-semibold tracking-[0.2px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {label}
        </h3>
        {icon}
      </header>
      <div className="flex items-baseline gap-2 flex-wrap">
        <span
          className={`font-headline text-[24px] leading-8 font-bold tracking-[-0.25px] tabular-nums ${toneClass}`}
        >
          {value}
        </span>
        {delta && (
          <span
            className={`font-label text-[12px] font-semibold tabular-nums ${
              deltaPositive
                ? "text-positive dark:text-emerald-400"
                : "text-negative dark:text-red-400"
            }`}
          >
            {delta}
          </span>
        )}
      </div>
      <p className="font-body text-[13px] leading-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
        {subValue}
      </p>
    </article>
  );
}

/* ---------------- Badge ---------------- */
export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: "positive" | "warning" | "negative" | "neutral" | "accent";
  className?: string;
}) {
  const tones = {
    positive:
      "bg-positive-container text-on-positive-container dark:bg-emerald-950/60 dark:text-emerald-300",
    warning:
      "bg-warning-container text-on-warning-container dark:bg-amber-950/60 dark:text-amber-300",
    negative:
      "bg-negative-container text-on-negative-container dark:bg-red-950/60 dark:text-red-300",
    neutral:
      "bg-light-surface-container text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant",
    accent:
      "bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-[12px] font-semibold leading-4 ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/* ---------------- Form Inputs ---------------- */
export const inputBaseClass =
  "w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 font-body text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary";

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="font-label text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="font-body text-[12px] text-negative dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/* ---------------- Tabs ---------------- */
export function Tabs({
  tabs,
  activeKey,
  onChange,
  ariaLabel = "Sections",
}: {
  tabs: Array<{ key: string; label: string; count?: number }>;
  activeKey: string;
  onChange: (key: string) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-1 border-b border-light-outline-variant dark:border-dark-outline-variant overflow-x-auto"
    >
      {tabs.map((tab) => {
        const active = tab.key === activeKey;
        return (
          <button
            key={tab.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.key)}
            className={`px-4 py-2.5 border-b-2 whitespace-nowrap font-label text-[14px] font-semibold transition-colors cursor-pointer ${
              active
                ? "border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary"
                : "border-transparent text-light-on-surface-variant hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface"
            }`}
          >
            {tab.label}
            {typeof tab.count === "number" ? ` (${tab.count})` : ""}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Modal & SlideOver ---------------- */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-2xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidth} bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl shadow-xl overflow-hidden my-auto`}
      >
        <div className="px-5 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-start justify-between gap-4">
          <div>
            <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              {title}
            </h2>
            {subtitle && (
              <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container-low dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="p-5 max-h-[82vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function SlideOver({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 w-full max-w-xl h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-l border-light-outline-variant dark:border-dark-outline-variant shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-start justify-between gap-4">
          <div>
            <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              {title}
            </h2>
            {subtitle && (
              <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="p-1.5 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container-low dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </aside>
    </div>
  );
}

/* ---------------- ChartWrapper ---------------- */
export function ChartWrapper({
  title,
  subtitle,
  rightControls,
  summaryText,
  children,
}: {
  title: string;
  subtitle?: string;
  rightControls?: React.ReactNode;
  summaryText?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-4 h-full">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {title}
          </h2>
          {subtitle && (
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {subtitle}
            </p>
          )}
        </div>
        {rightControls}
      </header>
      <div className="w-full min-h-[220px]">{children}</div>
      {summaryText && (
        <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant border-t border-light-outline-variant dark:border-dark-outline-variant pt-2.5">
          {summaryText}
        </p>
      )}
    </Card>
  );
}

/* ---------------- EmptyState ---------------- */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="py-12 px-6 text-center flex flex-col items-center justify-center gap-3">
      {icon && (
        <div className="w-12 h-12 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-center text-light-primary dark:text-dark-primary">
          {icon}
        </div>
      )}
      <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
        {title}
      </h2>
      <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
        {description}
      </p>
      {action && <div className="pt-2">{action}</div>}
    </Card>
  );
}

/* ---------------- Toast ---------------- */
export interface ToastItem {
  id: string;
  tone: "positive" | "warning" | "negative" | "info";
  title: string;
  message?: string;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
    >
      {toasts.map((t) => {
        const colors =
          t.tone === "positive"
            ? "bg-positive-container text-on-positive-container border-positive/30"
            : t.tone === "warning"
            ? "bg-warning-container text-on-warning-container border-warning/30"
            : t.tone === "negative"
            ? "bg-negative-container text-on-negative-container border-negative/30"
            : "bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant";
        return (
          <div
            key={t.id}
            className={`rounded-xl border px-4 py-3 shadow-lg flex items-start justify-between gap-3 ${colors}`}
          >
            <div className="min-w-0">
              <p className="font-label text-[13px] font-semibold">{t.title}</p>
              {t.message && (
                <p className="font-body text-[12px] opacity-90 mt-0.5">
                  {t.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-[12px] font-bold opacity-75 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Loading Skeleton ---------------- */
export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high"
        />
      ))}
    </div>
  );
}

/* ---------------- DataTable wrapper ---------------- */
export function DataTable({
  headers,
  children,
}: {
  headers: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
            {headers}
          </tr>
        </thead>
        <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {children}
        </tbody>
      </table>
    </div>
  );
}
