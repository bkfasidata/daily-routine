"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ExerciseDetail } from "@/features/gym/components/exercises-page";

function Inner() {
  const id = useSearchParams().get("id") ?? "";
  return <ExerciseDetail id={id} />;
}

export default function Page() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
