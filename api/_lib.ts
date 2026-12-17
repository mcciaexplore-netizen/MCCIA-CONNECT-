import { and, eq, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { db } from '../src/lib/db.js';
import { passwordStamp, verifyToken, readCookie, SESSION_COOKIE } from './_auth.js';
import { appSettings, auditLogs, coordinators, formQuestions, modules, users } from './_schema.js';
import { BOOKING_FORM, CHOICE_TYPES, defaultPostQuestions, DEFAULT_SETTINGS, EMAIL_PATTERN, MIN_PASSWORD_LENGTH, POST_CONSULTATION_FORM, FIELD_TYPES, ROLES, type AppSettings, type FieldType, type FormField, type Role } from '../src/types/index.js';

export { db };

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ---------- request helpers ----------

type Handler = (req: Request, url: URL) => Promise<unknown>;

/** Wraps per-method handlers into a Vercel web handler. Return data (sent as JSON) or a Response. */
export function handler(methods: Partial<Record<'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', Handler>>) {
  return {
    async fetch(req: Request) {
      const run = methods[req.method as keyof typeof methods];
      if (!run) return Response.json({ error: 'Method not allowed' }, { status: 405 });
      try {
        const result = await run(req, new URL(req.url));
        return result instanceof Response ? result : Response.json(result);
      } catch (e) {
        if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
        console.error(e);
        return Response.json({ error: 'Server error' }, { status: 500 });
      }
    },
  };
}

/**
 * A public answer the CDN may keep for `seconds` (and serve a little longer while it fetches a fresh one), so most visitors get it
 * from a server near them instead of from the database. Only for data that is the same for everybody.
 */
export const cached = (data: unknown, seconds: number) =>
  Response.json(data, { headers: { 'Cache-Control': `public, s-maxage=${seconds}, stale-while-revalidate=${seconds}` } });

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // falls through to the error below
  }
  throw new HttpError(400, 'Invalid request body');
}

/** Trimmed non-empty string, or a 400 naming the field. */
export function needString(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${label} is required`);
  return value.trim();
}

export function optString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function needEmail(value: unknown): string {
  const email = needString(value, 'Email').toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw new HttpError(400, 'Enter a valid email address');
  return email;
}

/** A new password: at least MIN_PASSWORD_LENGTH characters. It is stored exactly as typed (the login does not trim either). */
export function needPassword(value: unknown, label = 'Password'): string {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${label} is required`);
  if (value.length < MIN_PASSWORD_LENGTH) throw new HttpError(400, `${label} must be at least ${MIN_PASSWORD_LENGTH} characters`);
  return value;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Postgres unique_violation (e.g. duplicate email). Drizzle wraps the driver's error, so the code may be on `cause`. */
export function isUniqueViolation(e: unknown): boolean {
  const code = (error: unknown) => (error as { code?: string } | undefined)?.code;
  return code(e) === '23505' || code((e as { cause?: unknown } | undefined)?.cause) === '23505';
}

/** Validated client columns from a ClientInput-shaped object (booking form, add client, edit client). */
export function parseClient(raw: unknown) {
  const c = (raw ?? {}) as Record<string, unknown>;
  const isMember = Boolean(c.isMember);
  const employment = String(c.employmentRange ?? '').trim();
  if (employment && !/^\d{1,7}$/.test(employment)) throw new HttpError(400, 'Employment range must be a whole number');
  return {
    district: optString(c.district) || null,
    gender: optString(c.gender) || null,
    category: optString(c.category) || null,
    subSector: optString(c.subSector) || null,
    employmentRange: employment ? Number(employment) : null,
    onlinePresence: optString(c.onlinePresence) || null,
    companyName: needString(c.companyName, 'Company name'),
    personName: needString(c.personName, 'Contact name'),
    email: needEmail(c.email),
    phone: needString(c.phone, 'Phone'),
    jobTitle: optString(c.jobTitle) || null,
    scale: optString(c.scale) || null,
    industry: optString(c.industry) || null,
    udyamNo: optString(c.udyamNo) || null,
    acquisitionFrom: optString(c.acquisitionFrom) || null,
    isMember,
    membershipId: (isMember && optString(c.membershipId)) || null,
  };
}

/** The site's address as the browser reached it (Vercel passes the host on), for links in emails. */
export function siteOrigin(req: Request) {
  const url = new URL(req.url);
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host;
  const proto = req.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  return `${proto}://${host}`;
}

// ---------- auth ----------

export interface Actor {
  name: string;
  role: string;
}

export interface AuthUser extends Actor {
  id: string; // users.id
  email: string;
  role: Role;
  coordinatorId: string | null; // coordinators.id, for coordinators
  callingOnly: boolean; // a coordinator who only calls: sees what an admin sees, and changes nothing but their own contacts (see requireUser)
}

export const VIEW_ONLY = 'Your account is view only. You can change only your own numbers on the Calling page.';

/** The signed-in staff member behind the session cookie, or null (also for public callers). */
export async function getUser(req: Request): Promise<AuthUser | null> {
  const claims = verifyToken(readCookie(req, SESSION_COOKIE));
  if (!claims) return null;

  // The database has the last word, so deactivating someone cuts access immediately. One query: the login and, for a coordinator, their record.
  const [found] = await db
    .select({ row: users, coordinator: coordinators })
    .from(users)
    .leftJoin(coordinators, eq(coordinators.authUserId, users.id))
    .where(and(eq(users.id, claims.userId), eq(users.isActive, true)));
  const row = found?.row;
  if (!row || !(ROLES as readonly string[]).includes(row.role)) return null;
  if (claims.pv !== passwordStamp(row.passwordHash)) return null; // the password changed since this session began

  const user: AuthUser = { id: row.id, email: row.email, role: row.role, name: row.name, coordinatorId: null, callingOnly: false };
  if (row.role === 'coordinator') {
    if (!found.coordinator?.isActive) return null;
    user.coordinatorId = found.coordinator.id;
    user.name = found.coordinator.name;
    user.callingOnly = found.coordinator.callingOnly;
  }
  return user;
}

/**
 * The signed-in person, for the few changes a calling-only coordinator may make too: logging a call, editing their own contact, their own
 * password. Everything else goes through requireUser, which refuses them any change, so a new endpoint is closed to them unless it uses this.
 */
export async function requireCaller(req: Request): Promise<AuthUser> {
  const user = await getUser(req);
  if (!user) throw new HttpError(401, 'Sign in required');
  return user;
}

/** The signed-in person (with one of these roles, when given). Somebody who is calling-only may only read. */
export async function requireUser(req: Request, ...roles: Role[]): Promise<AuthUser> {
  const user = await requireCaller(req);
  if (user.callingOnly && req.method !== 'GET') throw new HttpError(403, VIEW_ONLY);
  if (roles.length && !roles.includes(user.role)) throw new HttpError(403, 'You do not have access to this');
  return user;
}

/** Who sees everybody's records: admins, and a calling-only coordinator (who cannot change them). */
export const seesAll = (user: AuthUser) => user.role === 'super_admin' || user.callingOnly;

/** For reading what only admins and calling-only coordinators see (companies, applets, workshops ...). */
export async function requireViewer(req: Request): Promise<AuthUser> {
  const user = await requireUser(req);
  if (!seesAll(user)) throw new HttpError(403, 'You do not have access to this');
  return user;
}

/** WHERE clause for READING: a coordinator's own rows; whoever sees everything gets no filter. What someone may change is checked separately. */
export function ownedBy(user: AuthUser, column: PgColumn) {
  return seesAll(user) ? undefined : eq(column, user.coordinatorId!);
}

// ---------- audit & settings ----------

export async function audit(actor: Actor, action: string, entityType: string, entityId: string | null, oldValue?: Record<string, unknown>, newValue?: Record<string, unknown>) {
  await db.insert(auditLogs).values({ entityType, entityId, action, oldValue: oldValue ?? null, newValue: newValue ?? null, doneByName: actor.name, role: actor.role });
}

/** With no ticket left at all every number series begins again (TKT-0001, APP-0001 ...). Called after anything that deletes tickets. */
export async function restartTicketNumbersIfNone() {
  await db.execute(sql`update public.ticket_counters set last_number = 0 where not exists (select 1 from tickets)`);
}

/** app_settings merged over the defaults, so every key is always present. */
export async function loadSettings(): Promise<AppSettings> {
  const rows = await db.select().from(appSettings);
  const settings: AppSettings = structuredClone(DEFAULT_SETTINGS);
  for (const row of rows) {
    if (row.key in settings) Object.assign(settings[row.key as keyof AppSettings], row.value);
  }
  return settings;
}

/** One form's questions by module id (the first row wins if a module has duplicates). */
async function loadQuestions(formType: string) {
  const rows = await db.select().from(formQuestions).where(eq(formQuestions.formType, formType));
  const byModule = new Map<string, FormField[]>();
  for (const row of rows) if (!byModule.has(row.moduleId)) byModule.set(row.moduleId, row.questions);
  return byModule;
}

export const loadBookingQuestions = () => loadQuestions(BOOKING_FORM);

/** Returns a lookup: a module's post-consultation questions, or its default form when it has none saved (Applet Setup has its own, see types). */
export async function loadPostQuestions() {
  const [byModule, all] = await Promise.all([loadQuestions(POST_CONSULTATION_FORM), db.select({ id: modules.id, slug: modules.slug }).from(modules)]);
  const slugOf = new Map(all.map((m) => [m.id, m.slug]));
  return (moduleId: string) => byModule.get(moduleId) ?? defaultPostQuestions(slugOf.get(moduleId));
}

/** A name as a link part: "Skill Training!" -> "skill-training". */
export const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** A form's questions as the Form builder sends them, checked (throws a 400 naming the problem). */
export function cleanQuestions(raw: unknown): FormField[] {
  if (!Array.isArray(raw)) throw new HttpError(400, 'Questions must be a list');
  return raw.map((item) => {
    const f = (item ?? {}) as Record<string, unknown>;
    if (!FIELD_TYPES.includes(f.type as FieldType)) throw new HttpError(400, 'Invalid question type');
    const options = Array.isArray(f.options) ? f.options.map((o) => String(o).trim()).filter(Boolean) : [];
    if (CHOICE_TYPES.includes(f.type as FieldType) && !options.length) throw new HttpError(400, `"${optString(f.label)}" needs at least one option`);
    // A checkbox answer is saved as "A, B", so an option may not contain a comma.
    if (f.type === 'checkbox' && options.some((o) => o.includes(','))) throw new HttpError(400, `"${optString(f.label)}": checkbox options cannot contain commas`);
    return { id: needString(f.id, 'Question id'), label: needString(f.label, 'Question'), type: f.type as FieldType, required: Boolean(f.required), options };
  });
}
