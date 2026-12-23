import { describe, expect, it } from "vitest"
import { usernameProblem } from "./username"

const FORMAT = "3–30 characters, letters, numbers and underscores only."

describe("usernameProblem", () => {
  it.each(["abc", "Ada_99", "a".repeat(30)])("accepts %s", (name) => {
    expect(usernameProblem(name)).toBeNull()
  })

  it.each(["", "ab", "a".repeat(31), "has space", "dash-ed", "émile", "abc\n"])(
    "refuses the format of %j",
    (name) => {
      expect(usernameProblem(name)).toBe(FORMAT)
    },
  )

  it("refuses profanity with copy that does not name the reason", () => {
    expect(usernameProblem("fuck_this")).toBe("Please choose a different username.")
  })
})
