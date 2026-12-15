import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function PasswordInput({ label, ...input }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return <label>{label}
    <span className="password-field">
      <input {...input} type={visible ? 'text' : 'password'} required />
      <button className="password-toggle" type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        onClick={() => setVisible(value => !value)} disabled={input.disabled}><Icon size={18} aria-hidden="true" /></button>
    </span>
  </label>;
}
