export type ToolCategory =
  | "power_tools"
  | "garden"
  | "kitchen"
  | "camping"
  | "automotive"
  | "diy_craft"
  | "other";

export type ToolCondition = "like_new" | "good" | "fair" | "worn";

export type LoanStatus =
  | "pending"
  | "approved"
  | "declined"
  | "cancelled"
  | "returned"
  | "overdue";

export const TOOL_CATEGORIES: ReadonlyArray<{
  value: ToolCategory;
  label: string;
}> = [
  { value: "power_tools", label: "Power Tools" },
  { value: "garden", label: "Garden" },
  { value: "kitchen", label: "Kitchen" },
  { value: "camping", label: "Camping" },
  { value: "automotive", label: "Automotive" },
  { value: "diy_craft", label: "DIY & Craft" },
  { value: "other", label: "Other" },
];

export const TOOL_CONDITIONS: ReadonlyArray<{
  value: ToolCondition;
  label: string;
}> = [
  { value: "like_new", label: "Like new" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "worn", label: "Well-used" },
];

export const CATEGORY_LABEL_MAP: Record<ToolCategory, string> = {
  power_tools: "Power Tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  automotive: "Automotive",
  diy_craft: "DIY & Craft",
  other: "Other",
};

export const CONDITION_LABEL_MAP: Record<ToolCondition, string> = {
  like_new: "Like new",
  good: "Good",
  fair: "Fair",
  worn: "Well-used",
};

export const LOAN_STATUS_META: Record<
  LoanStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Pending",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  approved: {
    label: "Approved",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  declined: {
    label: "Declined",
    className: "bg-stone-100 text-stone-600 border-stone-200",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-stone-100 text-stone-500 border-stone-200",
  },
  returned: {
    label: "Returned",
    className: "bg-sky-50 text-sky-800 border-sky-200",
  },
  overdue: {
    label: "Overdue",
    className: "bg-rose-50 text-rose-800 border-rose-200",
  },
};

export const AVAILABILITY_META: Record<
  "available" | "borrowed" | "paused",
  { label: string; dotClass: string; badgeClass: string }
> = {
  available: {
    label: "Available",
    dotClass: "bg-emerald-500",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  borrowed: {
    label: "On loan",
    dotClass: "bg-amber-500",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  paused: {
    label: "Paused",
    dotClass: "bg-stone-400",
    badgeClass: "bg-stone-100 text-stone-600 border-stone-200",
  },
};
