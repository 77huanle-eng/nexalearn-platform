/**
 * ALGORITHM_COURSES - Danh sách chuyên đề khóa học thuật toán chuẩn NexaLearn V9
 * Chuyên sâu Cấu trúc dữ liệu & Giải thuật phục vụ thi đấu ICPC / Olympic Tin Học
 */

export const ALGORITHM_COURSES = [
  {
    id: 'course-1',
    code: 'CS-301',
    title: 'Cấu Trúc Dữ Liệu Nâng Cao & Ứng Dụng',
    category: 'CẤU TRÚC DỮ LIỆU',
    level: 'Nâng cao',
    levelColor: 'text-purple-600 bg-purple-50 dark:bg-purple-950/70 border-purple-200 dark:border-purple-800',
    badge: 'Trọng tâm ICPC',
    badgeColor: 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-orange-500/20',
    coverImage: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=800&auto=format&fit=crop&q=80',
    instructor: 'TS. Bùi Phú Khuyên',
    instructorRole: 'Trưởng bộ môn Khoa Học Máy Tính',
    instructorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    description: 'Nắm vững các cấu trúc dữ liệu kinh điển trong thi đấu: Segment Tree với Lazy Propagation, Fenwick Tree (BIT), Disjoint Set Union (DSU) với nén đường đi, và Cây tiền tố Trie.',
    topics: ['Segment Tree', 'Fenwick Tree', 'Disjoint Set Union (DSU)', 'Trie Tree', 'Sparse Table'],
    lessonsCount: 14,
    problemsCount: 42,
    duration: '28 giờ học',
    rating: 4.9,
    studentsCount: 3820,
    progress: 65,
    curriculumOverview: `### 1. Phân Tích Độ Phức Tạp Nâng Cao
- Định lý Thợ (Master Theorem) và Phân tích dàn trải (Amortized Analysis)
- Đánh giá bộ nhớ Cache Locality và tối ưu hóa thời gian thực thi

### 2. Segment Tree Chuyên Sâu
- Cập nhật đoạn với Lazy Propagation
- Segment Tree 2 chiều và Segment Tree động (Dynamic Segment Tree)

### 3. Fenwick Tree (Binary Indexed Tree)
- Cập nhật điểm - Truy vấn đoạn
- Cập nhật đoạn - Truy vấn điểm và Fenwick Tree 2 chiều`,
  },
  {
    id: 'course-2',
    code: 'CS-302',
    title: 'Quy Hoạch Động Tối Ưu & Kỹ Thuật Bitmask',
    category: 'QUY HOẠCH ĐỘNG',
    level: 'Nâng cao',
    levelColor: 'text-purple-600 bg-purple-50 dark:bg-purple-950/70 border-purple-200 dark:border-purple-800',
    badge: 'Kỳ thi Quốc gia',
    badgeColor: 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-blue-500/20',
    coverImage: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=800&auto=format&fit=crop&q=80',
    instructor: 'ThS. Nguyễn Văn Toàn',
    instructorRole: 'Huấn luyện viên Đội tuyển ICPC',
    instructorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
    description: 'Làm chủ các dạng Quy hoạch động khó nhất: QHĐ trên cây (Tree DP), QHĐ chữ số (Digit DP), QHĐ Trạng thái Bitmask, và Tối ưu hóa Bao lồi (Convex Hull Trick).',
    topics: ['Digit DP', 'Bitmask DP', 'Tree DP', 'Convex Hull Trick', 'Divide & Conquer Optimization'],
    lessonsCount: 18,
    problemsCount: 56,
    duration: '36 giờ học',
    rating: 4.95,
    studentsCount: 4190,
    progress: 30,
    curriculumOverview: `### 1. Quy Hoạch Động Bitmask
- Khai thác toán tử bit: AND, OR, XOR, dịch bit (<<, >>)
- Bài toán Người du lịch (TSP) và Xếp lịch làm việc

### 2. Quy Hoạch Động Trên Cây (Tree DP)
- Tìm đường kính cây, Bán kính cây, Rerooting DP
- Bài toán Độc lập cực đại trên cây (Maximum Independent Set)`,
  },
  {
    id: 'course-3',
    code: 'CS-205',
    title: 'Lý Thuyết Đồ Thị: Luồng Cực Đại & Cặp Ghép',
    category: 'ĐỒ THỊ',
    level: 'Trung bình',
    levelColor: 'text-amber-600 bg-amber-50 dark:bg-amber-950/70 border-amber-200 dark:border-amber-800',
    badge: 'Phổ biến',
    badgeColor: 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-emerald-500/20',
    coverImage: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?w=800&auto=format&fit=crop&q=80',
    instructor: 'TS. Trần Hoàng Quân',
    instructorRole: 'Chuyên gia Mạng Lưới & Đồ Thị',
    instructorAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop&q=80',
    description: 'Chinh phục thuật toán Tìm đường đi ngắn nhất (Dijkstra, SPFA, Floyd-Warshall), Luồng cực đại (Edmonds-Karp, Dinic), Cặp ghép cực đại trên đồ thị hai phía (Hopcroft-Karp).',
    topics: ['Dijkstra', 'Floyd-Warshall', 'Dinic Algorithm', 'Hopcroft-Karp', 'Tarjan SCC'],
    lessonsCount: 16,
    problemsCount: 48,
    duration: '32 giờ học',
    rating: 4.88,
    studentsCount: 2950,
    progress: 0,
    curriculumOverview: `### 1. Thành Phần Liên Thông Mạnh & Tarjan
- Thuật toán Tarjan và Kosaraju tìm SCC
- 2-SAT Problem và ứng dụng trong thiết kế vi mạch

### 2. Luồng Cực Đại (Network Flow)
- Định lý Lát cắt hẹp nhất - Luồng lớn nhất (Max-Flow Min-Cut Theorem)
- Thuật toán Dinic với đồ thị phân tầng (Level Graph)`,
  },
  {
    id: 'course-4',
    code: 'CS-108',
    title: 'Số Học Ứng Dụng & Thuật Toán Mật Mã Học',
    category: 'TOÁN HỌC',
    level: 'Cơ bản',
    levelColor: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/70 border-emerald-200 dark:border-emerald-800',
    badge: 'Nền tảng',
    badgeColor: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sky-500/20',
    coverImage: 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=800&auto=format&fit=crop&q=80',
    instructor: 'ThS. Lê Minh Khang',
    instructorRole: 'Huy chương Bạc Toán Quốc tế (IMO)',
    instructorAvatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&auto=format&fit=crop&q=80',
    description: 'Sàng nguyên tố Eratosthenes, Phép nhân ma trận nhanh, Nghịch đảo Modular, Định lý Số Dư Trung Hoa (CRT), và Thuật toán Pollard Rho phân tích thừa số nguyên tố.',
    topics: ['Modular Arithmetic', 'Matrix Exponentiation', 'Chinese Remainder Theorem', 'Miller-Rabin Primality', 'FFT Fast Fourier'],
    lessonsCount: 12,
    problemsCount: 35,
    duration: '24 giờ học',
    rating: 4.85,
    studentsCount: 1840,
    progress: 100,
    curriculumOverview: `### 1. Đồng Dư & Số Học Mô-đun
- Thuật toán Euclid mở rộng và tìm Modular Inverse
- Lũy thừa nhị phân tính (a^b) % m trong O(log b)

### 2. Nhân Ma Trận Nhanh
- Tối ưu hóa tính số Fibonacci thứ N với N <= 10^18
- Đếm số đường đi độ dài K trên đồ thị bằng lũy thừa ma trận`,
  },
  {
    id: 'course-5',
    code: 'CS-202',
    title: 'Chiến Thuật Tham Lam & Kỹ Thuật Hai Con Trỏ',
    category: 'THAM LAM',
    level: 'Trung bình',
    levelColor: 'text-amber-600 bg-amber-50 dark:bg-amber-950/70 border-amber-200 dark:border-amber-800',
    badge: 'Thi đấu',
    badgeColor: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-amber-500/20',
    coverImage: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&auto=format&fit=crop&q=80',
    instructor: 'TS. Phạm Hải Đăng',
    instructorRole: 'Cựu tuyển thủ World Finals ICPC',
    instructorAvatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=100&auto=format&fit=crop&q=80',
    description: 'Bản chất của các quyết định tham lam (Greedy Choice Property), cấu trúc con tối ưu, phương pháp hai con trỏ (Two Pointers) và Cửa sổ trượt (Sliding Window) đạt O(N).',
    topics: ['Two Pointers', 'Sliding Window', 'Greedy Choice Property', 'Interval Scheduling', 'Huffman Coding'],
    lessonsCount: 10,
    problemsCount: 30,
    duration: '20 giờ học',
    rating: 4.82,
    studentsCount: 2200,
    progress: 15,
    curriculumOverview: `### 1. Kỹ Thuật Hai Con Trỏ & Cửa Sổ Trượt
- Kỹ thuật dịch chuyển hai con trỏ cùng chiều và ngược chiều
- Cửa sổ trượt kích thước cố định và kích thước linh hoạt

### 2. Tham Lam Với Hàng Đợi Ưu Tiên (Priority Queue)
- Bài toán Lập lịch công việc (Interval Scheduling)
- Nén dữ liệu với thuật toán Cây Huffman`,
  },
  {
    id: 'course-6',
    code: 'CS-401',
    title: 'Chiến Thuật Đội Tuyển & Xử Lý Tình Huống ICPC',
    category: 'LẬP TRÌNH CÁ NHÂN THÁNG',
    level: 'Chuyên gia',
    levelColor: 'text-rose-600 bg-rose-50 dark:bg-rose-950/70 border-rose-200 dark:border-rose-800',
    badge: 'Chiến thuật ICPC',
    badgeColor: 'bg-gradient-to-r from-red-600 to-pink-600 text-white shadow-red-500/20',
    coverImage: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=800&auto=format&fit=crop&q=80',
    instructor: 'TS. Bùi Phú Khuyên & Ban Huấn Luyện',
    instructorRole: 'Hội đồng Khoa học ICPC Vietnam',
    instructorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    description: 'Kỹ năng làm việc nhóm 3 người 1 máy tính, phân chia vai trò (Coder, Solver, Tester), quản lý thời gian thi đấu 5 tiếng, tránh bẫy Time Limit Exceeded (TLE) và Memory Limit Exceeded (MLE).',
    topics: ['Team Strategy', 'Stress Testing', 'Interactive Problems', 'Fast I/O', 'Bug Hunting Under Pressure'],
    lessonsCount: 15,
    problemsCount: 45,
    duration: '30 giờ học',
    rating: 4.98,
    studentsCount: 5120,
    progress: 40,
    curriculumOverview: `### 1. Tự Động Hóa Kiểm Thử (Stress Testing)
- Viết Script so sánh kết quả giữa giải thuật thô O(N^2) và giải thuật tối ưu O(N log N)
- Sinh test ngẫu nhiên (Random Test Generator) để tìm edge case phản ví dụ

### 2. Tối Ưu Hóa Fast I/O
- ios_base::sync_with_stdio(false); cin.tie(NULL);
- Sử dụng '\\n' thay vì endl để tránh flush buffer liên tục gây TLE.`,
  },
];

// Bảo đảm an toàn toàn cục
if (typeof window !== 'undefined') {
  window.ALGORITHM_COURSES = ALGORITHM_COURSES;
}

export default ALGORITHM_COURSES;

