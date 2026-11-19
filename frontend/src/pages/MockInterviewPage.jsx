import React, { useState, useEffect, useRef } from 'react';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from 'recharts';
import { interviewApi, sandboxApi, learningToolsApi } from '../api/endpoints';
import axiosClient, { parseFastAPIError } from '../api/axiosClient';
import { useAppStore } from '../store/useAppStore';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Sparkles,
  Send,
  Award,
  CheckCircle2,
  RotateCcw,
  Clock,
  ArrowRight,
  AlertCircle,
  Briefcase,
  History,
  Trash2,
  Target,
  ChevronRight,
  FileCheck,
  Code,
  Play,
  Copy,
  MessageSquare,
  UserCheck,
  Flame,
  Terminal,
  PlayCircle,
  PauseCircle,
  CornerDownRight,
  CheckSquare,
  Lock,
  Wand2,
  FileText,
} from 'lucide-react';

const INDUSTRY_GROUPS = [
  'Tất cả',
  'Công nghệ & AI',
  'Kinh tế & Tài chính',
  'Marketing & Sales',
  'Thiết kế & Sáng tạo',
  'Quản trị & Nhân sự',
  'Ngoại ngữ & Dịch vụ',
  'Y tế & Giáo dục',
];

const AI_ROLE_SUGGESTIONS = [
  'Chuyên viên Xuất nhập khẩu & Logistics',
  'Luật sư Tư vấn Doanh nghiệp',
  'Quản lý Nhà hàng & Khách sạn',
  'Chuyên viên Phân tích Dữ liệu (Data Analyst)',
  'Kỹ sư Kiểm thử Tự động (QA Automation)',
];

const TRACKS = [
  {
    id: 'ai-ml',
    role: 'AI & Machine Learning Engineer',
    industry: 'Công nghệ & AI',
    topic: 'Transformers & Multi-Agent Architecture',
    icon: '🧠',
    badge: 'Hot Track',
    isCoding: true,
  },
  {
    id: 'backend-dist',
    role: 'Backend & Distributed Systems',
    industry: 'Công nghệ & AI',
    topic: 'FastAPI, Kafka & Microservices Resilience',
    icon: '⚙️',
    badge: 'High Demand',
    isCoding: true,
  },
  {
    id: 'security-pqc',
    role: 'Cybersecurity & Post-Quantum',
    industry: 'Công nghệ & AI',
    topic: 'NIST ML-KEM, Dilithium & Zero Trust',
    icon: '🛡️',
    badge: 'Specialized',
    isCoding: true,
  },
  {
    id: 'frontend-arch',
    role: 'Frontend Architect & WebXR',
    industry: 'Công nghệ & AI',
    topic: 'React 18, Canvas WebGL & SSE Realtime',
    icon: '💻',
    badge: 'Core UI/UX',
    isCoding: true,
  },
  {
    id: 'finance-analyst',
    role: 'Chuyên viên Tài chính & Phân tích Đầu tư',
    industry: 'Kinh tế & Tài chính',
    topic: 'Định giá doanh nghiệp, DCF & Quản trị rủi ro',
    icon: '📈',
    badge: 'Tài chính',
    isCoding: false,
  },
  {
    id: 'accounting-audit',
    role: 'Kế toán – Kiểm toán Doanh nghiệp',
    industry: 'Kinh tế & Tài chính',
    topic: 'VAS/IFRS, Báo cáo tài chính & Kiểm soát nội bộ',
    icon: '🧾',
    badge: 'Kế toán',
    isCoding: false,
  },
  {
    id: 'digital-marketing',
    role: 'Digital Marketing & Growth Strategy',
    industry: 'Marketing & Sales',
    topic: 'Performance Ads, Funnel Conversion & SEO/Content',
    icon: '📣',
    badge: 'Marketing',
    isCoding: false,
  },
  {
    id: 'b2b-sales',
    role: 'Business Development & Sales B2B',
    industry: 'Marketing & Sales',
    topic: 'Đàm phán hợp đồng, Pipeline B2B & Giữ chân khách hàng',
    icon: '🤝',
    badge: 'Kinh doanh',
    isCoding: false,
  },
  {
    id: 'uiux-product',
    role: 'UI/UX & Product Designer',
    industry: 'Thiết kế & Sáng tạo',
    topic: 'Design Thinking, Wireframe Figma & Usability Testing',
    icon: '🎨',
    badge: 'Thiết kế',
    isCoding: false,
  },
  {
    id: 'hr-talent',
    role: 'Quản trị Nhân sự (HR & Talent Acquisition)',
    industry: 'Quản trị & Nhân sự',
    topic: 'Tuyển dụng nhân tài, C&B, OKRs & Văn hóa doanh nghiệp',
    icon: '👥',
    badge: 'Nhân sự',
    isCoding: false,
  },
  {
    id: 'english-comm',
    role: 'Tiếng Anh Giao Tiếp Công Sở & Dịch vụ',
    industry: 'Ngoại ngữ & Dịch vụ',
    topic: 'Tiếp khách quốc tế, Thuyết trình & Xử lý khiếu nại',
    icon: '🌐',
    badge: 'Ngoại ngữ',
    isCoding: false,
  },
  {
    id: 'healthcare-mgmt',
    role: 'Chuyên viên Y tế & Chăm sóc Sức khỏe',
    industry: 'Y tế & Giáo dục',
    topic: 'Tư vấn bệnh nhân, Quy trình lâm sàng & An toàn y khoa',
    icon: '🩺',
    badge: 'Y tế',
    isCoding: false,
  },
];

// 4 CẤU TRÚC GIAI ĐOẠN CHUẨN CỦA MỘT BUỔI PHỎNG VẤN DOANH NGHIỆP (KHÓA TUẦN TỰ)
const INTERVIEW_STAGES = [
  {
    id: 1,
    title: 'Mở Đầu (5 - 10p)',
    subtitle: 'Giới thiệu bản thân & CV',
    durationMinutes: 10,
    icon: '🎙️',
    desc: 'Trao đổi nhanh về kinh nghiệm, nền tảng học vấn và thành tựu nổi bật.',
  },
  {
    id: 2,
    title: 'Chuyên Môn Cốt Lõi (20 - 35p)',
    subtitle: 'Phỏng vấn chuyên sâu theo ngành',
    durationMinutes: 30,
    icon: '💡',
    desc: 'Đánh giá kiến thức chuyên ngành và xử lý tình huống theo cấp độ Junior / Mid / Senior.',
  },
  {
    id: 3,
    title: 'Thực Hành Chuyên Môn (15 - 20p)',
    subtitle: 'Live Coding / Case Study thực tế',
    durationMinutes: 15,
    icon: '📝',
    desc: 'Viết code (ngành IT) hoặc giải quyết tình huống Case Study thực tế (ngành phi-IT).',
  },
  {
    id: 4,
    title: 'Q&A Doanh Nghiệp (5 - 10p)',
    subtitle: 'Ứng viên hỏi nhà tuyển dụng',
    durationMinutes: 5,
    icon: '🤝',
    desc: 'Bạn đặt câu hỏi ngược lại cho Nhà tuyển dụng về KPI, văn hóa và lộ trình phát triển.',
  },
];

// Tạo nội dung đa ngành thông minh cho các ngành phi-IT chưa có trong map tĩnh cũ
function buildFallbackWarmup(track, level) {
  return {
    question: `Chào bạn! Với vị trí ${track.role} (cấp độ ${level}), hãy giới thiệu ngắn gọn về bản thân, kinh nghiệm nổi bật liên quan đến "${track.topic}" và một thành tựu hoặc dự án thực tế bạn tự hào nhất.`,
    tips: [
      `Giới thiệu ngắn gọn về chuyên môn và lý do bạn chọn lĩnh vực ${track.industry || track.role}.`,
      `Áp dụng mô hình STAR (Tình huống – Nhiệm vụ – Hành động – Kết quả) để nêu rõ 1 thành tựu định lượng.`,
      `Liên kết trực tiếp thế mạnh của bạn với trọng tâm "${track.topic}".`,
    ],
  };
}

function buildFallbackStage2Question(track, level) {
  return {
    id: `dyn-${track.id}-${level}`,
    role: track.role,
    topic: track.topic,
    difficulty: level,
    question: `Ở cấp độ ${level} cho vị trí ${track.role}, khi đối mặt với bài toán thực tế về "${track.topic}", quy trình phân tích, tiêu chí đánh giá và cách bạn xử lý rủi ro phát sinh là gì?`,
    key_points_expected: [
      `Xác định rõ mục tiêu, đối tượng liên quan và chỉ số đo lường hiệu quả của ${track.role}`,
      `Trình bày quy trình triển khai có cấu trúc, gắn với kiến thức thực tế về ${track.topic}`,
      'Nêu phương án dự phòng rủi ro và ví dụ thực chiến chứng minh năng lực',
    ],
  };
}

function buildFallbackStage3Challenge(track, level) {
  return {
    title: `Tình huống Case Study thực tế (${level}): ${track.role}`,
    mode: 'case_study',
    lang: 'case_study',
    description: `Doanh nghiệp giao cho bạn đảm nhiệm một nhiệm vụ trọng điểm thuộc chuyên môn "${track.topic}" ở vị trí ${track.role} (${level}) với nguồn lực giới hạn và thời hạn 30 ngày. Hãy lập kế hoạch hành động chi tiết, phương án xử lý trở ngại và các chỉ số KPI cam kết.`,
    starterCode: `1. Phân tích bối cảnh & mục tiêu trọng tâm (${track.role}):\n- \n\n2. Kế hoạch triển khai theo từng giai đoạn (Tuần 1 → Tuần 4):\n- \n\n3. Phương án xử lý tình huống phát sinh & Quản trị rủi ro:\n- \n\n4. Chỉ số đo lường thành công (KPIs / Đầu ra cam kết):\n- `,
  };
}

// GIAI ĐOẠN 1: CÂU HỎI MỞ ĐẦU & CV THEO ROLE & LEVEL
const STAGE1_WARMUP_QUESTIONS = {
  'AI & Machine Learning Engineer': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu ngắn gọn về bản thân, nền tảng toán học / Machine Learning của bạn và một dự án AI/Data bạn từng tự tay xây dựng hoặc huấn luyện.',
      tips: [
        'Giới thiệu súc tích: Họ tên, trường/khóa học và đam mê với AI/Data.',
        'Mô tả dự án: Vấn đề giải quyết, dataset sử dụng, thuật toán lựa chọn và kết quả đạt được.',
        'Tech stack: Python, PyTorch/TensorFlow, Pandas, Scikit-Learn.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy tóm tắt hành trình kỹ thuật của bạn, chia sẻ về một Data Pipeline hoặc mô hình ML/LLM phức tạp nhất bạn từng đưa lên môi trường Production và giải quyết bài toán gì cho doanh nghiệp?',
      tips: [
        'Nêu rõ vai trò của bạn trong pipeline: Data collection, Preprocessing, Feature Engineering hay Model Serving.',
        'Các thách thức gặp phải: Data drift, latency inference, hoặc tối ưu hóa GPU/CPU cost.',
        'Chỉ số đo lường thực tế: Latency giảm bao nhiêu, Accuracy / F1-score hay tác động kinh doanh.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Với vai trò Senior AI/ML Architect, hãy chia sẻ về triết lý thiết kế hệ thống AI của bạn, cách bạn cân bằng giữa chi phí suy luận (Inference Cost), độ trễ (Latency) và độ chính xác trong các hệ thống Multi-Agent hoặc Large Language Model quy mô lớn.',
      tips: [
        'Tầm nhìn kiến trúc: Hybrid RAG, Fine-tuning vs Prompt Engineering, Caching Vector embeddings.',
        'Quản trị rủi ro: Hallucination mitigation, Guardrails, Data Governance và Privacy.',
        'Kinh nghiệm dẫn dắt: Mentoring kỹ sư trẻ, phối hợp liên phòng ban với Data Eng và Product.',
      ],
    },
  },
  'Backend & Distributed Systems': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu ngắn gọn về bản thân, các ngôn ngữ / framework backend bạn thành thạo nhất (Python/FastAPI, Node.js, Go) và kiến trúc API của dự án gần nhất bạn từng xây dựng.',
      tips: [
        'Giới thiệu bản thân và lý do chọn con đường Backend Engineering.',
        'Mô tả kiến trúc RESTful API, cách tổ chức Router, Service layer và kết nối Database.',
        'Cách bạn test API: Unit test, Postman, Swagger UI.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về kinh nghiệm làm việc với hệ thống backend phân tán, cơ sở dữ liệu quy mô lớn và cách bạn từng thiết kế hoặc tối ưu một endpoint chịu tải cao (High Concurrency / Traffic Spike).',
      tips: [
        'Nêu bài toán thực tế: Tình trạng bottleneck tại database hay CPU-bound logic.',
        'Giải pháp đã triển khai: Connection pooling, Redis caching layer, Database Indexing, Asynchronous worker.',
        'Kết quả đo lường: QPS (Queries per second) tăng bao nhiêu lần, P99 latency giảm như thế nào.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Hãy chia sẻ về một quyết định kiến trúc hệ thống trọng yếu bạn từng đưa ra (ví dụ: Chuyển đổi Monolith sang Microservices, hoặc triển khai Event-Driven Architecture với Kafka/RabbitMQ), các trade-offs bạn phải chấp nhận và bài học rút ra.',
      tips: [
        'Bối cảnh kinh doanh và lý do buộc phải thay đổi kiến trúc.',
        'Phân tích Trade-offs: Tính nhất quán dữ liệu (Data Consistency vs Availability - Định lý CAP).',
        'Chiến lược di chuyển không downtime (Zero-downtime Migration / Blue-Green Deployment).',
      ],
    },
  },
  'Cybersecurity & Post-Quantum': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu bản thân, nền tảng an toàn thông tin, các phòng lab CTF hoặc chứng chỉ an ninh mạng bạn từng tham gia và kinh nghiệm rà quét lỗ hổng ứng dụng (OWASP Top 10).',
      tips: [
        'Giới thiệu học vấn, đam mê với mảng An toàn thông tin / Cyber Defense.',
        'Kinh nghiệm thực hành với OWASP Top 10: SQLi, XSS, Broken Authentication.',
        'Công cụ từng sử dụng: Wireshark, Burp Suite, Nmap.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về kinh nghiệm triển khai DevSecOps, thiết lập mô hình Zero Trust và một sự cố an ninh bảo mật (Security Incident) thực tế bạn từng tham gia ứng phó hoặc điều tra (Incident Response).',
      tips: [
        'Quy trình CI/CD tích hợp SAST/DAST scanner (SonarQube, Snyk, Trivy).',
        'Chiến lược xác thực Zero Trust: Multi-Factor Authentication (MFA), Mutual TLS (mTLS), Principle of Least Privilege.',
        'Quy trình ứng phó sự cố: Triage, Containment, Eradication, Post-incident Root Cause Analysis.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Hãy chia sẻ tầm nhìn và chiến lược của bạn về an ninh bảo mật doanh nghiệp trong kỷ nguyên điện toán lượng tử (Post-Quantum Cryptography - PQC), và cách bạn lập kế hoạch di trú thuật toán mật mã (Crypto-Agility) cho hạ tầng trọng yếu.',
      tips: [
        'Phân tích nguy cơ Harvest Now, Decrypt Later đối với RSA / ECC.',
        'Tiêu chuẩn PQC mới của NIST (FIPS 203 ML-KEM, FIPS 204 ML-DSA Dilithium).',
        'Chiến lược Crypto-Agility: Tách rời tầng mật mã, cho phép hoán đổi thuật toán mà không cần sửa code lõi.',
      ],
    },
  },
  'Frontend Architect & WebXR': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu ngắn gọn về bản thân, cơ duyên theo đuổi Frontend Engineering, các công nghệ bạn thành thạo (React, TypeScript, CSS/Tailwind) và dự án web tâm đắc nhất bạn từng tự tay xây dựng.',
      tips: [
        'Giới thiệu bản thân và sự say mê với việc kiến tạo trải nghiệm người dùng mượt mà.',
        'Chia sẻ về ứng dụng đã làm: Chức năng chính, cách quản lý component và gọi API.',
        'Ý thức về Clean Code, Responsive Design trên mọi màn hình mobile/desktop.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về kinh nghiệm tối ưu Web Vitals (LCP, FID, CLS), kiến trúc quản lý state quy mô lớn trong React và cách bạn phối hợp nhịp nhàng giữa UI/UX Designer và Backend team.',
      tips: [
        'Phương pháp đo đạc hiệu năng: Lighthouse, Chrome DevTools Performance Profiler.',
        'Các giải pháp tối ưu: Code-splitting, React.lazy, Dynamic Import, Image Optimization (WebP), Memoization.',
        'Quản lý state: Context API, Zustand/Redux Toolkit, Server State với React Query / TanStack.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Với vai trò Frontend Architect, hãy chia sẻ về kinh nghiệm của bạn trong việc chuẩn hóa Design System cho toàn công ty, kiến trúc Micro-Frontend hoặc xây dựng giao diện tương tác cao (Canvas WebGL / WebXR / Real-time Streaming 60fps) cho hàng triệu người dùng.',
      tips: [
        'Triết lý thiết kế hệ thống UI: Scalability, Accessibility (a11y), Tokenization trong Design System.',
        'Chiến lược Micro-Frontend: Module Federation, Iframe vs Web Components, chia sẻ shared state và dependencies.',
        'Hiệu năng đồ họa cao cấp: OffscreenCanvas, Web Workers, Virtualized Windowing, chống Memory Leak.',
      ],
    },
  },
};

// GIAI ĐOẠN 2: BỘ CÂU HỎI KỸ THUẬT CHUYÊN SÂU 3 CẤP ĐỘ
const INITIAL_QUESTIONS = [
  // 1. AI & Machine Learning Engineer
  {
    id: 1,
    role: 'AI & Machine Learning Engineer',
    topic: 'Machine Learning Fundamentals',
    difficulty: 'Junior',
    question:
      'Hiện tượng Overfitting là gì? Nêu các phương pháp cơ bản nhất để phát hiện và ngăn chặn Overfitting trong quá trình huấn luyện mô hình?',
    key_points_expected: [
      'Overfitting xảy ra khi mô hình ghi nhớ cả nhiễu trên tập train nhưng dự đoán kém trên tập validation/test',
      'Phát hiện qua sự chênh lệch lớn giữa Training Loss và Validation Loss (Generalization Gap)',
      'Ngăn chặn bằng Regularization (L1/L2, Dropout), Data Augmentation, Early Stopping, Cross-Validation',
    ],
  },
  {
    id: 2,
    role: 'AI & Machine Learning Engineer',
    topic: 'RAG Architecture & Vector Search',
    difficulty: 'Mid',
    question:
      'Trong hệ thống RAG (Retrieval-Augmented Generation), làm thế nào để tối ưu hóa Chunking Strategy và Vector Search để LLM trả lời chính xác, tránh hiện tượng Hallucination?',
    key_points_expected: [
      'Áp dụng Semantic Chunking hoặc Recursive Character kết hợp Overlap thích hợp (10-20%)',
      'Sử dụng Hybrid Search kết hợp Dense Vector (Cosine Similarity) và Sparse Keyword (BM25)',
      'Dùng Re-ranking (Cross-Encoder) sắp xếp lại top tài liệu trước khi đưa vào Context Window',
    ],
  },
  {
    id: 3,
    role: 'AI & Machine Learning Engineer',
    topic: 'Transformer & Self-Attention',
    difficulty: 'Senior',
    question:
      'Hãy giải thích sự khác biệt cốt lõi giữa Self-Attention và Cross-Attention trong kiến trúc Transformer tiêu chuẩn, và khi nào cần dùng Positional Encoding?',
    key_points_expected: [
      'Self-Attention tính toán ma trận Q, K, V từ cùng một chuỗi đầu vào',
      'Cross-Attention nhận Query từ Decoder và Key/Value từ Encoder',
      'Positional Encoding cung cấp thông tin thứ tự từ do cơ chế Attention bất biến vị trí',
    ],
  },

  // 2. Backend & Distributed Systems
  {
    id: 4,
    role: 'Backend & Distributed Systems',
    topic: 'RESTful API & Database Optimization',
    difficulty: 'Junior',
    question:
      'Sự khác biệt giữa HTTP PUT và PATCH là gì? Khi nào bạn nên đánh Index cho một cột trong cơ sở dữ liệu MySQL và khi nào KHÔNG nên?',
    key_points_expected: [
      'PUT thay thế toàn bộ tài nguyên (Idempotent), trong khi PATCH cập nhật từng phần',
      'Đánh Index trên các cột thường xuyên xuất hiện trong WHERE, JOIN, ORDER BY có Cardinality cao',
      'Tránh đánh Index trên các cột có Cardinality thấp (như giới tính) hoặc bảng có tần suất ghi rất cao',
    ],
  },
  {
    id: 5,
    role: 'Backend & Distributed Systems',
    topic: 'Caching Strategy & Asynchronous Tasks',
    difficulty: 'Mid',
    question:
      'Hãy trình bày chiến lược Cache-Aside với Redis để tăng tốc độ truy vấn cơ sở dữ liệu, và cách giải quyết bài toán Cache Invalidation (xóa cache khi dữ liệu thay đổi)?',
    key_points_expected: [
      'Ứng dụng kiểm tra Redis trước, nếu Cache Hit thì trả về; nếu Cache Miss thì truy vấn DB rồi ghi vào Redis',
      'Khi cập nhật DB, thực hiện xóa key cache (Cache Eviction) thay vì cố ghi đè ngay lập tức',
      'Thiết lập TTL ngẫu nhiên và dùng Distributed Locking để chống Cache Stampede / Cache Avalanche',
    ],
  },
  {
    id: 6,
    role: 'Backend & Distributed Systems',
    topic: 'Distributed Multi-Agent Architecture',
    difficulty: 'Senior',
    question:
      'Trong hệ thống đa tác tử (Multi-Agent Swarms), làm thế nào để tránh tình trạng deadlock hoặc xung đột trạng thái giữa các node khi chạy theo chu trình bất đồng bộ?',
    key_points_expected: [
      'Sử dụng kiến trúc StateGraph có checkpointing bền bỉ',
      'Cơ chế phân tán khóa phân tán (Distributed Locking với Redis/Redlock)',
      'Event-Driven Outbox pattern đảm bảo tính nhất quán dữ liệu cuối cùng (Eventual Consistency)',
    ],
  },

  // 3. Cybersecurity & Post-Quantum
  {
    id: 7,
    role: 'Cybersecurity & Post-Quantum',
    topic: 'Web Security & Cryptography Basics',
    difficulty: 'Junior',
    question:
      'Phân biệt mã hóa đối xứng (Symmetric) và bất đối xứng (Asymmetric). Tấn công SQL Injection diễn ra như thế nào và cách phòng chống hiệu quả nhất?',
    key_points_expected: [
      'Đối xứng dùng chung 1 khóa bí mật (AES), bất đối xứng dùng cặp khóa Public/Private (RSA)',
      'SQL Injection xảy ra khi dữ liệu người dùng được nối chuỗi trực tiếp vào câu lệnh SQL',
      'Phòng chống triệt để bằng Parameterized Queries (Prepared Statements) hoặc dùng ORM',
    ],
  },
  {
    id: 8,
    role: 'Cybersecurity & Post-Quantum',
    topic: 'Authentication & Zero Trust Architecture',
    difficulty: 'Mid',
    question:
      'Giải thích luồng Authorization Code Flow kết hợp PKCE trong OAuth 2.0 / OIDC. Tại sao Access Token trong JWT nên có thời gian hết hạn ngắn kết hợp Refresh Token Rotation?',
    key_points_expected: [
      'PKCE (Proof Key for Code Exchange) bảo vệ SPA khỏi nguy cơ đánh chặn mã Authorization Code',
      'Access Token thời hạn ngắn (15-30 phút) giảm thiểu thiệt hại nếu token bị rò rỉ',
      'Refresh Token Rotation cấp Refresh Token mới sau mỗi lần đổi, phát hiện và vô hiệu hóa replay attack',
    ],
  },
  {
    id: 9,
    role: 'Cybersecurity & Post-Quantum',
    topic: 'Post-Quantum Cryptography & ML-KEM',
    difficulty: 'Senior',
    question:
      'Tại sao thuật toán Shor có thể bẻ gãy RSA và ECC, trong khi bài toán Lattice-based cryptography (như Kyber / Dilithium) lại có khả năng kháng lượng tử?',
    key_points_expected: [
      'Shor giải bài toán logarit rời rạc và phân tích thừa số nguyên trong thời gian đa thức',
      'Lattice-based cryptography dựa trên bài toán tìm vector ngắn nhất (SVP/LWE) NP-hard',
      'Hiện chưa có thuật toán lượng tử nào giải nhanh bài toán mạng tinh thể nhiều chiều',
    ],
  },

  // 4. Frontend Architect & WebXR
  {
    id: 10,
    role: 'Frontend Architect & WebXR',
    topic: 'React Fundamentals & Virtual DOM',
    difficulty: 'Junior',
    question:
      'Hãy giải thích sự khác biệt giữa Real DOM và Virtual DOM trong React? Khi nào và tại sao cần sử dụng thuộc tính key khi render một danh sách phần tử?',
    key_points_expected: [
      'Virtual DOM là bản sao đại diện nhẹ trong bộ nhớ (in-memory representation) của UI',
      'Thuật toán Diffing (Reconciliation) giúp React chỉ cập nhật những node DOM thực sự thay đổi',
      'Thuộc tính key duy nhất giúp React định danh chính xác phần tử nào bị thêm, sửa, xóa',
    ],
  },
  {
    id: 11,
    role: 'Frontend Architect & WebXR',
    topic: 'State Management & Performance Hooks',
    difficulty: 'Mid',
    question:
      'Khi xử lý form tìm kiếm realtime gọi API và quản lý state, làm thế nào để áp dụng kỹ thuật Debounce và useCallback/useMemo nhằm tránh gọi API dồn dập và re-render thừa?',
    key_points_expected: [
      'Debounce trì hoãn gửi request API cho đến khi người dùng ngừng gõ sau một khoảng thời gian (300ms)',
      'useCallback giữ nguyên tham chiếu hàm tránh re-render component con không cần thiết',
      'Sử dụng AbortController để hủy bỏ request cũ khi có query mới được nhập',
    ],
  },
  {
    id: 12,
    role: 'Frontend Architect & WebXR',
    topic: 'Realtime Streaming & Web Performance',
    difficulty: 'Senior',
    question:
      'Khi xây dựng giao diện AI Chatbot & Audio Visualizer thời gian thực với SSE (Server-Sent Events), làm sao để chống giật khung hình 60fps và không rò rỉ bộ nhớ (Memory Leak)?',
    key_points_expected: [
      'Sử dụng requestAnimationFrame và throttle render buffer theo chu kỳ màn hình',
      'Dọn dẹp AudioContext, EventSource khi unmount component trong useEffect cleanup',
      'Tránh re-render toàn bộ cây component bằng Virtual DOM memoization và tách state riêng',
    ],
  },
];

// GIAI ĐOẠN 3: BÀI TEST LIVE CODING THEO ROLE & LEVEL
const STAGE3_CODING_CHALLENGES = {
  'Frontend Architect & WebXR': {
    Junior: {
      title: 'Xây dựng hàm debounce(fn, delay) có hỗ trợ cancel()',
      lang: 'javascript',
      description: 'Yêu cầu: Viết một hàm debounce chuẩn JavaScript. Hàm nhận vào callback `fn` và thời gian chờ `delay` (ms). Trả về hàm wrapper trì hoãn thực thi và có thêm phương thức `.cancel()` để hủy bỏ timeout đang chờ.',
      starterCode: `// Viết hàm debounce(fn, delay) có phương thức .cancel()
function debounce(fn, delay) {
  let timerId = null;

  function debounced(...args) {
    if (timerId) {
      clearTimeout(timerId);
    }
    timerId = setTimeout(() => {
      fn.apply(this, args);
      timerId = null;
    }, delay);
  }

  debounced.cancel = function() {
    if (timerId) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  return debounced;
}

// Kiểm thử mẫu:
// const search = debounce((query) => console.log('Searching:', query), 300);
`,
    },
    Mid: {
      title: 'Tối ưu Custom Hook useSSEStream() tiêu thụ stream SSE không giật 60fps',
      lang: 'javascript',
      description: 'Yêu cầu: Xây dựng Hook useSSEStream(url) kết nối Server-Sent Events. Buffer các chunk văn bản đến dồn dập và chỉ flush cập nhật React state thông qua requestAnimationFrame để đảm bảo 60fps.',
      starterCode: `import { useState, useEffect, useRef } from 'react';

export function useSSEStream(streamUrl) {
  const [messages, setMessages] = useState([]);
  const bufferRef = useRef([]);
  const rafIdRef = useRef(null);

  useEffect(() => {
    if (!streamUrl) return;
    const eventSource = new EventSource(streamUrl);

    const flushBuffer = () => {
      if (bufferRef.current.length > 0) {
        setMessages((prev) => [...prev, ...bufferRef.current]);
        bufferRef.current = [];
      }
      rafIdRef.current = null;
    };

    eventSource.onmessage = (event) => {
      bufferRef.current.push(event.data);
      if (!rafIdRef.current) {
        rafIdRef.current = requestAnimationFrame(flushBuffer);
      }
    };

    return () => {
      eventSource.close();
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, [streamUrl]);

  return { messages };
}
`,
    },
    Senior: {
      title: 'Tính toán Virtualized Windowing Range cho danh sách 100,000 phần tử',
      lang: 'javascript',
      description: 'Yêu cầu: Tính toán startIndex, endIndex và offset translateY cho Virtualized List Component dựa trên scrollTop, chiều cao container, chiều cao từng item và số lượng buffer overscan.',
      starterCode: `// Hàm tính dải hiển thị ảo hóa (Virtual Scrolling Calculation)
function calculateVirtualRange(scrollTop, containerHeight, itemHeight, totalCount, overscan = 3) {
  const totalHeight = totalCount * itemHeight;
  
  // Tính vị trí bắt đầu và kết thúc nằm trong Viewport
  const rawStart = Math.floor(scrollTop / itemHeight);
  const rawEnd = Math.floor((scrollTop + containerHeight) / itemHeight);

  const startIndex = Math.max(0, rawStart - overscan);
  const endIndex = Math.min(totalCount - 1, rawEnd + overscan);
  const offsetY = startIndex * itemHeight;

  return {
    startIndex,
    endIndex,
    offsetY,
    totalHeight,
    visibleCount: endIndex - startIndex + 1,
  };
}
`,
    },
  },
  'Backend & Distributed Systems': {
    Junior: {
      title: 'Viết Middleware trích xuất & xác thực JWT Bearer Token (Python/FastAPI)',
      lang: 'python',
      description: 'Yêu cầu: Viết hàm verify_jwt_token(auth_header). Kiểm tra tiền tố Bearer, giải mã token bằng JWT secret và trả về user payload hoặc ném HTTPException nếu token hết hạn / không hợp lệ.',
      starterCode: `import jwt
from fastapi import HTTPException, status

SECRET_KEY = "nexalearn_secret_key"
ALGORITHM = "HS256"

def verify_jwt_token(authorization_header: str) -> dict:
    if not authorization_header or not authorization_header.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Header Authorization không hợp lệ hoặc thiếu tiền tố Bearer"
        )
    
    token = authorization_header.split(" ")[1]
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token đã hết hạn")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token không hợp lệ")
`,
    },
    Mid: {
      title: 'Xây dựng Pattern Cache-Aside với Redis và Distributed Lock chống Stampede',
      lang: 'python',
      description: 'Yêu cầu: Viết hàm get_with_cache_aside(key, fetch_db_func, redis_client). Kiểm tra cache trước. Nếu miss, sử dụng Redis SET NX để lock, query database, ghi cache với jitter TTL và giải phóng lock an toàn.',
      starterCode: `import time
import random

def get_with_cache_aside(key: str, fetch_from_db_func, redis_client, base_ttl=300):
    # 1. Thử lấy từ Redis Cache
    cached_val = redis_client.get(key)
    if cached_val is not None:
        return cached_val

    lock_key = f"lock:{key}"
    # 2. Acquire Distributed Lock (SETNX với timeout 5 giây)
    acquired = redis_client.set(lock_key, "1", nx=True, ex=5)
    
    if acquired:
        try:
            # Query Database
            db_data = fetch_from_db_func()
            # Ghi vào Cache kèm TTL ngẫu nhiên để chống Cache Avalanche
            jitter_ttl = base_ttl + random.randint(10, 60)
            redis_client.set(key, db_data, ex=jitter_ttl)
            return db_data
        finally:
            redis_client.delete(lock_key)
    else:
        # Nếu đang có tiến trình khác ghi cache, ngủ nhẹ 50ms và đọc lại
        time.sleep(0.05)
        return redis_client.get(key) or fetch_from_db_func()
`,
    },
    Senior: {
      title: 'Thiết kế Transactional Outbox Publisher cho Event-Driven Architecture',
      lang: 'python',
      description: 'Yêu cầu: Viết hàm xử lý Outbox Poller chọn lọc các sự kiện PENDING có khóa FOR UPDATE SKIP LOCKED, phát tán sang Message Broker (Kafka) và cập nhật trạng thái PROCESSED đảm bảo Exactly-Once delivery.',
      starterCode: `from datetime import datetime

def publish_outbox_events(db_session, message_broker_client):
    """
    Transactional Outbox Poller đảm bảo tính nhất quán dữ liệu giữa DB và Message Broker
    """
    # Khóa các dòng pending mà không gây nghẽn tiến trình khác
    query = """
        SELECT id, aggregate_type, payload, topic 
        FROM outbox_events 
        WHERE status = 'PENDING' 
        ORDER BY created_at ASC 
        LIMIT 50 
        FOR UPDATE SKIP LOCKED;
    """
    events = db_session.execute(query).fetchall()

    for event in events:
        try:
            # Gửi thông điệp tới Kafka/RabbitMQ
            message_broker_client.publish(
                topic=event.topic,
                key=str(event.id),
                value=event.payload
            )
            # Cập nhật trạng thái thành công
            db_session.execute(
                "UPDATE outbox_events SET status = 'PROCESSED', processed_at = :now WHERE id = :id",
                {"now": datetime.utcnow(), "id": event.id}
            )
        except Exception as e:
            # Ghi nhận lỗi và tăng retry count
            db_session.execute(
                "UPDATE outbox_events SET retry_count = retry_count + 1, last_error = :err WHERE id = :id",
                {"err": str(e), "id": event.id}
            )
    
    db_session.commit()
`,
    },
  },
  'AI & Machine Learning Engineer': {
    Junior: {
      title: 'Tính toán Confusion Matrix, Precision, Recall và F1-Score',
      lang: 'python',
      description: 'Yêu cầu: Viết hàm compute_metrics(y_true, y_pred) tính các chỉ số True Positive (TP), False Positive (FP), True Negative (TN), False Negative (FN), Precision, Recall và F1-Score.',
      starterCode: `def compute_metrics(y_true, y_pred):
    tp = sum(1 for yt, yp in zip(y_true, y_pred) if yt == 1 and yp == 1)
    fp = sum(1 for yt, yp in zip(y_true, y_pred) if yt == 0 and yp == 1)
    fn = sum(1 for yt, yp in zip(y_true, y_pred) if yt == 1 and yp == 0)
    tn = sum(1 for yt, yp in zip(y_true, y_pred) if yt == 0 and yp == 0)

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0

    return {
        "TP": tp, "FP": fp, "FN": fn, "TN": tn,
        "Precision": round(precision, 4),
        "Recall": round(recall, 4),
        "F1_Score": round(f1, 4)
    }
`,
    },
    Mid: {
      title: 'Xây dựng Top-K Vector Search tối ưu Cosine Similarity bằng NumPy',
      lang: 'python',
      description: 'Yêu cầu: Cho vector truy vấn query_vec (D,) và ma trận tài liệu doc_matrix (N, D). Hãy chuẩn hóa vector theo L2 Norm và tính dot product để lấy ra top-K tài liệu có điểm tương đồng cao nhất.',
      starterCode: `import numpy as np

def vector_search_top_k(query_vec: np.ndarray, doc_matrix: np.ndarray, top_k: int = 5):
    # 1. Chuẩn hóa L2-norm cho query vector và ma trận tài liệu
    query_norm = query_vec / (np.linalg.norm(query_vec) + 1e-10)
    doc_norms = doc_matrix / (np.linalg.norm(doc_matrix, axis=1, keepdims=True) + 1e-10)

    # 2. Tính Cosine Similarity bằng Dot Product
    similarities = np.dot(doc_norms, query_norm)

    # 3. Lấy top-K chỉ số lớn nhất bằng argpartition (O(N) thay vì O(N log N))
    if len(similarities) <= top_k:
        top_indices = np.argsort(similarities)[::-1]
    else:
        top_indices = np.argpartition(similarities, -top_k)[-top_k:]
        top_indices = top_indices[np.argsort(similarities[top_indices])[::-1]]

    return [{"doc_index": int(idx), "score": float(similarities[idx])} for idx in top_indices]
`,
    },
    Senior: {
      title: 'Thiết kế Token Bucket Rate Limiter cho Multi-Agent LLM Swarms',
      lang: 'python',
      description: 'Yêu cầu: Xây dựng class TokenBucketRateLimiter điều phối giới hạn token/phút cho các LLM Agent gọi đồng thời, tránh bị dính lỗi HTTP 429 Too Many Requests từ API nhà cung cấp.',
      starterCode: `import time
import threading

class TokenBucketRateLimiter:
    def __init__(self, capacity: int, refill_rate_per_sec: float):
        self.capacity = capacity
        self.refill_rate = refill_rate_per_sec
        self.tokens = float(capacity)
        self.last_update = time.time()
        self.lock = threading.Lock()

    def acquire(self, tokens_needed: int = 1) -> bool:
        with self.lock:
            now = time.time()
            elapsed = now - self.last_update
            self.last_update = now

            # Nạp thêm token theo thời gian trôi qua
            self.tokens = min(self.capacity, self.tokens + elapsed * self.refill_rate)

            if self.tokens >= tokens_needed:
                self.tokens -= tokens_needed
                return True
            return False
`,
    },
  },
  'Cybersecurity & Post-Quantum': {
    Junior: {
      title: 'Viết hàm làm sạch đầu vào (Sanitize Input) chống XSS và kiểm tra Parameterized SQL',
      lang: 'python',
      description: 'Yêu cầu: Viết hàm sanitize_input(user_string) thực hiện escape các ký tự nguy hiểm của HTML, loại bỏ thẻ script độc hại và cảnh báo nếu phát hiện chuỗi nối SQL Injection lộ liễu.',
      starterCode: `import html
import re

def sanitize_user_input(raw_input: str) -> dict:
    # 1. HTML Escape ký tự đặc biệt (<, >, &, ", ')
    escaped = html.escape(raw_input.strip())
    
    # 2. Kiểm tra dấu hiệu SQL Injection thô sơ (ví dụ: ' OR '1'='1)
    sqli_pattern = re.compile(r"(--|;|'\s*OR\s*['"]?\w+['"]?\s*=\s*['"]?\w+|UNION\s+SELECT)", re.IGNORECASE)
    has_sqli_risk = bool(sqli_pattern.search(raw_input))

    return {
        "sanitized_text": escaped,
        "is_safe": not has_sqli_risk,
        "sqli_detected": has_sqli_risk
    }
`,
    },
    Mid: {
      title: 'Tạo mã PKCE Code Verifier & SHA-256 Code Challenge cho OAuth 2.0',
      lang: 'python',
      description: 'Yêu cầu: Viết hàm generate_pkce_credentials() sinh chuỗi code_verifier ngẫu nhiên chuẩn URL-Safe (43-128 ký tự), băm bằng SHA-256 và mã hóa Base64URL không có padding dấu bằng.',
      starterCode: `import os
import hashlib
import base64

def generate_pkce_pair():
    # Sinh 64 bytes ngẫu nhiên chuẩn bảo mật
    random_bytes = os.urandom(64)
    code_verifier = base64.urlsafe_b64encode(random_bytes).decode('utf-8').rstrip('=')
    
    # Băm bằng SHA-256
    digest = hashlib.sha256(code_verifier.encode('utf-8')).digest()
    code_challenge = base64.urlsafe_b64encode(digest).decode('utf-8').rstrip('=')

    return {
        "code_verifier": code_verifier,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256"
    }
`,
    },
    Senior: {
      title: 'Triển khai Xác thực Chữ ký số Post-Quantum Envelope với HMAC Nonce',
      lang: 'python',
      description: 'Yêu cầu: Viết hàm verify_post_quantum_envelope(payload, signature, secret_key, max_skew_sec=60) kiểm tra timestamp chống Replay Attack và xác minh tính toàn vẹn chữ ký HMAC-SHA512.',
      starterCode: `import hmac
import hashlib
import time

def verify_post_quantum_envelope(payload_data: str, signature: str, secret_key: str, timestamp: int, max_skew_sec: int = 60) -> bool:
    now = int(time.time())
    # Chống Replay Attack: Kiểm tra thời gian gói tin
    if abs(now - timestamp) > max_skew_sec:
        return False

    message = f"{timestamp}:{payload_data}".encode('utf-8')
    expected_sig = hmac.new(secret_key.encode('utf-8'), message, hashlib.sha512).hexdigest()

    # Sử dụng compare_digest để chống Timing Attack
    return hmac.compare_digest(expected_sig, signature)
`,
    },
  },
};

// GIAI ĐOẠN 4: 4 CÂU HỎI MẪU ỨNG VIÊN ĐẶT LẠI CHO DOANH NGHIỆP
const STAGE4_RECOMMENDED_QUESTIONS = [
  {
    id: 'ci-cd',
    title: 'Quy trình CI/CD & Deploy',
    question: 'Quy trình CI/CD, Automated Testing và triển khai lên môi trường Production tại công ty hiện tại được vận hành như thế nào?',
    whyItWins: 'Thể hiện ứng viên có tư duy kỹ thuật chuyên nghiệp, coi trọng chất lượng phần mềm và tính ổn định của hệ thống.',
  },
  {
    id: 'kpi-3months',
    title: 'Tiêu chí đánh giá thử việc',
    question: 'Tiêu chí cốt lõi để đánh giá thành công (KPI/OKRs) đối với vị trí này trong 3 đến 6 tháng đầu tiên là gì?',
    whyItWins: 'Chứng minh ứng viên là người hướng đến kết quả cụ thể (Result-Oriented) và muốn chủ động đáp ứng kỳ vọng của team.',
  },
  {
    id: 'culture-rfc',
    title: 'Văn hóa Engineering & Post-Mortem',
    question: 'Văn hóa trao đổi kỹ thuật (Code Review, RFC Architecture và Post-Mortem khi có sự cố hạ tầng) tại team diễn ra như thế nào?',
    whyItWins: 'Cho thấy ứng viên quan tâm tới môi trường học tập, giao tiếp minh bạch và khả năng phát triển kỹ năng lâu dài.',
  },
  {
    id: 'tech-roadmap',
    title: 'Lộ trình công nghệ 12 tháng tới',
    question: 'Lộ trình công nghệ (Tech Roadmap) và các thách thức về quy mô (Scale/Concurrency) lớn nhất mà công ty dự kiến giải quyết trong 1 năm tới là gì?',
    whyItWins: 'Bộc lộ tư duy tầm chiến lược (Strategic Thinking) của một ứng viên Senior/Lead muốn gắn bó và cùng giải quyết bài toán lớn.',
  },
];

export default function MockInterviewPage() {
  const { addToast } = useAppStore();

  // State: Stages (Khóa tiến trình tuần tự: xong Bước 1 mới mở Bước 2 → Bước 3 → Bước 4)
  const [activeStage, setActiveStage] = useState(1);
  const [unlockedStage, setUnlockedStage] = useState(1);
  const [completedStages, setCompletedStages] = useState([]);
  const [sessionDuration, setSessionDuration] = useState(45 * 60); // 45 phút mặc định
  const [sessionTimer, setSessionTimer] = useState(45 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // State: Multi-Industry Tracks, AI Role Generator & Level
  const [tracksList, setTracksList] = useState(TRACKS);
  const [selectedIndustry, setSelectedIndustry] = useState('Tất cả');
  const [selectedTrack, setSelectedTrack] = useState(TRACKS[0]);
  const [customRolePacks, setCustomRolePacks] = useState({});
  const [aiRolePrompt, setAiRolePrompt] = useState('');
  const [isGeneratingRolePack, setIsGeneratingRolePack] = useState(false);
  const [difficulty, setDifficulty] = useState('Senior');
  const [questions, setQuestions] = useState(INITIAL_QUESTIONS);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [isGeneratingQ, setIsGeneratingQ] = useState(false);

  // State: Stage 1 Warm-up
  const [stage1Transcript, setStage1Transcript] = useState('');
  const [stage1Evaluating, setStage1Evaluating] = useState(false);
  const [stage1Result, setStage1Result] = useState(null);
  const [stage1Error, setStage1Error] = useState(null);

  // State: Stage 2 Voice Studio
  const [isRecording, setIsRecording] = useState(false);
  const [recordDuration, setRecordDuration] = useState(0);
  const [isSpeakingAI, setIsSpeakingAI] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationResult, setEvaluationResult] = useState(null);

  // State: Stage 3 Live Coding
  const [codeContent, setCodeContent] = useState('');
  const [codeRunning, setCodeRunning] = useState(false);
  const [codeReviewResult, setCodeReviewResult] = useState(null);
  const [codeReviewError, setCodeReviewError] = useState(null);

  // State: Stage 4 Q&A with Employer
  const [customQA, setCustomQA] = useState('');
  const [isQALoading, setIsQALoading] = useState(false);
  const [qaDialogueList, setQaDialogueList] = useState([]);
  const [qaError, setQaError] = useState(null);

  // State: Session History & Microphone Error
  const [history, setHistory] = useState([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [micError, setMicError] = useState(null);

  // Refs for Web Audio API & Canvas Oscilloscope
  const canvasRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const animationFrameRef = useRef(null);
  const speechRecognitionRef = useRef(null);
  const sessionTimerRef = useRef(null);
  const recordTimerRef = useRef(null);

  const activeCustomPack = customRolePacks[selectedTrack.id] || null;
  const isCodingTrack = Boolean(
    activeCustomPack ? activeCustomPack.is_coding : selectedTrack.isCoding
  );

  const activeQuestion =
    questions[currentQIndex] ||
    activeCustomPack?.stage2 ||
    buildFallbackStage2Question(selectedTrack, difficulty);

  // Current Warm-up question based on track, custom AI pack, and level
  const currentWarmup =
    activeCustomPack?.stage1 ||
    STAGE1_WARMUP_QUESTIONS[selectedTrack.role]?.[difficulty] ||
    buildFallbackWarmup(selectedTrack, difficulty);

  // Current Stage 3 challenge (Live Coding cho IT hoặc Case Study cho ngành phi-IT)
  const currentCodingChallenge =
    activeCustomPack?.stage3 ||
    (isCodingTrack
      ? STAGE3_CODING_CHALLENGES[selectedTrack.role]?.[difficulty] ||
      STAGE3_CODING_CHALLENGES['Frontend Architect & WebXR']['Senior']
      : buildFallbackStage3Challenge(selectedTrack, difficulty));

  // Stage 4 suggested questions (theo bộ AI tạo hoặc gợi ý phù hợp ngành)
  const activeStage4Questions =
    activeCustomPack?.stage4_questions?.length > 0
      ? activeCustomPack.stage4_questions
      : isCodingTrack
        ? STAGE4_RECOMMENDED_QUESTIONS
        : [
          {
            id: 'kpi-role',
            question: `Tiêu chí đánh giá hiệu quả công việc (KPI/OKRs) quan trọng nhất cho vị trí ${selectedTrack.role} trong 3–6 tháng thử việc là gì?`,
            whyItWins: 'Chứng minh ứng viên chủ động, hướng đến kết quả thực tế và hiểu kỳ vọng của doanh nghiệp.',
          },
          {
            id: 'team-workflow',
            question: `Quy trình phối hợp giữa bộ phận ${selectedTrack.industry || 'chuyên môn'} với các phòng ban liên quan tại doanh nghiệp hiện diễn ra như thế nào?`,
            whyItWins: 'Thể hiện tư duy làm việc nhóm và khả năng phối hợp liên phòng ban hiệu quả.',
          },
          {
            id: 'growth-path',
            question: `Lộ trình đào tạo nâng cao chuyên môn và cơ hội thăng tiến cho vị trí ${selectedTrack.role} trong 1–2 năm tới tại công ty là gì?`,
            whyItWins: 'Cho thấy tinh thần gắn bó lâu dài và khát vọng phát triển sự nghiệp cùng doanh nghiệp.',
          },
          {
            id: 'challenges-6m',
            question: `Thách thức lớn nhất mà đội ngũ ${selectedTrack.role} đang cần giải quyết trong quý tới là gì?`,
            whyItWins: 'Bộc lộ tư duy chiến lược và sự sẵn sàng giải quyết vấn đề thực tế ngay khi nhận việc.',
          },
        ];

  const markStageCompleted = (stageNum) => {
    setCompletedStages((prev) => (prev.includes(stageNum) ? prev : [...prev, stageNum]));
    if (stageNum < 4) {
      setUnlockedStage((prev) => Math.max(prev, stageNum + 1));
    }
  };

  const handleSelectStage = (stageNum) => {
    if (stageNum > unlockedStage) {
      addToast({
        type: 'warning',
        title: `Giai đoạn ${stageNum} đang bị khóa`,
        message: `Vui lòng hoàn thành Giai đoạn ${unlockedStage} trước để mở khóa Giai đoạn ${stageNum}.`,
        duration: 3000,
      });
      return;
    }
    setActiveStage(stageNum);
  };

  // Initialize Code / Case Study Content on track / difficulty change
  useEffect(() => {
    if (currentCodingChallenge) {
      setCodeContent(currentCodingChallenge.starterCode || '');
      setCodeReviewResult(null);
      setCodeReviewError(null);
    }
  }, [selectedTrack.id, selectedTrack.role, difficulty]);

  const syncInterviewRewards = () => {
    Promise.allSettled([
      useAppStore.getState().initAuth(),
      useAppStore.getState().fetchActivityStreak(),
      useAppStore.getState().fetchNotifications(),
    ]).catch(() => { });
  };

  // Load history from backend API + localStorage fallback
  useEffect(() => {
    let active = true;

    const mapApiHistoryRow = (item) => {
      const evalObj = item?.evaluation && typeof item.evaluation === 'object' ? item.evaluation : {};
      const overall = evalObj.overall_score ?? item?.score ?? 0;
      const tech = evalObj.technical_score ?? overall;
      return {
        ...evalObj,
        id: item?.id,
        overall_score: overall,
        technical_score: tech,
        clarity_score: evalObj.clarity_score ?? overall,
        problem_solving_score: evalObj.problem_solving_score ?? overall,
        practical_score: evalObj.practical_score ?? overall,
        question_text: item?.question || '',
        topic:
          item?.metadata_json?.topic ||
          (item?.question ? item.question.slice(0, 80) : 'Phỏng vấn Kỹ Thuật AI'),
        timestamp: item?.created_at
          ? new Date(item.created_at).toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
          })
          : 'Gần đây',
      };
    };

    const hydrateHistory = async () => {
      let localItems = [];
      try {
        const saved = localStorage.getItem('nexalearn_mock_interview_history');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) localItems = parsed;
        }
      } catch { }

      if (active && localItems.length > 0) {
        setHistory(localItems);
      }

      try {
        const remoteRows = await learningToolsApi.getInterviewHistory({ limit: 20 });
        if (!active || !Array.isArray(remoteRows)) return;
        const mappedRemote = remoteRows.map(mapApiHistoryRow);
        const seenKeys = new Set(
          mappedRemote.map((r) => `${r.question_text || r.topic || ''}::${r.overall_score}`)
        );
        const merged = [
          ...mappedRemote,
          ...localItems.filter(
            (l) => !seenKeys.has(`${l.question_text || l.topic || ''}::${l.overall_score}`)
          ),
        ].slice(0, 20);
        setHistory(merged);
      } catch {
        // Keep localStorage fallback smoothly if API unavailable
      }
    };

    hydrateHistory();
    return () => {
      active = false;
    };
  }, []);

  // Session Countdown Timer (45:00 / 60:00)
  useEffect(() => {
    if (isTimerRunning) {
      sessionTimerRef.current = setInterval(() => {
        setSessionTimer((prev) => {
          if (prev <= 1) {
            clearInterval(sessionTimerRef.current);
            setIsTimerRunning(false);
            addToast({
              type: 'warning',
              title: 'Hết Giờ Phỏng Vấn',
              message: 'Buổi phỏng vấn đã kết thúc đủ thời gian quy định.',
            });
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (sessionTimerRef.current) clearInterval(sessionTimerRef.current);
    }
    return () => {
      if (sessionTimerRef.current) clearInterval(sessionTimerRef.current);
    };
  }, [isTimerRunning]);

  // Recording Timer
  useEffect(() => {
    if (isRecording) {
      setRecordDuration(0);
      recordTimerRef.current = setInterval(() => {
        setRecordDuration((prev) => prev + 1);
      }, 1000);
    } else {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    }
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    };
  }, [isRecording]);

  // Clean up Web Audio & Speech on unmount
  useEffect(() => {
    return () => {
      stopAudioVisualizer();
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch { }
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Format time mm:ss
  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Real-time Difficulty Switcher (Junior / Mid / Senior)
  const handleSelectDifficulty = async (newLevel) => {
    setDifficulty(newLevel);

    // Sync Stage 2 Question
    const idx = questions.findIndex(
      (q) => q.role === selectedTrack.role && (q.difficulty || '').toLowerCase() === newLevel.toLowerCase()
    );

    if (idx >= 0) {
      setCurrentQIndex(idx);
      setTranscript('');
      setEvaluationResult(null);
    } else {
      // Auto-generate via AI in real time
      await handleGenerateAIQuestion(selectedTrack.role, selectedTrack.topic, newLevel);
    }

    addToast({
      type: 'info',
      title: `Cấp độ ${newLevel} (Realtime)`,
      message: `Đã cập nhật câu hỏi & bài code [${newLevel}] cho vị trí ${selectedTrack.role}`,
      duration: 3000,
    });
  };

  // Real-time Track Switcher (Khóa lại tiến trình bắt đầu từ Giai đoạn 1 khi đổi vị trí)
  const handleSelectTrack = (t) => {
    setSelectedTrack(t);
    setActiveStage(1);
    setUnlockedStage(1);
    setCompletedStages([]);

    const idx = questions.findIndex(
      (q) => q.role === t.role && (q.difficulty || '').toLowerCase() === difficulty.toLowerCase()
    );

    if (idx >= 0) {
      setCurrentQIndex(idx);
    } else {
      const fallbackIdx = questions.findIndex((q) => q.role === t.role);
      if (fallbackIdx >= 0) {
        setCurrentQIndex(fallbackIdx);
      } else {
        const dynQ = customRolePacks[t.id]?.stage2
          ? {
            id: `pack-${t.id}`,
            role: t.role,
            topic: customRolePacks[t.id].stage2.topic || t.topic,
            difficulty,
            question: customRolePacks[t.id].stage2.question,
            key_points_expected: customRolePacks[t.id].stage2.key_points_expected || [],
          }
          : buildFallbackStage2Question(t, difficulty);
        setQuestions((prev) => [dynQ, ...prev]);
        setCurrentQIndex(0);
      }
    }
    setTranscript('');
    setEvaluationResult(null);
    setStage1Transcript('');
    setStage1Result(null);
    setStage1Error(null);
    setCodeReviewResult(null);
    setCodeReviewError(null);
    setQaDialogueList([]);
    setQaError(null);
  };

  // Khung AI Tạo Trọn Bộ 4 Giai Đoạn Phỏng Vấn Theo Bất Kỳ Ngành Nghề Nào
  const handleGenerateRolePack = async (promptOverride) => {
    const targetPrompt = (typeof promptOverride === 'string' ? promptOverride : aiRolePrompt).trim();
    if (!targetPrompt || isGeneratingRolePack) return;

    setIsGeneratingRolePack(true);
    try {
      const pack = await interviewApi.generateRolePack({
        role_prompt: targetPrompt,
        industry: selectedIndustry !== 'Tất cả' ? selectedIndustry : undefined,
        difficulty,
      });

      const newId = `ai-role-${Date.now()}`;
      const newTrack = {
        id: newId,
        role: pack.role || targetPrompt,
        industry: pack.industry || 'Đa ngành (AI Tạo)',
        topic: pack.topic || targetPrompt,
        icon: pack.icon || '🎯',
        badge: 'AI Tạo',
        isCoding: Boolean(pack.is_coding),
      };

      const stage2Question = {
        id: `ai-q-${Date.now()}`,
        role: newTrack.role,
        topic: pack.stage2?.topic || newTrack.topic,
        difficulty: pack.difficulty || difficulty,
        question: pack.stage2?.question || buildFallbackStage2Question(newTrack, difficulty).question,
        key_points_expected: pack.stage2?.key_points_expected || [],
      };

      setCustomRolePacks((prev) => ({ ...prev, [newId]: pack }));
      setTracksList((prev) => [newTrack, ...prev]);
      setSelectedIndustry('Tất cả');
      setQuestions((prev) => [stage2Question, ...prev]);
      setCurrentQIndex(0);
      setSelectedTrack(newTrack);
      setActiveStage(1);
      setUnlockedStage(1);
      setCompletedStages([]);
      setStage1Transcript('');
      setStage1Result(null);
      setStage1Error(null);
      setTranscript('');
      setEvaluationResult(null);
      setCodeContent(pack.stage3?.starterCode || '');
      setCodeReviewResult(null);
      setCodeReviewError(null);
      setQaDialogueList([]);
      setQaError(null);
      setAiRolePrompt('');

      addToast({
        type: 'success',
        title: 'AI Đã Tạo Bộ Phỏng Vấn 4 Giai Đoạn!',
        message: `Đã sẵn sàng bộ đề cho "${newTrack.role}" (${newTrack.industry}). Hãy bắt đầu từ Giai đoạn 1/4!`,
        duration: 5000,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể tạo bộ phỏng vấn AI',
        message: parseFastAPIError(err) || 'Vui lòng thử lại sau giây lát.',
      });
    } finally {
      setIsGeneratingRolePack(false);
    }
  };

  // 1. Text-To-Speech: AI reads aloud
  const handleSpeakText = (textToRead, isFeedback = false) => {
    if (!('speechSynthesis' in window)) {
      addToast({
        type: 'warning',
        title: 'Trình duyệt không hỗ trợ',
        message: 'Trình duyệt của bạn không hỗ trợ tính năng Web Speech Synthesis.',
      });
      return;
    }

    if (isSpeakingAI) {
      window.speechSynthesis.cancel();
      setIsSpeakingAI(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.lang = 'vi-VN';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    utterance.onstart = () => setIsSpeakingAI(true);
    utterance.onend = () => setIsSpeakingAI(false);
    utterance.onerror = () => setIsSpeakingAI(false);

    window.speechSynthesis.speak(utterance);

    addToast({
      type: 'info',
      title: isFeedback ? 'AI Đang Đọc Nhận Xét' : 'AI Đang Đọc Nội Dung',
      message: 'Đang phát âm thanh giọng đọc tiếng Việt qua loa.',
      duration: 2000,
    });
  };

  // 2. Real-time Audio Waveform Visualizer setup
  const startAudioVisualizer = async () => {
    setMicError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Trình duyệt không hỗ trợ ghi âm Microphone.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const drawWaveform = () => {
        animationFrameRef.current = requestAnimationFrame(drawWaveform);
        analyser.getByteTimeDomainData(dataArray);

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.lineWidth = 2.5;
        const gradient = ctx.createLinearGradient(0, 0, canvas.width, 0);
        gradient.addColorStop(0, '#38BDF8');
        gradient.addColorStop(0.5, '#0056D2');
        gradient.addColorStop(1, '#6366F1');
        ctx.strokeStyle = gradient;

        ctx.beginPath();
        const sliceWidth = (canvas.width * 1.0) / bufferLength;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 128.0;
          const y = (v * canvas.height) / 2;

          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
          x += sliceWidth;
        }

        ctx.lineTo(canvas.width, canvas.height / 2);
        ctx.stroke();
      };

      drawWaveform();
    } catch (err) {
      const msg =
        err?.message ||
        'Không thể truy cập Microphone. Vui lòng cấp quyền Micro hoặc nhập câu trả lời bằng văn bản.';
      setMicError(msg);
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      addToast({
        type: 'warning',
        title: 'Microphone không khả dụng',
        message: msg,
      });
    }
  };

  const stopAudioVisualizer = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch { }
      audioContextRef.current = null;
    }
  };

  // 3. Speech Recognition (STT)
  const handleToggleRecord = (forStage1 = false) => {
    if (isRecording) {
      setIsRecording(false);
      stopAudioVisualizer();
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch { }
      }
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      addToast({
        type: 'warning',
        title: 'Micro không hỗ trợ tự nhận diện',
        message: 'Trình duyệt không hỗ trợ Speech Recognition. Bạn có thể gõ trực tiếp câu trả lời vào ô văn bản.',
      });
      setIsRecording(true);
      startAudioVisualizer();
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'vi-VN';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsRecording(true);
        startAudioVisualizer();
        if (!isTimerRunning) setIsTimerRunning(true);
      };

      recognition.onresult = (event) => {
        let currentTrans = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          currentTrans += event.results[i][0].transcript;
        }
        if (forStage1) {
          setStage1Transcript(currentTrans);
        } else {
          setTranscript(currentTrans);
        }
      };

      recognition.onerror = () => {
        setIsRecording(false);
        stopAudioVisualizer();
      };

      recognition.onend = () => {
        if (isRecording) {
          try {
            recognition.start();
          } catch { }
        }
      };

      speechRecognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsRecording(true);
      startAudioVisualizer();
    }
  };

  // 4. Generate New Dynamic Question with AI
  const handleGenerateAIQuestion = async () => {
    setIsGeneratingQ(true);
    try {
      const res = await interviewApi.generateQuestion(
        selectedTrack.role,
        selectedTrack.topic,
        difficulty
      );
      if (res && res.question) {
        const newQ = {
          id: Date.now(),
          role: res.role || selectedTrack.role,
          topic: res.topic || selectedTrack.topic,
          difficulty: res.difficulty || difficulty,
          question: res.question,
          key_points_expected: res.key_points_expected || [
            'Giải thích nguyên lý cốt lõi',
            'Phân tích ca biên thực tế và tối ưu hiệu năng',
          ],
        };
        setQuestions((prev) => [newQ, ...prev]);
        setCurrentQIndex(0);
        setTranscript('');
        setEvaluationResult(null);

        addToast({
          type: 'success',
          title: 'AI Đã Sinh Câu Hỏi Mới',
          message: `Câu hỏi mới cho vị trí [${selectedTrack.role}] đã sẵn sàng!`,
        });
      }
    } catch {
      addToast({
        type: 'error',
        title: 'Không thể sinh câu hỏi',
        message: 'Lỗi kết nối máy chủ AI. Vui lòng thử lại sau giây lát.',
      });
    } finally {
      setIsGeneratingQ(false);
    }
  };

  // 5. Submit Stage 1 Warm-up Answer
  const handleEvaluateStage1 = async () => {
    if (!stage1Transcript.trim() || stage1Evaluating) return;
    setStage1Evaluating(true);
    setStage1Error(null);

    try {
      const res = await interviewApi.evaluateAnswer(currentWarmup.question, stage1Transcript.trim());
      const score = res.clarity_score ?? res.overall_score;
      if (score === undefined || score === null) {
        throw new Error('Phản hồi từ máy chủ AI không chứa điểm đánh giá hợp lệ.');
      }
      setStage1Result({
        score,
        verdict: res.verdict || (score >= 70 ? 'Đạt Yêu Cầu' : score >= 50 ? 'Cần Cải Thiện' : 'Chưa Đạt'),
        verdict_badge: res.verdict_badge || (score >= 85 ? 'STRONG_HIRE' : score >= 70 ? 'HIRE' : score >= 50 ? 'LEANING_HIRE' : 'REJECTED'),
        feedback: res.feedback || 'Đã hoàn tất phân tích câu trả lời mở đầu.',
        strengths: Array.isArray(res.strengths) ? res.strengths : [],
        improvements: Array.isArray(res.improvements) ? res.improvements : [],
        model_answer: res.model_answer || '',
      });

      if (score >= 50) {
        markStageCompleted(1);
        syncInterviewRewards();
        addToast({
          type: 'success',
          title: 'Hoàn Thành Giai Đoạn 1 • Đã Mở Khóa Giai Đoạn 2!',
          message: `Điểm mở đầu đạt: ${score}/100. Bạn đã mở khóa Giai đoạn 2: Chuyên Môn Cốt Lõi!`,
        });
      } else {
        addToast({
          type: 'warning',
          title: `Chưa Đạt Yêu Cầu Giai Đoạn 1 (${score}/100)`,
          message: 'Phần giới thiệu chưa đạt tiêu chuẩn phỏng vấn. Bạn nên xem nhận xét của Interviewer và thử lại.',
        });
      }
    } catch (err) {
      const errMsg = parseFastAPIError(err);
      setStage1Error(errMsg);
      setStage1Result(null);
      addToast({
        type: 'error',
        title: 'Không thể đánh giá phần mở đầu',
        message: errMsg,
      });
    } finally {
      setStage1Evaluating(false);
    }
  };

  // 6. Submit Stage 2 Technical Answer & 5-Axis Dynamic Evaluation
  const handleSubmitAnswer = async () => {
    if (!transcript.trim() || evaluating) return;
    setEvaluating(true);

    try {
      const res = await interviewApi.evaluateAnswer(activeQuestion.question, transcript.trim());

      const techScore = res?.technical_score;
      const clarityScore = res?.clarity_score;
      const probScore = res?.problem_solving_score;
      const practicalScore = res?.practical_score;
      if (
        techScore === undefined ||
        techScore === null ||
        clarityScore === undefined ||
        clarityScore === null ||
        probScore === undefined ||
        probScore === null ||
        practicalScore === undefined ||
        practicalScore === null
      ) {
        throw new Error('Phản hồi từ máy chủ AI không chứa đầy đủ điểm đánh giá hợp lệ.');
      }
      const overallScore =
        res.overall_score ?? Math.round((techScore + clarityScore + probScore + practicalScore) / 4);

      const transformedScores = [
        { subject: 'Độ Sâu Kỹ Thuật', score: techScore, fullMark: 100 },
        { subject: 'Giao Tiếp & Mạch Lạc', score: clarityScore, fullMark: 100 },
        { subject: 'Tư Duy Giải Quyết', score: probScore, fullMark: 100 },
        { subject: 'Kinh Nghiệm Thực Tế', score: practicalScore, fullMark: 100 },
        { subject: 'Tổng Thể Toàn Diện', score: overallScore, fullMark: 100 },
      ];

      const fullResult = {
        ...res,
        scores: transformedScores,
        overall_score: overallScore,
        technical_score: techScore,
        clarity_score: clarityScore,
        problem_solving_score: probScore,
        practical_score: practicalScore,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }),
        question_text: activeQuestion.question,
        topic: activeQuestion.topic,
      };

      setEvaluationResult(fullResult);

      const updatedHistory = [fullResult, ...history.slice(0, 19)];
      setHistory(updatedHistory);
      localStorage.setItem('nexalearn_mock_interview_history', JSON.stringify(updatedHistory));

      if (overallScore >= 50) {
        markStageCompleted(2);
        syncInterviewRewards();
        addToast({
          type: 'success',
          title: `Giai Đoạn 2: ${fullResult.verdict || 'Đạt Yêu Cầu'} (${overallScore}/100)`,
          message: 'Đã hoàn thành đánh giá chuyên môn 5 trục. Bạn có thể chuyển sang Giai đoạn 3!',
        });
      } else {
        addToast({
          type: 'warning',
          title: `Chưa Đạt Tiêu Chuẩn Phỏng Vấn (${overallScore}/100)`,
          message: 'Câu trả lời chưa đạt yêu cầu của Hội đồng tuyển dụng. Hãy đọc kỹ nhận xét và luyện tập lại câu này!',
        });
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể đánh giá',
        message: parseFastAPIError(err) || 'Lỗi chấm điểm bài phỏng vấn. Vui lòng kiểm tra lại kết nối.',
      });
    } finally {
      setEvaluating(false);
    }
  };

  // 7. Run Stage 3 Review (Live Coding Sandbox cho IT HOẶC AI Case Study Review cho ngành phi-IT)
  const handleRunCodeReview = async () => {
    if (!codeContent.trim() || codeRunning) return;
    setCodeRunning(true);
    setCodeReviewError(null);
    setCodeReviewResult(null);

    if (!isCodingTrack) {
      try {
        const promptCase = `Bài thực hành Case Study cho vị trí ${selectedTrack.role} (${difficulty}): "${currentCodingChallenge.title}". Yêu cầu: ${currentCodingChallenge.description}\n\nBài làm thực hành của ứng viên:\n${codeContent}`;
        const aiRes = await interviewApi.evaluateAnswer(currentCodingChallenge.title, promptCase);
        const score = Number(aiRes?.overall_score ?? aiRes?.practical_score ?? aiRes?.technical_score ?? 0);
        setCodeReviewResult({
          score,
          passed: score >= 50,
          isCaseStudy: true,
          verdict: score >= 75 ? 'Xuất sắc • Đạt chuẩn Doanh nghiệp' : score >= 50 ? 'Đạt yêu cầu • Có thể tối ưu thêm' : 'Cần bổ sung thêm giải pháp thực tế',
          timeComplexity: `${aiRes?.problem_solving_score ?? score}/100`,
          spaceComplexity: `${aiRes?.practical_score ?? score}/100`,
          feedback: aiRes?.feedback || 'Đã hoàn tất thẩm định bài thực hành Case Study.',
          passedCases: 'Case Study Thực Tế (AI Đánh Giá)',
          stdout: '',
          stderr: '',
        });
        if (score >= 50) {
          markStageCompleted(3);
          syncInterviewRewards();
          addToast({
            type: 'success',
            title: 'Hoàn Thành Giai Đoạn 3 • Đã Mở Khóa Giai Đoạn 4!',
            message: `Điểm Case Study: ${score}/100. Bạn đã mở khóa Giai đoạn 4: Q&A Doanh Nghiệp!`,
          });
        } else {
          addToast({
            type: 'warning',
            title: `Bài Thực Hành Chưa Đạt (${score}/100)`,
            message: 'Giải pháp của bạn chưa đáp ứng yêu cầu thực tế. Hãy rà soát lại phương án và thử lại!',
          });
        }
      } catch (err) {
        const errMsg = parseFastAPIError(err);
        setCodeReviewError(errMsg);
        addToast({
          type: 'error',
          title: 'Không thể chấm bài Case Study',
          message: errMsg,
        });
      } finally {
        setCodeRunning(false);
      }
      return;
    }

    const lang = currentCodingChallenge.lang || 'python';
    const promptEval = `Đánh giá đoạn code sau cho bài toán: "${currentCodingChallenge.title}". Đánh giá về: Tính chính xác, Độ phức tạp thời gian/bộ nhớ (Time/Space Complexity), Xử lý ca biên (Edge cases) và Clean Code standard. Code: \n${codeContent}`;

    try {
      const testCasesPayload = Array.isArray(currentCodingChallenge.testCases)
        ? currentCodingChallenge.testCases
        : undefined;

      const sandboxRes = await axiosClient.post('/sandbox/execute', {
        code: codeContent,
        language: lang,
        ...(testCasesPayload ? { test_cases: testCasesPayload } : {}),
        timeout_seconds: 5,
      });
      const execData = sandboxRes?.data || {};
      const verdict = String(execData.verdict || (execData.success ? 'AC' : 'RE')).toUpperCase();
      const execPassed =
        Boolean(execData.success) &&
        !['CE', 'RE', 'TLE', 'WA', 'BLOCKED', 'UNAVAILABLE', 'UNSUPPORTED'].includes(verdict);

      const [evalSettled, complexitySettled] = await Promise.allSettled([
        interviewApi.evaluateAnswer(currentCodingChallenge.title, promptEval),
        sandboxApi.aiAssist({ code: codeContent, language: lang, task: 'complexity' }),
      ]);

      if (evalSettled.status === 'rejected' && !execPassed) {
        const evalErr = parseFastAPIError(evalSettled.reason);
        throw new Error(execData.error || execData.stderr || evalErr);
      }

      const aiRes = evalSettled.status === 'fulfilled' ? evalSettled.value : null;
      const compRaw = complexitySettled.status === 'fulfilled' ? complexitySettled.value : null;
      const compPayload = compRaw?.data && typeof compRaw.data === 'object' ? { ...compRaw, ...compRaw.data } : compRaw;

      const rawAiScore = aiRes?.technical_score ?? aiRes?.overall_score ?? null;
      if (!aiRes && execPassed) {
        throw new Error(parseFastAPIError(evalSettled.reason));
      }

      const score = execPassed ? Number(rawAiScore ?? 0) : Math.min(Number(rawAiScore ?? 30), 40);
      const totalTests = Number(execData.total_tests ?? 0);
      const passedTests = Number(execData.passed_tests ?? 0);
      const execMs = Math.round(Number(execData.execution_time_ms ?? 0));

      const passedCasesLabel =
        totalTests > 0
          ? `${passedTests}/${totalTests} Test Cases (${verdict})`
          : execPassed
            ? `Sandbox thực thi hợp lệ • ${execMs}ms (${verdict})`
            : `Thất bại trên Sandbox (${verdict})`;

      setCodeReviewResult({
        score,
        passed: execPassed,
        verdict: execPassed
          ? score >= 80
            ? `Accepted (${verdict} • ${execMs}ms)`
            : `Executed (${verdict}) — Cần tối ưu thêm`
          : `Thất bại (${verdict}): ${execData.error || 'Lỗi thực thi / biên dịch'}`,
        timeComplexity:
          compPayload?.time_complexity || execData.time_complexity || 'Không xác định',
        spaceComplexity:
          compPayload?.space_complexity || execData.space_complexity || 'Không xác định',
        feedback:
          aiRes?.feedback ||
          execData.error ||
          execData.stderr ||
          'Đã hoàn tất chạy Sandbox và phân tích mã nguồn.',
        passedCases: passedCasesLabel,
        stdout: execData.stdout || '',
        stderr: [execData.stderr, execData.error].filter(Boolean).join('\n'),
      });
      markStageCompleted(3);
      syncInterviewRewards();

      addToast({
        type: execPassed ? 'success' : 'warning',
        title: execPassed
          ? 'Hoàn Thành Giai Đoạn 3 • Đã Mở Khóa Giai Đoạn 4!'
          : `Đã Chấm Bài (${verdict}) • Mở Khóa Giai Đoạn 4`,
        message: execPassed
          ? `Kết quả: ${score}/100 • ${passedCasesLabel}`
          : execData.error || execData.stderr || `Mã nguồn đã được chấm (${verdict}). Bạn có thể sửa lại hoặc sang Giai đoạn 4.`,
      });
    } catch (err) {
      const errMsg = parseFastAPIError(err);
      setCodeReviewError(errMsg);
      setCodeReviewResult(null);
      addToast({
        type: 'error',
        title: 'Không thể chạy Live Coding Sandbox',
        message: errMsg,
      });
    } finally {
      setCodeRunning(false);
    }
  };

  // 8. Stage 4 Ask Employer
  const handleAskEmployer = async (questionText) => {
    if (!questionText.trim() || isQALoading) return;
    setIsQALoading(true);
    setQaError(null);

    try {
      const promptQuery = `Ứng viên vị trí ${selectedTrack.role} (${difficulty}) hỏi nhà tuyển dụng: "${questionText}". Đóng vai Tech Lead / Engineering Manager của công ty công nghệ quốc tế, hãy trả lời chi tiết, thực tế và đánh giá xem câu hỏi này có ấn tượng không.`;
      const res = await interviewApi.evaluateAnswer(questionText, promptQuery);
      if (!res?.feedback) {
        throw new Error('Máy chủ AI không trả về nội dung phản hồi.');
      }

      const newEntry = {
        question: questionText,
        answer: res.feedback,
        rating:
          res.overall_score !== undefined
            ? `Đánh giá câu hỏi: ${res.overall_score}/100`
            : 'Đã ghi nhận phản hồi từ AI Tech Lead',
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      };

      setQaDialogueList((prev) => [newEntry, ...prev]);
      setCustomQA('');
      markStageCompleted(4);
      syncInterviewRewards();
      addToast({
        type: 'success',
        title: 'Hoàn Thành 4/4 Giai Đoạn Phỏng Vấn!',
        message: 'Nhà tuyển dụng AI đã phản hồi chi tiết câu hỏi của bạn.',
      });
    } catch (err) {
      const errMsg = parseFastAPIError(err);
      setQaError(errMsg);
      addToast({
        type: 'error',
        title: 'Không thể kết nối AI Tech Lead',
        message: errMsg,
      });
    } finally {
      setIsQALoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* =========================================================================
          1. HEADER & INTERVIEW SESSION TIMER
          ========================================================================= */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-[#0a192f] to-[#001E4D] p-6 sm:p-8 text-white shadow-2xl border border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-gradient-to-r from-[#0056D2]/30 to-indigo-500/30 text-sky-300 text-xs font-bold border border-sky-400/30 shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin-slow" />
            <span>Enterprise AI Mock Interview Simulator • Chuẩn Doanh Nghiệp Quốc Tế</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-3">
            <span>Phòng Phỏng Vấn Thử Kỹ Thuật AI 2 Chiều</span>
          </h1>

          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            Mô phỏng 100% quy trình 4 giai đoạn chuẩn của buổi phỏng vấn doanh nghiệp (45 - 60 phút): Mở đầu CV, Kỹ thuật chuyên sâu, Live Coding và Q&A Doanh nghiệp.
          </p>
        </div>

        {/* Right side: Session Timer & Score & History */}
        <div className="relative z-10 flex flex-wrap items-center gap-3">
          {/* Total Interview Countdown Timer */}
          <div className="px-4 py-2.5 rounded-2xl bg-slate-800/90 border border-slate-700 flex items-center gap-3 shadow-inner">
            <Clock className={`w-4 h-4 ${sessionTimer <= 300 ? 'text-rose-400 animate-pulse' : 'text-sky-400'}`} />
            <div>
              <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Thời gian phỏng vấn</span>
              <strong className={`text-base font-black font-mono ${sessionTimer <= 300 ? 'text-rose-400' : 'text-white'}`}>
                {formatTime(sessionTimer)}
              </strong>
            </div>
            <button
              onClick={() => setIsTimerRunning(!isTimerRunning)}
              className="p-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white transition cursor-pointer"
              title={isTimerRunning ? 'Tạm dừng đồng hồ' : 'Bắt đầu tính giờ phỏng vấn'}
            >
              {isTimerRunning ? <PauseCircle className="w-4 h-4 text-amber-400" /> : <PlayCircle className="w-4 h-4 text-emerald-400" />}
            </button>
            <button
              onClick={() => {
                setIsTimerRunning(false);
                setSessionTimer(sessionDuration);
              }}
              className="p-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-300 transition cursor-pointer"
              title="Đặt lại đồng hồ"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => setShowHistoryModal(true)}
            className="px-3.5 py-2.5 rounded-2xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-xs font-bold transition flex items-center gap-2 text-slate-200 cursor-pointer"
          >
            <History className="w-4 h-4 text-sky-400" />
            <span>Lịch sử ({history.length})</span>
          </button>

          <div className="px-4 py-2.5 rounded-2xl bg-slate-800/90 border border-slate-700 text-center">
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Điểm Số Đạt Được</span>
            <strong className="text-xl font-black text-emerald-400 font-mono">
              {evaluationResult?.overall_score ? `${evaluationResult.overall_score}/100` : '--/100'}
            </strong>
          </div>
        </div>
      </div>

      {/* =========================================================================
          2. ENTERPRISE INTERVIEW 4-STAGE PIPELINE NAVIGATOR (45 - 60 PHÚT)
          ========================================================================= */}
      <div className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5 sm:space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5 sm:gap-2">
              <Flame className="w-4 h-4 text-[#FF6A00] shrink-0" />
              <span>Tiến Trình 4 Giai Đoạn Phỏng Vấn Doanh Nghiệp</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-[#0056D2] dark:text-blue-400 text-[10px] font-extrabold whitespace-nowrap shrink-0">
              Giai đoạn {activeStage}/4
            </span>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium hidden sm:block">
            Chuẩn tiến trình: <strong className="text-slate-800 dark:text-slate-200">45 - 60 phút</strong> tiêu chuẩn
          </div>
        </div>

        {/* 4-Stage Stepper Buttons (Khóa tuần tự: xong bước này mới mở bước kế tiếp) */}
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
          {INTERVIEW_STAGES.map((stg) => {
            const isActive = activeStage === stg.id;
            const isCompleted = completedStages.includes(stg.id);
            const isLocked = stg.id > unlockedStage;
            const dynamicTitle =
              stg.id === 3
                ? isCodingTrack
                  ? 'Live Coding (15 - 20p)'
                  : 'Case Study Thực Tế (15 - 20p)'
                : stg.title;
            const dynamicSubtitle =
              stg.id === 3
                ? isCodingTrack
                  ? 'Thực hành viết code & Test'
                  : 'Xử lý tình huống chuyên ngành'
                : stg.subtitle;

            return (
              <button
                key={stg.id}
                type="button"
                onClick={() => handleSelectStage(stg.id)}
                title={isLocked ? `Hoàn thành Giai đoạn ${stg.id - 1} để mở khóa` : dynamicTitle}
                className={`p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border text-left transition-all relative flex flex-col justify-between ${isLocked
                    ? 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800/70 opacity-60 cursor-not-allowed'
                    : isActive
                      ? 'bg-blue-50/90 dark:bg-blue-950/50 border-[#0056D2] shadow-sm ring-2 ring-blue-500/20 cursor-pointer'
                      : isCompleted
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/50 hover:border-emerald-400 cursor-pointer'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer'
                  }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 mb-1 sm:mb-1.5">
                    <span className="text-sm sm:text-base">{stg.icon}</span>
                    <span
                      className={`text-[9px] sm:text-[10px] font-extrabold px-1.5 py-0.5 sm:px-2 rounded-full inline-flex items-center gap-1 ${isLocked
                          ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          : isActive
                            ? 'bg-[#0056D2] text-white'
                            : isCompleted
                              ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-blue-100 dark:bg-blue-950 text-[#0056D2] dark:text-blue-300'
                        }`}
                    >
                      {isLocked ? (
                        <>
                          <Lock className="w-2.5 h-2.5" />
                          <span>Khóa</span>
                        </>
                      ) : isActive ? (
                        'Đang Diễn Ra'
                      ) : isCompleted ? (
                        '✓ Xong'
                      ) : (
                        `Bước ${stg.id}`
                      )}
                    </span>
                  </div>

                  <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                    {dynamicTitle}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                    {dynamicSubtitle}
                  </div>
                </div>

                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400 dark:text-slate-500 mt-1.5 sm:mt-2 line-clamp-1">
                  {isLocked ? `Mở sau Bước ${stg.id - 1}` : stg.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* =========================================================================
          2B. KHUNG AI TẠO BỘ PHỎNG VẤN ĐA NGÀNH NGHỀ THEO YÊU CẦU
          ========================================================================= */}
      <div className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-orange-200/80 dark:border-orange-900/50 bg-gradient-to-r from-orange-50/90 via-amber-50/50 to-white dark:from-slate-900 dark:via-orange-950/20 dark:to-slate-900 shadow-sm space-y-2.5 sm:space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#FF6A00] text-white flex items-center justify-center shadow-sm shadow-orange-500/30">
              <Wand2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                Khung AI Tạo Bộ Phỏng Vấn Theo Bất Kỳ Ngành Nghề Nào
              </h3>
              <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 sm:line-clamp-none">
                Nhập vị trí ứng tuyển hoặc dán JD — AI tự động thiết kế trọn bộ 4 giai đoạn chuẩn chuyên ngành.
              </p>
            </div>
          </div>
          <span className="text-[9px] sm:text-[10px] font-extrabold px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-[#FF6A00]/15 text-[#FF6A00]">
            Đa Ngành • AI Generator
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 sm:gap-2.5">
          <input
            type="text"
            value={aiRolePrompt}
            onChange={(e) => setAiRolePrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleGenerateRolePack();
              }
            }}
            placeholder="Nhập bất kỳ ngành nghề nào (VD: Chuyên viên Xuất nhập khẩu, Bác sĩ Nha khoa, Luật sư, Kế toán...)"
            className="flex-1 px-3 sm:px-4 py-2 sm:py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
          />
          <button
            type="button"
            onClick={() => handleGenerateRolePack()}
            disabled={isGeneratingRolePack || !aiRolePrompt.trim()}
            className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] disabled:opacity-50 text-white text-xs font-extrabold shadow-md shadow-orange-500/25 flex items-center justify-center gap-1.5 sm:gap-2 shrink-0 cursor-pointer transition"
          >
            {isGeneratingRolePack ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>AI Đang Thiết Kế 4 Giai Đoạn...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tạo Bộ Phỏng Vấn AI</span>
              </>
            )}
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] overflow-x-auto no-scrollbar pb-0.5">
          <span className="text-slate-500 dark:text-slate-400 font-semibold mr-1 shrink-0">Gợi ý nhanh:</span>
          {AI_ROLE_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={isGeneratingRolePack}
              onClick={() => {
                setAiRolePrompt(s);
                handleGenerateRolePack(s);
              }}
              className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#FF6A00] hover:text-[#FF6A00] transition cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
            >
              + {s}
            </button>
          ))}
        </div>
      </div>

      {/* =========================================================================
          3. ROLE & TRACK SELECTION + REAL-TIME LEVEL SWITCHER (ĐA NGÀNH NGHỀ)
          ========================================================================= */}
      <div className="space-y-2.5 sm:space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 sm:gap-2">
            <Briefcase className="w-4 h-4 text-[#0056D2]" />
            <span>Chọn Vị Trí Ứng Tuyển Đa Ngành &amp; Cấp Độ Năng Lực</span>
          </h3>

          {/* REAL-TIME DIFFICULTY SWITCHER */}
          <div className="flex items-center gap-1 text-xs bg-slate-100 dark:bg-slate-800/70 p-0.5 sm:p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-slate-500 dark:text-slate-400 font-bold px-1.5 sm:px-2 text-[11px] sm:text-xs">Cấp độ:</span>
            {['Junior', 'Mid', 'Senior'].map((lvl) => (
              <button
                key={lvl}
                onClick={() => handleSelectDifficulty(lvl)}
                className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 sm:gap-1.5 ${difficulty === lvl
                    ? 'bg-[#0056D2] text-white shadow-md ring-2 ring-blue-400/40'
                    : 'bg-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
              >
                {difficulty === lvl && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>}
                <span>{lvl}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Bộ lọc nhóm ngành nghề */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {Array.from(
            new Set([
              ...INDUSTRY_GROUPS,
              ...tracksList.map((t) => t.industry).filter(Boolean),
            ])
          ).map((ind) => (
            <button
              key={ind}
              type="button"
              onClick={() => setSelectedIndustry(ind)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${selectedIndustry === ind
                  ? 'bg-[#FF6A00] text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#FF6A00]/50'
                }`}
            >
              {ind}
            </button>
          ))}
        </div>

        {/* Multi-Industry Tracks: Horizontal Swipe Ribbon on Mobile (< sm), Grid on Desktop (>= sm) */}
        <div className="flex sm:grid overflow-x-auto sm:overflow-visible gap-2.5 sm:gap-3 no-scrollbar pb-1 sm:pb-0 sm:grid-cols-2 lg:grid-cols-4">
          {tracksList
            .filter((t) => selectedIndustry === 'Tất cả' || t.industry === selectedIndustry)
            .map((t) => (
              <button
                key={t.id}
                onClick={() => handleSelectTrack(t)}
                className={`w-[200px] shrink-0 sm:w-auto p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border text-left transition-all relative cursor-pointer ${selectedTrack.id === t.id
                    ? 'bg-blue-50/80 dark:bg-blue-950/40 border-[#0056D2] shadow-sm ring-2 ring-blue-500/20'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1 sm:mb-1.5">
                  <span className="text-lg sm:text-xl">{t.icon}</span>
                  <span
                    className={`text-[9px] sm:text-[10px] font-extrabold px-1.5 py-0.5 sm:px-2 rounded-full ${t.badge === 'AI Tạo'
                        ? 'bg-orange-100 dark:bg-orange-950 text-[#FF6A00]'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                  >
                    {t.badge}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                  {t.role}
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                  {t.topic}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400 dark:text-slate-500 mt-1 sm:mt-1.5">
                  {t.industry} • {t.isCoding ? 'Có Live Coding' : 'Case Study thực tế'}
                </div>
              </button>
            ))}
        </div>
      </div>

      {/* =========================================================================
          4. STAGE-SPECIFIC VIEWS
          ========================================================================= */}

      {/* -------------------------------------------------------------------------
          STAGE 1: MỞ ĐẦU & GIỚI THIỆU BẢN THÂN (5 - 10 PHÚT)
          ------------------------------------------------------------------------- */}
      {activeStage === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
          <div className="lg:col-span-7 space-y-5">
            <div className="p-4 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>Giai đoạn 1/4 • Warm-up ({difficulty})</span>
                </span>
                <button
                  onClick={() => handleSpeakText(currentWarmup.question)}
                  className="px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isSpeakingAI ? <VolumeX className="w-3.5 h-3.5 text-rose-500 shrink-0" /> : <Volume2 className="w-3.5 h-3.5 shrink-0" />}
                  <span>{isSpeakingAI ? 'Dừng đọc' : 'Nghe AI Đọc'}</span>
                </button>
              </div>

              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {currentWarmup.question}
              </h2>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800/80 text-xs space-y-1.5">
                <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 text-[11px]">
                  <Target className="w-3.5 h-3.5 text-[#0056D2]" />
                  <span>Cấu trúc câu trả lời mở đầu ghi điểm tuyệt đối:</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-500 dark:text-slate-400 text-[11px] pl-1">
                  {currentWarmup.tips.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Input & Record Console */}
            <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Mic className="w-4 h-4 text-[#0056D2]" />
                  <span>Trình Bày Giới Thiệu Bản Thân (Nói qua Mic hoặc Gõ text)</span>
                </h3>
                {isRecording && (
                  <span className="text-xs font-mono font-bold text-rose-500 animate-pulse">
                    Đang ghi âm: {formatTime(recordDuration)}
                  </span>
                )}
              </div>

              <div className="relative h-16 w-full rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden">
                <canvas ref={canvasRef} width={500} height={64} className="w-full h-full object-cover" />
                {micError ? (
                  <div className="absolute inset-0 flex items-center justify-center px-3 text-center text-[11px] font-medium text-rose-400 bg-slate-950/90">
                    {micError}
                  </div>
                ) : (
                  !isRecording && (
                    <div className="absolute inset-0 flex items-center justify-center text-[11px] text-slate-500 bg-slate-950/60">
                      Bấm nút micro bên dưới để kích hoạt sóng âm
                    </div>
                  )
                )}
              </div>

              <div className="flex items-center justify-center py-1">
                <button
                  type="button"
                  onClick={() => handleToggleRecord(true)}
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-all shadow-md cursor-pointer ${isRecording
                      ? 'bg-rose-500 text-white ring-4 ring-rose-500/30 animate-pulse'
                      : 'bg-[#0056D2] hover:bg-[#00419e] text-white hover:scale-105'
                    }`}
                >
                  {isRecording ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
                </button>
              </div>

              <textarea
                rows={4}
                value={stage1Transcript}
                onChange={(e) => setStage1Transcript(e.target.value)}
                placeholder="Câu giới thiệu của bạn sẽ xuất hiện ở đây khi nói, hoặc bạn có thể tự soạn..."
                className="w-full p-3.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-[#0056D2] leading-relaxed"
              />

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-400">Thời lượng lý tưởng: 1 - 2 phút nói</span>
                <button
                  onClick={handleEvaluateStage1}
                  disabled={stage1Evaluating || !stage1Transcript.trim()}
                  className="px-5 py-2.5 rounded-2xl bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-bold transition shadow-md flex items-center gap-2 disabled:opacity-40 cursor-pointer"
                >
                  {stage1Evaluating ? 'AI Đang Đánh Giá...' : 'Đánh Giá Phần Mở Đầu'}
                </button>
              </div>
            </div>
          </div>

          {/* Right column: Feedback & Transition to Stage 2 */}
          <div className="lg:col-span-5 space-y-5">
            {stage1Error ? (
              <div className="p-6 rounded-3xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Không thể đánh giá phần mở đầu</span>
                </div>
                <p className="text-xs text-rose-600 dark:text-rose-300 leading-relaxed">{stage1Error}</p>
                <button
                  onClick={handleEvaluateStage1}
                  disabled={stage1Evaluating || !stage1Transcript.trim()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
                >
                  Thử lại
                </button>
              </div>
            ) : stage1Result ? (
              <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-500" />
                    <span>Nhận Xét Phần Giới Thiệu Của AI</span>
                  </h3>
                  <span className="text-base font-black text-emerald-500 font-mono">
                    {stage1Result.score}/100
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800">
                  {stage1Result.feedback}
                </p>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-emerald-600 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Điểm Mạnh:</span>
                  </div>
                  <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1 pl-4 list-disc">
                    {stage1Result.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => handleSelectStage(2)}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#0056D2] to-indigo-600 text-white text-xs font-black transition shadow-md flex items-center justify-center gap-2 cursor-pointer hover:opacity-95"
                  >
                    <span>Tiếp Tục Sang Giai Đoạn 2: Chuyên Môn Cốt Lõi</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-8 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-3 bg-slate-50/50 dark:bg-slate-900/50">
                <UserCheck className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Giai đoạn khởi động buổi phỏng vấn
                </div>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  Hãy bật mic nói hoặc gõ giới thiệu ngắn về bạn rồi nhấn <strong>Đánh Giá Phần Mở Đầu</strong> để mở khóa Giai đoạn 2.
                </p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <Lock className="w-3 h-3" />
                  <span>Giai đoạn 2, 3, 4 sẽ tự mở khóa theo tuần tự</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------------
          STAGE 2: PHỎNG VẤN CHUYÊN SÂU KỸ THUẬT (TECHNICAL CORE)
          ------------------------------------------------------------------------- */}
      {activeStage === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
          {/* Left Column (7 cols): Question Studio & Voice Input */}
          <div className="lg:col-span-7 space-y-5">
            {/* Question Card */}
            <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-blue-950 text-[#0056D2] dark:text-blue-400 text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    Cấp độ: {activeQuestion.difficulty || difficulty}
                  </span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {activeQuestion.topic} • Realtime Sync
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleGenerateAIQuestion}
                    disabled={isGeneratingQ}
                    className="px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 hover:bg-amber-100 text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    title="AI sinh câu hỏi mới tức thời"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>{isGeneratingQ ? 'Đang sinh...' : 'AI Sinh Câu Mới'}</span>
                  </button>

                  <button
                    onClick={() => handleSpeakText(activeQuestion.question)}
                    className="px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isSpeakingAI ? <VolumeX className="w-3.5 h-3.5 text-rose-500 shrink-0" /> : <Volume2 className="w-3.5 h-3.5 shrink-0" />}
                    <span>{isSpeakingAI ? 'Dừng đọc' : 'Nghe AI Đọc'}</span>
                  </button>
                </div>
              </div>

              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {activeQuestion.question}
              </h2>

              {/* Expected Key Points Checklist */}
              {activeQuestion.key_points_expected && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800/80 text-xs space-y-1.5">
                  <div className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 text-[11px]">
                    <Target className="w-3.5 h-3.5 text-[#0056D2]" />
                    <span>Gợi ý các ý chính nhà tuyển dụng tìm kiếm:</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-slate-500 dark:text-slate-400 text-[11px] pl-1">
                    {activeQuestion.key_points_expected.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Voice Studio: Oscilloscope Canvas & Microphone Console */}
            <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Mic className="w-4 h-4 text-[#0056D2]" />
                  <span>Ghi Âm & Nhận Dạng Giọng Nói (Real-time Speech Studio)</span>
                </h3>

                {isRecording && (
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                    <span className="text-xs font-mono font-bold text-rose-500">
                      Đang ghi âm: {formatTime(recordDuration)}
                    </span>
                  </div>
                )}
              </div>

              {/* Audio Waveform Canvas */}
              <div className="relative h-20 w-full rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden">
                <canvas
                  ref={canvasRef}
                  width={500}
                  height={80}
                  className="w-full h-full object-cover"
                />
                {micError ? (
                  <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-[11px] font-medium text-rose-400 bg-slate-950/90">
                    {micError}
                  </div>
                ) : (
                  !isRecording && (
                    <div className="absolute inset-0 flex items-center justify-center text-[11px] text-slate-500 bg-slate-950/60 pointer-events-none">
                      Bấm vào micro bên dưới để kích hoạt sóng âm thanh trực tiếp
                    </div>
                  )
                )}
              </div>

              {/* Microphone Button Controls */}
              <div className="flex flex-col items-center justify-center gap-2 py-2">
                <button
                  type="button"
                  onClick={() => handleToggleRecord(false)}
                  className={`w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-xl cursor-pointer ${isRecording
                      ? 'bg-rose-500 text-white ring-8 ring-rose-500/25 animate-pulse scale-105'
                      : 'bg-[#0056D2] hover:bg-[#00419e] text-white ring-4 ring-blue-500/20 hover:scale-105'
                    }`}
                >
                  {isRecording ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
                </button>

                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {isRecording ? 'Bấm để dừng và hoàn tất câu trả lời' : 'Bấm để bắt đầu nói vào Micro'}
                </span>
              </div>

              {/* Transcript Textarea for Editing / Typing */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Văn bản câu trả lời (tự động điền khi nói, bạn có thể chỉnh sửa thêm):
                  </label>
                  {transcript && (
                    <button
                      onClick={() => setTranscript('')}
                      className="text-[11px] text-slate-400 hover:text-rose-500 transition cursor-pointer"
                    >
                      Xóa văn bản
                    </button>
                  )}
                </div>
                <textarea
                  rows={4}
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Câu trả lời của bạn sẽ xuất hiện tại đây khi nói, hoặc bạn có thể gõ trực tiếp..."
                  className="w-full p-3.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0056D2] leading-relaxed"
                />
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  onClick={() => {
                    setCurrentQIndex((prev) => (prev + 1) % questions.length);
                    setTranscript('');
                    setEvaluationResult(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Đổi Câu Hỏi Khác
                </button>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveStage(3)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 cursor-pointer flex items-center gap-1.5"
                  >
                    <span>Sang Live Coding</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={handleSubmitAnswer}
                    disabled={evaluating || !transcript.trim()}
                    className="px-6 py-3 rounded-2xl bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-black transition-all shadow-md flex items-center gap-2 disabled:opacity-40 cursor-pointer"
                  >
                    {evaluating ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>AI Đang Phân Tích & Chấm Điểm...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Nộp Bài Phỏng Vấn & Nhận Điểm</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (5 cols): 5-Axis Radar Scorecard & Evaluation */}
          <div className="lg:col-span-5 space-y-5">
            {/* Radar Chart Card */}
            <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>Biểu Đồ Radar Đánh Giá 5 Trục Tuyển Dụng</span>
                </h3>
                {evaluationResult && (
                  <span className={`text-[11px] font-black px-3 py-1 rounded-full border transition ${
                    evaluationResult.overall_score >= 85
                      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/80 border-emerald-300 dark:border-emerald-800'
                      : evaluationResult.overall_score >= 70
                      ? 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/80 border-blue-300 dark:border-blue-800'
                      : evaluationResult.overall_score >= 50
                      ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/80 border-amber-300 dark:border-amber-800'
                      : 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/80 border-rose-300 dark:border-rose-800'
                  }`}>
                    {evaluationResult.overall_score >= 85
                      ? '🟢 Đạt Chuẩn Senior (Strong Hire)'
                      : evaluationResult.overall_score >= 70
                      ? '🔵 Đạt Yêu Cầu (Hire)'
                      : evaluationResult.overall_score >= 50
                      ? '🟡 Cần Cải Thiện (Leaning Hire)'
                      : '🔴 Chưa Đạt Tiêu Chuẩn (Rejected)'}
                  </span>
                )}
              </div>

              {/* Radar Canvas Container */}
              <div className="h-64 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart
                    cx="50%"
                    cy="50%"
                    outerRadius="75%"
                    data={
                      evaluationResult?.scores || [
                        { subject: 'Độ Sâu Kỹ Thuật', score: 75, fullMark: 100 },
                        { subject: 'Giao Tiếp', score: 80, fullMark: 100 },
                        { subject: 'Tư Duy Giải Quyết', score: 70, fullMark: 100 },
                        { subject: 'Thực Tế', score: 75, fullMark: 100 },
                        { subject: 'Tổng Thể', score: 75, fullMark: 100 },
                      ]
                    }
                  >
                    <PolarGrid stroke="#cbd5e1" strokeDasharray="3 3" />
                    <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }} />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#94a3b8" />
                    <Radar
                      name="Ứng viên"
                      dataKey="score"
                      stroke="#0056D2"
                      fill="#38BDF8"
                      fillOpacity={0.45}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              {/* Score Metrics Grid */}
              {evaluationResult && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 text-center">
                    <span className="text-[10px] text-slate-400 block">Kỹ thuật</span>
                    <span className="text-sm font-extrabold text-[#0056D2] dark:text-blue-400 font-mono">
                      {evaluationResult.technical_score}/100
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 text-center">
                    <span className="text-[10px] text-slate-400 block">Giao tiếp</span>
                    <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                      {evaluationResult.clarity_score}/100
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 text-center">
                    <span className="text-[10px] text-slate-400 block">Tư duy</span>
                    <span className="text-sm font-extrabold text-amber-600 dark:text-amber-400 font-mono">
                      {evaluationResult.problem_solving_score}/100
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 text-center">
                    <span className="text-[10px] text-slate-400 block">Thực tế</span>
                    <span className="text-sm font-extrabold text-purple-600 dark:text-purple-400 font-mono">
                      {evaluationResult.practical_score}/100
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* AI Comprehensive Feedback Card */}
            {evaluationResult ? (
              <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#FF6A00]" />
                    <span>Nhận Xét Chuyên Môn Của AI Interviewer</span>
                  </h3>

                  <button
                    onClick={() => handleSpeakText(evaluationResult.feedback, true)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0056D2] text-xs transition cursor-pointer"
                    title="Nghe AI đọc nhận xét"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Honest Warning Alert if Score < 50 */}
                {evaluationResult.overall_score < 50 && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-rose-900 dark:text-rose-200">
                        Phán Quyết: Chưa Đạt Tiêu Chuẩn Phỏng Vấn ({evaluationResult.overall_score}/100)
                      </h4>
                      <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-relaxed">
                        Hội đồng tuyển dụng đánh giá câu trả lời chưa có đủ nội dung chuyên môn hoặc còn nhiều lỗ hổng. Hãy đọc kỹ nhận xét và xem câu trả lời mẫu của Senior bên dưới để rèn luyện lại.
                      </p>
                    </div>
                  </div>
                )}

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800">
                  {evaluationResult.feedback}
                </p>

                {/* Strengths */}
                {evaluationResult.strengths?.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Điểm Mạnh Nổi Bật:</span>
                    </div>
                    <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1 pl-4 list-disc">
                      {evaluationResult.strengths.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Improvements */}
                {evaluationResult.improvements?.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Điểm Cần Bổ Sung & Khắc Phục:</span>
                    </div>
                    <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1 pl-4 list-disc">
                      {evaluationResult.improvements.map((imp, idx) => (
                        <li key={idx}>{imp}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Model Answer for Senior Reference */}
                {evaluationResult.model_answer && (
                  <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 space-y-2">
                    <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Gợi Ý Câu Trả Lời Chuẩn Mực Cấp Độ Senior:</span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-white/80 dark:bg-slate-900/80 p-3 rounded-xl border border-indigo-100 dark:border-indigo-900/60 font-mono">
                      {evaluationResult.model_answer}
                    </p>
                  </div>
                )}

                {/* Suggested Follow-up Question */}
                {evaluationResult.suggested_follow_up && (
                  <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 space-y-2">
                    <div className="text-[11px] font-bold text-[#0056D2] dark:text-blue-400 flex items-center gap-1.5">
                      <ChevronRight className="w-3.5 h-3.5" />
                      <span>Câu Hỏi Đào Sâu Tiếp Theo (Follow-up):</span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      "{evaluationResult.suggested_follow_up}"
                    </p>
                    <button
                      onClick={() => {
                        const newQ = {
                          id: Date.now(),
                          role: activeQuestion.role,
                          topic: 'Follow-up Challenge',
                          difficulty: activeQuestion.difficulty || difficulty,
                          question: evaluationResult.suggested_follow_up,
                        };
                        setQuestions((prev) => [newQ, ...prev]);
                        setCurrentQIndex(0);
                        setTranscript('');
                        setEvaluationResult(null);
                      }}
                      className="text-[11px] font-extrabold text-[#0056D2] dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Luyện tập ngay câu này</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {/* Nút Thử Lại nếu điểm chưa cao */}
                {evaluationResult.overall_score < 70 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTranscript('');
                      setEvaluationResult(null);
                    }}
                    className="w-full py-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Luyện tập lại câu này để cải thiện điểm số</span>
                  </button>
                )}

                {/* Nút chuyển tiếp sang Giai đoạn 3 (đã mở khóa sau khi hoàn thành Giai đoạn 2) */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleSelectStage(3)}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#0056D2] to-indigo-600 text-white text-xs font-black transition shadow-md flex items-center justify-center gap-2 cursor-pointer hover:opacity-95"
                  >
                    <span>
                      Tiếp Tục Sang Giai Đoạn 3: {isCodingTrack ? 'Live Coding Thực Hành' : 'Case Study Thực Tế'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-8 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-2 bg-slate-50/50 dark:bg-slate-900/50">
                <FileCheck className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Chưa có dữ liệu bài nộp
                </div>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  Bấm vào micro ở cột bên trái để nói hoặc nhập nội dung câu trả lời, sau đó nhấn "Nộp Bài Phỏng Vấn" để AI phân tích.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------------
          STAGE 3: LIVE CODING & TEST KỸ THUẬT (15 - 20 PHÚT)
          ------------------------------------------------------------------------- */}
      {activeStage === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
          {/* Left Column (7 cols): Coding IDE Console */}
          <div className="lg:col-span-7 space-y-5">
            <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  {isCodingTrack ? <Code className="w-3.5 h-3.5 text-purple-500" /> : <FileText className="w-3.5 h-3.5 text-purple-500" />}
                  Giai đoạn 3/4 • {isCodingTrack ? 'Live Coding Test' : 'Thực Hành Case Study Thực Tế'} ({difficulty})
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCodeContent(currentCodingChallenge.starterCode || '')}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                    title="Khôi phục khung mẫu"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isCodingTrack ? 'Mẫu Code' : 'Khung Dàn Ý'}</span>
                  </button>

                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(codeContent);
                      addToast({ type: 'info', title: 'Đã sao chép nội dung vào clipboard' });
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </button>
                </div>
              </div>

              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {currentCodingChallenge.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-3 rounded-2xl border border-slate-100 dark:border-slate-800">
                {currentCodingChallenge.description}
              </p>
            </div>

            {/* Code / Case Study Editor Box */}
            <div className="rounded-3xl border border-slate-800 bg-[#0d1117] overflow-hidden shadow-2xl space-y-0">
              <div className="px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  {isCodingTrack ? <Terminal className="w-4 h-4 text-sky-400" /> : <FileText className="w-4 h-4 text-amber-400" />}
                  <span className="font-mono font-bold text-slate-200">
                    {isCodingTrack
                      ? `solution.${currentCodingChallenge.lang === 'python' ? 'py' : 'js'}`
                      : 'case_study_solution.md'}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400">
                  {isCodingTrack
                    ? `Ngôn ngữ: ${(currentCodingChallenge.lang || 'python').toUpperCase()}`
                    : `Ngành: ${selectedTrack.industry || selectedTrack.role}`}
                </span>
              </div>

              <textarea
                rows={16}
                value={codeContent}
                onChange={(e) => setCodeContent(e.target.value)}
                spellCheck={!isCodingTrack}
                className={`w-full p-4 text-xs bg-[#0d1117] focus:outline-none leading-relaxed resize-y selection:bg-blue-600 selection:text-white ${isCodingTrack ? 'font-mono text-sky-300' : 'font-sans text-slate-100'
                  }`}
              />

              <div className="p-3 bg-slate-900/80 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-slate-400">
                  {isCodingTrack
                    ? 'Viết code giải pháp hoàn chỉnh và nhấn Chạy Thử Code'
                    : 'Trình bày phương án xử lý Case Study chi tiết rồi nhấn Nộp Bài & Chấm Điểm AI'}
                </span>

                <button
                  onClick={handleRunCodeReview}
                  disabled={codeRunning || !codeContent.trim()}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition shadow-md flex items-center gap-2 disabled:opacity-40 cursor-pointer"
                >
                  {codeRunning ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>{isCodingTrack ? 'AI Đang Phân Tích & Chấm Code...' : 'AI Đang Thẩm Định Case Study...'}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{isCodingTrack ? 'Chạy Thử Code & Chấm Điểm AI' : 'Nộp Bài Case Study & Chấm Điểm AI'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column (5 cols): AI Code Review & Complexity */}
          <div className="lg:col-span-5 space-y-5">
            {codeReviewError ? (
              <div className="p-6 rounded-3xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Không thể chạy kiểm thử Live Coding</span>
                </div>
                <p className="text-xs text-rose-600 dark:text-rose-300 leading-relaxed">{codeReviewError}</p>
                <button
                  onClick={handleRunCodeReview}
                  disabled={codeRunning || !codeContent.trim()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
                >
                  Chạy lại
                </button>
              </div>
            ) : codeReviewResult ? (
              <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <CheckSquare className={`w-4 h-4 ${codeReviewResult.passed !== false ? 'text-emerald-500' : 'text-rose-500'}`} />
                    <span>Kết Quả Đánh Giá Code Của Tech Lead AI</span>
                  </h3>
                  <span className={`text-base font-black font-mono ${codeReviewResult.passed !== false ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {codeReviewResult.score}/100
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-center text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <span className="text-[10px] text-slate-400 block">
                      {codeReviewResult.isCaseStudy ? 'Tư duy giải quyết' : 'Độ phức tạp Time'}
                    </span>
                    <strong className="text-sky-500 font-mono">{codeReviewResult.timeComplexity}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <span className="text-[10px] text-slate-400 block">
                      {codeReviewResult.isCaseStudy ? 'Tính thực tiễn' : 'Độ phức tạp Space'}
                    </span>
                    <strong className="text-purple-500 font-mono">{codeReviewResult.spaceComplexity}</strong>
                  </div>
                </div>

                <div className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between ${codeReviewResult.passed !== false
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                  }`}>
                  <span>{codeReviewResult.verdict}</span>
                  <span className="font-mono">{codeReviewResult.passedCases}</span>
                </div>

                {codeReviewResult.stdout && (
                  <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                    {codeReviewResult.stdout}
                  </pre>
                )}

                {codeReviewResult.stderr && (
                  <pre className="p-3 rounded-xl bg-rose-950/80 border border-rose-900 text-rose-200 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                    {codeReviewResult.stderr}
                  </pre>
                )}

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800">
                  {codeReviewResult.feedback}
                </p>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => handleSelectStage(4)}
                    className="w-full py-3 rounded-2xl bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-black transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Tiếp Tục Sang Giai Đoạn 4: Q&amp;A Hỏi Lại Doanh Nghiệp</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-8 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-3 bg-slate-50/50 dark:bg-slate-900/50">
                {isCodingTrack ? <Code className="w-8 h-8 text-slate-400 mx-auto" /> : <FileText className="w-8 h-8 text-slate-400 mx-auto" />}
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {isCodingTrack ? 'Khung chấm điểm Live Coding' : 'Khung thẩm định Case Study Thực Tế'}
                </div>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  {isCodingTrack
                    ? 'Hãy viết lời giải và nhấn "Chạy Thử Code & Chấm Điểm AI" để hoàn thành Giai đoạn 3 và mở khóa Giai đoạn 4.'
                    : 'Hãy trình bày phương án xử lý tình huống và nhấn "Nộp Bài Case Study & Chấm Điểm AI" để mở khóa Giai đoạn 4.'}
                </p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <Lock className="w-3 h-3" />
                  <span>Hoàn thành Giai đoạn 3 để mở khóa Giai đoạn 4</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------------
          STAGE 4: Q&A DOANH NGHIỆP - ỨNG VIÊN HỎI LẠI NHÀ TUYỂN DỤNG (5 - 10 PHÚT)
          ------------------------------------------------------------------------- */}
      {activeStage === 4 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
          {/* Left Column (7 cols): Recommended Smart Questions & Custom Input */}
          <div className="lg:col-span-7 space-y-5">
            <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-3">
              <span className="px-2.5 py-1 rounded-lg bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 w-fit">
                <MessageSquare className="w-3.5 h-3.5 text-teal-500" />
                Giai đoạn 4/4 • Bạn Hỏi Lại Doanh Nghiệp (Reverse Interview)
              </span>

              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Hãy Đặt Câu Hỏi Ngược Lại Cho Nhà Tuyển Dụng
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Tại các tập đoàn công nghệ lớn, 5-10 phút cuối cùng là cơ hội vàng để ứng viên thể hiện tư duy kiến trúc, sự quan tâm tới văn hóa engineering và văn hóa làm việc của team.
              </p>
            </div>

            {/* 4 Smart Preset Questions */}
            <div className="space-y-2.5">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>4 Câu Hỏi Gợi Ý Đạt Điểm Tuyệt Đối Trong Mắt Tech Lead:</span>
              </span>

              <div className="grid grid-cols-1 gap-2.5">
                {activeStage4Questions.map((q, qIdx) => (
                  <button
                    key={q.id || qIdx}
                    onClick={() => handleAskEmployer(q.question)}
                    disabled={isQALoading}
                    className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0056D2] dark:hover:border-blue-500 text-left transition space-y-1 group cursor-pointer shadow-xs"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#0056D2] transition">
                      <span>"{q.question}"</span>
                      <Send className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0056D2] shrink-0 ml-2" />
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 italic">
                      💡 {q.whyItWins}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Question Input */}
            <div className="p-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-3">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Hoặc tự nhập câu hỏi của riêng bạn gửi cho AI Lead Engineer:
              </label>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customQA}
                  onChange={(e) => setCustomQA(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAskEmployer(customQA)}
                  placeholder="Ví dụ: Công ty có kế hoạch áp dụng GenAI vào pipeline CI/CD trong năm tới không?..."
                  className="flex-1 px-4 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
                />
                <button
                  onClick={() => handleAskEmployer(customQA)}
                  disabled={isQALoading || !customQA.trim()}
                  className="px-4 py-2.5 rounded-xl bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Hỏi</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column (5 cols): AI Employer Answers Dialogue */}
          <div className="lg:col-span-5 space-y-5">
            <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#0056D2]" />
                  <span>Đối Thoại Q&A Cùng Tech Lead Doanh Nghiệp</span>
                </h3>
                {qaDialogueList.length > 0 && (
                  <span className="text-[10px] text-slate-400">
                    Đã hỏi: {qaDialogueList.length} câu
                  </span>
                )}
              </div>

              {isQALoading && (
                <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2">
                  <span className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  <span>Tech Lead đang suy nghĩ và phản hồi câu hỏi của bạn...</span>
                </div>
              )}

              {qaError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{qaError}</span>
                </div>
              )}

              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {qaDialogueList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                    <MessageSquare className="w-8 h-8 text-slate-400 mx-auto" />
                    <p>Hãy bấm vào 1 trong các câu hỏi gợi ý bên trái để nghe nhà tuyển dụng phản hồi trực tiếp!</p>
                  </div>
                ) : (
                  qaDialogueList.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-2 text-xs"
                    >
                      <div className="font-bold text-slate-900 dark:text-slate-100 flex items-start gap-1.5">
                        <CornerDownRight className="w-3.5 h-3.5 text-[#0056D2] shrink-0 mt-0.5" />
                        <span>Bạn hỏi: "{item.question}"</span>
                      </div>

                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900/90 border border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300 leading-relaxed text-[11px]">
                        <strong className="text-slate-900 dark:text-slate-100 block mb-1">
                          🧑‍💼 Tech Lead phản hồi:
                        </strong>
                        {item.answer}
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-emerald-600 dark:text-emerald-400 font-bold pt-1">
                        <span>Đánh giá câu hỏi: {item.rating}</span>
                        <span className="text-slate-400 font-normal">{item.timestamp}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          5. HISTORY MODAL: PAST INTERVIEWS
          ========================================================================= */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-[#0056D2]" />
                <span>Lịch Sử Các Lần Luyện Tập Phỏng Vấn</span>
              </h3>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                ✕ Đóng
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
              {history.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  Chưa có lịch sử phỏng vấn nào được ghi lại.
                </div>
              ) : (
                history.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 max-w-[70%]">
                      <div className="font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                        {item.topic || 'Câu hỏi kỹ thuật'}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {item.timestamp || 'Gần đây'} • Điểm kỹ thuật: {item.technical_score}/100
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-black text-emerald-500 font-mono">
                        {item.overall_score}/100
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {history.length > 0 && (
              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => {
                    localStorage.removeItem('nexalearn_mock_interview_history');
                    setHistory([]);
                  }}
                  className="text-xs text-rose-500 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa toàn bộ lịch sử</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
