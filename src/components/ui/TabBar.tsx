import { cn } from '../../lib/utils';

/** Underlined tabs inside a card (the Form builder's editors). */
export default function TabBar<K extends string>({ tabs, value, onChange }: { tabs: readonly { key: K; label: string }[]; value: K; onChange: (key: K) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map(({ key, label }) => (
        <button type="button" key={key} onClick={() => onChange(key)} className={cn('-mb-px border-b-2 px-3 py-2 font-medium', value === key ? 'border-primary text-primary' : 'border-transparent text-ink-2 hover:text-ink')}>
          {label}
        </button>
      ))}
    </div>
  );
}
