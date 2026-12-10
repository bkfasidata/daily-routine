"use client";
import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Sprig } from "./botanical";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-muted", className)} />;
}

export function EmptyState({ icon, text, action, className }: { icon?: React.ReactNode; text: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-sage-soft/40 p-6 text-center text-sm text-muted-foreground", className)}>
      {icon ? <div className="text-muted-foreground/70 [&_svg]:size-7">{icon}</div> : <Sprig className="size-9 opacity-80" />}
      <p className="max-w-xs">{text}</p>
      {action}
    </div>
  );
}

export function ErrorState({ text, onRetry, retryLabel }: { text: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/5 p-6 text-center text-sm text-red-600 dark:text-red-400">
      <AlertTriangle className="size-6" />
      <p>{text}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {retryLabel ?? "Retry"}
        </Button>
      )}
    </div>
  );
}
