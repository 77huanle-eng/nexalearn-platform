import { crawlerApi } from '../api/endpoints';
import { useAgentStore } from '../store/useAgentStore';
import { useAppStore } from '../store/useAppStore';

/**
 * =========================================================================
 * COURSE DISCOVERY & INGESTION AGENT (NexaLearn V9)
 * Multi-Step Autonomous AI Agent for Dynamic Course Discovery & Curation
 * =========================================================================
 */

export const PIPELINE_STEPS = [
  {
    step: 1,
    title: 'Bước 1: Tuyển chọn học liệu & Bài giảng',
    message: '🔍 Hệ thống đang tìm kiếm và chọn lọc các bài giảng chất lượng cao, chuẩn kiến thức...',
    agentStatus: 'Đang chọn lọc bài giảng phù hợp...',
    progress: 25,
    icon: 'search',
  },
  {
    step: 2,
    title: 'Bước 2: Xây dựng giáo trình & Đề cương',
    message: '📚 Hệ thống đang phân tích kiến thức trọng tâm, thiết kế lộ trình bài học từ cơ bản đến nâng cao...',
    agentStatus: 'Đang thiết lập đề cương và lộ trình học...',
    progress: 50,
    icon: 'cpu',
  },
  {
    step: 3,
    title: 'Bước 3: Biên tập bài học & Câu hỏi ôn tập',
    message: '📝 Hệ thống đang tổng hợp bài giảng, tóm tắt nội dung cốt lõi và soạn bộ câu hỏi củng cố...',
    agentStatus: 'Đang biên tập nội dung bài học và câu hỏi...',
    progress: 75,
    icon: 'video',
  },
  {
    step: 4,
    title: 'Bước 4: Hoàn tất & Kích hoạt khóa học',
    message: '✨ Khóa học đã được hệ thống hoàn thiện! Bạn có thể bắt đầu học ngay bây giờ.',
    agentStatus: '✨ Khóa học đã sẵn sàng học tập!',
    progress: 100,
    icon: 'check',
  },
];

/**
 * Phân tích danh mục từ từ khóa tìm kiếm của người dùng
 */
export const detectCourseCategory = (query) => {
  const q = (query || '').toLowerCase();
  if (
    q.includes('tiếng anh') ||
    q.includes('ngoại ngữ') ||
    q.includes('ielts') ||
    q.includes('toeic') ||
    q.includes('giao tiếp') ||
    q.includes('tiếng nhật') ||
    q.includes('tiếng trung') ||
    q.includes('ngôn ngữ')
  ) {
    return 'Ngoại ngữ & Giao tiếp';
  }
  if (
    q.includes('kinh doanh') ||
    q.includes('quản trị') ||
    q.includes('tài chính') ||
    q.includes('kinh tế') ||
    q.includes('marketing') ||
    q.includes('bán hàng') ||
    q.includes('khởi nghiệp') ||
    q.includes('đầu tư')
  ) {
    return 'Kinh doanh & Quản trị';
  }
  if (
    q.includes('thiết kế') ||
    q.includes('đồ họa') ||
    q.includes('photoshop') ||
    q.includes('ui/ux') ||
    q.includes('figma') ||
    q.includes('nhiếp ảnh') ||
    q.includes('video')
  ) {
    return 'Thiết kế & Sáng tạo';
  }
  if (
    q.includes('kỹ năng') ||
    q.includes('thuyết trình') ||
    q.includes('lãnh đạo') ||
    q.includes('đàm phán') ||
    q.includes('tư duy') ||
    q.includes('phát triển bản thân') ||
    q.includes('quản lý thời gian')
  ) {
    return 'Kỹ năng mềm & Phát triển bản thân';
  }
  if (
    q.includes('công nghệ') ||
    q.includes('tin học') ||
    q.includes('máy tính') ||
    q.includes('lập trình') ||
    q.includes('ai') ||
    q.includes('dữ liệu')
  ) {
    return 'Công nghệ & Đổi mới';
  }
  return 'Phát triển kỹ năng & Nghề nghiệp';
};

/**
 * Chọn hình thu nhỏ Thumbnail tương thích theo từng lĩnh vực
 */
export const getThumbnailForCategory = (category) => {
  switch (category) {
    case 'Ngoại ngữ & Giao tiếp':
      return 'https://images.unsplash.com/photo-1543269865-cbf427effbad?w=800&auto=format&fit=crop&q=80';
    case 'Kinh doanh & Quản trị':
      return 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&auto=format&fit=crop&q=80';
    case 'Thiết kế & Sáng tạo':
      return 'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=800&auto=format&fit=crop&q=80';
    case 'Kỹ năng mềm & Phát triển bản thân':
      return 'https://images.unsplash.com/photo-1552664730-d307ca884978?w=800&auto=format&fit=crop&q=80';
    case 'Công nghệ & Đổi mới':
      return 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&auto=format&fit=crop&q=80';
    default:
      return 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80';
  }
};

const formatCourseTitle = (rawQuery) => {
  const cleaned = (rawQuery || '').trim();
  if (!cleaned) return '';
  const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (
    capitalized.toLowerCase().startsWith('khóa học') ||
    capitalized.toLowerCase().startsWith('khoá học') ||
    capitalized.toLowerCase().startsWith('chuyên sâu')
  ) {
    return capitalized;
  }
  return `Khóa học: ${capitalized}`;
};

/**
 * 🛠️ CORE AGENT FUNCTION: courseDiscoveryAgent(query, onProgress)
 * Gọi Backend Crawler API thực tế để thu thập và đồng bộ khóa học vào CSDL,
 * đồng thời kích hoạt làm mới danh mục khóa học & thông báo trên store toàn cục.
 */
export const courseDiscoveryAgent = async (query, onProgress) => {
  const targetQuery = (query || '').trim();
  if (!targetQuery) {
    throw new Error('Vui lòng nhập môn học hoặc kỹ năng bạn muốn hệ thống biên soạn.');
  }

  // Progressive simulation ticker for dynamic visual feedback while waiting for backend
  const stages = [
    {
      step: 1,
      progress: 25,
      message: `🔍 Hệ thống đang tìm kiếm và chọn lọc bài giảng hay nhất cho: "${targetQuery}"...`,
      agentStatus: 'Đang chọn lọc bài giảng chất lượng...',
    },
    {
      step: 1,
      progress: 45,
      message: `📖 Đã tìm thấy học liệu phù hợp. Hệ thống đang chuẩn bị nội dung và phụ đề bài học...`,
      agentStatus: 'Đang chuẩn bị nội dung bài giảng...',
    },
    {
      step: 2,
      progress: 65,
      message: `📚 Hệ thống đang phân tích kiến thức trọng tâm, xây dựng đề cương và lộ trình học tập...`,
      agentStatus: 'Đang xây dựng đề cương khóa học...',
    },
    {
      step: 3,
      progress: 85,
      message: `📝 Hệ thống đang tổng hợp bài giảng, tóm tắt lý thuyết và chuẩn bị câu hỏi ôn tập...`,
      agentStatus: 'Đang tạo câu hỏi ôn tập củng cố...',
    },
    {
      step: 3,
      progress: 95,
      message: `✨ Đang hoàn thiện các bước cuối cùng và đưa vào danh mục học tập của bạn...`,
      agentStatus: 'Đang hoàn tất khóa học...',
    },
  ];

  let currentStage = 0;
  let ticker = null;
  if (onProgress) {
    onProgress(stages[0]);
    ticker = setInterval(() => {
      currentStage++;
      if (currentStage < stages.length) {
        onProgress(stages[currentStage]);
      }
    }, 2200);
  }

  let crawlRes;
  try {
    crawlRes = await crawlerApi.ingestUrl(targetQuery, targetQuery, true);
  } finally {
    if (ticker) clearInterval(ticker);
  }
  const firstResult = crawlRes?.results?.[0];
  const dbResult = firstResult?.database_sync;
  const structuredData = firstResult?.structured;

  if (!firstResult || !dbResult?.course_id) {
    throw new Error(
      firstResult?.error ||
        crawlRes?.detail ||
        'Hệ thống chưa tìm thấy bài giảng phù hợp cho chủ đề này. Bạn hãy thử với từ khóa khác nhé.'
    );
  }

  // Sync live DB catalog & notifications after ingest
  try {
    useAgentStore.getState().fetchCourses?.();
    useAppStore.getState().fetchNotifications?.();
  } catch (e) {
    console.warn('[courseDiscoveryAgent] Post-ingest store sync skipped:', e);
  }

  // Step 4: Hoàn tất nạp khóa học
  if (onProgress) {
    onProgress({
      ...PIPELINE_STEPS[3],
      message: '✨ Khóa học đã được hệ thống hoàn thành! Chúc bạn có trải nghiệm học tập hiệu quả.',
      agentStatus: '✨ Khóa học đã sẵn sàng học tập!',
    });
  }

  const category = structuredData?.category || detectCourseCategory(targetQuery);
  const title = dbResult.course_title || structuredData?.course_title || formatCourseTitle(targetQuery);
  const courseId = dbResult.course_id;
  const lessonId = dbResult.lesson_id || null;
  const youtubeUrl = dbResult.youtube_embed_url || structuredData?.youtube_embed_url || '';
  const githubUrl = dbResult.github_repo_url || structuredData?.github_repo_url || '';
  const summary = structuredData?.summary || dbResult.summary || '';
  const lessonMd = structuredData?.lesson_content_markdown || (summary ? `# ${title}\n\n${summary}` : '');

  const lessons = lessonId
    ? [
        {
          id: lessonId,
          lesson_id: lessonId,
          title: dbResult.lesson_title || title,
          type: 'video',
          videoUrl: youtubeUrl,
          video_url: youtubeUrl,
          duration: dbResult.duration || null,
          content: lessonMd,
          notes: githubUrl ? [`Kho mã nguồn tham khảo: ${githubUrl}`] : [],
          transcripts: Array.isArray(structuredData?.transcripts) ? structuredData.transcripts : [],
        },
      ]
    : [];

  return {
    id: courseId,
    numeric_id: courseId,
    course_id: courseId,
    title,
    category,
    description: summary,
    instructor: dbResult.instructor_name || structuredData?.instructor_name || '',
    lessons,
    slug: dbResult.slug || `course-${courseId}`,
    instructor_name: dbResult.instructor_name || structuredData?.instructor_name || '',
    partner: dbResult.partner || structuredData?.partner || '',
    rating: dbResult.rating ?? null,
    total_reviews: dbResult.total_reviews ?? 0,
    enrollment_count: dbResult.enrollment_count ?? 0,
    duration_hours: dbResult.duration_hours ?? null,
    level: structuredData?.level || dbResult.level || '',
    thumbnail_url: structuredData?.thumbnail_url || dbResult.thumbnail_url || getThumbnailForCategory(category),
    isAiDiscovered: true,
    isNewlyCreated: true,
    createdAt: new Date().toISOString(),
    tags: Array.isArray(structuredData?.tags) ? structuredData.tags : [category],
    modules: lessons.length
      ? [
          {
            id: 1,
            title,
            lessons,
          },
        ]
      : [],
  };
};

// Aliases for seamless integration with existing components
export const synthesizeCourseAgent = courseDiscoveryAgent;
export const runCourseDiscoveryAgent = courseDiscoveryAgent;

export default courseDiscoveryAgent;
