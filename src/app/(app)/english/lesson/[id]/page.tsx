"use client";
import { useParams } from "next/navigation";
import { LessonPage } from "@/features/english/components/lesson-page";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <LessonPage key={id} id={id} />;
}
