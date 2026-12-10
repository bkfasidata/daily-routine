"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { WorkoutPage } from "@/features/gym/components/workout-page";

function Inner() {
  const id = useSearchParams().get("id") ?? "";
  return <WorkoutPage id={id} />;
}

export default function Page() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
