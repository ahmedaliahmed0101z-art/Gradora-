import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull().default(''),
  university: text('university').notNull().default(''),
  major: text('major').notNull().default(''),
  academicYear: text('academic_year').notNull().default(''),
  phone: text('phone').notNull().default(''),
  role: text('role').notNull().default('student'),
  authProvider: text('auth_provider').notNull().default('google'),
  passwordHash: text('password_hash').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const plans = pgTable('plans', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  tagline: text('tagline').notNull(),
  priceLyd: integer('price_lyd').notNull().default(0),
  billingPeriodAr: text('billing_period_ar').notNull().default('شهرياً'),
  featuresJson: text('features_json').notNull().default('[]'),
  dailyQuota: integer('daily_quota').notNull().default(5),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  planId: integer('plan_id')
    .references(() => plans.id)
    .notNull(),
  status: text('status').notNull().default('active'),
  startsAt: timestamp('starts_at').defaultNow().notNull(),
  endsAt: timestamp('ends_at'),
  activatedByUserId: integer('activated_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const paymentRequests = pgTable('payment_requests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  planId: integer('plan_id')
    .references(() => plans.id)
    .notNull(),
  amountLyd: integer('amount_lyd').notNull(),
  durationDays: integer('duration_days').notNull().default(30),
  transactionReference: text('transaction_reference').notNull(),
  bankName: text('bank_name').notNull().default('مصرف الجمهورية'),
  receiptImageData: text('receipt_image_data').notNull(),
  notes: text('notes').notNull().default(''),
  status: text('status').notNull().default('pending'),
  adminNote: text('admin_note').notNull().default(''),
  verificationSummary: text('verification_summary').notNull().default(''),
  reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usageLogs = pgTable('usage_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  toolKey: text('tool_key').notNull(),
  title: text('title').notNull(),
  inputExcerpt: text('input_excerpt').notNull(),
  outputContent: text('output_content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const studentTasks = pgTable('student_tasks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  courseName: text('course_name').notNull().default(''),
  dueDate: text('due_date').notNull().default(''),
  priority: text('priority').notNull().default('medium'),
  status: text('status').notNull().default('todo'),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiMessages = pgTable('ai_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  subscriptions: many(subscriptions),
  paymentRequests: many(paymentRequests),
  usageLogs: many(usageLogs),
  studentTasks: many(studentTasks),
  aiMessages: many(aiMessages),
}));

export const plansRelations = relations(plans, ({ many }) => ({
  subscriptions: many(subscriptions),
  paymentRequests: many(paymentRequests),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  user: one(users, {
    fields: [subscriptions.userId],
    references: [users.id],
  }),
  plan: one(plans, {
    fields: [subscriptions.planId],
    references: [plans.id],
  }),
}));

export const paymentRequestsRelations = relations(paymentRequests, ({ one }) => ({
  user: one(users, {
    fields: [paymentRequests.userId],
    references: [users.id],
  }),
  plan: one(plans, {
    fields: [paymentRequests.planId],
    references: [plans.id],
  }),
}));

export const usageLogsRelations = relations(usageLogs, ({ one }) => ({
  user: one(users, {
    fields: [usageLogs.userId],
    references: [users.id],
  }),
}));

export const studentTasksRelations = relations(studentTasks, ({ one }) => ({
  user: one(users, {
    fields: [studentTasks.userId],
    references: [users.id],
  }),
}));

export const aiMessagesRelations = relations(aiMessages, ({ one }) => ({
  user: one(users, {
    fields: [aiMessages.userId],
    references: [users.id],
  }),
}));
