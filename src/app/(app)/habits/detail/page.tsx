"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { HabitDetail } from "@/features/habits/components/habit-detail";

function Inner() {
  const id = useSearchParams().get("id") ?? "";
  return <HabitDetail id={id} />;
}

export default function Page() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
