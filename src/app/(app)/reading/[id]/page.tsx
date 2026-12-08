"use client";
import { useParams } from "next/navigation";
import { BookDetail } from "@/features/reading/components/book-detail";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <BookDetail id={id} />;
}
