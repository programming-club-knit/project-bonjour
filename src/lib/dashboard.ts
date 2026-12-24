import type {
  AdminEvent,
  AdminUser,
  DashboardRole,
  EventRegistration,
  EventResource,
  FormFieldType,
  RegistrationField,
  UserStatus,
} from "@/lib/types/admin";

// These shapes live in lib/types/admin.ts so the API routes can share them.
// They are re-exported here so existing imports keep working.
export type {
  AdminEvent,
  AdminUser,
  DashboardRole,
  EventRegistration,
  EventResource,
  FormFieldType,
  RegistrationField,
  UserStatus,
};

export const POSTS = [
  "Secretary",
  "Joint Secretary",
  "Class Mentor",
  "Competitive Programming Head",
  "Web Development Head",
  "App Dev Head",
  "Data Science Head",
  "GenAI Head",
  "Media and Design Head",
  "Event Head",
  "Executive members",
] as const;
export interface Project {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  status: string;
  stars: number;
  githubUrl: string;
  liveUrl?: string;
}

export interface EventPass {
  ticketId: string;
  title: string;
  date: {
    month: string;
    day: string;
  };
  time: string;
  location: string;
  seatStatus: string;
  attendeeName: string;
  attendeeEmail: string;
  attendeeBatch: string;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  batch: string;
  points: number;
  isUser?: boolean;
}

export const CURRENT_USER = {
  name: "Alex Chen",
  batch: "Batch of 2027",
  builderScore: 0,
  rank: 0,
  sprintsCount: 0,
};
