import { notificationsApi } from '@/lib/api';

export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  isRead: boolean;
  readAt?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export async function loadNotifications(limit: number, unreadOnly: boolean) {
  const response = await notificationsApi.list({ limit, unreadOnly });
  if (!Array.isArray(response.data?.notifications)) {
    throw new Error('Invalid notifications response');
  }
  return response;
}

export function notificationLink({ entityType, entityId, metadata }: Notification): string | null {
  if (!entityId) return null;
  const id = encodeURIComponent(entityId);
  const parent = (key: string) => {
    const value = metadata?.[key];
    return typeof value === 'string' && value ? encodeURIComponent(value) : null;
  };
  const controlId = parent('controlId');
  const frameworkId = parent('frameworkId');
  const riskId = parent('riskId');
  switch (entityType) {
    case 'control':
      return `/controls/${controlId ?? id}`;
    case 'requirement':
      return frameworkId ? `/frameworks/${frameworkId}?requirement=${id}` : '/frameworks';
    case 'evidence':
      return `/evidence/${id}`;
    case 'policy':
      return `/policies/${id}`;
    case 'risk':
      return `/risks/${id}`;
    case 'risk_workflow_task':
      return riskId ? `/risks/${riskId}` : '/risk-queue';
    case 'task':
      // There is no standalone task page. Older events may lack parent metadata.
      if (controlId) return `/controls/${controlId}`;
      if (riskId) return `/risks/${riskId}`;
      if (frameworkId) {
        const requirementId = parent('requirementId');
        return `/frameworks/${frameworkId}${requirementId ? `?requirement=${requirementId}` : ''}`;
      }
      return '/settings/notifications';
    case 'integration':
      return '/integrations';
    default:
      return null;
  }
}
