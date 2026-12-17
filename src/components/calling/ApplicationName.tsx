import type { CallContact } from '../../types';

/** The application a contact is interested in, opening its link when it has one. Nothing when none is noted. */
export default function ApplicationName({ contact: c }: { contact: CallContact }) {
  if (!c.applicationName) return null;
  if (!c.applicationLink) return <span>{c.applicationName}</span>;
  return <a className="text-primary hover:underline" href={c.applicationLink} target="_blank" rel="noreferrer" title={c.applicationLink} onClick={(e) => e.stopPropagation()}>{c.applicationName}</a>;
}
