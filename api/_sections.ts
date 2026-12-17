import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { audit, cached, cleanQuestions, db, getUser, HttpError, isUniqueViolation, needEmail, needString, optString, ownedBy, readBody, requireCaller, requireUser, requireViewer, slugify, UUID, type AuthUser } from './_lib.js';
import { clientIp, refundAttempt, reserveAttempt } from './_limits.js';
import { applets, applications, callCards, callContacts, callLogs, coordinators, customForms, formResponses, workshopParticipants, workshops } from './_schema.js';
import { answerProblem, BOOKING_MODES, callNumber, CALL_COMMENT_OPTIONAL, CALL_LABELS, CALL_OUTCOMES, contactTitle, kindOfCode, MAX_CALL_COMMENT, phonesOf, WORKSHOP_CODE, WORKSHOP_STATUSES, type BookingMode, type CallOutcome, type PublicForm, type WorkshopStatus } from '../src/types/index.js';

/**
 * The Applications, Applets, Workshops and Calling pages. They have no function of their own (Vercel Hobby allows 12): /api/applications,
 * /api/applets, /api/workshops, /api/participants, /api/forms and /api/calls are rewrites onto /api/modules?section=..., which hands the request to these.
 */
export const SECTIONS = ['applications', 'applets', 'workshops', 'participants', 'forms', 'calls'] as const;
export type Section = (typeof SECTIONS)[number];
type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function link(value: unknown, label: string, required: boolean): string | null {
  const text = required ? needString(value, label) : optString(value);
  if (!text) return null;
  const full = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    new URL(full);
  } catch {
    throw new HttpError(400, `${label} is not a valid web address`);
  }
  return full;
}
const day = (value: unknown, label: string) => {
  const text = optString(value);
  if (text && !DATE.test(text)) throw new HttpError(400, `${label} must be a date`);
  return text || null;
};
const time = (value: unknown, label: string) => {
  const text = optString(value);
  if (text && !TIME.test(text)) throw new HttpError(400, `${label} must be a time (HH:MM)`);
  return text || null;
};
const idOf = (body: Record<string, unknown>, label: string) => {
  const id = needString(body.id, label);
  if (!UUID.test(id)) throw new HttpError(404, `${label} not found`);
  return id;
};

// ---------- Applications: everyone signed in reads, admins keep the list ----------

async function applicationsApi(req: Request, method: Method) {
  if (method === 'GET') {
    await requireUser(req);
    return await db.select().from(applications).orderBy(asc(applications.name));
  }
  const user = await requireUser(req, 'super_admin');
  const body = await readBody(req);
  if (method === 'DELETE') {
    const [gone] = await db.delete(applications).where(eq(applications.id, idOf(body, 'Application'))).returning();
    if (!gone) throw new HttpError(404, 'Application not found');
    await audit(user, 'application.deleted', 'application', gone.id, { name: gone.name, url: gone.url });
    return gone;
  }
  const values = { name: needString(body.name, 'Name'), url: link(body.url, 'Link', true)!, description: optString(body.description) || null };
  if (method === 'POST') {
    const [row] = await db.insert(applications).values(values).returning();
    await audit(user, 'application.created', 'application', row.id, undefined, values);
    return row;
  }
  if (method !== 'PATCH') throw new HttpError(405, 'Method not allowed');
  const [row] = await db.update(applications).set(values).where(eq(applications.id, idOf(body, 'Application'))).returning();
  if (!row) throw new HttpError(404, 'Application not found');
  await audit(user, 'application.updated', 'application', row.id, undefined, values);
  return row;
}

// ---------- Applets: deployed applets, entered by hand (admins only) ----------

/** 'Yes' / 'No' (also y, n, true, false, done, not done), or null when empty. */
const yesNo = (value: unknown, label: string) => {
  const text = optString(value).toLowerCase();
  if (!text) return null;
  if (/^(y|yes|true|done|1)$/.test(text)) return 'Yes';
  if (/^(n|no|false|not done|0)$/.test(text)) return 'No';
  throw new HttpError(400, `${label} must be Yes or No`);
};

/** A checked applet from the form or from a row of an imported file (throws an HttpError naming the problem). */
export const appletValues = (body: Record<string, unknown>) => ({
  companyName: needString(body.companyName, 'Company name'),
  membership: optString(body.membership) || null,
  membershipNo: optString(body.membershipNo) || null,
  contactName: optString(body.contactName) || null,
  phone: optString(body.phone) || null,
  email: optString(body.email) || null,
  appletName: optString(body.appletName) || null,
  caseStudy: yesNo(body.caseStudy, 'Case study done'),
  liveLink: link(body.liveLink, 'Live link', false),
  deployedOn: day(body.deployedOn, 'Deployed on'),
  notes: optString(body.notes) || null,
});

async function appletsApi(req: Request, method: Method) {
  const user = method === 'GET' ? await requireViewer(req) : await requireUser(req, 'super_admin');
  if (method === 'GET') return await db.select().from(applets).orderBy(sql`${applets.deployedOn} desc nulls last`, desc(applets.createdAt));
  const body = await readBody(req);
  if (method === 'DELETE') {
    const [gone] = await db.delete(applets).where(eq(applets.id, idOf(body, 'Applet'))).returning();
    if (!gone) throw new HttpError(404, 'Applet not found');
    await audit(user, 'applet.deleted', 'applet', gone.id, { company: gone.companyName, applet: gone.appletName });
    return gone;
  }
  const values = appletValues(body);
  if (method === 'POST') {
    const [row] = await db.insert(applets).values(values).returning();
    await audit(user, 'applet.created', 'applet', row.id, undefined, values);
    return row;
  }
  if (method !== 'PATCH') throw new HttpError(405, 'Method not allowed');
  const [row] = await db.update(applets).set(values).where(eq(applets.id, idOf(body, 'Applet'))).returning();
  if (!row) throw new HttpError(404, 'Applet not found');
  await audit(user, 'applet.updated', 'applet', row.id, undefined, values);
  return row;
}

// ---------- Workshops (batches) and their participants: admins only ----------

/** A Workshop ID: W21, W-Pilot, E01 ... (its first letter is the type: W Workshop, E Mini Session). */
export function workshopCode(value: unknown) {
  const code = needString(value, 'Workshop ID').replace(/\s+/g, ' ');
  if (!WORKSHOP_CODE.test(code)) throw new HttpError(400, `Workshop ID "${code}" must start with W (Workshop) or E (Mini Session), e.g. W21 or E01`);
  return code[0].toUpperCase() + code.slice(1);
}

/** A checked workshop from the form (or made up from an imported file). */
export function workshopValues(body: Record<string, unknown>) {
  if (!BOOKING_MODES.includes(body.mode as BookingMode)) throw new HttpError(400, 'Mode must be online or offline');
  if (!WORKSHOP_STATUSES.includes(body.status as WorkshopStatus)) throw new HttpError(400, 'Choose a status');
  const startTime = time(body.startTime, 'Start time');
  const endTime = time(body.endTime, 'End time');
  if (startTime && endTime && endTime <= startTime) throw new HttpError(400, 'The end time must be after the start time');
  const code = workshopCode(body.code);
  return {
    code,
    kind: kindOfCode(code),
    title: optString(body.title), // the workshop's name; empty until someone gives it one
    heldOn: day(body.heldOn, 'Date'),
    startTime,
    endTime,
    mode: body.mode as BookingMode,
    venue: optString(body.venue) || null,
    trainer: optString(body.trainer) || null,
    organisation: optString(body.organisation) || null,
    status: body.status as WorkshopStatus,
    notes: optString(body.notes) || null,
  };
}

/** The participant's columns that are plain text, as the form and the file send them. */
export const PARTICIPANT_TEXT = ['companyName', 'udyamNo', 'membershipNo', 'membership', 'phone', 'email', 'designation', 'mode', 'month', 'timeSlot', 'confirmationStatus', 'attendance', 'deploymentStatus', 'allocation', 'consStatus', 'calling'] as const;

/** A checked participant (everything but the workshop it belongs to). */
export const participantValues = (body: Record<string, unknown>) => ({
  ...(Object.fromEntries(PARTICIPANT_TEXT.map((key) => [key, optString(body[key]) || null])) as Record<(typeof PARTICIPANT_TEXT)[number], string | null>),
  personName: needString(body.personName, 'Name'),
  sessionDate: day(body.sessionDate, 'Date'),
});

const saveError = (e: unknown, code: string): never => {
  throw isUniqueViolation(e) ? new HttpError(409, `There is already a workshop ${code}`) : e;
};

async function workshopsApi(req: Request, method: Method) {
  const user = method === 'GET' ? await requireViewer(req) : await requireUser(req, 'super_admin');
  if (method === 'GET') return await db.select().from(workshops).orderBy(sql`${workshops.heldOn} desc nulls last`, asc(workshops.code));
  const body = await readBody(req);
  if (method === 'DELETE') {
    const [gone] = await db.delete(workshops).where(eq(workshops.id, idOf(body, 'Workshop'))).returning(); // its participants go with it (on delete cascade)
    if (!gone) throw new HttpError(404, 'Workshop not found');
    await audit(user, 'workshop.deleted', 'workshop', gone.id, { code: gone.code, title: gone.title });
    return gone;
  }
  const values = workshopValues(body);
  if (method === 'POST') {
    const [row] = await db.insert(workshops).values(values).returning().catch((e) => saveError(e, values.code));
    await audit(user, 'workshop.created', 'workshop', row.id, undefined, values);
    return row;
  }
  if (method !== 'PATCH') throw new HttpError(405, 'Method not allowed');
  const [row] = await db.update(workshops).set(values).where(eq(workshops.id, idOf(body, 'Workshop'))).returning().catch((e) => saveError(e, values.code));
  if (!row) throw new HttpError(404, 'Workshop not found');
  await audit(user, 'workshop.updated', 'workshop', row.id, undefined, values);
  return row;
}

async function participantsApi(req: Request, method: Method) {
  const user = method === 'GET' ? await requireViewer(req) : await requireUser(req, 'super_admin');
  if (method === 'GET') return await db.select().from(workshopParticipants).orderBy(asc(workshopParticipants.personName));
  const body = await readBody(req);
  if (method === 'DELETE') {
    const [gone] = await db.delete(workshopParticipants).where(eq(workshopParticipants.id, idOf(body, 'Participant'))).returning();
    if (!gone) throw new HttpError(404, 'Participant not found');
    await audit(user, 'participant.deleted', 'workshop', gone.workshopId, { name: gone.personName, company: gone.companyName });
    return gone;
  }
  const values = participantValues(body);
  if (method === 'POST') {
    const workshopId = needString(body.workshopId, 'Workshop');
    const [workshop] = UUID.test(workshopId) ? await db.select({ id: workshops.id }).from(workshops).where(eq(workshops.id, workshopId)) : [];
    if (!workshop) throw new HttpError(404, 'Workshop not found');
    const [row] = await db.insert(workshopParticipants).values({ ...values, workshopId }).returning();
    await audit(user, 'participant.added', 'workshop', workshopId, undefined, values);
    return row;
  }
  if (method !== 'PATCH') throw new HttpError(405, 'Method not allowed');
  const [row] = await db.update(workshopParticipants).set(values).where(eq(workshopParticipants.id, idOf(body, 'Participant'))).returning();
  if (!row) throw new HttpError(404, 'Participant not found');
  await audit(user, 'participant.updated', 'workshop', row.workshopId, undefined, values);
  return row;
}

// ---------- Custom forms: built from scratch by admins, answered by anyone on /form/:slug ----------

/** Who answered may be anyone with the link: 10 forms per IP per hour (signed-in staff are not limited). Only the form's own questions are kept. */
async function submitForm(req: Request, body: Record<string, unknown>) {
  const slug = needString(body.slug, 'Form');
  const [form] = await db.select().from(customForms).where(eq(customForms.slug, slug));
  if (!form) throw new HttpError(404, 'This form does not exist');
  if (!form.isActive) throw new HttpError(410, 'This form is closed and no longer takes answers');
  const ip = (await getUser(req)) ? null : clientIp(req);
  if (ip) await reserveAttempt('form', ip);
  try {
    const answers: Record<string, string> = {};
    const given = (body.answers ?? {}) as Record<string, unknown>;
    for (const question of form.questions) {
      const value = optString(given[question.id]);
      if (question.required && !value) throw new HttpError(400, `"${question.label}" is required`);
      if (value && answerProblem(question, value)) throw new HttpError(400, `Invalid answer for ${question.label}`);
      if (value) answers[question.id] = value.slice(0, 5000);
    }
    const [row] = await db.insert(formResponses).values({ formId: form.id, answers }).returning({ id: formResponses.id });
    return { id: row.id };
  } catch (e) {
    if (ip) await refundAttempt('form', ip); // nothing was saved, so it does not count
    throw e;
  }
}

/** A new form's link: its name, or the name with a number after it when that link is taken. */
async function freeSlug(name: string) {
  const base = slugify(name) || 'form';
  const taken = new Set((await db.select({ slug: customForms.slug }).from(customForms).where(sql`${customForms.slug} like ${`${base}%`}`)).map((r) => r.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

async function formsApi(req: Request, method: Method, url: URL) {
  if (method === 'GET' && url.searchParams.has('slug')) {
    const [form] = await db.select().from(customForms).where(eq(customForms.slug, url.searchParams.get('slug') ?? ''));
    if (!form) throw new HttpError(404, 'This form does not exist');
    if (!form.isActive) throw new HttpError(410, 'This form is closed and no longer takes answers');
    return cached({ id: form.id, name: form.name, description: form.description, questions: form.questions } satisfies PublicForm, 30);
  }
  if (method === 'POST' && url.searchParams.has('submit')) return await submitForm(req, await readBody(req));

  const user = await requireUser(req, 'super_admin');
  if (method === 'GET') {
    const formId = url.searchParams.get('responses');
    if (formId) return UUID.test(formId) ? await db.select().from(formResponses).where(eq(formResponses.formId, formId)).orderBy(desc(formResponses.createdAt)) : [];
    const counts = new Map((await db.select({ formId: formResponses.formId, n: count() }).from(formResponses).groupBy(formResponses.formId)).map((r) => [r.formId, r.n]));
    return (await db.select().from(customForms).orderBy(asc(customForms.name))).map((f) => ({ ...f, responseCount: counts.get(f.id) ?? 0 }));
  }
  const body = await readBody(req);
  if (method === 'DELETE') {
    if (body.responseId !== undefined) {
      const responseId = needString(body.responseId, 'Response');
      const [gone] = UUID.test(responseId) ? await db.delete(formResponses).where(eq(formResponses.id, responseId)).returning() : [];
      if (!gone) throw new HttpError(404, 'Response not found');
      await audit(user, 'form.response_deleted', 'form', gone.formId, gone.answers);
      return gone;
    }
    const [gone] = await db.delete(customForms).where(eq(customForms.id, idOf(body, 'Form'))).returning(); // its responses go with it (on delete cascade)
    if (!gone) throw new HttpError(404, 'Form not found');
    await audit(user, 'form.deleted', 'form', gone.id, { name: gone.name, slug: gone.slug });
    return { ...gone, responseCount: 0 };
  }
  if (method === 'POST') {
    const name = needString(body.name, 'Name');
    const [row] = await db.insert(customForms).values({ name, slug: await freeSlug(name), description: optString(body.description) || null }).returning();
    await audit(user, 'form.created', 'form', row.id, undefined, { name, slug: row.slug });
    return { ...row, responseCount: 0 };
  }
  if (method !== 'PATCH') throw new HttpError(405, 'Method not allowed');
  const values: Partial<typeof customForms.$inferInsert> = {};
  if (body.name !== undefined) values.name = needString(body.name, 'Name');
  if (body.description !== undefined) values.description = optString(body.description) || null;
  if (body.isActive !== undefined) values.isActive = Boolean(body.isActive);
  if (body.questions !== undefined) values.questions = cleanQuestions(body.questions);
  const id = idOf(body, 'Form');
  const [row] = Object.keys(values).length ? await db.update(customForms).set(values).where(eq(customForms.id, id)).returning() : await db.select().from(customForms).where(eq(customForms.id, id));
  if (!row) throw new HttpError(404, 'Form not found');
  await audit(user, 'form.updated', 'form', row.id, undefined, { name: row.name, isActive: row.isActive, questions: row.questions.length });
  const [{ n }] = await db.select({ n: count() }).from(formResponses).where(eq(formResponses.formId, row.id));
  return { ...row, responseCount: n };
}

// ---------- Calling: admins keep the list, a coordinator sees and calls only the contacts given to them or added by them, one who only calls sees all and calls their own ----------

const MAX_CALL_IDS = 100;

/** A checked contact from the form or from a row of an imported file (everything but who calls them). */
export const contactValues = (body: Record<string, unknown>) => {
  const phones = phonesOf(optString(body.phone));
  for (const phone of phones) if (phone.replace(/\D/g, '').length < 6) throw new HttpError(400, `Phone "${phone}" is not a phone number`);
  if (!phones.length && !optString(body.personName) && !optString(body.companyName)) throw new HttpError(400, 'Enter a name, a company or a phone number');
  const applicationName = optString(body.applicationName) || null;
  const applicationLink = link(body.applicationLink, 'Application link', false);
  if (applicationLink && !applicationName) throw new HttpError(400, 'Enter the name of the application too');
  return {
    applicationName,
    applicationLink,
    companyName: optString(body.companyName) || null,
    personName: optString(body.personName),
    phone: phones.map(callNumber).join(' / '),
    email: optString(body.email) ? needEmail(body.email) : null,
    jobTitle: optString(body.jobTitle) || null,
    purpose: optString(body.purpose) || null,
    notes: optString(body.notes) || null,
  };
};

/** The card a contact goes in, or null for none. */
export async function cardOf(value: unknown) {
  const id = optString(value);
  if (!id) return null;
  const [row] = UUID.test(id) ? await db.select().from(callCards).where(eq(callCards.id, id)) : [];
  if (!row) throw new HttpError(404, 'Card not found');
  return row;
}

/** The coordinator a contact is given to: an active one, or null for nobody. */
async function callerOf(value: unknown) {
  const id = optString(value);
  if (!id) return null;
  const [row] = UUID.test(id) ? await db.select().from(coordinators).where(and(eq(coordinators.id, id), eq(coordinators.isActive, true))) : [];
  if (!row) throw new HttpError(400, 'Coordinator not found or inactive');
  return row;
}

/**
 * Who gets a new contact nobody was chosen for: the active coordinator who only calls (with several, whoever has the fewest contacts each time),
 * or nobody when there is none. Returns a function to call once per new contact.
 */
export async function callerInTurn(): Promise<() => { id: string; name: string } | null> {
  const callers = await db
    .select({ id: coordinators.id, name: coordinators.name, n: count(callContacts.id) })
    .from(coordinators)
    .leftJoin(callContacts, eq(callContacts.coordinatorId, coordinators.id))
    .where(and(eq(coordinators.isActive, true), eq(coordinators.callingOnly, true)))
    .groupBy(coordinators.id)
    .orderBy(asc(coordinators.name));
  return () => {
    const next = callers.reduce<(typeof callers)[number] | null>((least, c) => (!least || c.n < least.n ? c : least), null);
    if (next) next.n++;
    return next;
  };
}

/** The contact, when this person may call and change them: an admin anyone, a coordinator (also one who only calls) their own. */
export async function ownContact(user: AuthUser, id: string) {
  const mine = user.role === 'super_admin' ? undefined : eq(callContacts.coordinatorId, user.coordinatorId!);
  const [row] = UUID.test(id) ? await db.select().from(callContacts).where(and(eq(callContacts.id, id), mine)) : [];
  if (!row) throw new HttpError(404, 'Contact not found');
  return row;
}

/** Adds an entry to the contact's history and makes it their current state. */
async function recordCall(user: AuthUser, contactId: string, call: { outcome: CallOutcome; comment: string | null; followUpOn: string | null }, ticketId?: string) {
  const [, [row]] = await db.batch([
    db.insert(callLogs).values({ contactId, ...call, calledBy: user.name }),
    db
      .update(callContacts)
      .set({ status: call.outcome, followUpOn: call.followUpOn, lastComment: call.comment, lastCalledAt: new Date(), callCount: sql`${callContacts.callCount} + ${ticketId ? 0 : 1}`, ...(ticketId && { ticketId }) })
      .where(eq(callContacts.id, contactId))
      .returning(),
  ]);
  return row;
}

/** A session was booked from the Calling page: the contact becomes Booked and points at the ticket. A booking is not counted as another call. */
export async function markContactBooked(user: AuthUser, contactId: string, ticketId: string, comment: string) {
  const contact = await ownContact(user, contactId);
  await recordCall(user, contact.id, { outcome: 'booked', comment, followUpOn: null }, ticketId);
}

async function callsApi(req: Request, method: Method, url: URL) {
  if (method === 'GET') {
    const user = await requireUser(req);
    if (url.searchParams.has('cards')) return await db.select().from(callCards).orderBy(asc(callCards.createdAt), asc(callCards.name));
    const historyOf = url.searchParams.get('history');
    if (historyOf) {
      const [contact] = UUID.test(historyOf) ? await db.select({ id: callContacts.id }).from(callContacts).where(and(eq(callContacts.id, historyOf), ownedBy(user, callContacts.coordinatorId))) : [];
      if (!contact) throw new HttpError(404, 'Contact not found');
      return await db.select().from(callLogs).where(eq(callLogs.contactId, contact.id)).orderBy(desc(callLogs.createdAt));
    }
    return await db.select().from(callContacts).where(ownedBy(user, callContacts.coordinatorId)).orderBy(desc(callContacts.createdAt), asc(callContacts.personName));
  }
  const body = await readBody(req);

  // { action: 'log', id, outcome, comment, followUpOn }: what came of a call. Admins, or the coordinator the contact is given to.
  if (method === 'POST' && body.action === 'log') {
    const user = await requireCaller(req);
    const contact = await ownContact(user, needString(body.id, 'Contact'));
    const outcome = CALL_OUTCOMES.find((o) => o === body.outcome);
    if (!outcome) throw new HttpError(400, 'Choose how the call ended');
    const comment = optString(body.comment) || null;
    if (!comment && !CALL_COMMENT_OPTIONAL.includes(outcome)) throw new HttpError(400, 'Write a comment on how the call ended');
    if (comment && comment.length > MAX_CALL_COMMENT) throw new HttpError(400, `Keep the comment under ${MAX_CALL_COMMENT} characters`);
    const row = await recordCall(user, contact.id, { outcome, comment, followUpOn: day(body.followUpOn, 'Follow-up') });
    await audit(user, 'call.logged', 'call', contact.id, undefined, { name: contactTitle(contact), outcome: CALL_LABELS[outcome], comment });
    return row;
  }

  // A new contact: an admin gives it to anyone (nobody chosen: whoever only calls, see callerInTurn), a coordinator's own additions are theirs.
  if (method === 'POST' && body.action === undefined) {
    const user = await requireUser(req);
    const caller = (await callerOf(user.role === 'coordinator' ? user.coordinatorId : body.coordinatorId)) ?? (await callerInTurn())();
    const card = await cardOf(body.cardId);
    const [row] = await db.insert(callContacts).values({ ...contactValues(body), cardId: card?.id ?? null, coordinatorId: caller?.id ?? null }).returning();
    await audit(user, 'call.added', 'call', row.id, undefined, { name: contactTitle(row), coordinator: caller?.name ?? 'Nobody' });
    return row;
  }

  // Editing: an admin any contact and who calls them; a coordinator the details of their own (a name learned on the call), never who calls them.
  if (method === 'PATCH') {
    const user = await requireCaller(req);
    const before = await ownContact(user, idOf(body, 'Contact'));
    const coordinatorId = user.role === 'super_admin' ? ((await callerOf(body.coordinatorId))?.id ?? null) : before.coordinatorId;
    const cardId = body.cardId === undefined ? before.cardId : ((await cardOf(body.cardId))?.id ?? null);
    const values = { ...contactValues(body), coordinatorId, cardId };
    const [row] = await db.update(callContacts).set(values).where(eq(callContacts.id, before.id)).returning();
    const changed = (Object.keys(values) as (keyof typeof values)[]).filter((key) => values[key] !== before[key]);
    await audit(user, 'call.updated', 'call', row.id, Object.fromEntries(changed.map((key) => [key, before[key]])), Object.fromEntries(changed.map((key) => [key, values[key]])));
    return row;
  }

  const user = await requireUser(req, 'super_admin');

  // { action: 'card', name, id? }: a new card, or another name for one. { action: 'deleteCard', id }: its contacts stay, without a card.
  if (method === 'POST' && body.action === 'card') {
    const name = needString(body.name, 'Card name').slice(0, 80);
    const before = await cardOf(body.id);
    const [same] = await db.select({ id: callCards.id }).from(callCards).where(sql`lower(${callCards.name}) = lower(${name})`);
    if (same && same.id !== before?.id) throw new HttpError(409, `There is already a card called "${name}"`);
    const [row] = before ? await db.update(callCards).set({ name }).where(eq(callCards.id, before.id)).returning() : await db.insert(callCards).values({ name }).returning();
    await audit(user, before ? 'call.card_renamed' : 'call.card_created', 'call', row.id, before ? { name: before.name } : undefined, { name });
    return row;
  }
  if (method === 'POST' && body.action === 'deleteCard') {
    const [gone] = await db.delete(callCards).where(eq(callCards.id, idOf(body, 'Card'))).returning(); // its contacts' card_id is emptied (on delete set null)
    if (!gone) throw new HttpError(404, 'Card not found');
    await audit(user, 'call.card_deleted', 'call', gone.id, { name: gone.name });
    return gone;
  }

  // { action: 'assign', ids, coordinatorId }, { action: 'move', ids, cardId } and DELETE { ids }: for the rows ticked in the list.
  if (method === 'DELETE' || body.action === 'assign' || body.action === 'move') {
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    if (!ids.length || ids.length > MAX_CALL_IDS || !ids.every((id) => UUID.test(id))) throw new HttpError(400, `Choose between 1 and ${MAX_CALL_IDS} contacts at a time`);
    if (method === 'DELETE') {
      const gone = await db.delete(callContacts).where(inArray(callContacts.id, ids)).returning({ personName: callContacts.personName, companyName: callContacts.companyName, phone: callContacts.phone }); // their history goes with them (on delete cascade)
      await audit(user, 'call.deleted', 'call', null, { contacts: gone.map(contactTitle).join(', ') });
      return { count: gone.length };
    }
    if (body.action === 'move') {
      const card = await cardOf(body.cardId);
      const moved = await db.update(callContacts).set({ cardId: card?.id ?? null }).where(inArray(callContacts.id, ids)).returning({ id: callContacts.id });
      await audit(user, 'call.moved', 'call', card?.id ?? null, undefined, { card: card?.name ?? 'No card', contacts: moved.length });
      return { count: moved.length };
    }
    const caller = await callerOf(body.coordinatorId);
    const moved = await db.update(callContacts).set({ coordinatorId: caller?.id ?? null }).where(inArray(callContacts.id, ids)).returning({ id: callContacts.id });
    await audit(user, 'call.assigned', 'call', null, undefined, { coordinator: caller?.name ?? 'Nobody', contacts: moved.length });
    return { count: moved.length };
  }

  throw new HttpError(405, 'Method not allowed');
}

/** Which section a request is for: ?section= (after the rewrite) or the path itself (/api/workshops). */
export function sectionOf(url: URL): Section | undefined {
  const name = url.searchParams.get('section') ?? /^\/api\/([a-z]+)\/?$/.exec(url.pathname)?.[1];
  return SECTIONS.find((s) => s === name);
}

export function sectionApi(section: Section, req: Request, method: Method, url: URL) {
  if (section === 'forms') return formsApi(req, method, url);
  const run = { applications: applicationsApi, applets: appletsApi, workshops: workshopsApi, participants: participantsApi, calls: (r: Request, m: Method) => callsApi(r, m, url) }[section];
  return run(req, method);
}
