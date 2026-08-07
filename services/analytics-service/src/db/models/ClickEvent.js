import mongoose from 'mongoose';

/**
 * Raw click event — one document per redirect.
 * Optimized for time-series queries and aggregation pipelines.
 */
const clickEventSchema = new mongoose.Schema(
  {
    linkId:    { type: Number, required: true, index: true },
    shortCode: { type: String, required: true, index: true },
    userId:    { type: Number, required: true, index: true },
    referrer:  { type: String, default: '' },
    userAgent: { type: String, default: '' },
    ip:        { type: String, default: '' },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  {
    collection: 'click_events',
    timeseries: {
      timeField: 'timestamp',
      metaField: 'linkId',
      granularity: 'seconds',
    },
  }
);

// Compound index for per-link time-range queries
clickEventSchema.index({ linkId: 1, timestamp: -1 });
clickEventSchema.index({ userId: 1, timestamp: -1 });

export const ClickEvent = mongoose.model('ClickEvent', clickEventSchema);
