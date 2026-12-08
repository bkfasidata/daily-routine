"use client";
import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-3xl border border-border bg-card p-5 text-card-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)]", className)} {...props} />;
}

/** Bento tile with a gentle entrance animation (disabled for reduced motion). */
export function BentoCard({
  className,
  children,
  delay = 0,
  title,
  icon,
  action,
}: {
  className?: string;
  children: React.ReactNode;
  delay?: number;
  title?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cn("flex min-w-0 flex-col rounded-3xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]", className)}
    >
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground [&_svg]:size-4">
            {icon}
            {title}
          </h2>
          {action}
        </header>
      )}
      {children}
    </motion.section>
  );
}
