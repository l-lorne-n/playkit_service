import { describe, it } from "node:test"
import assert from "node:assert/strict"
import {
  SCOPES,
  BUNDLES,
  hasScope,
  requireScope,
  resolveScopes,
  expandBundle,
  isScope,
  isBundleAlias,
} from "../scopes"

describe("scope catalog shape", () => {
  it("SCOPES values are unique strings", () => {
    const values = Object.values(SCOPES)
    const set = new Set(values)
    assert.equal(set.size, values.length)
    for (const v of values) assert.equal(typeof v, "string")
  })

  it("every BUNDLES entry only references known SCOPES", () => {
    for (const [name, atoms] of Object.entries(BUNDLES)) {
      for (const atom of atoms) {
        assert.ok(isScope(atom), `bundle ${name} references unknown scope ${atom}`)
      }
    }
  })

  it("isScope / isBundleAlias type guards reject unknowns", () => {
    assert.ok(isScope("game:delete"))
    assert.ok(!isScope("not:a:scope"))
    assert.ok(isBundleAlias("developer:full"))
    assert.ok(!isBundleAlias("game:delete"))
  })

  it("expandBundle unfolds aliases and passes through canonical scopes", () => {
    assert.deepEqual(
      [...expandBundle("developer:full")].sort(),
      [...BUNDLES["developer:full"]].sort(),
    )
    assert.deepEqual(expandBundle("game:delete"), ["game:delete"])
    assert.deepEqual(expandBundle("garbage"), [])
  })
})

describe("resolveScopes: token-bearing callers", () => {
  it("token with developer:full expands to the bundle, ignores role inputs", () => {
    const set = resolveScopes({
      userId: null,
      orgRole: null,
      gameRole: "viewer", // should be ignored
      tokenScopes: ["developer:full"],
    })
    for (const s of BUNDLES["developer:full"]) assert.ok(set.has(s))
    assert.ok(!set.has(SCOPES.GAME_TRANSFER), "developer:full must not grant game:transfer")
    assert.ok(!set.has(SCOPES.WALLET_MANAGE))
  })

  it("token with player:play grants only player atoms", () => {
    const set = resolveScopes({
      userId: null,
      orgRole: null,
      tokenScopes: ["player:play"],
    })
    assert.ok(set.has(SCOPES.AI_CALL))
    assert.ok(set.has(SCOPES.PLAYER_PROFILE_READ))
    assert.ok(!set.has(SCOPES.GAME_EDIT))
  })

  it("token with a single canonical scope grants only that", () => {
    const set = resolveScopes({
      userId: null,
      orgRole: null,
      tokenScopes: ["logs:read"],
    })
    assert.deepEqual([...set], ["logs:read"])
  })

  it("empty token array grants nothing", () => {
    const set = resolveScopes({ userId: null, orgRole: null, tokenScopes: [] })
    assert.equal(set.size, 0)
  })
})

describe("resolveScopes: browser session callers", () => {
  it("org:admin expands to the admin scope set (incl game:transfer, wallet:manage)", () => {
    const set = resolveScopes({ userId: "u_1", orgRole: "org:admin" })
    assert.ok(set.has(SCOPES.GAME_DELETE))
    assert.ok(set.has(SCOPES.GAME_TRANSFER))
    assert.ok(set.has(SCOPES.WALLET_MANAGE))
    assert.ok(set.has(SCOPES.ORG_MANAGE))
  })

  it("personal workspace (null orgRole) is treated as admin", () => {
    const set = resolveScopes({ userId: "u_1", orgRole: null })
    assert.ok(set.has(SCOPES.GAME_DELETE))
    assert.ok(set.has(SCOPES.GAME_TRANSFER))
  })

  it("org:member with no gameRole has no scopes at all", () => {
    const set = resolveScopes({ userId: "u_1", orgRole: "org:member" })
    assert.equal(set.size, 0)
  })

  it("org:member + game_role 'owner' grants game-level ownership but NOT transfer", () => {
    const set = resolveScopes({
      userId: "u_1",
      orgRole: "org:member",
      gameRole: "owner",
    })
    assert.ok(set.has(SCOPES.GAME_DELETE))
    assert.ok(set.has(SCOPES.MEMBERS_MANAGE))
    assert.ok(!set.has(SCOPES.GAME_TRANSFER), "game:owner must NOT receive game:transfer")
    assert.ok(!set.has(SCOPES.WALLET_MANAGE))
  })

  it("editor can edit and create tokens but cannot delete game or manage members", () => {
    const set = resolveScopes({
      userId: "u_1",
      orgRole: "org:member",
      gameRole: "editor",
    })
    assert.ok(set.has(SCOPES.GAME_EDIT))
    assert.ok(set.has(SCOPES.TOKEN_CREATE))
    assert.ok(set.has(SCOPES.TOKEN_REVOKE_OWN))
    assert.ok(!set.has(SCOPES.GAME_DELETE))
    assert.ok(!set.has(SCOPES.MEMBERS_MANAGE))
    assert.ok(!set.has(SCOPES.TOKEN_REVOKE))
  })

  it("viewer is strictly read-only", () => {
    const set = resolveScopes({
      userId: "u_1",
      orgRole: "org:member",
      gameRole: "viewer",
    })
    assert.ok(set.has(SCOPES.GAME_READ))
    assert.ok(set.has(SCOPES.LOGS_READ))
    assert.ok(!set.has(SCOPES.GAME_EDIT))
    assert.ok(!set.has(SCOPES.TOKEN_CREATE))
  })
})

describe("hasScope: token:revoke_own conditional fallback", () => {
  it("editor can revoke their own token", () => {
    const ok = hasScope(
      { userId: "u_alice", orgRole: "org:member", gameRole: "editor" },
      SCOPES.TOKEN_REVOKE,
      { tokenCreatedBy: "u_alice" },
    )
    assert.ok(ok)
  })

  it("editor cannot revoke someone else's token", () => {
    const ok = hasScope(
      { userId: "u_alice", orgRole: "org:member", gameRole: "editor" },
      SCOPES.TOKEN_REVOKE,
      { tokenCreatedBy: "u_bob" },
    )
    assert.ok(!ok)
  })

  it("editor cannot revoke without resource context (no tokenCreatedBy)", () => {
    const ok = hasScope(
      { userId: "u_alice", orgRole: "org:member", gameRole: "editor" },
      SCOPES.TOKEN_REVOKE,
    )
    assert.ok(!ok)
  })

  it("owner can revoke any token (canonical token:revoke, not the _own fallback)", () => {
    const ok = hasScope(
      { userId: "u_alice", orgRole: "org:member", gameRole: "owner" },
      SCOPES.TOKEN_REVOKE,
      { tokenCreatedBy: "u_bob" },
    )
    assert.ok(ok)
  })
})

describe("requireScope: structured denial", () => {
  it("returns null when granted", () => {
    const r = requireScope({ userId: "u_1", orgRole: null }, SCOPES.GAME_DELETE)
    assert.equal(r, null)
  })

  it("returns FORBIDDEN denial with the scope name embedded", () => {
    const r = requireScope(
      { userId: "u_1", orgRole: "org:member" },
      SCOPES.GAME_TRANSFER,
    )
    assert.deepEqual(r, {
      ok: false,
      code: "FORBIDDEN",
      scope: "game:transfer",
      message: "Missing required scope: game:transfer",
    })
  })
})

describe("SDK contract invariants", () => {
  it("developer:full grants ai:call (SDK still works after refactor)", () => {
    const set = resolveScopes({
      userId: null,
      orgRole: null,
      tokenScopes: ["developer:full"],
    })
    assert.ok(set.has(SCOPES.AI_CALL))
  })

  it("developer:full bundle deliberately does NOT include workspace-level scopes", () => {
    const set = new Set<string>(BUNDLES["developer:full"])
    for (const blocked of [
      SCOPES.GAME_TRANSFER,
      SCOPES.WALLET_MANAGE,
      SCOPES.ORG_MANAGE,
    ] as string[]) {
      assert.ok(
        !set.has(blocked),
        `developer:full must not expose workspace-level scope ${blocked}`,
      )
    }
  })
})
