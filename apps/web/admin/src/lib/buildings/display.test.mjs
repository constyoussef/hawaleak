import assert from "node:assert/strict"
import { test } from "node:test"
import { buildingTitle, hasIdentity, landmarkLine, streetLine } from "./display.ts"

test("title: name in the locale, then the other language, then the address, then the landmark", () => {
  assert.equal(buildingTitle({ name: "Nile Tower", nameAr: "برج النيل" }, "ar", "—"), "برج النيل")
  assert.equal(buildingTitle({ name: "Nile Tower", nameAr: "برج النيل" }, "en", "—"), "Nile Tower")
  assert.equal(buildingTitle({ nameAr: "برج النيل" }, "en", "—"), "برج النيل")
  assert.equal(buildingTitle({ streetAr: "شارع الجمهورية", buildingNumber: "12" }, "ar", "—"), "شارع الجمهورية 12")
  assert.equal(buildingTitle({ landmarkAr: "جنب المسجد" }, "ar", "—"), "جنب المسجد")
  assert.equal(buildingTitle({}, "ar", "بدون اسم"), "بدون اسم")
})

test("street line and landmark follow the locale", () => {
  assert.equal(streetLine({ street: "Gomhoria St", streetAr: "شارع الجمهورية", buildingNumber: "5أ" }, "en"), "Gomhoria St 5أ")
  assert.equal(streetLine({ buildingNumber: "5" }, "ar"), "5")
  assert.equal(landmarkLine({ landmark: "Mosque" }, "ar"), "Mosque")
})

test("identity hint: a name, a street with its number, or a landmark", () => {
  assert.equal(hasIdentity({}), false)
  assert.equal(hasIdentity({ name: "  " }), false)
  assert.equal(hasIdentity({ nameAr: "برج" }), true)
  assert.equal(hasIdentity({ street: "x" }), false)
  assert.equal(hasIdentity({ buildingNumber: "5" }), false)
  assert.equal(hasIdentity({ streetAr: "ش", buildingNumber: "5" }), true)
  assert.equal(hasIdentity({ landmark: "x" }), true)
})
