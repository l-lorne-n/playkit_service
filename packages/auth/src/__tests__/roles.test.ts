import { describe, it } from "node:test"
import assert from "node:assert/strict"
import {
  AUTHORIZATION_ROLE_HIERARCHY,
  ROLE_HIERARCHY,
  getAuthorizationRoleLevel,
  platformRoleAllowed,
  platformRoleAtLeast,
} from "../types"

describe("player/developer identity merge", () => {
  it("treats player and developer as the same authorization identity", () => {
    assert.equal(platformRoleAllowed("player", ["developer"]), true)
    assert.equal(platformRoleAllowed("developer", ["player"]), true)
    assert.equal(
      AUTHORIZATION_ROLE_HIERARCHY.player,
      AUTHORIZATION_ROLE_HIERARCHY.developer,
    )
    assert.equal(
      getAuthorizationRoleLevel("player"),
      getAuthorizationRoleLevel("developer"),
    )
  })

  it("allows player through a developer minimum gate", () => {
    assert.equal(platformRoleAtLeast("player", "developer"), true)
    assert.equal(platformRoleAtLeast("player", "maintainer"), false)
  })

  it("does not widen administrator or staff gates", () => {
    assert.equal(platformRoleAllowed("player", ["administrator"]), false)
    assert.equal(platformRoleAllowed("developer", ["super_admin"]), false)
    assert.equal(platformRoleAtLeast("developer", "administrator"), false)
  })

  it("preserves the historical role ordering for admin role management", () => {
    assert.ok(ROLE_HIERARCHY.player < ROLE_HIERARCHY.developer)
  })
})
