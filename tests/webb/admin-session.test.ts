import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasWebbPermission,
  hasAnyWebbRolePermission,
  projectWebbAdminRoles,
} from '@/server/webb/permission-rules';
import {
  isWebbAdminSessionRevoked,
} from '@/server/webb/admin-session-revocation';
import { canViewLiveWebbMenu } from '@/components/webb/admin/webb-menu-permissions';

test('Task 1: permission-rules - single role projection', () => {
  const roles = [
    {
      key: 'academic',
      name: 'Academic Staff',
      permissions: { exams: { view: true, add: true, edit: true } },
    },
  ];
  const projected = projectWebbAdminRoles(roles);
  assert.ok(projected);
  assert.equal(projected.role, 'Academic Staff');
  assert.equal(projected.roleKey, 'academic');
  assert.deepEqual(projected.roles, ['academic']);
  assert.equal(projected.permissions.exams.edit, true);
});

test('Task 1: permission-rules - Super Admin override takes priority', () => {
  const roles = [
    {
      key: 'viewer',
      name: 'Viewer',
      permissions: { overview: { view: true } },
    },
    {
      key: 'super-admin',
      name: 'Super Admin',
      permissions: {
        overview: { view: true, edit: true },
        exams: { view: true, publish: true },
      },
    },
  ];
  const projected = projectWebbAdminRoles(roles);
  assert.ok(projected);
  assert.equal(projected.roleKey, 'super-admin');
  assert.equal(projected.role, 'Super Admin');
  assert.deepEqual(projected.roles, ['super-admin', 'viewer']);
});

test('Task 1: permission-rules - hasAnyWebbRolePermission works with super-admin shortcut', () => {
  const roles = [{ key: 'super-admin', permissions: {} }];
  assert.equal(hasAnyWebbRolePermission(roles, 'catalog.create'), true);
  assert.equal(hasAnyWebbRolePermission(roles, 'exam.publish'), true);
  assert.equal(hasAnyWebbRolePermission(roles, 'nonexistent.permission'), true);
});

test('Task 1: permission-rules - hasWebbPermission checks alias correctly', () => {
  const perms = {
    exams: { view: true, add: true, edit: true, approve: true, publish: true },
    finance: { view: true, approve: true },
  };
  assert.equal(hasWebbPermission(perms, 'catalog.read'), true);
  assert.equal(hasWebbPermission(perms, 'orders.read'), true);
  assert.equal(hasWebbPermission(perms, 'orders.write'), true);
  assert.equal(hasWebbPermission(perms, 'exam.review'), true);
  assert.equal(hasWebbPermission(perms, 'students.create'), false);
});

test('report navigation follows the read permissions from the current Admin session', () => {
  const viewRequests = [
    { url: '/webb/admin/audit', permission: 'audit.read', resource: 'audit' },
    { url: '/webb/admin/finance', permission: 'orders.read', resource: 'finance' },
  ];
  for (const permissions of [
    { overview: { view: true }, finance: { view: true } },
    ['audit.read', 'orders.read'],
    ['audit.read'],
    { finance: { view: true } },
  ]) {
    const roles = [{ key: 'webb-admin', name: 'ผู้ดูแล WebB', permissions }];
    const session = projectWebbAdminRoles(roles);
    assert.ok(session);
    for (const { url, permission, resource } of viewRequests) {
      const canRead = hasAnyWebbRolePermission(roles, permission);
      assert.equal(session.permissions[resource]?.view === true, canRead);
      assert.equal(canViewLiveWebbMenu(session.roleKey, url, session.permissions), canRead);
    }
    assert.notEqual(session.permissions.finance?.approve, true);
    assert.notEqual(session.permissions.audit.edit, true);
    if (Array.isArray(permissions)) assert.equal(session.permissions.overview, undefined);
  }
});

test('Task 1: session revocation - isWebbAdminSessionRevoked checks timestamp comparison', () => {
  // Session issued after revocation -> not revoked
  assert.equal(isWebbAdminSessionRevoked(1700000100, 1700000000), false);
  // Session issued before revocation -> revoked
  assert.equal(isWebbAdminSessionRevoked(1699999900, 1700000000), true);
  // Same timestamp -> not revoked (issued at or after threshold)
  assert.equal(isWebbAdminSessionRevoked(1700000000, 1700000000), false);
  // No revocation record -> not revoked
  assert.equal(isWebbAdminSessionRevoked(1700000000, null), false);
  assert.equal(isWebbAdminSessionRevoked(1700000000, undefined), false);
  // No authIssuedAt -> revoked if revocation exists
  assert.equal(isWebbAdminSessionRevoked(null, 1700000000), true);
});
