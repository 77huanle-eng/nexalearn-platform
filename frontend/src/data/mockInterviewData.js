// NexaLearn Multi-Industry Mock Interview Data
// Chuẩn hóa khung năng lực quốc tế áp dụng cho MỌI ngành nghề (Công nghệ, Kinh tế, Tài chính, Y tế, Marketing, Nhân sự, v.v.)

export function getRoleLevelLabel(track, levelKey) {
  const role = (track?.role || '').toLowerCase();
  const ind = (track?.industry || '').toLowerCase();

  if (role.includes('nail') || role.includes('spa') || role.includes('làm đẹp') || role.includes('thẩm mỹ')) {
    if (levelKey === 'Junior') return { label: 'Thợ phụ (Mới vào nghề)', exp: '0–1 năm' };
    if (levelKey === 'Mid') return { label: 'Thợ chính (Lành nghề)', exp: '2–4 năm' };
    return { label: 'Quản lý tiệm (Master / Senior)', exp: '5+ năm' };
  }
  if (role.includes('y tế') || role.includes('điều dưỡng') || role.includes('chăm sóc sức khỏe')) {
    if (levelKey === 'Junior') return { label: 'Mới tốt nghiệp (Tập sự)', exp: '0–1 năm' };
    if (levelKey === 'Mid') return { label: 'Điều dưỡng / KTV chính', exp: '2–4 năm' };
    return { label: 'Điều dưỡng trưởng (Senior)', exp: '5+ năm' };
  }
  if (role.includes('sales') || role.includes('kinh doanh') || role.includes('bán hàng') || role.includes('b2b')) {
    if (levelKey === 'Junior') return { label: 'Nhân viên kinh doanh', exp: '1–2 năm' };
    if (levelKey === 'Mid') return { label: 'Chuyên viên tư vấn', exp: '2–4 năm' };
    return { label: 'Trưởng nhóm / Trưởng phòng', exp: '5+ năm' };
  }
  if (role.includes('khách sạn') || role.includes('nhà hàng') || role.includes('f&b') || role.includes('dịch vụ') || role.includes('tiếng anh')) {
    if (levelKey === 'Junior') return { label: 'Nhân viên mới (Entry)', exp: '0–1 năm' };
    if (levelKey === 'Mid') return { label: 'Trưởng ca (Supervisor)', exp: '2–3 năm' };
    return { label: 'Quản lý điều hành (Manager)', exp: '4+ năm' };
  }
  if (role.includes('kế toán') || role.includes('tài chính') || role.includes('kiểm toán')) {
    if (levelKey === 'Junior') return { label: 'Kế toán viên', exp: '1–2 năm' };
    if (levelKey === 'Mid') return { label: 'Kế toán tổng hợp', exp: '2–4 năm' };
    return { label: 'Kế toán trưởng / CFO', exp: '5+ năm' };
  }
  if (role.includes('marketing') || role.includes('truyền thông')) {
    if (levelKey === 'Junior') return { label: 'Nhân viên Marketing', exp: '1–2 năm' };
    if (levelKey === 'Mid') return { label: 'Chuyên viên (Specialist)', exp: '2–4 năm' };
    return { label: 'Trưởng nhóm / Lead', exp: '5+ năm' };
  }
  if (role.includes('nhân sự') || role.includes('hr')) {
    if (levelKey === 'Junior') return { label: 'Chuyên viên tuyển dụng', exp: '1–2 năm' };
    if (levelKey === 'Mid') return { label: 'HR Generalist / C&B', exp: '2–4 năm' };
    return { label: 'Trưởng phòng Nhân sự (HRM)', exp: '5+ năm' };
  }
  if (role.includes('thiết kế') || role.includes('ui/ux')) {
    if (levelKey === 'Junior') return { label: 'Junior Designer', exp: '1–2 năm' };
    if (levelKey === 'Mid') return { label: 'UI/UX Designer chính', exp: '2–4 năm' };
    return { label: 'Product Lead / Art Director', exp: '5+ năm' };
  }
  if (track?.isCoding) {
    if (levelKey === 'Junior') return { label: 'Mới đi làm (Junior)', exp: '1–2 năm' };
    if (levelKey === 'Mid') return { label: 'Có kinh nghiệm (Mid)', exp: '2–4 năm' };
    return { label: 'Chuyên gia / Lead (Senior)', exp: '5+ năm' };
  }
  // Generic fallback
  if (levelKey === 'Junior') return { label: 'Khởi điểm (Junior)', exp: '1–2 năm' };
  if (levelKey === 'Mid') return { label: 'Chuyên viên (Mid)', exp: '2–4 năm' };
  return { label: 'Cấp cao / Quản lý (Senior)', exp: '5+ năm' };
}

export const LEVEL_METADATA = [
  {
    key: 'Junior',
    itLabel: 'Junior',
    nonItLabel: 'Khởi điểm',
    title: 'Khởi điểm / Junior',
    experience: '1–2 năm',
    badge: '1–2 năm kinh nghiệm',
    description: 'Nắm vững kiến thức nền tảng, thực thi quy trình tiêu chuẩn dưới sự hướng dẫn.',
  },
  {
    key: 'Mid',
    itLabel: 'Mid-level',
    nonItLabel: 'Chuyên viên',
    title: 'Chuyên viên / Mid-level',
    experience: '2–4 năm',
    badge: '2–4 năm kinh nghiệm',
    description: 'Thực chiến độc lập, giải quyết các bài toán phức tạp và phối hợp liên phòng ban.',
  },
  {
    key: 'Senior',
    itLabel: 'Senior / Lead',
    nonItLabel: 'Cấp cao / Quản lý',
    title: 'Cấp cao / Senior / Quản lý',
    experience: '5+ năm',
    badge: '5+ năm kinh nghiệm',
    description: 'Tư duy chiến lược, quản trị rủi ro & chi phí, ra quyết định trọng yếu và dẫn dắt đội ngũ.',
  },
];

// GIAI ĐOẠN 1: CÂU HỎI MỞ ĐẦU & CV CHO 12 NGÀNH NGHỀ ĐA DẠNG
export const STAGE1_WARMUP_QUESTIONS = {
  // IT TRACKS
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
        'Chiến lược di chuyển (Migration Strategy): Zero-downtime, Blue/Green deployment, Saga Pattern.',
      ],
    },
  },

  'Cybersecurity & Post-Quantum': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu về bản thân, các công cụ bảo mật / chứng chỉ an toàn thông tin bạn đang sở hữu (Security+, CEH) và quy trình bạn quét lỗ hổng ứng dụng (SAST/DAST) trong dự án học tập/thực tế.',
      tips: [
        'Giới thiệu nền tảng mạng máy tính, hệ điều hành Linux và đam mê với InfoSec.',
        'Công cụ sử dụng: Wireshark, Burp Suite, Nmap, OWASP ZAP.',
        'Hiểu biết cơ bản về OWASP Top 10: XSS, SQLi, CSRF, Broken Access Control.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về một tình huống bạn phát hiện hoặc xử lý sự cố an ninh mạng (Incident Response) thực tế, và cách bạn triển khai mô hình Zero Trust hoặc phòng thủ nhiều lớp (Defense-in-Depth).',
      tips: [
        'Mô tả chuỗi tấn công (Kill Chain): Phishing, Lateral Movement, hay Data Exfiltration.',
        'Quy trình ứng phó: Cô lập máy chủ (Containment), Khắc phục (Eradication) và Khôi phục (Recovery).',
        'Biện pháp dài hạn: Triển khai SIEM, MFA bắt buộc, Network Segmentation.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Với vai trò Chuyên gia Bảo mật Cấp cao, hãy chia sẻ về tầm nhìn của bạn trong việc xây dựng hệ thống an ninh có khả năng kháng điện toán lượng tử (Post-Quantum Cryptography) và chiến lược quản trị rủi ro bảo mật (Cyber Risk Governance) cho doanh nghiệp lớn.',
      tips: [
        'Đánh giá rủi ro thuật toán Shor đối với hệ thống mã hóa công khai hiện tại (RSA/ECC).',
        'Lộ trình chuẩn bị cho NIST Post-Quantum Standards: ML-KEM, Dilithium, Hybrid Cryptography.',
        'Quản trị tuân thủ: ISO 27001, SOC 2, GDPR và xây dựng văn hóa DevSecOps toàn diện.',
      ],
    },
  },

  'Frontend Architect & WebXR': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu về bản thân, các framework frontend bạn tự tin nhất (React, Vue, Tailwind CSS) và một giao diện web đáp ứng (Responsive Web) bạn tự hào nhất.',
      tips: [
        'Giới thiệu bản thân và lý do yêu thích việc phát triển giao diện người dùng.',
        'Kỹ năng CSS: Flexbox, CSS Grid, Responsive breakpoints, Dark mode.',
        'Kỹ năng JS/React: Component lifecycle, Hooks cơ bản (useState, useEffect), DOM events.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về cách bạn tối ưu hóa hiệu năng Frontend (Web Vitals: LCP, FID/INP, CLS) trong một dự án có quy mô phức tạp và giải pháp quản lý State toàn cục hiệu quả.',
      tips: [
        'Phương pháp tối ưu: Code-splitting, Dynamic Import, Lazy loading hình ảnh, Tree-shaking bundle.',
        'Kỹ thuật phân tích: Lighthouse, Chrome DevTools Performance Profiler, Bundle Analyzer.',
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

  // NON-IT TRACKS (KINH TẾ, MARKETING, Y TẾ, NHÂN SỰ, NGOẠI NGỮ...)
  'Chuyên viên Tài chính & Phân tích Đầu tư': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu ngắn gọn về nền tảng học vấn tài chính của bạn, mức độ thành thạo Excel / Financial Modeling và cách bạn đọc hiểu 3 báo cáo tài chính cốt lõi của một doanh nghiệp.',
      tips: [
        'Nêu rõ nền tảng: Chuyên ngành Tài chính – Ngân hàng, các chứng chỉ đang theo đuổi (CFA, FRM).',
        'Kỹ năng phân tích: Mối liên hệ giữa Bảng cân đối kế toán, Báo cáo kết quả kinh doanh (P&L) và Báo cáo lưu chuyển tiền tệ.',
        'Chỉ số cơ bản: P/E, P/B, ROE, ROA, Current Ratio, D/E.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về một mô hình định giá doanh nghiệp (DCF, Multiples so sánh) bạn từng trực tiếp xây dựng, các giả định chính về WACC/Tăng trưởng doanh thu và bài học thực tế từ việc thẩm định dự án.',
      tips: [
        'Phương pháp định giá: DCF (Discounted Cash Flow) với dòng tiền tự do FCFF/FCFE.',
        'Tính toán WACC: Chi phí vốn chủ sở hữu (CAPM, Beta) và chi phí nợ vay sau thuế.',
        'Phân tích kịch bản & độ nhạy: Stress test khi lãi suất và chi phí đầu vào biến động.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Với vai trò Chuyên gia Tài chính Cấp cao / Giám đốc Đầu tư, hãy chia sẻ về chiến lược phân bổ danh mục đầu tư, kế hoạch tái cấu trúc cấu trúc vốn (Capital Structure) hoặc kinh nghiệm thẩm định thương vụ M&A lớn mà bạn từng chủ trì.',
      tips: [
        'Chiến lược tổng thể: Cân đối giữa đòn bẩy tài chính và thanh khoản an toàn trong chu kỳ suy thoái kinh tế.',
        'Quản trị rủi ro vĩ mô: Phòng ngừa rủi ro tỷ giá và lãi suất qua các công cụ phái sinh (Hedging).',
        'Thương vụ M&A: Quy trình Due Diligence (pháp lý, tài chính, thuế) và kế hoạch tạo giá trị cộng hưởng (Synergy).',
      ],
    },
  },

  'Kế toán – Kiểm toán Doanh nghiệp': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu về bản thân, kinh nghiệm hạch toán kế toán thực tế, mức độ thành thạo các phần mềm (MISA, FAST, SAP) và cách bạn đối chiếu sổ quỹ với sao kê ngân hàng.',
      tips: [
        'Nền tảng chuyên môn: Nắm chắc hệ thống tài khoản theo Thông tư 200 hoặc Thông tư 133.',
        'Quy trình thực hiện: Đối chiếu sổ cái, phân loại hóa đơn chứng từ hợp lý - hợp lệ - hợp pháp.',
        'Thao tác phần mềm: Nhập liệu chứng từ thu/chi, mua hàng, bán hàng và kết chuyển cuối kỳ.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về kinh nghiệm lập Báo cáo tài chính cuối năm, xử lý chênh lệch giữa lợi nhuận kế toán và thu nhập chịu thuế TNDN (Thuế hoãn lại), và cách bạn chuẩn bị hồ sơ quyết toán thuế.',
      tips: [
        'Xử lý chi phí: Phân loại chi phí không được trừ theo quy định Luật Thuế TNDN (Luật số 14).',
        'Chuẩn mực kế toán: Áp dụng VAS và định hướng tiệm cận IFRS đối với các khoản dự phòng tổn thất.',
        'Kinh nghiệm thực chiến: Trực tiếp làm việc với cơ quan thanh tra thuế và giải trình số liệu kế toán.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Với vai trò Kế toán trưởng / Trưởng ban Kiểm soát, hãy chia sẻ về kinh nghiệm thiết lập hệ thống kiểm soát nội bộ (Internal Control), phòng ngừa rủi ro thất thoát gian lận và chiến lược hoạch định thuế (Tax Planning) hợp pháp cho doanh nghiệp.',
      tips: [
        'Khung kiểm soát nội bộ: Áp dụng mô hình COSO để phân tách trách nhiệm và kiểm soát phê duyệt.',
        'Chuyển đổi hệ thống: Kinh nghiệm triển khai ERP và chuyển đổi sang chuẩn mực BCTC quốc tế IFRS.',
        'Hoạch định thuế: Tối ưu ưu đãi thuế địa phương, ngành nghề đầu tư và quản trị rủi ro chuyển giá (Transfer Pricing).',
      ],
    },
  },

  'Digital Marketing & Growth Strategy': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu về bản thân, các kênh marketing số bạn từng triển khai (Facebook Ads, Google Search, TikTok, SEO) và một chiến dịch có chỉ số ROI/ROAS tốt nhất bạn từng thực hiện.',
      tips: [
        'Nêu rõ các chỉ số đo lường bạn thành thạo: CTR, CPC, CPM, CPA, ROAS, Conversion Rate.',
        'Năng lực sáng tạo nội dung: Viết copy, kịch bản video ngắn, phối hợp với Designer.',
        'Thực hành công cụ: Meta Business Suite, Google Ads Manager, Google Analytics 4 (GA4).',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về cách bạn xây dựng Phễu Marketing toàn diện (Full Funnel: TOFU - MOFU - BOFU), phương pháp tối ưu hóa tỷ lệ chuyển đổi (CRO) và cách bạn thực hiện A/B Testing để giảm giá thành chuyển đổi (CPA).',
      tips: [
        'Chiến lược phễu: Thu hút nhận biết (Awareness) -> Tương tác cân nhắc (Consideration) -> Mua hàng (Purchase).',
        'Kỹ thuật A/B Test: Thử nghiệm Landing Page (Headline, CTA, Form fields), thử nghiệm Creative Ads.',
        'Mô hình phân bổ (Attribution Modeling): Phân bổ đa điểm chạm (Multi-touch) để đánh giá chính xác giá trị kênh.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Với vai trò Giám đốc Marketing (CMO) / Head of Growth, hãy chia sẻ về chiến lược thâm nhập thị trường (Go-To-Market) cho sản phẩm mới, cách phân bổ ngân sách marketing đa kênh tiền tỷ và tối ưu hóa tỷ lệ LTV / CAC bền vững.',
      tips: [
        'Tầm nhìn chiến lược: Cân đối giữa Performance Marketing ngắn hạn và Brand Building dài hạn.',
        'Chỉ số tài chính marketing: LTV (Customer Lifetime Value) gấp tối thiểu 3 lần CAC (Customer Acquisition Cost).',
        'Dẫn dắt đội ngũ: Xây dựng văn hóa Data-driven, gắn kết mục tiêu Marketing với KPI Doanh thu của phòng Sales.',
      ],
    },
  },

  'Business Development & Sales B2B': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu về bản thân, kỹ năng tìm kiếm khách hàng doanh nghiệp tiềm năng (Lead Gen), cách bạn tiếp cận cuộc gọi đầu tiên (Cold Call) và phân loại khách hàng theo mô hình BANT.',
      tips: [
        'Khung BANT: Xác định Budget (Ngân sách), Authority (Người quyết định), Need (Nhu cầu), Timeline (Thời gian).',
        'Giao tiếp tự tin: Kịch bản mở lời 30 giây đầu tiên, tạo thiện cảm và khơi gợi nỗi đau của khách hàng.',
        'Sử dụng công cụ: Khai thác LinkedIn Sales Navigator, cập nhật CRM (HubSpot, Salesforce).',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về một thương vụ B2B phức tạp nhất bạn từng chốt thành công, kỹ năng xử lý từ chối về giá/thời hạn hợp đồng và cách bạn quản lý phễu bán hàng (Sales Pipeline) để luôn đạt chỉ số doanh số.',
      tips: [
        'Kỹ năng đàm phán: Tìm kiếm giải pháp Win-Win, tập trung vào ROI và giá trị mang lại thay vì chỉ giảm giá.',
        'Xử lý từ chối: Lắng nghe, đồng cảm, cô lập vấn đề cốt lõi và đưa ra bằng chứng thành công (Case Study thực tế).',
        'Quản lý chu kỳ bán hàng dài: Xây dựng mối quan hệ đa tầng với cả phòng Mua hàng, Kỹ thuật và Ban Giám đốc.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Với vai trò Giám đốc Kinh doanh (Sales Director) / Head of BD, hãy chia sẻ về chiến lược phát triển tài khoản chiến lược (Key Account Management), xây dựng quan hệ cấp C-level và cách bạn thiết lập cơ chế hoa hồng/KPI thúc đẩy đội ngũ.',
      tips: [
        'Chiến lược thị trường: Định vị phân khúc khách hàng mục tiêu Enterprise, chiến lược mở rộng thị trường mới.',
        'Ký kết đối tác chiến lược: Hợp tác liên minh (Strategic Alliance), phân phối độc quyền, hợp đồng khung dài hạn.',
        'Lãnh đạo đội ngũ: Huấn luyện kỹ năng chốt sale cho Account Executives, xây dựng văn hóa kỷ luật và máu lửa.',
      ],
    },
  },

  'UI/UX & Product Designer': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu về bản thân, phong cách thiết kế UI/UX của bạn, mức độ thành thạo Figma (Auto-layout, Components, Variants) và một sản phẩm bạn từng thiết kế khiến người dùng hài lòng.',
      tips: [
        'Quy trình Design Thinking: Nghiên cứu người dùng, Wireframing, Hi-fi UI, Prototyping và Kiểm thử.',
        'Nguyên tắc thiết kế: Visual Hierarchy, Typography, Spacing 8pt grid, Độ tương phản màu theo chuẩn WCAG.',
        'Tư duy sản phẩm: Giải thích lý do tại sao bạn đưa ra quyết định thiết kế đó, không chỉ là làm cho đẹp.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về cách bạn xây dựng hoặc mở rộng một Design System nhất quán, quy trình tổ chức Usability Testing thực tế và cách bạn đo lường hiệu quả trải nghiệm người dùng (SUS, Task Success Rate).',
      tips: [
        'Xây dựng Design System: Design Tokens, quy chuẩn component tái sử dụng, đồng bộ với đội ngũ Lập trình viên.',
        'Nghiên cứu định lượng & định tính: User Interview, Heatmap phân tích hành vi, đo lường điểm SUS (System Usability Scale).',
        'Cân bằng yêu cầu: Hòa hợp giữa trải nghiệm người dùng mượt mà và các mục tiêu chuyển đổi của đội ngũ Kinh doanh.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Với vai trò Lead Product Designer / Head of Design, hãy chia sẻ về tầm nhìn thiết kế sản phẩm (Product Design Strategy), cách bạn gắn kết thiết kế với chỉ số tăng trưởng kinh doanh và dẫn dắt đội ngũ Designer đa năng.',
      tips: [
        'Chiến lược sản phẩm: Cân bằng bộ ba Viability (Kinh doanh) - Feasibility (Công nghệ) - Desirability (Người dùng).',
        'Đo lường tác động kinh doanh: Thiết kế tác động trực tiếp thế nào tới Retention rate, Churn rate, LTV.',
        'Văn hóa thiết kế: Xây dựng tư duy Design-driven trong tổ chức, mentoring và chuẩn hóa quy trình làm việc với Product & Dev.',
      ],
    },
  },

  'Quản trị Nhân sự (HR & Talent Acquisition)': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu về bản thân, các kỹ năng nhân sự cốt lõi bạn thành thạo (Sourcing ứng viên, sàng lọc CV, tổ chức phỏng vấn) và sự hiểu biết của bạn về Bộ luật Lao động cơ bản.',
      tips: [
        'Kỹ năng tuyển dụng: Khai thác kênh tuyển dụng (LinkedIn, VietnamWorks, TopCV, mạng xã hội).',
        'Giao tiếp ứng viên: Tạo ấn tượng chuyên nghiệp, giải đáp thắc mắc và quy trình Onboarding chu đáo.',
        'Hiểu biết pháp lý: Quy định về thời gian thử việc, hợp đồng lao động và chế độ bảo hiểm xã hội bắt buộc.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về kinh nghiệm xây dựng khung năng lực nhân sự, thiết kế thang bảng lương theo phương pháp 3P (Position - Person - Performance), và cách bạn giải quyết mâu thuẫn tranh chấp lao động nội bộ.',
      tips: [
        'Thang bảng lương 3P: Trả lương theo Vị trí (P1), Năng lực cá nhân (P2) và Kết quả công việc (P3).',
        'Đo lường hiệu suất: Triển khai hệ thống OKRs/KPIs minh bạch, tổ chức kỳ đánh giá định kỳ công tâm.',
        'Xử lý quan hệ lao động: Hòa giải mâu thuẫn trên tinh thần tôn trọng, thượng tôn pháp luật và bảo vệ uy tín công ty.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Với vai trò Giám đốc Nhân sự (CHRO) / HRBP Cấp cao, hãy chia sẻ về chiến lược nhân tài (Talent Strategy) gắn với chiến lược mở rộng kinh doanh, văn hóa giữ chân nhân sự cốt cán và kế hoạch quy hoạch kế thừa (Succession Planning).',
      tips: [
        'Chiến lược Nhân sự đối tác (HRBP): Đồng hành cùng CEO và các Giám đốc khối để dự báo nhu cầu nhân lực dài hạn.',
        'Giữ chân nhân tài (Retention): Xây dựng Employee Value Proposition (EVP), môi trường phát triển sự nghiệp và đãi ngộ toàn diện.',
        'Quy hoạch kế thừa: Đào tạo đội ngũ lãnh đạo kế cận, quản trị rủi ro biến động nhân sự then chốt.',
      ],
    },
  },

  'Tiếng Anh Giao Tiếp Công Sở & Dịch vụ': {
    Junior: {
      question: 'Hello and welcome! Please introduce yourself in professional English, summarize your communication experience, and describe how you handle daily international business emails and meeting schedules.',
      tips: [
        'Professional introduction: Clear pronunciation, fluent grammar, stating educational background and career goals.',
        'Business email etiquette: Formal greetings, concise purpose, clear calls to action, and professional sign-offs.',
        'Customer service mindset: Demonstrating helpfulness, politeness, and active listening skills in English.',
      ],
    },
    Mid: {
      question: 'Welcome! Please share a real-world experience where you conducted a client presentation (Pitching) or negotiated an agreement in English with foreign partners, and how you overcame language or cultural barriers.',
      tips: [
        'Effective presentation skills: Structuring ideas logically (Introduction, Problem, Solution, Benefits, Q&A).',
        'Cross-cultural awareness: Adapting communication tone to Western, European, or Asian business cultures.',
        'Handling difficult questions: Confidently clarifying misunderstandings and offering constructive counter-proposals.',
      ],
    },
    Senior: {
      question: 'Good day! As a Senior International Relations Specialist or Bilingual Executive, please explain your approach to negotiating high-stakes cross-border contracts in English, mitigating force majeure risks, and maintaining long-term diplomatic partnerships.',
      tips: [
        'Executive vocabulary: Mastering terms related to Incoterms, liability, intellectual property, arbitration clauses.',
        'Strategic diplomacy: Balancing assertiveness and tactfulness to achieve mutual commercial interests.',
        'Leadership communication: Representing corporate values on international stages and board meetings.',
      ],
    },
  },

  'Chuyên viên Y tế & Chăm sóc Sức khỏe': {
    Junior: {
      question: 'Chào bạn! Hãy giới thiệu về bản thân, nền tảng đào tạo y khoa của bạn, quy trình tiếp đón và phân loại bệnh nhân (Triage), cũng như nguyên tắc kiểm soát nhiễm khuẩn trong môi trường bệnh viện/phòng khám.',
      tips: [
        'Nền tảng y khoa: Bằng cấp chuyên môn (Bác sĩ, Điều dưỡng, Dược sĩ), tinh thần y đức và lòng trắc ẩn.',
        'Quy trình sàng lọc Triage: Đánh giá nhanh dấu hiệu sinh tồn, nhận diện trường hợp cấp cứu khẩn cấp.',
        'Giao tiếp người bệnh: Thái độ ân cần, lắng nghe nỗi đau của bệnh nhân và tuân thủ quy tắc bảo mật hồ sơ bệnh án.',
      ],
    },
    Mid: {
      question: 'Chào bạn! Hãy chia sẻ về một ca lâm sàng hoặc tình huống y tế khẩn cấp phức tạp mà bạn từng trực tiếp xử trí, cách bạn phối hợp liên chuyên khoa và giải thích phác đồ điều trị cho thân nhân người bệnh.',
      tips: [
        'Xử trí cấp cứu: Tuân thủ phác đồ chuẩn của Bộ Y tế (nhận diện sốc phản vệ, ngừng tuần hoàn, suy hô hấp).',
        'Phối hợp liên chuyên khoa: Trao đổi hội chẩn súc tích theo phương pháp SBAR (Situation, Background, Assessment, Recommendation).',
        'Kỹ năng giải thích: Truyền đạt thông tin chuyên môn bằng ngôn ngữ dễ hiểu, đồng cảm, giải tỏa lo âu cho thân nhân.',
      ],
    },
    Senior: {
      question: 'Chào bạn! Với vai trò Bác sĩ Chuyên khoa Cấp cao / Trưởng khoa / Quản lý Y tế, hãy chia sẻ về chiến lược quản trị rủi ro y khoa, nâng cao chất lượng bệnh viện theo tiêu chuẩn (JCI / 83 Tiêu chí Bộ Y tế) và kinh nghiệm xử lý sự cố y khoa nghiêm trọng.',
      tips: [
        'An toàn người bệnh: Giảm thiểu sai sót dùng thuốc, nhiễm khuẩn bệnh viện và sự cố phẫu thuật.',
        'Xử lý khủng hoảng y tế: Quy trình giải quyết khiếu nại, minh bạch thông tin và giữ vững đạo đức nghề nghiệp.',
        'Nghiên cứu & Đào tạo: Hướng dẫn thế hệ bác sĩ/điều dưỡng trẻ, cập nhật y học chứng cứ (Evidence-based Medicine).',
      ],
    },
  },
};

// GIAI ĐOẠN 2: BỘ CÂU HỎI KỸ THUẬT & CHUYÊN MÔN CHUYÊN SÂU 3 CẤP ĐỘ (36 CÂU HỎI TOÀN DIỆN CHO 12 VỊ TRÍ)
export const INITIAL_QUESTIONS = [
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

  // 5. Chuyên viên Tài chính & Phân tích Đầu tư
  {
    id: 13,
    role: 'Chuyên viên Tài chính & Phân tích Đầu tư',
    topic: 'Phân tích Báo cáo Tài chính & Chỉ số Thanh khoản',
    difficulty: 'Junior',
    question:
      'Hãy phân tích ý nghĩa của hệ số thanh toán hiện hành (Current Ratio) và hệ số thanh toán nhanh (Quick Ratio). Khi nào một doanh nghiệp có Current Ratio > 2.0 nhưng vẫn đối mặt với nguy cơ mất khả năng thanh toán?',
    key_points_expected: [
      'Phân biệt công thức: Quick Ratio loại trừ Hàng tồn kho do tính thanh khoản kém hơn tiền và tương đương tiền',
      'Current Ratio cao nhưng phần lớn tài sản ngắn hạn nằm ở hàng tồn kho ứ đọng hoặc nợ phải thu khó đòi',
      'Chu kỳ chuyển đổi tiền mặt (Cash Conversion Cycle) kéo dài dẫn đến cạn kiệt thanh khoản tiền mặt thực tế',
    ],
  },
  {
    id: 14,
    role: 'Chuyên viên Tài chính & Phân tích Đầu tư',
    topic: 'Mô hình Chiết khấu Dòng tiền (DCF) & Định giá',
    difficulty: 'Mid',
    question:
      'Khi xây dựng mô hình DCF (Discounted Cash Flow), làm thế nào để xác định chính xác Dòng tiền tự do của doanh nghiệp (FCFF) và Chi phí vốn bình quân gia quyền (WACC)? Những giả định nào ảnh hưởng lớn nhất đến giá trị định giá?',
    key_points_expected: [
      'Công thức FCFF = EBIT*(1-T) + Khấu hao - Capex - Thay đổi Vốn lưu động ròng (NWC)',
      'WACC kết hợp chi phí vốn chủ sở hữu (mô hình CAPM: Rf + Beta*(Rm-Rf)) và chi phí nợ vay sau thuế',
      'Giả định nhạy cảm nhất là Tốc độ tăng trưởng dài hạn (Terminal Growth Rate g) và tỷ suất chiết khấu WACC',
    ],
  },
  {
    id: 15,
    role: 'Chuyên viên Tài chính & Phân tích Đầu tư',
    topic: 'M&A, Cấu trúc Vốn & Quản trị Rủi ro Danh mục',
    difficulty: 'Senior',
    question:
      'Trong một thương vụ mua bán sáp nhập (M&A) trị giá 100 triệu USD, bạn sẽ áp dụng khung Due Diligence tài chính như thế nào để phát hiện các khoản nợ tiềm tàng ngoài bảng cân đối kế toán, và cách định lượng giá trị cộng hưởng (Synergy)?',
    key_points_expected: [
      'Rà soát các nghĩa vụ ngoài bảng cân đối: Bảo lãnh tài chính bên thứ ba, hợp đồng thuê hoạt động và kiện tụng tiềm ẩn',
      'Phân loại Synergy thành Cost Synergy (cắt giảm chi phí vận hành trùng lặp) và Revenue Synergy (bán chéo tệp khách hàng)',
      'Xây dựng cấu trúc tài trợ thương vụ (Debt vs Equity) đảm bảo tỷ lệ đòn bẩy D/E sau sáp nhập ở mức an toàn',
    ],
  },

  // 6. Kế toán – Kiểm toán Doanh nghiệp
  {
    id: 16,
    role: 'Kế toán – Kiểm toán Doanh nghiệp',
    topic: 'Nguyên tắc Hạch toán Kế toán & Phân bổ Chi phí',
    difficulty: 'Junior',
    question:
      'Hãy giải thích nguyên tắc dồn tích (Accrual Basis) trong kế toán doanh nghiệp. Sự khác biệt giữa Chi phí trả trước (TK 242) và Chi phí phải trả (TK 335) là gì? Nêu ví dụ minh họa cụ thể.',
    key_points_expected: [
      'Nguyên tắc dồn tích ghi nhận nghiệp vụ tại thời điểm phát sinh giao dịch, không phụ thuộc vào dòng tiền thực thu/chi',
      'TK 242 là chi phí thực tế đã chi tiền nhưng liên quan đến nhiều kỳ kế toán (như tiền thuê văn phòng đóng trước 1 năm)',
      'TK 335 là chi phí thực tế đã phát sinh phục vụ sản xuất kinh doanh nhưng chưa có hóa đơn hoặc chưa đến hạn thanh toán',
    ],
  },
  {
    id: 17,
    role: 'Kế toán – Kiểm toán Doanh nghiệp',
    topic: 'Thuế Thu nhập Doanh nghiệp & Thuế Hoãn lại',
    difficulty: 'Mid',
    question:
      'Sự khác biệt giữa Lợi nhuận kế toán trước thuế và Thu nhập chịu thuế TNDN phát sinh từ đâu? Hãy giải thích bản chất của Tài sản thuế TNDN hoãn lại (TK 243) và Thuế TNDN hoãn lại phải trả (TK 347).',
    key_points_expected: [
      'Chênh lệch vĩnh viễn (các khoản chi phí không có hóa đơn chứng từ hợp lệ bị loại trừ theo Luật Thuế TNDN)',
      'Chênh lệch tạm thời được khấu trừ tạo ra Tài sản thuế hoãn lại (TK 243) như trích lập dự phòng giảm giá hàng tồn kho',
      'Chênh lệch tạm thời chịu thuế tạo ra Thuế hoãn lại phải trả (TK 347) như chênh lệch khấu hao nhanh theo thuế so với kế toán',
    ],
  },
  {
    id: 18,
    role: 'Kế toán – Kiểm toán Doanh nghiệp',
    topic: 'Hệ thống Kiểm soát Nội bộ & Chuyển đổi BCTC sang IFRS',
    difficulty: 'Senior',
    question:
      'Khi thiết lập hệ thống kiểm soát nội bộ theo khung COSO tại một doanh nghiệp phân phối nhiều chi nhánh, các chốt kiểm soát quan trọng nhất để ngăn ngừa thất thoát hàng tồn kho và gian lận mua sắm là gì? Khi chuyển đổi từ VAS sang IFRS, thách thức lớn nhất là gì?',
    key_points_expected: [
      'Nguyên tắc phân tách trách nhiệm (Segregation of Duties) giữa đề xuất, phê duyệt mua hàng, giao dịch và thủ kho',
      'Cơ chế đối soát 3 chiều (3-Way Matching: Hóa đơn điện tử - Đơn đặt hàng PO - Phiếu nhập kho GRN)',
      'Thách thức khi chuyển đổi IFRS: Xác định Giá trị hợp lý (Fair Value) khi thị trường thứ cấp tại Việt Nam còn hạn chế',
    ],
  },

  // 7. Digital Marketing & Growth Strategy
  {
    id: 19,
    role: 'Digital Marketing & Growth Strategy',
    topic: 'Chỉ số Hiệu quả Quảng cáo & Tối ưu Chiến dịch',
    difficulty: 'Junior',
    question:
      'Phân biệt các chỉ số CPC, CPM, CTR, CPA và ROAS. Nếu một chiến dịch Facebook Ads có CTR cao (4%) nhưng Conversion Rate lại rất thấp (dưới 0.5%), nguyên nhân cốt lõi thường nằm ở đâu và bạn xử lý thế nào?',
    key_points_expected: [
      'Phân biệt rõ ý nghĩa từng chỉ số đo lường chi phí hiển thị, nhấp chuột và tỷ suất sinh lời quảng cáo',
      'CTR cao chứng tỏ mẫu quảng cáo (Hình ảnh/Video/Tiêu đề) thu hút người dùng nhấp chuột rất tốt',
      'Conversion Rate thấp do nội dung Landing Page không khớp kỳ vọng quảng cáo, tải trang chậm hoặc nút mua hàng lỗi',
    ],
  },
  {
    id: 20,
    role: 'Digital Marketing & Growth Strategy',
    topic: 'Phễu Chuyển đổi Toàn diện & A/B Testing Landing Page',
    difficulty: 'Mid',
    question:
      'Hãy trình bày quy trình tối ưu hóa tỷ lệ chuyển đổi (CRO) cho phễu bán hàng. Khi thực hiện A/B Testing một trang đích (Landing Page), bạn chọn những biến số nào để thử nghiệm trước và làm sao để đảm bảo kết quả đạt độ tin cậy thống kê?',
    key_points_expected: [
      'Phân tích phễu chuyển đổi qua các điểm rò rỉ (Drop-off points) từ Traffic -> Lead -> MQL -> SQL -> Customer',
      'Thứ tự ưu tiên thử nghiệm: Tiêu đề chính (Value Proposition), Nút kêu gọi hành động (CTA), Độ dài Form đăng ký',
      'Đảm bảo độ tin cậy thống kê >= 95% (p-value < 0.05) với kích thước mẫu (Sample size) đủ lớn trước khi quyết định',
    ],
  },
  {
    id: 21,
    role: 'Digital Marketing & Growth Strategy',
    topic: 'Chiến lược Go-To-Market & Quản trị Ngân sách Tăng trưởng',
    difficulty: 'Senior',
    question:
      'Khi tung một sản phẩm mới vào thị trường cạnh tranh gay gắt, bạn sẽ xây dựng chiến lược Go-To-Market (GTM) như thế nào để cân đối giữa Performance Marketing ngắn hạn và Brand Building dài hạn? Làm sao để duy trì chỉ số LTV/CAC > 3x bền vững?',
    key_points_expected: [
      'Xác định chân dung khách hàng lý tưởng (ICP) và thông điệp định vị tạo sự khác biệt vượt trội',
      'Phân bổ ngân sách theo nguyên tắc 60/40 (60% cho xây dựng thương hiệu dài hạn, 40% cho chuyển đổi trực tiếp)',
      'Tối ưu LTV qua chiến lược Up-sell, Cross-sell và Retention, kết hợp Referral Program để giảm chi phí CAC hữu cơ',
    ],
  },

  // 8. Business Development & Sales B2B
  {
    id: 22,
    role: 'Business Development & Sales B2B',
    topic: 'Kỹ thuật Tiếp cận & Sàng lọc Khách hàng Doanh nghiệp',
    difficulty: 'Junior',
    question:
      'Hãy trình bày cách bạn áp dụng khung BANT (Budget, Authority, Need, Timeline) để phân loại khách hàng doanh nghiệp tiềm năng. Trong 30 giây đầu của cuộc gọi Cold Call, bạn làm gì để khách hàng không cúp máy?',
    key_points_expected: [
      'Khai thác 4 yếu tố BANT một cách tự nhiên thông qua các câu hỏi mở thăm dò nhu cầu thực tế',
      'Mở đầu bằng lý do liên hệ rõ ràng, nhắc đến nỗi đau cụ thể của ngành và giá trị giúp giải quyết bài toán của họ',
      'Mục tiêu của Cold Call là xin một cuộc hẹn trao đổi sâu (Discovery Call), không phải cố gắng bán hàng ngay lập tức',
    ],
  },
  {
    id: 23,
    role: 'Business Development & Sales B2B',
    topic: 'Đàm phán Hợp đồng B2B & Xử lý Từ chối Giá',
    difficulty: 'Mid',
    question:
      'Trong đàm phán hợp đồng cung cấp dịch vụ B2B, khi đối tác yêu cầu giảm giá 25% với lý do đối thủ cạnh tranh chào giá rẻ hơn, bạn sẽ áp dụng chiến lược đàm phán nào để bảo vệ biên lợi nhuận mà vẫn không làm mất khách hàng?',
    key_points_expected: [
      'Không vội vàng nhượng bộ về giá mà tập trung phân tích Tổng chi phí sở hữu (TCO) và ROI vượt trội',
      'Nếu buộc phải giảm giá, bắt buộc phải cắt giảm phạm vi công việc (Scope of Work) hoặc yêu cầu cam kết thời hạn hợp đồng dài hơn',
      'Đưa ra các giá trị gia tăng vô hình (đào tạo miễn phí, hỗ trợ kỹ thuật 24/7, SLA cao hơn) để chứng minh giá trị vượt trội',
    ],
  },
  {
    id: 24,
    role: 'Business Development & Sales B2B',
    topic: 'Quản trị Tài khoản Chiến lược (KAM) & Quan hệ C-Level',
    difficulty: 'Senior',
    question:
      'Khi tiếp cận và đàm phán với Ban Giám đốc cấp C-Level (CEO, CFO, CTO) của một tập đoàn lớn, ngôn ngữ và luận điểm kinh doanh của bạn cần thay đổi thế nào so với khi làm việc với Trưởng phòng mua hàng? Bạn xử lý ra sao khi có sự xung đột lợi ích giữa các bên liên quan nội bộ?',
    key_points_expected: [
      'Giao tiếp với C-Level bằng bài toán chiến lược: Tăng trưởng doanh thu, Tối ưu chi phí vận hành, Giảm thiểu rủi ro pháp lý',
      'Khảo sát bản đồ quyền lực nội bộ (Stakeholder Mapping) để tìm ra Champion (người ủng hộ) và giải tỏa lo ngại của Blocker',
      'Xây dựng giải pháp giải quyết đồng thời lợi ích cá nhân của các phòng ban liên quan (Kỹ thuật cần tính ổn định, Tài chính cần dòng tiền, Kinh doanh cần tốc độ)',
    ],
  },

  // 9. UI/UX & Product Designer
  {
    id: 25,
    role: 'UI/UX & Product Designer',
    topic: 'Nguyên tắc Thiết kế Giao diện & Trải nghiệm Người dùng',
    difficulty: 'Junior',
    question:
      'Sự khác biệt cốt lõi giữa UI và UX là gì? Hãy nêu 3 nguyên tắc phân cấp thị giác (Visual Hierarchy) quan trọng nhất trên một màn hình ứng dụng di động và cách áp dụng chuẩn tương phản màu sắc WCAG 2.1 AA.',
    key_points_expected: [
      'UX tập trung vào luồng trải nghiệm, giải quyết vấn đề và sự thuận tiện; UI tập trung vào thẩm mỹ, màu sắc, typography và tính nhất quán',
      '3 nguyên tắc Visual Hierarchy: Kích thước (Size/Scale), Độ tương phản (Contrast) và Khoảng cách trắng (Whitespace)',
      'Chuẩn WCAG 2.1 AA yêu cầu tỷ lệ tương phản tối thiểu 4.5:1 cho văn bản thông thường và 3:1 cho văn bản lớn',
    ],
  },
  {
    id: 26,
    role: 'UI/UX & Product Designer',
    topic: 'Xây dựng Design System & Quy trình Usability Testing',
    difficulty: 'Mid',
    question:
      'Khi xây dựng một Design System toàn diện cho cả Web và Mobile trên Figma, bạn tổ chức hệ thống Design Tokens và Components như thế nào? Làm sao để tổ chức một buổi kiểm thử độ khả dụng (Usability Testing) với người dùng thật nhằm phát hiện điểm nghẽn trải nghiệm?',
    key_points_expected: [
      'Cấu trúc Design Tokens 3 cấp: Global tokens (màu thô, font), Alias/Semantic tokens (màu primary, surface, text), Component tokens',
      'Lập kịch bản Usability Testing với các nhiệm vụ cụ thể (Task-based), quan sát hành vi thực tế và khuyến khích người dùng suy nghĩ thành tiếng (Think-aloud)',
      'Đo lường chỉ số định lượng: Tỷ lệ hoàn thành nhiệm vụ, Thời gian thực hiện và điểm đánh giá khả dụng (SUS Score)',
    ],
  },
  {
    id: 27,
    role: 'UI/UX & Product Designer',
    topic: 'Chiến lược Thiết kế Sản phẩm (Product Design Strategy)',
    difficulty: 'Senior',
    question:
      'Với vai trò Lead Product Designer, khi Giám đốc Sản phẩm (CPO) muốn đẩy mạnh doanh thu bằng việc thêm nhiều pop-up khuyến mãi gây gián đoạn trải nghiệm người dùng, bạn sẽ sử dụng dữ liệu và phương pháp thiết kế nào để cân bằng giữa mục tiêu kinh doanh và sự hài lòng dài hạn của khách hàng?',
    key_points_expected: [
      'Phân tích tác động hai mặt: Doanh thu ngắn hạn tăng nhưng tỷ lệ rời bỏ (Churn Rate) và chỉ số NPS sụt giảm nghiêm trọng',
      'Đề xuất giải pháp thiết kế thay thế không xâm lấn (Contextual In-app Messages, Native Notification, Micro-interactions đúng thời điểm)',
      'Thiết lập thử nghiệm A/B Testing đo lường cả chỉ số kinh doanh (Conversion) lẫn chỉ số sức khỏe sản phẩm (Session Duration, Unsubscribe Rate)',
    ],
  },

  // 10. Quản trị Nhân sự (HR & Talent Acquisition)
  {
    id: 28,
    role: 'Quản trị Nhân sự (HR & Talent Acquisition)',
    topic: 'Quy trình Sàng lọc CV & Pháp luật Lao động Cơ bản',
    difficulty: 'Junior',
    question:
      'Khi nhận được 100 CV cho một vị trí tuyển dụng, bạn áp dụng tiêu chí gì để chọn ra 10 ứng viên phù hợp nhất vào vòng phỏng vấn? Theo Bộ luật Lao động Việt Nam 2019, thời gian thử việc tối đa cho các vị trí lao động là bao lâu?',
    key_points_expected: [
      'Sàng lọc CV theo tiêu chí cốt lõi của JD: Bằng cấp/Kỹ năng chuyên môn, Kinh nghiệm dự án liên quan, Tính ổn định công việc',
      'Thời gian thử việc theo Bộ luật Lao động 2019: Tối đa 180 ngày với người quản lý doanh nghiệp; 60 ngày với trình độ cao đẳng trở lên; 30 ngày với trung cấp/công nhân kỹ thuật',
      'Quy tắc phản hồi thư cảm ơn và từ chối ứng viên lịch sự, xây dựng Employer Branding tích cực',
    ],
  },
  {
    id: 29,
    role: 'Quản trị Nhân sự (HR & Talent Acquisition)',
    topic: 'Khung Năng lực Nhân sự & Đánh giá Hiệu suất OKRs/KPIs',
    difficulty: 'Mid',
    question:
      'Làm thế nào để xây dựng một khung năng lực chuẩn (Competency Framework) cho một bộ phận trong doanh nghiệp? Khi triển khai hệ thống đánh giá OKRs/KPIs, làm sao để nhân viên không cảm thấy bị áp đặt và tránh hiện tượng gian lận số liệu cuối kỳ?',
    key_points_expected: [
      'Khung năng lực gồm 3 nhóm: Năng lực cốt lõi (Core), Năng lực chuyên môn (Functional) và Năng lực lãnh đạo (Leadership)',
      'Kết hợp OKRs từ trên xuống (Top-down) và từ dưới lên (Bottom-up), cho phép nhân viên tự đề xuất mục tiêu đóng góp',
      'Cơ chế Check-in định kỳ hàng tuần/tháng để tháo gỡ khó khăn, không để dồn đến cuối kỳ đánh giá mới xem xét',
    ],
  },
  {
    id: 30,
    role: 'Quản trị Nhân sự (HR & Talent Acquisition)',
    topic: 'Chiến lược Giữ chân Nhân tài & Xử lý Tinh giản Biên chế',
    difficulty: 'Senior',
    question:
      'Trong bối cảnh công ty tái cấu trúc và buộc phải cắt giảm 20% nhân sự, bạn sẽ lập kế hoạch thực hiện như thế nào để đảm bảo đúng quy định pháp luật lao động, giải quyết chế độ trợ cấp thỏa đáng và giữ vững tinh thần làm việc của 80% nhân sự ở lại?',
    key_points_expected: [
      'Xây dựng Phương án sử dụng lao động theo Điều 44 Bộ luật Lao động 2019, tham vấn ý kiến Công đoàn cơ sở và thông báo Sở LĐ-TB&XH trước 30 ngày',
      'Truyền thông nội bộ minh bạch, nhân văn; tổ chức các buổi gặp trực tiếp 1-1 hỗ trợ tư vấn nghề nghiệp (Outplacement Service)',
      'Có chính sách tri ân nhân viên ra đi, đồng thời kích hoạt chính sách giữ chân và tái cam kết với các nhân sự chủ chốt ở lại',
    ],
  },

  // 11. Tiếng Anh Giao Tiếp Công Sở & Dịch vụ
  {
    id: 31,
    role: 'Tiếng Anh Giao Tiếp Công Sở & Dịch vụ',
    topic: 'Business Correspondence & Customer Inquiry Handling',
    difficulty: 'Junior',
    question:
      'What are the golden rules of writing a formal business email in English? How would you politely decline an invitation from an international partner while keeping the door open for future collaboration?',
    key_points_expected: [
      'Structure: Clear subject line, professional salutation, concise message body, courteous call to action, formal sign-off',
      'Expressing sincere gratitude for the invitation first before explaining the schedule conflict politely',
      'Proposing an alternative date, virtual meeting option, or sending a qualified colleague to maintain goodwill',
    ],
  },
  {
    id: 32,
    role: 'Tiếng Anh Giao Tiếp Công Sở & Dịch vụ',
    topic: 'Business Pitching & Cross-Cultural Communication',
    difficulty: 'Mid',
    question:
      'When presenting a new service proposal in English to a multinational client committee, how do you handle tough objections regarding high pricing or implementation timelines? How do cultural differences influence your communication style?',
    key_points_expected: [
      'Applying the PAC principle: Pause, Acknowledge the concern empathetically, and Clarify the core hesitation',
      'Shifting focus from initial cost to long-term Return on Investment (ROI) and risk minimization',
      'Adapting communication styles (Direct vs Indirect cultures, High-context vs Low-context business etiquette)',
    ],
  },
  {
    id: 33,
    role: 'Tiếng Anh Giao Tiếp Công Sở & Dịch vụ',
    topic: 'International Contract Negotiation & Strategic Diplomacy',
    difficulty: 'Senior',
    question:
      'In a cross-border contract negotiation conducted entirely in English, how do you navigate negotiations surrounding Dispute Resolution, Governing Law, and Force Majeure clauses when neither party wants to concede home jurisdiction?',
    key_points_expected: [
      'Proposing a neutral international arbitration forum (such as SIAC in Singapore or ICC in Paris)',
      'Defining precise, objective parameters for Force Majeure events and mitigation obligations for both parties',
      'Utilizing diplomatic, constructive language to preserve mutual strategic trust while safeguarding corporate legal interests',
    ],
  },

  // 12. Chuyên viên Y tế & Chăm sóc Sức khỏe
  {
    id: 34,
    role: 'Chuyên viên Y tế & Chăm sóc Sức khỏe',
    topic: 'Quy trình Sàng lọc Lâm sàng & Giao tiếp Đồng cảm',
    difficulty: 'Junior',
    question:
      'Trình bày quy trình phân loại bệnh nhân khẩn cấp (Triage) tại khoa cấp cứu. Khi tiếp nhận một bệnh nhân hoặc thân nhân đang trong trạng thái hoảng loạn, bức xúc, bạn sẽ xử lý tình huống như thế nào theo nguyên tắc giao tiếp y khoa?',
    key_points_expected: [
      '5 cấp độ Triage (từ Hồi sinh tim phổi nguy kịch đến Không khẩn cấp) dựa trên dấu hiệu sinh tồn và tri giác',
      'Giữ bình tĩnh, lắng nghe tích cực, sử dụng ngôn ngữ cơ thể thấu cảm và ánh mắt đồng cảm',
      'Giải thích rõ ràng quy trình ưu tiên cấp cứu để người nhà hiểu rằng tính mạng bệnh nhân luôn được đặt lên hàng đầu',
    ],
  },
  {
    id: 35,
    role: 'Chuyên viên Y tế & Chăm sóc Sức khỏe',
    topic: 'Phác đồ Xử trí Cấp cứu & Hội chẩn Đa chuyên khoa',
    difficulty: 'Mid',
    question:
      'Hãy trình bày phác đồ xử trí khẩn cấp một ca sốc phản vệ độ 2 theo Thông tư 51/2017/TT-BYT. Khi cần hội chẩn liên chuyên khoa khẩn cấp cho một bệnh nhân có nhiều bệnh lý nền, bạn sử dụng phương pháp giao tiếp nào để truyền đạt thông tin chính xác nhất?',
    key_points_expected: [
      'Ngừng ngay tiếp xúc với dị nguyên, tiêm bắp khẩn cấp Adrenaline (Epinephrine) đúng liều lượng, đặt bệnh nhân nằm ngửa đầu thấp',
      'Khai thông đường thở, thở oxy, thiết lập đường truyền tĩnh mạch và theo dõi sát mạch, huyết áp, SpO2',
      'Áp dụng mô hình giao tiếp SBAR (Situation - Tình huống, Background - Bệnh sử, Assessment - Đánh giá, Recommendation - Đề xuất) để hội chẩn nhanh và chuẩn xác',
    ],
  },
  {
    id: 36,
    role: 'Chuyên viên Y tế & Chăm sóc Sức khỏe',
    topic: 'Quản trị Rủi ro An toàn Người bệnh & Xử lý Khủng hoảng Y tế',
    difficulty: 'Senior',
    question:
      'Với vai trò Lãnh đạo Y tế / Trưởng phòng Quản lý Chất lượng, làm thế nào để xây dựng văn hóa báo cáo sự cố y khoa tự nguyện (Không trừng phạt) trong bệnh viện? Khi không may xảy ra một sự cố y khoa nghiêm trọng gây tử vong, quy trình điều tra nguyên nhân gốc rễ (RCA) và xử lý khủng hoảng truyền thông của bạn là gì?',
    key_points_expected: [
      'Thiết lập hệ thống báo cáo sự cố ẩn danh, tập trung vào việc tìm lỗ hổng quy trình hệ thống thay vì quy trách nhiệm cá nhân (Just Culture)',
      'Phương pháp Phân tích Nguyên nhân Gốc rễ (Root Cause Analysis - 5 Whys, biểu đồ xương cá Ishikawa) để cải tiến quy trình phòng ngừa',
      'Xử lý khủng hoảng truyền thông: Thành lập ban điều tra độc lập, công khai minh bạch thông tin trên cơ sở khoa học y đức, động viên và hỗ trợ tối đa cho gia đình nạn nhân',
    ],
  },
];

// GIAI ĐOẠN 3: BỘ TÌNH HUỐNG CASE STUDY THỰC CHIẾN ĐA NGÀNH DÀNH CHO CÁC VỊ TRÍ NGOÀI IT
export const STAGE3_CASE_STUDIES = {
  'Chuyên viên Tài chính & Phân tích Đầu tư': {
    Junior: {
      title: 'Phân tích Đánh giá Sức Khỏe Tài Chính Doanh Nghiệp Bán Lẻ Mở Rộng Chuỗi',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Công ty CP Bán lẻ An Phú có doanh thu tăng trưởng 25% năm vừa qua nhưng lưu chuyển tiền thuần từ hoạt động kinh doanh (CFO) bị âm 18 tỷ VND do hàng tồn kho tăng vọt 60% và nợ phải thu tăng 45%. Là chuyên viên phân tích tài chính mới gia nhập, bạn hãy đánh giá rủi ro thanh khoản và đề xuất 3 giải pháp cải thiện dòng tiền trong 90 ngày.',
      starterCode: `BÁO CÁO PHÂN TÍCH TÀI CHÍNH & GIẢI PHÁP THANH KHOẢN (CẤP ĐỘ JUNIOR)
Doanh nghiệp: Công ty CP Bán lẻ An Phú

1. Phân tích nguyên nhân cốt lõi khiến Dòng tiền hoạt động kinh doanh (CFO) bị âm:
- Tác động của Hàng tồn kho tăng vọt 60%:
- Tác động của Nợ phải thu tăng 45%:
- Đánh giá Chu kỳ chuyển đổi tiền mặt (Cash Conversion Cycle - CCC):

2. Đánh giá rủi ro thanh khoản ngắn hạn:
- Khả năng chi trả nợ vay ngắn hạn ngân hàng:
- Nguy cơ đứt gãy vốn lưu động trong 3 tháng tới:

3. Đề xuất 3 giải pháp khẩn cấp trong 90 ngày:
- Giải pháp 1 (Giải phóng hàng tồn kho chậm luân chuyển):
- Giải pháp 2 (Siết chặt chính sách tín dụng thương mại & thu hồi công nợ):
- Giải pháp 3 (Đàm phán kéo dài thời hạn thanh toán với nhà cung cấp):

4. Chỉ số cam kết theo dõi hàng tuần:
- Mục tiêu Dòng tiền CFO:
- Tỷ lệ Thu hồi nợ quá hạn (DSO):`,
    },
    Mid: {
      title: 'Thẩm Định Hiệu Quả Tài Chính Dự Án Mở Rộng Nhà Máy Trị Giá 60 Tỷ VND',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Ban Giám đốc xem xét dự án xây dựng phân xưởng mới 60 tỷ VND (40% vốn tự có, 60% vay ngân hàng lãi suất 10%/năm). Thời gian vận hành 5 năm, dự báo dòng tiền ròng sau thuế hàng năm lần lượt là: Năm 1: 15 tỷ, Năm 2: 20 tỷ, Năm 3: 25 tỷ, Năm 4: 22 tỷ, Năm 5: 18 tỷ. Bạn hãy tính toán các chỉ số NPV, IRR, Payback Period và đưa ra khuyến nghị đầu tư.',
      starterCode: `BÁO CÁO THẨM ĐỊNH HIỆU QUẢ DỰ ÁN ĐẦU TƯ (CẤP ĐỘ MID-LEVEL)
Dự án: Mở rộng phân xưởng sản xuất tự động hóa

1. Xác định Chi phí vốn bình quân gia quyền (WACC):
- Tỷ trọng Vốn chủ sở hữu (Equity) và Chi phí vốn (Ke theo CAPM):
- Tỷ trọng Nợ vay (Debt) và Chi phí nợ sau thuế (Kd*(1-T)):
- Kết quả WACC tính toán làm suất chiết khấu:

2. Tính toán & Đánh giá các chỉ số tài chính dự án:
- Giá trị hiện tại ròng (NPV):
- Tỷ suất sinh lời nội bộ (IRR) so với WACC:
- Thời gian hoàn vốn có chiết khấu (Discounted Payback Period):

3. Phân tích độ nhạy (Sensitivity Analysis):
- Kịch bản bi quan: Doanh thu giảm 15%, chi phí nguyên vật liệu tăng 10%:
- Kịch bản lạc quan: Tỷ lệ lấp đầy công suất đạt 95%:

4. Kết luận & Khuyến nghị gửi Hội đồng Quản trị:
- Đề xuất: Phê duyệt / Tạm hoãn / Điều chỉnh quy mô:
- Biện pháp phòng ngừa rủi ro biến động lãi suất:`,
    },
    Senior: {
      title: 'Chiến Lược Tái Cấu Trúc Nợ & Đàm Phán Mua Lại Đối Thủ Cạnh Tranh Thị Phần',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Một tập đoàn công nghệ giáo dục niêm yết chuẩn bị thực hiện thương vụ thâu tóm 51% cổ phần đối thủ cạnh tranh trị giá 150 tỷ VND. Cơ cấu nợ hiện tại của bên mua đang có D/E = 1.8x. Hãy xây dựng phương án tài trợ thương vụ (Funding Structure), kịch bản phòng hộ rủi ro và chiến lược tạo giá trị cộng hưởng (Synergy) sau sáp nhập.',
      starterCode: `TỜ TRÌNH CHIẾN LƯỢC M&A & CẤU TRÚC VỐN TÀI TRỢ (CẤP ĐỘ SENIOR / GIÁM ĐỐC TÀI CHÍNH)

1. Đánh giá hiện trạng tài chính & Cấu trúc vốn trước thương vụ:
- Phân tích đòn bẩy tài chính hiện tại (D/E = 1.8x, ICR - Khả năng trả lãi):
- Trần vay an toàn theo chuẩn xếp hạng tín nhiệm doanh nghiệp:

2. Phương án cấu trúc nguồn vốn tài trợ thương vụ 150 tỷ VND:
- Tỷ lệ Nợ vay ngân hàng / Phát hành Trái phiếu chuyển đổi:
- Tỷ lệ Phát hành thêm cổ phiếu riêng lẻ cho nhà đầu tư chiến lược:
- Tác động đến tỷ lệ pha loãng cổ phiếu (EPS Dilution):

3. Lượng hóa Giá trị cộng hưởng (Synergy Valuation):
- Cost Synergy: Tiết giảm chi phí vận hành chung (G&A, bản quyền, server):
- Revenue Synergy: Bán chéo khóa học cho tệp 500,000 học viên sáp nhập:

4. Kế hoạch phòng ngừa rủi ro pháp lý & Hội nhập sau M&A (Post-Merger Integration):
- Rủi ro nghĩa vụ nợ ngoài bảng cân đối kế toán:
- Lộ trình chuẩn hóa hệ thống báo cáo quản trị hợp nhất trong 180 ngày:`,
    },
  },

  'Kế toán – Kiểm toán Doanh nghiệp': {
    Junior: {
      title: 'Xử Lý Chênh Lệch Đối Soát Giữa Sổ Quỹ Tiền Mặt Và Sao Kê Ngân Hàng',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Cuối tháng 11, kế toán viên phát hiện sổ cái tài khoản 112 (Tiền gửi ngân hàng) ghi nhận 850 triệu VND, trong khi sao kê ngân hàng Vietcombank báo số dư 730 triệu VND (chênh lệch 120 triệu VND). Hãy lập bảng đối soát số dư (Bank Reconciliation), truy tìm nguyên nhân và thực hiện bút toán điều chỉnh cần thiết.',
      starterCode: `BÁO CÁO ĐỐI SOÁT TIỀN GỬI NGÂN HÀNG & BÚT TOÁN ĐIỀU CHỈNH (JUNIOR)

1. Bảng đối chiếu số dư tiền gửi ngân hàng (Bank Reconciliation Statement):
- Số dư theo Sổ cái kế toán (TK 112): 850,000,000 VND
- Số dư theo Sao kê ngân hàng: 730,000,000 VND
- Khoản chênh lệch cần giải trình: 120,000,000 VND

2. Rà soát các nghiệp vụ phát sinh gây chênh lệch:
- Séc hoặc ủy nhiệm chi đã xuất nhưng đối tác chưa rút tiền:
- Khách hàng chuyển khoản thanh toán nhưng kế toán chưa nhận được giấy báo có:
- Phí dịch vụ ngân hàng, lãi tiền gửi ngân hàng tự động trừ/cộng chưa ghi sổ:
- Lỗi hạch toán trùng hoặc sai sót số tiền:

3. Các bút toán hạch toán điều chỉnh (Định khoản Nợ/Có):
- Bút toán 1:
- Bút toán 2:

4. Biện pháp cải tiến quy trình đối soát hàng ngày tránh dồn cuối tháng:
- Quy chế chốt số dư và in sổ phụ ngân hàng:`,
    },
    Mid: {
      title: 'Quyết Toán Thuế TNDN & Phân Loại Chi Phí Không Được Trừ Năm Tài Chính',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Tổng lợi nhuận kế toán trước thuế của công ty là 12 tỷ VND. Qua rà soát hồ sơ kiểm toán, phát hiện: 400 triệu tiền phạt vi phạm giao thông và nộp chậm thuế, 300 triệu chi phí lãi vay vượt mức trần Nghị định 132 (giao dịch liên kết), 500 triệu chi phí teambuilding không có hóa đơn hợp lệ. Hãy tính toán thu nhập chịu thuế TNDN, số thuế phải nộp và định khoản tài sản/thuế hoãn lại.',
      starterCode: `HỒ SƠ BẢO VỆ QUYẾT TOÁN THUẾ TNDN & ĐIỀU CHỈNH KẾ TOÁN (MID-LEVEL)

1. Xác định Lợi nhuận kế toán và các khoản điều chỉnh theo Luật Thuế TNDN:
- Lợi nhuận kế toán trước thuế (B01): 12,000,000,000 VND
- Điều chỉnh tăng thu nhập chịu thuế (Chi phí không được trừ - Mục B4 trên tờ khai):
  + Tiền phạt vi phạm hành chính, phạt thuế:
  + Chi phí lãi vay vượt trần EBITDA theo Nghị định 132:
  + Chi phí không có hóa đơn chứng từ hợp pháp:
- Tổng thu nhập chịu thuế tính toán:

2. Nghĩa vụ thuế TNDN phải nộp:
- Thuế TNDN phát sinh theo thuế suất 20%:
- Số thuế TNDN tạm nộp 3 quý đầu năm:
- Số thuế TNDN còn phải nộp thêm / nộp thừa:

3. Xử lý khác biệt tạm thời và Bút toán Thuế hoãn lại:
- Xác định khoản chênh lệch vĩnh viễn vs chênh lệch tạm thời:
- Bút toán hạch toán chi phí thuế TNDN hiện hành và hoãn lại:

4. Khuyến nghị Ban Giám đốc hoàn thiện chứng từ hạn chế rủi ro thanh tra:`,
    },
    Senior: {
      title: 'Tái Cấu Trúc Hệ Thống Kiểm Soát Nội Bộ & Kế Hoạch Chuyển Đổi Sang IFRS',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Ban Kiểm soát phát hiện thất thoát hàng tồn kho lên tới 3.2 tỷ VND tại 4 kho phân phối miền Trung trong 2 quý liên tiếp. Đồng thời, HĐQT yêu cầu trong 12 tháng tới toàn bộ BCTC phải được lập song song theo IFRS để chuẩn bị gọi vốn ngoại. Với vai trò Kế toán trưởng kiêm Trưởng ban Kiểm soát, hãy lập đề án xử lý toàn diện.',
      starterCode: `ĐỀ ÁN TÁI LẬP HỆ THỐNG KIỂM SOÁT NỘI BỘ & LỘ TRÌNH CHUYỂN ĐỔI IFRS (SENIOR)

1. Điều tra & Xử lý sự cố thất thoát kho bãi:
- Phân tích lỗ hổng trong quy trình Quản lý kho hiện tại:
- Lỗ hổng trong quy trình phê duyệt xuất kho và giao nhận vận chuyển:
- Bút toán xử lý tổn thất tài sản chờ xử lý (TK 1381 -> TK 111/1388/811):

2. Thiết lập khung kiểm soát nội bộ COSO mới:
- Cơ chế phân tách trách nhiệm (Segregation of Duties):
- Kiểm kê đột xuất độc lập và ứng dụng mã vạch RFID quét tự động:
- Quy chế thưởng phạt trách nhiệm vật chất cá nhân:

3. Lộ trình chuyển đổi BCTC sang chuẩn mực quốc tế IFRS:
- Phân tích các khác biệt lớn nhất giữa VAS và IFRS tại doanh nghiệp:
  + Đánh giá lại tài sản cố định và bất động sản đầu tư theo Fair Value:
  + Ghi nhận doanh thu theo IFRS 15 (Hợp đồng với khách hàng):
  + Trích lập dự phòng tổn thất tín dụng kỳ vọng theo IFRS 9 (ECL Model):
- Kế hoạch đào tạo nhân sự và nâng cấp phân hệ ERP kế toán:`,
    },
  },

  'Digital Marketing & Growth Strategy': {
    Junior: {
      title: 'Tối Ưu Chiến Dịch Quảng Cáo Chuyển Đổi Facebook Bị Sụt Giảm ROAS',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Chiến dịch chạy quảng cáo cho khóa học AI của công ty có ngân sách 30 triệu/tháng. Sau 2 tuần đầu, chi phí cho mỗi lượt đăng ký (CPA) tăng vọt từ 120.000đ lên 280.000đ, ROAS tụt từ 3.5 xuống 1.2. Hãy phân tích nguyên nhân (Ad Fatigue, Audience Saturation, Landing page) và đề xuất kế hoạch tối ưu cứu vãn chiến dịch trong 7 ngày tới.',
      starterCode: `KẾ HOẠCH CỨU VÃN CHIẾN DỊCH PERFORMANCE MARKETING (JUNIOR)

1. Phân tích nguyên nhân khiến CPA tăng vọt và ROAS sụt giảm:
- Hiện tượng bão hòa tệp đối tượng (Audience Saturation / Frequency > 3.8):
- Hiện tượng suy giảm tương tác mẫu quảng cáo (Ad Creative Fatigue):
- Tỷ lệ thoát trên Landing page (Bounce rate):

2. Kế hoạch hành động cụ thể trong 7 ngày:
- Ngày 1 - 2: Làm mới Creative (Sản xuất 3 video ngắn dạng Hook & Storytelling mới):
- Ngày 3 - 4: Mở rộng tệp đối tượng (Lookalike 1-2% từ tệp khách hàng VIP, nhắm mục tiêu theo sở thích mới):
- Ngày 5 - 7: Tối ưu trang đích (Rút ngắn form từ 6 trường xuống 3 trường, thêm đánh giá học viên thật):

3. Chỉ số KPI cam kết phục hồi sau 7 ngày:
- CPA mục tiêu: < 150,000 VND
- ROAS mục tiêu: >= 2.8x`,
    },
    Mid: {
      title: 'Tối Ưu Tỷ Lệ Chuyển Đổi Phễu Lead-To-Customer Cho Nền Tảng Giáo Dục',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Nền tảng EdTech thu hút được 15,000 lượt truy cập/tháng, tạo ra 1,200 leads dùng thử miễn phí, nhưng chỉ có 90 khách hàng trả phí (Tỷ lệ chuyển đổi Lead-to-Customer chỉ đạt 7.5%, trung bình ngành là 15%). Chi phí CAC đang ở mức 800,000 VND trong khi giá gói học là 1,500,000 VND. Hãy thiết kế chiến lược tự động hóa Email Drip, Retargeting và A/B Testing để tăng gấp đôi tỷ lệ chuyển đổi.',
      starterCode: `CHIẾN LƯỢC TỐI ƯU HÓA PHỄU CHUYỂN ĐỔI (CRO) & AUTOMATION (MID-LEVEL)

1. Phân tích điểm rơi rớt (Drop-off Analysis) trong hành trình trải nghiệm:
- Điểm rơi từ Đăng ký dùng thử -> Kích hoạt tài khoản học buổi đầu tiên:
- Điểm rơi từ Học thử xong -> Click vào trang bảng giá gói Pro:

2. Kịch bản Email Automation & In-app Nudge nuôi dưỡng khách hàng (Nurturing):
- Email 1 (Ngay sau khi đăng ký): Chào mừng + Hướng dẫn đạt Quick Win trong 10 phút:
- Email 2 (Ngày thứ 3): Chia sẻ Case Study thành công của học viên tương tự:
- Email 3 (Ngày thứ 5): Lời mời tham gia Live Webinar hỏi đáp trực tiếp với Mentor:
- Email 4 (Ngày thứ 7): Ưu đãi giới hạn kích hoạt gói Pro trong 48h:

3. Kế hoạch A/B Testing trang thanh toán & Bảng giá:
- Biến thể A: Bảng giá 3 cột truyền thống
- Biến thể B: Gói thanh toán linh hoạt theo tháng + Cam kết hoàn tiền 100% trong 7 ngày
- Đo lường độ tin cậy thống kê (Statistical Significance >= 95%):

4. Dự báo tác động tài chính:
- Tỷ lệ chuyển đổi mục tiêu: 7.5% -> 15%
- Doanh thu dự kiến tăng thêm và mức giảm chi phí CAC:`,
    },
    Senior: {
      title: 'Hoạch Định Chiến Lược Go-To-Market (GTM) Toàn Quốc Cho Sản Phẩm Mới',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Ban Giám đốc giao ngân sách 2.5 tỷ VND để ra mắt dòng sản phẩm AI Trợ lý Học tập cá nhân hóa trong vòng 6 tháng với mục tiêu đạt 50,000 người dùng hoạt động hàng tháng (MAU) và 5,000 khách hàng trả phí thường niên (ARR đạt 15 tỷ VND). Thị trường đang có 2 đối thủ cạnh tranh có tiềm lực tài chính mạnh. Hãy lập chiến lược Go-To-Market toàn diện.',
      starterCode: `KẾ HOẠCH CHIẾN LƯỢC GO-TO-MARKET (GTM) VÀ PHÂN BỔ NGÂN SÁCH (SENIOR / CMO)

1. Định vị thị trường & Khác biệt hóa cạnh tranh:
- Xác định Chân dung khách hàng trọng tâm (Ideal Customer Profile - ICP):
- Đề xuất giá trị độc nhất (Unique Value Proposition - UVP) đánh vào khoảng trống đối thủ:
- Chiến lược định giá (Pricing Strategy): Freemium vs Free Trial kết hợp trả hàng tháng/năm:

2. Kế hoạch phân bổ ngân sách 2.5 tỷ VND theo các giai đoạn:
- Giai đoạn 1 (Tháng 1-2 • Pre-launch / Beta Test): 20% ngân sách (KOLs chuyên môn, Seeding cộng đồng, Waitlist):
- Giai đoạn 2 (Tháng 3-4 • Official Launch / Blitzscaling): 55% ngân sách (Performance đa kênh, PR báo chí, Sự kiện ra mắt):
- Giai đoạn 3 (Tháng 5-6 • Retention & Growth Loop): 25% ngân sách (Referral program, Content SEO, CRM loyalty):

3. Thiết kế Vòng lặp Tăng trưởng Hữu cơ (Product-Led Growth Loop):
- Cơ chế mời bạn cùng học nhận thêm tín dụng AI (Viral Referral Loop):
- Tích hợp tính năng chia sẻ chứng nhận năng lực lên mạng xã hội:

4. Khung đo lường chỉ số sức khỏe chiến lược (Dashboard KPIs):
- Tỷ lệ LTV / CAC mục tiêu: >= 3.5x
- Payback Period thời gian thu hồi vốn chi phí marketing: < 5 tháng
- Tỷ lệ duy trì tháng thứ 3 (M3 Retention Rate): >= 40%`,
    },
  },

  'Business Development & Sales B2B': {
    Junior: {
      title: 'Kịch Bản Xử Lý Từ Chối Khi Tiếp Cận Khách Hàng Doanh Nghiệp (Cold Outreach)',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Bạn được giao danh sách 50 doanh nghiệp sản xuất vừa và nhỏ để chào bán giải pháp đào tạo nội bộ. Khi gọi điện cho Trưởng phòng Nhân sự của một công ty quy mô 300 nhân sự, người phụ trách phản hồi: "Bên chị đã có đơn vị đào tạo quen thuộc 5 năm nay rồi, bên em gửi email giới thiệu qua thôi nhé chứ bên chị không có nhu cầu đổi". Hãy xử lý tình huống khéo léo để đạt được cuộc hẹn demo 20 phút.',
      starterCode: `KỊCH BẢN XỬ LÝ TỪ CHỐI & CHUYỂN HÓA THÀNH LỊCH HẸN DEMO (JUNIOR)

1. Phân tích tâm lý khách hàng & Mục tiêu cuộc gọi:
- Lý do khách hàng từ chối: Quán tính thói quen, sợ rủi ro thay đổi và ngại mất thời gian
- Mục tiêu cốt lõi: Không tranh cãi về đơn vị cũ, khơi gợi một góc nhìn mới để xin 15-20 phút chia sẻ giải pháp

2. Lời thoại xử lý từ chối từng bước (Step-by-Step Response):
- Bước 1 (Ghi nhận & Tôn trọng đơn vị hiện tại):
- Bước 2 (Khơi gợi góc nhìn mới / Nỗi đau thị trường):
- Bước 3 (Đề xuất giải pháp thử nghiệm rủi ro bằng 0):
- Bước 4 (Chốt thời gian cụ thể cho cuộc gặp trực tuyến):

3. Mẫu Email Follow-up gửi ngay sau cuộc gọi xác nhận lịch hẹn:
- Tiêu đề email:
- Nội dung tóm tắt giá trị & Link xác nhận lịch Google Calendar:

4. Bài học rút ra để duy trì tỷ lệ chuyển đổi cuộc gọi thành công trên 15%:`,
    },
    Mid: {
      title: 'Đàm Phán Hợp Đồng Cung Cấp Dịch Vụ B2B Trị Giá 1.2 Tỷ VND',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Khách hàng tập đoàn lớn đồng ý về giải pháp chuyển đổi số của công ty bạn, nhưng trong buổi đàm phán hợp đồng cuối cùng, Giám đốc Mua hàng ép giảm giá 20% (từ 1.2 tỷ xuống 960 triệu) và kéo dài thời hạn thanh toán công nợ từ 30 ngày lên 90 ngày, kèm điều khoản phạt nặng nếu trễ tiến độ 1 ngày. Hãy xây dựng chiến lược đàm phán bảo vệ quyền lợi công ty.',
      starterCode: `KẾ HOẠCH CHIẾN LƯỢC ĐÀM PHÁN THƯƠNG THẢO HỢP ĐỒNG B2B (MID-LEVEL)

1. Phân tích vị thế đàm phán & Lợi ích cốt lõi của hai bên:
- Mục tiêu của công ty: Giữ giá trị hợp đồng >= 1.1 tỷ, thời hạn thanh toán <= 45 ngày để bảo vệ dòng tiền
- Nhu cầu thực sự của khách hàng: Tiết kiệm ngân sách danh nghĩa để báo cáo cấp trên, giảm rủi ro trễ tiến độ

2. Phương án Nhượng bộ có điều kiện (Conditional Concessions):
- Nếu đồng ý giảm giá 8%: Yêu cầu khách hàng thanh toán tạm ứng 40% ngay khi ký hợp đồng
- Nếu khách hàng kiên quyết mức 960 triệu: Cắt giảm module nâng cao sang Phase 2 hoặc giảm thời hạn bảo hành từ 24 tháng xuống 12 tháng
- Đàm phán lại điều khoản phạt trễ hạn: Đặt trần phạt tối đa (Cap) không quá 8% giá trị hợp đồng theo Luật Thương mại

3. Kịch bản thương thuyết trực tiếp tại bàn đàm phán:
- Luận điểm chứng minh Tổng chi phí sở hữu (TCO) và thiệt hại nếu cắt giảm tính năng cốt lõi:
- Đưa thêm các giá trị gia tăng vô hình (Tặng khóa đào tạo nhân viên, SLA hỗ trợ 24/7):

4. Kế hoạch ký kết hợp đồng & Kế hoạch bàn giao cho đội ngũ triển khai:`,
    },
    Senior: {
      title: 'Chiến Lược Giữ Chân Khách Hàng Trọng Yếu (KAM) Đang Có Ý Định Rời Đi',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Khách hàng VIP đóng góp 25% tổng doanh thu hàng năm của công ty bạn sắp hết hạn hợp đồng 3 năm. Bạn nhận được thông tin đối thủ cạnh tranh mới nhận đầu tư ngoại đang chào gói dịch vụ tương tự với mức giá rẻ hơn 35% kèm chính sách tài trợ thiết bị. Với vai trò Giám đốc Kinh doanh (Sales Director), hãy lập kế hoạch chiến lược giữ chân khách hàng này.',
      starterCode: `KẾ HOẠCH DUY TRÌ TÀI KHOẢN CHIẾN LƯỢC (KEY ACCOUNT RETENTION STRATEGY - SENIOR)

1. Đánh giá toàn diện mối quan hệ hợp tác 3 năm qua:
- Phân tích giá trị tích lũy (Cumulative Value): Dữ liệu lịch sử, quy trình đã may đo, chi phí chuyển đổi (Switching Cost) nếu khách hàng đổi nhà cung cấp
- Khảo sát mức độ hài lòng của các bên liên quan (End-users, Quản lý trực tiếp, Ban Giám đốc):

2. Kế hoạch tiếp cận đa tầng (Multi-level Engagement):
- Cấp chuyên viên: Khảo sát các điểm chưa hài lòng trong quá trình vận hành hàng ngày và xử lý ngay trong 48h
- Cấp C-Level: Tổ chức buổi gặp mặt chiến lược giữa CEO hai bên, trình bày Báo cáo tổng kết ROI 3 năm qua và Lộ trình nâng cấp công nghệ độc quyền trong 3 năm tới

3. Gói đề xuất tái ký hợp đồng mang tính đột phá (Irresistible Renewal Offer):
- Chính sách giá dài hạn 3 năm kèm cam kết chia sẻ doanh thu tăng thêm (Revenue Sharing / Performance-based)
- Cung cấp tính năng tùy biến độc quyền mà đối thủ cạnh tranh chưa thể đáp ứng trong 12 tháng tới

4. Kế hoạch phòng ngừa rủi ro doanh thu tập trung cho toàn công ty trong năm tới:`,
    },
  },

  'UI/UX & Product Designer': {
    Junior: {
      title: 'Thiết Kế Lại Màn Hình Thanh Toán Trên Mobile Giảm Tỷ Lệ Rời Bỏ Giỏ Hàng',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Ứng dụng di động của công ty có tỷ lệ người dùng thêm sản phẩm vào giỏ hàng rất cao nhưng tỷ lệ từ bỏ giỏ hàng tại màn hình thanh toán (Checkout abandonment) lên tới 68%. Qua phỏng vấn nhanh, người dùng phàn nàn màn hình có quá nhiều thông tin, bắt buộc tạo tài khoản mới cho thanh toán và các bước nhập địa chỉ rườm rà. Hãy đề xuất giải pháp thiết kế UI/UX tối ưu.',
      starterCode: `ĐỀ XUẤT THIẾT KẾ UI/UX TỐI ƯU MÀN HÌNH THANH TOÁN MOBILE (JUNIOR)

1. Phân tích nguyên nhân người dùng rời bỏ màn hình Checkout:
- Rào cản đăng ký tài khoản bắt buộc:
- Form nhập liệu quá dài và không có tính năng tự động điền (Auto-fill):
- Thiếu minh bạch về chi phí vận chuyển và chính sách đổi trả:

2. Các giải pháp cải tiến UI/UX cụ thể:
- Cho phép Thanh toán nhanh với tư cách Khách (Guest Checkout / Đăng nhập 1 chạm với Google, Apple):
- Thiết kế luồng Checkout 1 trang (One-page Checkout) dạng Accordion hoặc Stepper rõ ràng:
- Tự động nhận diện Tỉnh/Thành qua GPS hoặc gợi ý địa chỉ nhanh:
- Hiển thị trực quan tóm tắt đơn hàng, các huy hiệu bảo mật và cổng thanh toán phổ biến (MoMo, ZaloPay, VietQR):

3. Bản phác thảo luồng trải nghiệm mới (User Flow Wireframe Description):
- Bước 1 -> Bước 2 -> Bước 3:

4. Chỉ số đo lường hiệu quả sau khi triển khai thiết kế mới:
- Mục tiêu giảm tỷ lệ bỏ giỏ hàng: từ 68% xuống < 45%`,
    },
    Mid: {
      title: 'Xây Dựng Design System Toàn Diện Trên Figma Đồng Bộ Giữa Design & Dev',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Công ty đang phát triển đồng thời 3 sản phẩm web và ứng dụng di động nhưng không có Design System chung. Kết quả là giao diện bị phân mảnh (có 14 sắc thái màu xanh khác nhau, 8 kích cỡ nút bấm, lập trình viên mất gấp đôi thời gian để code lại UI). Hãy lập kế hoạch xây dựng, cấu trúc Design Tokens và quy trình bàn giao (Handoff) từ Figma sang mã nguồn.',
      starterCode: `KẾ HOẠCH THIẾT LẬP DESIGN SYSTEM & QUY TRÌNH DESIGN-DEV HANDOFF (MID-LEVEL)

1. Đánh giá hiện trạng phân mảnh UI (UI Audit):
- Thống kê các thành phần trùng lặp (Colors, Typography, Buttons, Modals, Forms):
- Thiệt hại về mặt trải nghiệm thương hiệu và thời gian phát triển của đội ngũ Kỹ thuật:

2. Cấu trúc hệ thống Design Tokens trên Figma:
- Lớp 1 (Global Tokens): Primitive palette (Blue-50 -> Blue-900), Spacing scale (4px, 8px, 16px...), Font family:
- Lớp 2 (Semantic / Alias Tokens): Primary-action, Surface-background, Text-muted, Border-default, Danger-color:
- Lớp 3 (Component Tokens): Button-primary-bg, Input-focus-ring, Card-elevation:
- Cấu hình hỗ trợ Dark Mode và Light Mode liền mạch:

3. Chuẩn hóa thư viện Component:
- Ứng dụng Auto-layout 5.0, Component Properties, Variants và Boolean logic:
- Đảm bảo tuân thủ tiêu chuẩn tương phản màu sắc theo WCAG 2.1 AA:

4. Quy trình đồng bộ và chuyển giao (Design Handoff Workflow):
- Công cụ tích hợp: Figma Tokens Studio / Storybook / GitHub:
- Nguyên tắc đặt tên lớp (Naming convention) đồng nhất giữa Designer và Frontend Engineer:`,
    },
    Senior: {
      title: 'Tái Thiết Kế Toàn Diện Nền Tảng (Total Redesign) Gắn Kết Trải Nghiệm Và Doanh Thu',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Nền tảng của công ty đã hoạt động 6 năm với giao diện lỗi thời, kiến trúc thông tin phức tạp khiến người dùng mới khó tiếp cận. HĐQT quyết định thực hiện chiến dịch Tái thiết kế toàn bộ (Total Redesign) trong 6 tháng. Với vai trò Lead Product Designer, bạn hãy xây dựng chiến lược thiết kế cân bằng giữa việc giữ chân tập người dùng kỳ cựu và thu hút người dùng thế hệ mới.',
      starterCode: `CHIẾN LƯỢC TÁI THIẾT KẾ TOÀN DIỆN NỀN TẢNG (PRODUCT DESIGN STRATEGY - SENIOR)

1. Phương pháp luận nghiên cứu & Định hình tầm nhìn sản phẩm:
- Kết hợp nghiên cứu định lượng (Product Analytics, Heatmaps, Funnel Drop-offs) và định tính (In-depth User Interviews):
- Cân bằng bộ ba: Nhu cầu người dùng (Desirability) - Năng lực kỹ thuật (Feasibility) - Mục tiêu kinh doanh (Viability):

2. Tái cấu trúc Kiến trúc Thông tin (Information Architecture - IA):
- Tối giản số lượng cấp Menu điều hướng (Navigation hierarchy) từ 5 cấp xuống tối đa 2 cấp:
- Thiết kế trải nghiệm cá nhân hóa màn hình Dashboard dựa trên vai trò người dùng (Role-based UI):

3. Chiến lược triển khai chuyển đổi giảm thiểu rủi ro (Risk Mitigation & Rollout):
- Tránh hội chứng "Cú sốc thiết kế" khiến người dùng kỳ cựu phản đối:
- Triển khai phiên bản Beta thử nghiệm cho 10% người dùng tích cực nhất (Opt-in Beta):
- Tổ chức các kênh thu thập phản hồi nhanh (In-app Feedback Widget) và sửa lỗi trong 24h:

4. Khung đo lường thành công của dự án Redesign (Success Metrics):
- Chỉ số trải nghiệm: Net Promoter Score (NPS), System Usability Scale (SUS > 80):
- Chỉ số kinh doanh: Tỷ lệ kích hoạt người dùng mới (Activation Rate), Tỷ lệ hoàn thành nhiệm vụ cốt lõi:`,
    },
  },

  'Quản trị Nhân sự (HR & Talent Acquisition)': {
    Junior: {
      title: 'Quy Trình Sàng Lọc Tuyển Dụng & Xử Lý Sự Cố Nhân Sự Thử Việc Tự Ý Nghỉ',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Một nhân viên kinh doanh mới vào thử việc được 4 ngày thì tự ý không đến công ty làm việc, không thông báo cho người quản lý, và sau đó nhắn tin đòi công ty phải thanh toán tiền lương 4 ngày đó ngay lập tức. Là chuyên viên nhân sự phụ trách tuyển dụng và quan hệ lao động, bạn hãy xử lý tình huống đúng pháp luật lao động, thấu tình đạt lý và hoàn thiện quy trình Onboarding.',
      starterCode: `KẾ HOẠCH XỬ LÝ QUAN HỆ LAO ĐỘNG & HOÀN THIỆN ONBOARDING (JUNIOR)

1. Căn cứ pháp lý theo Bộ luật Lao động 2019:
- Quyền đơn phương chấm dứt hợp đồng thử việc của các bên (Điều 27 BLLĐ 2019):
- Nghĩa vụ thanh toán tiền lương thử việc cho những ngày người lao động đã thực tế làm việc:
- Quy định về thời hạn thanh toán lương và khấu trừ (nếu có tài sản công ty chưa bàn giao):

2. Kế hoạch liên hệ và giải quyết sự việc:
- Bước 1: Gọi điện thoại và gửi email thông báo chính thức đề nghị nhân sự đến hoàn tất thủ tục bàn giao tài sản:
- Bước 2: Đối soát chấm công 4 ngày thực tế làm việc và lập bảng kê thanh toán lương:
- Bước 3: Lập biên bản chấm dứt thời gian thử việc có chữ ký xác nhận của hai bên:

3. Khảo sát nguyên nhân gốc rễ (Root Cause) khiến nhân sự nghỉ việc sớm:
- Khâu truyền thông kỳ vọng công việc trong buổi phỏng vấn có bị sai lệch so với thực tế không?
- Quy trình tiếp đón ngày đầu tiên (Day 1 Onboarding) và sự đồng hành của người hướng dẫn (Buddy):

4. Đề xuất cải tiến quy trình tuyển dụng và hội nhập nhân sự mới:`,
    },
    Mid: {
      title: 'Xây Dựng Khung Năng Lực & Thiết Kế Thang Bảng Lương 3P Cho Doanh Nghiệp',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Công ty có 150 nhân sự nhưng cơ chế trả lương hiện tại mang tính cảm tính, dẫn đến tình trạng nhân viên cũ có năng lực cao nhưng lương thấp hơn người mới tuyển, gây bức xúc và làn sóng xin nghỉ việc. Ban Giám đốc yêu cầu bạn xây dựng Khung năng lực tiêu chuẩn và chuyển đổi sang cơ chế lương 3P (Position - Person - Performance). Hãy lập phương án triển khai.',
      starterCode: `ĐỀ ÁN CHUYỂN ĐỔI CƠ CHẾ ĐÃI NGỘ & THANG BẢNG LƯƠNG 3P (MID-LEVEL)

1. Khảo sát hiện trạng & Chuẩn hóa Mô tả công việc (JD):
- Phân tích hiện tượng mất công bằng nội bộ (Internal Inequity) và so sánh với thị trường (External Competitiveness):
- Tiêu chuẩn hóa danh mục vị trí việc làm và bản mô tả công việc cho toàn bộ phòng ban:

2. Xây dựng Khung năng lực tiêu chuẩn (Competency Framework):
- Nhóm 1: Năng lực cốt lõi áp dụng cho toàn công ty (Core Competencies):
- Nhóm 2: Năng lực chuyên môn theo khối ngành nghề (Functional Competencies):
- Nhóm 3: Năng lực quản lý và dẫn dắt (Leadership Competencies):
- Phân chia 5 cấp độ thành thạo cho từng năng lực:

3. Thiết kế cấu trúc lương 3P:
- P1 (Position - Trả theo giá trị vị trí công việc qua phương pháp chấm điểm Hay Group):
- P2 (Person - Trả theo năng lực, bằng cấp và thâm niên thực tế của cá nhân):
- P3 (Performance - Trả theo kết quả hoàn thành KPI/OKR định kỳ tháng, quý, năm):

4. Kế hoạch truyền thông nội bộ & Lộ trình áp dụng không gây xáo trộn tâm lý nhân viên:`,
    },
    Senior: {
      title: 'Kế Hoạch Tái Cấu Trúc Nhân Sự Và Chiến Lược Giữ Chân Nhân Tài Cốt Cán',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Do thay đổi mô hình kinh doanh sang tự động hóa, công ty cần tinh giản 25% nhân sự thuộc các vị trí vận hành thủ công (khoảng 40 người) trong vòng 60 ngày, đồng thời phải giữ chân 100% đội ngũ R&D và chuyên gia nòng cốt trước nguy cơ bị đối thủ chèo kéo. Với vai trò Giám đốc Nhân sự (CHRO), bạn hãy lập kế hoạch tái cấu trúc toàn diện, nhân văn và đúng luật.',
      starterCode: `CHIẾN LƯỢC TÁI CẤU TRÚC TỔ CHỨC & BẢO VỆ NGUỒN NHÂN LỰC NÒNG CỐT (CHRO - SENIOR)

1. Quy trình tinh giản nhân sự tuân thủ Bộ luật Lao động 2019:
- Xây dựng Phương án sử dụng lao động theo quy định tại Điều 44 BLLĐ:
- Quy trình tham vấn ý kiến Ban chấp hành Công đoàn cơ sở và thông báo bằng văn bản cho Sở LĐ-TB&XH trước 30 ngày:
- Tiêu chí lựa chọn nhân sự tinh giản minh bạch, công bằng, dựa trên kết quả đánh giá năng lực:

2. Gói hỗ trợ thôi việc nhân văn (Severance & Outplacement Package):
- Chế độ trợ cấp mất việc làm theo luật định kết hợp gói tài chính hỗ trợ thêm từ công ty:
- Chương trình hỗ trợ kết nối việc làm mới (Outplacement Service) và viết thư giới thiệu:
- Kịch bản trao đổi 1-1 tôn trọng nhân phẩm, bảo đảm không phát sinh khiếu kiện hay khủng hoảng truyền thông:

3. Chiến lược giữ chân nhân tài cốt cán (Key Talent Retention Strategy):
- Ký kết thỏa thuận bảo mật thông tin và chống cạnh tranh (NDA & Non-compete Agreement):
- Kích hoạt chính sách thưởng gắn kết dài hạn (Retention Bonus / Cổ phiếu thưởng ESOP):
- Thiết kế lộ trình thăng tiến cá nhân hóa và mở rộng phạm vi trao quyền ra quyết định:

4. Tái thiết văn hóa doanh nghiệp và khôi phục năng lượng tích cực cho tổ chức sau tái cấu trúc:`,
    },
  },

  'Tiếng Anh Giao Tiếp Công Sở & Dịch vụ': {
    Junior: {
      title: 'Xử Lý Khiếu Nại Của Đối Tác Nước Ngoài Về Việc Chậm Trễ Tiến Độ Bằng Tiếng Anh',
      mode: 'case_study',
      lang: 'case_study',
      description: 'An international client from Singapore sent an urgent, unhappy email complaining that their custom software delivery is 5 days overdue without prior notification. As a Junior Account Executive, draft a professional response email acknowledging the delay, explaining the technical bottleneck objectively without making excuses, proposing a revised delivery schedule with milestones, and offering a goodwill gesture.',
      starterCode: `PROFESSIONAL BUSINESS CORRESPONDENCE & SERVICE RECOVERY (JUNIOR)

1. Email Response Draft to Client:
Subject: [Urgent Update] Order Ref #4928 - Project Delivery Timeline & Quality Assurance

Dear Mr. Alexander,

I am writing to sincerely apologize for the unexpected delay in delivering the final milestone of your project...

[Section 1: Empathetic Acknowledgment & Sincere Apology]
...

[Section 2: Transparent Technical Explanation without Defensiveness]
...

[Section 3: Concrete Revised Delivery Schedule & Daily Checkpoint Commitments]
- Milestone 1 (Testing & Bug Fixing): Completed by...
- Milestone 2 (Final Deployment & Walkthrough): Scheduled for...

[Section 4: Goodwill Gesture / Value-Added Compensation]
...

Sincerely,
[Your Name] - Account Executive

2. Key Business Vocabulary & Phrasing Rationale:
- Explanation of diplomatic terms used to maintain trust and defuse frustration:

3. Internal Process Improvement to Prevent Unnotified Delays:`,
    },
    Mid: {
      title: 'Thuyết Trình Đề Xuất Dự Án Kinh Doanh (Pitching Presentation) Trước Đối Tác Quốc Tế',
      mode: 'case_study',
      lang: 'case_study',
      description: 'You are presenting a $200,000 corporate training solution to a panel of European multinational directors. During the presentation, the Regional CFO interrupts: "Your proposed timeline is unrealistic, and your fee is 30% higher than local Asian competitors. Why should we choose you?". Outline your strategic rebuttal in English demonstrating active listening, value justification, and cultural adaptability.',
      starterCode: `EXECUTIVE REBUTTAL & STRATEGIC PITCHING FRAMEWORK (MID-LEVEL)

1. De-escalation & Active Listening Opening:
- Script for acknowledging the CFO's concern with poise and confidence:
"Thank you for raising this critical point, Mr. Director. We completely appreciate your rigorous focus on cost efficiency and timeline certainty..."

2. Reframing Price to Total Cost of Ownership (TCO) & Business Impact:
- Differentiating between low initial purchase price versus high long-term failure costs:
- Demonstrating the measurable Return on Investment (ROI) based on previous multinational case studies:

3. Defending the Implementation Timeline with Agile Milestones:
- Breaking down the delivery schedule into de-risked bi-weekly sprints:
- Explaining how our concurrent workstreams prevent project bottlenecks:

4. Cross-Cultural Communication Nuances:
- Adapting to Western executive communication (Direct, Data-driven, Outcome-oriented):
- Closing call-to-action for the committee:`,
    },
    Senior: {
      title: 'Đàm Phán Hợp Đồng Phân Phối Độc Quyền Quốc Tế & Giải Quyết Tranh Chấp',
      mode: 'case_study',
      lang: 'case_study',
      description: 'You are leading international contract negotiations for a 5-year exclusive distribution partnership across Southeast Asia. The foreign counterpart insists on exclusive jurisdiction under US Delaware law and seeks uncapped liability damages. Prepare a comprehensive negotiation strategy in English proposing neutral arbitration (SIAC), liability capping, and clear Force Majeure terms.',
      starterCode: `STRATEGIC INTERNATIONAL CONTRACT NEGOTIATION BRIEF (SENIOR SPECIALIST)

1. Core Executive Positions & Red Lines:
- Governing Law & Dispute Resolution: Counter-proposing the Singapore International Arbitration Centre (SIAC) under UNCITRAL rules as a neutral, cost-effective forum:
- Limitation of Liability: Capping total aggregate liability at 100% of fees paid in the preceding 12 months, excluding indirect/consequential damages:

2. Negotiation Talking Points & Diplomatic Counter-Proposals:
- Scripted diplomatic rationale for foreign legal counsel:
"While we hold the Delaware jurisdiction in the highest regard, as an equitable cross-border partnership operating within ASEAN, establishing a neutral regional arbitral seat like Singapore ensures swift enforcement and bilateral fairness..."

3. Force Majeure & Geopolitical Risk Mitigation Clause Definition:
- Defining specific trigger events (Supply chain embargoes, currency exchange controls, regional crises):
- Mutual duty of good faith mitigation within 14 calendar days:

4. Final Agreement Execution Road Map & Board Approval Sign-Off Criteria:`,
    },
  },

  'Chuyên viên Y tế & Chăm sóc Sức khỏe': {
    Junior: {
      title: 'Xử Trí Tình Huống Giao Tiếp Khẩn Cấp Và Sàng Lọc Phân Loại Bệnh Nhân (Triage)',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Tại phòng khám cấp cứu vào giờ cao điểm, một người nhà bệnh nhân lao vào quầy tiếp đón với thái độ giận dữ, quát tháo và đập bàn vì người thân bị đau bụng dữ dội mà phải ngồi chờ 20 phút chưa được bác sĩ khám. Bạn là nhân viên y tế trực bàn tiếp đón, hãy trình bày cách xử lý tình huống giao tiếp thấu cảm và quy trình đánh giá phân loại lâm sàng nhanh.',
      starterCode: `QUY TRÌNH TIẾP ĐÓN KHẨN CẤP & GIAO TIẾP ĐỒNG CẢM Y KHOA (JUNIOR)

1. Ứng xử giao tiếp xoa dịu cơn giận dữ (De-escalation Technique):
- Ngôn ngữ cơ thể và thái độ ứng xử chuẩn mực: Bình tĩnh, ánh mắt thấu cảm, giọng nói trầm ấm:
- Lời nói đồng cảm tức thì: "Em hoàn toàn hiểu được sự lo lắng của gia đình khi thấy bác đau nhiều. Em mời anh chị ngồi xuống đây, em sẽ trực tiếp kiểm tra ngay cho bác ạ":
- Tuyệt đối không đôi co, giải thích lý do khách quan hay tranh cãi đúng sai:

2. Quy trình phân loại bệnh nhân khẩn cấp (Triage Assessment):
- Đánh giá nhanh các dấu hiệu sinh tồn cốt lõi (Mạch, Huyết áp, Nhịp thở, SpO2, Thang điểm đau):
- Nhận diện các dấu hiệu cảnh báo ngoại khoa khẩn cấp (Bụng gồng cứng như gỗ, sốc tụt huyết áp, nôn ra máu):
- Quyết định điều chuyển bệnh nhân vào phòng khám ưu tiên cấp cứu ngay nếu có chỉ định:

3. Giải thích quy trình chuyên môn cho thân nhân người bệnh:
- Hướng dẫn người nhà các bước chuẩn bị (Hồ sơ bệnh án, tiền sử dị ứng, tiền sử phẫu thuật):

4. Báo cáo sự việc và các biện pháp bảo đảm an ninh an toàn cho nhân viên y tế:`,
    },
    Mid: {
      title: 'Quy Trình Xử Trí Khẩn Cấp Phản Ứng Dị Ứng / Sốc Phản Vệ Và Hội Chẩn Đa Chuyên Khoa',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Một bệnh nhân 35 tuổi sau khi tiêm thuốc kháng sinh Ceftriaxone được 5 phút thì xuất hiện mẩn ngứa toàn thân, khó thở thanh quản, mạch nhanh 125 lần/phút, huyết áp tụt xuống 80/50 mmHg. Với vai trò bác sĩ / điều dưỡng phụ trách ca trực, hãy lập kế hoạch xử trí phản vệ độ 3 theo phác đồ Thông tư 51/2017/TT-BYT và thực hiện hội chẩn khẩn cấp theo mô hình SBAR.',
      starterCode: `PHÁC ĐỒ CẤP CỨU SỐC PHẢN VỆ & BÁO CÁO HỘI CHẨN SBAR (MID-LEVEL)

1. Các bước xử trí cấp cứu tức thì (Phút thứ 0 - Phút thứ 5):
- Ngừng ngay lập tức đường truyền thuốc nghi ngờ gây dị ứng:
- Tiêm bắp khẩn cấp Adrenaline (Epinephrine) 1mg/1ml: Liều lượng và vị trí tiêm (1/2 ống tiêm bắp mặt trước ngoài đùi):
- Đặt bệnh nhân nằm ngửa đầu thấp, gác chân cao (trừ khi khó thở nhiều):
- Khai thông đường thở, thở oxy qua mask 6-8 lít/phút:
- Thiết lập ngay đường truyền tĩnh mạch kim lớn và truyền dịch muối đẳng trương NaCl 0.9%:

2. Theo dõi và xử trí tiếp theo (Sau 5 - 10 phút nếu huyết áp chưa cải thiện):
- Tiêu chí tiêm nhắc lại Adrenaline liều thứ 2:
- Thuốc phối hợp: Corticoid (Methylprednisolone), Kháng Histamin H1:
- Chuẩn bị dụng cụ đặt nội khí quản nếu có phù nề thanh môn cấp:

3. Nội dung hội chẩn khẩn cấp với Khoa Hồi sức Tích cực (ICU) theo mô hình SBAR:
- S (Situation - Tình huống hiện tại):
- B (Background - Bệnh sử và thuốc đã dùng):
- A (Assessment - Đánh giá lâm sàng và đáp ứng với Adrenaline):
- R (Recommendation - Đề xuất chuyển viện / chuyển ICU hỗ trợ):

4. Quy trình ghi chép hồ sơ bệnh án, lập biên bản phản ứng có hại của thuốc (ADR) gửi Trung tâm DI & ADR Quốc gia:`,
    },
    Senior: {
      title: 'Đề Án Quản Trị Rủi Ro Y Khoa Và Nâng Cao Tiêu Chuẩn An Toàn Bệnh Nhân (JCI)',
      mode: 'case_study',
      lang: 'case_study',
      description: 'Trong quý vừa qua, bệnh viện ghi nhận 3 sự cố nhầm lẫn thuốc suýt xảy ra (Near-miss) do tên thuốc phát âm gần giống nhau (LASA - Look-Alike Sound-Alike) và tỷ lệ nhiễm khuẩn vết mổ sau phẫu thuật tăng 1.8%. Với vai trò Giám đốc Y khoa / Trưởng ban Quản lý Chất lượng Bệnh viện, hãy lập đề án cải tiến toàn diện hướng tới chuẩn an toàn người bệnh quốc tế.',
      starterCode: `ĐỀ ÁN NÂNG CAO AN TOÀN NGƯỜI BỆNH & QUẢN TRỊ RỦI RO LÂM SÀNG (SENIOR / GIÁM ĐỐC Y KHOA)

1. Phân tích nguyên nhân gốc rễ (Root Cause Analysis - 5 Whys):
- Lỗ hổng trong quy trình kê đơn, duyệt đơn thuốc điện tử và giao nhận dược tại khoa lâm sàng:
- Lỗ hổng trong kiểm soát vô khuẩn phòng mổ và quy trình thay băng chăm sóc vết thương sau mổ:

2. Chiến lược chuẩn hóa 6 Mục tiêu Quốc tế về An toàn Người bệnh (IPSG - JCI):
- Mục tiêu 1: Nhận diện chính xác người bệnh (Quy tắc 2 yếu tố: Họ tên + Ngày sinh/Mã bệnh nhân):
- Mục tiêu 2: Cải thiện hiệu quả giao tiếp y khoa (Quy chuẩn Verbal Order / Đọc lại xác nhận):
- Mục tiêu 3: Tăng cường an toàn khi sử dụng thuốc có cảnh báo cao (Nhãn dán Tall Man Lettering cho thuốc LASA, bảo quản riêng biệt):
- Mục tiêu 4: Đảm bảo đúng vị trí phẫu thuật, đúng người bệnh, đúng thủ thuật (Quy trình Time-out trước rạch da):
- Mục tiêu 5: Giảm thiểu nguy cơ nhiễm trùng liên quan đến chăm sóc y tế (Chiến dịch rửa tay 5 thời điểm):
- Mục tiêu 6: Giảm nguy cơ tổn thương người bệnh do ngã:

3. Xây dựng Văn hóa An toàn Y khoa Không Trừng Phạt (Just Culture):
- Khuyến khích nhân viên y tế chủ động báo cáo sự cố suýt nguy hiểm (Near-miss) ẩn danh qua phần mềm nội bộ:
- Tổ chức các buổi bình ca sự cố y khoa định kỳ hàng tháng để đúc rút bài học kinh nghiệm:

4. Lộ trình triển khai & Chỉ số đo lường hiệu quả (KPIs an toàn lâm sàng trong 6 tháng):`,
    },
  },
};
