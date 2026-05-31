/**
 * Public entry point for the code-defined model catalog.
 *
 * Consumers should ONLY import from this file (or
 * `@playkit/db/model-catalog`); the internal layout under
 * `packages/db/src/model-catalog/` is private and may change.
 */

// ----- Identity & namespace --------------------------------------------------
export {
  CATALOG_NAMESPACE_UUID,
  codeToUuid,
  modelNameToUuid,
  makeBindingCode,
} from "./namespace"

// ----- Authoring factories + literal types -----------------------------------
export { defineProvider, defineModel } from "./define"
export type {
  CatalogBinding,
  CatalogCapability,
  CatalogDisplay,
  CatalogFailover,
  CatalogModel,
  CatalogPricing,
  ModelType,
  ProviderDefinition,
  SdkType,
  VariantKind,
} from "./define"

// ----- Registry --------------------------------------------------------------
export {
  ALL_MODELS,
  ALL_PROVIDERS,
  buildRegistry,
  getBindingByAnchorUuid,
  getBindingByCode,
  getBindingsByModel,
  getModelByName,
  getProviderById,
  listAllModels,
  listAllProviders,
  listAllResolvedBindings,
} from "./registry"
export type { RegistryIndex, ResolvedBinding } from "./registry"

// ----- Projection ------------------------------------------------------------
export { projectBinding, projectModel } from "./projection"

// ----- Overrides -------------------------------------------------------------
export {
  applyBindingOverride,
  applyModelOverride,
  applyOverrides,
  clearBindingOverride,
  clearModelOverride,
  readBindingOverride,
  readBindingOverridesBulk,
  readModelOverride,
  readModelOverridesBulk,
  writeBindingOverride,
  writeModelOverride,
} from "./overrides"
export type {
  BindingOverride,
  BindingOverrideWritePatch,
  EffectiveCatalog,
  ModelOverride,
  ModelOverrideWritePatch,
} from "./overrides"

// ----- Display ---------------------------------------------------------------
export { readAllDisplay, lookupDisplay } from "./display"
export type { DisplayRow, DisplayScope } from "./display"

// ----- Reconcile -------------------------------------------------------------
export {
  reconcileAnchors,
  reconcileAnchorsAtStartup,
  findOrphanAnchorIds,
} from "./reconcile"
export type { ReconcileResult } from "./reconcile"

// ----- Hash (parity testing) -------------------------------------------------
export { hashBinding, hashDbTemplate } from "./hash"

// ----- Variant (forward-compat stub) -----------------------------------------
export { resolveVariant } from "./variant"
export type { ResolvedVariant } from "./variant"

// ----- Permanent code-defined reroutes + SDK virtual aliases -----------------
export { BUILTIN_REROUTES } from "./builtin-reroutes"
export { DEFAULT_MODELS, DEFAULT_MODEL_DESCRIPTIONS } from "./default-models"
