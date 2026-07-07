/** 业务角色：仅 profile.role === 'admin' 为管理员 */
export function isAdminUser(user) {
  return user?.role === 'admin';
}

export function getRoleLabel(user) {
  if (!user) return '游客';
  return user.role === 'admin' ? '管理员' : '普通用户';
}
