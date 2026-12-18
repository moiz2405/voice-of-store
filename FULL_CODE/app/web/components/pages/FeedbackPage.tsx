"use client";

import { FeedbackBrowser } from "@/components/FeedbackBrowser";

/** Feedback rows that carried a store_id in the source CSV. */
export function FeedbackPage() {
  return <FeedbackBrowser mode="mapped" />;
}
