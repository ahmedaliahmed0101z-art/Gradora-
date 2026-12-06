import { FREE_AI_MODEL, getGeminiClient, mapGeminiError } from './gemini.ts';

export type StudyToolKey =
  | 'lecture_summary'
  | 'research_outline'
  | 'exam_quiz'
  | 'citation_formatter';

export interface StudyToolInput {
  toolKey: StudyToolKey;
  title: string;
  content: string;
  secondaryField?: string;
  style?: string;
}

export async function runAcademicStudyTool(input: StudyToolInput): Promise<{
  title: string;
  inputExcerpt: string;
  outputContent: string;
}> {
  const cleanTitle = input.title.trim();
  const cleanContent = input.content.trim();
  const excerpt =
    cleanContent.length > 160
      ? `${cleanContent.slice(0, 160)}...`
      : cleanContent;

  const ai = getGeminiClient();

  let systemInstruction = '';
  let prompt = '';

  if (input.toolKey === 'lecture_summary') {
    systemInstruction =
      'أنت أستاذ جامعي ومساعد دراسي خبير باللغة العربية. لخّص نص المحاضرة بدقة وأمانة علمية في أقسام واضحة: (1) خلاصة تنفيذية، (2) النقاط الرئيسية المرقمة، (3) المصطلحات والمفاهيم الأساسية وشرحها، (4) خطة مراجعة سريعة قبل الامتحان.';
    prompt = [
      `عنوان المحاضرة: ${cleanTitle}`,
      input.secondaryField ? `المقرر / الكلية: ${input.secondaryField}` : '',
      `نص المحاضرة:\n${cleanContent}`,
    ]
      .filter(Boolean)
      .join('\n\n');
  } else if (input.toolKey === 'research_outline') {
    const methodology = input.style?.trim() || 'المنهج الوصفي التحليلي';
    const specialty = input.secondaryField?.trim() || 'التخصص الأكاديمي';
    systemInstruction =
      'أنت مشرف أكاديمي متخصص في منهجية البحث العلمي للجامعات العربية. ابنِ مخطط بحث علمي رصين ومنظم يشمل: العنوان المقترح، الإشكالية البحثية، أسئلة البحث، الأهداف، الفرضيات، تقسيم الفصول والمباحث، خطوات التطبيق وفق المنهجية المختارة، وتوصيات لتوثيق المراجع.';
    prompt = [
      `موضوع البحث: ${cleanTitle}`,
      `التخصص: ${specialty}`,
      `المنهجية المختارة: ${methodology}`,
      `وصف الفكرة والإشكالية المبدئية:\n${cleanContent}`,
    ].join('\n\n');
  } else if (input.toolKey === 'exam_quiz') {
    systemInstruction =
      'أنت مصمم اختبارات جامعية. أنشئ حزمة مراجعة اختبارية من النص المرفق تتضمن: 4 أسئلة اختيار من متعدد مع الإجابة الصحيحة والتعليل، و3 أسئلة مقالية قصيرة مع الإجابة النموذجية، بلغة عربية أكاديمية دقيقة.';
    prompt = [
      `اسم المادة / الوحدة: ${cleanTitle}`,
      input.secondaryField ? `المقرر: ${input.secondaryField}` : '',
      `المادة العلمية:\n${cleanContent}`,
    ]
      .filter(Boolean)
      .join('\n\n');
  } else {
    const author = input.secondaryField?.trim() || 'غير محدد';
    const year = input.style?.trim() || '2025';
    systemInstruction =
      'أنت أمين مكتبة جامعية خبير بأنظمة التوثيق الأكاديمي. نسّق المرجع التالي بدقة تامة وفق نظام APA (الإصدار السابع) وMLA (الإصدار التاسع) وChicago، مع مثال للاستشهاد داخل المتن باللغة العربية.';
    prompt = [
      `عنوان العمل: ${cleanTitle}`,
      `المؤلف: ${author}`,
      `سنة النشر: ${year}`,
      `دار النشر / المجلة / التفاصيل:\n${cleanContent}`,
    ].join('\n\n');
  }

  try {
    const response = await ai.models.generateContent({
      model: FREE_AI_MODEL,
      contents: prompt,
      config: {
        systemInstruction,
      },
    });

    const outputText = response.text?.trim();
    if (!outputText) {
      throw new Error('لم يرد نص من مزود الذكاء الاصطناعي.');
    }

    return {
      title: cleanTitle,
      inputExcerpt: excerpt,
      outputContent: outputText,
    };
  } catch (error) {
    console.error('runAcademicStudyTool Gemini error:', error);
    throw mapGeminiError(error);
  }
}
