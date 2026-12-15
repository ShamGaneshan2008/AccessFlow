export const minimumPasswordLength = 12;
export const maximumPasswordLength = 128;

export function passwordError(password, confirmation) {
  if (password.length < minimumPasswordLength || password.length > maximumPasswordLength) {
    return 'Use an AccessFlow password between 12 and 128 characters.';
  }
  if (password !== confirmation) return 'The passwords do not match.';
  return '';
}

export function passwordStrength(password) {
  if (!password) return '';
  if (password.length < minimumPasswordLength) return 'Too short';
  if (new Set(password).size < 5) return 'Weak';
  const variety = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}\s]/u].filter(pattern => pattern.test(password)).length;
  if (password.length >= 18 || variety >= 3) return 'Strong';
  return 'Fair';
}
