import { createRelationalRepository } from "./sql-engine.js";
import { schema } from "./schema.js";
export const createRepository = (initial) =>
  createRelationalRepository(initial, schema);
