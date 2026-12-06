import {
  type Content,
  type FunctionDeclaration,
  GoogleGenAI,
  Type,
} from '@google/genai';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { aiMessages, studentTasks } from '../db/schema.ts';
import type { DbUser } from '../db/users.ts';

export const FREE_AI_MODEL = 'gemini-4-hydrogen';

export class GeminiServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'مفتاح Gemini API غير مضبوط. يرجى إضافته في Settings > Secrets.',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function mapGeminiError(error: unknown): GeminiServiceError {
  if (error instanceof GeminiServiceError) return error;

  const msg = error instanceof Error ? error.message : String(error);
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : 0;

  if (
    status === 403 ||
    status === 400 ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID')
  ) {
    return new GeminiServiceError(
      'تعذر التحقق من مفتاح Gemini API. يرجى التحقق من المفتاح في Settings > Secrets.',
      status || 400
    );
  }

  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return new GeminiServiceError(
      'تم تجاوز حد الطلبات المؤقت لمزود الذكاء الاصطناعي المجاني. يرجى المحاولة بعد لحظات.',
      429
    );
  }

  if (status === 404 || msg.includes('NOT_FOUND')) {
    return new GeminiServiceError(
      'النموذج المطلوب غير متاح حالياً في مزود الذكاء الاصطناعي.',
      404
    );
  }

  return new GeminiServiceError(
    'تعذر الحصول على استجابة من المساعد الذكي حالياً. يرجى المحاولة مجدداً.',
    502
  );
}

const createTaskDeclaration: FunctionDeclaration = {
  name: 'createTask',
  description:
    'Create a new academic study or work task in the student task list in PostgreSQL.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: 'Clear Arabic title of the task or assignment.',
      },
      courseName: {
        type: Type.STRING,
        description: 'Course or subject name (optional).',
      },
      dueDate: {
        type: Type.STRING,
        description: 'Due date or target day in YYYY-MM-DD or short Arabic text.',
      },
      priority: {
        type: Type.STRING,
        description: 'Priority level: high, medium, or low.',
      },
      notes: {
        type: Type.STRING,
        description: 'Short helpful details or subtasks.',
      },
    },
    required: ['title'],
  },
};

const listTasksDeclaration: FunctionDeclaration = {
  name: 'listTasks',
  description:
    'List the student tasks from the database so the assistant can review, summarize, or organize them.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      statusFilter: {
        type: Type.STRING,
        description: 'Optional status filter: all, todo, in_progress, or done.',
      },
    },
  },
};

const updateTaskStatusDeclaration: FunctionDeclaration = {
  name: 'updateTaskStatus',
  description:
    'Update the status of an existing student task by its numeric ID.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      taskId: {
        type: Type.NUMBER,
        description: 'The numeric ID of the task to update.',
      },
      status: {
        type: Type.STRING,
        description: 'New status: todo, in_progress, or done.',
      },
    },
    required: ['taskId', 'status'],
  },
};

async function executeStudentTaskTool(
  userId: number,
  name: string,
  args: Record<string, unknown>
): Promise<{ result: unknown; mutated: boolean }> {
  if (name === 'createTask') {
    const title = String(args.title ?? '').trim().slice(0, 180);
    if (!title) {
      return { result: { error: 'عنوان المهمة مطلوب' }, mutated: false };
    }
    const rawPriority = String(args.priority ?? 'medium').toLowerCase();
    const priority = ['high', 'medium', 'low'].includes(rawPriority)
      ? rawPriority
      : 'medium';

    const [created] = await db
      .insert(studentTasks)
      .values({
        userId,
        title,
        courseName: String(args.courseName ?? '').trim().slice(0, 120),
        dueDate: String(args.dueDate ?? '').trim().slice(0, 60),
        priority,
        status: 'todo',
        notes: String(args.notes ?? '').trim().slice(0, 400),
      })
      .returning();

    return { result: { created }, mutated: true };
  }

  if (name === 'listTasks') {
    const filter = String(args.statusFilter ?? 'all').toLowerCase();
    const whereClause =
      filter === 'todo' || filter === 'in_progress' || filter === 'done'
        ? and(eq(studentTasks.userId, userId), eq(studentTasks.status, filter))
        : eq(studentTasks.userId, userId);

    const tasks = await db
      .select()
      .from(studentTasks)
      .where(whereClause)
      .orderBy(desc(studentTasks.createdAt))
      .limit(25);

    return { result: { tasks }, mutated: false };
  }

  if (name === 'updateTaskStatus') {
    const taskId = Number(args.taskId);
    const status = String(args.status ?? '').toLowerCase();
    if (
      !Number.isInteger(taskId) ||
      taskId <= 0 ||
      !['todo', 'in_progress', 'done'].includes(status)
    ) {
      return { result: { error: 'معرف المهمة أو الحالة غير صالحة' }, mutated: false };
    }

    const updated = await db
      .update(studentTasks)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(studentTasks.id, taskId), eq(studentTasks.userId, userId)))
      .returning();

    if (updated.length === 0) {
      return { result: { error: 'المهمة غير موجودة' }, mutated: false };
    }
    return { result: { updated: updated[0] }, mutated: true };
  }

  return { result: { error: 'أداة غير معروفة' }, mutated: false };
}

export async function runStudentAssistantChat(params: {
  user: DbUser;
  message: string;
}): Promise<{
  reply: string;
  tasksMutated: boolean;
}> {
  const ai = getGeminiClient();
  const cleanMessage = params.message.trim().slice(0, 6000);

  const recentHistory = await db
    .select()
    .from(aiMessages)
    .where(eq(aiMessages.userId, params.user.id))
    .orderBy(desc(aiMessages.createdAt))
    .limit(10);

  const orderedHistory = recentHistory.reverse();

  const contents: Content[] = [
    ...orderedHistory.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: [{ text: cleanMessage }] },
  ];

  const systemInstruction = [
    'أنت المساعد الأكاديمي ومدير الأعمال الذكي داخل منصة Gradora لطلاب الجامعات.',
    'أجب دائماً باللغة العربية الواضحة والمنظمة، وكن دقيقاً وعملياً دون حشو.',
    'مهامك الأساسية: الإجابة عن الأسئلة الدراسية والعلمية، تلخيص المحاضرات والنصوص، شرح المفاهيم الصعبة، وإدارة مهام وأعمال الطالب.',
    'عندما يطلب منك الطالب إضافة مهمة، أو تنظيم جدول عمل، أو عرض مهامه، أو إنهاء مهمة، استخدم الأدوات المتاحة (createTask / listTasks / updateTaskStatus) مباشرة ثم أكد له النتيجة بوضوح.',
    `بيانات الطالب: الاسم=${params.user.fullName || 'طالب جامعي'}، الجامعة=${params.user.university || 'غير محددة'}، التخصص=${params.user.major || 'غير محدد'}.`,
  ].join('\n');

  const tools = [
    {
      functionDeclarations: [
        createTaskDeclaration,
        listTasksDeclaration,
        updateTaskStatusDeclaration,
      ],
    },
  ];

  let tasksMutated = false;

  try {
    let response = await ai.models.generateContent({
      model: FREE_AI_MODEL,
      contents,
      config: {
        systemInstruction,
        tools,
      },
    });

    // Support up to 3 tool-call rounds cleanly
    let workingContents: Content[] = [...contents];
    for (let step = 0; step < 3; step++) {
      const candidateContent = response.candidates?.[0]?.content;
      const calls = response.functionCalls;
      if (!calls || calls.length === 0 || !candidateContent) {
        break;
      }

      const responseParts = [];
      for (const call of calls) {
        const callName = call.name ?? '';
        const callArgs = (call.args ?? {}) as Record<string, unknown>;
        const exec = await executeStudentTaskTool(
          params.user.id,
          callName,
          callArgs
        );
        if (exec.mutated) tasksMutated = true;

        responseParts.push({
          functionResponse: {
            id: call.id,
            name: callName,
            response: exec.result as Record<string, unknown>,
          },
        });
      }

      workingContents = [
        ...workingContents,
        candidateContent,
        { role: 'user', parts: responseParts },
      ];

      response = await ai.models.generateContent({
        model: FREE_AI_MODEL,
        contents: workingContents,
        config: {
          systemInstruction,
          tools,
        },
      });
    }

    const replyText = response.text?.trim();
    if (!replyText) {
      throw new GeminiServiceError(
        'لم يتمكن المساعد من توليد إجابة نصية. حاول إعادة صياغة السؤال.',
        502
      );
    }

    await db.insert(aiMessages).values([
      { userId: params.user.id, role: 'user', content: cleanMessage },
      { userId: params.user.id, role: 'assistant', content: replyText },
    ]);

    return { reply: replyText, tasksMutated };
  } catch (error) {
    console.error('runStudentAssistantChat error:', error);
    throw mapGeminiError(error);
  }
}

export async function generateAiWorkPlan(params: {
  user: DbUser;
  tasks: Array<{
    id: number;
    title: string;
    courseName: string;
    dueDate: string;
    priority: string;
    status: string;
  }>;
}): Promise<string> {
  const ai = getGeminiClient();

  const tasksSummary = params.tasks
    .map(
      (t) =>
        `- [#${t.id}] ${t.title} | المادة: ${t.courseName || 'عام'} | الموعد: ${t.dueDate || 'غير محدد'} | الأولوية: ${t.priority} | الحالة: ${t.status}`
    )
    .join('\n');

  try {
    const response = await ai.models.generateContent({
      model: FREE_AI_MODEL,
      contents: [
        `رتّب وأدِر قائمة الأعمال والمهام الدراسية التالية للطالب ${params.user.fullName || ''} واقترح خطة تنفيذ عملية باللغة العربية:`,
        tasksSummary,
      ].join('\n\n'),
      config: {
        systemInstruction:
          'أنت مستشار إدارة وقت وأعمال أكاديمية للطلاب الجامعيين. قدم خطة تنفيذ مرتبة حسب الأولوية والموعد النهائي مع تقسيم عملي للوقت باللغة العربية.',
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new GeminiServiceError('تعذر توليد خطة العمل حالياً.', 502);
    }
    return text;
  } catch (error) {
    console.error('generateAiWorkPlan error:', error);
    throw mapGeminiError(error);
  }
}

export interface ReceiptVerificationResult {
  isValidReceipt: boolean;
  recipientMatches: boolean;
  detectedRecipientName: string;
  detectedAccountOrIban: string;
  detectedAmountLyd: number;
  detectedTransactionReference: string;
  reasonArabic: string;
}

export async function verifyBankReceiptWithGemini(params: {
  receiptDataUrl: string;
  expectedAccountHolder: string;
  expectedAccountNumber: string;
  expectedIban: string;
}): Promise<ReceiptVerificationResult> {
  const match = params.receiptDataUrl.match(
    /^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i
  );
  if (!match) {
    throw new GeminiServiceError('صيغة صورة الإيصال غير صالحة.', 400);
  }

  const mimeType =
    match[1].toLowerCase() === 'image/jpg'
      ? 'image/jpeg'
      : match[1].toLowerCase();
  const base64Data = match[2];

  const ai = getGeminiClient();

  const promptText = [
    'افحص هذه الصورة بدقة لتحديد هل هي إيصال تحويل مصرفي ليبي حقيقي وواضح أم لا.',
    'بيانات حساب الاستلام المطلوب التحويل إليه:',
    `- اسم المستلم المتوقع: ${params.expectedAccountHolder} (تقبّل الاختلافات الإملائية البسيطة مثل محمد/امحمد أو أحمد/احمد).`,
    `- رقم الحساب المتوقع: ${params.expectedAccountNumber}`,
    `- رقم الآيبان المتوقع: ${params.expectedIban}`,
    '',
    'استخرج من الإيصال بدقة:',
    '1. هل الصورة فعلاً إيصال تحويل مصرفي / إشعار عملية مالية واضح؟ (isValidReceipt)',
    '2. هل المستلم أو رقم الحساب أو الآيبان في الإيصال يطابق حساب الاستلام أعلاه؟ (recipientMatches)',
    '3. المبلغ المحول بالدينار الليبي كرقم صحيح أو عشري (detectedAmountLyd)، وإذا لم يظهر مبلغ واضح ضع 0.',
    '4. رقم العملية / المرجع الظاهر في الإيصال (detectedTransactionReference).',
    '5. ملخص قصير باللغة العربية يوضح نتيجة الفحص (reasonArabic).',
  ].join('\n');

  try {
    const response = await ai.models.generateContent({
      model: FREE_AI_MODEL,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          { text: promptText },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isValidReceipt: {
              type: Type.BOOLEAN,
              description:
                'True only if the image is a genuine readable bank transfer receipt or payment confirmation.',
            },
            recipientMatches: {
              type: Type.BOOLEAN,
              description:
                'True if the recipient name, account number, or IBAN clearly matches the expected recipient.',
            },
            detectedRecipientName: {
              type: Type.STRING,
              description: 'Recipient name extracted from receipt.',
            },
            detectedAccountOrIban: {
              type: Type.STRING,
              description: 'Recipient account number or IBAN extracted.',
            },
            detectedAmountLyd: {
              type: Type.NUMBER,
              description: 'Transferred amount in LYD as a number.',
            },
            detectedTransactionReference: {
              type: Type.STRING,
              description: 'Transaction or reference number on the receipt.',
            },
            reasonArabic: {
              type: Type.STRING,
              description: 'Short clear Arabic explanation of the verification.',
            },
          },
          required: [
            'isValidReceipt',
            'recipientMatches',
            'detectedAmountLyd',
            'reasonArabic',
          ],
        },
      },
    });

    const rawJson = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawJson) as Partial<ReceiptVerificationResult>;

    return {
      isValidReceipt: Boolean(parsed.isValidReceipt),
      recipientMatches: Boolean(parsed.recipientMatches),
      detectedRecipientName: String(parsed.detectedRecipientName ?? '').trim(),
      detectedAccountOrIban: String(parsed.detectedAccountOrIban ?? '').trim(),
      detectedAmountLyd: Number(parsed.detectedAmountLyd) || 0,
      detectedTransactionReference: String(
        parsed.detectedTransactionReference ?? ''
      ).trim(),
      reasonArabic:
        String(parsed.reasonArabic ?? '').trim() ||
        'تم فحص الإيصال عبر النظام الآلي.',
    };
  } catch (error) {
    console.error('verifyBankReceiptWithGemini error:', error);
    throw mapGeminiError(error);
  }
}

