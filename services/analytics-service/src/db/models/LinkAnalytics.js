import mongoose from 'mongoose';

/**
 * Aggregated analytics per link — maintained as an upsert on every click.
 * Designed for fast dashboard queries without needing to run aggregation pipelines.
 */
const linkAnalyticsSchema = new mongoose.Schema(
  {
    linkId:    { type: Number, required: true, unique: true, index: true },
    shortCode: { type: String, required: true },
    userId:    { type: Number, required: true, index: true },

    totalClicks: { type: Number, default: 0 },

    /** Daily click buckets — rolling 30-day window */
    clicksByDay: [
      {
        date:  { type: String }, // ISO date string: 'YYYY-MM-DD'
        count: { type: Number, default: 0 },
      },
    ],

    /** Top 10 referrers by click count */
    topReferrers: [
      {
        referrer: { type: String },
        count:    { type: Number, default: 0 },
      },
    ],

    /** Top 10 user agents by click count */
    topUserAgents: [
      {
        userAgent: { type: String },
        count:     { type: Number, default: 0 },
      },
    ],

    lastClickedAt: { type: Date },
  },
  { collection: 'link_analytics', timestamps: true }
);

export const LinkAnalytics = mongoose.model('LinkAnalytics', linkAnalyticsSchema);
