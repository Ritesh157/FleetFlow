/** The three user roles. Values are what gets stored and sent over the API. */
export enum UserRole {
  Admin = 'admin',
  Dispatcher = 'dispatcher',
  Driver = 'driver',
}

/** An action a user may be allowed to perform, always within their own company. */
export enum Permission {
  ManageUsers = 'users:manage',
  ManageCompanySettings = 'company:manage',
  ViewAllRoutes = 'routes:view_all',
  CreateRoutes = 'routes:create',
  EditRoutes = 'routes:edit',
  AssignDrivers = 'drivers:assign',
  ViewAnalytics = 'analytics:view',
  ViewAssignedRoute = 'routes:view_assigned',
  MarkDeliveries = 'deliveries:mark',
  ShareLocation = 'location:share',
}

const dispatcherPermissions: readonly Permission[] = [
  Permission.ViewAllRoutes,
  Permission.CreateRoutes,
  Permission.EditRoutes,
  Permission.AssignDrivers,
  Permission.ViewAnalytics,
];

/** What each role is allowed to do. */
export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly Permission[]>> = {
  // Admins can do everything a dispatcher can, plus manage users and the company.
  [UserRole.Admin]: [
    Permission.ManageUsers,
    Permission.ManageCompanySettings,
    ...dispatcherPermissions,
  ],
  [UserRole.Dispatcher]: dispatcherPermissions,
  [UserRole.Driver]: [
    Permission.ViewAssignedRoute,
    Permission.MarkDeliveries,
    Permission.ShareLocation,
  ],
};
