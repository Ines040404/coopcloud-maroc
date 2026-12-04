import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  getCartFromLocalStorage,
  saveCartToLocalStorage,
} from "../front/src/utils/cartStorage.js";
import { normalizeSession } from "../front/src/utils/sessionIdentity.js";
import {
  demoCards,
  demoPaymentFields,
  validateDemoPayment,
} from "../front/src/utils/demoPayment.js";

let storage;
beforeEach(() => {
  storage = new Map();
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
});
const product = { id: "huile-argan", quantity: 2, prix: 120 };

test("paniers indépendants conservés en changeant de client", () => {
  saveCartToLocalStorage("tenant:client1", [product]);
  assert.deepEqual(getCartFromLocalStorage("tenant:client2"), []);
  saveCartToLocalStorage("tenant:client2", [{ ...product, quantity: 5 }]);
  assert.equal(getCartFromLocalStorage("tenant:client1")[0].quantity, 2);
  assert.equal(getCartFromLocalStorage("tenant:client2")[0].quantity, 5);
  saveCartToLocalStorage("tenant:client2", []);
  assert.equal(getCartFromLocalStorage("tenant:client1")[0].quantity, 2);
});
test("visiteur et gestionnaire sans panier et ancienne clé commune isolée", () => {
  storage.set("tiziri.cart.v2", JSON.stringify([product]));
  assert.deepEqual(getCartFromLocalStorage("tenant:client1"), []);
  assert.deepEqual(getCartFromLocalStorage(null), []);
  saveCartToLocalStorage(null, [product]);
  assert.equal(storage.size, 1);
});
test("un panier invalide revient à une liste vide", () => {
  storage.set("tiziri.cart.v3:client1", "JSON cassé");
  assert.deepEqual(getCartFromLocalStorage("client1"), []);
});
function sessionFor(oid, extra = {}) {
  const claims = {
    oid,
    tid: "tenant",
    roles: ["client"],
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...extra,
  };
  return {
    nom: "Même nom affiché",
    token: `header.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.signature`,
  };
}
test("rangement par identifiant du compte et tenant, y compris anciennes sessions", () => {
  const first = normalizeSession(sessionFor("client1"));
  const second = normalizeSession(sessionFor("client2"));
  assert.notEqual(first.id, second.id);
  assert.equal(first.role, "client");
  assert.notEqual(
    first.id,
    normalizeSession(sessionFor("client1", { tid: "autre-tenant" })).id,
  );
  assert.equal(
    normalizeSession(sessionFor("client1", { roles: ["gestionnaire"] })).role,
    "gestionnaire",
  );
  assert.equal(normalizeSession(sessionFor("client1", { exp: 1 })), null);
  assert.equal(normalizeSession(sessionFor("client1", { exp: null })), null);
});
test("formulaire fictif valide pour les deux scénarios et résultats indépendants", () => {
  for (const mode of Object.keys(demoCards)) {
    const fields = demoPaymentFields(mode);
    assert.equal(validateDemoPayment(fields, mode), "");
    assert.notEqual(
      validateDemoPayment({ ...fields, titulaire: "" }, mode),
      "",
    );
    assert.notEqual(
      validateDemoPayment({ ...fields, numero: "1111111111111111" }, mode),
      "",
    );
    assert.notEqual(
      validateDemoPayment({ ...fields, cryptogramme: "999" }, mode),
      "",
    );
    assert.notEqual(
      validateDemoPayment({ ...fields, expiration: "12/20" }, mode),
      "",
    );
  }
});
