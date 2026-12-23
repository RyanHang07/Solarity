import { BY_HINT, type ActionResult } from "@/lib/errors"
import { createClient } from "./server"

/**
 * The signed-in user and their client, or the refusal a server action returns.
 *
 *   const session = await requireUser()
 *   if (!session.ok) return session
 *   const { supabase, user } = session.data
 *
 * **A result rather than a throw**, because actions never throw: see
 * `ActionResult`. The failure is already in that shape, so it is returned as is.
 *
 * Not for actions that treat signed-out differently, such as `joinCircle`.
 */
export async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: BY_HINT.NOT_AUTHENTICATED } satisfies ActionResult
  }
  return { ok: true as const, data: { supabase, user } }
}
