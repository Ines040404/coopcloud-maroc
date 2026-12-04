// Adapté de Medo-ID/ecommerce-app, client/src/utils/cartStorage.js (MIT).
export function getCartFromLocalStorage(owner) {
  if (!owner) return [];
  try {
    const items =
      JSON.parse(localStorage.getItem(`tiziri.cart.v3:${owner}`)) || [];
    return Array.isArray(items)
      ? items.filter(
          (item) =>
            item.id && Number.isInteger(item.quantity) && item.quantity > 0,
        )
      : [];
  } catch {
    return [];
  }
}
export function saveCartToLocalStorage(owner, items) {
  if (owner)
    localStorage.setItem(`tiziri.cart.v3:${owner}`, JSON.stringify(items));
}
