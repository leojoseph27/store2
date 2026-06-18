// Role-Based Access Control (RBAC) engine.
//
// Defines the 6 default roles and their granular permissions.  The `can()`
// helper is used by API routes to enforce permissions.  Roles are
// database-driven (User.role) but the permission matrix is defined here so
// it can be audited and extended without code changes to individual routes.

export type Role =
  | 'super-admin'
  | 'admin'
  | 'inventory-manager'
  | 'content-manager'
  | 'warehouse-staff'
  | 'viewer'

export const ROLE_LABELS: Record<Role, string> = {
  'super-admin': 'Super Admin',
  admin: 'Admin',
  'inventory-manager': 'Inventory Manager',
  'content-manager': 'Content Manager',
  'warehouse-staff': 'Warehouse Staff',
  viewer: 'Viewer',
}

// Granular permission keys.  Each role maps to a set of these keys.
export type Permission =
  // Products
  | 'products.view'
  | 'products.create'
  | 'products.edit'
  | 'products.delete'
  | 'products.export'
  // Inventory
  | 'inventory.view'
  | 'inventory.adjust'
  | 'inventory.transfer'
  // Purchase orders
  | 'purchase_orders.view'
  | 'purchase_orders.create'
  | 'purchase_orders.receive'
  | 'purchase_orders.edit'
  | 'purchase_orders.delete'
  // Suppliers
  | 'suppliers.view'
  | 'suppliers.create'
  | 'suppliers.edit'
  | 'suppliers.delete'
  // Catalog (departments, categories, brands)
  | 'catalog.view'
  | 'catalog.create'
  | 'catalog.edit'
  | 'catalog.delete'
  // Warehouses
  | 'warehouses.view'
  | 'warehouses.manage'
  // Users & roles
  | 'users.manage'
  | 'roles.manage'
  // Media
  | 'media.upload'
  | 'media.delete'
  // Exports
  | 'exports.create'
  | 'exports.download'
  // Imports
  | 'imports.run'
  // Dashboard / analytics
  | 'analytics.view'
  | 'audit.view'
  // Settings
  | 'settings.manage'

const ALL_PERMISSIONS: Permission[] = [
  'products.view', 'products.create', 'products.edit', 'products.delete', 'products.export',
  'inventory.view', 'inventory.adjust', 'inventory.transfer',
  'purchase_orders.view', 'purchase_orders.create', 'purchase_orders.receive', 'purchase_orders.edit', 'purchase_orders.delete',
  'suppliers.view', 'suppliers.create', 'suppliers.edit', 'suppliers.delete',
  'catalog.view', 'catalog.create', 'catalog.edit', 'catalog.delete',
  'warehouses.view', 'warehouses.manage',
  'users.manage', 'roles.manage',
  'media.upload', 'media.delete',
  'exports.create', 'exports.download',
  'imports.run',
  'analytics.view', 'audit.view',
  'settings.manage',
]

// Permission matrix per role.
const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  // Super Admin: everything, always.
  'super-admin': ALL_PERMISSIONS,
  // Admin: everything except managing Super Admin accounts (enforced in the
  // users API by checking the target user's role).
  admin: ALL_PERMISSIONS.filter((p) => p !== 'roles.manage'),
  // Inventory Manager: inventory + POs + suppliers + warehouses + analytics.
  'inventory-manager': [
    'products.view',
    'inventory.view', 'inventory.adjust', 'inventory.transfer',
    'purchase_orders.view', 'purchase_orders.create', 'purchase_orders.receive', 'purchase_orders.edit',
    'suppliers.view', 'suppliers.create', 'suppliers.edit',
    'warehouses.view', 'warehouses.manage',
    'exports.create', 'exports.download',
    'analytics.view',
  ],
  // Content Manager: products + catalog + media + SEO.
  'content-manager': [
    'products.view', 'products.create', 'products.edit', 'products.export',
    'catalog.view', 'catalog.create', 'catalog.edit', 'catalog.delete',
    'media.upload', 'media.delete',
    'exports.create', 'exports.download',
    'analytics.view',
  ],
  // Warehouse Staff: receiving + transfers + counts, no financial values.
  'warehouse-staff': [
    'products.view',
    'inventory.view', 'inventory.adjust', 'inventory.transfer',
    'purchase_orders.view', 'purchase_orders.receive',
    'warehouses.view',
  ],
  // Viewer: read-only.
  viewer: [
    'products.view', 'inventory.view', 'purchase_orders.view', 'suppliers.view',
    'catalog.view', 'warehouses.view', 'analytics.view',
  ],
}

/** Returns true if the given role has the requested permission. */
export function can(role: string | undefined | null, permission: Permission): boolean {
  if (!role) return false
  const r = role as Role
  if (!(r in ROLE_PERMISSIONS)) return false
  return ROLE_PERMISSIONS[r].includes(permission)
}

/** Returns the list of permissions for a role (used by the UI). */
export function permissionsForRole(role: string): Permission[] {
  return ROLE_PERMISSIONS[role as Role] ?? []
}

/** Returns all defined roles. */
export function getAllRoles(): Role[] {
  return Object.keys(ROLE_PERMISSIONS) as Role[]
}

export { ALL_PERMISSIONS }
