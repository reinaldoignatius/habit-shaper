import {
  mysqlTable,
  int,
  varchar,
  mysqlEnum,
  date,
  timestamp,
  unique,
  index,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

export const habits = mysqlTable(
  "habits",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    type: mysqlEnum("type", ["build", "break"]).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
    archivedAt: timestamp("archived_at"),
    untrackedAt: timestamp("untracked_at"),
  },
  (t) => ({
    idxUserId: index("idx_habits_user_id").on(t.userId),
  }),
);

export const habitLogs = mysqlTable(
  "habit_logs",
  {
    id: int("id").autoincrement().primaryKey(),
    habitId: int("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    loggedDate: date("logged_date", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    uniqHabitDate: unique("uniq_habit_date").on(t.habitId, t.loggedDate),
  }),
);

export const goals = mysqlTable("goals", {
  id: int("id").autoincrement().primaryKey(),
  habitId: int("habit_id")
    .notNull()
    .references(() => habits.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 255 }).notNull(),
  targetType: mysqlEnum("target_type", ["streak", "count"]).notNull(),
  targetValue: int("target_value").notNull(),
  targetDate: date("target_date", { mode: "string" }).notNull(),
  periodStart: date("period_start", { mode: "string" }),
  achievedAt: timestamp("achieved_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

export const quotes = mysqlTable("quotes", {
  id: int("id").autoincrement().primaryKey(),
  text: varchar("text", { length: 500 }).notNull(),
  author: varchar("author", { length: 255 }).notNull(),
  displayOrder: int("display_order").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Habit = typeof habits.$inferSelect;
export type HabitLog = typeof habitLogs.$inferSelect;
export type Goal = typeof goals.$inferSelect;
export type Quote = typeof quotes.$inferSelect;
