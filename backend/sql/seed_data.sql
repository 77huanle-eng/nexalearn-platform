-- =====================================================================
-- DỮ LIỆU KHỞI TẠO HỆ THỐNG (SEED DATA)
-- Trường Đại học Công nghệ TP.HCM (HUTECH)
-- =====================================================================

USE `ai_agent_platform`;

-- 1. ROLES
INSERT IGNORE INTO `roles` (`id`, `name`, `description`) VALUES
(1, 'ADMIN', 'Quản trị viên toàn quyền hệ thống'),
(2, 'INSTRUCTOR', 'Giảng viên biên soạn khóa học và tài liệu'),
(3, 'STUDENT', 'Học viên tham gia học tập và tương tác AI Coach');

-- 2. USERS (Mật khẩu mặc định: Password123@ với SHA-256 HMAC)
-- Hash = hmac(key='hutech_super_sec', 'Password123@')
INSERT IGNORE INTO `users` (`id`, `email`, `hashed_password`, `full_name`, `role`, `daily_quota`, `used_quota`, `is_active`) VALUES
(1, 'admin@hutech.edu.vn', 'ad705df82531a78788a8d13e31ff6f1201dc9fe379d2b27072a278693c442445', 'Ban Quản Trị HUTECH', 'ADMIN', 100, 0, 1),
(2, 'instructor.ai@hutech.edu.vn', 'ad705df82531a78788a8d13e31ff6f1201dc9fe379d2b27072a278693c442445', 'TS. Nguyễn Văn Giảng', 'INSTRUCTOR', 50, 0, 1),
(3, 'student.demo@hutech.edu.vn', 'ad705df82531a78788a8d13e31ff6f1201dc9fe379d2b27072a278693c442445', 'Trần Thị Học Viên', 'STUDENT', 20, 0, 1);

-- 3. COURSES
INSERT IGNORE INTO `courses` (`id`, `title`, `slug`, `description`, `instructor_id`, `thumbnail_url`, `level`, `is_published`) VALUES
(1, 'Kiến Trúc AI Agent Đa Bước & LangGraph Chuyên Sâu', 'kien-truc-ai-agent-langgraph', 'Khóa học cung cấp kiến thức toàn diện về xây dựng hệ thống AI Agent tự động lập kế hoạch, phản biện thông tin, truy xuất dữ liệu đa nguồn và điều phối tác vụ với LangGraph.', 2, 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80', 'ADVANCED', 1),
(2, 'Lập Trình Web Hiện Đại với React & FastAPI', 'lap-trinh-web-react-fastapi', 'Xây dựng ứng dụng Fullstack từ cơ bản đến nâng cao với FastAPI backend hiệu năng cao và React SPA hiện đại.', 2, 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80', 'BEGINNER', 1);

-- 4. COURSE MODULES (WEEKS)
INSERT IGNORE INTO `course_modules` (`id`, `course_id`, `week_number`, `title`, `description`) VALUES
(1, 1, 1, 'Tuần 1: Nền tảng AI Agent & Prompt Engineering', 'Tổng quan về Agentic AI, ReAct pattern và kỹ thuật điều khiển LLM sinh JSON cấu trúc.'),
(2, 1, 2, 'Tuần 2: Xây dựng StateGraph & Checkpointing với LangGraph', 'Thiết kế chu trình suy luận tuần hoàn, Human-in-the-loop Gate và cơ chế phục hồi lỗi.');

-- 5. LESSONS
INSERT IGNORE INTO `lessons` (`id`, `module_id`, `lesson_order`, `title`, `lesson_type`, `content`, `duration_seconds`) VALUES
(1, 1, 1, 'Bài 1.1: Giới thiệu Kiến trúc AI Agent hiện đại', 'VIDEO', 'Nội dung bài giảng giới thiệu về Agentic Workflow và sự khác biệt so với Chatbot thông thường.', 420),
(2, 1, 2, 'Bài 1.2: Kỹ thuật phân rã mục tiêu (Task Decomposition)', 'VIDEO', 'Hướng dẫn cách thức AI Planner chia nhỏ nhiệm vụ phức tạp thành đồ thị phụ thuộc DAG.', 540),
(3, 1, 3, 'Bài kiểm tra kiến thức Tuần 1', 'QUIZ', 'Trắc nghiệm đánh giá năng lực hiểu biết về kiến trúc Agent.', 600),
(4, 2, 1, 'Bài 2.1: Quản lý trạng thái Agent với LangGraph StateGraph', 'VIDEO', 'Thực hành khai báo TypedDict state, reducers và conditional routing.', 720);

-- 6. VIDEO ASSETS & SUBTITLES
INSERT IGNORE INTO `video_assets` (`id`, `lesson_id`, `file_path`, `file_size_bytes`, `mime_type`, `duration_seconds`) VALUES
(1, 1, './storage/videos/sample_lesson_1_1.mp4', 15728640, 'video/mp4', 420),
(2, 2, './storage/videos/sample_lesson_1_2.mp4', 18874368, 'video/mp4', 540);

INSERT IGNORE INTO `video_subtitles` (`id`, `video_asset_id`, `language_code`, `vtt_file_path`, `full_transcript`) VALUES
(1, 1, 'vi', './storage/videos/subtitles_1_1_vi.vtt', 'Chào mừng các bạn đến với khóa học Kiến trúc AI Agent. Trong bài học này, chúng ta sẽ tìm hiểu vì sao AI Agent vượt trội hơn so với Prompting thông thường nhờ khả năng lập kế hoạch, phản biện và tương tác với công cụ bên ngoài.'),
(2, 2, 'vi', './storage/videos/subtitles_1_2_vi.vtt', 'Kỹ thuật phân rã nhiệm vụ là trái tim của mọi hệ thống Agentic. Khi người dùng giao một mục tiêu lớn, mô hình ngôn ngữ lớn sẽ phân tích mục tiêu thành các bước con tuần tự kèm dữ liệu đầu vào.');

-- 7. QUIZZES & QUESTIONS
INSERT IGNORE INTO `quizzes` (`id`, `lesson_id`, `title`, `passing_score_percent`) VALUES
(1, 3, 'Quiz Đánh Giá Kiến Thức Tuần 1: Nền Tảng AI Agent', 80);

INSERT IGNORE INTO `quiz_questions` (`id`, `quiz_id`, `question_text`, `options`, `correct_option_index`, `explanation`) VALUES
(1, 1, 'Điểm khác biệt cốt lõi nhất giữa AI Agent và Chatbot truyền thống là gì?', '["Tốc độ phản hồi nhanh hơn", "Khả năng tự lập kế hoạch và sử dụng công cụ (Tool Use)", "Không cần kết nối Internet", "Chỉ chạy được trên máy chủ cá nhân"]', 1, 'AI Agent có khả năng chủ động lập kế hoạch, gọi công cụ (web search, code generator) và đánh giá kết quả thực thi.'),
(2, 1, 'Mô hình thiết kế Human-in-the-Loop (HITL) đóng vai trò gì trong hệ thống?', '["Thay thế hoàn toàn sự tham gia của con người", "Cho phép con người kiểm duyệt, phê duyệt trước khi kích hoạt hành động quan trọng", "Làm chậm tốc độ của toàn bộ hệ thống", "Chỉ dùng cho mục đích đăng nhập"]', 1, 'HITL đảm bảo an toàn bằng việc yêu cầu con người phê duyệt kết quả hoặc kế hoạch trước khi phát tán ra bên ngoài.');

-- 8. SYSTEM CONFIGS
INSERT IGNORE INTO `system_configs` (`config_key`, `config_value`, `description`) VALUES
('DEFAULT_LLM_MODEL', 'gemini-2.5-flash', 'Mô hình AI mặc định cho Planner và Reflection'),
('MAX_AGENT_STEPS', '8', 'Giới hạn số bước thực thi tối đa cho mỗi tác vụ'),
('AUTO_DELIVERY_ENABLED', 'true', 'Cho phép tự động gửi email sau khi phê duyệt');
