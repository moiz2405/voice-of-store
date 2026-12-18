"use client";

import { FeedbackBrowser } from "@/components/FeedbackBrowser";

/** Feedback without a store_id whose store was located from the feedback text. */
export function UnlocatedFeedbackPage() {
  return <FeedbackBrowser mode="unlocated" />;
}
