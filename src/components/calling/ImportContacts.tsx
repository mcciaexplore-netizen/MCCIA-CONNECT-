import { useState } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../../context/DataContext';
import { MAX_FILE_BYTES, toBase64 } from '../../lib/utils';
import type { CallCard, CallImportReport, CallImportTab } from '../../types';
import Modal from '../ui/Modal';
import ImportTab from './ImportTab';

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** Imports an Excel or CSV file of any layout into a card: the names, phones and emails found are shown first, a wrong column can be changed, then they are added. */
export default function ImportContacts({ card, onClose }: { card: CallCard; onClose: () => void }) {
  const { mutate } = useData();
  const [file, setFile] = useState<{ name: string; file: string } | null>(null);
  const [report, setReport] = useState<CallImportReport | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (upload: { name: string; file: string }, tabs?: CallImportTab[], save = false) => {
    setBusy(true);
    const result = await mutate<CallImportReport>('/api/excel/import', 'POST', { section: 'calls', cardId: card.id, ...upload, tabs: tabs?.map(({ name, include, columns }) => ({ name, include, columns })), save });
    setBusy(false);
    return result;
  };
  const pick = async (picked?: File) => {
    setReport(null);
    setFile(null);
    if (!picked) return;
    if (picked.size > MAX_FILE_BYTES) return void toast.error('This file is bigger than 3 MB. Split it into parts and import them one after the other.');
    const upload = { name: picked.name, file: await toBase64(picked) };
    setFile(upload);
    setReport(await send(upload));
  };
  const change = async (next: CallImportTab) => {
    const result = await send(file!, report!.tabs.map((t) => (t.name === next.name ? next : t)));
    if (result) setReport(result);
  };
  const save = async () => {
    const result = await send(file!, report!.tabs, true);
    if (!result) return;
    toast.success(`${people(result.ready)} added to ${card.name}`);
    onClose();
  };
  const remarks = report && [
    report.duplicates > 0 && `${report.duplicates} already in this card or repeated in the file: left out.`,
    report.elsewhere > 0 && `${report.elsewhere} have a number that is also on the calling list outside this card: they are still added.`,
    report.noPhone > 0 && `${report.noPhone} have an email but no phone number.`,
    report.noName > 0 && `${report.noName} have no name: it stays blank and can be filled in later.`,
  ].filter(Boolean);

  return (
    <Modal title={`Import into ${card.name}`} onClose={onClose} wide>
      <div className="space-y-4">
        <p className="text-ink-2">Choose any Excel (.xlsx) or CSV file. The names, phone numbers and emails are found for you, whatever the columns are called. Check them below before importing.</p>
        <input type="file" accept=".xlsx,.csv" aria-label="File" className="input" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
        {busy && !report && <p className="text-ink-2">Reading the file…</p>}
        {report?.tabs.map((tab) => <ImportTab key={tab.name} tab={tab} busy={busy} onChange={change} />)}
        {remarks && remarks.length > 0 && <ul className="list-disc rounded-md bg-page py-3 pl-8 pr-3">{remarks.map((r) => <li key={String(r)}>{r}</li>)}</ul>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={busy || !report?.ready} onClick={save}>{busy ? 'Please wait…' : report ? `Import ${people(report.ready)}` : 'Import'}</button>
        </div>
      </div>
    </Modal>
  );
}
