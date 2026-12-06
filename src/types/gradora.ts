export type ViewKey =
  | 'home'
  | 'auth'
  | 'dashboard'
  | 'profile'
  | 'plus'
  | 'admin';

export interface Plan {
  id: number;
  slug: string;
  nameAr: string;
  nameEn: string;
  tagline: string;
  priceLyd: number;
  billingPeriodAr: string;
  features: string[];
  dailyQuota: number;
  isActive: boolean;
  sortOrder: number;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  university: string;
  major: string;
  academicYear: string;
  phone: string;
  role: 'student' | 'admin';
  authProvider?: string;
  hasPassword?: boolean;
  createdAt: string;
}

export interface ActiveSubscription {
  id: number;
  status: string;
  startsAt: string;
  endsAt: string | null;
  plan: Plan;
}

export interface UsageLogItem {
  id: number;
  toolKey: string;
  title: string;
  inputExcerpt: string;
  outputContent: string;
  createdAt: string;
}

export interface SubscriptionHistoryItem {
  id: number;
  status: string;
  startsAt: string;
  endsAt: string | null;
  createdAt: string;
  planSlug: string;
  planNameAr: string;
  priceLyd: number;
}

export interface PaymentRequestItem {
  id: number;
  amountLyd: number;
  transactionReference: string;
  bankName: string;
  receiptImageData: string;
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  durationDays?: number;
  verificationSummary?: string;
  adminNote: string;
  reviewedAt: string | null;
  createdAt: string;
  planSlug: string;
  planNameAr: string;
}

export interface StudentTask {
  id: number;
  title: string;
  courseName: string;
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  status: 'todo' | 'in_progress' | 'done';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface MePayload {
  user: UserProfile;
  activeSubscription: ActiveSubscription | null;
  todayUsageCount: number;
  recentUsageLogs: UsageLogItem[];
  subscriptionHistory: SubscriptionHistoryItem[];
  paymentRequests: PaymentRequestItem[];
  tasks: StudentTask[];
  aiMessages: AiMessage[];
}

export interface BankSettings {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  iban: string;
  notes: string;
}

export interface AdminStats {
  totalStudents: number;
  activePaidSubscriptions: number;
  pendingPayments: number;
  approvedRevenueLyd: number;
  totalToolSessions: number;
}

export interface AdminStudentItem {
  id: number;
  email: string;
  fullName: string;
  university: string;
  major: string;
  academicYear: string;
  phone: string;
  role: 'student' | 'admin';
  createdAt: string;
  sessionCount: number;
  activePlan: Plan | null;
  subscriptionEndsAt: string | null;
  subscriptionStatus: string;
}

export interface AdminPaymentItem extends PaymentRequestItem {
  userId: number;
  planPriceLyd: number;
  studentName: string;
  studentEmail: string;
  studentUniversity: string;
  studentPhone: string;
}
