"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { LessonPage } from "@/features/english/components/lesson-page";

function Inner() {
  const id = useSearchParams().get("id") ?? "";
  return <LessonPage key={id} id={id} />;
}

export default function Page() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
