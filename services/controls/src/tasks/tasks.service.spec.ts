import { BadRequestException } from '@nestjs/common';
import { TasksService } from './tasks.service';

function fixture() {
  const parentId = 'control-1';
  const record = {
    id: 'task-1',
    title: 'Initial',
    status: 'open',
    entityType: 'control',
    entityId: 'implementation-1',
    createdById: 'creator',
  };
  const db = {
    controlImplementation: { findFirst: jest.fn().mockResolvedValue({ controlId: parentId }) },
    frameworkRequirement: {
      findFirst: jest.fn().mockResolvedValue({ frameworkId: 'framework-1' }),
    },
    user: { findFirst: jest.fn().mockResolvedValue({ id: 'assignee' }) },
    task: {
      findFirst: jest.fn(async () => ({ ...record })),
      create: jest.fn(async ({ data }) => ({ ...record, ...data })),
      update: jest.fn(async ({ data }) => Object.assign(record, data)),
    },
  };
  const notifications = { create: jest.fn() };
  const service = new TasksService(
    db as unknown as ConstructorParameters<typeof TasksService>[0],
    notifications as unknown as ConstructorParameters<typeof TasksService>[1]
  );
  return { service, db, notifications, record, parentId };
}

describe('TasksService editor contract', () => {
  it.each(['', '  \t '])('rejects blank titles before writing (%j)', async (title) => {
    const { service, db, record } = fixture();
    await expect(service.create('org', 'creator', { ...record, title })).rejects.toThrow(
      BadRequestException
    );
    await expect(service.update(record.id, 'org', { title })).rejects.toThrow(BadRequestException);
    expect(db.task.create).not.toHaveBeenCalled();
    expect(db.task.update).not.toHaveBeenCalled();
  });

  it('persists trimmed titles and calendar dates and supplies control context for task links', async () => {
    const { service, notifications, record, parentId } = fixture();
    const created = await service.create('org', 'creator', {
      entityType: 'control',
      entityId: record.entityId,
      title: '  Draft  ',
      dueDate: '2028-02-29',
      assigneeId: 'assignee',
    });
    expect(created.title).toBe('Draft');
    expect(created.dueDate?.toISOString()).toBe('2028-02-29T00:00:00.000Z');
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ controlId: parentId, taskId: record.id }),
      })
    );
    await service.update(record.id, 'org', { title: '  Brief  ', dueDate: null });
    expect(record).toMatchObject({ title: 'Brief', dueDate: null });
    await service.update(record.id, 'org', { status: 'completed' });
    expect(record.title).toBe('Brief');
    expect(notifications.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ controlId: parentId, taskTitle: 'Brief' }),
      })
    );
  });

  it('supplies the framework ID on a reassigned requirement task', async () => {
    const { service, notifications, record } = fixture();
    record.entityType = 'requirement';
    record.entityId = 'requirement-1';
    await service.update(record.id, 'org', { assigneeId: 'assignee' });
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        entityId: 'requirement-1',
        metadata: expect.objectContaining({ frameworkId: 'framework-1' }),
      })
    );
  });
});
