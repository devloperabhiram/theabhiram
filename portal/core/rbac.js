/* ==========================================================================
   CANONICAL RBAC, PERMISSION MATRIX & AUTHORIZATION ENGINE
   Single source of truth shared by Super Admin, Developer & Admin panels.
   Frontend checks are UX only — true security is enforced by Firestore Rules,
   RTDB Rules, and trusted Netlify Admin SDK functions.
   ========================================================================== */

export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  DEVELOPER: 'developer',
  ADMIN: 'admin'
});

export const ROLE_LABELS = Object.freeze({
  super_admin: 'Super Admin',
  developer: 'Developer',
  admin: 'Admin'
});

export const ROLE_HOME = Object.freeze({
  super_admin: '/super-admin/',
  developer: '/developer/',
  admin: '/admin/'
});

export const ACCOUNT_STATUSES = Object.freeze([
  'active',
  'inactive',
  'suspended',
  'pending'
]);

/* Canonical 15-module Permission Matrix (Section 2.4 & 2.5) */
export const PERMISSION_MODULES = Object.freeze([
  { id: 'dashboard', label: 'Dashboard', icon: 'fas fa-gauge-high', actions: ['view'], desc: 'Summary widgets for authorized modules.' },
  { id: 'website_content', label: 'Website Content', icon: 'fas fa-pen-to-square', actions: ['view', 'create', 'edit', 'delete', 'approve', 'publish'], desc: 'Public portfolio text, hero, about, sections & drafts.' },
  { id: 'projects', label: 'Portfolio Projects', icon: 'fas fa-briefcase', actions: ['view', 'create', 'edit', 'delete', 'publish', 'export'], desc: 'Case studies, statuses, stacks & project metadata.' },
  { id: 'skills', label: 'Skills', icon: 'fas fa-code', actions: ['view', 'create', 'edit', 'delete', 'publish'], desc: 'Skill categories, tokens & proficiency percentages.' },
  { id: 'experience', label: 'Experience', icon: 'fas fa-route', actions: ['view', 'create', 'edit', 'delete', 'publish'], desc: 'Journey milestones, timeline entries & phases.' },
  { id: 'education', label: 'Education', icon: 'fas fa-graduation-cap', actions: ['view', 'create', 'edit', 'delete', 'publish'], desc: 'Academic history & degrees.' },
  { id: 'certifications', label: 'Certifications', icon: 'fas fa-award', actions: ['view', 'create', 'edit', 'delete', 'publish'], desc: 'Recognition, awards & verified credentials.' },
  { id: 'contact_inquiries', label: 'Contact Inquiries', icon: 'fas fa-inbox', actions: ['view', 'edit', 'delete', 'export', 'manage'], desc: 'Incoming portfolio inquiries & status triage.' },
  { id: 'media', label: 'Media Management', icon: 'fas fa-images', actions: ['view', 'create', 'edit', 'delete', 'manage'], desc: 'Images, documents, alt text & file usage.' },
  { id: 'analytics', label: 'Analytics', icon: 'fas fa-chart-line', actions: ['view', 'export'], desc: 'Measured activity summaries (never fabricated).' },
  { id: 'notifications', label: 'Notifications', icon: 'fas fa-bell', actions: ['view', 'edit', 'manage'], desc: 'Alerts, announcements & read state.' },
  { id: 'reports', label: 'Reports', icon: 'fas fa-file-lines', actions: ['view', 'export'], desc: 'Authorized summaries & date-filtered exports.' },
  { id: 'data_export', label: 'Data Export', icon: 'fas fa-download', actions: ['view', 'export'], desc: 'Controlled JSON/CSV exports of permitted datasets.' },
  { id: 'account_management', label: 'Account Management', icon: 'fas fa-users-gear', actions: ['view', 'create', 'edit', 'delete', 'approve', 'manage'], desc: 'Administrative account workflows (Super Admin scoped).' },
  { id: 'admin_settings', label: 'Administrative Settings', icon: 'fas fa-sliders', actions: ['view', 'edit', 'manage'], desc: 'Policies, expiry rules & security preferences.' }
]);

export const ALL_ACTIONS = Object.freeze([
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'publish',
  'export',
  'manage'
]);

export const ACTION_LABELS = Object.freeze({
  view: 'View',
  create: 'Create',
  edit: 'Edit',
  delete: 'Delete',
  approve: 'Approve',
  publish: 'Publish',
  export: 'Export',
  manage: 'Manage'
});

/* Map legacy flat boolean permission keys safely for backwards compatibility */
export function normalizeProfileStatus(profile) {
  if (!profile) return 'inactive';
  if (typeof profile.status === 'string' && ACCOUNT_STATUSES.includes(profile.status)) {
    if (profile.active === false && profile.status === 'active') return 'inactive';
    return profile.status;
  }
  return profile.active === true ? 'active' : 'inactive';
}

export function isAccountActive(profile) {
  return Boolean(profile && profile.active === true && normalizeProfileStatus(profile) === 'active');
}

/* Convert expiry value (Firestore Timestamp / ISO string / ms number) to epoch ms */
export function toExpiryMs(val) {
  if (!val) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? null : t;
  }
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (typeof val.seconds === 'number') return val.seconds * 1000;
  return null;
}

export function isModuleExpired(profile, moduleId, nowMs = Date.now()) {
  const exp = profile?.permissionExpiry?.[moduleId];
  const ms = toExpiryMs(exp);
  if (ms === null) return false;
  return ms <= nowMs;
}

/* Compute effective permissions map: { [moduleId]: string[] } */
export function getEffectivePermissions(profile, nowMs = Date.now()) {
  const result = {};
  if (!isAccountActive(profile)) return result;

  if (profile.role === ROLES.SUPER_ADMIN) {
    PERMISSION_MODULES.forEach((m) => { result[m.id] = [...m.actions]; });
    return result;
  }

  if (profile.role === ROLES.DEVELOPER) {
    // Developer owns technical & public website content — never Admin/Super Admin hierarchy
    const devModules = new Set([
      'dashboard', 'website_content', 'projects', 'skills',
      'experience', 'education', 'certifications', 'media',
      'analytics', 'notifications', 'reports', 'data_export'
    ]);
    PERMISSION_MODULES.forEach((m) => {
      if (devModules.has(m.id)) result[m.id] = [...m.actions];
    });
    return result;
  }

  // Strictly dynamic for Admin role — zero implicit grants!
  const matrix = profile.permissionsMatrix || {};
  PERMISSION_MODULES.forEach((m) => {
    if (isModuleExpired(profile, m.id, nowMs)) return;
    const raw = Array.isArray(matrix[m.id]) ? matrix[m.id] : [];
    const allowed = raw.filter((act) => m.actions.includes(act));
    if (allowed.length) {
      // Any action implies ability to view that module in UI
      if (!allowed.includes('view') && m.actions.includes('view')) allowed.unshift('view');
      result[m.id] = [...new Set(allowed)];
    }
  });
  return result;
}

export function can(profile, moduleId, action = 'view') {
  if (!isAccountActive(profile)) return false;
  if (profile.role === ROLES.SUPER_ADMIN) return true;
  const eff = getEffectivePermissions(profile);
  const actions = eff[moduleId];
  if (!Array.isArray(actions)) return false;
  if (actions.includes('manage') && moduleId !== 'account_management') return true;
  return actions.includes(action);
}

export function getAuthorizedModuleIds(profile) {
  const eff = getEffectivePermissions(profile);
  return Object.keys(eff).filter((id) => Array.isArray(eff[id]) && eff[id].length > 0);
}

/* Safe subset check: prevent granting permissions not owned by actor */
export function filterGrantableMatrix(actorProfile, targetMatrix) {
  const actorEff = getEffectivePermissions(actorProfile);
  const clean = {};
  PERMISSION_MODULES.forEach((m) => {
    const requested = Array.isArray(targetMatrix?.[m.id]) ? targetMatrix[m.id] : [];
    const allowed = requested.filter((act) => m.actions.includes(act) && (actorProfile.role === ROLES.SUPER_ADMIN || actorEff[m.id]?.includes(act)));
    if (allowed.length) clean[m.id] = [...new Set(allowed)];
  });
  return clean;
}

/* Derive legacy flat boolean permissions object for Firestore compatibility */
export function toLegacyPermFlags(matrix) {
  const m = matrix || {};
  const has = (id, acts) => Array.isArray(m[id]) && acts.some((a) => m[id].includes(a));
  return {
    editContent: has('website_content', ['create', 'edit', 'publish', 'delete']),
    manageUsers: has('account_management', ['create', 'edit', 'delete', 'manage']),
    viewAuditLogs: has('reports', ['view']) && has('account_management', ['view']),
    publishContent: has('website_content', ['publish']),
    manageProjects: has('projects', ['create', 'edit', 'delete', 'publish']),
    manageSkills: has('skills', ['create', 'edit', 'delete', 'publish']),
    manageSettings: has('admin_settings', ['edit', 'manage']),
    manageMedia: has('media', ['create', 'edit', 'delete', 'manage'])
  };
}

export function getModuleMeta(moduleId) {
  return PERMISSION_MODULES.find((m) => m.id === moduleId) || null;
}

export function formatRole(role) {
  return ROLE_LABELS[role] || 'Unknown Role';
}
