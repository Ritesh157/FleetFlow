import { model, Schema } from 'mongoose';

import { companyIdField } from './common';

/** A record of who did what. Entries are written once and never edited. */
const auditLogSchema = new Schema(
  {
    companyId: companyIdField,
    /** Absent when the system acted, for example a scheduled re-optimization. */
    userId: { type: Schema.Types.ObjectId, ref: 'User', immutable: true },
    action: { type: String, required: true, immutable: true },
    entityType: { type: String, required: true, immutable: true },
    entityId: { type: Schema.Types.ObjectId, immutable: true },
    details: { type: Schema.Types.Mixed, immutable: true },
  },
  { collection: 'auditLogs', timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ companyId: 1, createdAt: -1 });

export const AuditLogModel = model('AuditLog', auditLogSchema);
