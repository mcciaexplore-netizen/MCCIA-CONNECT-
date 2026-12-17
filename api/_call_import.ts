import { eq } from 'drizzle-orm';
import { audit, db, HttpError, type AuthUser } from './_lib.js';
import { readAllSheets } from './_excel_file.js';
import { PLACEHOLDER } from './_import.js';
import { callerInTurn, cardOf, contactValues } from './_sections.js';
import { callContacts, coordinators } from './_schema.js';
import { callNumber, contactTitle, phonesOf, type CallImportColumns, type CallImportPerson, type CallImportReport, type CallImportTab } from '../src/types/index.js';

/**
 * Importing people to call from any sheet, whatever its layout. In every tab of the file this finds the header row (there may be a title above it, or none
 * at all) and the columns holding the name, phone, email and company: by what the header says, and by what the cells hold. The admin sees the result, can
 * point to another column, and then imports. Nobody who is already in the card is added twice or changed.
 */

const MAX_PEOPLE = 3000;
const SAMPLE = 5;
const MAX_LISTED = 50;

// ---------- what a cell holds ----------

const EMAIL = /[a-z0-9._%+'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const MOBILE = /(?<![\d+])(?:\+?91[\s-]*|0)?[6-9]\d(?:[\s-]?\d){8}(?!\d)/g; // an Indian mobile number, also in the middle of other text
const OTHER_NUMBER = /^(?:[a-z. ]{0,12}[:.-]?\s*)?(\+?[\d\s().-]{7,}\d)(?:\s*ext.*)?$/i; // a landline or foreign number, alone or after "Tel:"
const COMPANY_WORDS = /\b(pvt|private|ltd|limited|llp|inc|industries|enterprises?|engineering|technologies|solutions|services|traders|systems|corporation|associates|company|works|products|foundation|institute|college)\b/i;

const tidy = (cell: string) => cell.replace(/\s*@\s*/g, '@').replace(/[\r\n]+/g, ' ; ').replace(/[^\S\n]+/g, ' ').trim();
const emailsIn = (cell: string) => [...new Set((tidy(cell).match(EMAIL) ?? []).map((e) => e.toLowerCase()))];
const mobilesIn = (cell: string) => tidy(cell).replace(EMAIL, ' ').match(MOBILE) ?? [];
/** Every number in a phone column's cell: "020-25431234 / 98765 43210" is two. */
const phonesIn = (cell: string) =>
  [
    ...new Set(
      tidy(cell).replace(EMAIL, ' ').replace(/(\d)\.0$/, '$1').split(/[/;,|&]|\bor\b/i).flatMap((part) => {
        const mobiles = part.match(MOBILE);
        if (mobiles) return mobiles.map(callNumber);
        const other = OTHER_NUMBER.exec(part.trim())?.[1].trim();
        const digits = other?.replace(/\D/g, '').length ?? 0;
        return other && digits >= 7 && digits <= 15 ? [callNumber(other)] : [];
      }),
    ),
  ];
/** The words of a cell without the numbers, addresses and serial number around them ("3. Asha Rao, 9876543210" is "Asha Rao"). */
const wordsIn = (cell: string) => {
  const text = tidy(cell).replace(EMAIL, ' ').replace(MOBILE, ' ').replace(/^\s*\d+\s*[.)]\s*/, '').replace(/\s+/g, ' ').replace(/^[\s,;:|/-]+|[\s,;:|/(-]+$/g, '');
  return /\p{L}/u.test(text) && !PLACEHOLDER.test(text) ? text : '';
};
const looksLikeName = (cell: string) => {
  const words = wordsIn(cell);
  return /^[\p{L}\p{M}.'’\s-]{3,60}$/u.test(words) && words.split(' ').length <= 5 && !COMPANY_WORDS.test(words);
};

// ---------- which column is which ----------

type Kind = 'email' | 'phone' | 'company' | 'person' | 'name' | 'first' | 'middle' | 'last' | 'jobTitle' | 'purpose' | 'application' | 'applicationLink' | 'notes' | 'coordinator' | 'other';

/** What a header says its column is, or null when it says nothing known. The order matters: "Company Email" is an email. */
function kindOf(header: string): Kind | null {
  const h = header.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (!h || h.length > 45) return null;
  if (/coordinat|caller|assigned to/.test(h)) return 'coordinator';
  if (/\b(applets?|applications?|apps?)\b/.test(h)) return /link|url/.test(h) ? 'applicationLink' : /name|interest|require|which|^(applets?|applications?|apps?)$/.test(h) ? 'application' : 'other'; // not "Application date"
  if (/refer|father|\b(file|product|event|workshop|bank|project|course|service|user) ?name\b/.test(h)) return 'other';
  if (/e ?mail|\bmail\b/.test(h)) return 'email';
  if (/phone|mobile|whats ?app|landline|\b(mob|cell|tel|ph)\b|\b(contact|calling|call) (no|nos|num|number|numbers)\b|^numbers?$/.test(h)) return 'phone';
  if (/first name/.test(h)) return 'first';
  if (/middle name/.test(h)) return 'middle';
  if (/last name|surname/.test(h)) return 'last';
  if (/person|participant|attendee|contact name|full ?name|applicant|candidate|proprietor|owner|founder/.test(h)) return 'person';
  if (/company|organi[sz]ation|\bfirm\b|enterprise|business name|employer|institut|college|\b(unit|industry) name\b/.test(h)) return 'company';
  if (/designation|job title|position|\brole\b/.test(h)) return 'jobTitle';
  if (/purpose|interest/.test(h)) return 'purpose';
  if (/remark|\bnotes?\b|comment|requirement/.test(h)) return 'notes';
  if (/name|^(contact|client|customer|member)s?$/.test(h)) return 'name';
  return null;
}

/** The header: of the first rows without a number or address in them, the one that names the most different things (-1 when there is none). */
function headerRow(table: string[][]) {
  let best = { at: -1, score: 0, cells: 0 };
  table.slice(0, 20).forEach((row, at) => {
    if (row.some((cell) => emailsIn(cell).length || mobilesIn(cell).length)) return;
    const texts = [...new Set(row.map((cell) => cell.trim()).filter(Boolean))]; // a merged title repeats in every cell
    const score = new Set(texts.map(kindOf).filter(Boolean)).size;
    if (score > best.score || (score && score === best.score && texts.length > best.cells)) best = { at, score, cells: texts.length };
  });
  return best.at;
}

const letters = (i: number): string => (i >= 26 ? letters(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

/** A tab cut into its headers and rows, with the column(s) each field was found in. */
function readTab(name: string, table: string[][]) {
  const at = headerRow(table);
  const width = Math.max(0, ...table.map((row) => row.length));
  const headers = Array.from({ length: width }, (_, i) => (at >= 0 && table[at][i]?.replace(/\s+/g, ' ').trim()) || `Column ${letters(i)}`);
  const kinds = headers.map((_, i) => (at >= 0 ? kindOf(table[at][i] ?? '') : null));
  const rows = table.slice(at + 1).map((cells, i) => ({ row: at + 2 + i, cells })).filter((r) => r.cells.some((cell) => cell.trim()));

  /** How much of a column's filled cells pass a test, 0 to 1. */
  const share = (i: number, test: (cell: string) => boolean) => {
    const cells = rows.map((r) => r.cells[i] ?? '').filter((cell) => cell.trim());
    return cells.length ? cells.filter(test).length / cells.length : 0;
  };
  const columns = headers.map((_, i) => i);
  const called = (...wanted: Kind[]) => columns.filter((i) => kinds[i] && wanted.includes(kinds[i]!));
  const best = (from: number[], test: (cell: string) => boolean, least: number) => {
    const top = from.map((i) => ({ i, n: share(i, test) })).reduce((a, b) => (b.n > a.n ? b : a), { i: -1, n: 0 });
    return top.n >= least ? [top.i] : [];
  };
  /** The columns whose header says so and that do hold such a thing; else the one whose cells look most like it. */
  const find = (kind: Kind, holds: (cell: string) => boolean, looks: (cell: string) => boolean) => {
    const named = called(kind).filter((i) => share(i, holds) > 0);
    return named.length ? named : best(columns.filter((i) => kinds[i] !== 'coordinator' && kinds[i] !== 'other'), looks, 0.3);
  };
  const phone = find('phone', (c) => phonesIn(c).length > 0, (c) => mobilesIn(c).length > 0);
  const email = find('email', (c) => emailsIn(c).length > 0, (c) => emailsIn(c).length > 0);

  const worded = (list: number[]) => list.filter((i) => share(i, (c) => wordsIn(c) !== '') > 0);
  const people = worded(called('person'));
  const names = worded(called('name'));
  const parts = worded([...called('first'), ...called('middle'), ...called('last')]);
  const varied = (i: number) => new Set(rows.map((r) => (r.cells[i] ?? '').trim().toLowerCase()).filter(Boolean)).size >= rows.filter((r) => r.cells[i]?.trim()).length / 2; // a city or a status repeats, names do not
  const personName = people.length ? people.slice(0, 1) : parts.length ? parts : names.length ? names.slice(0, 1) : best(columns.filter((i) => !kinds[i] && varied(i)), looksLikeName, 0.5);
  let companyName = worded(called('company')).slice(0, 1);
  if (!companyName.length && people.length && names.length) companyName = names.slice(0, 1); // "Name" beside "Contact Person" is the company's
  if (!companyName.length) companyName = best(columns.filter((i) => !kinds[i] && !personName.includes(i)), (c) => COMPANY_WORDS.test(c), 0.3);

  return { name, headers, rows, columns: { personName, phone, email, companyName } satisfies CallImportColumns, extra: { jobTitle: called('jobTitle'), purpose: called('purpose'), application: called('application'), applicationLink: called('applicationLink'), notes: called('notes'), coordinator: called('coordinator') } };
}
type Tab = ReturnType<typeof readTab>;

interface Person extends CallImportPerson {
  jobTitle: string;
  purpose: string;
  applicationName: string;
  applicationLink: string;
  notes: string;
  coordinator: string;
}

const WEB_ADDRESS = /(?:https?:\/\/|www\.)[^\s,;]+\.[^\s,;]+/i;
/** The application's name and link; a link typed in the name's column counts too, and anything that is not an address is dropped. */
const applicationOf = (name: string, link: string) => {
  const applicationLink = (WEB_ADDRESS.exec(link) ?? WEB_ADDRESS.exec(name))?.[0] ?? '';
  return { applicationName: name || applicationLink, applicationLink: URL.canParse(/^https?:/i.test(applicationLink) ? applicationLink : `https://${applicationLink}`) ? applicationLink : '' };
};

/** The people in a tab, and the rows that hold nobody who can be called. */
function peopleOf(tab: Tab, columns: CallImportColumns) {
  const people: Person[] = [];
  const skipped: CallImportTab['skipped'] = [];
  for (const { row, cells } of tab.rows) {
    const read = (list: number[]) => list.map((i) => cells[i] ?? '');
    const text = (list: number[]) => read(list).map((c) => c.trim()).filter((c) => c && !PLACEHOLDER.test(c)).join(' / ');
    const phone = [...new Set(read(columns.phone).flatMap(phonesIn))].join(' / ');
    const [email = '', ...otherEmails] = [...new Set(read(columns.email).flatMap(emailsIn))];
    const personName = read(columns.personName).map(wordsIn).filter(Boolean).join(' ');
    const companyName = read(columns.companyName).map(wordsIn).filter(Boolean).join(' ');
    if (!phone && !email) skipped.push({ row, reason: 'no phone number or email' });
    else if (!phone && !personName && !companyName) skipped.push({ row, reason: 'only an email, no name or number' });
    else people.push({ ...applicationOf(text(tab.extra.application), text(tab.extra.applicationLink)), personName, phone, email, companyName, jobTitle: text(tab.extra.jobTitle), purpose: text(tab.extra.purpose), coordinator: text(tab.extra.coordinator), notes: [text(tab.extra.notes), otherEmails.length && `Other email: ${otherEmails.join(', ')}`].filter(Boolean).join('\n') });
  }
  return { people, skipped };
}

// ---------- the request ----------

/** The admin's choice for a tab, when it names columns the tab has. */
function chosenFor(tab: Tab, choices: unknown): { include: boolean; columns: CallImportColumns } | undefined {
  const choice = (Array.isArray(choices) ? choices : []).find((c) => c?.name === tab.name) as { include?: unknown; columns?: Record<string, unknown> } | undefined;
  if (!choice) return undefined;
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < tab.headers.length) : []);
  const c = choice.columns ?? {};
  return { include: Boolean(choice.include), columns: { personName: list(c.personName), phone: list(c.phone), email: list(c.email), companyName: list(c.companyName) } };
}

/** Reads the file and says what was found (`save` false), or adds the people to the card (`save` true). `choices` = the tabs and columns the admin picked. */
export async function importCalls(user: AuthUser, { cardId, file, fileName, choices, save }: { cardId: unknown; file: string; fileName: string; choices: unknown; save: boolean }): Promise<CallImportReport> {
  const card = await cardOf(cardId);
  if (!card) throw new HttpError(400, 'Choose a card');
  const tabs = (await readAllSheets(file, fileName)).map(({ name, table }) => {
    const tab = readTab(name, table);
    const choice = chosenFor(tab, choices);
    const columns = choice?.columns ?? tab.columns;
    const { people, skipped } = peopleOf(tab, columns);
    return { tab, columns, people, skipped, include: choice?.include ?? people.length > 0 };
  });

  const [team, contacts] = await Promise.all([
    db.select({ id: coordinators.id, name: coordinators.name, email: coordinators.email }).from(coordinators).where(eq(coordinators.isActive, true)),
    db.select({ cardId: callContacts.cardId, personName: callContacts.personName, companyName: callContacts.companyName, phone: callContacts.phone, email: callContacts.email }).from(callContacts),
  ]);
  const keyOf = (c: { personName: string; companyName: string | null; phone: string; email: string | null }) => `${contactTitle(c).trim().toLowerCase()}|${c.phone || c.email || ''}`;
  const known = new Set(contacts.filter((c) => c.cardId === card.id).map(keyOf));
  const elsewhere = new Set(contacts.filter((c) => c.cardId !== card.id).flatMap((c) => phonesOf(c.phone)));
  const coordinatorFor = (text: string) => {
    const wanted = text.trim().toLowerCase();
    const found = wanted ? team.filter((c) => c.name.trim().toLowerCase() === wanted || c.email.toLowerCase() === wanted) : [];
    return found.length === 1 ? found[0].id : undefined;
  };

  const everyone = tabs.filter((t) => t.include).flatMap((t) => t.people);
  const fresh = everyone.filter((p) => !known.has(keyOf(p)) && known.add(keyOf(p)));
  if (fresh.length > MAX_PEOPLE) throw new HttpError(400, `The file has ${fresh.length} people. Import up to ${MAX_PEOPLE} at a time.`);

  if (save && fresh.length) {
    const inTurn = await callerInTurn(); // nobody named in the file: whoever only calls
    const values = fresh.map((p) => ({ ...contactValues({ ...p }), cardId: card.id, coordinatorId: coordinatorFor(p.coordinator) ?? inTurn()?.id ?? null }));
    for (let i = 0; i < values.length; i += 500) await db.insert(callContacts).values(values.slice(i, i + 500));
    await audit(user, 'calls.imported', 'call', card.id, undefined, { card: card.name, file: fileName.slice(0, 200), added: values.length });
  }
  return {
    tabs: tabs.map(({ tab, columns, people, skipped, include }) => ({
      name: tab.name,
      include,
      headers: tab.headers,
      columns,
      found: people.length,
      sample: people.slice(0, SAMPLE).map(({ personName, phone, email, companyName }) => ({ personName, phone, email, companyName })),
      skippedCount: skipped.length,
      skipped: skipped.slice(0, MAX_LISTED),
    })),
    ready: fresh.length,
    duplicates: everyone.length - fresh.length,
    elsewhere: fresh.filter((p) => phonesOf(p.phone).some((phone) => elsewhere.has(phone))).length,
    noPhone: fresh.filter((p) => !p.phone).length,
    noName: fresh.filter((p) => !p.personName).length,
  };
}
