import type { CallImportColumns, CallImportTab } from '../../types';

const FIELDS: [keyof CallImportColumns, string][] = [['personName', 'Name'], ['phone', 'Phone'], ['email', 'Email'], ['companyName', 'Company']];

/** One sheet of the file being imported: whether to take it, which column each field was found in (changeable), and the first people read from it. */
export default function ImportTab({ tab, busy, onChange }: { tab: CallImportTab; busy: boolean; onChange: (tab: CallImportTab) => void }) {
  return (
    <section className="space-y-3 rounded-md border border-line p-3">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={tab.include} disabled={busy} onChange={(e) => onChange({ ...tab, include: e.target.checked })} />
        <span className="font-semibold">{tab.name}</span>
        <span className="text-ink-2">{tab.found} found{tab.skippedCount > 0 && `, ${tab.skippedCount} row${tab.skippedCount === 1 ? '' : 's'} left out`}</span>
      </label>
      {tab.include && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            {FIELDS.map(([key, label]) => {
              const columns = tab.columns[key];
              return (
                <label key={key} className="block min-w-0">
                  <span className="label">{label}</span>
                  <select className="input" disabled={busy} value={columns.join(',')} onChange={(e) => onChange({ ...tab, columns: { ...tab.columns, [key]: e.target.value ? e.target.value.split(',').map(Number) : [] } })}>
                    <option value="">Not in this sheet</option>
                    {columns.length > 1 && <option value={columns.join(',')}>{columns.map((i) => tab.headers[i]).join(' + ')}</option>}
                    {tab.headers.map((header, i) => <option key={i} value={i}>{header}</option>)}
                  </select>
                </label>
              );
            })}
          </div>
          {tab.sample.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="text-ink-3">{FIELDS.map(([key, label]) => <th key={key} className="py-1 pr-3 font-medium">{label}</th>)}</tr></thead>
                <tbody>{tab.sample.map((p, i) => <tr key={i} className="border-t border-line">{FIELDS.map(([key]) => <td key={key} className="py-1 pr-3">{p[key] || <span className="text-ink-3">—</span>}</td>)}</tr>)}</tbody>
              </table>
              {tab.found > tab.sample.length && <p className="mt-1 text-xs text-ink-3">and {tab.found - tab.sample.length} more</p>}
            </div>
          )}
          {tab.skippedCount > 0 && (
            <details className="text-sm text-ink-2">
              <summary className="cursor-pointer">Rows left out</summary>
              <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">{tab.skipped.map((s) => <li key={s.row}>Row {s.row}: {s.reason}</li>)}{tab.skippedCount > tab.skipped.length && <li>and {tab.skippedCount - tab.skipped.length} more</li>}</ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
