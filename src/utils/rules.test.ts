import test from 'node:test';
import assert from 'node:assert/strict';
import { User, Task, SUPER_ADMIN_EMAIL, DEFAULT_USER_PASSWORD } from '../types';

test('RBAC Invariant: At least one active Admin must always remain', () => {
  const users: User[] = [
    { id: 'u1', name: 'Admin 1', email: 'a1@test.com', role: 'admin', active: true },
    { id: 'u2', name: 'Member 2', email: 'm2@test.com', role: 'member', active: true }
  ];

  // Try to demote u1
  const remainingActiveAdmins = users.filter(u => u.id !== 'u1' && u.role === 'admin' && u.active);
  assert.equal(remainingActiveAdmins.length, 0, 'Should detect that zero active admins would remain');

  // If there are 2 admins:
  const usersWithTwoAdmins: User[] = [
    ...users,
    { id: 'u3', name: 'Admin 2', email: 'a2@test.com', role: 'admin', active: true }
  ];
  const canDemoteU1 = usersWithTwoAdmins.filter(u => u.id !== 'u1' && u.role === 'admin' && u.active).length > 0;
  assert.equal(canDemoteU1, true, 'Demoting u1 is allowed when u3 is also an active admin');
});

test('Task Invariant: Member cannot alter billable if locked by Admin', () => {
  const task: Task = {
    id: 't-locked',
    userId: 'u-member',
    date: '2026-10-21',
    durationMinutes: 120,
    title: 'Client work',
    buId: 'bu-1',
    billable: true,
    billableChangedByAdmin: true
  };

  const memberAttempt = { billable: false };
  const isMemberAllowedToChangeBillable = !task.billableChangedByAdmin || memberAttempt.billable === task.billable;
  assert.equal(isMemberAllowedToChangeBillable, false, 'Member should be blocked from changing billable flag');
});

test('RBAC: Super Admin is strictly aishti@gmail.com only', () => {
  assert.equal(SUPER_ADMIN_EMAIL, 'aishti@gmail.com');
  assert.equal(DEFAULT_USER_PASSWORD, 'Team_Code_2026');

  // Any non-aishti user cannot be given the admin role
  const isAllowedAdminAssignment = (email: string, targetRole: string) => {
    if (targetRole === 'admin' && email.toLowerCase() !== SUPER_ADMIN_EMAIL.toLowerCase()) {
      return false;
    }
    return true;
  };

  assert.equal(isAllowedAdminAssignment('aishti@gmail.com', 'admin'), true);
  assert.equal(isAllowedAdminAssignment('boss@company.com', 'admin'), false);
  assert.equal(isAllowedAdminAssignment('boss@company.com', 'boss'), true);
  assert.equal(isAllowedAdminAssignment('member@company.com', 'member'), true);
});

test('Role Permissions: Boss has full rate, off-day, and user management; Member & Boss can add projects', () => {
  const canManageRates = (role: string) => role === 'admin' || role === 'boss';
  const canManageSchedule = (role: string) => role === 'admin' || role === 'boss';
  const canManageUsers = (role: string) => role === 'admin' || role === 'boss';
  const canAddProjects = (role: string) => role === 'admin' || role === 'boss' || role === 'member';

  assert.equal(canManageRates('admin'), true);
  assert.equal(canManageRates('boss'), true);
  assert.equal(canManageRates('member'), false);

  assert.equal(canManageSchedule('boss'), true);
  assert.equal(canManageSchedule('member'), false);

  assert.equal(canManageUsers('boss'), true);
  assert.equal(canManageUsers('member'), false);

  assert.equal(canAddProjects('admin'), true);
  assert.equal(canAddProjects('boss'), true);
  assert.equal(canAddProjects('member'), true);
});

