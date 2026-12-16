import { test } from "node:test"
import assert from "node:assert/strict"
import { initials, parseOpenGroups, parseSidebarMode, roleLabel } from "./sidebar-state"
import { Role } from "./api/auth"

test("sidebar mode is auto unless a choice was saved", () => {
    assert.equal(parseSidebarMode(undefined), "auto")
    assert.equal(parseSidebarMode(""), "auto")
    assert.equal(parseSidebarMode("expanded"), "expanded")
    assert.equal(parseSidebarMode("collapsed"), "collapsed")
    assert.equal(parseSidebarMode("weird"), "auto")
})

test("open groups survive only as a list of strings", () => {
    assert.deepEqual(parseOpenGroups(undefined), [])
    assert.deepEqual(parseOpenGroups(encodeURIComponent('["Gaji","Supplier"]')), ["Gaji", "Supplier"])
    assert.deepEqual(parseOpenGroups('["Gaji","Supplier"]'), ["Gaji", "Supplier"])
    assert.deepEqual(parseOpenGroups("not json"), [])
    assert.deepEqual(parseOpenGroups('{"a":1}'), [])
    assert.deepEqual(parseOpenGroups('["Gaji",3]'), ["Gaji"])
})

test("initials and role labels for the account row", () => {
    assert.equal(initials("Budi Santoso Wijaya", "x@y.z"), "BS")
    assert.equal(initials("budi", "x@y.z"), "B")
    assert.equal(initials(undefined, "staff@example.com"), "S")
    assert.equal(initials(undefined, undefined), "?")
    assert.equal(roleLabel(Role.ADMIN), "Admin")
    assert.equal(roleLabel(Role.STAFF), "Staff")
    assert.equal(roleLabel(Role.RESELLER), "Reseller")
    assert.equal(roleLabel(Role.GUEST), "Tamu")
    assert.equal(roleLabel(undefined), "Tamu")
})
