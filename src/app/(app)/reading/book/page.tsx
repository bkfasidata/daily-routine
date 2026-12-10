"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BookDetail } from "@/features/reading/components/book-detail";

function Inner() {
  const id = useSearchParams().get("id") ?? "";
  return <BookDetail id={id} />;
}

export default function Page() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
