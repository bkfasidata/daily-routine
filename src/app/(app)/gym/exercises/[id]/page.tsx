"use client";
import { useParams } from "next/navigation";
import { ExerciseDetail } from "@/features/gym/components/exercises-page";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <ExerciseDetail id={decodeURIComponent(id)} />;
}
