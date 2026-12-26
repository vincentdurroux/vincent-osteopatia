import { createClient } from '@supabase/supabase-js';
import { Client, ClientNote, Invoice, CalendarEvent, EventType, GoogleReview, ClinicalNoteDraftItem, GiftCard } from '../types';

// Default Supabase project credentials as robust production fallback
const DEFAULT_SUPABASE_URL = 'https://lnlemynayesjduntoran.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxubGVteW5heWVzamR1bnRvcmFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNDAyMDgsImV4cCI6MjA4MjkxNjIwOH0.3b9fFgeWTXen1fsOO0xMdM5Fd3PTxYs41UxlPapo0ZU';

// Note: Vite bundler requires explicit static property access (import.meta.env.VITE_...)
const metaEnv = (import.meta as any).env || {};

export const supabaseUrl = 
  metaEnv.VITE_SUPABASE_URL ||
  metaEnv.SUPABASE_URL ||
  metaEnv.NEXT_PUBLIC_SUPABASE_URL ||
  (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_URL) ||
  (typeof process !== 'undefined' && process.env?.SUPABASE_URL) ||
  DEFAULT_SUPABASE_URL;

export const supabaseAnonKey = 
  metaEnv.VITE_SUPABASE_ANON_KEY ||
  metaEnv.SUPABASE_ANON_KEY ||
  metaEnv.SUPABASE_PUBLISHABLE_KEY ||
  metaEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof process !== 'undefined' && process.env?.SUPABASE_ANON_KEY) ||
  DEFAULT_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = !!(supabaseUrl && supabaseAnonKey);

if (typeof window !== 'undefined' && isSupabaseConfigured) {
  try {
    const legacyKeysToPurge = ['vincent_osteo_clients', 'vincent_osteo_notes', 'vincent_osteo_invoices', 'vincent_osteo_events'];
    legacyKeysToPurge.forEach(k => localStorage.removeItem(k));
  } catch {}
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true },
    })
  : null;

// Track last Supabase write status for UI diagnostics
export let lastSupabaseStatus: {
  lastAction?: string;
  success?: boolean;
  error?: string;
  timestamp?: string;
} = {};

// ==========================================
// DATA INITIALIZATION & LOCAL STORAGE HELPERS
// ==========================================
export function capitalizeFirstName(str: string): string {
  if (!str) return '';
  return str
    .trim()
    .toLowerCase()
    .split(/([\s-]+)/)
    .map(part => part ? part.charAt(0).toUpperCase() + part.slice(1) : '')
    .join('');
}

// No mock data: empty defaults
const mockClients: Client[] = [];
const mockNotes: ClientNote[] = [];
const mockInvoices: Invoice[] = [];
const mockEvents: CalendarEvent[] = [];

// Known legacy mock IDs to purge from any browser localStorage cache
const LEGACY_MOCK_IDS = new Set([
  'c1', 'c2', 'c3', 'c4',
  'n1', 'n2', 'n3', 'n4',
  'i1', 'i2', 'i3', 'i4', 'i5', 'i_h1', 'i_h2', 'i_h3', 'i_h4', 'i_h5', 'i_h6',
  'e1', 'e2', 'e3'
]);

// Persistent tombstones so deleted entities stay deleted even across remote syncs
export const addDeletedTombstone = (entity: string, key?: string | null) => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined' || !key) return;
  try {
    const storageKey = `vincent_osteo_deleted_${entity}`;
    const raw = localStorage.getItem(storageKey);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.includes(key)) {
      list.push(key);
      localStorage.setItem(storageKey, JSON.stringify(list));
    }
  } catch {}
};

export const isDeletedTombstone = (entity: string, ...keys: (string | undefined | null)[]): boolean => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return false;
  try {
    const storageKey = `vincent_osteo_deleted_${entity}`;
    const raw = localStorage.getItem(storageKey);
    if (!raw) return false;
    const list: string[] = JSON.parse(raw);
    return keys.some(k => k && list.includes(k));
  } catch {
    return false;
  }
};

export const removeDeletedTombstone = (entity: string, ...keys: (string | undefined | null)[]) => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const storageKey = `vincent_osteo_deleted_${entity}`;
    const raw = localStorage.getItem(storageKey);
    if (!raw) return;
    const list: string[] = JSON.parse(raw);
    const toRemove = new Set(keys.filter(Boolean));
    const filtered = list.filter(k => !toRemove.has(k));
    localStorage.setItem(storageKey, JSON.stringify(filtered));
  } catch {}
};

// Helper to load or initialize from LocalStorage (bypassed entirely when Supabase is configured)
const loadLocal = <T>(key: string, seed: T[] = []): T[] => {
  if (isSupabaseConfigured) return [];
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return seed;
  const data = localStorage.getItem(`vincent_osteo_${key}`);
  if (!data) {
    if (seed.length > 0) {
      localStorage.setItem(`vincent_osteo_${key}`, JSON.stringify(seed));
    }
    return seed;
  }
  try {
    const parsed = JSON.parse(data);
    if (Array.isArray(parsed)) {
      const cleaned = parsed.filter((item: any) => {
        if (!item) return false;
        if (LEGACY_MOCK_IDS.has(item.id)) return false;
        if (isDeletedTombstone(key, item.id, item.invoiceNumber, item.invoice_number, item.name)) return false;
        return true;
      });
      return cleaned as T[];
    }
    return parsed;
  } catch {
    return seed;
  }
};

const saveLocal = <T>(_key: string, _data: T[]) => {
  if (isSupabaseConfigured) return;
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`vincent_osteo_${_key}`, JSON.stringify(_data));
  } catch {}
};

// ==========================================
// COLUMN MAPPERS (HANDLES BOTH SNAKE_CASE & CAMELCASE)
// ==========================================

export function mapClientFromDB(c: any): Client {
  let firstName = c.firstName || c.first_name || c.firstname || c.prenom || c.prenom_patient || c.prenomPatient || '';
  let lastName = c.lastName || c.last_name || c.lastname || c.nom || c.nom_patient || c.nomPatient || '';

  const rawName = c.name || c.full_name || c.fullName || c.fullname || c.client_name || c.clientName || c.clientname || c.patient_name || c.patientName || '';

  if ((!firstName || !lastName) && rawName) {
    const parts = String(rawName).trim().split(/\s+/);
    lastName = lastName || parts[0] || '';
    firstName = firstName || parts.slice(1).join(' ') || '';
  }

  if (lastName) lastName = lastName.trim().toUpperCase();
  if (firstName) firstName = capitalizeFirstName(firstName);

  let finalName = `${lastName} ${firstName}`.trim();
  if (!finalName || finalName.toLowerCase() === 'patient sans nom' || finalName.toLowerCase() === 'sans nom') {
    finalName = 'Patient sans nom';
  }

  return {
    id: String(c.id),
    firstName: firstName || '',
    lastName: lastName || '',
    name: finalName,
    dni: c.dni || c.nie || c.nif || c["dni"] || '',
    email: c.email || '',
    phone: c.phone || c.telephone || c.tel || '',
    birthDate: c.birthDate || c.birth_date || c.birthdate || c.date_de_naissance || c.date_naissance || '',
    address: c.address || c.adresse || '',
    createdAt: c.createdAt || c.created_at || new Date().toISOString(),
    lastSessionAt: c.lastSessionAt || c.last_session_at,
    defaultDiscount: c.defaultDiscount !== undefined ? Number(c.defaultDiscount) : (c.default_discount !== undefined ? Number(c.default_discount) : undefined),
    profileNote: c.profileNote || c.profile_note || c.remarque || c.note || '',
    hasBono: Boolean(
      (c.hasBono || c.has_bono || false) &&
        Number(
          c.bonoSessionsRemaining !== undefined
            ? c.bonoSessionsRemaining
            : c.bono_sessions_remaining !== undefined
            ? c.bono_sessions_remaining
            : 0
        ) > 0
    ),
    bonoType: c.bonoType || c.bono_type || '',
    bonoSessionsRemaining: Math.max(
      0,
      Number(
        c.bonoSessionsRemaining !== undefined
          ? c.bonoSessionsRemaining
          : c.bono_sessions_remaining !== undefined
          ? c.bono_sessions_remaining
          : 0
      )
    ),
    bonoRedeemedDates: c.bonoRedeemedDates || c.bono_redeemed_dates || [],
  };
}

export function mapNoteFromDB(n: any): ClientNote {
  return {
    id: String(n.id),
    clientId: String(n.clientId || n.client_id || n.clientid || ''),
    date: n.date || n.created_at || new Date().toISOString(),
    motif: n.motif || '',
    anamnese: n.anamnese || '',
    treatment: n.treatment || '',
    content: n.content || `Anamnèse :\n${n.anamnese || ''}\n\nTraitement :\n${n.treatment || ''}`,
    category: n.category || 'treatment',
    eventId: n.eventId || n.event_id || undefined,
    isBonoRedeemed: Boolean(n.isBonoRedeemed || n.is_bono_redeemed || false),
    bonoType: n.bonoType || n.bono_type || undefined,
  };
}

const INVOICE_PAYMENT_DATES_KEY = 'vincent_osteo_invoice_payment_dates';

function getStoredInvoicePaymentDate(id?: string, invoiceNumber?: string): string | undefined {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return undefined;
  try {
    const raw = localStorage.getItem(INVOICE_PAYMENT_DATES_KEY);
    if (!raw) return undefined;
    const map = JSON.parse(raw);
    if (id && map[id]) return String(map[id]).split('T')[0];
    if (invoiceNumber && map[invoiceNumber]) return String(map[invoiceNumber]).split('T')[0];
  } catch {}
  return undefined;
}

function setStoredInvoicePaymentDate(id?: string, invoiceNumber?: string, paymentDate?: string | null) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(INVOICE_PAYMENT_DATES_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const cleanPayDate = paymentDate ? String(paymentDate).split('T')[0] : undefined;
    if (cleanPayDate) {
      if (id) map[id] = cleanPayDate;
      if (invoiceNumber) map[invoiceNumber] = cleanPayDate;
    } else {
      if (id) delete map[id];
      if (invoiceNumber) delete map[invoiceNumber];
    }
    localStorage.setItem(INVOICE_PAYMENT_DATES_KEY, JSON.stringify(map));
  } catch {}
}

function stripAccentsLower(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isTokenCloseMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 3) return false;
  // Allow single insertion/deletion/substitution (e.g. "fehr" vs "feher")
  let i = 0;
  let j = 0;
  let diffs = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      diffs++;
      if (diffs > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  return diffs + (a.length - i) + (b.length - j) <= 1;
}

function looksLikeClientNameDescription(desc: string, clientName?: string): boolean {
  if (!clientName || !clientName.trim()) return false;
  const normDesc = stripAccentsLower(desc);
  const normClient = stripAccentsLower(clientName);
  if (!normDesc || !normClient) return false;

  // If the description contains explicit service/treatment keywords, keep it as a service description
  const serviceKeywords = [
    'osteopat',
    'bono',
    'sesion',
    'seance',
    'session',
    'tarjeta',
    'regalo',
    'cadeau',
    'gift',
    'consulta',
    'massage',
    'masaje',
    'domicil',
    'urgenc',
    'suivi',
    'seguimiento',
    'bilan',
    'forfait',
    'paquete',
    'tratamiento',
    'terapia',
    'fisioterap',
    'pediatr',
    'embaraz',
    'grossesse',
    'deport',
    'sport',
  ];
  if (serviceKeywords.some(kw => normDesc.includes(kw))) {
    return false;
  }

  if (normDesc === normClient) return true;

  const descTokens = normDesc.split(' ').filter(t => t.length >= 2);
  const clientTokens = normClient.split(' ').filter(t => t.length >= 2);
  if (descTokens.length === 0 || clientTokens.length === 0) return false;

  const matchedTokens = descTokens.filter(dt =>
    clientTokens.some(ct => isTokenCloseMatch(dt, ct))
  );
  // If most or all tokens of the description match the patient's name (e.g. "FEHR Mate" vs "FEHER Mate"), it's the patient's name
  return matchedTokens.length >= Math.min(descTokens.length, clientTokens.length) && matchedTokens.length / descTokens.length >= 0.6;
}

export function normalizeInvoiceDescription(desc?: string, clientName?: string): string {
  const trimmed = (desc || '').trim();
  if (!trimmed) return "Sesión de osteopatía";

  const lower = stripAccentsLower(trimmed);

  // Preserve Gift Card invoice descriptions
  if (lower.includes('tarjeta') || lower.includes('regalo') || lower.includes('cadeau') || lower.includes('gift')) {
    return trimmed;
  }

  // Standardize Bono deductions (0 EUR sessions deducted from a Bono)
  const isBonoDeduction =
    lower.includes('decompt') ||
    lower.includes('descontad') ||
    lower.includes('deducid') ||
    lower.includes('deducted') ||
    lower.includes('redemption');
  if (isBonoDeduction && (lower.includes('bono') || lower.includes('sesion') || lower.includes('seance') || lower.includes('session'))) {
    return "Sesión de osteopatía (descontada del Bono)";
  }

  // Standardize Bono package purchases so they always clearly include "osteopatía"
  if (
    lower.includes('bono 5') ||
    (lower.includes('bono') && (lower.includes('5 sesion') || lower.includes('5 seance') || lower.includes('5 session') || /\b5\b/.test(lower)))
  ) {
    return "Bono 5 sesiones de osteopatía";
  }
  if (
    lower.includes('bono 3') ||
    (lower.includes('bono') && (lower.includes('3 sesion') || lower.includes('3 seance') || lower.includes('3 session') || /\b3\b/.test(lower)))
  ) {
    return "Bono 3 sesiones de osteopatía";
  }
  if (lower.includes('bono') && !lower.includes('osteopat')) {
    return `${trimmed} de osteopatía`;
  }

  // Standardize generic French/English session titles to Spanish for invoices
  if (
    lower === 'seance d osteopathie' ||
    lower === 'seance dosteopathie' ||
    lower === 'consultation d osteopathie' ||
    lower === 'consultation dosteopathie' ||
    lower === 'osteopathy session' ||
    lower === 'sesion de osteopatia'
  ) {
    return "Sesión de osteopatía";
  }

  // Never display the patient's name as the service description
  if (looksLikeClientNameDescription(trimmed, clientName)) {
    return "Sesión de osteopatía";
  }

  return trimmed;
}

export function mapInvoiceFromDB(i: any): Invoice {
  let rawAmount = Number(i.amount);
  const desc = (i.description || '').toLowerCase();
  const label = (i.discountLabel || i.discount_label || '').toLowerCase();

  // Auto-recover purchase invoice amount if it was previously zeroed out by a bug
  // (e.g. Bono package purchases of 160 € / 250 € where "Générer la facture" was clicked)
  const isBonoPurchaseDesc = (desc.includes('forfait') && desc.includes('bono')) || 
                             desc.includes('bono ostéopathie') || 
                             desc.includes('bono osteopat') ||
                             (desc.includes('bono') && !desc.includes('décompt') && !desc.includes('decompt') && !desc.includes('descontad') && !desc.includes('deducid') && !desc.includes('deducted'));
  if ((isNaN(rawAmount) || rawAmount === 0) && isBonoPurchaseDesc) {
    if (desc.includes('5') || label.includes('5')) {
      rawAmount = 250;
    } else if (desc.includes('3') || label.includes('3')) {
      rawAmount = 160;
    }
  }

  const isZeroAmount = isNaN(rawAmount) || rawAmount === 0;

  // A Bono redemption is STRICTLY a 0 € deduction without payment.
  // Invoices with amount > 0 (such as Bono purchase of 160 € or 250 €) are NEVER redemptions!
  const isRedemption = Boolean(
    isZeroAmount && (
      i.isBonoRedemption ||
      i.is_bono_redemption ||
      i.paymentMethod === 'not_applicable' ||
      i.payment_method === 'not_applicable' ||
      (i.discountType === 'bono' && isZeroAmount) ||
      (i.discount_type === 'bono' && isZeroAmount) ||
      (desc.includes('décomptée') || desc.includes('decomptée') || desc.includes('décompté') || desc.includes('decompté') || desc.includes('descontad') || desc.includes('deducid'))
    )
  );

  const finalAmount = isRedemption ? 0 : (isNaN(rawAmount) ? 0 : rawAmount);
  const invId = String(i.id);
  const rawInvNum = String(i.invoiceNumber || i.invoice_number || i.invoicenumber || '').trim();
  const invNum = isRedemption
    ? (rawInvNum && !rawInvNum.startsWith('BONO-') ? rawInvNum : '')
    : (rawInvNum || `FAC-${i.id}`);
  const status = i.status || 'paid';
  const resolvedClientName = i.clientName || i.client_name || i.clientname || '';

  const rawLang = String(i.language || '');
  const embeddedPaymentDate = rawLang.includes('|pay:') ? rawLang.split('|pay:')[1]?.trim() : undefined;
  const rawPayDate =
    i.paymentDate ||
    i.payment_date ||
    i.paymentdate ||
    embeddedPaymentDate ||
    getStoredInvoicePaymentDate(invId, invNum) ||
    undefined;
  const normalizedPayDate = status === 'pending' ? undefined : (rawPayDate ? String(rawPayDate).split('T')[0] : undefined);
  const normalizedDate = i.date ? String(i.date).split('T')[0] : new Date().toISOString().split('T')[0];

  if (normalizedPayDate) {
    setStoredInvoicePaymentDate(invId, invNum, normalizedPayDate);
  }

  return {
    id: invId,
    invoiceNumber: invNum,
    clientId: String(i.clientId || i.client_id || i.clientid || ''),
    clientName: resolvedClientName,
    date: normalizedDate,
    paymentDate: normalizedPayDate,
    amount: finalAmount,
    originalAmount: i.originalAmount !== undefined ? Number(i.originalAmount) : (i.original_amount !== undefined ? Number(i.original_amount) : (isRedemption ? 60 : finalAmount)),
    discountAmount: i.discountAmount !== undefined ? Number(i.discountAmount) : (i.discount_amount !== undefined ? Number(i.discount_amount) : (isRedemption ? 60 : undefined)),
    discountType: i.discountType || i.discount_type || (isRedemption ? 'bono' : undefined),
    discountLabel: i.discountLabel || i.discount_label || (isRedemption ? 'Décompté sur Bono' : undefined),
    status,
    paymentMethod: (() => {
      if (isRedemption) return 'not_applicable';
      const rawCamelPm = i.paymentMethod ? String(i.paymentMethod) : '';
      const rawSnakePm = i.payment_method || i.paymentmethod ? String(i.payment_method || i.paymentmethod) : '';
      if (rawSnakePm === 'gift_card' || rawSnakePm === 'not_applicable' || rawSnakePm === 'bono') {
        return rawSnakePm as Invoice['paymentMethod'];
      }
      return (rawCamelPm || rawSnakePm || 'card') as Invoice['paymentMethod'];
    })(),
    description: normalizeInvoiceDescription(i.description, resolvedClientName),
    language: 'es',
    quantity: Number(i.quantity) || 1,
    noteId: i.noteId || i.note_id || undefined,
    eventId: i.eventId || i.event_id || i.noteId || i.note_id || undefined,
    isBonoRedemption: isRedemption,
  };
}

/**
 * Sorts invoices by date (descending by default: most recent first).
 * If dates are equal, breaks ties with invoice number descending.
 */
export function sortInvoicesByDate(invoicesList: Invoice[], ascending: boolean = false): Invoice[] {
  return [...invoicesList].sort((a, b) => {
    const timeA = a.date ? new Date(a.date).getTime() : 0;
    const timeB = b.date ? new Date(b.date).getTime() : 0;
    if (timeA !== timeB) {
      return ascending ? timeA - timeB : timeB - timeA;
    }
    const numA = parseInt(String(a.invoiceNumber || '').match(/\d+$/)?.[0] || '0', 10);
    const numB = parseInt(String(b.invoiceNumber || '').match(/\d+$/)?.[0] || '0', 10);
    return ascending ? numA - numB : numB - numA;
  });
}

function prepareDescriptionWithMeta(
  description?: string,
  eventType?: EventType,
  googleEventId?: string,
  clientName?: string
): string {
  const clean = (description || '')
    .replace(/\[eventType:[a-z]+\]/gi, '')
    .replace(/\[type:[a-z]+\]/gi, '')
    .replace(/\[gcalId:[^\]]+\]/gi, '')
    .replace(/\[clientName:[^\]]+\]/gi, '')
    .trim();
  const tags: string[] = [];
  const resolvedType: EventType = eventType === 'blocked' ? 'blocked' : 'appointment';
  tags.push(`[eventType:${resolvedType}]`);
  if (googleEventId) {
    tags.push(`[gcalId:${googleEventId}]`);
  }
  if (clientName && resolvedType === 'appointment') {
    const safeClientName = clientName.replace(/[\[\]\r\n]/g, ' ').trim();
    if (safeClientName) {
      tags.push(`[clientName:${safeClientName}]`);
    }
  }
  if (tags.length > 0) {
    return clean ? `${clean}\n${tags.join(' ')}` : tags.join(' ');
  }
  return clean;
}

export function mapEventFromDB(e: any): CalendarEvent {
  const rawDesc = e.description || e.notes || e.note || '';
  let eventType: EventType | undefined = e.eventType || e.event_type || e.type;
  let googleEventId: string | undefined = e.googleEventId || e.google_event_id || undefined;
  let metaClientName: string | undefined;

  if (rawDesc) {
    if (!eventType) {
      const match = rawDesc.match(/\[eventType:([a-z]+)\]/i) || rawDesc.match(/\[type:([a-z]+)\]/i);
      if (match && match[1]) {
        const parsed = match[1].toLowerCase();
        eventType = parsed === 'appointment' ? 'appointment' : 'blocked';
      }
    }
    if (!googleEventId) {
      const gcalMatch = rawDesc.match(/\[gcalId:([^\]]+)\]/i);
      if (gcalMatch && gcalMatch[1]) {
        googleEventId = gcalMatch[1].trim();
      }
    }
    const clientNameMatch = rawDesc.match(/\[clientName:([^\]]+)\]/i);
    if (clientNameMatch && clientNameMatch[1]) {
      metaClientName = clientNameMatch[1].trim();
    }
  }

  const cleanDesc = rawDesc
    .replace(/\[eventType:[a-z]+\]/gi, '')
    .replace(/\[type:[a-z]+\]/gi, '')
    .replace(/\[gcalId:[^\]]+\]/gi, '')
    .replace(/\[clientName:[^\]]+\]/gi, '')
    .trim();
  const summaryStr = e.summary || e.title || e.intitule || '';

  if (!eventType) {
    if (
      e.clientId ||
      e.client_id ||
      e.clientid ||
      e.patient_id ||
      e.patientId ||
      metaClientName ||
      googleEventId
    ) {
      eventType = 'appointment';
    } else {
      const lowerSummary = summaryStr.toLowerCase().trim();
      if (
        !summaryStr ||
        [
          'rdv patient',
          'rendez-vous',
          'cita',
          'appointment',
          'sesión de osteopatía',
          "séance d'ostéopathie",
          'osteopathy session',
        ].includes(lowerSummary)
      ) {
        eventType = 'appointment';
      } else {
        eventType = 'blocked';
      }
    }
  } else if (eventType !== 'appointment') {
    eventType = 'blocked';
  }

  const hasClient = Boolean(e.clientId || e.client_id || e.clientid || e.patient_id || e.patientId);
  const resolvedClientName =
    eventType === 'blocked'
      ? undefined
      : e.clientName ||
        e.client_name ||
        e.clientname ||
        e.patient_name ||
        e.patientName ||
        metaClientName ||
        (hasClient ? undefined : summaryStr || undefined);

  return {
    id: String(e.id),
    summary: summaryStr,
    description: cleanDesc,
    start: e.start || e.start_time || e.startTime || '',
    end: e.end || e.end_time || e.endTime || '',
    clientId: hasClient ? (e.clientId || e.client_id || e.clientid || e.patient_id || e.patientId) : undefined,
    clientName: resolvedClientName,
    eventType: eventType || 'appointment',
    googleEventId,
    isGoogleEvent: Boolean(googleEventId || e.isGoogleEvent),
  };
}

export function mapReviewFromDB(r: any): GoogleReview {
  return {
    id: String(r.id),
    author: r.author || '',
    initials: r.initials || '',
    date: Number(r.date) || Date.now(),
    rating: Number(r.rating) || 5,
    text: r.text || '',
    created_at: r.created_at,
  };
}


// ==========================================
// RESILIENT SELF-HEALING DATABASE EXECUTOR
// ==========================================

/**
 * Extracts a missing column name from PostgreSQL / PostgREST error messages.
 * Examples:
 * - 'column "dni" of relation "clients" does not exist'
 * - "Could not find the 'dni' column of 'clients' in the schema cache"
 * - "Could not find the column 'payment_date' of 'invoices' in the schema cache"
 * - 'column "birth_date" does not exist'
 * - 'column invoices.payment_date does not exist'
 */
function extractMissingColumn(errorMsg: string): string | null {
  if (!errorMsg) return null;
  const match1 = errorMsg.match(/column ["']?([a-zA-Z0-9_]+)["']? of relation/i);
  if (match1 && match1[1]) return match1[1];

  const match2 = errorMsg.match(/Could not find the (?:column )?['"‘]([a-zA-Z0-9_]+)['"’]/i);
  if (match2 && match2[1]) return match2[1];

  const match2b = errorMsg.match(/Could not find the ['"‘]([a-zA-Z0-9_]+)['"’] column/i);
  if (match2b && match2b[1]) return match2b[1];

  const match3 = errorMsg.match(/column ["']?([a-zA-Z0-9_]+)["']? does not exist/i);
  if (match3 && match3[1]) return match3[1];

  const match4 = errorMsg.match(/column [a-zA-Z0-9_]+\.([a-zA-Z0-9_]+) does not exist/i);
  if (match4 && match4[1]) return match4[1];

  const match5 = errorMsg.match(/schema cache lookup failed for column ["']?([a-zA-Z0-9_]+)["']?/i);
  if (match5 && match5[1]) return match5[1];

  return null;
}

/**
 * Finds the corresponding key in payload regardless of snake_case or camelCase.
 */
function findMatchingKey(payload: Record<string, any>, col: string): string | null {
  if (col in payload) return col;
  const colClean = col.toLowerCase().replace(/_/g, '');
  for (const k of Object.keys(payload)) {
    if (k.toLowerCase().replace(/_/g, '') === colClean) return k;
  }
  return null;
}

/**
 * Formats a sequential invoice number as FAC-YYYY-0001 (4-digit zero-padded).
 */
function formatSequentialInvoiceNumber(year: number, seq: number): string {
  return `FAC-${year}-${String(seq).padStart(4, '0')}`;
}

/**
 * Executes an insert or upsert operation with automated self-healing retry.
 * If Supabase complains about non-existent columns in the table, it removes the missing column
 * and retries automatically until successful.
 */
async function executeResilientInsert(
  table: string,
  candidatePayloads: Record<string, any>[]
): Promise<{ data: any | null; error: any | null; success: boolean }> {
  if (!isSupabaseConfigured || !supabase) {
    return { data: null, error: new Error('Supabase client not initialized'), success: false };
  }

  let lastError: any = null;

  for (const initialPayload of candidatePayloads) {
    let currentPayload = { ...initialPayload };
    let attempts = 0;
    const maxAttempts = Object.keys(currentPayload).length + 4;

    while (attempts < maxAttempts) {
      attempts++;
      try {
        // Try insert with .select() (array returned, never throws PGRST116)
        const res = await supabase.from(table).insert(currentPayload).select();
        if (!res.error) {
          const rowData = (res.data && res.data.length > 0) ? res.data[0] : currentPayload;
          lastSupabaseStatus = {
            lastAction: `Insert ${table}`,
            success: true,
            timestamp: new Date().toISOString(),
          };
          return { data: rowData, error: null, success: true };
        }

        // If insert failed, inspect error details and auto-heal
        if (res.error) {
          lastError = res.error;
          const fullMsg = [res.error.message, res.error.details, res.error.hint].filter(Boolean).join(' ');

          // 1. Missing column error -> strip column & retry
          const missingCol = extractMissingColumn(fullMsg);
          if (missingCol) {
            const keyToDelete = findMatchingKey(currentPayload, missingCol);
            if (keyToDelete && keyToDelete in currentPayload) {
              console.warn(`[Supabase Auto-Heal] Column "${keyToDelete}" does not exist in "${table}". Stripping and retrying.`);
              delete currentPayload[keyToDelete];
              continue;
            }
          }

          // 2. Try plain insert without .select() if it was an RLS policy issue with select
          if (fullMsg.includes('row-level security') || res.error.code === 'PGRST116' || res.error.code === '42501') {
            const plainRes = await supabase.from(table).insert(currentPayload);
            if (!plainRes.error) {
              lastSupabaseStatus = {
                lastAction: `Plain insert ${table}`,
                success: true,
                timestamp: new Date().toISOString(),
              };
              return { data: currentPayload, error: null, success: true };
            }
          }

          // 3. UUID or syntax error -> strip offending ID/FK columns and retry
          const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
          if (fullMsg.includes('invalid input syntax for type uuid') || fullMsg.includes('22P02')) {
            let strippedAny = false;
            if (currentPayload.client_id && typeof currentPayload.client_id === 'string' && !UUID_REGEX.test(currentPayload.client_id)) {
              console.warn(`[Supabase Auto-Heal] client_id "${currentPayload.client_id}" is not a valid UUID. Stripping.`);
              delete currentPayload.client_id;
              strippedAny = true;
            }
            if (currentPayload.clientId && typeof currentPayload.clientId === 'string' && !UUID_REGEX.test(currentPayload.clientId)) {
              console.warn(`[Supabase Auto-Heal] clientId "${currentPayload.clientId}" is not a valid UUID. Stripping.`);
              delete currentPayload.clientId;
              strippedAny = true;
            }
            if (currentPayload.note_id && typeof currentPayload.note_id === 'string' && !UUID_REGEX.test(currentPayload.note_id)) {
              delete currentPayload.note_id;
              strippedAny = true;
            }
            if (currentPayload.noteId && typeof currentPayload.noteId === 'string' && !UUID_REGEX.test(currentPayload.noteId)) {
              delete currentPayload.noteId;
              strippedAny = true;
            }
            if ('id' in currentPayload && typeof currentPayload.id === 'string' && !UUID_REGEX.test(currentPayload.id)) {
              console.warn(`[Supabase Auto-Heal] id "${currentPayload.id}" is not a valid UUID. Regenerating UUID.`);
              currentPayload.id = crypto.randomUUID();
              strippedAny = true;
            }
            if (strippedAny) continue;
          }

          // 4. Foreign key violation -> strip foreign key column & retry
          if (fullMsg.includes('foreign key constraint') || res.error.code === '23503') {
            let strippedFk = false;
            if ('client_id' in currentPayload) { delete currentPayload.client_id; strippedFk = true; }
            if ('clientId' in currentPayload) { delete currentPayload.clientId; strippedFk = true; }
            if ('note_id' in currentPayload) { delete currentPayload.note_id; strippedFk = true; }
            if ('noteId' in currentPayload) { delete currentPayload.noteId; strippedFk = true; }
            if (strippedFk) continue;
          }

          // 5. ID type mismatch (e.g. integer primary key) -> try without id if generated
          if (fullMsg.includes('invalid input syntax for type integer') || fullMsg.includes('invalid input syntax for type bigint')) {
            if ('id' in currentPayload) {
              console.warn(`[Supabase Auto-Heal] Table "${table}" uses integer IDs. Stripping string UUID and retrying.`);
              delete currentPayload.id;
              continue;
            }
          }

          // 6. Duplicate key / primary key violation
          if (fullMsg.includes('duplicate key') || res.error.code === '23505') {
            // If invoice number collision: query actual max for this year from DB to guarantee the next sequential number
            if (table === 'invoices' && (fullMsg.includes('invoiceNumber') || fullMsg.includes('invoice_number') || fullMsg.includes('invoices_invoiceNumber_key') || fullMsg.includes('invoices_invoice_number_key'))) {
              const rawNum = String(currentPayload.invoiceNumber || currentPayload.invoice_number || '').trim();
              const yearMatch = rawNum.match(/^FAC-(\d{4})-/i);
              const year = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getFullYear();
              const yearPattern = new RegExp(`^FAC-${year}-(\\d+)$`, 'i');
              let maxNum = 0;
              try {
                const { data: dbInvs } = await supabase.from('invoices').select('invoiceNumber, invoice_number');
                for (const r of dbInvs || []) {
                  const candidate = String(r.invoiceNumber || r.invoice_number || '').trim();
                  const m = candidate.match(yearPattern);
                  if (m) {
                    const val = parseInt(m[1], 10);
                    if (val > maxNum) maxNum = val;
                  }
                }
              } catch {}
              const curMatch = rawNum.match(yearPattern);
              const curVal = curMatch ? parseInt(curMatch[1], 10) : 0;
              const nextVal = formatSequentialInvoiceNumber(year, Math.max(maxNum + 1, curVal + 1));
              console.warn(`[Supabase Auto-Heal] Invoice number collision on ${rawNum}. Retrying with ${nextVal}`);
              currentPayload.invoiceNumber = nextVal;
              currentPayload.invoice_number = nextVal;
              continue;
            }

            // Primary key id collision
            if (fullMsg.includes('_pkey') || fullMsg.includes('key (id)=')) {
              currentPayload.id = crypto.randomUUID();
              console.warn(`[Supabase Auto-Heal] Primary key collision on ${table}. Retrying with new UUID.`);
              continue;
            }

            try {
              const targetId = currentPayload.id || initialPayload.id;
              if (targetId) {
                const updRes = await supabase.from(table).update(currentPayload).eq('id', targetId).select();
                if (!updRes.error && updRes.data && updRes.data.length > 0) {
                  return { data: updRes.data[0] || currentPayload, error: null, success: true };
                }
              }
            } catch {
              // ignore
            }
          }

          // 7. Not-null constraint violation -> check if alternate case exists in payload
          if (fullMsg.includes('not-null constraint') || res.error.code === '23502') {
            const notNullColMatch = fullMsg.match(/null value in column ["']?([a-zA-Z0-9_]+)["']?/i);
            if (notNullColMatch && notNullColMatch[1]) {
              const neededCol = notNullColMatch[1];
              const matchingExistingKey = findMatchingKey(currentPayload, neededCol);
              if (matchingExistingKey && matchingExistingKey !== neededCol) {
                console.warn(`[Supabase Auto-Heal] Supplying ${neededCol} from ${matchingExistingKey} to satisfy not-null constraint.`);
                currentPayload[neededCol] = currentPayload[matchingExistingKey];
                continue;
              }
            }
          }

          // 8. Check constraint violation on invoices.paymentMethod (DB check allows only card/cash/transfer/null; payment_method holds extended methods like gift_card / not_applicable)
          if (res.error.code === '23514' || fullMsg.includes('check constraint')) {
            if (table === 'invoices' && fullMsg.includes('paymentMethod') && currentPayload.paymentMethod !== null) {
              console.warn(`[Supabase Auto-Heal] paymentMethod "${currentPayload.paymentMethod}" rejected by check constraint. Nulling camelCase paymentMethod and keeping payment_method.`);
              currentPayload.paymentMethod = null;
              continue;
            }
          }

          // Non-recoverable error for this payload, break to next candidate payload
          break;
        }
      } catch (err: any) {
        lastError = err;
        break;
      }
    }
  }

  lastSupabaseStatus = {
    lastAction: `Insert ${table}`,
    success: false,
    error: lastError?.message || 'Database error',
    timestamp: new Date().toISOString(),
  };

  return { data: null, error: lastError, success: false };
}

/**
 * Executes an update operation with automated self-healing retry.
 */
async function executeResilientUpdate(
  table: string,
  id: string,
  candidatePayloads: Record<string, any>[]
): Promise<{ data: any | null; error: any | null; success: boolean }> {
  if (!isSupabaseConfigured || !supabase) {
    return { data: null, error: new Error('Supabase client not initialized'), success: false };
  }

  let lastError: any = null;

  for (const initialPayload of candidatePayloads) {
    let currentPayload = { ...initialPayload };
    let attempts = 0;
    const maxAttempts = Object.keys(currentPayload).length + 4;

    while (attempts < maxAttempts) {
      attempts++;
      try {
        const res = await supabase.from(table).update(currentPayload).eq('id', id).select();
        if (!res.error) {
          if (res.data && res.data.length > 0) {
            lastSupabaseStatus = {
              lastAction: `Update ${table}`,
              success: true,
              timestamp: new Date().toISOString(),
            };
            return { data: res.data[0], error: null, success: true };
          }

          // Zero rows updated by id -> try matching by invoiceNumber / invoice_number if table is invoices
          if (table === 'invoices' && (currentPayload.invoiceNumber || currentPayload.invoice_number)) {
            const invNum = currentPayload.invoiceNumber || currentPayload.invoice_number;
            const resByNum = await supabase.from(table).update(currentPayload).or(`invoiceNumber.eq.${invNum},invoice_number.eq.${invNum}`).select();
            if (!resByNum.error && resByNum.data && resByNum.data.length > 0) {
              lastSupabaseStatus = {
                lastAction: `Update ${table} by number`,
                success: true,
                timestamp: new Date().toISOString(),
              };
              return { data: resByNum.data[0], error: null, success: true };
            }
          }
        }

        if (res.error) {
          lastError = res.error;
          const fullMsg = [res.error.message, res.error.details, res.error.hint].filter(Boolean).join(' ');

          const missingCol = extractMissingColumn(fullMsg);
          if (missingCol) {
            const keyToDelete = findMatchingKey(currentPayload, missingCol);
            if (keyToDelete && keyToDelete in currentPayload) {
              console.warn(`[Supabase Auto-Heal] Column "${keyToDelete}" does not exist in "${table}". Stripping and retrying update.`);
              delete currentPayload[keyToDelete];
              continue;
            }
          }

          // Plain update without select (RLS)
          if (fullMsg.includes('row-level security') || res.error.code === 'PGRST116' || res.error.code === '42501') {
            const plainRes = await supabase.from(table).update(currentPayload).eq('id', id);
            if (!plainRes.error) {
              return { data: { id, ...currentPayload }, error: null, success: true };
            }
          }

          // Foreign key constraint violation on update
          if (fullMsg.includes('foreign key constraint') || res.error.code === '23503') {
            let stripped = false;
            if ('client_id' in currentPayload) { delete currentPayload.client_id; stripped = true; }
            if ('clientId' in currentPayload) { delete currentPayload.clientId; stripped = true; }
            if ('note_id' in currentPayload) { delete currentPayload.note_id; stripped = true; }
            if ('noteId' in currentPayload) { delete currentPayload.noteId; stripped = true; }
            if (stripped) continue;
          }

          // Check constraint violation on invoices.paymentMethod during update
          if (res.error.code === '23514' || fullMsg.includes('check constraint')) {
            if (table === 'invoices' && fullMsg.includes('paymentMethod') && currentPayload.paymentMethod !== null) {
              console.warn(`[Supabase Auto-Heal] Update paymentMethod "${currentPayload.paymentMethod}" rejected by check constraint. Nulling camelCase paymentMethod and keeping payment_method.`);
              currentPayload.paymentMethod = null;
              continue;
            }
          }

          // Fallback matching by invoice_number if id update failed
          if (currentPayload.invoice_number || currentPayload.invoiceNumber) {
            const invNum = currentPayload.invoice_number || currentPayload.invoiceNumber;
            const resByNum = await supabase.from(table).update(currentPayload).eq('invoice_number', invNum).select();
            if (!resByNum.error && resByNum.data && resByNum.data.length > 0) {
              return { data: resByNum.data[0], error: null, success: true };
            }
          }

          break;
        }
      } catch (err: any) {
        lastError = err;
        break;
      }
    }
  }

  // If update did not find the row (e.g. was never inserted remotely), attempt resilient insert
  try {
    const insertPayload = candidatePayloads[0];
    const insertRes = await executeResilientInsert(table, [{ id, ...insertPayload }]);
    if (insertRes.success && insertRes.data) {
      return insertRes;
    }
  } catch {
    // ignore
  }

  lastSupabaseStatus = {
    lastAction: `Update ${table}`,
    success: false,
    error: lastError?.message || 'Update error',
    timestamp: new Date().toISOString(),
  };

  return { data: null, error: lastError, success: false };
}

// ==========================================
// SQL SCRIPT FOR SUPABASE SETUP & UPGRADE
// ==========================================
export const SUPABASE_SQL_SETUP = `-- ==============================================================================
-- SCRIPT ULTIMATE / FAIL-SAFE D'INITIALISATION SUPABASE
-- À exécuter dans Supabase : Menu gauche > SQL Editor > New query > Run
-- ==============================================================================

-- 1. TABLE DES PATIENTS (CLIENTS)
CREATE TABLE IF NOT EXISTS public.clients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    first_name TEXT,
    last_name TEXT,
    dni TEXT,
    email TEXT,
    phone TEXT,
    birth_date TEXT,
    address TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_session_at TIMESTAMPTZ,
    default_discount NUMERIC DEFAULT 0,
    profile_note TEXT
);

DO $$
BEGIN
    BEGIN ALTER TABLE public.clients ADD COLUMN first_name TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN last_name TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN dni TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN email TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN phone TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN birth_date TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN address TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN created_at TIMESTAMPTZ DEFAULT NOW(); EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN last_session_at TIMESTAMPTZ; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN default_discount NUMERIC DEFAULT 0; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN profile_note TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN has_bono BOOLEAN DEFAULT FALSE; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN "hasBono" BOOLEAN DEFAULT FALSE; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN bono_type TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN "bonoType" TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN bono_sessions_remaining INTEGER DEFAULT 0; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN "bonoSessionsRemaining" INTEGER DEFAULT 0; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN bono_redeemed_dates JSONB DEFAULT '[]'::jsonb; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.clients ADD COLUMN "bonoRedeemedDates" JSONB DEFAULT '[]'::jsonb; EXCEPTION WHEN duplicate_column THEN END;
END $$;

-- 2. TABLE DES NOTES CLINIQUES & DOSSIERS PATIENTS
CREATE TABLE IF NOT EXISTS public.client_notes (
    id TEXT PRIMARY KEY,
    client_id TEXT,
    date TIMESTAMPTZ DEFAULT NOW(),
    motif TEXT,
    anamnese TEXT,
    treatment TEXT,
    content TEXT,
    category TEXT DEFAULT 'treatment',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

DO $$
BEGIN
    BEGIN ALTER TABLE public.client_notes ADD COLUMN client_id TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.client_notes ADD COLUMN "clientId" TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.client_notes ADD COLUMN date TIMESTAMPTZ DEFAULT NOW(); EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.client_notes ADD COLUMN motif TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.client_notes ADD COLUMN anamnese TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.client_notes ADD COLUMN treatment TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.client_notes ADD COLUMN content TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.client_notes ADD COLUMN category TEXT DEFAULT 'treatment'; EXCEPTION WHEN duplicate_column THEN END;
END $$;

-- 3. TABLE DES FACTURES & REÇUS D'HONORAIRES
CREATE TABLE IF NOT EXISTS public.invoices (
    id TEXT PRIMARY KEY,
    invoice_number TEXT,
    client_id TEXT,
    client_name TEXT,
    date TEXT,
    payment_date TEXT,
    amount NUMERIC,
    original_amount NUMERIC,
    discount_amount NUMERIC,
    discount_type TEXT,
    discount_label TEXT,
    status TEXT DEFAULT 'paid',
    payment_method TEXT DEFAULT 'card',
    description TEXT,
    language TEXT DEFAULT 'fr',
    note_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

DO $$
BEGIN
    BEGIN ALTER TABLE public.invoices ADD COLUMN invoice_number TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "invoiceNumber" TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN client_id TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "clientId" TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN client_name TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "clientName" TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN date TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN payment_date TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "paymentDate" TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN amount NUMERIC; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN original_amount NUMERIC; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "originalAmount" NUMERIC; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN discount_amount NUMERIC; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "discountAmount" NUMERIC; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN discount_type TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "discountType" TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN discount_label TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "discountLabel" TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN status TEXT DEFAULT 'paid'; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN payment_method TEXT DEFAULT 'card'; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "paymentMethod" TEXT DEFAULT 'card'; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN description TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN language TEXT DEFAULT 'fr'; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN note_id TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "noteId" TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN is_bono_redemption BOOLEAN DEFAULT FALSE; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.invoices ADD COLUMN "isBonoRedemption" BOOLEAN DEFAULT FALSE; EXCEPTION WHEN duplicate_column THEN END;
END $$;

-- 4. TABLE DE L'AGENDA & RENDEZ-VOUS
CREATE TABLE IF NOT EXISTS public.calendar_events (
    id TEXT PRIMARY KEY,
    summary TEXT,
    description TEXT,
    start TIMESTAMPTZ,
    "end" TIMESTAMPTZ,
    client_id TEXT,
    client_name TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

DO $$
BEGIN
    BEGIN ALTER TABLE public.calendar_events ADD COLUMN summary TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.calendar_events ADD COLUMN description TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.calendar_events ADD COLUMN start TIMESTAMPTZ; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.calendar_events ADD COLUMN "end" TIMESTAMPTZ; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.calendar_events ADD COLUMN client_id TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.calendar_events ADD COLUMN "clientId" TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.calendar_events ADD COLUMN client_name TEXT; EXCEPTION WHEN duplicate_column THEN END;
    BEGIN ALTER TABLE public.calendar_events ADD COLUMN "clientName" TEXT; EXCEPTION WHEN duplicate_column THEN END;
END $$;

-- 5. TABLE DES AVIS GOOGLE
CREATE TABLE IF NOT EXISTS public.google_reviews (
    id TEXT PRIMARY KEY,
    author TEXT NOT NULL,
    initials TEXT,
    date BIGINT NOT NULL,
    rating INTEGER DEFAULT 5,
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. SÉCURITÉ ROW LEVEL SECURITY (RLS)
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Accès total clients" ON public.clients;
CREATE POLICY "Accès total clients" ON public.clients FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Accès total notes" ON public.client_notes;
CREATE POLICY "Accès total notes" ON public.client_notes FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Accès total factures" ON public.invoices;
CREATE POLICY "Accès total factures" ON public.invoices FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Accès total agenda" ON public.calendar_events;
CREATE POLICY "Accès total agenda" ON public.calendar_events FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Accès total avis" ON public.google_reviews;
CREATE POLICY "Accès total avis" ON public.google_reviews FOR ALL USING (true) WITH CHECK (true);

-- 7. ACCÈS ROLES ANON ET AUTHENTICATED
GRANT ALL ON public.clients TO anon, authenticated;
GRANT ALL ON public.client_notes TO anon, authenticated;
GRANT ALL ON public.invoices TO anon, authenticated;
GRANT ALL ON public.calendar_events TO anon, authenticated;
GRANT ALL ON public.google_reviews TO anon, authenticated;

-- 8. ACTIVATION DU TEMPS RÉEL (SUPABASE REALTIME)
ALTER PUBLICATION supabase_realtime ADD TABLE public.clients;
ALTER PUBLICATION supabase_realtime ADD TABLE public.client_notes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.invoices;
ALTER PUBLICATION supabase_realtime ADD TABLE public.calendar_events;
ALTER PUBLICATION supabase_realtime ADD TABLE public.google_reviews;

ALTER TABLE public.clients REPLICA IDENTITY FULL;
ALTER TABLE public.client_notes REPLICA IDENTITY FULL;
ALTER TABLE public.invoices REPLICA IDENTITY FULL;
ALTER TABLE public.calendar_events REPLICA IDENTITY FULL;
ALTER TABLE public.google_reviews REPLICA IDENTITY FULL;
`;

// ==========================================
// UNIFIED DATA API PROVIDER
// ==========================================
export const api = {
  // DIAGNOSTIC DE CONNEXION SUPABASE
  async checkTablesStatus(): Promise<{
    isConfigured: boolean;
    clients: boolean;
    clientNotes: boolean;
    invoices: boolean;
    calendarEvents: boolean;
    googleReviews: boolean;
    errorSummary?: string;
    projectUrl?: string;
  }> {
    if (!isSupabaseConfigured || !supabase) {
      return {
        isConfigured: false,
        clients: false,
        clientNotes: false,
        invoices: false,
        calendarEvents: false,
        googleReviews: false,
        errorSummary: 'Variables de connexion Supabase manquantes.',
      };
    }

    const results = {
      isConfigured: true,
      clients: false,
      clientNotes: false,
      invoices: false,
      calendarEvents: false,
      googleReviews: false,
      errorSummary: '',
      projectUrl: supabaseUrl,
    };

    const errors: string[] = [];

    // Test clients
    try {
      const { error } = await supabase.from('clients').select('id').limit(1);
      results.clients = !error;
      if (error) errors.push(`Table clients : ${error.message}`);
    } catch (e: any) {
      errors.push(`Table clients : ${e.message}`);
    }

    // Test client_notes
    try {
      const { error } = await supabase.from('client_notes').select('id').limit(1);
      results.clientNotes = !error;
      if (error) errors.push(`Table client_notes : ${error.message}`);
    } catch (e: any) {
      errors.push(`Table client_notes : ${e.message}`);
    }

    // Test invoices
    try {
      const { error } = await supabase.from('invoices').select('id').limit(1);
      results.invoices = !error;
      if (error) errors.push(`Table invoices : ${error.message}`);
    } catch (e: any) {
      errors.push(`Table invoices : ${e.message}`);
    }

    // Test calendar_events
    try {
      const { error } = await supabase.from('calendar_events').select('id').limit(1);
      results.calendarEvents = !error;
      if (error) errors.push(`Table calendar_events : ${error.message}`);
    } catch (e: any) {
      errors.push(`Table calendar_events : ${e.message}`);
    }

    // Test google_reviews
    try {
      const { error } = await supabase.from('google_reviews').select('id').limit(1);
      results.googleReviews = !error;
      if (error) errors.push(`Table google_reviews : ${error.message}`);
    } catch (e: any) {
      errors.push(`Table google_reviews : ${e.message}`);
    }

    if (errors.length > 0) {
      results.errorSummary = errors.join(' • ');
    }

    return results;
  },

  // SYNCHRONISATION TOUTES DONNÉES LOCALES VERS SUPABASE
  async syncAllToSupabase(): Promise<{ success: boolean; count: number; message: string; details?: string }> {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, count: 0, message: 'Supabase n\'est pas configuré' };
    }

    try {
      const localClients = loadLocal('clients', mockClients);
      const localNotes = loadLocal('notes', mockNotes);
      const localInvoices = loadLocal('invoices', mockInvoices);
      const localEvents = loadLocal('events', mockEvents);

      let syncedCount = 0;
      const errors: string[] = [];

      // 1. Sync Clients
      for (const client of localClients) {
        try {
          await this.createClient(client);
          syncedCount++;
        } catch (e: any) {
          errors.push(`Client ${client.name}: ${e.message}`);
        }
      }

      // 2. Sync Notes
      for (const note of localNotes) {
        try {
          await this.createClientNote(note);
          syncedCount++;
        } catch (e: any) {
          errors.push(`Note: ${e.message}`);
        }
      }

      // 3. Sync Invoices
      for (const inv of localInvoices) {
        try {
          await this.createInvoice(inv);
          syncedCount++;
        } catch (e: any) {
          errors.push(`Facture ${inv.invoiceNumber}: ${e.message}`);
        }
      }

      // 4. Sync Events
      for (const ev of localEvents) {
        try {
          await this.createLocalEvent(ev);
          syncedCount++;
        } catch (e: any) {
          errors.push(`RDV: ${e.message}`);
        }
      }

      // 5. Sync Reviews
      const localReviews = loadLocal<GoogleReview>('google_reviews', []);
      for (const rev of localReviews) {
        try {
          await this.createGoogleReview(rev);
          syncedCount++;
        } catch (e: any) {
          errors.push(`Avis: ${e.message}`);
        }
      }

      const success = errors.length === 0;
      return { 
        success, 
        count: syncedCount, 
        message: success 
          ? `${syncedCount} enregistrements synchronisés avec succès dans Supabase !`
          : `${syncedCount} enregistrements synchronisés avec des avertissements.`,
        details: errors.join(' | '),
      };
    } catch (err: any) {
      return { success: false, count: 0, message: err.message || 'Erreur lors de la synchronisation' };
    }
  },

  // ==========================================
  // CLIENTS
  // ==========================================
  async getClients(): Promise<Client[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.from('clients').select('*');
        if (!error && data) {
          const remoteClients = data.map(mapClientFromDB);
          const activeRemoteClients = remoteClients.filter(c => !isDeletedTombstone('clients', c.id, c.name));
          return activeRemoteClients.sort((a, b) => a.name.localeCompare(b.name));
        }
      } catch (err: any) {
        console.warn('Supabase clients fetch exception:', err);
      }
    }
    const localClients = loadLocal('clients', mockClients);
    return localClients.sort((a, b) => a.name.localeCompare(b.name));
  },

  async createClient(client: Omit<Client, 'id' | 'createdAt'> & { id?: string; createdAt?: string }): Promise<Client> {
    const cleanFirstName = (client.firstName || '').trim();
    const cleanLastName = (client.lastName || '').trim();
    const fullName = (client.name && client.name.trim()) || `${cleanLastName.toUpperCase()} ${cleanFirstName}`.trim() || 'Patient sans nom';

    const newClient: Client = {
      ...client,
      id: client.id || crypto.randomUUID(),
      firstName: cleanFirstName,
      lastName: cleanLastName,
      name: fullName,
      createdAt: client.createdAt || new Date().toISOString(),
    };

    // Remove any accidental tombstone for this patient so they appear immediately
    removeDeletedTombstone('clients', newClient.id, newClient.name, `${cleanLastName} ${cleanFirstName}`, fullName);

    if (isSupabaseConfigured && supabase) {
      try {
        // Clean matching payload for Supabase schema with both naming styles
        const cleanPayload: Record<string, any> = {
          id: newClient.id,
          firstName: newClient.firstName,
          first_name: newClient.firstName,
          lastName: newClient.lastName,
          last_name: newClient.lastName,
          name: fullName,
          email: newClient.email || '',
          phone: newClient.phone || '',
          address: newClient.address || '',
          default_discount: newClient.defaultDiscount ?? 0,
          defaultDiscount: newClient.defaultDiscount ?? 0,
          profile_note: newClient.profileNote || null,
          profileNote: newClient.profileNote || null,
          createdAt: newClient.createdAt,
          created_at: newClient.createdAt,
        };
        if (newClient.dni) cleanPayload.dni = newClient.dni;
        if (newClient.birthDate) {
          cleanPayload.birthDate = newClient.birthDate;
          cleanPayload.birth_date = newClient.birthDate;
        }
        if (newClient.lastSessionAt) {
          cleanPayload.lastSessionAt = newClient.lastSessionAt;
          cleanPayload.last_session_at = newClient.lastSessionAt;
        }
        cleanPayload.has_bono = Boolean(newClient.hasBono);
        cleanPayload.hasBono = Boolean(newClient.hasBono);
        if (newClient.bonoType) {
          cleanPayload.bono_type = newClient.bonoType;
          cleanPayload.bonoType = newClient.bonoType;
        }
        if (newClient.bonoSessionsRemaining !== undefined) {
          cleanPayload.bono_sessions_remaining = Number(newClient.bonoSessionsRemaining);
          cleanPayload.bonoSessionsRemaining = Number(newClient.bonoSessionsRemaining);
        }
        if (newClient.bonoRedeemedDates) {
          cleanPayload.bono_redeemed_dates = newClient.bonoRedeemedDates;
          cleanPayload.bonoRedeemedDates = newClient.bonoRedeemedDates;
        }

        const snakePayload: Record<string, any> = {
          id: newClient.id,
          first_name: newClient.firstName,
          last_name: newClient.lastName,
          name: fullName,
          email: newClient.email || '',
          phone: newClient.phone || '',
          address: newClient.address || '',
          default_discount: newClient.defaultDiscount ?? 0,
          defaultDiscount: newClient.defaultDiscount ?? 0,
          profile_note: newClient.profileNote || null,
          profileNote: newClient.profileNote || null,
          created_at: newClient.createdAt,
        };

        const fallbackPayload: Record<string, any> = {
          id: newClient.id,
          firstName: newClient.firstName,
          lastName: newClient.lastName,
          name: fullName,
          email: newClient.email || '',
          phone: newClient.phone || '',
          address: newClient.address || '',
          createdAt: newClient.createdAt,
          created_at: newClient.createdAt,
        };

        const minimalPayload: Record<string, any> = {
          id: newClient.id,
          firstName: newClient.firstName,
          lastName: newClient.lastName,
        };

        const result = await executeResilientInsert('clients', [cleanPayload, snakePayload, fallbackPayload, minimalPayload]);

        if (result.success && result.data) {
          const mapped = mapClientFromDB(result.data);
          const finalClient: Client = {
            ...newClient,
            ...mapped,
            name: fullName,
            firstName: cleanFirstName,
            lastName: cleanLastName,
            profileNote: newClient.profileNote || mapped.profileNote,
          };
          const fresh = loadLocal('clients', mockClients);
          const fIdx = fresh.findIndex(c => c.id === finalClient.id);
          if (fIdx !== -1) fresh[fIdx] = finalClient;
          else fresh.unshift(finalClient);
          saveLocal('clients', fresh);

          lastSupabaseStatus = {
            lastAction: `Création patient ${fullName}`,
            success: true,
            timestamp: new Date().toLocaleTimeString(),
          };

          return finalClient;
        } else {
          throw new Error(`Supabase createClient failed: ${result.error?.message || 'Unknown error'}`);
        }
      } catch (err) {
        console.warn('Supabase createClient exception:', err);
        throw err;
      }
    }

    const current = loadLocal('clients', mockClients);
    current.unshift(newClient);
    saveLocal('clients', current);
    return newClient;
  },

  async updateClient(client: Client): Promise<Client> {
    const cleanFirstName = (client.firstName || '').trim();
    const cleanLastName = (client.lastName || '').trim();
    const fullName = (client.name && client.name.trim()) || `${cleanLastName.toUpperCase()} ${cleanFirstName}`.trim() || 'Patient sans nom';

    const normalizedClient: Client = {
      ...client,
      firstName: cleanFirstName,
      lastName: cleanLastName,
      name: fullName,
    };

    // Find previous client name before updating
    const existingClients = loadLocal('clients', mockClients);
    const prevClient = existingClients.find(c => c.id === normalizedClient.id);
    const oldName = prevClient?.name;

    // Helper: Cascade patient name updates to related appointments (invoices are preserved for accounting integrity)
    const syncRelatedEventsAndInvoices = async () => {
      // 1. Local Events Sync
      const localEvents = loadLocal('events', mockEvents);
      let eventsModified = false;
      const updatedEvents = localEvents.map(ev => {
        const isMatching = 
          ev.clientId === normalizedClient.id ||
          (oldName && (
            ev.clientName?.trim().toLowerCase() === oldName.trim().toLowerCase() ||
            ev.summary?.trim().toLowerCase() === oldName.trim().toLowerCase() ||
            ev.summary?.trim().toLowerCase().startsWith(oldName.trim().toLowerCase() + ' -')
          )) ||
          (prevClient && prevClient.lastName && prevClient.firstName && (
            ev.clientName?.toLowerCase().includes(prevClient.lastName.toLowerCase()) &&
            ev.clientName?.toLowerCase().includes(prevClient.firstName.toLowerCase())
          )) ||
          (cleanLastName && cleanFirstName && (
            ev.clientName?.toLowerCase().includes(cleanLastName.toLowerCase()) &&
            ev.clientName?.toLowerCase().includes(cleanFirstName.toLowerCase())
          ));

        if (isMatching) {
          eventsModified = true;
          let newSummary = ev.summary;
          if (ev.summary && ev.summary.includes(' - ')) {
            const parts = ev.summary.split(' - ');
            newSummary = `${fullName} - ${parts.slice(1).join(' - ')}`;
          } else if (!ev.summary || ev.summary === ev.clientName || (oldName && ev.summary === oldName) || (prevClient && ev.summary === prevClient.name)) {
            newSummary = fullName;
          }
          return {
            ...ev,
            clientId: normalizedClient.id,
            clientName: fullName,
            summary: newSummary,
          };
        }
        return ev;
      });
      if (eventsModified) {
        saveLocal('events', updatedEvents);
      }

      // 2. Local Invoices Sync - Disabled to preserve historical name at the time of issuance for accounting integrity
      /*
      const localInvoices = loadLocal('invoices', mockInvoices);
      let invoicesModified = false;
      const updatedInvoices = localInvoices.map(inv => {
        if (inv.clientId === normalizedClient.id || (oldName && inv.clientName === oldName)) {
          invoicesModified = true;
          return {
            ...inv,
            clientId: normalizedClient.id,
            clientName: fullName,
          };
        }
        return inv;
      });
      if (invoicesModified) {
        saveLocal('invoices', updatedInvoices);
      }
      */

      // 3. Supabase Cloud Sync for Calendar Events (Invoices are excluded to preserve historical records)
      if (isSupabaseConfigured && supabase) {
        try {
          // Update calendar_events & events by clientId
          if (normalizedClient.id) {
            await supabase
              .from('calendar_events')
              .update({ client_name: fullName, clientName: fullName, patient_name: fullName })
              .or(`client_id.eq.${normalizedClient.id},clientId.eq.${normalizedClient.id}`);

            await supabase
              .from('events')
              .update({ client_name: fullName, clientName: fullName, patient_name: fullName })
              .or(`client_id.eq.${normalizedClient.id},clientId.eq.${normalizedClient.id}`);
          }

          // Update calendar_events & events by oldName if available
          if (oldName && oldName !== fullName) {
            await supabase
              .from('calendar_events')
              .update({ client_name: fullName, clientName: fullName, patient_name: fullName, client_id: normalizedClient.id, clientId: normalizedClient.id })
              .or(`client_name.eq.${oldName},clientName.eq.${oldName},patient_name.eq.${oldName}`);

            await supabase
              .from('events')
              .update({ client_name: fullName, clientName: fullName, patient_name: fullName, client_id: normalizedClient.id, clientId: normalizedClient.id })
              .or(`client_name.eq.${oldName},clientName.eq.${oldName},patient_name.eq.${oldName}`);
          }
        } catch (cloudErr) {
          console.warn('[Supabase] Cascade update failed silently:', cloudErr);
        }
      }
    };

    // Perform cascade sync
    await syncRelatedEventsAndInvoices();

    if (isSupabaseConfigured && supabase) {
      try {
        const cleanPayload: Record<string, any> = {
          firstName: normalizedClient.firstName,
          first_name: normalizedClient.firstName,
          lastName: normalizedClient.lastName,
          last_name: normalizedClient.lastName,
          name: fullName,
          email: normalizedClient.email || '',
          phone: normalizedClient.phone || '',
          address: normalizedClient.address || '',
          default_discount: normalizedClient.defaultDiscount ?? 0,
          defaultDiscount: normalizedClient.defaultDiscount ?? 0,
          profile_note: normalizedClient.profileNote || null,
          profileNote: normalizedClient.profileNote || null,
        };
        if (normalizedClient.dni !== undefined) cleanPayload.dni = normalizedClient.dni;
        if (normalizedClient.birthDate) {
          cleanPayload.birthDate = normalizedClient.birthDate;
          cleanPayload.birth_date = normalizedClient.birthDate;
        }
        if (normalizedClient.lastSessionAt) {
          cleanPayload.lastSessionAt = normalizedClient.lastSessionAt;
          cleanPayload.last_session_at = normalizedClient.lastSessionAt;
        }
        cleanPayload.has_bono = Boolean(normalizedClient.hasBono);
        cleanPayload.hasBono = Boolean(normalizedClient.hasBono);
        if (normalizedClient.bonoType !== undefined) {
          cleanPayload.bono_type = normalizedClient.bonoType;
          cleanPayload.bonoType = normalizedClient.bonoType;
        }
        if (normalizedClient.bonoSessionsRemaining !== undefined) {
          cleanPayload.bono_sessions_remaining = Number(normalizedClient.bonoSessionsRemaining);
          cleanPayload.bonoSessionsRemaining = Number(normalizedClient.bonoSessionsRemaining);
        }
        if (normalizedClient.bonoRedeemedDates !== undefined) {
          cleanPayload.bono_redeemed_dates = normalizedClient.bonoRedeemedDates;
          cleanPayload.bonoRedeemedDates = normalizedClient.bonoRedeemedDates;
        }

        const fallbackPayload: Record<string, any> = {
          name: normalizedClient.name,
          first_name: normalizedClient.firstName,
          firstName: normalizedClient.firstName,
          last_name: normalizedClient.lastName,
          lastName: normalizedClient.lastName,
          email: normalizedClient.email || '',
          phone: normalizedClient.phone || '',
          address: normalizedClient.address || '',
          profile_note: normalizedClient.profileNote || null,
          profileNote: normalizedClient.profileNote || null,
        };

        const result = await executeResilientUpdate('clients', normalizedClient.id, [cleanPayload, fallbackPayload]);

        if (result.success && result.data) {
          const mapped = mapClientFromDB(result.data);
          const finalClient: Client = {
            ...normalizedClient,
            ...mapped,
            name: fullName,
            firstName: cleanFirstName,
            lastName: cleanLastName,
            profileNote: normalizedClient.profileNote !== undefined
              ? normalizedClient.profileNote
              : mapped.profileNote,
          };
          const current = loadLocal('clients', mockClients);
          const index = current.findIndex(c => c.id === finalClient.id);
          if (index !== -1) current[index] = finalClient;
          saveLocal('clients', current);
          return finalClient;
        }
      } catch (err) {
        console.warn('Supabase updateClient exception:', err);
      }
    }

    const current = loadLocal('clients', mockClients);
    const index = current.findIndex(c => c.id === normalizedClient.id);
    if (index !== -1) {
      current[index] = normalizedClient;
      saveLocal('clients', current);
    }
    return normalizedClient;
  },

  async deleteClient(id: string): Promise<boolean> {
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const current = loadLocal('clients', []);
    const target = current.find(c => c.id === id);

    addDeletedTombstone('clients', id);
    if (target?.name) addDeletedTombstone('clients', target.name);

    if (isSupabaseConfigured && supabase) {
      // 1. Delete associated notes without .or() that causes Postgres 42703 errors
      try {
        await supabase.from('client_notes').delete().eq('clientId', id);
      } catch {}
      try {
        await supabase.from('client_notes').delete().eq('client_id', id);
      } catch {}

      // 2. Delete associated invoices
      try {
        await supabase.from('invoices').delete().eq('clientId', id);
      } catch {}
      try {
        await supabase.from('invoices').delete().eq('client_id', id);
      } catch {}

      // 3. Delete associated events
      try {
        await supabase.from('calendar_events').delete().eq('clientId', id);
      } catch {}
      try {
        await supabase.from('calendar_events').delete().eq('client_id', id);
      } catch {}

      // 4. Delete client record itself
      try {
        if (UUID_REGEX.test(id)) {
          await supabase.from('clients').delete().eq('id', id);
        }
        if (target?.name) {
          const { data: dbClients } = await supabase.from('clients').select('id, name, firstName, lastName');
          if (dbClients) {
            for (const dbc of dbClients) {
              const fullName = `${dbc.firstName || ''} ${dbc.lastName || ''}`.trim();
              if (fullName === target.name || dbc.name === target.name) {
                await supabase.from('clients').delete().eq('id', dbc.id);
              }
            }
          }
        }
      } catch (err) {
        console.warn('Supabase delete client exception:', err);
      }
    }

    const filtered = current.filter(c => c.id !== id);
    saveLocal('clients', filtered);
    return true;
  },

  // ==========================================
  // CLIENT NOTES & CLINICAL RECORDS
  // ==========================================
  async getAllNotes(): Promise<ClientNote[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.from('client_notes').select('*').order('date', { ascending: false });
        if (!error && data) {
          const notes = data.map(mapNoteFromDB);
          return notes.filter(
            n =>
              !isDeletedTombstone('notes', n.id) &&
              !n.id.startsWith('draft_') &&
              !n.motif?.startsWith('[BROUILLON]') &&
              !n.id.startsWith('giftcard_') &&
              !n.motif?.startsWith('[TARJETA_REGALO]') &&
              !n.id.startsWith('gcal_deleted_') &&
              !n.motif?.startsWith('[GCAL_DELETED]')
          );
        }
      } catch (err) {
        console.warn('Supabase getAllNotes exception:', err);
      }
    }
    const localNotes = loadLocal('notes', mockNotes).filter(
      n =>
        !n.id.startsWith('draft_') &&
        !n.motif?.startsWith('[BROUILLON]') &&
        !n.id.startsWith('giftcard_') &&
        !n.motif?.startsWith('[TARJETA_REGALO]') &&
        !n.id.startsWith('gcal_deleted_') &&
        !n.motif?.startsWith('[GCAL_DELETED]')
    );
    return localNotes.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  },

  async getClientNotes(clientId: string): Promise<ClientNote[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        let { data, error } = await supabase.from('client_notes').select('*').eq('client_id', clientId).order('date', { ascending: false });
        
        if (!error && data && data.length > 0) {
          const notes = data.map(mapNoteFromDB);
          return notes.filter(
            n =>
              !isDeletedTombstone('notes', n.id) &&
              !n.id.startsWith('draft_') &&
              !n.motif?.startsWith('[BROUILLON]') &&
              !n.id.startsWith('giftcard_') &&
              !n.motif?.startsWith('[TARJETA_REGALO]') &&
              !n.id.startsWith('gcal_deleted_') &&
              !n.motif?.startsWith('[GCAL_DELETED]')
          );
        }

        const res = await supabase.from('client_notes').select('*').eq('clientId', clientId).order('date', { ascending: false });
        if (!res.error && res.data) {
          const notes = res.data.map(mapNoteFromDB);
          return notes.filter(
            n =>
              !isDeletedTombstone('notes', n.id) &&
              !n.id.startsWith('draft_') &&
              !n.motif?.startsWith('[BROUILLON]') &&
              !n.id.startsWith('giftcard_') &&
              !n.motif?.startsWith('[TARJETA_REGALO]') &&
              !n.id.startsWith('gcal_deleted_') &&
              !n.motif?.startsWith('[GCAL_DELETED]')
          );
        }
      } catch (err) {
        console.warn('Supabase getClientNotes exception:', err);
      }
    }
    const localNotes = loadLocal('notes', mockNotes).filter(
      n =>
        n.clientId === clientId &&
        !n.id.startsWith('draft_') &&
        !n.motif?.startsWith('[BROUILLON]') &&
        !n.id.startsWith('giftcard_') &&
        !n.motif?.startsWith('[TARJETA_REGALO]') &&
        !n.id.startsWith('gcal_deleted_') &&
        !n.motif?.startsWith('[GCAL_DELETED]')
    );
    return localNotes.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  },

  async createClientNote(note: Omit<ClientNote, 'id'> & { id?: string; date?: string }): Promise<ClientNote> {
    const newNote: ClientNote = {
      ...note,
      id: note.id || crypto.randomUUID(),
      date: note.date || new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      try {
        const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        let validClientId: string | null = null;
        if (newNote.clientId && UUID_REGEX.test(newNote.clientId)) {
          validClientId = newNote.clientId;
        } else if (newNote.clientId) {
          try {
            const { data: dbClients } = await supabase.from('clients').select('id');
            if (dbClients && dbClients.some(c => c.id === newNote.clientId)) {
              validClientId = newNote.clientId;
            } else {
              validClientId = newNote.clientId;
            }
          } catch {
            validClientId = newNote.clientId;
          }
        }

        const snakePayload: Record<string, any> = {
          id: newNote.id,
          client_id: validClientId,
          date: newNote.date,
          motif: newNote.motif || '',
          anamnese: newNote.anamnese || '',
          treatment: newNote.treatment || '',
          content: newNote.content || '',
          category: newNote.category || 'treatment',
          is_bono_redeemed: Boolean(newNote.isBonoRedeemed),
          bono_type: newNote.bonoType || null,
        };
        if (newNote.eventId) {
          snakePayload.event_id = newNote.eventId;
        }

        const camelPayload: Record<string, any> = {
          id: newNote.id,
          clientId: validClientId,
          date: newNote.date,
          motif: newNote.motif || '',
          anamnese: newNote.anamnese || '',
          treatment: newNote.treatment || '',
          content: newNote.content || '',
          category: newNote.category || 'treatment',
          isBonoRedeemed: Boolean(newNote.isBonoRedeemed),
          bonoType: newNote.bonoType || null,
        };
        if (newNote.eventId) {
          camelPayload.eventId = newNote.eventId;
        }

        const result = await executeResilientInsert('client_notes', [snakePayload, camelPayload]);

        if (result.success && result.data) {
          // Also update lastSessionAt on client
          try {
            await supabase.from('clients').update({ last_session_at: newNote.date, lastSessionAt: newNote.date }).eq('id', note.clientId);
          } catch {
            // non-fatal
          }

          const mapped = mapNoteFromDB(result.data);
          const finalCreatedNote: ClientNote = {
            ...newNote,
            ...mapped,
            isBonoRedeemed: Boolean(newNote.isBonoRedeemed ?? mapped.isBonoRedeemed),
            bonoType: newNote.bonoType || mapped.bonoType,
          };
          const current = loadLocal('notes', mockNotes);
          const idx = current.findIndex(n => n.id === finalCreatedNote.id);
          if (idx !== -1) current[idx] = finalCreatedNote;
          else current.push(finalCreatedNote);
          saveLocal('notes', current);
          return finalCreatedNote;
        }
      } catch (err) {
        console.warn('Supabase createClientNote exception:', err);
      }
    }

    const current = loadLocal('notes', mockNotes);
    const idx = current.findIndex(n => n.id === newNote.id);
    if (idx !== -1) current[idx] = newNote;
    else current.push(newNote);
    saveLocal('notes', current);

    // Update lastSessionAt in Client record locally
    const clients = loadLocal('clients', mockClients);
    const clientIdx = clients.findIndex(c => c.id === note.clientId);
    if (clientIdx !== -1) {
      clients[clientIdx].lastSessionAt = newNote.date;
      saveLocal('clients', clients);
    }

    return newNote;
  },

  async updateClientNote(note: ClientNote): Promise<ClientNote> {
    if (isSupabaseConfigured && supabase) {
      try {
        const payload: Record<string, any> = {
          date: note.date,
          motif: note.motif || '',
          anamnese: note.anamnese || '',
          treatment: note.treatment || '',
          content: note.content || '',
          category: note.category || 'treatment',
          is_bono_redeemed: Boolean(note.isBonoRedeemed),
          isBonoRedeemed: Boolean(note.isBonoRedeemed),
          bono_type: note.bonoType || null,
          bonoType: note.bonoType || null,
        };

        const result = await executeResilientUpdate('client_notes', note.id, [payload]);
        if (result.success && result.data) {
          const mapped = mapNoteFromDB(result.data);
          const finalNote: ClientNote = {
            ...note,
            ...mapped,
          };
          const current = loadLocal('notes', mockNotes);
          const index = current.findIndex(n => n.id === note.id);
          if (index !== -1) current[index] = finalNote;
          else current.push(finalNote);
          saveLocal('notes', current);
          return finalNote;
        }
      } catch (err) {
        console.warn('Supabase updateClientNote exception:', err);
      }
    }

    const current = loadLocal('notes', mockNotes);
    const index = current.findIndex(n => n.id === note.id);
    if (index !== -1) {
      current[index] = note;
      saveLocal('notes', current);
    }
    return note;
  },

  async deleteClientNote(id: string): Promise<boolean> {
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    addDeletedTombstone('notes', id);

    if (isSupabaseConfigured && supabase) {
      try {
        if (UUID_REGEX.test(id)) {
          await supabase.from('client_notes').delete().eq('id', id);
        }
      } catch (err) {
        console.warn('Supabase delete note exception:', err);
      }
    }

    const current = loadLocal('notes', []);
    const filtered = current.filter(n => n.id !== id);
    saveLocal('notes', filtered);
    return true;
  },

  // ==========================================
  // MULTI-DEVICE CLINICAL NOTE DRAFTS
  // ==========================================
  async getRemoteDrafts(): Promise<Record<string, ClinicalNoteDraftItem> | null> {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const { data, error } = await supabase.from('client_notes').select('*').like('id', 'draft_%');
      if (error || !data) {
        if (error) console.warn('Supabase getRemoteDrafts error:', error);
        return null;
      }

      const drafts: Record<string, ClinicalNoteDraftItem> = {};
      data.forEach((row: any) => {
        try {
          let parsedMeta: any = {};
          if (row.content && typeof row.content === 'string' && row.content.trim().startsWith('{')) {
            try { parsedMeta = JSON.parse(row.content); } catch {}
          }
          const rawMotif = (row.motif || '').replace(/^\[BROUILLON\]\s*/i, '');
          const clientId = String(row.clientId || row.client_id || parsedMeta.clientId || '');
          const eventId = String(row.eventId || row.event_id || parsedMeta.eventId || '').trim();
          const draftDate = (parsedMeta.date || (row.date ? String(row.date).split('T')[0] : new Date().toISOString().split('T')[0])).split('T')[0];
          const key =
            parsedMeta.draftKey ||
            (eventId
              ? `${clientId}::evt_${eventId}::date_${draftDate}`
              : `${clientId}::date_${draftDate}`);

          if (clientId && (row.anamnese?.trim() || row.treatment?.trim())) {
            const incomingUpdatedAt = parsedMeta.updatedAt || new Date(row.date || Date.now()).getTime();
            const existing = drafts[key];
            if (!existing || incomingUpdatedAt >= (existing.updatedAt || 0)) {
              drafts[key] = {
                clientId,
                clientName: parsedMeta.clientName || '',
                anamnese: row.anamnese || '',
                treatment: row.treatment || '',
                category: (parsedMeta.category || row.category || 'treatment') as ClientNote['category'],
                date: draftDate,
                motif: rawMotif,
                eventId: eventId || undefined,
                updatedAt: incomingUpdatedAt,
                remoteId: String(row.id),
                pendingSync: false,
              };
            }
          }
        } catch (e) {
          console.warn('Failed to parse remote draft row:', e);
        }
      });
      return drafts;
    } catch (err) {
      console.warn('Supabase getRemoteDrafts exception:', err);
      return null;
    }
  },

  async saveRemoteDraft(draft: ClinicalNoteDraftItem): Promise<string | null> {
    if (!isSupabaseConfigured || !supabase || !draft.clientId) return null;
    if (!draft.anamnese?.trim() && !draft.treatment?.trim()) return null;
    try {
      const cleanDate = (draft.date || new Date().toISOString()).split('T')[0];
      const cleanEventId = (draft.eventId || '').trim();
      const draftId =
        draft.remoteId ||
        (cleanEventId
          ? `draft_${draft.clientId}_${cleanEventId}`
          : `draft_${draft.clientId}_date_${cleanDate}`);
      const draftKey = cleanEventId
        ? `${draft.clientId}::evt_${cleanEventId}::date_${cleanDate}`
        : `${draft.clientId}::date_${cleanDate}`;

      const contentPayload = JSON.stringify({
        isDraft: true,
        draftKey,
        clientId: draft.clientId,
        clientName: draft.clientName || '',
        eventId: cleanEventId,
        date: cleanDate,
        category: draft.category || 'treatment',
        updatedAt: draft.updatedAt || Date.now(),
      });

      const basePayload = {
        id: draftId,
        date: `${cleanDate}T12:00:00.000Z`,
        motif: draft.motif ? `[BROUILLON] ${draft.motif}` : '[BROUILLON]',
        anamnese: draft.anamnese || '',
        treatment: draft.treatment || '',
        content: contentPayload,
        category: draft.category || 'treatment',
      };

      // Try snake_case client_id first (standard Supabase schema), then camelCase clientId, then minimal
      const r1 = await supabase.from('client_notes').upsert({
        ...basePayload,
        client_id: draft.clientId,
      });
      if (!r1.error) return draftId;

      const r2 = await supabase.from('client_notes').upsert({
        ...basePayload,
        clientId: draft.clientId,
      });
      if (!r2.error) return draftId;

      const r3 = await supabase.from('client_notes').upsert(basePayload);
      if (!r3.error) return draftId;

      console.warn('Supabase saveRemoteDraft failed:', r1.error, r2.error, r3.error);
      return null;
    } catch (err) {
      console.warn('Supabase saveRemoteDraft exception:', err);
      return null;
    }
  },

  async deleteRemoteDraft(
    clientId: string,
    eventId?: string,
    date?: string,
    remoteId?: string
  ): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase || (!clientId && !remoteId)) return false;
    try {
      const cleanDate = (date || '').split('T')[0];
      const cleanEventId = (eventId || '').trim();
      const candidateIds = new Set<string>();
      if (remoteId) {
        candidateIds.add(remoteId);
      }
      if (clientId) {
        if (cleanEventId) {
          candidateIds.add(`draft_${clientId}_${cleanEventId}`);
        }
        if (cleanDate) {
          candidateIds.add(`draft_${clientId}_date_${cleanDate}`);
        }
        if (!cleanEventId && !cleanDate) {
          candidateIds.add(`draft_${clientId}`);
        }
      }

      if (candidateIds.size > 0) {
        const { error: delErr } = await supabase
          .from('client_notes')
          .delete()
          .in('id', Array.from(candidateIds));
        if (delErr) {
          console.warn('Supabase deleteRemoteDraft direct delete error:', delErr);
        }
      }

      // Also clean up any draft rows matching this clientId + eventId/date (handles legacy or mismatched IDs)
      const { data, error: selectErr } = await supabase
        .from('client_notes')
        .select('*')
        .like('id', 'draft_%');

      if (!selectErr && data && data.length > 0) {
        const idsToDelete: string[] = [];
        for (const row of data) {
          if (remoteId && String(row.id) === remoteId) {
            idsToDelete.push(row.id);
            continue;
          }
          let meta: any = {};
          if (row.content && typeof row.content === 'string' && row.content.trim().startsWith('{')) {
            try { meta = JSON.parse(row.content); } catch {}
          }
          const rowClientId = String(row.client_id || row.clientId || meta.clientId || '');
          if (clientId && rowClientId !== clientId && !String(row.id).startsWith(`draft_${clientId}`)) continue;

          const rowEventId = String(meta.eventId || row.event_id || row.eventId || '').trim();
          const rowDate = (meta.date || (row.date ? String(row.date).split('T')[0] : '')).split('T')[0];

          if (cleanEventId && rowEventId === cleanEventId) {
            idsToDelete.push(row.id);
          } else if (cleanDate && rowDate === cleanDate && (!cleanEventId || !rowEventId || rowEventId === cleanEventId)) {
            idsToDelete.push(row.id);
          } else if (!cleanEventId && !cleanDate && clientId) {
            idsToDelete.push(row.id);
          }
        }
        if (idsToDelete.length > 0) {
          const { error: delMatchErr } = await supabase
            .from('client_notes')
            .delete()
            .in('id', idsToDelete);
          if (delMatchErr) {
            console.warn('Supabase deleteRemoteDraft scan delete error:', delMatchErr);
            return false;
          }
        }
      }
      return true;
    } catch (err) {
      console.warn('Supabase deleteRemoteDraft exception:', err);
      return false;
    }
  },

  // ==========================================
  // INVOICES & BILLING
  // ==========================================
  async getNextInvoiceNumber(yearOverride?: number): Promise<string> {
    const year = yearOverride || new Date().getFullYear();
    const yearPattern = new RegExp(`^FAC-${year}-(\\d+)$`, 'i');
    let maxNum = 0;

    // 1. Inspect Supabase invoices for this year to ensure strict sequential numbering starting at FAC-YYYY-0001
    if (isSupabaseConfigured && supabase) {
      try {
        const { data } = await supabase.from('invoices').select('invoiceNumber, invoice_number');
        for (const row of data || []) {
          const raw = String(row.invoiceNumber || row.invoice_number || '').trim();
          const match = raw.match(yearPattern);
          if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxNum) maxNum = num;
          }
        }
      } catch (err) {
        console.warn('Error reading invoice numbers from Supabase:', err);
      }
    }

    // 2. Inspect local invoices for this year
    const localInvoices = loadLocal('invoices', []);
    for (const inv of localInvoices) {
      const raw = String(inv.invoiceNumber || '').trim();
      const match = raw.match(yearPattern);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }

    return formatSequentialInvoiceNumber(year, maxNum + 1);
  },

  async getInvoices(): Promise<Invoice[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.from('invoices').select('*').order('date', { ascending: false });
        if (!error && data) {
          const remoteInvoices = data.map(row => {
            const mapped = mapInvoiceFromDB(row);
            return {
              ...mapped,
              description: normalizeInvoiceDescription(mapped.description, mapped.clientName),
              language: 'es' as const,
              quantity: 1,
            };
          });
          
          const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
          // Only match tombstones by unique UUID id (never by invoiceNumber, which gets reused when creating a new invoice!)
          const activeRemoteInvoices = remoteInvoices.filter(i => !isDeletedTombstone('invoices', i.id));
          
          // Background cleanup of any deleted invoice (by unique UUID only) that might still be in remote DB
          const deletedRemotes = remoteInvoices.filter(i => isDeletedTombstone('invoices', i.id));
          for (const d of deletedRemotes) {
            if (UUID_REGEX.test(d.id)) supabase.from('invoices').delete().eq('id', d.id).then(() => {});
          }

          return sortInvoicesByDate(activeRemoteInvoices, false);
        }
        if (error) {
          console.warn('Supabase invoices fetch failed:', error.message);
        }
      } catch (err: any) {
        console.warn('Supabase invoices fetch exception:', err);
      }
    }
    const rawLocal = loadLocal('invoices', mockInvoices);
    const localInvoices: Invoice[] = rawLocal.map(loc => ({
      ...loc,
      description: normalizeInvoiceDescription(loc.description, loc.clientName),
      language: 'es' as const,
      quantity: 1,
    }));
    return sortInvoicesByDate(localInvoices, false);
  },

  async createInvoice(invoice: Omit<Invoice, 'id' | 'invoiceNumber'> & { id?: string; invoiceNumber?: string }): Promise<Invoice> {
    const rawAmount = Number(invoice.amount);
    const isZeroAmount = isNaN(rawAmount) || rawAmount === 0;

    // A redemption is ONLY when amount is 0 (session deducted without payment)
    // When a bono is purchased (amount 160 € or 250 €), it has payment and MUST receive a real invoiceNumber
    const isRedemption = Boolean(isZeroAmount && (invoice.isBonoRedemption || invoice.paymentMethod === 'not_applicable' || (invoice.discountType === 'bono' && isZeroAmount)));
    const normalizedDate = invoice.date ? String(invoice.date).split('T')[0] : new Date().toISOString().split('T')[0];
    const yearMatch = normalizedDate.match(/^(\d{4})/);
    const invoiceYear = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getFullYear();
    const nextInvoiceNum = isRedemption ? (invoice.invoiceNumber || '') : (invoice.invoiceNumber || await this.getNextInvoiceNumber(invoiceYear));
    const invoiceId = invoice.id || crypto.randomUUID();
    const normalizedPaymentDate =
      invoice.status === 'pending'
        ? undefined
        : invoice.paymentDate
        ? String(invoice.paymentDate).split('T')[0]
        : normalizedDate;

    const newInvoice: Invoice = {
      ...invoice,
      id: invoiceId,
      invoiceNumber: nextInvoiceNum,
      date: normalizedDate,
      paymentDate: normalizedPaymentDate,
      isBonoRedemption: isRedemption,
      amount: isRedemption ? 0 : (isNaN(rawAmount) ? 0 : rawAmount),
      paymentMethod: isRedemption ? 'not_applicable' : invoice.paymentMethod,
    };

    // Clear any stale tombstone for this id or reused invoiceNumber before saving
    removeDeletedTombstone('invoices', newInvoice.id, newInvoice.invoiceNumber);

    setStoredInvoicePaymentDate(newInvoice.id, newInvoice.invoiceNumber, normalizedPaymentDate || null);

    // Save locally immediately to guarantee persistence
    const currentInvoices = loadLocal('invoices', []);
    const idx = currentInvoices.findIndex(i => i.id === newInvoice.id);
    if (idx !== -1) currentInvoices[idx] = newInvoice;
    else currentInvoices.unshift(newInvoice);
    saveLocal('invoices', currentInvoices);

    if (isSupabaseConfigured && supabase) {
      try {
        // Resolve valid clientId for foreign key constraint in Supabase
        const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        let validClientId: string | null = null;
        if (newInvoice.clientId && UUID_REGEX.test(newInvoice.clientId)) {
          validClientId = newInvoice.clientId;
        } else if (newInvoice.clientName && !String(newInvoice.description || '').toLowerCase().includes('tarjeta regalo')) {
          try {
            const { data: dbClients } = await supabase.from('clients').select('id, name, firstName, lastName');
            if (dbClients) {
              const cleanTarget = newInvoice.clientName.trim().toLowerCase().replace(/\s+/g, ' ');
              const matched = dbClients.find(c => {
                const full1 = `${c.firstName || ''} ${c.lastName || ''}`.trim().toLowerCase().replace(/\s+/g, ' ');
                const full2 = `${c.lastName || ''} ${c.firstName || ''}`.trim().toLowerCase().replace(/\s+/g, ' ');
                const full3 = String(c.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
                return cleanTarget && (full1 === cleanTarget || full2 === cleanTarget || full3 === cleanTarget);
              });
              if (matched) validClientId = matched.id;
            }
          } catch {}
        }

        // Supabase camelCase column "paymentMethod" has a CHECK constraint allowing only 'card' | 'cash' | 'transfer' | NULL.
        // Extended payment methods ('gift_card', 'not_applicable', etc.) are persisted safely in "payment_method" while setting "paymentMethod" to NULL.
        const rawPm = newInvoice.paymentMethod || 'card';
        const dbCamelPm = (rawPm === 'card' || rawPm === 'cash' || rawPm === 'transfer') ? rawPm : null;
        // "invoiceNumber" is NOT NULL + UNIQUE in Supabase; 0 EUR Bono redemptions get a unique BONO- ID that never consumes a FAC sequence number.
        const dbInvoiceNum =
          newInvoice.invoiceNumber && newInvoice.invoiceNumber.trim()
            ? newInvoice.invoiceNumber.trim()
            : `BONO-${newInvoice.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10).toUpperCase()}`;

        // Complete matching payload with BOTH camelCase and snake_case for full DB schema compatibility
        const cleanPayload: Record<string, any> = {
          id: newInvoice.id,
          invoiceNumber: dbInvoiceNum,
          invoice_number: dbInvoiceNum,
          clientId: validClientId,
          client_id: validClientId,
          clientName: newInvoice.clientName,
          client_name: newInvoice.clientName,
          date: normalizedDate,
          paymentDate: normalizedPaymentDate || null,
          payment_date: normalizedPaymentDate || null,
          amount: Number(newInvoice.amount) || 0,
          originalAmount: Number(newInvoice.originalAmount ?? newInvoice.amount) || 0,
          original_amount: Number(newInvoice.originalAmount ?? newInvoice.amount) || 0,
          discountAmount: Number(newInvoice.discountAmount ?? 0),
          discount_amount: Number(newInvoice.discountAmount ?? 0),
          discountType: newInvoice.discountType || null,
          discount_type: newInvoice.discountType || null,
          discountLabel: newInvoice.discountLabel || null,
          discount_label: newInvoice.discountLabel || null,
          status: newInvoice.status || 'paid',
          paymentMethod: dbCamelPm,
          payment_method: rawPm,
          description: normalizeInvoiceDescription(newInvoice.description, newInvoice.clientName),
          language: normalizedPaymentDate ? `es|pay:${normalizedPaymentDate}` : 'es',
          noteId: newInvoice.noteId || null,
          note_id: newInvoice.noteId || null,
        };

        const result = await executeResilientInsert('invoices', [cleanPayload]);

        if (result.success && result.data) {
          const mapped = mapInvoiceFromDB(result.data);
          const finalInvoice: Invoice = {
            ...newInvoice,
            ...mapped,
            id: mapped.id || newInvoice.id,
            invoiceNumber: mapped.invoiceNumber || newInvoice.invoiceNumber,
            clientId: newInvoice.clientId || mapped.clientId,
            clientName: newInvoice.clientName || mapped.clientName,
            date: normalizedDate,
            paymentDate: normalizedPaymentDate,
            paymentMethod: mapped.paymentMethod || newInvoice.paymentMethod,
            noteId: newInvoice.noteId || mapped.noteId,
          };
          removeDeletedTombstone('invoices', finalInvoice.id, finalInvoice.invoiceNumber);
          setStoredInvoicePaymentDate(finalInvoice.id, finalInvoice.invoiceNumber, normalizedPaymentDate || null);
          const fresh = loadLocal('invoices', []);
          const fIdx = fresh.findIndex(i => i.id === finalInvoice.id || (finalInvoice.invoiceNumber && i.invoiceNumber === finalInvoice.invoiceNumber));
          if (fIdx !== -1) fresh[fIdx] = finalInvoice;
          else fresh.unshift(finalInvoice);
          saveLocal('invoices', fresh);
          return finalInvoice;
        } else {
          console.error('[createInvoice] Supabase resilient insert error:', result.error);
          throw new Error(result.error?.message || 'Erreur lors de l’enregistrement de la facture dans la base de données.');
        }
      } catch (err) {
        console.error('Supabase createInvoice exception:', err);
        throw err;
      }
    }

    return newInvoice;
  },

  async updateInvoice(invoice: Invoice): Promise<Invoice> {
    const normalizedDate = invoice.date ? String(invoice.date).split('T')[0] : new Date().toISOString().split('T')[0];
    const normalizedPaymentDate =
      invoice.status === 'pending'
        ? undefined
        : invoice.paymentDate
        ? String(invoice.paymentDate).split('T')[0]
        : normalizedDate;

    const normalizedInvoice: Invoice = {
      ...invoice,
      date: normalizedDate,
      paymentDate: normalizedPaymentDate,
    };

    setStoredInvoicePaymentDate(normalizedInvoice.id, normalizedInvoice.invoiceNumber, normalizedPaymentDate || null);

    // Save locally immediately to guarantee persistence
    const current = loadLocal('invoices', []);
    const index = current.findIndex(c => c.id === normalizedInvoice.id);
    if (index !== -1) {
      current[index] = normalizedInvoice;
      saveLocal('invoices', current);
    } else {
      current.unshift(normalizedInvoice);
      saveLocal('invoices', current);
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        let validClientId: string | null = null;
        if (normalizedInvoice.clientId && UUID_REGEX.test(normalizedInvoice.clientId)) {
          validClientId = normalizedInvoice.clientId;
        } else if (normalizedInvoice.clientName && !String(normalizedInvoice.description || '').toLowerCase().includes('tarjeta regalo')) {
          try {
            const { data: dbClients } = await supabase.from('clients').select('id, name, firstName, lastName');
            if (dbClients) {
              const cleanTarget = normalizedInvoice.clientName.trim().toLowerCase().replace(/\s+/g, ' ');
              const matched = dbClients.find(c => {
                const full1 = `${c.firstName || ''} ${c.lastName || ''}`.trim().toLowerCase().replace(/\s+/g, ' ');
                const full2 = `${c.lastName || ''} ${c.firstName || ''}`.trim().toLowerCase().replace(/\s+/g, ' ');
                const full3 = String(c.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
                return cleanTarget && (full1 === cleanTarget || full2 === cleanTarget || full3 === cleanTarget);
              });
              if (matched) validClientId = matched.id;
            }
          } catch {}
        }

        const rawPm = normalizedInvoice.paymentMethod || 'card';
        const dbCamelPm = (rawPm === 'card' || rawPm === 'cash' || rawPm === 'transfer') ? rawPm : null;
        const dbInvoiceNum =
          normalizedInvoice.invoiceNumber && normalizedInvoice.invoiceNumber.trim()
            ? normalizedInvoice.invoiceNumber.trim()
            : `BONO-${normalizedInvoice.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10).toUpperCase()}`;

        const cleanPayload: Record<string, any> = {
          invoiceNumber: dbInvoiceNum,
          invoice_number: dbInvoiceNum,
          clientId: validClientId,
          client_id: validClientId,
          clientName: normalizedInvoice.clientName,
          client_name: normalizedInvoice.clientName,
          date: normalizedDate,
          paymentDate: normalizedPaymentDate || null,
          payment_date: normalizedPaymentDate || null,
          amount: Number(normalizedInvoice.amount) || 0,
          status: normalizedInvoice.status || 'paid',
          paymentMethod: dbCamelPm,
          payment_method: rawPm,
          description: normalizeInvoiceDescription(normalizedInvoice.description, normalizedInvoice.clientName),
          language: normalizedPaymentDate ? `es|pay:${normalizedPaymentDate}` : 'es',
          originalAmount: Number(normalizedInvoice.originalAmount ?? normalizedInvoice.amount) || 0,
          original_amount: Number(normalizedInvoice.originalAmount ?? normalizedInvoice.amount) || 0,
          discountAmount: Number(normalizedInvoice.discountAmount ?? 0),
          discount_amount: Number(normalizedInvoice.discountAmount ?? 0),
          discountType: normalizedInvoice.discountType || null,
          discount_type: normalizedInvoice.discountType || null,
          discountLabel: normalizedInvoice.discountLabel || null,
          discount_label: normalizedInvoice.discountLabel || null,
          noteId: normalizedInvoice.noteId || null,
          note_id: normalizedInvoice.noteId || null,
        };

        const result = await executeResilientUpdate('invoices', normalizedInvoice.id, [cleanPayload]);
        if (result.success && result.data) {
          const mapped = mapInvoiceFromDB(result.data);
          const finalInvoice: Invoice = {
            ...normalizedInvoice,
            ...mapped,
            clientId: normalizedInvoice.clientId || mapped.clientId,
            clientName: normalizedInvoice.clientName || mapped.clientName,
            date: normalizedDate,
            paymentDate: normalizedPaymentDate,
            noteId: normalizedInvoice.noteId || mapped.noteId,
          };
          setStoredInvoicePaymentDate(finalInvoice.id, finalInvoice.invoiceNumber, normalizedPaymentDate || null);
          const fresh = loadLocal('invoices', []);
          const fIdx = fresh.findIndex(i => i.id === normalizedInvoice.id);
          if (fIdx !== -1) fresh[fIdx] = finalInvoice;
          saveLocal('invoices', fresh);
          return finalInvoice;
        } else {
          console.warn('[updateInvoice] Supabase update warning:', result.error);
        }
      } catch (err) {
        console.warn('Supabase updateInvoice exception:', err);
      }
    }

    return normalizedInvoice;
  },

  async deleteInvoice(id: string, invoiceNumber?: string): Promise<boolean> {
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const current = loadLocal('invoices', []);
    const target = current.find(i => i.id === id || i.invoiceNumber === id || (invoiceNumber && (i.invoiceNumber === invoiceNumber || i.id === invoiceNumber)));
    const targetNum = invoiceNumber || target?.invoiceNumber || (id.startsWith('FAC-') ? id : undefined);
    const targetId = target?.id || id;

    // Record tombstone ONLY for the unique row ID (never for invoiceNumber, which gets reused by future invoices)
    addDeletedTombstone('invoices', targetId);

    if (isSupabaseConfigured && supabase) {
      try {
        if (UUID_REGEX.test(targetId)) {
          await supabase.from('invoices').delete().eq('id', targetId);
        }
        if (targetNum) {
          await supabase.from('invoices').delete().eq('invoiceNumber', targetNum);
          await supabase.from('invoices').delete().eq('invoice_number', targetNum);
        }
      } catch (err: any) {
        console.warn('Supabase delete invoice exception:', err);
      }
    }

    const filtered = current.filter(i => i.id !== targetId && (!targetNum || i.invoiceNumber !== targetNum));
    saveLocal('invoices', filtered);
    return true;
  },

  // ==========================================
  // LOCAL & SUPABASE CALENDAR EVENTS
  // ==========================================
  async getLocalEvents(): Promise<CalendarEvent[]> {
    const localEvents = loadLocal('events', mockEvents);
    let allClients: Client[] = [];
    try {
      allClients = await this.getClients();
    } catch {
      allClients = loadLocal('clients', mockClients);
    }
    const clientMap = new Map(allClients.map(c => [c.id, c.name]));
    const clientByNameMap = new Map<string, Client>();
    allClients.forEach(c => {
      if (c.name) clientByNameMap.set(c.name.toLowerCase().trim(), c);
      if (c.firstName && c.lastName) {
        clientByNameMap.set(`${c.firstName} ${c.lastName}`.toLowerCase().trim(), c);
        clientByNameMap.set(`${c.lastName} ${c.firstName}`.toLowerCase().trim(), c);
      }
    });

    const enrichEvent = (ev: CalendarEvent): CalendarEvent => {
      // Non-appointment events (e.g. Pause déjeuner, Bloqué, Admin, Autre) should never be linked to clients
      if (ev.eventType && ev.eventType !== 'appointment') {
        return {
          ...ev,
          clientId: undefined,
          clientName: undefined,
        };
      }

      let resolvedClientId = ev.clientId;
      let resolvedClientName = ev.clientName;

      // 1. If we have a valid clientId pointing to an existing client, ALWAYS resolve to current up-to-date name
      if (resolvedClientId && clientMap.has(resolvedClientId)) {
        resolvedClientName = clientMap.get(resolvedClientId);
      } else if (resolvedClientName) {
        // If no valid clientId or not found, try matching by name to link clientId
        const matched = clientByNameMap.get(resolvedClientName.toLowerCase().trim());
        if (matched) {
          resolvedClientId = matched.id;
          resolvedClientName = matched.name;
        }
      } else if (ev.summary) {
        // Try resolving from summary (e.g. "LAURENT Marie - Consultation")
        const parts = ev.summary.split(' - ');
        const candidate = parts[0].trim();
        const matched = clientByNameMap.get(candidate.toLowerCase());
        if (matched) {
          resolvedClientId = matched.id;
          resolvedClientName = matched.name;
        } else if (parts.length > 1 && candidate.length > 1) {
          resolvedClientName = candidate;
        }
      }

      return {
        ...ev,
        clientId: resolvedClientId,
        clientName: resolvedClientName || ev.summary,
      };
    };

    if (isSupabaseConfigured && supabase) {
      try {
        let { data, error } = await supabase.from('calendar_events').select('*').order('start', { ascending: true });
        if (error && (error.message?.includes('relation') || error.code === '42P01')) {
          const fallback = await supabase.from('events').select('*').order('start', { ascending: true });
          data = fallback.data;
          error = fallback.error;
        }

        if (!error && data) {
          const filteredData = data.filter((row: any) => {
            const sum = String(row.summary || '');
            return (
              row.id !== '00000000-0000-4000-8000-743567000001' &&
              row.id !== '00000000-0000-4000-8000-6763616c0001' &&
              !sum.startsWith('__SYS_')
            );
          });
          const remoteEvents = filteredData.map(row => enrichEvent(mapEventFromDB(row)));
          return remoteEvents.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
        }
      } catch (err) {
        console.warn('Supabase getLocalEvents exception:', err);
      }
    }
    return localEvents
      .filter(ev => {
        const sum = String(ev.summary || '');
        return (
          ev.id !== '00000000-0000-4000-8000-743567000001' &&
          ev.id !== '00000000-0000-4000-8000-6763616c0001' &&
          !sum.startsWith('__SYS_')
        );
      })
      .map(enrichEvent)
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  },

  async createLocalEvent(event: Omit<CalendarEvent, 'id'> & { id?: string }): Promise<CalendarEvent> {
    const validId = (event.id && event.id.length > 10) ? event.id : crypto.randomUUID();
    const newEvent: CalendarEvent = {
      ...event,
      id: validId,
    };

    if (isSupabaseConfigured && supabase) {
      try {
        const descWithMeta = prepareDescriptionWithMeta(
          newEvent.description,
          newEvent.eventType,
          newEvent.googleEventId,
          newEvent.clientName
        );
        const snakePayload: Record<string, any> = {
          id: newEvent.id,
          summary: newEvent.summary,
          description: descWithMeta,
          start: newEvent.start,
          end: newEvent.end,
          client_id: (newEvent.clientId && newEvent.clientId.includes('-')) ? newEvent.clientId : null,
          client_name: newEvent.clientName || '',
          patient_name: newEvent.clientName || '',
          event_type: newEvent.eventType || 'appointment',
        };

        const camelPayload: Record<string, any> = {
          id: newEvent.id,
          summary: newEvent.summary,
          description: descWithMeta,
          start: newEvent.start,
          end: newEvent.end,
          clientId: (newEvent.clientId && newEvent.clientId.includes('-')) ? newEvent.clientId : null,
          clientName: newEvent.clientName || '',
          eventType: newEvent.eventType || 'appointment',
        };

        const timePayload: Record<string, any> = {
          id: newEvent.id,
          summary: newEvent.summary,
          description: descWithMeta,
          start_time: newEvent.start,
          end_time: newEvent.end,
          client_id: (newEvent.clientId && newEvent.clientId.includes('-')) ? newEvent.clientId : null,
          client_name: newEvent.clientName || '',
          event_type: newEvent.eventType || 'appointment',
        };

        const minimalPayload: Record<string, any> = {
          id: newEvent.id,
          summary: newEvent.summary,
          description: descWithMeta,
          start: newEvent.start,
          end: newEvent.end,
        };

        let result = await executeResilientInsert('calendar_events', [snakePayload, camelPayload, timePayload, minimalPayload]);

        if (!result.success && result.error && (result.error.message?.includes('relation') || result.error.code === '42P01')) {
          console.warn('[Supabase] calendar_events missing, retrying with table "events"');
          result = await executeResilientInsert('events', [snakePayload, camelPayload, timePayload, minimalPayload]);
        }

        if (result.success && result.data) {
          const mapped = mapEventFromDB(result.data);
          const finalEvent: CalendarEvent = {
            ...newEvent,
            ...mapped,
            clientId: newEvent.clientId || mapped.clientId,
            clientName: newEvent.clientName || mapped.clientName,
            summary: mapped.summary || newEvent.summary,
            eventType: newEvent.eventType || mapped.eventType || 'appointment',
            googleEventId: newEvent.googleEventId || mapped.googleEventId,
            isGoogleEvent: Boolean(mapped.googleEventId || newEvent.googleEventId || newEvent.isGoogleEvent),
          };
          return finalEvent;
        } else {
          console.error('[Supabase createLocalEvent error]', result.error);
        }
      } catch (err) {
        console.warn('Supabase createLocalEvent exception:', err);
      }
    }

    const current = loadLocal('events', mockEvents);
    const idx = current.findIndex(e => e.id === newEvent.id);
    if (idx !== -1) current[idx] = newEvent;
    else current.push(newEvent);
    saveLocal('events', current);
    return newEvent;
  },

  async updateLocalEvent(event: CalendarEvent): Promise<CalendarEvent> {
    if (isSupabaseConfigured && supabase) {
      try {
        const descWithMeta = prepareDescriptionWithMeta(
          event.description,
          event.eventType,
          event.googleEventId,
          event.clientName
        );
        const snakePayload: Record<string, any> = {
          summary: event.summary,
          description: descWithMeta,
          start: event.start,
          end: event.end,
          client_id: (event.clientId && event.clientId.includes('-')) ? event.clientId : null,
          client_name: event.clientName || '',
          patient_name: event.clientName || '',
          event_type: event.eventType || 'appointment',
        };

        const camelPayload: Record<string, any> = {
          summary: event.summary,
          description: descWithMeta,
          start: event.start,
          end: event.end,
          clientId: (event.clientId && event.clientId.includes('-')) ? event.clientId : null,
          clientName: event.clientName || '',
          eventType: event.eventType || 'appointment',
        };

        const timePayload: Record<string, any> = {
          summary: event.summary,
          description: descWithMeta,
          start_time: event.start,
          end_time: event.end,
          event_type: event.eventType || 'appointment',
        };

        const minimalUpdatePayload: Record<string, any> = {
          summary: event.summary,
          description: descWithMeta,
          start: event.start,
          end: event.end,
        };

        let result = await executeResilientUpdate('calendar_events', event.id, [
          snakePayload,
          camelPayload,
          timePayload,
          minimalUpdatePayload,
        ]);

        if (!result.success && result.error && (result.error.message?.includes('relation') || result.error.code === '42P01')) {
          result = await executeResilientUpdate('events', event.id, [
            snakePayload,
            camelPayload,
            timePayload,
            minimalUpdatePayload,
          ]);
        }

        if (result.success && result.data) {
          const mapped = mapEventFromDB(result.data);
          const finalEvent: CalendarEvent = {
            ...event,
            ...mapped,
            clientId: event.clientId || mapped.clientId,
            clientName: event.clientName || mapped.clientName,
            summary: mapped.summary || event.summary,
            eventType: event.eventType || mapped.eventType || 'appointment',
            googleEventId: event.googleEventId || mapped.googleEventId,
            isGoogleEvent: Boolean(mapped.googleEventId || event.googleEventId || event.isGoogleEvent),
          };
          return finalEvent;
        } else {
          console.error('[Supabase updateLocalEvent error]', result.error);
        }
      } catch (err) {
        console.warn('Supabase updateLocalEvent exception:', err);
      }
    }

    const current = loadLocal('events', mockEvents);
    const index = current.findIndex(e => e.id === event.id);
    if (index !== -1) {
      current[index] = event;
      saveLocal('events', current);
    }
    return event;
  },

  async deleteLocalEvent(id: string): Promise<boolean> {
    addDeletedTombstone('events', id);

    if (isSupabaseConfigured && supabase && id) {
      try {
        const { error } = await supabase.from('calendar_events').delete().eq('id', id);
        if (error && (error.message?.includes('relation') || error.code === '42P01')) {
          await supabase.from('events').delete().eq('id', id);
        }
      } catch (err) {
        console.warn('Supabase deleteLocalEvent exception:', err);
      }
    }

    const current = loadLocal('events', []);
    const filtered = current.filter(e => e.id !== id);
    saveLocal('events', filtered);
    return true;
  },

  async getDeletedCalendarTombstones(): Promise<
    Array<{
      eventId?: string;
      googleEventId?: string;
      start?: string;
      summary?: string;
      clientName?: string;
      deletedAt: number;
      pendingRemoteDelete?: boolean;
    }>
  > {
    const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
    const cutoff = Date.now() - MAX_AGE_MS;

    const localList = loadLocal<any>('gcal_deleted_events', []).filter(
      t => t && Number(t.deletedAt || 0) >= cutoff
    );

    let remoteList: any[] = [];
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('calendar_events')
          .select('description')
          .eq('id', '00000000-0000-4000-8000-6763616c0001')
          .maybeSingle();
        if (!error && data?.description) {
          const parsed = JSON.parse(data.description);
          if (Array.isArray(parsed)) {
            remoteList = parsed.filter(t => t && Number(t.deletedAt || 0) >= cutoff);
          }
        }
      } catch (err) {
        console.warn('Supabase getDeletedCalendarTombstones exception:', err);
      }
    }

    const mergedMap = new Map<string, any>();
    const keyOf = (t: any) =>
      String(
        (t.googleEventId || '').replace(/@google\.com$/i, '').trim() ||
          t.eventId ||
          `${t.start || ''}_${(t.clientName || t.summary || '').trim().toLowerCase()}`
      );

    for (const item of [...localList, ...remoteList]) {
      const k = keyOf(item);
      if (!k) continue;
      const existing = mergedMap.get(k);
      if (!existing) {
        mergedMap.set(k, item);
      } else {
        // Keep the most recent metadata; if either copy confirmed synced (false) after deletion, prefer synced
        const newer = (item.deletedAt || 0) >= (existing.deletedAt || 0) ? item : existing;
        mergedMap.set(k, {
          ...existing,
          ...newer,
          pendingRemoteDelete:
            item.pendingRemoteDelete === false || existing.pendingRemoteDelete === false
              ? false
              : Boolean(newer.pendingRemoteDelete),
        });
      }
    }

    const merged = Array.from(mergedMap.values())
      .sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0))
      .slice(0, 300);

    saveLocal('gcal_deleted_events', merged);
    return merged;
  },

  async recordDeletedCalendarEvent(
    event: Partial<CalendarEvent>,
    pendingRemoteDelete: boolean
  ): Promise<void> {
    const cleanGoogleId = event.googleEventId
      ? String(event.googleEventId).replace(/@google\.com$/i, '').trim()
      : undefined;
    if (event.id) addDeletedTombstone('events', event.id);
    if (cleanGoogleId) addDeletedTombstone('events', cleanGoogleId);

    const existing = await this.getDeletedCalendarTombstones();
    const entry = {
      eventId: event.id,
      googleEventId: cleanGoogleId,
      start: event.start,
      summary: event.summary,
      clientName: event.clientName,
      deletedAt: Date.now(),
      pendingRemoteDelete,
    };

    const filtered = existing.filter(t => {
      if (cleanGoogleId && t.googleEventId && t.googleEventId === cleanGoogleId) return false;
      if (event.id && t.eventId && t.eventId === event.id) return false;
      return true;
    });
    const nextList = [entry, ...filtered].slice(0, 300);
    saveLocal('gcal_deleted_events', nextList);

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('calendar_events').upsert({
          id: '00000000-0000-4000-8000-6763616c0001',
          summary: '__SYS_GCAL_DELETED__',
          description: JSON.stringify(nextList),
          start: '2000-01-01T00:00:00.000Z',
          end: '2000-01-01T00:01:00.000Z',
          client_id: null,
          clientId: null,
          client_name: null,
          clientName: null,
        });
      } catch (err) {
        console.warn('Supabase recordDeletedCalendarEvent exception:', err);
      }
    }
  },

  async markDeletedCalendarEventSynced(target: {
    eventId?: string;
    googleEventId?: string;
    start?: string;
  }): Promise<void> {
    const cleanGoogleId = target.googleEventId
      ? String(target.googleEventId).replace(/@google\.com$/i, '').trim()
      : undefined;
    const existing = await this.getDeletedCalendarTombstones();
    let changed = false;
    const nextList = existing.map(t => {
      const sameGoogle = Boolean(cleanGoogleId && t.googleEventId === cleanGoogleId);
      const sameId = Boolean(target.eventId && t.eventId === target.eventId);
      const sameStart = Boolean(target.start && t.start === target.start);
      if ((sameGoogle || sameId || sameStart) && t.pendingRemoteDelete) {
        changed = true;
        return { ...t, pendingRemoteDelete: false };
      }
      return t;
    });

    if (!changed) return;
    saveLocal('gcal_deleted_events', nextList);

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('calendar_events').upsert({
          id: '00000000-0000-4000-8000-6763616c0001',
          summary: '__SYS_GCAL_DELETED__',
          description: JSON.stringify(nextList),
          start: '2000-01-01T00:00:00.000Z',
          end: '2000-01-01T00:01:00.000Z',
          client_id: null,
          clientId: null,
          client_name: null,
          clientName: null,
        });
      } catch (err) {
        console.warn('Supabase markDeletedCalendarEventSynced exception:', err);
      }
    }
  },

  // ==========================================
  // GOOGLE REVIEWS (CUSTOM PATIENT FEEDBACK)
  // ==========================================
  async getGoogleReviews(): Promise<GoogleReview[]> {
    const local = loadLocal<GoogleReview>('google_reviews', []);
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.from('google_reviews').select('*').order('date', { ascending: false });
        if (!error && data) {
          return data.map(mapReviewFromDB);
        }
      } catch (err) {
        console.warn('Supabase getGoogleReviews exception:', err);
      }
    }
    return local;
  },

  async createGoogleReview(review: Omit<GoogleReview, 'id'> & { id?: string }): Promise<GoogleReview> {
    const newReview: GoogleReview = {
      ...review,
      id: review.id || crypto.randomUUID(),
    };

    if (isSupabaseConfigured && supabase) {
      try {
        const payload = {
          id: newReview.id,
          author: newReview.author,
          initials: newReview.initials,
          date: newReview.date,
          rating: newReview.rating,
          text: newReview.text,
        };

        const result = await executeResilientInsert('google_reviews', [payload]);
        if (result.success && result.data) {
          const mapped = mapReviewFromDB(result.data);
          return mapped;
        }
      } catch (err) {
        console.warn('Supabase createGoogleReview exception:', err);
      }
    }

    const current = loadLocal<GoogleReview>('google_reviews', []);
    current.unshift(newReview);
    saveLocal('google_reviews', current);
    return newReview;
  },

  async deleteGoogleReview(id: string): Promise<boolean> {
    addDeletedTombstone('google_reviews', id);
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('google_reviews').delete().eq('id', id);
      } catch (err) {
        console.warn('Supabase deleteGoogleReview exception:', err);
      }
    }
    const current = loadLocal<GoogleReview>('google_reviews', []);
    const filtered = current.filter(r => r.id !== id);
    saveLocal('google_reviews', filtered);
    return true;
  },

  // ==========================================
  // GIFT CARDS (TARJETAS REGALO - SOLO ESPAÑOL)
  // Stored in calendar_events with summary prefix "__SYS_GIFT_CARD__:"
  // (calendar_events allows client_id = null, unlike client_notes which enforces NOT NULL FK to clients)
  // ==========================================
  async getGiftCards(): Promise<GiftCard[]> {
    const parseGiftCardPayload = (rawJson: any, fallbackId: string, fallbackDate?: string): GiftCard | null => {
      try {
        if (!rawJson || typeof rawJson !== 'string') return null;
        const parsed = JSON.parse(rawJson);
        if (!parsed || !parsed.code) return null;
        const cleanId = String(parsed.id || fallbackId.replace(/^giftcard_/, ''));
        return {
          id: cleanId,
          code: String(parsed.code),
          recipientName: String(parsed.recipientName || ''),
          senderName: String(parsed.senderName || ''),
          serviceType: parsed.serviceType || 'single',
          serviceLabel: String(parsed.serviceLabel || '1 Sesión de Osteopatía'),
          sessionsCount: Number(parsed.sessionsCount) || 1,
          amount: Number(parsed.amount) || 60,
          showPrice: parsed.showPrice !== undefined ? Boolean(parsed.showPrice) : false,
          personalMessage: String(parsed.personalMessage || ''),
          issueDate: String(parsed.issueDate || new Date().toISOString().split('T')[0]).split('T')[0],
          expiryDate: String(parsed.expiryDate || '').split('T')[0],
          theme: parsed.theme || 'ivory',
          status: parsed.status || 'active',
          redeemedAt: parsed.redeemedAt || undefined,
          notes: parsed.notes || undefined,
          invoiceId: parsed.invoiceId || undefined,
          invoiceNumber: parsed.invoiceNumber || undefined,
          buyerClientId: parsed.buyerClientId || undefined,
          paymentMethod: parsed.paymentMethod || 'card',
          paymentStatus: parsed.paymentStatus || 'paid',
          paymentDate: parsed.paymentDate ? String(parsed.paymentDate).split('T')[0] : undefined,
          syncWithBilling: parsed.syncWithBilling !== undefined ? Boolean(parsed.syncWithBilling) : true,
          createdAt: parsed.createdAt || fallbackDate || new Date().toISOString(),
        };
      } catch {
        return null;
      }
    };

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('calendar_events')
          .select('*')
          .like('summary', '__SYS_GIFT_CARD__:%')
          .order('created_at', { ascending: false });

        if (!error && data) {
          const cards = data
            .map((row: any) => parseGiftCardPayload(row.description, String(row.id || ''), row.created_at))
            .filter((c): c is GiftCard => Boolean(c) && !isDeletedTombstone('gift_cards', c!.id, c!.code));
          return cards.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        }
      } catch (err) {
        console.warn('Supabase getGiftCards exception:', err);
      }
    }

    const local = loadLocal<GiftCard>('gift_cards', []);
    return local.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async saveGiftCard(card: GiftCard): Promise<GiftCard> {
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const rawId = (card.id || '').replace(/^giftcard_/, '');
    const cleanId = UUID_REGEX.test(rawId) ? rawId : crypto.randomUUID();
    const normalizedCard: GiftCard = {
      ...card,
      id: cleanId,
      issueDate: (card.issueDate || new Date().toISOString().split('T')[0]).split('T')[0],
      expiryDate: (card.expiryDate || '').split('T')[0],
      createdAt: card.createdAt || new Date().toISOString(),
    };

    removeDeletedTombstone('gift_cards', normalizedCard.id, normalizedCard.code);

    if (isSupabaseConfigured && supabase) {
      try {
        const payload = {
          id: normalizedCard.id,
          summary: `__SYS_GIFT_CARD__:${normalizedCard.code}`,
          description: JSON.stringify(normalizedCard),
          start: '2000-01-01T00:00:00.000Z',
          end: '2000-01-01T00:01:00.000Z',
          client_id: null,
          clientId: null,
          client_name: null,
          clientName: null,
        };
        const { error } = await supabase.from('calendar_events').upsert(payload);
        if (error) {
          console.warn('Supabase saveGiftCard error:', error);
          throw new Error(error.message || 'Error guardando tarjeta regalo en Supabase');
        }
      } catch (err) {
        console.warn('Supabase saveGiftCard exception:', err);
        throw err;
      }
    }

    const current = loadLocal<GiftCard>('gift_cards', []);
    const idx = current.findIndex(c => c.id === normalizedCard.id);
    if (idx !== -1) current[idx] = normalizedCard;
    else current.unshift(normalizedCard);
    saveLocal('gift_cards', current);
    return normalizedCard;
  },

  async deleteGiftCard(id: string, code?: string): Promise<boolean> {
    const cleanId = id.replace(/^giftcard_/, '');
    addDeletedTombstone('gift_cards', cleanId);
    if (code) addDeletedTombstone('gift_cards', code);

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('calendar_events').delete().eq('id', cleanId);
        if (code) {
          await supabase.from('calendar_events').delete().eq('summary', `__SYS_GIFT_CARD__:${code}`);
        }
      } catch (err) {
        console.warn('Supabase deleteGiftCard exception:', err);
      }
    }

    const current = loadLocal<GiftCard>('gift_cards', []);
    const filtered = current.filter(c => c.id !== cleanId);
    saveLocal('gift_cards', filtered);
    return true;
  }
};
