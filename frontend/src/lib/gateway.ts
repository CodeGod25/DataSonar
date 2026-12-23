import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

export const GATEWAY_API_URL =
  process.env.NEXT_PUBLIC_GATEWAY_API_URL || 'http://localhost:3100/api/v1';
export const INGESTION_API_URL =
  process.env.NEXT_PUBLIC_INGESTION_API_URL || 'http://localhost:3001/api/v1';

const ACCESS_TOKEN_KEY = 'token';
const REFRESH_TOKEN_KEY = 'refreshToken';
const USER_KEY = 'datasonar-user';

export type UserRole = 'ADMIN' | 'EDITOR' | 'VIEWER';

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  status: string;
  emailVerified?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  isActive: boolean;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface CreatedApiKey extends ApiKeyItem {
  rawKey: string;
}

export interface RegistryPipeline {
  id: string;
  name: string;
  description: string | null;
  sourceType: string;
  sourceConfig: Record<string, unknown>;
  status: string;
  lastEventAt: string | null;
  eventCount: string;
  createdAt: string;
  updatedAt: string;
}

export type AlertChannel = 'EMAIL' | 'SLACK' | 'WEBHOOK';
export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface AlertConfigItem {
  id: string;
  name: string;
  channel: AlertChannel;
  destination: string;
  severityFilter: AlertSeverity[];
  sourceFilter: string[];
  isActive: boolean;
  cooldownMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface AlertConfigInput {
  name: string;
  channel: AlertChannel;
  destination: string;
  severityFilter: AlertSeverity[];
  sourceFilter: string[];
  cooldownMinutes: number;
}

export type AlertDeliveryStatus = 'SENT' | 'FAILED' | 'SUPPRESSED';

export interface AlertDeliveryItem {
  id: string;
  ruleId: string | null;
  ruleName: string;
  channel: AlertChannel;
  destination: string;
  alertId: string | null;
  sourceId: string | null;
  pipelineId: string | null;
  severity: string | null;
  anomalyTypes: string[];
  summary: string | null;
  qualityScore: number | null;
  status: AlertDeliveryStatus;
  error: string | null;
  attempts?: number;
  createdAt: string;
}

export interface AlertDeliveryFilters {
  limit?: number;
  offset?: number;
  status?: AlertDeliveryStatus;
  channel?: AlertChannel;
}

export interface AlertDeliveryResult {
  deliveries: AlertDeliveryItem[];
  total: number;
}

export interface AdminUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  lastLoginAt: string | null;
  createdAt: string;
}

export type AuditAction = 'LOGIN' | 'LOGOUT' | 'CREATE' | 'UPDATE' | 'DELETE' | 'API_CALL';

export interface AuditLogItem {
  id: string;
  userId: string | null;
  action: AuditAction;
  resource: string;
  resourceId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: { id: string; email: string; firstName: string; lastName: string } | null;
}

export interface CreatePipelineInput {
  name: string;
  description?: string;
  sourceType: 'database' | 'api' | 'file' | 'stream' | 'webhook';
  sourceConfig: Record<string, unknown>;
}

export interface UpdatePipelineInput {
  description?: string;
  sourceConfig?: Record<string, unknown>;
  status?: 'ACTIVE' | 'PAUSED';
}

export type ConnectorEngine = 'postgres' | 'mysql';

export interface ConnectorState {
  pipelineId: string;
  lastRunAt: string | null;
  lastStatus: 'SUCCESS' | 'FAILED' | null;
  lastError: string | null;
  lastRows: number | null;
  lastDurationMs: number | null;
  lastEventId: string | null;
  totalRuns: number;
}

export interface ConnectorSchedule {
  intervalSeconds: number;
  pipelineStatus: string;
  enabled: boolean;
}

export interface ConnectorStatus {
  pipelineId: string;
  pipeline: string;
  status: string;
  state: ConnectorState | null;
  schedule?: ConnectorSchedule;
}

export interface ConnectorRunResult {
  eventId: string;
  rows: number;
  sampleRows: number;
  durationMs: number;
}

export type MetricRuleMetric = 'quality_score' | 'record_count' | 'anomaly_count' | 'no_events';
export type MetricRuleComparator = 'lt' | 'gt';

export interface MetricAlertRuleItem {
  id: string;
  name: string;
  pipeline: string;
  metric: MetricRuleMetric;
  comparator: MetricRuleComparator;
  threshold: number;
  windowMinutes: number;
  severity: AlertSeverity;
  channel: AlertChannel;
  destination: string;
  cooldownMinutes: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MetricAlertRuleInput {
  name: string;
  pipeline: string;
  metric: MetricRuleMetric;
  comparator: MetricRuleComparator;
  threshold: number;
  windowMinutes: number;
  severity: AlertSeverity;
  channel: AlertChannel;
  destination: string;
  cooldownMinutes: number;
}

export interface DeadLetterEvent {
  receivedAt: string;
  sourceId: string;
  sourceName: string;
  sourceType: string;
  eventId: string | null;
  sourceIp: string;
  errors: Array<{ field: string; message: string }>;
  payload: string;
}

// ---------------------------------------------------------------------------
// Session storage and change notifications
// ---------------------------------------------------------------------------

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined = undefined;
let cachedUser: SessionUser | null = null;

function canUseStorage(): boolean {
  return typeof window !== 'undefined';
}

export function getAccessToken(): string | null {
  if (!canUseStorage()) return null;
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (!canUseStorage()) return null;
  return window.localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function getStoredUser(): SessionUser | null {
  if (!canUseStorage()) return null;
  const raw = window.localStorage.getItem(USER_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedUser = raw ? (JSON.parse(raw) as SessionUser) : null;
    } catch {
      cachedUser = null;
    }
  }
  return cachedUser;
}

export function subscribeAuth(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyAuthChange(): void {
  cachedRaw = undefined;
  listeners.forEach((listener) => listener());
}

function setTokens(tokens: AuthTokens): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  window.localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

function persistSession(user: SessionUser, tokens: AuthTokens): void {
  if (!canUseStorage()) return;
  setTokens(tokens);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  notifyAuthChange();
}

function persistUser(user: SessionUser): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  notifyAuthChange();
}

export function clearSession(): void {
  if (!canUseStorage()) return;
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
  notifyAuthChange();
}

// ---------------------------------------------------------------------------
// Gateway client with refresh-token retry
// ---------------------------------------------------------------------------

const gateway = axios.create({
  baseURL: GATEWAY_API_URL,
  headers: { 'Content-Type': 'application/json' },
});

gateway.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  try {
    const { data } = await axios.post(`${GATEWAY_API_URL}/auth/refresh`, { refreshToken });
    const tokens = data.data.tokens as AuthTokens;
    setTokens(tokens);
    return tokens.accessToken;
  } catch {
    clearSession();
    return null;
  }
}

gateway.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;
    const isAuthCall = Boolean(original?.url?.startsWith('/auth/login') || original?.url?.startsWith('/auth/register') || original?.url?.startsWith('/auth/refresh'));

    if (error.response?.status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true;
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      const newToken = await refreshPromise;
      if (newToken) {
        original.headers.Authorization = `Bearer ${newToken}`;
        return gateway(original);
      }
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string; errors?: Array<{ field?: string; message?: string }> }
      | undefined;
    if (data?.errors?.length && data.errors[0]?.message) {
      const first = data.errors[0];
      return first.field ? `${first.field}: ${first.message}` : first.message || fallback;
    }
    if (data?.message) return data.message;
  }
  return fallback;
}

// ---------------------------------------------------------------------------
// Auth API
// ---------------------------------------------------------------------------

export async function loginWithEmail(email: string, password: string): Promise<SessionUser> {
  const { data } = await gateway.post('/auth/login', { email, password });
  const user = data.data.user as SessionUser;
  persistSession(user, data.data.tokens as AuthTokens);
  return user;
}

export async function registerUser(input: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}): Promise<{ user: SessionUser; verificationSent: boolean }> {
  const { data } = await gateway.post('/auth/register', input);
  return {
    user: data.data.user as SessionUser,
    verificationSent: Boolean(data.data.verificationSent),
  };
}

export async function verifyEmailToken(token: string): Promise<void> {
  await gateway.post('/auth/verify-email', { token });
}

export async function resendVerification(email: string): Promise<void> {
  await gateway.post('/auth/resend-verification', { email });
}

export async function fetchProfile(): Promise<SessionUser> {
  const { data } = await gateway.get('/auth/profile');
  const user = data.data.user as SessionUser;
  persistUser(user);
  return user;
}

export async function updateProfile(input: {
  firstName?: string;
  lastName?: string;
  email?: string;
}): Promise<{ user: SessionUser; verificationSent: boolean; message: string }> {
  const { data } = await gateway.patch('/auth/profile', input);
  const user = data.data.user as SessionUser;
  persistUser(user);
  return {
    user,
    verificationSent: Boolean(data.data.verificationSent),
    message: String(data.message || 'Profile updated'),
  };
}

export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await gateway.post('/auth/change-password', { currentPassword, newPassword });
}

export async function forgotPassword(email: string): Promise<void> {
  await gateway.post('/auth/forgot-password', { email });
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await gateway.post('/auth/reset-password', { token, newPassword });
}

export async function listApiKeys(): Promise<ApiKeyItem[]> {
  const { data } = await gateway.get('/auth/api-keys');
  return data.data.apiKeys as ApiKeyItem[];
}

export async function createApiKey(input: {
  name: string;
  scopes: string[];
}): Promise<CreatedApiKey> {
  const { data } = await gateway.post('/auth/api-keys', input);
  return data.data as CreatedApiKey;
}

export async function rotateApiKey(id: string): Promise<CreatedApiKey> {
  const { data } = await gateway.post(`/auth/api-keys/${id}/rotate`);
  return data.data as CreatedApiKey;
}

export async function revokeApiKey(id: string): Promise<void> {
  await gateway.delete(`/auth/api-keys/${id}`);
}

// ---------------------------------------------------------------------------
// Pipeline registry API
// ---------------------------------------------------------------------------

export async function getRegistryPipeline(id: string): Promise<RegistryPipeline> {
  const { data } = await gateway.get(`/pipelines/${id}`);
  return data.data.pipeline as RegistryPipeline;
}

export async function createPipeline(input: CreatePipelineInput): Promise<RegistryPipeline> {
  const { data } = await gateway.post('/pipelines', input);
  return data.data.pipeline as RegistryPipeline;
}

export async function updatePipeline(
  id: string,
  input: UpdatePipelineInput
): Promise<RegistryPipeline> {
  const { data } = await gateway.patch(`/pipelines/${id}`, input);
  return data.data.pipeline as RegistryPipeline;
}

export async function deletePipeline(id: string): Promise<void> {
  await gateway.delete(`/pipelines/${id}`);
}

// ---------------------------------------------------------------------------
// Database connector API
// ---------------------------------------------------------------------------

export async function getConnectorStatus(pipelineId: string): Promise<ConnectorStatus> {
  const { data } = await gateway.get(`/pipelines/${pipelineId}/connector`);
  return data.data as ConnectorStatus;
}

export async function runConnector(pipelineId: string): Promise<ConnectorRunResult> {
  const { data } = await gateway.post(`/pipelines/${pipelineId}/connector/run`);
  return data.data as ConnectorRunResult;
}

export async function testConnector(
  sourceConfig: Record<string, unknown>
): Promise<{ message: string; columns: string[] }> {
  const { data } = await gateway.post('/pipelines/connector/test', sourceConfig);
  return {
    message: (data?.message as string) || 'Connection OK.',
    columns: (data?.data?.columns as string[]) || [],
  };
}

// ---------------------------------------------------------------------------
// Alert settings API
// ---------------------------------------------------------------------------

export async function listAlertConfigs(): Promise<AlertConfigItem[]> {
  const { data } = await gateway.get('/alert-configs');
  return data.data.alertConfigs as AlertConfigItem[];
}

export async function createAlertConfig(input: AlertConfigInput): Promise<AlertConfigItem> {
  const { data } = await gateway.post('/alert-configs', input);
  return data.data.alertConfig as AlertConfigItem;
}

export async function deleteAlertConfig(id: string): Promise<void> {
  await gateway.delete(`/alert-configs/${id}`);
}

export async function testAlertConfig(id: string): Promise<{ message: string }> {
  const { data } = await gateway.post(`/alert-configs/${id}/test`);
  return { message: (data?.message as string) || 'Test alert sent.' };
}

// ---------------------------------------------------------------------------
// Metric alert rules API
// ---------------------------------------------------------------------------

export async function listMetricAlertRules(): Promise<MetricAlertRuleItem[]> {
  const { data } = await gateway.get('/metric-alert-rules');
  return (data.data.rules || []) as MetricAlertRuleItem[];
}

export async function createMetricAlertRule(
  input: MetricAlertRuleInput
): Promise<MetricAlertRuleItem> {
  const { data } = await gateway.post('/metric-alert-rules', input);
  return data.data.rule as MetricAlertRuleItem;
}

export async function deleteMetricAlertRule(id: string): Promise<void> {
  await gateway.delete(`/metric-alert-rules/${id}`);
}

export async function testMetricAlertRule(id: string): Promise<{ message: string }> {
  const { data } = await gateway.post(`/metric-alert-rules/${id}/test`);
  return { message: (data?.message as string) || 'Test alert sent.' };
}

export async function resendAlertDelivery(id: string): Promise<{ message: string }> {
  const { data } = await gateway.post(`/alert-deliveries/${id}/resend`);
  return { message: (data?.message as string) || 'Alert resent' };
}

export async function createDashboardShareLink(): Promise<{
  token: string;
  expiresAt: string;
}> {
  const { data } = await gateway.post('/share/dashboard-link');
  return {
    token: String(data.data.token),
    expiresAt: String(data.data.expiresAt),
  };
}

export async function listAlertDeliveries(
  filters: AlertDeliveryFilters = {}
): Promise<AlertDeliveryResult> {
  const params: Record<string, string | number> = {
    limit: filters.limit ?? 50,
    offset: filters.offset ?? 0,
  };
  if (filters.status) params.status = filters.status;
  if (filters.channel) params.channel = filters.channel;

  const { data } = await gateway.get('/alert-deliveries', { params });
  return {
    deliveries: (data.data.deliveries || []) as AlertDeliveryItem[],
    total: Number(data.data.total || 0),
  };
}

// ---------------------------------------------------------------------------
// Admin API: users and audit log
// ---------------------------------------------------------------------------

export async function listUsers(): Promise<AdminUser[]> {
  const { data } = await gateway.get('/users');
  return (data.data.users || []) as AdminUser[];
}

export async function updateUser(
  id: string,
  input: { role?: UserRole; status?: AdminUser['status'] }
): Promise<AdminUser> {
  const { data } = await gateway.patch(`/users/${id}`, input);
  return data.data.user as AdminUser;
}

export async function listAuditLogs(filters: {
  limit?: number;
  offset?: number;
  action?: AuditAction;
  resource?: string;
} = {}): Promise<{ logs: AuditLogItem[]; total: number }> {
  const params: Record<string, string | number> = {
    limit: filters.limit ?? 50,
    offset: filters.offset ?? 0,
  };
  if (filters.action) params.action = filters.action;
  if (filters.resource) params.resource = filters.resource;

  const { data } = await gateway.get('/audit-logs', { params });
  return {
    logs: (data.data.logs || []) as AuditLogItem[],
    total: Number(data.data.total || 0),
  };
}

// ---------------------------------------------------------------------------
// Ingestion API
// ---------------------------------------------------------------------------

export async function fetchDeadLetters(limit = 50): Promise<DeadLetterEvent[]> {
  const { data } = await axios.get(`${INGESTION_API_URL}/dlq`, { params: { limit } });
  return (data.data.events || []) as DeadLetterEvent[];
}

export interface IngestAcceptedResponse {
  status: 'accepted';
  eventId: string;
  receivedAt: string;
  processingTimeMs: number;
  schemaVersion: string;
}

export async function ingestEvent(payload: unknown): Promise<IngestAcceptedResponse> {
  const { data } = await axios.post(`${INGESTION_API_URL}/ingest`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });
  return data as IngestAcceptedResponse;
}
