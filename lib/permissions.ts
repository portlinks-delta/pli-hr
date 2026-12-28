export type Permission = "attendance.mode" | "attendance.edit";

/**
 * Whether the signed-in user may do something. There is no login yet, so
 * everyone has every permission. This is a placeholder, not access control.
 */
export function can(_permission: Permission) {
  return true;
}
