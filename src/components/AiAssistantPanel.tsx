import {
  Bot,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  ListChecks,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { AiMessage, StudentTask } from '../types/gradora.ts';

interface AiAssistantPanelProps {
  initialMessages: AiMessage[];
  initialTasks: StudentTask[];
  onRefreshMe: () => Promise<void>;
}

const PRIORITY_LABELS: Record<StudentTask['priority'], { text: string; cls: string }> = {
  high: { text: 'أولوية عالية', cls: 'text-[#B91C1C]' },
  medium: { text: 'أولوية متوسطة', cls: 'text-[#B45309]' },
  low: { text: 'أولوية عادية', cls: 'text-[#526058]' },
};

const STATUS_LABELS: Record<StudentTask['status'], string> = {
  todo: 'قيد الانتظار',
  in_progress: 'قيد التنفيذ',
  done: 'مكتمل',
};

export function AiAssistantPanel({
  initialMessages,
  initialTasks,
  onRefreshMe,
}: AiAssistantPanelProps) {
  const [messages, setMessages] = useState<AiMessage[]>(initialMessages);
  const [tasks, setTasks] = useState<StudentTask[]>(initialTasks);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<number | null>(null);

  // New Task Form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCourse, setTaskCourse] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [taskPriority, setTaskPriority] =
    useState<StudentTask['priority']>('medium');
  const [addingTask, setAddingTask] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);

  // AI Work Plan
  const [workPlan, setWorkPlan] = useState<string | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSendChat = async (e?: FormEvent, presetText?: string) => {
    if (e) e.preventDefault();
    const text = (presetText ?? chatInput).trim();
    if (text.length < 2 || sendingChat) return;

    setChatError(null);
    setSendingChat(true);
    if (!presetText) setChatInput('');

    try {
      const res = await apiFetch<{
        reply: string;
        tasksMutated: boolean;
        messages: AiMessage[];
        tasks?: StudentTask[];
      }>('/api/ai/chat', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({ message: text }),
      });
      setMessages(res.messages);
      if (res.tasks) {
        setTasks(res.tasks);
      }
      await onRefreshMe();
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err.message
          : 'تعذر التواصل مع المساعد الذكي.'
      );
      if (!presetText) setChatInput(text);
    } finally {
      setSendingChat(false);
    }
  };

  const handleClearChat = async () => {
    setChatError(null);
    try {
      await apiFetch('/api/ai/chat', {
        method: 'DELETE',
        requireAuth: true,
      });
      setMessages([]);
      await onRefreshMe();
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'تعذر مسح المحادثة.'
      );
    }
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setTaskError(null);
    setAddingTask(true);
    try {
      const res = await apiFetch<{ task: StudentTask }>('/api/tasks', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          title: taskTitle,
          courseName: taskCourse,
          dueDate: taskDue,
          priority: taskPriority,
        }),
      });
      setTasks((prev) => [res.task, ...prev]);
      setTaskTitle('');
      setTaskCourse('');
      setTaskDue('');
      await onRefreshMe();
    } catch (err) {
      setTaskError(
        err instanceof Error ? err.message : 'تعذر إضافة المهمة.'
      );
    } finally {
      setAddingTask(false);
    }
  };

  const handleCycleStatus = async (task: StudentTask) => {
    const nextStatus: StudentTask['status'] =
      task.status === 'todo'
        ? 'in_progress'
        : task.status === 'in_progress'
          ? 'done'
          : 'todo';

    try {
      const res = await apiFetch<{ task: StudentTask }>(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ status: nextStatus }),
      });
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? res.task : t))
      );
    } catch (err) {
      setTaskError(
        err instanceof Error ? err.message : 'تعذر تحديث حالة المهمة.'
      );
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    try {
      await apiFetch(`/api/tasks/${taskId}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      await onRefreshMe();
    } catch (err) {
      setTaskError(
        err instanceof Error ? err.message : 'تعذر حذف المهمة.'
      );
    }
  };

  const handleGenerateWorkPlan = async () => {
    setTaskError(null);
    setGeneratingPlan(true);
    try {
      const res = await apiFetch<{ plan: string }>('/api/tasks/plan', {
        method: 'POST',
        requireAuth: true,
      });
      setWorkPlan(res.plan);
      await onRefreshMe();
    } catch (err) {
      setTaskError(
        err instanceof Error
          ? err.message
          : 'تعذر إنشاء خطة العمل بالذكاء الاصطناعي.'
      );
    } finally {
      setGeneratingPlan(false);
    }
  };

  const handleCopy = async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left/Right Main Column: Direct AI Chat */}
      <div className="flex flex-col rounded-2xl border border-[#E2E8E4] bg-white lg:col-span-7">
        <div className="flex items-center justify-between gap-3 border-b border-[#EDF1EE] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B4F35] text-white">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#0B110E]">
                المساعد الدراسي الذكي
              </h2>
              <p className="text-xs text-[#5C6B62]">
                اسأله في أي مقرر، لخّص محاضرة، أو اطلب منه إضافة وترتيب مهامك
              </p>
            </div>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              className="min-h-[36px] rounded-lg border border-[#E2E8E4] px-3 text-xs font-semibold text-[#526058] hover:bg-[#F2F6F4] hover:text-[#B91C1C]"
            >
              مسح المحادثة
            </button>
          )}
        </div>

        {/* Messages Viewport */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6" style={{ minHeight: '340px', maxHeight: '480px' }}>
          {messages.length === 0 ? (
            <div className="flex h-full flex-col justify-center py-6">
              <p className="text-sm font-semibold text-[#0B110E]">
                ابدأ بسؤال المساعد أو جرّب أحد الطلبات السريعة:
              </p>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {[
                  'اشرح لي الفرق بين المنهج الوصفي والمنهج التجريبي بأسلوب مبسط.',
                  'أضف لي مهمة مراجعة الفصل الأول في مادة الاقتصاد يوم الخميس بأولوية عالية.',
                  'لخّص لي الخطوات الأساسية لكتابة خطة بحث التخرج الجامعي.',
                  'رتّب لي مهامي الحالية في جدول دراسة يومي عملي.',
                ].map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void handleSendChat(undefined, sample)}
                    className="rounded-xl border border-[#E2E8E4] bg-[#F7F9F8] p-3.5 text-right text-xs leading-relaxed text-[#2A352F] transition-colors hover:border-[#0B4F35] hover:bg-[#ECF5F0]"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-start' : 'items-end'
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#0B110E] text-white'
                      : 'border border-[#E2E8E4] bg-[#F7F9F8] text-[#0B110E]'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-4 text-[11px] opacity-75">
                    <span className="font-semibold">
                      {msg.role === 'user' ? 'أنت' : 'مساعد Gradora'}
                    </span>
                    {msg.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 hover:text-[#0B4F35]"
                      >
                        <Copy className="h-3 w-3" />
                        <span>
                          {copiedMsgId === msg.id ? 'نُسخ' : 'نسخ'}
                        </span>
                      </button>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              </div>
            ))
          )}
          {sendingChat && (
            <div className="flex justify-end">
              <div className="rounded-2xl border border-[#E2E8E4] bg-[#F7F9F8] px-4 py-3 text-xs font-medium text-[#0B4F35]">
                يكتب المساعد الإجابة...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Chat Input */}
        <div className="border-t border-[#EDF1EE] p-4 sm:p-5">
          {chatError && (
            <div
              role="alert"
              className="mb-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
            >
              {chatError}
            </div>
          )}
          <form onSubmit={(e) => void handleSendChat(e)} className="flex gap-2.5">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="اكتب سؤالك أو الصق فقرة لتلخيصها أو اطلب إضافة مهمة..."
              className="min-h-[44px] flex-1 rounded-lg border border-[#D4DDD7] bg-white px-4 text-sm text-[#0B110E] placeholder:text-[#8A9890] focus:border-[#0B4F35] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sendingChat || chatInput.trim().length < 2}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0B4F35] px-5 text-xs font-bold text-white transition-colors hover:bg-[#083D28] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <span>إرسال</span>
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>

      {/* Work & Task Management Column */}
      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-2xl border border-[#E2E8E4] bg-white p-6">
          <div className="flex items-center justify-between gap-3 border-b border-[#EDF1EE] pb-3.5">
            <div className="flex items-center gap-2">
              <ListChecks className="h-5 w-5 text-[#0B4F35]" />
              <h2 className="font-display text-base font-extrabold text-[#0B110E]">
                إدارة الأعمال والمهام ({tasks.length})
              </h2>
            </div>
            <button
              type="button"
              disabled={generatingPlan || tasks.filter((t) => t.status !== 'done').length === 0}
              onClick={() => void handleGenerateWorkPlan()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0B110E] px-3 text-xs font-semibold text-white hover:bg-[#1E2A24] disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>
                {generatingPlan ? 'جاري التنظيم...' : 'تنظيم خطة بالذكاء'}
              </span>
            </button>
          </div>

          {taskError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
            >
              {taskError}
            </div>
          )}

          {/* Add Task Form */}
          <form onSubmit={handleAddTask} className="mt-4 space-y-2.5">
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="مهمة جديدة (مثال: تسليم تقرير المختبر الثالث)"
              className="min-h-[42px] w-full rounded-lg border border-[#D4DDD7] bg-[#F7F9F8] px-3.5 text-sm text-[#0B110E] focus:border-[#0B4F35] focus:bg-white focus:outline-none"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={taskCourse}
                onChange={(e) => setTaskCourse(e.target.value)}
                placeholder="المادة"
                className="min-h-[38px] rounded-lg border border-[#D4DDD7] bg-white px-2.5 text-xs"
              />
              <input
                type="text"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                placeholder="الموعد (مثال: غداً)"
                className="min-h-[38px] rounded-lg border border-[#D4DDD7] bg-white px-2.5 text-xs"
              />
              <select
                value={taskPriority}
                onChange={(e) =>
                  setTaskPriority(e.target.value as StudentTask['priority'])
                }
                className="min-h-[38px] rounded-lg border border-[#D4DDD7] bg-white px-2 text-xs"
              >
                <option value="high">أولوية عالية</option>
                <option value="medium">متوسطة</option>
                <option value="low">عادية</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={addingTask}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#0B4F35] bg-white px-4 text-xs font-bold text-[#0B4F35] hover:bg-[#ECF5F0] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{addingTask ? 'جاري الإضافة...' : 'إضافة إلى قائمة الأعمال'}</span>
            </button>
          </form>

          {/* Task Items */}
          <div className="mt-5 divide-y divide-[#EDF1EE]">
            {tasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#5C6B62]">
                لا توجد مهام مسجلة حالياً. أضف مهمة يدوياً أو اطلب من المساعد
                الذكي إنشاء جدول أعمالك.
              </p>
            ) : (
              tasks.map((task) => {
                const prio =
                  PRIORITY_LABELS[task.priority] ?? PRIORITY_LABELS.medium;
                return (
                  <div
                    key={task.id}
                    className="flex items-start justify-between gap-2.5 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => void handleCycleStatus(task)}
                      aria-label="تغيير حالة المهمة"
                      className="mt-0.5 shrink-0 text-[#0B4F35]"
                    >
                      {task.status === 'done' ? (
                        <CheckCircle2 className="h-4 w-4 text-[#0B4F35]" />
                      ) : task.status === 'in_progress' ? (
                        <Clock className="h-4 w-4 text-[#B45309]" />
                      ) : (
                        <Circle className="h-4 w-4 text-[#8A9890]" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold ${
                          task.status === 'done'
                            ? 'line-through text-[#8A9890]'
                            : 'text-[#0B110E]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#5C6B62]">
                        <span>{STATUS_LABELS[task.status]}</span>
                        <span aria-hidden="true">·</span>
                        <span className={prio.cls}>{prio.text}</span>
                        {task.courseName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{task.courseName}</span>
                          </>
                        )}
                        {task.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{task.dueDate}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleDeleteTask(task.id)}
                      aria-label="حذف المهمة"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7A71] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* AI Generated Work Plan */}
        {workPlan && (
          <div className="rounded-2xl border border-[#0B4F35] bg-[#0B110E] p-6 text-white">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-display text-sm font-bold text-[#5EEAD4]">
                خطة العمل المقترحة من المساعد الذكي
              </h3>
              <button
                type="button"
                onClick={() => setWorkPlan(null)}
                className="text-xs text-[#A7B8AE] hover:text-white"
              >
                إغلاق
              </button>
            </div>
            <pre className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#E5EFE9]">
              {workPlan}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
