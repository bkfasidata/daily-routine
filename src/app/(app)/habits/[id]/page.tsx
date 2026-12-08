"use client";
import { useParams } from "next/navigation";
import { HabitDetail } from "@/features/habits/components/habit-detail";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <HabitDetail id={id} />;
}
