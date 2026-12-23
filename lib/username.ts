import { containsProfanity } from "@/lib/profanity"

/** Mirrors users_username_format, so a refusal is a sentence and not a 23514. */
const USERNAME_RE = /^[A-Za-z0-9_]{3,30}$/

/** Why this username is refused, or `null` if it is acceptable. */
export function usernameProblem(username: string): string | null {
  if (!USERNAME_RE.test(username)) {
    return "3–30 characters, letters, numbers and underscores only."
  }
  if (containsProfanity(username)) return "Please choose a different username."
  return null
}
