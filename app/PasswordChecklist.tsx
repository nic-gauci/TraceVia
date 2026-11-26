export function passwordChecks(password: string, confirm: string) {
  return [
    { label: "At least 8 characters", met: password.length >= 8 },
    { label: "Upper and lowercase letters", met: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { label: "Number and symbol", met: /\d/.test(password) && /[^A-Za-z0-9]/.test(password) },
    { label: "Passwords match", met: Boolean(password) && password === confirm },
  ];
}

/** Each rule shows its state with a distinct symbol and spoken text, not colour alone. */
export default function PasswordChecklist({ password, confirm }: { password: string; confirm: string }) {
  return <ul className="passwordChecks" aria-label="Password requirements" aria-live="polite">
    {passwordChecks(password, confirm).map(check => <li key={check.label} className={check.met ? "met" : ""}>
      <span aria-hidden="true">{check.met ? "✓" : "○"}</span> {check.label}<span className="sr-only">{check.met ? ": met" : ": not met"}</span>
    </li>)}
  </ul>;
}
