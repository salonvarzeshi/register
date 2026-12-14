import {
  pgTable,
  uuid,
  varchar,
  boolean,
  integer,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

export const registrationStatuses = ["pending", "approved", "rejected"] as const;
export type RegistrationStatus = (typeof registrationStatuses)[number];

export const registrations = pgTable(
  "registrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    nationalId: varchar("national_id", { length: 10 }).notNull().unique(),
    phone: varchar("phone", { length: 15 }).notNull(),
    teamName: varchar("team_name", { length: 120 }).notNull(),
    hasSportsInsurance: boolean("has_sports_insurance").notNull().default(false),
    insuranceCardKey: varchar("insurance_card_key", { length: 255 }),
    insuranceCardMime: varchar("insurance_card_mime", { length: 50 }),
    insuranceCardSize: integer("insurance_card_size"),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("registrations_created_at_idx").on(table.createdAt),
    index("registrations_team_name_idx").on(table.teamName),
    index("registrations_status_idx").on(table.status),
  ],
);

export const rateLimits = pgTable("rate_limits", {
  key: varchar("key", { length: 128 }).primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).defaultNow().notNull(),
});

export type Registration = typeof registrations.$inferSelect;
export type NewRegistration = typeof registrations.$inferInsert;
