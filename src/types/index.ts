import type { InferSelectModel } from 'drizzle-orm';
import type { adminNotifications, applets, applications, auditLogs, bookings, callCards, callContacts, callLogs, clients, companies, coordinators, customForms, formResponses, modules, slotConfig, tickets, workshopParticipants, workshops } from '../../api/_schema';

// ---------- constants shared by the browser and the API ----------

export const ROLES = ['super_admin', 'coordinator'] as const;
export type Role = (typeof ROLES)[number];

export const TICKET_STATUSES = ['new', 'pending', 'follow_up', 'in_progress', 'completed', 'cancelled', 'rescheduled', 'no_show', 'none'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/**
 * `new` reads "Scheduled": every ticket is a booked session. These are also the choices of the consultant form's Consultation Status.
 * `none` is a blank status (a meeting that was held and has not been marked yet): its label is empty, so exports and the form leave it blank.
 */
export const STATUS_LABELS: Record<TicketStatus, string> = {
  new: 'Scheduled',
  pending: 'Pending',
  follow_up: 'Follow Up',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  rescheduled: 'Rescheduled',
  no_show: 'No Show',
  none: '',
};
/** A status as a person reads it in a list or a choice (the blank one reads "No status"). */
export const statusText = (status: TicketStatus) => STATUS_LABELS[status] || 'No status';
export const statusOf = (label: string) => TICKET_STATUSES.find((status) => STATUS_LABELS[status] === label);

/** Shortest reason (characters) accepted when a ticket's coordinator is replaced by another. */
export const MIN_REASON_LENGTH = 20;

/** Statuses after which a ticket needs no more work. */
export const CLOSED_STATUSES: readonly TicketStatus[] = ['completed', 'cancelled', 'no_show'];

export const BOOKING_MODES = ['online', 'offline'] as const;
export type BookingMode = (typeof BOOKING_MODES)[number];

export const PAYMENT_STATUSES = ['paid', 'unpaid', 'waived'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_LABELS: Record<PaymentStatus, string> = { paid: 'Paid', unpaid: 'Unpaid', waived: 'Waived' };

export const BOOKING_STATUSES = ['scheduled', 'completed', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** A Workshop ID starts with W (Workshop, Major) or E (Mini Session): W21, W-Pilot, E01 ... */
export const WORKSHOP_KINDS = ['workshop', 'mini'] as const;
export type WorkshopKind = (typeof WORKSHOP_KINDS)[number];
export const WORKSHOP_KIND_LABELS: Record<WorkshopKind, string> = { workshop: 'Workshop (Major)', mini: 'Mini Session' };
export const WORKSHOP_CODE = /^[WE]-?[A-Za-z0-9]\S*$/i; // W21, W-0001, W-Pilot, E01
export const kindOfCode = (code: string): WorkshopKind => (code.trim().toUpperCase().startsWith('E') ? 'mini' : 'workshop');
/** Suggestions for the participant's free-text status columns (anything else may be typed). */
export const PARTICIPANT_SUGGESTIONS = {
  mode: ['Offline', 'Online'],
  confirmationStatus: ['Confirmed', 'Unconfirmed'],
  attendance: ['Present', 'Not Present', 'Attended', 'No Show'],
  membership: ['Member', 'Non Member'],
  deploymentStatus: ['Deployed', 'In progress', 'Did not try'],
} as const;
/** How a call ended (Calling page). A contact's status is its last outcome, or 'new' before the first call. */
export const CALL_OUTCOMES = ['picked', 'no_answer', 'not_connected', 'call_back', 'interested', 'not_interested', 'wrong_number', 'booked'] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];
export type CallStatus = 'new' | CallOutcome;
export const CALL_LABELS: Record<CallStatus, string> = { new: 'Not called', picked: 'Picked', no_answer: 'Not picked', not_connected: 'Not connected', call_back: 'Call back', interested: 'Interested', not_interested: 'Not interested', wrong_number: 'Wrong number', booked: 'Booked' };
/** Nobody was spoken to, so there may be nothing to write down; every other outcome needs a comment. */
export const CALL_COMMENT_OPTIONAL: readonly CallOutcome[] = ['no_answer', 'not_connected', 'wrong_number'];
/** What a contact may be interested in: suggestions, any other text is fine. */
export const CALL_PURPOSES = ['Business Development', 'Research', 'Networking', 'Finding Suppliers', 'Educational Purpose'] as const;
/** A contact's numbers, one by one ("7350421076 / 8600810768" is two). */
export const phonesOf = (phone: string) => phone.split(/[/;,]/).map((p) => p.trim()).filter(Boolean);
/** A number as it is kept: a mobile as its 10 digits, anything else (a landline with its 0, a foreign number) as typed. */
export const callNumber = (phone: string) => {
  const digits = normalizePhone(phone);
  return digits && /^[6-9]/.test(digits) ? digits : phone;
};
/** Which contact it is, in a message or the audit log: their name, else their company, else their number. (The page itself leaves a missing name blank.) */
export const contactTitle = (c: { personName: string; companyName: string | null; phone: string }) => c.personName || c.companyName || c.phone;
export const MAX_CALL_COMMENT = 2000;

export const WORKSHOP_STATUSES = ['scheduled', 'completed', 'cancelled'] as const;
export type WorkshopStatus = (typeof WORKSHOP_STATUSES)[number];
export const WORKSHOP_STATUS_LABELS: Record<WorkshopStatus, string> = { scheduled: 'Scheduled', completed: 'Completed', cancelled: 'Cancelled' };

/** checkbox = several choices (saved as "A, B"), url = a web address. */
export const FIELD_TYPES = ['text', 'textarea', 'number', 'select', 'radio', 'checkbox', 'url'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
/** The field types that offer a list of options. */
export const CHOICE_TYPES: readonly FieldType[] = ['select', 'radio', 'checkbox'];

/** form_questions.form_type of the form clients fill in when booking. */
export const BOOKING_FORM = 'booking';
/** form_questions.form_type of the form staff fill in after the consultation. */
export const POST_CONSULTATION_FORM = 'post_consultation';

// ---------- JSON stored in jsonb columns ----------

/**
 * The star ratings (1-5) a client gives on the feedback page, stored in tickets.feedback_data under these keys.
 * `label` is the Excel header (columns U-X, the agreed format); `question` is what the client reads.
 */
export const FEEDBACK_FIELDS = [
  { key: 'understanding', label: 'Rate understanding level', question: 'Rate the understanding level of the consultant' },
  { key: 'solution', label: 'Rate solution/recommendation', question: 'Rate the solution / recommendation' },
  { key: 'value_addition', label: 'Rating of value addition', question: 'Rate the value addition' },
] as const;
/** feedback_data key of the client's "Additional Suggestions" (the fifth feedback field, free text, optional). */
export const FEEDBACK_COMMENTS = 'comments';
export const FEEDBACK_COMMENTS_LABEL = 'Additional Suggestions';
export const FEEDBACK_COMMENTS_HINT = 'Any suggestions or comments about your consultation experience?';
/** Longest feedback comment accepted. */
export const MAX_FEEDBACK_COMMENTS = 2000;

/** Fireflies recordings: a finished online session is looked for this many days, and Fireflies is not asked about it again within this many minutes. */
export const RECORDING_WINDOW_DAYS = 7;
export const RECORDING_RECHECK_MINUTES = 10;

/** One question on a module's booking or post-consultation form. */
export interface FormField {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  options: string[];
}

const question = (id: string, label: string, type: FieldType, required = false, options: string[] = []): FormField => ({ id, label, type, required, options });

/**
 * Why an answer does not fit its question, if it does not: a list question (select, radio, checkbox) only takes its own options and a
 * url question a web address. The booking form, the consultant form and the API share this.
 */
export function answerProblem(question: FormField, value: string): 'option' | 'url' | undefined {
  // An 'Other' option is an escape hatch into free text: any non-blank answer is accepted once it's offered.
  const freeform = question.options.includes('Other') && !!value;
  if ((question.type === 'select' || question.type === 'radio') && !question.options.includes(value) && !freeform) return 'option';
  if (question.type === 'checkbox' && !value.split(', ').every((option) => question.options.includes(option))) return 'option';
  if (question.type === 'url' && !/^https?:\/\/\S+$/i.test(value)) return 'url';
  return undefined;
}

/** What is wrong with each answer of a form (missing, or not fitting its question), by question id: the booking form and custom forms show these. */
export function answerErrors(questions: FormField[], answers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    questions.flatMap((q) => {
      const value = answers[q.id]?.trim() ?? '';
      const problem = value ? answerProblem(q, value) : undefined;
      return q.required && !value ? [[q.id, `${q.label} is required`]] : problem ? [[q.id, problem === 'url' ? `${q.label} must be a web address starting with http:// or https://` : `Choose a valid ${q.label}`]] : [];
    }),
  );
}

/**
 * Two of the consultant form's fields are not stored with its answers but on the ticket itself: the form shows and saves them from there
 * (the ticket's status and payment follow their own rules). Answer id -> the ticket field that PATCH /api/tickets takes.
 */
export const TICKET_FIELDS = { consultation_status: 'status', payment_status: 'paymentStatus' } as const;
/** Fields only an admin may change (payment is recorded by hand by an admin); coordinators do not see them on the form. */
export const ADMIN_ONLY_FIELDS: readonly string[] = ['payment_status'];

/**
 * The consultant form (post-consultation notes): one form, one Save button, saved in tickets.post_consultation_data. Used for any module
 * that has no post_consultation row in form_questions yet; admins can change it per module in the Form builder. Excel columns read these by id.
 * (Additional Suggestions is not here: the client gives it on the feedback form.)
 */
export const DEFAULT_POST_CONSULTATION_QUESTIONS: FormField[] = [
  question('primary_goal', 'Primary Goal', 'select', false, ['Exploring AI implementation for the first time', 'AI strategy and roadmap planning', 'Need help with a specific AI project/problem', 'Scaling existing AI solutions']),
  question('ai_use_area', 'AI Use Area', 'checkbox', false, ['Workflow Automation', 'Data Management', 'Content Creation', 'Lead Generation', 'Finance & Accounting', 'R&D', 'Customer Support', 'HR & Recruitment', 'Other']),
  question('ai_urgency', 'AI Urgency', 'select', false, ['1-3 Months', '3-6 Months', 'Flexible/still exploring', 'Not Yet Determined']),
  question('ai_budget', 'Estimated Budget for AI', 'select', false, ['0-10,000', '10,000-50,000', '50,000-2,00,000', '2,00,000+', 'Not Yet Determined']),
  question('data_storage', 'Primary Data Storage', 'select', false, ['Paper registers/notebooks', 'Mix paper + Unorganised files', 'Unorganised Excel', 'Excel/Sheets (Organized)', 'Cloud storage (Drive/OneDrive)', 'ERP/CRM System']),
  question('business_communication', 'Business Communication', 'select', false, ['Phone/in-person only', 'Whatsapp groups', 'Whatsapp + email', 'Google Workspace/Office 365']),
  question('order_tracking', 'Customer/Order Tracking', 'select', false, ['Paper diary/order book', 'Excel contact/order list', 'CRM Software', 'ERP System']),
  question('accounting_gst', 'Accounting & GST', 'select', false, ['Manual books/Excel', 'Tally (offline)', 'Tally (online/cloud)', 'Cloud accounting software', 'ERP integrated accounting']),
  question('project_management', 'Project/Work Management', 'select', false, ['To-do lists/Excel trackers', 'Email threads/verbal', 'Google Workspace/Office 365', 'Project management software']),
  question('inventory_tracking', 'Production/Inventory Tracking', 'select', false, ['NA', 'Manual logs/physical count', 'Excel trackers updated daily', 'Inventory management software', 'ERP integrated']),
  question('data_decisions', 'Data Usage in Decisions', 'select', false, ['Pure gut feeling/experience', 'Past records/intuition', 'Basic Excel reports', 'Dashboard/BI tools', 'Predictive analytics']),
  question('ai_tool_usage', 'Current AI Tool Usage', 'select', false, ['Never used AI tools', 'Aware of ChatGPT but not used', 'Tried ChatGPT/basic AI tools', 'Regular AI usage (content/analysis)', 'Advanced AI integration in workflow']),
  question('system_integration', 'System Integration', 'select', false, ['All systems isolated', 'Manual data transfer', 'Some API connections', 'Fully integrated systems']),
  question('process_automation', 'Process Automation', 'select', false, ['No automation anywhere', '1-2 tasks automated', 'Partial automation', 'Most processes automated']),
  question('attendance_payroll', 'Attendance & Payroll Management', 'select', false, ['NA(Solo Entrepreneur)', 'Manual registers & calculation', 'Excel-based attendance & payroll', 'Biometric + payroll software', 'Integrated HR system']),
  question('tech_adoption', 'New Tech Adoption Rate', 'select', false, ['Very slow/resistant', 'Open to new tools', 'Actively adopting new tools', 'Early adopter/tech-forward']),
  question('dashboard_tools', 'Dashboard Tools', 'select', false, ['No Dashboards', 'Excel Charts', 'Power BI/Tableau', 'Custom Dashboards']),
  question('meeting_query', 'Meeting Query', 'textarea'),
  question('meeting_solution', 'Meeting Solution', 'textarea'),
  question('ai_level', 'AI Implementation Level', 'select', false, ['None', 'A : Basic AI Use', 'B : Complex AI Use', 'D : Application Deployed and Using', 'E : Application Under Development', 'Need to Confirm']),
  question('time_cost_hours', 'Time Cost (hours)', 'number'),
  question('money_cost_inr', 'Money Cost (INR)', 'number'),
  question('time_span_minutes', 'Time Span (minutes)', 'number'),
  question('payment_status', 'Payment Status', 'select', false, ['Paid', 'Unpaid', 'Waived']),
  question('recording_link', 'Recording Link', 'url'),
  question('testimonial_link', 'Testimonial Link', 'url'),
  question('consultation_status', 'Consultation Status', 'select', false, ['Scheduled', 'Completed', 'Cancelled', 'No Show', 'Rescheduled', 'Pending', 'Follow Up']),
];

/** The Progress Report answer of Applet Setup: the applet's AI implementation level. */
export const PROGRESS_STAGES = ['None', 'A : Basic AI Use', 'B : Complex AI Use', 'C : Application Development', 'D : Application Deployed and Using', 'E : Application Under development', 'Need to Confirm', '#N/A'] as const;

/** The studio's named applications, offered on the Applet Setup consultant form; 'Other' on that field lets a consultant type one not listed here. */
export const APPLICATION_NAMES = [
  'Dispatch Flow',
  'TenderSetu',
  'GST Reconciliation',
  'Card Scanner',
  'Social Media Planner',
  'Digital Profile Creator',
  'Payment Followup Agent',
  'HR Studio',
  'Stocklist',
  'MiniCRM',
  'Compliance Calender',
  'AI Procurement Agent',
  'Production Saathi',
];

/**
 * The consultant form of Applet Setup: what is being built and how far it is. Its status and payment are the ticket's own, like on every consultant
 * form (the status is called "Applet Status" here). An admin can still change it per module in the Form builder.
 */
export const APPLET_POST_QUESTIONS: FormField[] = [
  question('application_name', 'Application Name', 'select', false, [...APPLICATION_NAMES, 'Other']),
  question('application_usecase', 'Application Use Case', 'textarea'),
  question('progress_report', 'Progress Report', 'select', false, [...PROGRESS_STAGES]),
  question('consultation_status', 'Applet Status', 'select', false, ['Scheduled', 'Completed', 'Cancelled', 'No Show', 'Rescheduled', 'Pending', 'Follow Up']),
  question('payment_status', 'Payment Status', 'select', false, ['Paid', 'Unpaid', 'Waived']),
];

/** The modules whose consultant form is not the default one, by slug (a form saved in the Form builder replaces either). */
const OWN_POST_QUESTIONS: Record<string, FormField[]> = { 'applet-setup': APPLET_POST_QUESTIONS };
export const hasOwnPostQuestions = (slug: string) => slug in OWN_POST_QUESTIONS;
export const defaultPostQuestions = (slug?: string) => (slug && OWN_POST_QUESTIONS[slug]) || DEFAULT_POST_CONSULTATION_QUESTIONS;

/** The modules a consultant can email the client the Pre-Development Brief from (ticket page and the admin dashboard's module cards). */
export const PRE_DEV_BRIEF_MODULES: readonly string[] = ['applet-setup', 'ai-consultation'];

/** One of the Pre-Development Brief's 18 numbered questions; `id` is its key in a ticket's pre_dev_brief_data and in the public form's answers. */
export interface PreDevBriefQuestion {
  id: string;
  q: string;
  hint: string;
}
export interface PreDevBriefSection {
  heading: string;
  questions: PreDevBriefQuestion[];
}

/** The Pre-Development Brief's 18 questions, grouped the way the source document (Pre-Development_Framework.docx) groups them. */
export const PRE_DEV_BRIEF_SECTIONS: PreDevBriefSection[] = [
  {
    heading: 'A. Users and access',
    questions: [
      { id: 'q1', q: 'Who will use this app?', hint: 'List every type of person who will log in (for example: owner, sales staff, dispatch clerk, customer, accountant). Include people who only view reports.' },
      { id: 'q2', q: 'What will each user type mainly do?', hint: 'One or two lines per user type: their main tasks in the app on a normal day.' },
      { id: 'q3', q: 'What can each user type do and NOT do?', hint: 'Think about who may create, edit, delete or approve records, see prices or money, and see other people’s data.' },
      { id: 'q4', q: 'How should users log in?', hint: 'Phone number with OTP, email and password, Google account, a shared login on one device, or no login for some users?' },
    ],
  },
  {
    heading: 'B. The core workflow',
    questions: [
      { id: 'q5', q: 'What is the ONE most important thing this app must do?', hint: 'If the app could do only one thing well, what would it be?' },
      { id: 'q6', q: 'Walk me through one complete task step-by-step.', hint: 'Use a real example from start to finish: who does what, in what order, which tools are used today (paper, Excel, WhatsApp), and what the final result is. Mention what is painful about it.' },
    ],
  },
  {
    heading: 'C. Features',
    questions: [
      { id: 'q7', q: 'What are the MUST-HAVE features for day one?', hint: 'Only features without which the app is useless on launch day. Keep this list short.' },
      { id: 'q8', q: 'What features would be nice to have later?', hint: 'Good ideas that can wait for a second version.' },
    ],
  },
  {
    heading: 'D. Data and integrations',
    questions: [
      { id: 'q9', q: 'What information needs to be stored?', hint: 'Customers, products, orders, invoices, photos, documents, and so on. Mention important fields (for example GST number, vehicle number) and any files that will be uploaded.' },
      { id: 'q10', q: 'Does the app need to connect to any external services?', hint: 'WhatsApp, SMS, email, payments (UPI, Razorpay), Tally, Google Sheets, maps, GST or e-invoice portals. Write “None” if not needed.' },
      { id: 'q11', q: 'Details about these integrations', hint: 'For each service above: what should happen, when, and who is involved. Skip if that answer was “None”.' },
    ],
  },
  {
    heading: 'E. Rules and automation',
    questions: [{ id: 'q12', q: 'Does anything need approval before it happens? What should happen automatically?', hint: 'Examples: discounts above a limit need owner approval; an invoice is sent automatically on dispatch; a payment reminder goes out after 7 days.' }],
  },
  {
    heading: 'F. Usage and budget',
    questions: [
      { id: 'q13', q: 'Where will users primarily use this app?', hint: 'Phone, desktop or tablet? Office, shop floor or on the road? Is internet slow or unreliable, and does the app need to work offline?' },
      { id: 'q14', q: 'Approximately how many people will use this app?', hint: 'Users today and in 12 months, and how many might use it at the same time.' },
      { id: 'q15', q: 'Do you have a monthly budget for this app?', hint: 'Running costs per month in ₹ (hosting, messaging, tools). “Zero, free tools only” is a valid answer.' },
    ],
  },
  {
    heading: 'G. Brand and success',
    questions: [
      { id: 'q16', q: 'Do you have existing branding or design preferences?', hint: 'Logo, brand colours, fonts, and examples of apps or websites you like or dislike.' },
      { id: 'q17', q: 'How will you know this app is working well for your business?', hint: 'Make it measurable: time saved per invoice, fewer errors, orders handled per day. Add today’s number if you know it.' },
      { id: 'q18', q: 'Anything else we should know?', hint: 'Deadlines, compliance needs, existing software, languages (English, Hindi, Marathi), or anything we did not ask.' },
    ],
  },
];

/** The Pre-Development Brief's App Details block, asked once before the 18 numbered questions. */
export const PRE_DEV_BRIEF_DETAILS: { id: string; label: string }[] = [
  { id: 'business_name', label: 'Business name' },
  { id: 'app_working_name', label: 'App working name' },
  { id: 'contact_person', label: 'Contact person and role' },
  { id: 'prepared_by', label: 'Prepared by' },
];

/** GET /predev/:token (public, no login): what the Pre-Development Brief page needs to show before the client fills it in. */
export interface PreDevBriefForm {
  brand: string;
  clientName: string;
  moduleName: string;
  ticketNumber: string;
}

/** Whether a ticket's Pre-Development Brief has been filled in (pass its pre_dev_brief_data). */
export const preDevBriefDone = (data: Record<string, string>) => Object.keys(data).length > 0;

/** slot_config.weekly_rules item: open hours on a weekday (0 = Sunday), times as "HH:mm" studio time. */
export interface WeeklyRule {
  day: number;
  start: string;
  end: string;
}

/** slot_config.date_overrides item: replaces the weekly rules for one date, or closes it. */
export interface DateOverride {
  date: string; // YYYY-MM-DD
  closed: boolean;
  start: string;
  end: string;
}

/** coordinators.availability: a coordinator's own hours, same shape as a service's. null = no personal limit (bookable whenever a service is open). */
export interface Availability {
  weeklyRules: WeeklyRule[];
  dateOverrides: DateOverride[];
}

/** tickets.internal_notes item. */
export interface InternalNote {
  text: string;
  author: string;
  at: string;
}

/** The studio's time zone: tz (IANA name) drives every calculation; label and offset are what people read. */
export interface StudioZone {
  tz: string;
  label: string;
  offset: string;
  locale: string; // how dates are written in emails, e.g. en-IN
}

/** app_settings rows, one key each. */
/** A gap the studio is closed at the same time every week (lunch, a half-day): on the weekdays listed (0 = Sunday ... 6 = Saturday), in studio time. */
export interface StudioBreak {
  label: string;
  days: number[];
  start: string; // HH:mm
  end: string;
}
/** A festival or leave: the studio is closed from `from` to `to`, both days included (the same date for a single day). YYYY-MM-DD. */
export interface Holiday {
  name: string;
  from: string;
  to: string;
}
/** When the studio is closed whatever a service's own hours say: no slot is offered or accepted for any service or coordinator. */
export interface Closures {
  breaks: StudioBreak[];
  holidays: Holiday[];
}

export interface AppSettings {
  brand: { name: string };
  apps_script_url: { url: string };
  venue: { address: string };
  notifications: { admin_email: string; send_confirmations: boolean; lead_time_hours: number }; // lead_time_hours: how long before a session the reminder goes out (0 = no reminders)
  timezone: StudioZone;
  closures: Closures;
}

/** The zones offered in Settings > Time zone. The studio's slot hours are read in the chosen zone. */
export const TIMEZONES: (StudioZone & { name: string })[] = [
  { tz: 'Asia/Kolkata', label: 'IST', offset: '+05:30', locale: 'en-IN', name: 'India (IST, UTC+05:30)' },
  { tz: 'Asia/Dubai', label: 'GST', offset: '+04:00', locale: 'en-GB', name: 'Dubai (GST, UTC+04:00)' },
  { tz: 'Asia/Singapore', label: 'SGT', offset: '+08:00', locale: 'en-GB', name: 'Singapore (SGT, UTC+08:00)' },
  { tz: 'Asia/Tokyo', label: 'JST', offset: '+09:00', locale: 'en-GB', name: 'Tokyo (JST, UTC+09:00)' },
  { tz: 'Europe/London', label: 'UK time', offset: '+00:00', locale: 'en-GB', name: 'London (GMT / BST)' },
  { tz: 'Europe/Berlin', label: 'CET', offset: '+01:00', locale: 'en-GB', name: 'Central Europe (CET / CEST)' },
  { tz: 'America/New_York', label: 'ET', offset: '-05:00', locale: 'en-US', name: 'New York (ET)' },
  { tz: 'UTC', label: 'UTC', offset: '+00:00', locale: 'en-GB', name: 'UTC' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  brand: { name: 'MCCIA Pune AI Studio' },
  apps_script_url: { url: '' },
  venue: { address: '' },
  notifications: { admin_email: '', send_confirmations: true, lead_time_hours: 24 },
  timezone: (({ tz, label, offset, locale }) => ({ tz, label, offset, locale }))(TIMEZONES[0]),
  // Lunch every day and Saturday afternoon, until an admin changes them (Slot manager > Breaks & holidays).
  closures: {
    breaks: [
      { label: 'Lunch', days: [0, 1, 2, 3, 4, 5, 6], start: '13:00', end: '14:00' },
      { label: 'Saturday afternoon', days: [6], start: '14:00', end: '16:00' },
    ],
    holidays: [],
  },
};

/** The settings anyone may read (GET /api/settings?public=1): what the public pages and every role need. */
export type PublicSettings = Pick<AppSettings, 'brand' | 'venue' | 'timezone'>;

// ---------- rows (defined once in api/_schema.ts) ----------

// Over the wire (JSON) Dates become ISO strings.
type WireValue<V> = V extends Date ? string : V;
type Wire<T> = { [K in keyof T]: WireValue<T[K]> };

/** The transcript is left out: it is long and has its own request (GET /api/tickets?transcript=<id>). */
export type Ticket = Omit<Wire<InferSelectModel<typeof tickets>>, 'transcript'>;
export type Client = Wire<InferSelectModel<typeof clients>>;
export type Coordinator = Wire<InferSelectModel<typeof coordinators>>;
export type Booking = Wire<InferSelectModel<typeof bookings>>;
export type Company = Wire<InferSelectModel<typeof companies>>;
/** A company with its numbers, for the admin Companies page (GET /api/clients?companies=1). */
export type CompanyRow = Company & { clientCount: number; bookingCount: number; lastBooking: string | null };
export type AdminNotification = Wire<InferSelectModel<typeof adminNotifications>>;
export type AuditLog = Wire<InferSelectModel<typeof auditLogs>>;
export type SlotConfig = Wire<InferSelectModel<typeof slotConfig>>;
export type Application = Wire<InferSelectModel<typeof applications>>;
export type Workshop = Wire<InferSelectModel<typeof workshops>>;
export type Participant = Wire<InferSelectModel<typeof workshopParticipants>>;
export type Applet = Wire<InferSelectModel<typeof applets>>;
export type CallCard = Wire<InferSelectModel<typeof callCards>>;
export type CallContact = Wire<InferSelectModel<typeof callContacts>>;
export type CallLog = Wire<InferSelectModel<typeof callLogs>>;
/** A form built from scratch in the Form builder, with how many answers it has had (GET /api/forms). */
export type CustomForm = Wire<InferSelectModel<typeof customForms>> & { responseCount: number };
export type FormResponse = Wire<InferSelectModel<typeof formResponses>>;
/** What the public page of a custom form shows (GET /api/forms?slug=...). */
export type PublicForm = Pick<CustomForm, 'id' | 'name' | 'description' | 'questions'>;
/** questions = the booking form, postQuestions = the post-consultation form (defaults when not customised). */
export type Module = Wire<InferSelectModel<typeof modules>> & { questions: FormField[]; postQuestions: FormField[] };

/** A booking together with its ticket (built in DataContext). */
export interface Session {
  booking: Booking;
  ticket: Ticket;
}

// ---------- API payloads ----------

/** The client fields collected on every booking and edited on the client profile. */
export interface ClientInput {
  companyName: string;
  personName: string;
  email: string;
  phone: string;
  jobTitle: string;
  scale: string;
  industry: string; // the form calls it "Sector" (the column kept its first name)
  udyamNo: string;
  acquisitionFrom: string;
  isMember: boolean;
  membershipId: string;
  district: string;
  gender: string;
  category: string;
  subSector: string;
  employmentRange: string; // a whole number
  onlinePresence: string;
}

export const BLANK_CLIENT: ClientInput = {
  companyName: '',
  personName: '',
  email: '',
  phone: '',
  jobTitle: '',
  scale: '',
  industry: '',
  udyamNo: '',
  acquisitionFrom: '',
  isMember: false,
  membershipId: '',
  district: '',
  gender: '',
  category: '',
  subSector: '',
  employmentRange: '',
  onlinePresence: '',
};

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Shortest password accepted for any login (admins and coordinators). */
export const MIN_PASSWORD_LENGTH = 8;

// The choices on the booking form (stored as the label).
export const ACQUISITION_OPTIONS = ['Whatsapp Group', 'Email Marketing', 'Word of Mouth', 'Helpline Reference', 'Cold Call', 'Walk-in', 'Referral', 'Social Media', 'Event', 'Other'] as const;
export const GENDER_OPTIONS = ['Male', 'Female', 'Other'] as const;
export const CATEGORY_OPTIONS = ['General', 'OBC', 'SC', 'ST'] as const;
export const SCALE_OPTIONS = ['Micro (Turnover less than INR 10Cr)', 'Small (Turnover less than INR 100 Cr)', 'Medium (Turnover less than INR 500 Cr)', 'Large (Turnover more than INR 500 Cr)'] as const;
export const SECTOR_OPTIONS = ['Manufacturing', 'Services', 'Agriculture', 'Others'] as const;
export const ONLINE_PRESENCE_OPTIONS = [
  'No website/social media/Google Business',
  'Google Business/Whatsapp Business',
  'Basic Website/ 2+ social platforms',
  'Professional website + social media',
  'E-commerce enabled website',
] as const;

export type ClientFieldType = 'text' | 'email' | 'tel' | 'number' | 'select' | 'member';
export interface ClientField {
  key: keyof ClientInput;
  label: string;
  type: ClientFieldType;
  required: boolean;
  options?: readonly string[];
  placeholder?: string;
}

/**
 * The 17 fixed booking-form fields, in the order clients see them and the Excel lists them. The admin cannot remove or change them
 * (the Form builder only adds questions below). `member` is the Member / Non-Member choice (clients.is_member); the Membership ID after it
 * is only asked of members. Everything that shows or exports client details reads this list.
 */
export const CLIENT_FIELDS: ClientField[] = [
  { key: 'companyName', label: 'Company Name', type: 'text', required: true },
  { key: 'udyamNo', label: 'UDYAM No', type: 'text', required: false },
  { key: 'personName', label: 'Person Name', type: 'text', required: true },
  { key: 'phone', label: 'Contact / Phone', type: 'tel', required: true, placeholder: '10-digit mobile number' },
  { key: 'email', label: 'Email ID', type: 'email', required: true },
  { key: 'isMember', label: 'Member / Non-Member', type: 'member', required: true },
  { key: 'membershipId', label: 'Membership ID', type: 'text', required: false },
  { key: 'acquisitionFrom', label: 'Acquisition From', type: 'select', required: true, options: ACQUISITION_OPTIONS },
  { key: 'district', label: 'District', type: 'text', required: true },
  { key: 'gender', label: 'Gender', type: 'select', required: true, options: GENDER_OPTIONS },
  { key: 'category', label: 'Category', type: 'select', required: true, options: CATEGORY_OPTIONS },
  { key: 'scale', label: 'Scale', type: 'select', required: true, options: SCALE_OPTIONS },
  { key: 'industry', label: 'Sector', type: 'select', required: true, options: SECTOR_OPTIONS },
  { key: 'subSector', label: 'Sub-Sector', type: 'text', required: true },
  { key: 'jobTitle', label: 'Job Title', type: 'text', required: true },
  { key: 'employmentRange', label: 'Employment Range', type: 'number', required: true },
  { key: 'onlinePresence', label: 'Online Presence', type: 'select', required: true, options: ONLINE_PRESENCE_OPTIONS },
];

/** A client detail as text (a client row or the form's values): "Member" / "Non-Member" for the member flag, empty when not given. */
type ClientLike = { [K in keyof ClientInput]?: ClientInput[K] | number | null };
export function clientText(client: ClientLike, key: keyof ClientInput) {
  const value = client[key];
  if (key === 'isMember') return value ? 'Member' : 'Non-Member';
  return value == null ? '' : String(value);
}

/** A 10-digit phone number from what was typed (spaces, dashes, +91 / 91 / 0 prefixes allowed), or null. */
export function normalizePhone(value: string): string | null {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^\d{10}$/.test(digits) ? digits : null;
}

/**
 * What is wrong with the client details on a booking (empty when fine). The browser and the API share this. `complete` (the default) asks for
 * every required field of CLIENT_FIELDS; a client already on file (their details are locked, or may predate the newer fields) is only held
 * to the basic contact details.
 */
export function validateClient(client: ClientInput, complete = true) {
  const errors: Partial<Record<keyof ClientInput, string>> = {};
  // The API passes whatever JSON it was sent: anything that is not text counts as empty.
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  if (!text(client.companyName)) errors.companyName = 'Company name is required';
  if (!text(client.personName)) errors.personName = 'Person name is required';
  if (!text(client.email)) errors.email = 'Email is required';
  else if (!EMAIL_PATTERN.test(text(client.email))) errors.email = 'Enter a valid email address';
  if (!text(client.phone)) errors.phone = 'Phone is required';
  else if (!normalizePhone(text(client.phone))) errors.phone = 'Enter a 10-digit phone number';
  if (!text(client.jobTitle)) errors.jobTitle = 'Job title is required';
  if (!complete) return errors;

  for (const { key, label, type, required, options } of CLIENT_FIELDS) {
    if (errors[key] || type === 'member') continue;
    const value = type === 'number' && typeof client[key] === 'number' ? String(client[key]) : text(client[key]); // a number field may arrive as a JSON number
    if (!value) {
      if (required) errors[key] = `${label} is required`;
    } else if (options && !options.includes(value)) errors[key] = `Choose a valid ${label}`;
    else if (key === 'employmentRange' && !/^\d{1,7}$/.test(value)) errors[key] = 'Enter a whole number';
  }
  return errors;
}

// ---------- importing tickets from a file (Tickets > Import) ----------

/** A field a file's column can be matched to; `label` is also the header the template uses. */
export interface ImportTarget {
  label: string;
  required: boolean;
}
/** The file as read (POST /api/excel/import, step "read"): its sheets, header row, rows as text, and which target each column probably is (null = not matched). */
export interface ImportRead {
  sheets: string[];
  sheet: number;
  headers: string[];
  rows: string[][];
  firstRow: number; // the row number (as Excel counts) of rows[0]
  mapping: (string | null)[];
  targets: ImportTarget[];
}
/** What a check (nothing saved) or a run of the import found. `row` is the row's number in the file. */
export interface ImportReport {
  ready: number; // rows that can be imported
  created: number; // tickets saved by this request (0 for a check)
  duplicates: number; // rows whose session is already in the app (same email, module and start time)
  failed: number;
  errors: { row: number; message: string }[]; // the first ones only
  warnings: string[];
  tickets: string[]; // the numbers of the first tickets saved
  upcomingOnline: number; // of the ready rows: online sessions still to come with no Meet link (they can get one)
  meetBookingIds: string[]; // the same, as the bookings this request saved (so the browser can ask for their links)
}
/** The most rows one file may have, and how many go in one request while importing. */
export const IMPORT_MAX_ROWS = 1500;
export const IMPORT_CHUNK = 100;
/** How many Meet links one request creates (each is a call to Google that takes a few seconds). */
export const MEET_CHUNK = 5;

/** Which columns of a sheet (0 = A) hold each field of a person to call: several phone columns are all kept, several name columns are joined. */
export type CallImportColumns = Record<'personName' | 'phone' | 'email' | 'companyName', number[]>;
export type CallImportPerson = Record<keyof CallImportColumns, string>;
export interface CallImportTab {
  name: string;
  include: boolean;
  headers: string[];
  columns: CallImportColumns;
  found: number;
  sample: CallImportPerson[]; // the first few
  skippedCount: number;
  skipped: { row: number; reason: string }[]; // the first ones only
}
/** What reading a file for a card of the Calling page found (POST /api/excel/import, section "calls"); after the import, what was added. */
export interface CallImportReport {
  tabs: CallImportTab[];
  ready: number; // people to add (or just added)
  duplicates: number; // already in this card, or in the file twice
  elsewhere: number; // of the ready ones: the number is also on the list outside this card
  noPhone: number;
  noName: number;
}

/** An admin login, as Settings > Team lists it (GET /api/auth/users). */
export interface AdminUser {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
}

/** One line of a client's coordinator history (GET /api/clients?history=<clientId>). */
export interface CoordinatorHistoryEntry {
  id: string;
  coordinator: string;
  from: string | null; // the coordinator they replaced, when it was a reassignment
  assignedBy: string;
  at: string;
  reason: string | null;
}

/** What the public booking page may see of a module (and the venue it shows for in-person sessions). */
export type PublicModule = Pick<Module, 'id' | 'slug' | 'name' | 'description' | 'color' | 'questions'> & { venue: string };
/** What a booking page's address answers for a module that is switched off (not a 404): the page says so and shows who to contact. */
export interface DisabledModule {
  disabled: true;
  contactEmail: string;
}

/** What the landing page lists: the live booking pages, and the studio address for its footer. */
export interface LandingData {
  modules: Pick<Module, 'id' | 'slug' | 'name' | 'description' | 'color'>[];
  venue: string;
}

/** A slot the studio offers, with the modes (online/offline) that still have room. No modes = fully booked. */
export interface SlotInfo {
  startsAt: string;
  endsAt: string;
  modes: BookingMode[];
}

/** One row of a coordinator's calendar (GET /api/slots?coordinator=): a slot they can still be booked in, or one of their sessions. */
export interface CoordinatorSlot {
  startsAt: string;
  endsAt: string;
  state: 'available' | 'booked';
  services: string[]; // available: the services that can still be booked in this slot
  booking?: { ticketId: string; ticketNumber: string; clientName: string; companyName: string; moduleName: string; mode: BookingMode; status: BookingStatus };
}

/**
 * What POST /api/bookings answers (200, nothing booked) when a client's own coordinator is busy at that time: the coordinators who are free
 * then. The client can book with one of them once (the company's coordinator does not change) or pick another time.
 */
export interface BookingConflict {
  coordinatorConflict: true;
  assignedCoordinator: { id: string; name: string };
  availableCoordinators: { id: string; name: string; color: string }[];
}

export interface BookingResult {
  bookingId: string;
  ticketId: string;
  ticketNumber: string;
}

/** What the public feedback page shows (GET /api/feedback/:token). */
export interface FeedbackForm {
  brand: string;
  clientName: string;
  moduleName: string;
  ticketNumber: string;
  sessionAt: string;
  zone: StudioZone;
}

/** One page of the audit log (GET /api/audit-logs): newest first, `nextCursor` asks for the next page. */
export interface AuditPage {
  logs: AuditLog[];
  nextCursor: string | null;
  actions: string[]; // every action in the log, for the filter
  people: string[]; // everyone who appears in it
}

export interface BookingSummary {
  id: string;
  ticketNumber: string;
  moduleName: string;
  clientName: string;
  startsAt: string;
  endsAt: string;
  mode: BookingMode;
  meetingLink: string | null;
  venue: string;
  clientEmail: string; // partly hidden: ab***@example.com
  confirmationEmail: boolean; // whether the studio sends confirmation emails
}
