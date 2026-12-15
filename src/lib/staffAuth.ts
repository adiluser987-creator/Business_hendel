export function getBusinessShortCode(bizId: string): string {
  const cleaned = bizId.replace(/^biz_/, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  return cleaned.slice(-6) || 'staff';
}

export function sanitizeStaffId(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function buildStaffAuthEmail(bizCodeOrId: string, staffId: string): string {
  const cleanCode = sanitizeStaffId(
    bizCodeOrId.startsWith('biz_') ? getBusinessShortCode(bizCodeOrId) : bizCodeOrId,
  );
  const cleanStaff = sanitizeStaffId(staffId);
  if (!cleanCode || !cleanStaff) return '';
  return `staff.${cleanStaff}.${cleanCode}@namkeenflow.app`;
}

export function parseStaffAuthEmail(
  email: string,
): { isStaffPin: true; staffId: string; bizCode: string } | { isStaffPin: false } {
  const match = email
    .trim()
    .toLowerCase()
    .match(/^staff\.([a-z0-9]+)\.([a-z0-9]+)@namkeenflow\.app$/);
  if (!match) return { isStaffPin: false };
  return {
    isStaffPin: true,
    staffId: match[1],
    bizCode: match[2],
  };
}

export function generateSixDigitPin(): string {
  const num = 100000 + Math.floor(Math.random() * 900000);
  return String(num);
}

export function buildStaffLoginUrl(bizId: string, staffId: string): string {
  if (typeof window === 'undefined') return '';
  const code = getBusinessShortCode(bizId);
  const cleanStaff = sanitizeStaffId(staffId);
  const url = new URL(window.location.origin);
  url.searchParams.set('code', code);
  url.searchParams.set('staff', cleanStaff);
  return url.toString();
}
