export function hasWebbPermission(permissions: unknown, permission: string): boolean {
  if (Array.isArray(permissions)) {
    return permissions.every((entry): entry is string => typeof entry === "string") && permissions.includes(permission);
  }
  if (!permissions || typeof permissions !== "object") return false;

  const [resource, action] = permission.split(".");
  const aliases: Record<string, [string, string]> = {
    "dashboard.read": ["overview", "view"],
    "orders.read": ["finance", "view"],
    "orders.write": ["finance", "approve"],
    "catalog.read": ["exams", "view"],
    "catalog.create": ["exams", "add"],
    "catalog.update": ["exams", "edit"],
    "exam.artifacts.write": ["exams", "add"],
    "exam.review": ["exams", "review"],
    "exam.publish": ["exams", "publish"],
    "students.read": ["students", "view"],
    "students.create": ["students", "add"],
    "students.update": ["students", "edit"],
    "students.delete": ["students", "edit"],
    "attempts.read": ["students", "view"],
    "attempts.update": ["students", "edit"],
    "approvals.read": ["students", "view"],
    "approvals.write": ["students", "approve"],
    "results.read": ["results", "view"],
    "results.publish": ["results", "edit"],
    "settings.read": ["overview", "view"],
    "settings.update": ["overview", "edit"],
    "audit.read": ["overview", "view"],
  };
  const matrix = permissions as Record<string, unknown>;
  const [targetResource, targetAction] = aliases[permission] ?? [resource, action];
  const row = matrix[targetResource];
  if (row && typeof row === "object" && (row as Record<string, unknown>)[targetAction] === true) return true;
  if (permission === "exam.review") return matrix.exams !== null && typeof matrix.exams === "object" &&
    (matrix.exams as Record<string, unknown>).approve === true;
  return false;
}

export function hasAnyWebbRolePermission(
  roles: readonly { key: string; permissions: unknown }[],
  permission: string,
): boolean {
  return roles.some((role) => role.key === "super-admin" || hasWebbPermission(role.permissions, permission));
}

export function projectWebbAdminRoles(roles: readonly { key: string; name: string; permissions: unknown }[]) {
  const sorted = [...roles].sort((a, b) => a.key.localeCompare(b.key));
  const superAdmin = sorted.find((role) => role.key === "super-admin");
  const primary = superAdmin ?? sorted[0];
  if (!primary) return null;
  const permissions: Record<string, Record<string, boolean>> = {};
  for (const role of sorted) {
    if (!role.permissions || typeof role.permissions !== "object" || Array.isArray(role.permissions)) continue;
    for (const [resource, actions] of Object.entries(role.permissions)) {
      if (!actions || typeof actions !== "object" || Array.isArray(actions)) continue;
      const row = permissions[resource] ??= {};
      for (const [action, granted] of Object.entries(actions)) {
        if (granted === true) row[action] = true;
      }
    }
  }
  // Keep report visibility aligned with the API, including legacy permission lists.
  permissions.audit = { view: hasAnyWebbRolePermission(sorted, "audit.read") };
  (permissions.finance ??= {}).view = hasAnyWebbRolePermission(sorted, "orders.read");
  return { role: primary.name, roleKey: primary.key, roles: sorted.map((role) => role.key), permissions };
}
