export const portalLogin = manager => manager ? '/manager/login' : '/visitor/login';
export const portalVerification = manager => '/verify-email' + (manager ? '?portal=manager' : '');
export const portalRecovery = manager => '/forgot-password' + (manager ? '?portal=manager' : '');

export function isManagerContinuation(value, origin) {
  if (!value) return false;
  try {
    const target = new URL(value);
    return target.origin === origin && (
      target.pathname === portalLogin(true) ||
      (target.pathname === '/verify-email' && target.searchParams.get('portal') === 'manager')
    );
  } catch { return false; }
}
