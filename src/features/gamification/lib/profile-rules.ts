import { getDB } from "@/lib/db/db";
import { getCurrentUser } from "@/lib/db/repo";
import { resolveRules } from "./rules";

export async function getXpRules() {
  const profile = await getDB().profiles.where("user_id").equals(getCurrentUser()).first();
  return resolveRules(profile?.xp_overrides);
}
