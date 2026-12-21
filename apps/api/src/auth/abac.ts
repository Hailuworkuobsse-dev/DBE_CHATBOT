/**
 * Attribute-based access helpers for retrieval and knowledge operations.
 * Authorization filters must be applied before retrieval, not after generation.
 */

export type AccessPrincipal = {
  id: string;
  role: string;
  department?: string | null;
};

export type RetrievalScope = {
  /** Visibility values the principal may see */
  visibilities: Array<'PUBLIC' | 'STAFF_RESTRICTED'>;
  /** If set, further restrict STAFF_RESTRICTED docs to these owner departments */
  departmentFilter?: string[];
  staff: boolean;
};

export function resolveRetrievalScope(
  principal?: AccessPrincipal | null,
  opts?: { channel?: string },
): RetrievalScope {
  const isStaff =
    !!principal &&
    ['STAFF', 'REVIEWER', 'ADMIN'].includes(principal.role) &&
    (opts?.channel === 'STAFF' || !!principal);

  if (!isStaff) {
    return { visibilities: ['PUBLIC'], staff: false };
  }

  // ADMIN / REVIEWER: all staff-restricted + public
  if (principal!.role === 'ADMIN' || principal!.role === 'REVIEWER') {
    return {
      visibilities: ['PUBLIC', 'STAFF_RESTRICTED'],
      staff: true,
    };
  }

  // STAFF: public + staff-restricted, optionally department-scoped when DEPT_ABAC=true
  const deptAbac = process.env.DEPT_ABAC === 'true';
  if (deptAbac && principal!.department) {
    return {
      visibilities: ['PUBLIC', 'STAFF_RESTRICTED'],
      departmentFilter: [principal!.department, 'SHARED', 'DIGITAL'],
      staff: true,
    };
  }

  return {
    visibilities: ['PUBLIC', 'STAFF_RESTRICTED'],
    staff: true,
  };
}

export function canReview(principal?: AccessPrincipal | null): boolean {
  return !!principal && ['REVIEWER', 'ADMIN'].includes(principal.role);
}

export function canPublish(principal?: AccessPrincipal | null): boolean {
  return !!principal && ['REVIEWER', 'ADMIN'].includes(principal.role);
}

export function canManageUsers(principal?: AccessPrincipal | null): boolean {
  return !!principal && principal.role === 'ADMIN';
}
