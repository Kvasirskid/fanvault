export const STATUS_META = {
  DRAFT: { label: "Draft", tone: "muted" },
  SUBMITTED: { label: "Submitted", tone: "blue" },
  AI_ANALYSIS: { label: "Preliminary analysis", tone: "blue" },
  MANUAL_REVIEW: { label: "Manual review", tone: "warn" },
  APPROVED: { label: "Approved", tone: "ok" },
  RAFFLE_PENDING: { label: "Raffle pending", tone: "purple" },
  SELECTED: { label: "Selected", tone: "lime" },
  WAITLISTED: { label: "Waitlisted", tone: "warn" },
  NOT_SELECTED: { label: "Not selected", tone: "muted" },
  PHYSICAL_INSPECTION_PENDING: { label: "Physical inspection pending", tone: "warn" },
  ACCESS_AUTHORIZED: { label: "Access authorised", tone: "lime" },
  DEPOSITED: { label: "Deposited", tone: "purple" },
  FINAL_SECURITY_REVIEW: { label: "Final security review", tone: "warn" },
  DELIVERED: { label: "Delivered to artist", tone: "ok" },
  REJECTED: { label: "Rejected", tone: "err" },
  EXPIRED: { label: "Expired", tone: "muted" },
};

export const TONE_CLASS = {
  lime: "border-lime/40 bg-lime/12 text-lime",
  ok: "border-ok/40 bg-ok/12 text-ok",
  warn: "border-warn/40 bg-warn/12 text-warn",
  err: "border-err/40 bg-err/12 text-err",
  blue: "border-electric/45 bg-electric/15 text-[#8fa6ff]",
  purple: "border-cosmic/45 bg-cosmic/15 text-[#b39dff]",
  muted: "border-line bg-white/5 text-muted-foreground",
};

// The fan-facing journey, in order. Used for the timeline on a submission.
export const JOURNEY = [
  { key: "SUBMITTED", label: "Submission received" },
  { key: "AI_ANALYSIS", label: "Preliminary image check" },
  { key: "APPROVED", label: "Approved by staff" },
  { key: "SELECTED", label: "Selected for this artist" },
  { key: "ACCESS_AUTHORIZED", label: "Physical inspection approved" },
  { key: "DEPOSITED", label: "Locker deposit confirmed" },
  { key: "DELIVERED", label: "Delivered to artist" },
];

export const JOURNEY_ORDER = {
  DRAFT: 0,
  SUBMITTED: 1,
  AI_ANALYSIS: 1,
  MANUAL_REVIEW: 2,
  REJECTED: 2,
  APPROVED: 3,
  RAFFLE_PENDING: 3,
  WAITLISTED: 3,
  NOT_SELECTED: 3,
  SELECTED: 4,
  PHYSICAL_INSPECTION_PENDING: 4,
  ACCESS_AUTHORIZED: 5,
  DEPOSITED: 6,
  FINAL_SECURITY_REVIEW: 6,
  DELIVERED: 7,
  EXPIRED: 0,
};

export const NEXT_ACTION = {
  DRAFT: "Finish and submit your creation",
  SUBMITTED: "Wait for the preliminary image check",
  AI_ANALYSIS: "Wait for the preliminary image check",
  MANUAL_REVIEW: "A moderator is reviewing your photos",
  APPROVED: "Wait for the selection to run",
  RAFFLE_PENDING: "Selection runs after the deadline",
  SELECTED: "Bring the gift for physical inspection before the deadline",
  WAITLISTED: "Stay ready — you may move up from the waiting list",
  NOT_SELECTED: "No slot this time. You can create for another artist",
  PHYSICAL_INSPECTION_PENDING: "Bring the object to the FANVAULT desk for inspection",
  ACCESS_AUTHORIZED: "Scan your pass at the locker to deposit",
  DEPOSITED: "Wait for final staff clearance",
  FINAL_SECURITY_REVIEW: "Staff are checking the deposited object",
  DELIVERED: "Nothing left to do — your creation reached the artist",
  REJECTED: "Read the reason and resubmit if allowed",
  EXPIRED: "This access pass expired",
};
