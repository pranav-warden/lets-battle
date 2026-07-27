import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export function AppShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-5xl px-4 pb-24 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function TopBar({
  back,
  title,
  subtitle,
  action,
}: {
  back?: string;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex items-center gap-3 pt-2">
      {back ? (
        <Link
          href={back}
          aria-label="Go back"
          className="-ml-2 shrink-0 rounded-xl p-2 text-muted-ink transition-colors hover:bg-pitch-850 hover:text-chalk"
        >
          <ChevronLeft className="size-5" />
        </Link>
      ) : null}
      <div className="min-w-0 flex-1">
        {title ? (
          <h1 className="display truncate text-xl leading-tight sm:text-2xl">
            {title}
          </h1>
        ) : null}
        {subtitle ? (
          <p className="truncate text-sm text-muted-ink">{subtitle}</p>
        ) : null}
      </div>
      {action}
    </header>
  );
}

export function Wordmark() {
  return (
    <Link href="/" className="inline-flex items-baseline gap-2">
      <span className="display text-2xl leading-none">
        Let&rsquo;s
        <span className="text-volt-400">Battle</span>
      </span>
    </Link>
  );
}
