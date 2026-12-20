import { model, Schema } from 'mongoose';

import { companyIdField } from './common';

/** An alert shown to one user. */
const notificationSchema = new Schema(
  {
    companyId: companyIdField,
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['route_change', 'delay', 'incident'], required: true },
    message: { type: String, required: true, trim: true },
    routePlanId: { type: Schema.Types.ObjectId, ref: 'RoutePlan' },
    /** Absent while unread. */
    readAt: Date,
  },
  { collection: 'notifications', timestamps: true },
);

notificationSchema.index({ companyId: 1, userId: 1, createdAt: -1 });

export const NotificationModel = model('Notification', notificationSchema);
