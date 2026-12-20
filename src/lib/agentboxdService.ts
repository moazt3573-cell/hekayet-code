import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export type AgentboxdDraftCategory =
  | 'support'
  | 'competition'
  | 'instructor_report'
  | 'agent';

export type AgentboxdApprovalStatus = 'draft' | 'approved' | 'rejected' | 'sent';

export interface AgentboxdStatusResponse {
  configured: boolean;
  baseUrlValid: boolean;
  baseUrlHost: string | null;
  webhookSecretConfigured: boolean;
  defaultInboxConfigured: boolean;
}

export interface AgentboxdDraftDoc {
  id: string;
  threadId?: string;
  inboxId?: string;
  recipientEmails: string[];
  subject: string;
  bodyText: string;
  category: AgentboxdDraftCategory;
  requiresApproval: boolean;
  approvalStatus: AgentboxdApprovalStatus;
  approvedBy?: string;
  approvalReason?: string;
  authorUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgentboxdThreadDoc {
  id: string;
  inboxId: string;
  category: 'support' | 'competition' | 'instructor' | 'agent';
  status: 'open' | 'draft_ready' | 'awaiting_approval' | 'sent' | 'closed';
  subject: string;
  senderEmail?: string;
  latestSummary: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgentboxdInboxSummary {
  id?: string;
  email?: string;
  address?: string;
  display_name?: string;
  username?: string;
}

function makeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in required to access Agentboxd.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function agentboxdFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = await getAuthHeaders();
  const resp = await fetch(path, {
    ...init,
    headers: {
      ...headers,
      ...(init.headers || {}),
    },
  });
  const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    const message =
      typeof json.message === 'string'
        ? json.message
        : typeof json.error === 'string'
          ? json.error
          : `Agentboxd request failed (${resp.status})`;
    throw new Error(message);
  }
  return json as T;
}

export async function fetchAgentboxdStatus(): Promise<AgentboxdStatusResponse> {
  const json = await agentboxdFetch<{ ok: boolean; status: AgentboxdStatusResponse }>(
    '/api/agentboxd/status',
  );
  return json.status;
}

export async function listAgentboxdInboxes(): Promise<AgentboxdInboxSummary[]> {
  const json = await agentboxdFetch<{ ok: boolean; data: unknown }>('/api/agentboxd/inboxes');
  if (Array.isArray(json.data)) return json.data as AgentboxdInboxSummary[];
  if (json.data && typeof json.data === 'object') {
    const obj = json.data as Record<string, unknown>;
    if (Array.isArray(obj.inboxes)) return obj.inboxes as AgentboxdInboxSummary[];
    if (Array.isArray(obj.data)) return obj.data as AgentboxdInboxSummary[];
  }
  return [];
}

export async function generateSupportDraft(params: {
  subject: string;
  studentMessage: string;
  inboxId?: string;
  locale: 'ar' | 'en';
}): Promise<{
  category: AgentboxdDraftCategory;
  subject: string;
  draftText: string;
  requiresApproval: boolean;
}> {
  return agentboxdFetch('/api/agentboxd/support/draft', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function generateCompetitionDraft(params: {
  title: string;
  summary: string;
  eventDate?: string;
  recipients: string[];
  locale: 'ar' | 'en';
}): Promise<{
  category: AgentboxdDraftCategory;
  subject: string;
  recipients: string[];
  draftText: string;
  requiresApproval: boolean;
}> {
  return agentboxdFetch('/api/agentboxd/competition/notify', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function generateInstructorReportDraft(params: {
  studentName: string;
  solvedCount: number;
  streak: number;
  weakTopics?: string[];
  notes?: string;
  locale: 'ar' | 'en';
}): Promise<{
  category: AgentboxdDraftCategory;
  subject: string;
  draftText: string;
  requiresApproval: boolean;
}> {
  return agentboxdFetch('/api/agentboxd/instructor/report-draft', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function sendAgentboxdEmail(params: {
  inboxId: string;
  to: string[];
  subject: string;
  text: string;
  category: AgentboxdDraftCategory;
  humanApproved?: boolean;
  approvalReason?: string;
}): Promise<unknown> {
  const { inboxId, ...payload } = params;
  return agentboxdFetch(`/api/agentboxd/inboxes/${encodeURIComponent(inboxId)}/send`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- Client-SDK Firestore Persistence (Starter Tier compliant) ---

export async function saveAgentboxdDraft(params: {
  authorUid: string;
  recipientEmails: string[];
  subject: string;
  bodyText: string;
  category: AgentboxdDraftCategory;
  requiresApproval: boolean;
  inboxId?: string;
  threadId?: string;
}): Promise<AgentboxdDraftDoc> {
  const id = makeDocId('draft');
  const docPath = `agentboxdDrafts/${id}`;
  const payload: Record<string, unknown> = {
    id,
    recipientEmails: params.recipientEmails.slice(0, 20),
    subject: params.subject.trim().slice(0, 240),
    bodyText: params.bodyText.trim().slice(0, 12000),
    category: params.category,
    requiresApproval: params.requiresApproval,
    approvalStatus: 'draft',
    authorUid: params.authorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.inboxId?.trim()) payload.inboxId = params.inboxId.trim().slice(0, 128);
  if (params.threadId?.trim()) payload.threadId = params.threadId.trim().slice(0, 128);

  try {
    await setDoc(doc(db, 'agentboxdDrafts', id), payload);
    return {
      id,
      recipientEmails: payload.recipientEmails as string[],
      subject: payload.subject as string,
      bodyText: payload.bodyText as string,
      category: params.category,
      requiresApproval: params.requiresApproval,
      approvalStatus: 'draft',
      authorUid: params.authorUid,
      inboxId: params.inboxId,
      threadId: params.threadId,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function listAgentboxdDrafts(maxRows = 20): Promise<AgentboxdDraftDoc[]> {
  try {
    const q = query(
      collection(db, 'agentboxdDrafts'),
      orderBy('updatedAt', 'desc'),
      limit(Math.min(50, Math.max(1, maxRows))),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AgentboxdDraftDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'agentboxdDrafts');
  }
}

export async function updateAgentboxdDraftStatus(params: {
  draftId: string;
  approvalStatus: AgentboxdApprovalStatus;
  reviewerUid: string;
  approvalReason?: string;
}): Promise<void> {
  const docPath = `agentboxdDrafts/${params.draftId}`;
  const patch: Record<string, unknown> = {
    approvalStatus: params.approvalStatus,
    updatedAt: serverTimestamp(),
  };
  if (params.approvalStatus === 'approved' || params.approvalStatus === 'rejected') {
    patch.approvedBy = params.reviewerUid;
  }
  if (params.approvalReason?.trim()) {
    patch.approvalReason = params.approvalReason.trim().slice(0, 400);
  }
  try {
    await updateDoc(doc(db, 'agentboxdDrafts', params.draftId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function recordAgentboxdAuditLog(params: {
  actorUid: string;
  action: string;
  status: 'ok' | 'denied' | 'error' | 'approval_required';
  approvalRequired: boolean;
  resourceId?: string;
  note?: string;
}): Promise<void> {
  const id = makeDocId('audit');
  const docPath = `agentboxdAuditLogs/${id}`;
  const payload: Record<string, unknown> = {
    id,
    action: params.action.slice(0, 80),
    actorUid: params.actorUid,
    status: params.status,
    approvalRequired: params.approvalRequired,
    createdAt: serverTimestamp(),
  };
  if (params.resourceId?.trim()) payload.resourceId = params.resourceId.trim().slice(0, 160);
  if (params.note?.trim()) payload.note = params.note.trim().slice(0, 400);
  try {
    await setDoc(doc(db, 'agentboxdAuditLogs', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}
