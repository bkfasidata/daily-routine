"use client";
import { useParams } from "next/navigation";
import { MediaDetail } from "@/features/english/components/media-detail";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <MediaDetail key={id} id={id} />;
}
