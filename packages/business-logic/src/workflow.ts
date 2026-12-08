import type { ComplaintPriority, ComplaintStatus, UserRole } from '@civiclens/types';

export const ALLOWED_STATUS_TRANSITIONS: Readonly<
  Record<ComplaintStatus, readonly ComplaintStatus[]>
> = {
  Reported: ['Under Review', 'Assigned'],
  'Under Review': ['Assigned', 'In Progress', 'Awaiting External Action', 'Resolved'],
  Assigned: ['In Progress', 'Awaiting External Action', 'Under Review'],
  'In Progress': ['Awaiting External Action', 'Resolved', 'Assigned'],
  'Awaiting External Action': ['In Progress', 'Resolved'],
  Resolved: ['Reopened'],
  Reopened: ['Under Review', 'Assigned', 'In Progress'],
};

export function isValidStatusTransition(
  fromStatus: ComplaintStatus,
  toStatus: ComplaintStatus,
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[fromStatus].includes(toStatus);
}

export function canRoleTransitionStatus(
  role: UserRole,
  fromStatus: ComplaintStatus,
  toStatus: ComplaintStatus,
): boolean {
  if (!isValidStatusTransition(fromStatus, toStatus)) {
    return false;
  }
  if (role === 'citizen') {
    return fromStatus === 'Resolved' && toStatus === 'Reopened';
  }
  return role === 'department_officer' || role === 'administrator';
}

export function getAllowedNextStatusesForRole(
  role: UserRole,
  fromStatus: ComplaintStatus,
): ComplaintStatus[] {
  return ALLOWED_STATUS_TRANSITIONS[fromStatus].filter((candidate) =>
    canRoleTransitionStatus(role, fromStatus, candidate),
  );
}

export function isReasonRequiredForTransition(toStatus: ComplaintStatus): boolean {
  return toStatus === 'Reopened' || toStatus === 'Awaiting External Action';
}

export function scoreToPriority(score: number): ComplaintPriority {
  if (score >= 85) return 'Critical';
  if (score >= 65) return 'High';
  if (score >= 35) return 'Medium';
  return 'Low';
}
