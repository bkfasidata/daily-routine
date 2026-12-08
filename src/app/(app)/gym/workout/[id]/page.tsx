"use client";
import { useParams } from "next/navigation";
import { WorkoutPage } from "@/features/gym/components/workout-page";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <WorkoutPage id={id} />;
}
