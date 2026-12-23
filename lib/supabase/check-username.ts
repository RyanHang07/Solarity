import { toMessage, type ActionResult } from "@/lib/errors"
import { enforce } from "@/lib/ratelimit"
import { createAdminClient } from "./server"

/**
 * Meters the attempt, then asks whether a username is free. Onboarding and the
 * settings rename both call this immediately before `complete_onboarding`.
 *
 * **Validate with `usernameProblem` first.** Picking a username is
 * guess-and-retry by nature, so a name refused locally must not cost allowance.
 *
 * **Message quality only.** The real guard is `users_username_lower_key`
 * raising 23505 in the RPC, which stays in the action: lint keeps every
 * `.rpc()` in `app/actions/`.
 */
export async function checkUsernameFree(
  userId: string,
  username: string,
): Promise<ActionResult> {
  // First, because the availability check is a real database round trip.
  try {
    await enforce("onboarding", userId)
  } catch (e) {
    return { ok: false, error: toMessage(e) }
  }

  // The admin client because RLS hides users outside your Circles, which would
  // make every name look free.
  const { data: taken } = await createAdminClient()
    .from("users")
    .select("id")
    .ilike("username", username)
    .neq("id", userId)
    .maybeSingle()

  if (taken) return { ok: false, error: "That username is taken." }
  return { ok: true, data: undefined }
}
