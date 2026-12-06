// Les objets API sont reconstruits depuis des lignes SQL, aucun payload JSON.
export const table = (name, keys, ddl) => ({ name, keys, ddl });
export const num = (value) => Number(value);
export const cents = (value) => Math.round(Number(value) * 100);
export const optional = (field, value) =>
  value == null ? {} : { [field]: value };
