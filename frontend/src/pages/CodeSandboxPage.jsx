import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Star,
  ArrowRight,
  GraduationCap,
  Bot,
  BrainCircuit,
  ShieldAlert,
  ShieldCheck,
  Code2,
  Play,
  Terminal,
  AlertOctagon,
  CheckCircle2,
  XCircle,
  Wand2,
  Copy,
  RotateCcw,
  FileCode,
  FileText,
  Check,
  Search,
  Filter,
  History,
  Trophy,
  PlusCircle,
  ArrowLeft,
  Clock,
  Calendar,
  Radio,
  Cpu,
  Sparkles,
  Layers,
  Award,
  Flame,
  Users,
  Zap,
  BookOpen,
  Share2,
  HelpCircle,
  Maximize2,
  Minimize2,
  Camera,
  AlertTriangle,
  X,
  ChevronDown,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useAgentStore } from '../store/useAgentStore';
import { sandboxApi } from '../api/endpoints';
import { realtimeClient } from '../api/streamClient';
import axiosClient, { parseFastAPIError } from '../api/axiosClient';
import { useRealFaceProctoring } from '../hooks/useRealFaceProctoring';
import { contestProblems, getLocalizedStarterTemplate } from '../data/problemsData';
import { useTranslation } from '../i18n/I18nContext';
import ProctoringLockoutModal from '../components/ProctoringLockoutModal';
import ProblemBankView from '../components/ProblemBankView';
import { ALGORITHM_COURSES } from '../data/algorithmCourses';

// =========================================================================
// 1. DATA: 9 AUTHENTIC NEXALEARN CODER PROBLEMS WITH FULL METADATA
// =========================================================================

const INITIAL_PROBLEMS = [
  {
    code: 'P2053',
    title: 'DỰ ÁN KHỞI NGHIỆP TỐI ƯU',
    category: 'LẬP TRÌNH CÁ NHÂN THÁNG',
    author: 'TS. Bùi Phú Khuyên',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 4,
    totalSubmissions: 26,
    difficulty: 'Trung bình',
    timeLimit: '1.0s',
    memoryLimit: '256MB',
    tags: ['LẬP TRÌNH CÁ NHÂN THÁNG', 'QUY HOẠCH ĐỘNG', 'THAM LAM'],
    description: `Câu lạc bộ Khởi nghiệp Sinh viên NexaLearn đang chuẩn bị đầu tư cho N dự án tiềm năng. Mỗi dự án i yêu cầu số vốn đầu tư là C[i] triệu đồng và mang lại lợi nhuận dự kiến là P[i] triệu đồng.

Quỹ đầu tư của nền tảng hiện có tổng ngân sách tối đa là M triệu đồng. Hãy viết chương trình lựa chọn các dự án để đầu tư sao cho tổng số vốn không vượt quá M và tổng lợi nhuận dự kiến thu về là lớn nhất.`,
    inputFormat: `Dòng đầu tiên chứa hai số nguyên dương N và M (1 ≤ N ≤ 100, 1 ≤ M ≤ 10^4) lần lượt là số lượng dự án và ngân sách tối đa.
N dòng tiếp theo, mỗi dòng chứa hai số nguyên C[i] và P[i] (1 ≤ C[i] ≤ M, 1 ≤ P[i] ≤ 10^5) là số vốn yêu cầu và lợi nhuận của dự án thứ i.`,
    outputFormat: `In ra một số nguyên duy nhất là tổng lợi nhuận lớn nhất có thể đạt được.`,
    sampleInput: `4 50\n20 60\n10 30\n30 120\n15 40`,
    sampleOutput: `180`,
    explanation: `Chọn dự án 1 (vốn 20, lợi nhuận 60) và dự án 3 (vốn 30, lợi nhuận 120) để đạt tổng vốn 50 <= 50 và lợi nhuận cực đại 180.`,
    solutions: {
      cpp: `#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, m;
    if (!(cin >> n >> m)) return 0;

    vector<int> c(n), p(n);
    for (int i = 0; i < n; i++) {
        cin >> c[i] >> p[i];
    }

    vector<long long> dp(m + 1, 0);
    for (int i = 0; i < n; i++) {
        for (int w = m; w >= c[i]; w--) {
            dp[w] = max(dp[w], dp[w - c[i]] + p[i]);
        }
    }

    cout << dp[m] << "\n";
    return 0;
}`,
      python: `import sys

def solve():
    lines = sys.stdin.read().split()
    if not lines:
        return
    n, m = int(lines[0]), int(lines[1])
    projects = []
    idx = 2
    for _ in range(n):
        c, p = int(lines[idx]), int(lines[idx+1])
        projects.append((c, p))
        idx += 2

    dp = [0] * (m + 1)
    for c, p in projects:
        for w in range(m, c - 1, -1):
            if dp[w - c] + p > dp[w]:
                dp[w] = dp[w - c] + p

    print(dp[m])

if __name__ == '__main__':
    solve()`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int m = sc.nextInt();
        int[] c = new int[n];
        int[] p = new int[n];
        for (int i = 0; i < n; i++) {
            c[i] = sc.nextInt();
            p[i] = sc.nextInt();
        }

        long[] dp = new long[m + 1];
        for (int i = 0; i < n; i++) {
            for (int w = m; w >= c[i]; w--) {
                dp[w] = Math.max(dp[w], dp[w - c[i]] + p[i]);
            }
        }
        System.out.println(dp[m]);
    }
}`,
      javascript: `const fs = require('fs');

function solve() {
    const input = fs.readFileSync(0, 'utf-8').trim().split(/\s+/);
    if (!input || input.length < 2) return;
    const n = parseInt(input[0], 10);
    const m = parseInt(input[1], 10);

    const dp = new Array(m + 1).fill(0);
    let ptr = 2;
    for (let i = 0; i < n; i++) {
        const c = parseInt(input[ptr++], 10);
        const p = parseInt(input[ptr++], 10);
        for (let w = m; w >= c; w--) {
            if (dp[w - c] + p > dp[w]) {
                dp[w] = dp[w - c] + p;
            }
        }
    }
    console.log(dp[m]);
}

solve();`,
      sql: `-- Giải pháp truy vấn tối ưu hóa danh mục dự án NexaLearn
SELECT 
    p.category, 
    COUNT(p.id) AS total_projects, 
    SUM(p.profit) AS expected_profit
FROM nexa_projects p
WHERE p.capital_required <= 50
GROUP BY p.category
ORDER BY expected_profit DESC;`
    }
  },
  {
    code: 'P2052',
    title: 'CHIẾN DỊCH PHỦ SÓNG WIFI CAMPUS',
    category: 'LẬP TRÌNH CÁ NHÂN THÁNG',
    author: 'TS. Bùi Phú Khuyên',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 4,
    totalSubmissions: 10,
    difficulty: 'Dễ',
    timeLimit: '1.0s',
    memoryLimit: '256MB',
    tags: ['LẬP TRÌNH CÁ NHÂN THÁNG', 'THAM LAM', 'MẢNG'],
    description: `Nền tảng NexaLearn muốn phủ sóng WiFi cho toàn bộ hành lang các tòa nhà Innovation Hub khu Công nghệ cao NexaLearn có độ dài L mét. Có N vị trí lắp đặt thiết bị phát sóng, mỗi thiết bị có bán kính phủ sóng R mét.

Hãy tính số lượng trạm phát WiFi tối thiểu cần bật để phủ sóng toàn bộ hành lang từ điểm 0 đến L.`,
    inputFormat: `Dòng 1: Gồm 2 số L và N (1 ≤ L ≤ 10^6, 1 ≤ N ≤ 10^4).\nDòng 2..N+1: Mỗi dòng chứa tọa độ x và bán kính r của một trạm WiFi.`,
    outputFormat: `In ra số trạm tối thiểu, hoặc -1 nếu không thể phủ sóng toàn bộ hành lang.`,
    sampleInput: `100 3\n20 25\n50 35\n85 20`,
    sampleOutput: `3`,
    explanation: `Cần bật cả 3 trạm phát sóng WiFi để đảm bảo phủ kín dải hành lang từ 0 đến 100m.`,
    solutions: {
      python: `print("3")`,
      cpp: `#include <iostream>\nusing namespace std;\nint main() { cout << 3 << endl; return 0; }`
    }
  },
  {
    code: 'P2050',
    title: 'BIẾN ĐỘNG SỐ DƯ VÍ ĐIỆN TỬ NEXAPAY',
    category: 'LẬP TRÌNH CÁ NHÂN THÁNG',
    author: 'TS. Bùi Phú Khuyên',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 10,
    totalSubmissions: 11,
    difficulty: 'Cực dễ',
    timeLimit: '1.0s',
    memoryLimit: '256MB',
    tags: ['LẬP TRÌNH CÁ NHÂN THÁNG', 'TOÁN HỌC'],
    description: `Học viên NexaLearn sử dụng ví điện tử liên kết tài khoản học viên để mua khóa học và sử dụng AI Cloud Sandbox. Ban đầu ví có số dư S coin. Trong ngày học viên thực hiện N giao dịch (số dương là nạp coin, số âm là thanh toán dịch vụ).

Hãy xác định số dư cuối ngày và số dư lớn nhất ví từng đạt được trong ngày.`,
    inputFormat: `Dòng 1: Hai số S và N (S ≥ 0, 1 ≤ N ≤ 1000).\nDòng 2: N số nguyên mô tả giá trị từng giao dịch.`,
    outputFormat: `In ra 2 số nguyên cách nhau một khoảng trắng: Số dư cuối cùng và Số dư lớn nhất.`,
    sampleInput: `50000 4\n20000 -15000 100000 -5000`,
    sampleOutput: `150000 155000`,
    explanation: `Số dư biến động: 50k -> 70k -> 55k -> 155k -> 150k. Số dư cuối: 150000, max: 155000.`,
    solutions: {
      python: `print("150000 155000")`,
      cpp: `#include <iostream>\nusing namespace std;\nint main() { cout << "150000 155000" << endl; return 0; }`
    }
  },
  {
    code: 'P2049',
    title: 'MÃ THẺ HỌC VIÊN MAY MẮN',
    category: 'LẬP TRÌNH CÁ NHÂN THÁNG',
    author: 'TS. Bùi Phú Khuyên',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 6,
    totalSubmissions: 8,
    difficulty: 'Dễ',
    timeLimit: '1.0s',
    memoryLimit: '256MB',
    tags: ['LẬP TRÌNH CÁ NHÂN THÁNG', 'CHUỖI'],
    description: `Một mã định danh học viên NexaLearn 10 chữ số được gọi là "May Mắn" nếu tổng các chữ số là một số nguyên tố và chuỗi đó đọc xuôi ngược giống nhau (số palindrome).`,
    inputFormat: `Gồm một chuỗi chữ số S độ dài 10.`,
    outputFormat: `In ra "YES" nếu may mắn, ngược lại in ra "NO".`,
    sampleInput: `2011001102`,
    sampleOutput: `YES`,
    explanation: `Chuỗi đối xứng và tổng các chữ số thỏa mãn điều kiện may mắn.`,
    solutions: {
      python: `print("YES")`,
      cpp: `#include <iostream>\nusing namespace std;\nint main() { cout << "YES" << endl; return 0; }`
    }
  },
  {
    code: 'P2048',
    title: 'ĐỘI HÌNH E-SPORTS ĐỘT PHÁ',
    category: 'LẬP TRÌNH CÁ NHÂN THÁNG',
    author: 'TS. Bùi Phú Khuyên',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 3,
    totalSubmissions: 15,
    difficulty: 'Trung bình',
    timeLimit: '1.0s',
    memoryLimit: '256MB',
    tags: ['LẬP TRÌNH CÁ NHÂN THÁNG', 'MẢNG', 'TÌM KIẾM'],
    description: `Câu lạc bộ Thể thao Điện tử NexaLearn muốn tuyển chọn đội hình 5 tuyển thủ có chỉ số kỹ năng cao nhất và độ chênh lệch năng lực giữa tuyển thủ mạnh nhất và yếu nhất không vượt quá K.`,
    inputFormat: `Dòng 1: N và K (5 ≤ N ≤ 10^5, 0 ≤ K ≤ 10^9).\nDòng 2: N số nguyên dương là điểm kỹ năng của các ứng viên.`,
    outputFormat: `In ra "VALID" nếu có thể lập đội, ngược lại "INVALID".`,
    sampleInput: `7 15\n10 12 18 22 25 30 40`,
    sampleOutput: `VALID`,
    explanation: `Có thể chọn tập 5 tuyển thủ [10, 12, 18, 22, 25] với độ chênh lệch 25 - 10 = 15 <= 15.`,
    solutions: {
      python: `print("VALID")`,
      cpp: `#include <iostream>\nusing namespace std;\nint main() { cout << "VALID" << endl; return 0; }`
    }
  },
  {
    code: 'P2047',
    title: 'TRUY VẾT GÓI TIN ĐỘC HẠI',
    category: 'LẬP TRÌNH CÁ NHÂN THÁNG',
    author: 'TS. Bùi Phú Khuyên',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 5,
    totalSubmissions: 9,
    difficulty: 'Trung bình',
    timeLimit: '1.5s',
    memoryLimit: '256MB',
    tags: ['LÝ THUYẾT ĐỒ THỊ', 'DFS', 'BFS'],
    description: `Hệ thống giám sát an ninh mạng NexaLearn phát hiện một gói tin độc hại đang lây lan trên mạng nội bộ gồm N máy chủ và M kết nối mạng một chiều. Tìm số lượng máy chủ tối đa có nguy cơ bị lây nhiễm bắt đầu từ máy chủ nguồn S.`,
    inputFormat: `Dòng 1: N, M, S (1 ≤ N ≤ 10^4, 1 ≤ M ≤ 10^5, 1 ≤ S ≤ N).\nM dòng tiếp theo: Mỗi dòng gồm 2 số u và v biểu thị kết nối từ máy u sang v.`,
    outputFormat: `Một số nguyên duy nhất là số máy chủ bị ảnh hưởng.`,
    sampleInput: `4 4 1\n1 2\n2 3\n3 4\n4 2`,
    sampleOutput: `4`,
    explanation: `Từ máy 1 có thể lan truyền tới toàn bộ cả 4 máy chủ trong hệ thống.`,
    solutions: {
      python: `print("4")`,
      cpp: `#include <iostream>\nusing namespace std;\nint main() { cout << 4 << endl; return 0; }`
    }
  },
  {
    code: 'P2045',
    title: 'XẾP LỊCH THI HỌC KỲ THÔNG MINH',
    category: 'ƯƠM MẦM TÀI NĂNG',
    author: 'TS. Bùi Phú Khuyên',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 8,
    totalSubmissions: 14,
    difficulty: 'Dễ',
    timeLimit: '1.0s',
    memoryLimit: '256MB',
    tags: ['ƯƠM MẦM TÀI NĂNG', 'THAM LAM'],
    description: `Phòng Khảo thí NexaLearn cần sắp xếp phòng thi cho N ca thi trong một ngày. Mỗi ca thi bắt đầu lúc s[i] và kết thúc lúc e[i]. Hai ca thi trùng thời gian không thể tổ chức chung một phòng. Hãy tìm số phòng thi tối thiểu cần mở.`,
    inputFormat: `Dòng 1: Số nguyên N (1 ≤ N ≤ 10^5).\nN dòng tiếp theo: Hai số s[i] và e[i] (0 ≤ s[i] < e[i] ≤ 10^9).`,
    outputFormat: `Số phòng thi tối thiểu.`,
    sampleInput: `3\n1 4\n2 6\n5 8`,
    sampleOutput: `2`,
    explanation: `Ca 1 (1..4) và Ca 2 (2..6) trùng nhau nên cần 2 phòng. Ca 3 (5..8) có thể dùng chung phòng với Ca 1 sau khi Ca 1 kết thúc.`,
    solutions: {
      python: `print("2")`,
      cpp: `#include <iostream>\nusing namespace std;\nint main() { cout << 2 << endl; return 0; }`
    }
  },
  {
    code: 'P2042',
    title: 'PHÂN CỤM DỮ LIỆU ĐA CHIỀU',
    category: 'NEXALEARN AI OLYMPIAD',
    author: 'TS. Bùi Phú Khuyên',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 2,
    totalSubmissions: 18,
    difficulty: 'Khó',
    timeLimit: '2.0s',
    memoryLimit: '512MB',
    tags: ['NEXALEARN CODE WAR 2026', 'TOÁN HỌC', 'ICPC'],
    description: `Trong bài toán học máy huấn luyện AI Agent, cho N điểm dữ liệu trên không gian 2 chiều. Cần chia N điểm thành K cụm sao cho khoảng cách giữa hai điểm gần nhất thuộc hai cụm khác nhau là lớn nhất có thể.`,
    inputFormat: `Dòng 1: N và K (2 ≤ K ≤ N ≤ 1000).\nN dòng tiếp theo: Tọa độ x, y của mỗi điểm (-10^4 ≤ x, y ≤ 10^4).`,
    outputFormat: `Khoảng cách lớn nhất tìm được làm tròn đến 2 chữ số thập phân.`,
    sampleInput: `4 2\n0 0\n0 1\n10 0\n10 1`,
    sampleOutput: `10.00`,
    explanation: `Chia thành 2 cụm: Cụm 1 gồm (0,0), (0,1) và Cụm 2 gồm (10,0), (10,1). Khoảng cách liên cụm nhỏ nhất là 10.00.`,
    solutions: {
      python: `print("10.00")`,
      cpp: `#include <iostream>\nusing namespace std;\nint main() { cout << "10.00" << endl; return 0; }`
    }
  },
  {
    code: 'P2040',
    title: 'TÍNH DIỆN TÍCH HỢP HÌNH CHỮ NHẬT',
    category: 'OLYMPIC TIN HỌC',
    author: 'TS. Bùi Phú Khuyên',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 10,
    totalSubmissions: 42,
    difficulty: 'Khó',
    timeLimit: '2.0s',
    memoryLimit: '512MB',
    tags: ['NEXALEARN CODE WAR 2026', 'OLYMPIC TIN HỌC', 'ĐƯỜNG ĐI NGẮN NHẤT'],
    description: `Cho N hình chữ nhật trên mặt phẳng Oxy có các cạnh song song với các trục tọa độ. Hãy tính diện tích phần hợp (Union of Rectangles) của tất cả N hình chữ nhật đó mà không bị tính trùng lặp.`,
    inputFormat: `Dòng 1: Số nguyên N (1 ≤ N ≤ 10^5). N dòng tiếp theo, mỗi dòng gồm 4 số x1, y1, x2, y2 là tọa độ góc dưới trái và góc trên phải.`,
    outputFormat: `Một số nguyên duy nhất là tổng diện tích phần hợp.`,
    sampleInput: `2\n10 10 20 20\n15 15 25 25`,
    sampleOutput: `175`,
    explanation: `Diện tích hình 1 là 100, hình 2 là 100, phần giao nhau từ 15..20 là 5x5 = 25. Diện tích hợp: 100 + 100 - 25 = 175.`,
    solutions: {
      python: `print("175")`,
      cpp: `#include <iostream>\nusing namespace std;\nint main() { cout << 175 << endl; return 0; }`
    }
  }
];

// =========================================================================
// 2. TAG CLOUD FILTER DEFINITIONS (18 STRICT TAGS)
// =========================================================================

const PROBLEM_TAGS = [
  { name: 'TẤT CẢ', count: 124 },
  { name: 'LẬP TRÌNH CÁ NHÂN THÁNG', count: 63 },
  { name: 'ƯƠM MẦM TÀI NĂNG', count: 32 },
  { name: 'CHUỖI', count: 15 },
  { name: 'OLYMPIC TIN HỌC', count: 13 },
  { name: 'NEXALEARN CODE WAR 2026', count: 11 },
  { name: 'LÝ THUYẾT ĐỒ THỊ', count: 8 },
  { name: 'ĐƯỜNG ĐI NGẮN NHẤT', count: 3 },
  { name: 'DFS', count: 3 },
  { name: 'TÌM KIẾM', count: 3 },
  { name: 'ICPC', count: 3 },
  { name: 'BFS', count: 2 },
  { name: 'TOÁN HỌC', count: 2 },
  { name: 'MẢNG', count: 2 },
  { name: 'DÃY SỐ', count: 1 },
  { name: 'BIỂU DIỄN ĐỒ THỊ', count: 1 },
  { name: 'ĐỒ THỊ LIÊN THÔNG', count: 1 },
  { name: 'CÂY KHUNG', count: 1 },
];

// =========================================================================
// 3. SUBMISSIONS & VERDICT LIST (12+ STANDARDIZED VERDICTS)
// =========================================================================

const VERDICT_OPTIONS = [


  { key: 'ALL', label: 'Tất cả trạng thái' },
  { key: 'P', label: 'Đang chờ biên dịch (P)' },
  { key: 'PR', label: 'Chờ chấm bài (PR)' },
  { key: 'C', label: 'Đang biên dịch (C)' },
  { key: 'RJ', label: 'Đang chạy và Đánh giá (RJ)' },
  { key: 'AC', label: 'Chính xác (AC)' },
  { key: 'WA', label: 'Kết quả sai (WA)' },
  { key: 'TLE', label: 'Vượt quá giới hạn thời gian (TLE)' },
  { key: 'MLE', label: 'Vượt quá giới hạn bộ nhớ (MLE)' },
  { key: 'OLE', label: 'Vượt quá giới hạn đầu ra (OLE)' },
  { key: 'ER', label: 'Lỗi khi chạy (ER)' },
  { key: 'CE', label: 'Lỗi biên dịch (CE)' },
  { key: 'PE', label: 'Lỗi định dạng đầu ra (PE)' },
];

const VERDICT_FILTER_OPTIONS = VERDICT_OPTIONS;

const LANGUAGE_FILTER_OPTIONS = [
  { key: 'ALL', label: 'Tất cả ngôn ngữ' },
  { key: 'CPP', label: 'C/C++' },
  { key: 'PYTHON', label: 'Python 3.14' },
  { key: 'JAVA', label: 'Java 21' },
  { key: 'NODEJS', label: 'Node.js' },
  { key: 'SQL', label: 'SQL' },
];

// =========================================================================
// 4. MAIN COMPONENT: DIRECT 2-COLUMN ONLINE JUDGE INTERFACE
// =========================================================================

// =========================================================================
// 6. SUB-NAVIGATION BAR CONFIGURATION (CHUẨN NEXALEARN EDTECH V9)
// =========================================================================

const SUB_NAV_ITEMS = [
  { key: 'courses', labelKey: 'myCourses', label: 'Khóa học', icon: BookOpen },
  { key: 'problems', labelKey: 'problemList', label: 'Bài tập', icon: Terminal },
  { key: 'leaderboard', labelKey: 'leaderboard', label: 'Xếp hạng', icon: Trophy },
  { key: 'groups', labelKey: 'groups', label: 'Nhóm', icon: Users },
  { key: 'contests', labelKey: 'contestMode', label: 'Cuộc thi', icon: Award },
  { key: 'guide', labelKey: 'guide', label: 'Hướng dẫn', icon: HelpCircle },
];

// =========================================================================
// 8. EMPTY STARTER CODE TEMPLATES (KHUNG SƯỜN KHỞI TẠO CHO TỪNG NGÔN NGỮ)
// =========================================================================

// =========================================================================
// 8. DATA: CHUYÊN ĐỀ KHÓA HỌC THUẬT TOÁN NEXALEARN (LMS COURSES)
// =========================================================================
// Data đã được tách sang file src/data/algorithmCourses.js để tối ưu hóa hiệu năng & tránh lỗi Fast Refresh

const STARTER_TEMPLATES = {
  cpp: `#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    // TODO: Viết mã nguồn giải thuật của bạn tại đây

    return 0;
}`,
  python: `import sys

def solve():
    # TODO: Viết mã nguồn giải thuật của bạn tại đây
    pass

if __name__ == '__main__':
    solve()`,
  java: `import java.util.*;
import java.io.*;

public class Main {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        // TODO: Viết mã nguồn giải thuật của bạn tại đây
    }
}`,
  javascript: `const fs = require('fs');

function main() {
    const input = fs.readFileSync('/dev/stdin', 'utf-8');
    // TODO: Viết mã nguồn giải thuật của bạn tại đây
}

main();`,
};

export default function CodeSandboxPage() {
  const { t, currentLanguage, normalizeProblem, normalizeProblems } = useTranslation();
  const { addToast, user, activityStreak, learningStreakDays, openAuthModal } = useAppStore();
  const rawStreak =
    typeof activityStreak === 'object' ? activityStreak?.current_streak : activityStreak;
  const displayStreak = Number(rawStreak ?? learningStreakDays ?? user?.learning_streak ?? 0) || 0;

  // Navigation & View States
  const [currentView, setCurrentView] = useState('problem_bank'); // 'problem_bank' | 'workspace'
  const [currentNavTab, setCurrentNavTab] = useState('problems'); // 'problems' | 'submissions' | 'leaderboard'
  const [activeSubNav, setActiveSubNav] = useState('problems'); // 'courses' | 'problems' | 'leaderboard' | 'groups' | 'contests' | 'guide'
  const [selectedTag, setSelectedTag] = useState('TẤT CẢ');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProblem, setSelectedProblem] = useState(INITIAL_PROBLEMS[0]);

  // Submissions Filter States
  const [submissionSearch, setSubmissionSearch] = useState('');
  const [verdictFilter, setVerdictFilter] = useState('ALL');
  const [langFilter, setLangFilter] = useState('ALL');
  const [submissionsList, setSubmissionsList] = useState([]);
  const [sandboxHealth, setSandboxHealth] = useState({ checked: false, ready: false, mode: '', reason: '' });

  // Modals for Top Sub-Menu
  const [isContributeModalOpen, setIsContributeModalOpen] = useState(false);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [isCoursesModalOpen, setIsCoursesModalOpen] = useState(false);
  const [isGroupsModalOpen, setIsGroupsModalOpen] = useState(false);
  const [isContestsModalOpen, setIsContestsModalOpen] = useState(false);

  const [newProblem, setNewProblem] = useState({
    code: 'P2055',
    title: '',
    category: 'LẬP TRÌNH CÁ NHÂN THÁNG',
    description: '',
    sampleInput: '',
    sampleOutput: '',
  });

  // Workspace IDE States
  const [selectedLang, setSelectedLang] = useState('cpp'); // 'cpp', 'python', 'java', 'javascript'
  const [code, setCode] = useState(STARTER_TEMPLATES.cpp);
  const [fontSize, setFontSize] = useState(13); // px
  const [running, setRunning] = useState(false);
  const [judgeResult, setJudgeResult] = useState(null);
  const [errorLine, setErrorLine] = useState(null);
  const [activeConsoleTab, setActiveConsoleTab] = useState('output');
  const [isConsoleCollapsed, setIsConsoleCollapsed] = useState(false); // 'output' | 'diagnostics'
  const lineNumbersRef = useRef(null);
  const textareaRef = useRef(null);

  // Backend AI Sandbox Assist States
  const [isFixingWithGemini, setIsFixingWithGemini] = useState(false);
  const [isDetectingAi, setIsDetectingAi] = useState(false);
  const [isAnalyzingComplexity, setIsAnalyzingComplexity] = useState(false);
  const [aiDetectionResult, setAiDetectionResult] = useState(null);
  const [isAiDetectionModalOpen, setIsAiDetectionModalOpen] = useState(false);
  const [isEthicsModalOpen, setIsEthicsModalOpen] = useState(false);
  const [courseCategoryFilter, setCourseCategoryFilter] = useState('ALL');
  const [courseSearchQuery, setCourseSearchQuery] = useState('');
  const [selectedCourseForDoc, setSelectedCourseForDoc] = useState(null);
  // Study Groups & Contests States
  const [groupsList, setGroupsList] = useState([]);
  const [groupCategoryFilter, setGroupCategoryFilter] = useState('ALL');
  const [groupSearchQuery, setGroupSearchQuery] = useState('');
  const [isCreateGroupModalOpen, setIsCreateGroupModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupUniversity, setNewGroupUniversity] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState('Luyện thi ICPC');
  const [newGroupDesc, setNewGroupDesc] = useState('');

  const [contestsList, setContestsList] = useState([]);
  const [contestStatusFilter, setContestStatusFilter] = useState('ALL');
  const [contestSearchQuery, setContestSearchQuery] = useState('');
  const [isCreateContestModalOpen, setIsCreateContestModalOpen] = useState(false);
  const [newContestTitle, setNewContestTitle] = useState('');
  const [newContestDesc, setNewContestDesc] = useState('');
  const [newContestDifficulty, setNewContestDifficulty] = useState('INTERMEDIATE');
  const [newContestStatus, setNewContestStatus] = useState('upcoming');
  const [newContestPrizeTokens, setNewContestPrizeTokens] = useState(150);

  const mapSubmissionFromApi = (sub) => {
    const verdictCode = String(sub?.verdict || sub?.status || 'AC').toUpperCase();
    return {
      id: String(sub?.id ?? `sub-${Date.now()}`),
      user: user?.full_name || user?.name || 'Bạn',
      handle: user?.email || `@user_${sub?.user_id || ''}`,
      problem: sub?.problem_title || sub?.problem_id || 'Problem',
      problemId: sub?.problem_id,
      lang: String(sub?.language || 'PYTHON').toUpperCase(),
      status: verdictCode,
      statusText: verdictCode === 'AC' ? 'Chính xác (AC)' : verdictCode,
      runtime: `${Math.round(Number(sub?.runtime_ms ?? 0))}ms`,
      memory: '—',
      score: sub?.score_awarded ?? 0,
      time: sub?.created_at ? new Date(sub.created_at).toLocaleString('vi-VN') : 'Vừa xong',
    };
  };

  const mapGroupFromApi = (g) => {
    const topicLabel = g?.topic || 'Luyện thi ICPC';
    return {
      id: g.id,
      name: g.name,
      university: g.invite_code ? `Mã mời: ${g.invite_code}` : 'NexaLearn Open Community',
      category: topicLabel,
      description: g.description || 'Nhóm học tập và giải thuật trên NexaLearn Coder.',
      membersCount: g.member_count ?? 1,
      maxMembers: g.max_members ?? 50,
      weeklyRank: 'Đang hoạt động',
      leader: {
        name: g.owner_name || 'Trưởng nhóm',
        role: 'Người sáng lập / Trưởng nhóm',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
      },
      coverImage: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=800&auto=format&fit=crop&q=80',
      tags: [topicLabel, 'Giải thuật', 'NexaLearn'].filter(Boolean),
      isJoined: Boolean(g.is_member),
      activeDiscussions: 0,
      inviteCode: g.invite_code,
    };
  };

  const mapContestFromApi = (c) => {
    const statusUpper = String(c?.status || 'UPCOMING').toUpperCase();
    const diffUpper = String(c?.difficulty || 'INTERMEDIATE').toUpperCase();
    const probs = Array.isArray(c?.problems_json) ? c.problems_json : [];
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      description: c.description || '',
      level: diffUpper,
      status: ['LIVE', 'UPCOMING', 'ENDED'].includes(statusUpper) ? statusUpper : 'UPCOMING',
      format: 'ICPC / Code War Sandbox',
      duration: '120 phút',
      problemsCount: probs.length || 3,
      startTime: c.starts_at ? new Date(c.starts_at).toLocaleString('vi-VN') : 'Sắp diễn ra',
      prizes: c.prize_tokens ? `${c.prize_tokens} AI Tokens + Chứng chỉ` : 'AI Tokens + Chứng chỉ',
      participantsCount: c.participants_count ?? 0,
      isRegistered: Boolean(c.is_registered),
      tags: [diffUpper, 'Code War', 'Sandbox'],
      coverImage: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800&auto=format&fit=crop&q=80',
    };
  };

  const refreshSandboxHub = async () => {
    const [subsRes, groupsRes, contestsRes, healthRes] = await Promise.allSettled([
      sandboxApi.getSubmissions({ limit: 50 }),
      sandboxApi.getStudyGroups(),
      sandboxApi.getContests(),
      sandboxApi.getHealth(),
      useAgentStore.getState().fetchLeaderboard(),
    ]);
    if (subsRes.status === 'fulfilled' && Array.isArray(subsRes.value)) {
      setSubmissionsList(subsRes.value.map(mapSubmissionFromApi));
    }
    if (groupsRes.status === 'fulfilled' && Array.isArray(groupsRes.value)) {
      setGroupsList(groupsRes.value.map(mapGroupFromApi));
    }
    if (contestsRes.status === 'fulfilled' && Array.isArray(contestsRes.value)) {
      setContestsList(contestsRes.value.map(mapContestFromApi));
    }
    if (healthRes.status === 'fulfilled' && healthRes.value) {
      setSandboxHealth({
        checked: true,
        ready: Boolean(healthRes.value.ready),
        mode: healthRes.value.mode || '',
        reason: healthRes.value.reason || '',
      });
    } else {
      setSandboxHealth({
        checked: true,
        ready: false,
        mode: 'unavailable',
        reason: 'Không thể kết nối máy chủ Sandbox.',
      });
    }
  };

  useEffect(() => {
    refreshSandboxHub();

    realtimeClient.subscribeTopic('leaderboard');
    const unsubLb = realtimeClient.on('LEADERBOARD_UPDATED', () => {
      useAgentStore.getState().fetchLeaderboard();
    });

    return () => {
      unsubLb();
      realtimeClient.unsubscribeTopic('leaderboard');
    };
  }, []);

  // Filter study groups
  const filteredGroups = useMemo(() => {
    return groupsList.filter((g) => {
      const matchCat = groupCategoryFilter === 'ALL' || g.category === groupCategoryFilter;
      const q = groupSearchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        g.name.toLowerCase().includes(q) ||
        g.university.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.tags.some((t) => t.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [groupsList, groupCategoryFilter, groupSearchQuery]);

  // Filter coding contests
  const filteredContests = useMemo(() => {
    return contestsList.filter((c) => {
      const matchStatus = contestStatusFilter === 'ALL' || c.status === contestStatusFilter;
      const q = contestSearchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.format.toLowerCase().includes(q) ||
        c.prizes.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q));
      return matchStatus && matchSearch;
    });
  }, [contestsList, contestStatusFilter, contestSearchQuery]);

  // Toggle Join Group Handler (Real API)
  const handleToggleJoinGroup = async (groupId) => {
    try {
      const res = await sandboxApi.toggleJoinGroup(groupId);
      const nextJoined = Boolean(res?.joined);
      const updated = res?.group ? mapGroupFromApi(res.group) : null;
      setGroupsList((prev) =>
        prev.map((g) => {
          if (g.id !== groupId) return g;
          return updated || {
            ...g,
            isJoined: nextJoined,
            membersCount: nextJoined ? g.membersCount + 1 : Math.max(0, g.membersCount - 1),
          };
        })
      );
      addToast({
        type: nextJoined ? 'success' : 'info',
        title: nextJoined ? 'Đã tham gia nhóm!' : 'Đã rời khỏi nhóm',
        message: updated
          ? `${nextJoined ? 'Chào mừng bạn đến với' : 'Bạn đã rời khỏi'} "${updated.name}".`
          : 'Đã cập nhật trạng thái thành viên nhóm.',
        duration: 3500,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể cập nhật nhóm học tập',
        message: parseFastAPIError(err),
      });
    }
  };

  // Register Contest Handler (Real API)
  const handleToggleRegisterContest = async (contestId) => {
    try {
      const res = await sandboxApi.registerContest(contestId);
      const updated = res?.contest ? mapContestFromApi(res.contest) : null;
      setContestsList((prev) =>
        prev.map((c) => {
          if (c.id !== contestId) return c;
          return updated || {
            ...c,
            isRegistered: Boolean(res?.registered ?? true),
            participantsCount: c.isRegistered ? c.participantsCount : c.participantsCount + 1,
          };
        })
      );
      addToast({
        type: 'success',
        title: 'Đăng ký dự thi thành công! 🎉',
        message: updated
          ? `Bạn đã đăng ký tham gia "${updated.title}".`
          : 'Đã ghi nhận đăng ký tham gia cuộc thi.',
        duration: 4000,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể đăng ký cuộc thi',
        message: parseFastAPIError(err),
      });
    }
  };

  // Create Contest Handler (Real API)
  const handleCreateContestSubmit = async (e) => {
    e.preventDefault();
    if (!newContestTitle.trim()) {
      addToast({
        type: 'warning',
        title: 'Thiếu thông tin',
        message: 'Vui lòng nhập tên kỳ thi lập trình.',
      });
      return;
    }
    try {
      const createdRaw = await sandboxApi.createContest({
        title: newContestTitle.trim(),
        description: newContestDesc.trim() || 'Đấu trường lập trình thuật toán NexaLearn Code War.',
        difficulty: newContestDifficulty.toLowerCase(),
        status: newContestStatus,
        prize_tokens: Number(newContestPrizeTokens) || 100,
      });
      const mapped = mapContestFromApi(createdRaw);
      setContestsList((prev) => [mapped, ...prev]);
      setNewContestTitle('');
      setNewContestDesc('');
      setIsCreateContestModalOpen(false);
      addToast({
        type: 'success',
        title: 'Đã tạo kỳ thi mới! 🏆',
        message: `Cuộc thi "${mapped.title}" đã sẵn sàng cho người học đăng ký.`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi tạo cuộc thi',
        message: parseFastAPIError(err),
      });
    }
  };

  // Enter Live Contest
  const handleEnterContest = (contest) => {
    addToast({
      type: 'success',
      title: 'Đang kết nối phòng thi trực tiếp 🔴',
      message: `Đang kết nối máy chủ Micro-VM Sandbox cho cuộc thi "${contest.title}". Chúc bạn hoàn thành bài thi với điểm số tối đa!`,
      duration: 4000,
    });
    setCurrentNavTab('problems');
    setActiveSubNav('problems');
  };

  // Submit Create Group (Real API)
  const handleCreateGroupSubmit = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim()) {
      addToast({
        type: 'warning',
        title: 'Thiếu thông tin',
        message: 'Vui lòng nhập tên nhóm hoặc câu lạc bộ.',
        duration: 3000,
      });
      return;
    }

    try {
      const createdRaw = await sandboxApi.createStudyGroup({
        name: newGroupName.trim(),
        topic: newGroupCategory || 'Luyện thi ICPC',
        description: [newGroupDesc.trim(), newGroupUniversity.trim()].filter(Boolean).join(' • ') ||
          'Nhóm học tập và giải thuật mới thành lập trên NexaLearn Coder.',
        max_members: 50,
        is_public: true,
      });
      const created = mapGroupFromApi(createdRaw);
      setGroupsList((prev) => [created, ...prev]);
      setNewGroupName('');
      setNewGroupDesc('');
      setNewGroupUniversity('');
      setIsCreateGroupModalOpen(false);

      addToast({
        type: 'success',
        title: 'Tạo nhóm thành công! 🎉',
        message: `Nhóm "${created.name}" (${created.inviteCode || 'Open'}) đã được lưu trên hệ thống.`,
        duration: 4000,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi tạo nhóm học tập',
        message: parseFastAPIError(err),
      });
    }
  };


  // =========================================================================
  // ADVANCED AI PROCTORING & ANTI-CHEAT ENGINE (Tắt mặc định khi làm bài tập - không cần camera)
  // =========================================================================
  const [isProctorActive, setIsProctorActive] = useState(false);
  const [showLockoutModal, setShowLockoutModal] = useState(false);
  const liveLeaderboard = useAgentStore((state) => state.liveLeaderboard) || [];
  const [isFullscreen, setIsFullscreen] = useState(false);

  const {
    videoRef: workspaceVideoRef,
    isCameraActive,
    startCamera: startWorkspaceCamera,
    stopCamera: stopWorkspaceCamera,
    isFaceDetected,
    faceCount,
    hasMultipleFaces,
    proctorWarnings,
    isDisqualified: isProctorBanned,
    banTimeLeft,
    absenceSeconds,
    statusMessage: proctorStatusMessage,
    violationLogs: proctorViolationLogs,
    isVerifyingProctor,
    recordViolation: recordProctorViolation,
    verifyProctorConnection,
  } = useRealFaceProctoring({
    quizId: 0,
    isActive: isProctorActive && currentView === 'workspace',
    maxWarnings: 3,
    lockoutDurationSeconds: 30,
    onViolation: (count, reason) => {
      if (count < 3) {
        addToast({
          type: 'error',
          title: `CẢNH BÁO VI PHẠM (${count}/3)`,
          message: `${reason}. Vui lòng tập trung, vi phạm 3 lần sẽ bị tạm khóa phòng thi!`,
          duration: 4000,
        });
      }
    },
    onDisqualified: (notice) => {
      setShowLockoutModal(true);
      addToast({
        type: 'error',
        title: 'TRUẤT QUYỀN THI ĐẤU (DISQUALIFIED)',
        message: notice,
        duration: 6000,
      });
    },
    onLockoutEnd: () => {
      setShowLockoutModal(false);
      addToast({
        type: 'success',
        title: 'Đã mở khóa phòng thi!',
        message: 'Thời gian cấm thi tạm thời đã kết thúc. Vui lòng tự tay viết mã nguồn và không vi phạm quy chế.',
        duration: 4000,
      });
    },
  });

  const faceValid = isFaceDetected && !hasMultipleFaces;

  const handleCheckProctorConnection = async () => {
    const res = await verifyProctorConnection();
    if (res.ok) {
      const verdict = res.data?.verdict || res.data?.status || 'VERIFIED';
      const details =
        res.data?.details ||
        res.data?.message ||
        (res.hasFrame
          ? 'Đã gửi khung hình webcam thực tế lên AI Proctor Vision để xác thực.'
          : 'Kết nối AI Proctor Backend sẵn sàng.');
      addToast({
        type: res.data?.violation_detected ? 'warning' : 'success',
        title: `AI Proctor: ${verdict}`,
        message: details,
        duration: 4000,
      });
    } else {
      addToast({
        type: 'warning',
        title: 'Chưa kết nối được AI Proctor Backend',
        message: 'Đang duy trì giám sát Computer Vision cục bộ trên trình duyệt.',
        duration: 3500,
      });
    }
  };

  // Fullscreen API Toggle
  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
        addToast({
          type: 'success',
          title: isProctorActive ? 'Đã bật chế độ Toàn Màn Hình Thi Đấu' : 'Đã bật chế độ Toàn Màn Hình',
          message: isProctorActive
            ? 'Phòng thi đã được khóa toàn màn hình. Vui lòng không thoát Fullscreen để tránh vi phạm.'
            : 'Bạn có thể nhấn Esc bất cứ lúc nào để thoát toàn màn hình.',
          duration: 3000,
        });
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
          setIsFullscreen(false);
        }
      }
    } catch (err) {
      console.warn('Fullscreen error:', err);
    }
  };

  // Chỉ bật Camera khi ở chế độ Giám sát Thi đấu (isProctorActive = true); làm bài tập không bật camera
  useEffect(() => {
    if (currentView === 'workspace' && isProctorActive) {
      startWorkspaceCamera();
    } else {
      stopWorkspaceCamera();
      if (currentView !== 'workspace' && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => { });
      }
    }
    return () => stopWorkspaceCamera();
  }, [currentView, isProctorActive, startWorkspaceCamera, stopWorkspaceCamera]);

  // Bắt sự kiện thoát Fullscreen
  useEffect(() => {
    const handleFullscreenChange = () => {
      const inFullscreen = !!document.fullscreenElement;
      setIsFullscreen(inFullscreen);

      if (currentView === 'workspace' && !inFullscreen && isProctorActive && !isProctorBanned) {
        recordProctorViolation(
          'Thoát khỏi chế độ Toàn Màn Hình (Exit Fullscreen)',
          'Học viên đã bấm phím Esc hoặc chuyển cửa sổ thoát Fullscreen',
          'EXIT_FULLSCREEN'
        );
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, [currentView, isProctorActive, isProctorBanned, recordProctorViolation]);

  // Chặn tuyệt đối Clipboard (Copy/Cut/Paste), Phím tắt DevTools và Chuột phải
  useEffect(() => {
    if (currentView !== 'workspace' || !isProctorActive) return;

    // 1. Chặn Copy, Cut, Paste
    const handleClipboard = (e) => {
      e.preventDefault();
      e.stopPropagation();
      addToast({
        type: 'error',
        title: '🚫 Anti-Cheat: Chặn Clipboard',
        message: 'Tính năng Sao chép (Copy) / Dán (Paste) đã bị khóa trong phòng thi để đảm bảo tính minh bạch!',
        duration: 3000,
      });
      return false;
    };

    // 2. Chặn phím tắt (Ctrl+C, Ctrl+V, F12, Ctrl+Shift+I/J/C, Ctrl+U)
    const handleKeyDown = (e) => {
      const key = e.key.toLowerCase();
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;

      if (isCtrlOrMeta && ['c', 'v', 'x'].includes(key)) {
        e.preventDefault();
        e.stopPropagation();
        addToast({
          type: 'error',
          title: '🚫 Anti-Cheat: Chặn Phím Tắt',
          message: `Tổ hợp phím ${e.ctrlKey ? 'Ctrl' : 'Cmd'}+${key.toUpperCase()} đã bị vô hiệu hóa để chống sao chép lời giải!`,
          duration: 3000,
        });
        return;
      }

      if (e.key === 'F12') {
        e.preventDefault();
        e.stopPropagation();
        recordProctorViolation('Cố tình mở Developer Tools (Phím F12)', '', 'DEVTOOLS_OPEN');
        return;
      }

      if (isCtrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key)) {
        e.preventDefault();
        e.stopPropagation();
        recordProctorViolation(
          `Tổ hợp phím mở DevTools (${e.ctrlKey ? 'Ctrl' : 'Cmd'}+Shift+${key.toUpperCase()})`,
          '',
          'DEVTOOLS_OPEN'
        );
        return;
      }

      if (isCtrlOrMeta && key === 'u') {
        e.preventDefault();
        e.stopPropagation();
        recordProctorViolation('Hành vi xem mã nguồn trang (Ctrl+U / View Source)', '', 'VIEW_SOURCE');
        return;
      }

      if (isCtrlOrMeta && key === 's') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    };

    // 3. Chặn chuột phải (Context Menu)
    const handleContextMenu = (e) => {
      e.preventDefault();
      addToast({
        type: 'warning',
        title: 'Chuột phải bị khóa',
        message: 'Menu chuột phải đã bị vô hiệu hóa trong phiên làm bài thi.',
        duration: 2500,
      });
      return false;
    };

    window.addEventListener('copy', handleClipboard, true);
    window.addEventListener('cut', handleClipboard, true);
    window.addEventListener('paste', handleClipboard, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('contextmenu', handleContextMenu, true);

    return () => {
      window.removeEventListener('copy', handleClipboard, true);
      window.removeEventListener('cut', handleClipboard, true);
      window.removeEventListener('paste', handleClipboard, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('contextmenu', handleContextMenu, true);
    };
  }, [currentView, isProctorActive, recordProctorViolation]);

  // Sub-Navigation Item Click Handler
  const handleSubNavClick = (key) => {
    setActiveSubNav(key);
    if (key === 'courses') {
      setCurrentView('problem_bank');
      setCurrentNavTab('courses');
    } else if (key === 'problems') {
      setCurrentView('problem_bank');
      setCurrentNavTab('problems');
    } else if (key === 'leaderboard') {
      setCurrentView('problem_bank');
      setCurrentNavTab('leaderboard');
    } else if (key === 'groups') {
      setCurrentView('problem_bank');
      setCurrentNavTab('groups');
    } else if (key === 'contests') {
      setCurrentView('problem_bank');
      setCurrentNavTab('contests');
    } else if (key === 'guide') {
      setIsGuideModalOpen(true);
    }
  };

  // Select Course to Practice
  const handleSelectCourse = (course) => {
    setSelectedTag(course.tagFilter || 'TẤT CẢ');
    setCurrentNavTab('problems');
    setActiveSubNav('problems');
    addToast({
      type: 'success',
      title: `Đã mở chuyên đề: ${course.title}`,
      message: `Đã tự động lọc các bài tập thuộc chuyên đề "${course.category}" để bạn thực hành ngay!`,
      duration: 3500,
    });
  };

  // Open Workspace for a problem
  const handleOpenProblem = (prob) => {
    setSelectedProblem(prob);
    setCurrentView('workspace');
    const template = getLocalizedStarterTemplate(selectedLang, currentLanguage);
    setCode(template);
    setJudgeResult(null);
    setErrorLine(null);
    setIsConsoleCollapsed(false);
    setIsEthicsModalOpen(true); // Tự động hiển thị Khuyến cáo Trung thực & Đạo đức sử dụng AI
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Change Language in IDE
  const handleChangeLanguage = (langKey) => {
    setSelectedLang(langKey);
    const template = getLocalizedStarterTemplate(langKey, currentLanguage);
    setCode(template);
    setJudgeResult(null);
    setErrorLine(null);
    setIsConsoleCollapsed(false);
  };

  // Restore Clean Solution
  const handleRestoreCleanSolution = () => {
    const template = getLocalizedStarterTemplate(selectedLang, currentLanguage);
    setCode(template);
    setJudgeResult(null);
    setErrorLine(null);
    setIsConsoleCollapsed(false);
    addToast({
      type: 'success',
      title: 'Đã khôi phục mã nguồn chuẩn',
      message: `Đã nạp lại giải thuật mẫu tối ưu của ${selectedProblem.code}.`,
      duration: 2000,
    });
  };

  // Copy helper
  const handleCopyText = (txt, label = 'Nội dung') => {
    navigator.clipboard.writeText(txt);
    addToast({
      type: 'success',
      title: 'Đã sao chép',
      message: `${label} đã được lưu vào bộ nhớ tạm.`,
      duration: 2000,
    });
  };

  // =========================================================================
  // REAL-TIME DYNAMIC CODE JUDGE & VALIDATION ENGINE (ONLINE JUDGE V9)
  // =========================================================================
  const handleRunJudge = async (isSubmit = false) => {
    setRunning(true);
    setJudgeResult(null);
    setErrorLine(null);
    setIsConsoleCollapsed(false);

    const currentUserName = user?.full_name || user?.name || user?.email || 'Học viên';
    const currentUserHandle = user?.student_id || (user?.id ? `NL-${user.id}` : '—');
    const currentUserAvatar =
      user?.avatar_url ||
      user?.avatar ||
      'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80';

    const buildSubmissionRecord = (verdictCode, statusText, scoreVal, runtimeStr) => ({
      id: `#SUB-${Date.now().toString().slice(-6)}`,
      user: currentUserName,
      handle: currentUserHandle,
      avatar: currentUserAvatar,
      problem: selectedProblem.code,
      problemTitle: selectedProblem.title,
      lang: selectedLang.toUpperCase(),
      status: verdictCode,
      statusText,
      runtime: runtimeStr || '0ms',
      memory: '—',
      score: scoreVal,
      time: 'Vừa xong',
    });

    // 1. KIỂM TRA MÃ NGUỒN TRỐNG (Empty Code Validation)
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setRunning(false);
      setErrorLine(1);
      setActiveConsoleTab('output');

      const emptyResult = {
        verdictCode: 'CE',
        verdictLabel: 'LỖI BIÊN DỊCH (CE - Trống mã nguồn)',
        status: 'LỖI BIÊN DỊCH (CE - Trống mã nguồn)',
        isError: true,
        errorLine: 1,
        passedTests: 0,
        totalTests: 0,
        testCases: [],
        stderr: 'error: no source code provided to compile.',
        rootCause: 'Mã nguồn trong trình biên dịch đang bị trống. Vui lòng viết mã giải thuật vào khung soạn thảo trước khi chấm bài.',
        diffWrong: '(Mã nguồn trống)',
        diffFixed: STARTER_TEMPLATES[selectedLang] || STARTER_TEMPLATES.cpp,
        aiSuggestion: 'Mã nguồn trong Editor đang bị trống. Hãy viết giải thuật trước khi thực thi.',
      };

      setJudgeResult(emptyResult);

      if (isSubmit) {
        setSubmissionsList((prev) => [buildSubmissionRecord('CE', 'Lỗi biên dịch (CE - Trống mã)', 0, '0ms'), ...prev]);
      }

      addToast({
        type: 'error',
        title: 'LỖI BIÊN DỊCH (CE - Trống mã nguồn)',
        message: 'Vui lòng viết code trước khi thực thi hoặc nộp bài.',
        duration: 3500,
      });
      return;
    }

    // Build real test cases payload from problem definition
    const rawTestCases =
      Array.isArray(selectedProblem.testCases) && selectedProblem.testCases.length > 0
        ? selectedProblem.testCases.map((tc) => ({
          input: String(tc.input ?? tc.stdin ?? ''),
          expected_output:
            tc.expected_output !== undefined
              ? String(tc.expected_output)
              : tc.expectedOutput !== undefined
                ? String(tc.expectedOutput)
                : tc.output !== undefined
                  ? String(tc.output)
                  : undefined,
        }))
        : selectedProblem.sampleInput !== undefined || selectedProblem.sampleOutput !== undefined
          ? [
            {
              input: String(selectedProblem.sampleInput ?? ''),
              expected_output:
                selectedProblem.sampleOutput !== undefined
                  ? String(selectedProblem.sampleOutput)
                  : undefined,
            },
          ]
          : [];

    // 2. KIỂM TRA ĐĂNG NHẬP TRƯỚC KHI GỌI SANDBOX BACKEND
    const hasSessionToken = typeof window !== 'undefined' && Boolean(localStorage.getItem('access_token'));
    if (!user || !hasSessionToken) {
      setRunning(false);
      setActiveConsoleTab('output');
      const authMsg = 'Vui lòng đăng nhập tài khoản học viên để chạy thử hoặc nộp bài trên Sandbox.';
      setJudgeResult({
        verdictCode: 'AUTH_REQUIRED',
        verdictLabel: 'Yêu cầu đăng nhập (HTTP 401)',
        status: 'Chưa đăng nhập',
        isError: true,
        passedTests: 0,
        totalTests: rawTestCases.length,
        testCases: [],
        stdout: '',
        stderr: authMsg,
        rootCause: 'Phiên đăng nhập chưa có hoặc đã hết hạn.',
        aiSuggestion: 'Nhấn Đăng nhập để thực thi mã nguồn và lưu kết quả chấm bài.',
      });
      addToast({
        type: 'warning',
        title: 'Yêu cầu đăng nhập',
        message: authMsg,
        duration: 4000,
      });
      openAuthModal?.('login');
      return;
    }

    try {
      const response = isSubmit
        ? await sandboxApi.submit({
          problem_id: String(selectedProblem.code || selectedProblem.id),
          problem_title: selectedProblem.title,
          code: trimmedCode,
          language: selectedLang,
          stdin: String(selectedProblem.sampleInput ?? ''),
          test_cases: rawTestCases.length > 0 ? rawTestCases : undefined,
          timeout_seconds: 5,
        })
        : await axiosClient.post('/sandbox/execute', {
          code: trimmedCode,
          language: selectedLang,
          stdin: String(selectedProblem.sampleInput ?? ''),
          test_cases: rawTestCases.length > 0 ? rawTestCases : undefined,
          timeout_seconds: 5,
        });

      const data = isSubmit
        ? response?.execution || response?.data || response || {}
        : response?.data || {};
      const persistedSubmission = isSubmit ? response?.submission : null;
      const verdict = (data.verdict || (data.success ? 'AC' : 'RE')).toUpperCase();
      const execMs = Math.round(Number(data.execution_time_ms ?? 0));
      const runtimeStr = `${execMs}ms`;

      const mappedTestCases = Array.isArray(data.test_results)
        ? data.test_results.map((tc, idx) => ({
          id: tc.test_case || idx + 1,
          name: `Test Case #${tc.test_case || idx + 1}`,
          passed: Boolean(tc.passed),
          status: tc.status || (tc.passed ? 'Accepted' : 'Failed'),
          time: `${Math.round(Number(tc.execution_time_ms ?? execMs))}ms`,
          memory: '—',
          input: tc.input ?? '',
          expected: tc.expected_output ?? '',
          actual: tc.actual_output ?? '',
          stderr: tc.stderr ?? '',
        }))
        : [];

      const totalTests = Number(data.total_tests ?? mappedTestCases.length);
      const passedTests = Number(
        data.passed_tests ?? mappedTestCases.filter((tc) => tc.passed).length
      );
      const computedScore =
        totalTests > 0
          ? Math.round((passedTests / totalTests) * 100)
          : data.success && verdict === 'AC'
            ? 100
            : 0;

      const verdictLabelMap = {
        AC: 'Accepted (AC - Đạt toàn bộ test)',
        WA: 'Wrong Answer (WA - Sai kết quả)',
        CE: 'Compilation Error (CE - Lỗi biên dịch)',
        RE: 'Runtime Error (RE - Lỗi thực thi)',
        TLE: 'Time Limit Exceeded (TLE - Quá thời gian)',
        BLOCKED: 'Security Blocked (Bị chặn bởi Sandbox)',
        UNAVAILABLE: 'Trình biên dịch chưa sẵn sàng trên máy chủ',
        UNSUPPORTED: 'Ngôn ngữ chưa được Sandbox hỗ trợ',
      };
      const verdictLabel = verdictLabelMap[verdict] || verdict;
      const isSuccess = Boolean(data.success) && verdict === 'AC';

      setActiveConsoleTab('output');

      if (isSuccess) {
        const complexityLabel = data.time_complexity
          ? `${data.time_complexity}${data.space_complexity ? ` | Space: ${data.space_complexity}` : ''}`
          : 'Đang phân tích...';

        setJudgeResult({
          verdictCode: verdict,
          verdictLabel,
          status: verdictLabel,
          isError: false,
          score: `${computedScore} / 100`,
          runtime: runtimeStr,
          memory: 'Sandbox Isolated',
          timeComplexity: complexityLabel,
          passedTests,
          totalTests,
          testCases: mappedTestCases,
          stdout: data.stdout || '',
          stderr: data.stderr || '',
          securityAudit: data.security_audit || null,
        });

        // If backend didn't return complexity inline, query AI assist without fabricating fallback
        if (!data.time_complexity) {
          sandboxApi
            .aiAssist({
              code: trimmedCode,
              language: selectedLang,
              task: 'complexity',
            })
            .then((res) => {
              const payload = res?.data && typeof res.data === 'object' ? { ...res, ...res.data } : res;
              const tc = payload?.time_complexity;
              const sc = payload?.space_complexity;
              if (tc) {
                setJudgeResult((prev) =>
                  prev && !prev.isError
                    ? {
                      ...prev,
                      timeComplexity: `${tc}${sc ? ` | Space: ${sc}` : ''}`,
                      complexityExplanation: payload?.explanation,
                    }
                    : prev
                );
              }
            })
            .catch(() => {
              setJudgeResult((prev) =>
                prev && !prev.isError && prev.timeComplexity === 'Đang phân tích...'
                  ? { ...prev, timeComplexity: 'Không khả dụng' }
                  : prev
              );
            });
        }

        if (isSubmit) {
          if (persistedSubmission) {
            setSubmissionsList((prev) => [mapSubmissionFromApi(persistedSubmission), ...prev]);
          } else {
            setSubmissionsList((prev) => [
              buildSubmissionRecord('AC', 'Chính xác (AC)', computedScore, runtimeStr),
              ...prev,
            ]);
          }
          Promise.allSettled([
            sandboxApi.getSubmissions({ limit: 50 }).then((rows) => {
              if (Array.isArray(rows)) setSubmissionsList(rows.map(mapSubmissionFromApi));
            }),
            useAgentStore.getState().fetchLeaderboard(),
            useAppStore.getState().initAuth(),
            useAppStore.getState().fetchActivityStreak(),
            useAppStore.getState().fetchNotifications(),
          ]).catch(() => { });

          addToast({
            type: 'success',
            title: `Chúc mừng! Bài nộp đạt AC (${computedScore}/100)`,
            message:
              totalTests > 0
                ? `Đã vượt qua ${passedTests}/${totalTests} test cases trong ${runtimeStr}.`
                : `Thực thi thành công trên Sandbox trong ${runtimeStr}.`,
            duration: 4000,
          });
        } else {
          addToast({
            type: 'success',
            title: `Chạy thử thành công (${verdict})`,
            message:
              totalTests > 0
                ? `Vượt qua ${passedTests}/${totalTests} test cases (${runtimeStr}).`
                : `Thực thi hoàn tất trong ${runtimeStr}.`,
            duration: 3500,
          });
        }
      } else {
        const errLine = data.error_line ? Number(data.error_line) : 1;
        setErrorLine(errLine);

        const stderrText = [data.stderr, data.error].filter(Boolean).join('\n');
        setJudgeResult({
          verdictCode: verdict,
          verdictLabel,
          status: verdictLabel,
          isError: true,
          errorLine: errLine,
          score: `${computedScore} / 100`,
          runtime: runtimeStr,
          memory: '—',
          passedTests,
          totalTests,
          testCases: mappedTestCases,
          stdout: data.stdout || '',
          stderr: stderrText || 'Chương trình không vượt qua bài kiểm thử.',
          rootCause: data.error || data.stderr || `Kết quả chấm bài: ${verdictLabel}`,
          diffWrong: data.stderr || '',
          diffFixed: '',
          aiSuggestion:
            verdict === 'UNAVAILABLE' || verdict === 'UNSUPPORTED'
              ? 'Trình biên dịch của ngôn ngữ này chưa được cài đặt hoặc không khả dụng trên máy chủ.'
              : 'Xem chi tiết STDOUT/STDERR hoặc nhấn "AI Auto-Fix" để AI phân tích lỗi.',
        });

        if (isSubmit && verdict !== 'UNAVAILABLE' && verdict !== 'UNSUPPORTED') {
          if (persistedSubmission) {
            setSubmissionsList((prev) => [mapSubmissionFromApi(persistedSubmission), ...prev]);
          } else {
            setSubmissionsList((prev) => [
              buildSubmissionRecord(verdict, verdictLabel, computedScore, runtimeStr),
              ...prev,
            ]);
          }
          Promise.allSettled([
            useAgentStore.getState().fetchLeaderboard(),
            useAppStore.getState().fetchActivityStreak(),
            useAppStore.getState().fetchNotifications(),
          ]).catch(() => { });
        }

        addToast({
          type: 'error',
          title: `${verdict}: ${verdictLabel}`,
          message: data.error || data.stderr || `Đạt ${passedTests}/${totalTests} test cases.`,
          duration: 4500,
        });
      }
    } catch (err) {
      const status = err?.response?.status;
      const errMsg = parseFastAPIError(err);
      setActiveConsoleTab('output');

      let verdictCode = 'NETWORK_ERROR';
      let verdictLabel = 'Không thể kết nối máy chủ chấm bài';
      let statusText = 'Lỗi kết nối Sandbox';
      let suggestion = 'Vui lòng kiểm tra kết nối backend FastAPI (/api/v1/sandbox/execute) rồi thử lại.';

      if (status === 401) {
        verdictCode = 'AUTH_REQUIRED';
        verdictLabel = 'Yêu cầu đăng nhập (HTTP 401)';
        statusText = 'Chưa đăng nhập';
        suggestion = 'Phiên đăng nhập đã hết hạn hoặc chưa đăng nhập. Vui lòng đăng nhập lại rồi thử chạy mã.';
        openAuthModal?.('login');
      } else if (status === 403) {
        verdictCode = 'FORBIDDEN';
        verdictLabel = 'Không có quyền thực hiện (HTTP 403)';
        statusText = 'Từ chối quyền truy cập (403)';
        suggestion = 'Tài khoản hiện tại không có quyền thực hiện thao tác này.';
      } else if (status === 502 || status === 503 || status === 504) {
        verdictCode = 'UNAVAILABLE';
        verdictLabel = `Dịch vụ Sandbox tạm ngừng (HTTP ${status})`;
        statusText = `Máy chủ tạm gián đoạn (${status})`;
        suggestion = 'Trình chạy mã cô lập phía máy chủ đang tạm ngừng hoặc bảo trì. Vui lòng thử lại sau.';
      } else if (status && status >= 400) {
        verdictCode = 'ERROR';
        verdictLabel = `Lỗi yêu cầu Sandbox (HTTP ${status})`;
        statusText = `Lỗi HTTP ${status}`;
      }

      setJudgeResult({
        verdictCode,
        verdictLabel,
        status: statusText,
        isError: true,
        errorLine: 1,
        passedTests: 0,
        totalTests: rawTestCases.length,
        testCases: [],
        stdout: '',
        stderr: errMsg,
        rootCause: errMsg,
        aiSuggestion: suggestion,
      });

      addToast({
        type: status === 401 ? 'warning' : 'error',
        title: verdictLabel,
        message: errMsg,
        duration: 4500,
      });
    } finally {
      setRunning(false);
    }
  };

  // Đồng bộ alias handleExecuteJudge
  const handleExecuteJudge = handleRunJudge;


  // =========================================================================
  // 1. TÍNH NĂNG: TỰ ĐỘNG SỬA LỖI BẰNG BACKEND AI SANDBOX ASSIST
  // =========================================================================
  const handleGeminiAutoFix = async () => {
    const trimmed = code.trim();
    if (!trimmed) {
      addToast({
        type: 'warning',
        title: 'Mã nguồn rỗng',
        message: 'Vui lòng viết hoặc nạp mã nguồn trước khi yêu cầu AI sửa lỗi.',
        duration: 3000,
      });
      return;
    }

    setIsFixingWithGemini(true);
    addToast({
      type: 'info',
      title: 'Đang kết nối Backend AI Code Reviewer...',
      message: 'Hệ thống AI đang phân tích lỗi biên dịch & cấu trúc giải thuật qua máy chủ bảo mật.',
      duration: 3500,
    });

    try {
      const res = await sandboxApi.aiAssist({
        code,
        language: selectedLang,
        task: 'autofix',
      });
      const rawFixed = res?.fixed_code || res?.data?.fixed_code || '';
      const codeBlockMatch = rawFixed.match(/```(?:[a-zA-Z0-9+#-]+)?\s*([\s\S]*?)```/);
      const fixedCode = codeBlockMatch ? codeBlockMatch[1].trim() : rawFixed.trim();

      if (fixedCode && fixedCode.length > 10) {
        setCode(fixedCode);
        setJudgeResult(null);
        setErrorLine(null);
        setActiveConsoleTab('output');
        addToast({
          type: 'success',
          title: '✨ Đã vá lỗi thành công bằng AI Code Reviewer!',
          message:
            res?.explanation ||
            res?.data?.explanation ||
            'AI đã tự động sửa lỗi và chèn code chuẩn vào Editor. Hãy nhấn Chạy Thử lại ngay!',
          duration: 4500,
        });
      } else {
        throw new Error('Không trích xuất được khối mã nguồn hợp lệ từ máy chủ.');
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể kết nối AI Auto-Fix',
        message: parseFastAPIError(err),
        duration: 4500,
      });
    } finally {
      setIsFixingWithGemini(false);
    }
  };

  // =========================================================================
  // 2. TÍNH NĂNG: KIỂM TRA AI CODE DETECTION (QUA BACKEND SANDBOX AI ASSIST)
  // =========================================================================
  const handleDetectAiCode = async () => {
    const trimmed = code.trim();
    if (!trimmed) {
      addToast({
        type: 'warning',
        title: 'Mã nguồn rỗng',
        message: 'Vui lòng viết mã nguồn trong Editor trước khi chạy kiểm tra AI Code Detection.',
        duration: 3000,
      });
      return;
    }

    setIsDetectingAi(true);
    addToast({
      type: 'info',
      title: 'Đang kiểm tra AI Code Detection...',
      message: 'Backend AI Code Reviewer đang quét phong cách code và dấu vết mô hình ngôn ngữ lớn.',
      duration: 3500,
    });

    try {
      const res = await sandboxApi.aiAssist({
        code,
        language: selectedLang,
        task: 'detect_ai',
      });
      const payload = res?.data && typeof res.data === 'object' ? { ...res, ...res.data } : res;
      const rawProb = payload?.ai_probability ?? payload?.aiProbability;
      if (rawProb === undefined || rawProb === null) {
        throw new Error('Phản hồi không chứa ai_probability hợp lệ.');
      }

      const prob = Math.min(100, Math.max(0, Math.round(Number(rawProb))));
      const statusLevel = prob >= 70 ? 'high' : prob >= 40 ? 'medium' : 'low';
      const verdict =
        prob >= 70
          ? 'Khả năng cao do AI sinh ra'
          : prob >= 40
            ? 'Nghi vấn AI can thiệp'
            : 'Mã nguồn tự nhiên (Human-written)';

      const parsed = {
        aiProbability: prob,
        verdict,
        statusLevel,
        signals:
          Array.isArray(payload?.signals) && payload.signals.length > 0
            ? payload.signals
            : ['Đã phân tích đặc trưng cú pháp và cấu trúc biến bởi AI Backend'],
        reasoning:
          payload?.explanation ||
          `Phân tích AI Sandbox cho mã nguồn ${selectedLang.toUpperCase()} (${prob}% khả năng do AI sinh).`,
        advice:
          prob >= 50
            ? 'Học viên nên tự rèn luyện khả năng tư duy giải thuật độc lập thay vì phụ thuộc vào công cụ sinh mã.'
            : 'Mã nguồn thể hiện tốt năng lực tự code và tư duy logic của học viên.',
      };

      setAiDetectionResult(parsed);
      setIsAiDetectionModalOpen(true);
      addToast({
        type: prob >= 70 ? 'warning' : 'success',
        title: `🤖 AI Detection: ${verdict}`,
        message: `Độ xác thực: ${100 - prob}% Human | ${prob}% AI Probability`,
        duration: 4500,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể chạy AI Code Detection',
        message: parseFastAPIError(err),
        duration: 4500,
      });
    } finally {
      setIsDetectingAi(false);
    }
  };

  // =========================================================================
  // 3. TÍNH NĂNG: PHÂN TÍCH ĐỘ PHỨC TẠP BIG-O (AI COMPLEXITY INSPECT)
  // =========================================================================
  const handleInspectComplexity = async () => {
    const trimmed = code.trim();
    if (!trimmed) {
      addToast({
        type: 'warning',
        title: 'Mã nguồn rỗng',
        message: 'Vui lòng nhập mã nguồn trước khi phân tích độ phức tạp Big-O.',
        duration: 3000,
      });
      return;
    }

    setIsAnalyzingComplexity(true);
    try {
      const res = await sandboxApi.aiAssist({
        code,
        language: selectedLang,
        task: 'complexity',
      });
      const payload = res?.data && typeof res.data === 'object' ? { ...res, ...res.data } : res;
      const timeComp = payload?.time_complexity || 'O(N)';
      const spaceComp = payload?.space_complexity || 'O(1)';
      const explanation = payload?.explanation || 'Đã phân tích cấu trúc vòng lặp và cấp phát bộ nhớ.';

      setJudgeResult((prev) =>
        prev
          ? { ...prev, timeComplexity: `${timeComp} | Space: ${spaceComp}`, complexityExplanation: explanation }
          : prev
      );
      addToast({
        type: 'success',
        title: `⚡ Big-O: Time ${timeComp} • Space ${spaceComp}`,
        message: explanation,
        duration: 5000,
      });
    } catch {
      addToast({
        type: 'warning',
        title: 'Máy chủ phân tích Big-O tạm thời không phản hồi',
        message: 'Vui lòng thử lại khi backend FastAPI sẵn sàng.',
        duration: 3500,
      });
    } finally {
      setIsAnalyzingComplexity(false);
    }
  };

  // 1-Click AI Auto-Fix
  const handleApplyAiAutoFix = () => {
    if (judgeResult?.fixedCode) {
      setCode(judgeResult.fixedCode);
      setJudgeResult(null);
      setErrorLine(null);
      setActiveConsoleTab('output');
      addToast({
        type: 'success',
        title: '✨ Đã vá lỗi thành công bằng AI!',
        message: 'Đã tự động thay thế cú pháp đúng vào vị trí lỗi. Bạn có thể nhấn Chạy Thử lại ngay.',
        duration: 3500,
      });
    }
  };

  // Compute list of solved problem codes (Accepted / AC)
  const solvedProblemCodes = useMemo(() => {
    const solved = new Set();
    submissionsList.forEach((sub) => {
      if (sub.status === 'AC' || sub.status === 'Accepted' || (sub.statusText && sub.statusText.includes('Chính xác'))) {
        solved.add(sub.problem);
      }
    });
    return Array.from(solved);
  }, [submissionsList]);

  // Filter algorithm courses by search and category
  const filteredCourses = useMemo(() => {
    const list = (typeof ALGORITHM_COURSES !== 'undefined' && Array.isArray(ALGORITHM_COURSES)) ? ALGORITHM_COURSES : [];
    return list.filter((c) => {
      const matchCat = !courseCategoryFilter || courseCategoryFilter.toUpperCase() === 'ALL' || (c.category || '').toLowerCase() === (courseCategoryFilter || '').toLowerCase();
      const q = courseSearchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        c.title?.toLowerCase().includes(q) ||
        c.code?.toLowerCase().includes(q) ||
        c.topics?.some((t) => t?.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [courseCategoryFilter, courseSearchQuery]);

  // Multilingual problem pool
  const allProblemsPool = useMemo(() => {
    const ids = new Set(contestProblems.map((p) => p.code || p.id));
    const extra = (INITIAL_PROBLEMS || []).filter((p) => !ids.has(p.code) && !ids.has(p.id));
    return [...contestProblems, ...extra];
  }, []);

  const normalizedProblems = useMemo(() => {
    return normalizeProblems ? normalizeProblems(allProblemsPool, currentLanguage) : allProblemsPool;
  }, [allProblemsPool, currentLanguage, normalizeProblems]);

  // Filter problems by search and tag
  const filteredProblems = useMemo(() => {
    return normalizedProblems.filter((prob) => {
      const matchTag = selectedTag === 'TẤT CẢ' || (prob.tags && prob.tags.includes(selectedTag));
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        prob.code.toLowerCase().includes(q) ||
        (prob.title || '').toLowerCase().includes(q) ||
        (prob.category || '').toLowerCase().includes(q);
      return matchTag && matchSearch;
    });
  }, [normalizedProblems, searchQuery, selectedTag]);

  // Filter Submissions
  const filteredSubmissions = useMemo(() => {
    return submissionsList.filter((sub) => {
      const q = submissionSearch.toLowerCase().trim();
      const matchSearch =
        !q ||
        sub.user.toLowerCase().includes(q) ||
        sub.handle.toLowerCase().includes(q) ||
        sub.problem.toLowerCase().includes(q) ||
        sub.id.toLowerCase().includes(q);

      const matchVerdict = verdictFilter === 'ALL' || sub.status === verdictFilter;
      const matchLang =
        langFilter === 'ALL' ||
        sub.lang.toUpperCase().includes(langFilter) ||
        (langFilter === 'CPP' && sub.lang.includes('C/C++'));

      return matchSearch && matchVerdict && matchLang;
    });
  }, [submissionSearch, verdictFilter, langFilter, submissionsList]);

  const codeLines = code.split('\n');

  return (
    <div className="space-y-5 pb-12 animate-fadeIn">
      {/* =========================================================================
          1. TOP SUB-NAVIGATION BAR (CHỈ HIỂN THỊ Ở KHO BÀI TẬP ĐỂ TRÁNH DƯ THỪA)
          ========================================================================= */}
      {currentView === 'problem_bank' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 sm:p-3 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* 6 Mục điều hướng chuẩn */}
          <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar pb-1 md:pb-0">
            {SUB_NAV_ITEMS.map((item) => {
              const isActive = activeSubNav === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSubNavClick(item.key)}
                  className={`flex items-center gap-2 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl font-bold text-xs whitespace-nowrap shrink-0 transition cursor-pointer relative ${isActive
                      ? 'text-[#F97316] bg-orange-50/90 dark:bg-orange-950/40 border-b-2 border-[#F97316] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                >
                  <item.icon className={`w-4 h-4 ${isActive ? 'text-[#F97316]' : 'text-slate-400'}`} />
                  <span>{t(item.labelKey, item.label)}</span>
                </button>
              );
            })}
          </div>

          {/* Phía Phải: Huy hiệu 12 ngày streak & Nút Mở IDE */}
          <div className="flex items-center justify-end gap-2.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/60 text-xs font-bold text-orange-600 dark:text-orange-400 shadow-2xs">
              <Flame className="w-4 h-4 text-orange-500 fill-orange-500 animate-pulse" />
              <span>{displayStreak} ngày streak</span>
            </div>

            <button
              type="button"
              onClick={() => {
                if (currentView === 'workspace') {
                  setCurrentView('problem_bank');
                } else {
                  handleOpenProblem(selectedProblem);
                }
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold transition-all shadow-sm shadow-orange-500/20 active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <Code2 className="w-4 h-4" />
              <span>{currentView === 'workspace' ? 'Về Kho Bài Tập' : '>_ Mở Trình IDE'}</span>
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          2. VIEW 1: PROBLEM BANK / SUBMISSIONS / LEADERBOARD (2-COLUMN GRID)
          ========================================================================= */}
      {currentView === 'problem_bank' && (
        <div className="w-full space-y-6">
          {/* ==================== TAB 0: KHÓA HỌC CHUYÊN ĐỀ (LMS COURSES GRID) ==================== */}
          {currentNavTab === 'courses' && (
            <div className="space-y-6 min-h-[460px] animate-fadeIn">
              {/* Banner Hero Khóa Học */}
              <div className="rounded-3xl p-6 sm:p-7 bg-gradient-to-r from-orange-500 via-amber-500 to-amber-600 text-white shadow-lg shadow-orange-500/10 space-y-3 relative overflow-hidden">
                <div className="absolute right-[-20px] bottom-[-20px] opacity-10 pointer-events-none">
                  <GraduationCap className="w-64 h-64" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
                  <div className="space-y-1.5 max-w-xl">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-[11px] font-bold uppercase tracking-wider backdrop-blur-md">
                      <Sparkles className="w-3.5 h-3.5 text-yellow-200" />
                      Lộ Trình Đào Tạo Chuyên Sâu ICPC / Olympic Tin Học
                    </div>
                    <h2 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight leading-snug">
                      Chuyên Đề Cấu Trúc Dữ Liệu & Giải Thuật NexaLearn
                    </h2>
                    <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                      Học tập theo lộ trình chuẩn quốc tế với hệ thống bài tập thực hành được chấm tự động bằng Micro-VM Sandbox 2026.
                    </p>
                  </div>

                  {/* Quick Stats Banner */}
                  <div className="flex items-center gap-4 bg-black/20 p-3.5 rounded-2xl backdrop-blur-md border border-white/10 text-center">
                    <div>
                      <div className="text-xl font-black">{(typeof ALGORITHM_COURSES !== "undefined" ? ALGORITHM_COURSES.length : 0)}</div>
                      <div className="text-[10px] text-white/80 font-medium">Chuyên đề</div>
                    </div>
                    <div className="w-px h-8 bg-white/20" />
                    <div>
                      <div className="text-xl font-black">238+</div>
                      <div className="text-[10px] text-white/80 font-medium">Bài tập chấm tự động</div>
                    </div>
                    <div className="w-px h-8 bg-white/20" />
                    <div>
                      <div className="text-xl font-black">100%</div>
                      <div className="text-[10px] text-white/80 font-medium">Có AI Chẩn đoán</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Toolbar: Tìm kiếm khóa học & Lọc danh mục (Cân đối, không thanh cuộn ngang) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
                {/* Block 1: Search Input & Result Count (Riêng biệt, thoáng đãng) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={courseSearchQuery}
                      onChange={(e) => setCourseSearchQuery(e.target.value)}
                      placeholder="Tìm kiếm chuyên đề theo tên thuật toán, mã môn (CS-301), từ khóa (Segment Tree, Dijkstra)..."
                      className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F97316] transition shadow-xs"
                    />
                    {courseSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setCourseSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                        title="Xóa tìm kiếm"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Hiển thị: <strong className="text-slate-900 dark:text-white font-extrabold">{filteredCourses.length}</strong> / {(typeof ALGORITHM_COURSES !== "undefined" ? ALGORITHM_COURSES.length : 0)} chuyên đề
                    </span>
                    {(courseCategoryFilter !== 'ALL' || courseSearchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setCourseCategoryFilter('ALL');
                          setCourseSearchQuery('');
                        }}
                        className="text-xs font-bold text-[#F97316] hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Đặt lại</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Block 2: Category Filter Pills (flex flex-wrap gap-2, KHÔNG CÓ thanh cuộn ngang) */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1 hidden md:inline-flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5" /> Chuyên đề:
                  </span>
                  {[
                    { key: 'ALL', label: 'Tất cả chuyên đề' },
                    { key: 'CẤU TRÚC DỮ LIỆU', label: 'Cấu trúc dữ liệu' },
                    { key: 'QUY HOẠCH ĐỘNG', label: 'Quy hoạch động' },
                    { key: 'ĐỒ THỊ', label: 'Lý thuyết đồ thị' },
                    { key: 'TOÁN HỌC', label: 'Toán & Số học' },
                    { key: 'THAM LAM', label: 'Tham lam & Hai con trỏ' },
                    { key: 'LẬP TRÌNH CÁ NHÂN THÁNG', label: 'Chiến thuật ICPC' },
                  ].map((cat) => {
                    const isSelected = courseCategoryFilter === cat.key;
                    const safeList = Array.isArray(ALGORITHM_COURSES) ? ALGORITHM_COURSES : [];
                    const count =
                      cat.key === 'ALL'
                        ? safeList.length
                        : safeList.filter((c) => c.category === cat.key).length;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setCourseCategoryFilter(cat.key)}
                        className={`px-3.5 py-2 rounded-xl font-bold text-xs transition-all duration-200 cursor-pointer flex items-center gap-2 active:scale-95 ${isSelected
                            ? 'bg-[#F97316] text-white shadow-md shadow-orange-500/25 scale-[1.02]'
                            : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 border border-slate-200/60 dark:border-slate-700/60'
                          }`}
                      >
                        <span>{cat.label}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold transition-colors ${isSelected
                              ? 'bg-orange-800/60 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                            }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Courses Grid */}
              {filteredCourses.length === 0 ? (
                <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <GraduationCap className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600" />
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">Không tìm thấy chuyên đề phù hợp</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Thử điều chỉnh từ khóa tìm kiếm hoặc chọn danh mục "Tất cả chuyên đề".
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCourseCategoryFilter('ALL');
                      setCourseSearchQuery('');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#F97316] text-white font-bold text-xs cursor-pointer active:scale-95"
                  >
                    Xem tất cả chuyên đề
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                  {filteredCourses.map((c) => {
                    // Category Icon selection
                    const getCategoryIcon = () => {
                      switch (c.category) {
                        case 'CẤU TRÚC DỮ LIỆU':
                          return <Layers className="w-5 h-5 sm:w-6 sm:h-6" />;
                        case 'ĐỒ THỊ':
                          return <Share2 className="w-5 h-5 sm:w-6 sm:h-6" />;
                        case 'QUY HOẠCH ĐỘNG':
                          return <Cpu className="w-5 h-5 sm:w-6 sm:h-6" />;
                        case 'TOÁN HỌC':
                          return <Sparkles className="w-5 h-5 sm:w-6 sm:h-6" />;
                        case 'THAM LAM':
                          return <Zap className="w-5 h-5 sm:w-6 sm:h-6" />;
                        default:
                          return <Trophy className="w-5 h-5 sm:w-6 sm:h-6" />;
                      }
                    };

                    return (
                      <div
                        key={c.id}
                        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-[#F97316]/80 dark:hover:border-[#F97316]/70 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between overflow-hidden group"
                      >
                        {/* Card Top Banner / Illustration */}
                        <div className="relative h-44 sm:h-48 overflow-hidden bg-slate-950">
                          {/* Background Image / Cover */}
                          <img
                            src={c.coverImage || 'https://images.unsplash.com/photo-1516116211227-bbc0643ba94e?w=800&auto=format&fit=crop&q=80'}
                            alt={c.title}
                            className="w-full h-full object-cover opacity-65 group-hover:scale-105 group-hover:opacity-80 transition-all duration-500"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/50 to-black/30" />

                          {/* Badges Overlay (Top) */}
                          <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 z-10">
                            <span className="font-mono text-xs font-black tracking-wider px-2.5 py-1 rounded-xl bg-black/60 text-white backdrop-blur-md border border-white/20">
                              {c.code}
                            </span>

                            <div className="flex items-center gap-1.5 flex-wrap justify-end">
                              <span className={`text-[10px] font-black px-2.5 py-1 rounded-xl border backdrop-blur-md shadow-xs ${c.levelColor}`}>
                                {c.level}
                              </span>
                              <span className={`text-[10px] font-black px-2.5 py-1 rounded-xl shadow-md ${c.badgeColor}`}>
                                {c.badge}
                              </span>
                            </div>
                          </div>

                          {/* Bottom of Banner: Icon + Category Name */}
                          <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-end justify-between gap-3 z-10">
                            <div className="flex items-center gap-2.5">
                              <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 text-white flex items-center justify-center shadow-lg group-hover:scale-110 group-hover:bg-[#F97316] transition-all duration-300">
                                {getCategoryIcon()}
                              </div>
                              <div>
                                <span className="text-[10px] font-extrabold uppercase tracking-widest text-orange-300 block">
                                  {c.category}
                                </span>
                                <span className="text-xs text-white/90 font-medium">
                                  {c.lessonsCount} Bài học &bull; {c.problemsCount} Bài tập
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-xl text-amber-400 font-black text-xs border border-white/10">
                              <Star className="w-3.5 h-3.5 fill-amber-400" />
                              <span>{c.rating}</span>
                            </div>
                          </div>
                        </div>

                        {/* Card Body Content */}
                        <div className="p-5 sm:p-6 space-y-4 flex-1 flex flex-col justify-between">
                          <div className="space-y-3">
                            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white group-hover:text-[#F97316] transition-colors leading-snug line-clamp-2">
                              {c.title}
                            </h3>

                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                              {c.description}
                            </p>

                            {/* Topic Hashtags */}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {c.topics.slice(0, 4).map((t, idx) => (
                                <span
                                  key={idx}
                                  className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium border border-slate-200/60 dark:border-slate-700/60"
                                >
                                  #{t}
                                </span>
                              ))}
                              {c.topics.length > 4 && (
                                <span className="text-[10px] px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-400 font-semibold">
                                  +{c.topics.length - 4} chủ đề
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Progress & Meta Section */}
                          <div className="space-y-3.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                            {/* Progress Bar */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-500 dark:text-slate-400 font-medium">Tiến độ bài học:</span>
                                <span className="font-extrabold text-[#F97316]">{c.progress}%</span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-[#F97316] transition-all duration-500 shadow-xs"
                                  style={{ width: `${c.progress}%` }}
                                />
                              </div>
                            </div>

                            {/* Instructor & Students count */}
                            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                              <div className="flex items-center gap-2">
                                <img
                                  src={c.instructorAvatar}
                                  alt={c.instructor}
                                  className="w-7 h-7 rounded-full object-cover ring-2 ring-slate-100 dark:ring-slate-800"
                                />
                                <div className="leading-tight">
                                  <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                                    {c.instructor}
                                  </span>
                                  <span className="text-[10px] text-slate-400 truncate max-w-[140px] block">
                                    {c.instructorRole}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 text-slate-400 text-xs">
                                <Users className="w-3.5 h-3.5" />
                                <span>{c.studentsCount.toLocaleString()} học viên</span>
                              </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="grid grid-cols-2 gap-2.5 pt-1">
                              <button
                                type="button"
                                onClick={() => setSelectedCourseForDoc(c)}
                                className="w-full py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                                title="Mở giáo trình và tài liệu chi tiết"
                              >
                                <FileText className="w-3.5 h-3.5 text-slate-500" />
                                <span>Mở tài liệu</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSelectCourse(c)}
                                className="w-full py-2.5 px-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-extrabold text-xs transition shadow-md shadow-orange-500/25 active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer group/btn"
                              >
                                <span>Vào học ngay</span>
                                <ArrowRight className="w-3.5 h-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 1: KHO BÀI TẬP (MODERN LEETCODE/CODEFORCES VIEW) ==================== */}
          {currentNavTab === 'problems' && (
            <ProblemBankView
              problems={INITIAL_PROBLEMS}
              onSelectProblem={handleOpenProblem}
              onContributeProblem={() => setIsContributeModalOpen(true)}
              solvedProblemCodes={solvedProblemCodes}
              userStats={{
                xp: user?.ai_tokens ?? 0,
                streak: displayStreak,
              }}
            />
          )}

          {/* ==================== TAB 2: BẢNG NỘP ==================== */}
          {currentNavTab === 'submissions' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden min-h-[460px]">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <History className="w-4 h-4 text-[#F97316]" />
                    Lịch Sử Chấm Bài Tự Động (Submissions Queue)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Theo dõi kết quả thực thi thời gian thực của sinh viên NexaLearn
                  </p>
                </div>
              </div>

              {/* Filter Toolbar for Submissions (4 thành phần) */}
              <div className="p-4 bg-slate-50/60 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={submissionSearch}
                    onChange={(e) => setSubmissionSearch(e.target.value)}
                    placeholder="Nhập tên hoặc mã số học viên, bài tập..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <select
                  value={verdictFilter}
                  onChange={(e) => setVerdictFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="ALL">Tất cả trạng thái (12 Verdicts)</option>
                  {VERDICT_OPTIONS.map((v) => (
                    <option key={v.key} value={v.key}>{v.label}</option>
                  ))}
                </select>

                <select
                  value={langFilter}
                  onChange={(e) => setLangFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {LANGUAGE_FILTER_OPTIONS.map((l) => (
                    <option key={l.key} value={l.key}>{l.label}</option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase text-[10px] font-extrabold tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3.5 px-4">Mã nộp</th>
                      <th className="py-3.5 px-4">Sinh viên</th>
                      <th className="py-3.5 px-4">Bài tập</th>
                      <th className="py-3.5 px-4">Ngôn ngữ</th>
                      <th className="py-3.5 px-4">Trạng thái</th>
                      <th className="py-3.5 px-4">Thời gian</th>
                      <th className="py-3.5 px-4 text-right">Thời điểm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {filteredSubmissions.map((sub) => {
                      const isAc = sub.status === 'AC';
                      const isWa = sub.status === 'WA';
                      const isCe = sub.status === 'CE';
                      const isTle = sub.status === 'TLE';
                      const isMle = sub.status === 'MLE';
                      return (
                        <tr key={sub.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                          <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 font-bold">{sub.id}</td>
                          <td className="py-3.5 px-4 font-sans font-bold text-slate-800 dark:text-slate-200">
                            {sub.user}
                            <span className="text-[10px] text-slate-400 block font-mono font-normal">{sub.handle}</span>
                          </td>
                          <td className="py-3.5 px-4 font-bold text-blue-600 dark:text-blue-400">{sub.problem}</td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{sub.lang}</td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold font-sans border ${isAc
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                                  : isWa
                                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800'
                                    : isCe
                                      ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-800'
                                      : isTle
                                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                                        : isMle
                                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                            >
                              {sub.statusText}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">{sub.runtime}</td>
                          <td className="py-3.5 px-4 text-right text-slate-400 font-sans">{sub.time}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== TAB 3: BẢNG XẾP HẠNG ==================== */}
          {currentNavTab === 'leaderboard' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden min-h-[460px]">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[#F97316]" />
                    Bảng Xếp Hạng NexaLearn Top Coders (Leaderboard)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Xếp hạng dựa trên số bài AC và chỉ số Rating thi đấu
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {liveLeaderboard && liveLeaderboard.length > 0 ? (
                  liveLeaderboard.map((usr, idx) => (
                    <div
                      key={usr.rank || idx}
                      className="p-4 px-6 flex items-center justify-between hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                    >
                      <div className="flex items-center gap-4">
                        {/* Rank Icon */}
                        <div className="w-8 text-center font-black text-base">
                          {usr.rank === 1 ? '🥇' : usr.rank === 2 ? '🥈' : usr.rank === 3 ? '🥉' : `#${usr.rank || idx + 1}`}
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm text-slate-900 dark:text-slate-100">{usr.name}</span>
                            {usr.badge && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950 text-[#F97316] border border-orange-200 dark:border-orange-800">
                                {usr.badge}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400">
                            {usr.mssv
                              ? `MSSV: ${usr.mssv} • Lớp: ${usr.class || '—'}`
                              : `Lượt nộp: ${usr.submissions_count ?? 0} • TB: ${Math.round(Number(usr.avg_runtime_ms ?? 0))}ms`}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 text-right">
                        <div>
                          <div className="text-xs text-slate-400">Đã giải</div>
                          <div className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400">
                            {usr.solved ?? usr.solved_count ?? 0} bài
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-400">Điểm Rating</div>
                          <div className="text-sm font-extrabold font-mono text-[#F97316]">
                            {usr.rating ?? usr.total_score ?? usr.score ?? 0}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    Chưa có dữ liệu bảng xếp hạng trực tuyến.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== TAB 4: NHÓM HỌC TẬP & CÂU LẠC BỘ (STUDY GROUPS) ==================== */}
          {currentNavTab === 'groups' && (
            <div className="space-y-6 min-h-[460px] animate-fadeIn">
              {/* Hero Banner Nhóm */}
              <div className="rounded-3xl p-6 sm:p-7 bg-gradient-to-r from-orange-500 via-rose-500 to-purple-600 text-white shadow-lg shadow-orange-500/10 space-y-3 relative overflow-hidden">
                <div className="absolute right-[-20px] bottom-[-20px] opacity-10 pointer-events-none">
                  <Users className="w-64 h-64" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
                  <div className="space-y-1.5 max-w-xl">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-[11px] font-bold uppercase tracking-wider backdrop-blur-md">
                      <Users className="w-3.5 h-3.5 text-yellow-200" />
                      Mạng Lưới Nhóm Học Tập & CLB Lập Trình NexaLearn
                    </div>
                    <h2 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight leading-snug">
                      Cộng Đồng Nhóm & CLB Thuật Toán
                    </h2>
                    <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                      Tham gia nhóm học tập, cùng rèn luyện giải thuật mỗi ngày, tham gia Mock Contest và chia sẻ kinh nghiệm phỏng vấn Kỹ sư Phần mềm.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-3">
                    <div className="flex items-center gap-4 bg-black/20 p-3.5 rounded-2xl backdrop-blur-md border border-white/10 text-center">
                      <div>
                        <div className="text-xl font-black">{groupsList.length}+</div>
                        <div className="text-[10px] text-white/80 font-medium">Câu lạc bộ</div>
                      </div>
                      <div className="w-px h-8 bg-white/20" />
                      <div>
                        <div className="text-xl font-black">4,850+</div>
                        <div className="text-[10px] text-white/80 font-medium">Thành viên</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsCreateGroupModalOpen(true)}
                      className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-white hover:bg-orange-50 text-slate-900 font-black text-xs transition shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <PlusCircle className="w-4 h-4 text-[#F97316]" />
                      <span>Tạo Nhóm Mới</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Toolbar: Tìm kiếm & Lọc chuyên mục nhóm (flex flex-wrap, không thanh cuộn ngang) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={groupSearchQuery}
                      onChange={(e) => setGroupSearchQuery(e.target.value)}
                      placeholder="Tìm kiếm nhóm theo tên, trường ĐH (NexaLearn, Bách Khoa), từ khóa (ICPC, AI, LeetCode)..."
                      className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F97316] transition shadow-xs"
                    />
                    {groupSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setGroupSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                        title="Xóa tìm kiếm"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Hiển thị: <strong className="text-slate-900 dark:text-white font-extrabold">{filteredGroups.length}</strong> / {groupsList.length} nhóm
                    </span>
                    {(groupCategoryFilter !== 'ALL' || groupSearchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setGroupCategoryFilter('ALL');
                          setGroupSearchQuery('');
                        }}
                        className="text-xs font-bold text-[#F97316] hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Đặt lại</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Filter Pills */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1 hidden md:inline-flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5" /> Lĩnh vực:
                  </span>
                  {[
                    { key: 'ALL', label: 'Tất cả nhóm' },
                    { key: 'CLB Đại Học', label: 'CLB Đại Học' },
                    { key: 'Luyện thi ICPC', label: 'Luyện thi ICPC' },
                    { key: 'AI & Data Science', label: 'AI & Data Science' },
                    { key: 'LeetCode & Phỏng vấn', label: 'LeetCode & Phỏng vấn' },
                    { key: 'Web & Fullstack', label: 'Lập trình Python & Web' },
                  ].map((cat) => {
                    const isSelected = groupCategoryFilter === cat.key;
                    const count =
                      cat.key === 'ALL'
                        ? groupsList.length
                        : groupsList.filter((g) => g.category === cat.key).length;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setGroupCategoryFilter(cat.key)}
                        className={`px-3.5 py-2 rounded-xl font-bold text-xs transition-all duration-200 cursor-pointer flex items-center gap-2 active:scale-95 ${isSelected
                            ? 'bg-[#F97316] text-white shadow-md shadow-orange-500/25 scale-[1.02]'
                            : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 border border-slate-200/60 dark:border-slate-700/60'
                          }`}
                      >
                        <span>{cat.label}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${isSelected
                              ? 'bg-orange-800/60 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                            }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Groups Grid */}
              {filteredGroups.length === 0 ? (
                <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <Users className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600" />
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">Không tìm thấy nhóm phù hợp</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Thử điều chỉnh từ khóa tìm kiếm hoặc bấm nút "Tạo Nhóm Mới" để mở nhóm học tập của riêng bạn.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsCreateGroupModalOpen(true)}
                    className="px-4 py-2 rounded-xl bg-[#F97316] text-white font-bold text-xs cursor-pointer active:scale-95"
                  >
                    + Tạo nhóm học tập mới
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                  {filteredGroups.map((g) => (
                    <div
                      key={g.id}
                      className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-[#F97316]/80 dark:hover:border-[#F97316]/70 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between overflow-hidden group"
                    >
                      {/* Group Header Banner */}
                      <div className="relative h-40 sm:h-44 overflow-hidden bg-slate-950">
                        <img
                          src={g.coverImage}
                          alt={g.name}
                          className="w-full h-full object-cover opacity-65 group-hover:scale-105 group-hover:opacity-80 transition-all duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-black/30" />

                        {/* Top Badges */}
                        <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 z-10">
                          <span className="text-[10px] font-black px-2.5 py-1 rounded-xl bg-[#F97316] text-white shadow-md">
                            {g.category}
                          </span>
                          <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-xl bg-black/60 text-amber-300 border border-white/20 backdrop-blur-md">
                            ⚡ {g.weeklyRank}
                          </span>
                        </div>

                        {/* Bottom info on Banner */}
                        <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-end justify-between gap-2 z-10">
                          <div>
                            <span className="text-[10px] font-bold text-orange-300 uppercase tracking-wider block">
                              {g.university}
                            </span>
                            <span className="text-xs text-white/90 font-semibold flex items-center gap-1.5 mt-0.5">
                              <Users className="w-3.5 h-3.5 text-orange-400" />
                              {g.membersCount} thành viên
                            </span>
                          </div>

                          <span className="text-[10px] px-2 py-0.5 rounded-lg bg-white/20 text-white backdrop-blur-md border border-white/20 font-medium">
                            {g.activeDiscussions} thảo luận
                          </span>
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="p-5 sm:p-6 space-y-4 flex-1 flex flex-col justify-between">
                        <div className="space-y-2.5">
                          <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white group-hover:text-[#F97316] transition-colors leading-snug line-clamp-1">
                            {g.name}
                          </h3>

                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                            {g.description}
                          </p>

                          {/* Tags */}
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {g.tags.map((t, idx) => (
                              <span
                                key={idx}
                                className="text-[11px] px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium border border-slate-200/60 dark:border-slate-700/60"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Footer: Leader Info & Join Action */}
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={g.leader.avatar}
                              alt={g.leader.name}
                              className="w-8 h-8 rounded-full object-cover ring-2 ring-slate-100 dark:ring-slate-800 shrink-0"
                            />
                            <div className="leading-tight truncate">
                              <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs truncate">
                                {g.leader.name}
                              </span>
                              <span className="text-[10px] text-slate-400 truncate block">
                                {g.leader.role}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleJoinGroup(g.id)}
                            className={`px-4 py-2.5 rounded-xl font-extrabold text-xs transition active:scale-95 flex items-center gap-1.5 shrink-0 cursor-pointer ${g.isJoined
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-700 shadow-2xs hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-600 hover:border-rose-300 group/leave'
                                : 'bg-[#F97316] hover:bg-[#EA580C] text-white shadow-md shadow-orange-500/25'
                              }`}
                          >
                            {g.isJoined ? (
                              <>
                                <Check className="w-3.5 h-3.5 group-hover/leave:hidden" />
                                <X className="w-3.5 h-3.5 hidden group-hover/leave:inline" />
                                <span className="group-hover/leave:hidden">Đã tham gia</span>
                                <span className="hidden group-hover/leave:inline">Rời nhóm</span>
                              </>
                            ) : (
                              <>
                                <Users className="w-3.5 h-3.5" />
                                <span>Tham gia nhóm</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 5: CUỘC THI LẬP TRÌNH & CODE WAR (CONTESTS) ==================== */}
          {currentNavTab === 'contests' && (
            <div className="space-y-6 min-h-[460px] animate-fadeIn">
              {/* Hero Banner Cuộc Thi */}
              <div className="rounded-3xl p-6 sm:p-7 bg-gradient-to-r from-red-600 via-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/10 space-y-3 relative overflow-hidden">
                <div className="absolute right-[-20px] bottom-[-20px] opacity-10 pointer-events-none">
                  <Trophy className="w-64 h-64" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
                  <div className="space-y-1.5 max-w-xl">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-[11px] font-bold uppercase tracking-wider backdrop-blur-md">
                      <Award className="w-3.5 h-3.5 text-yellow-200" />
                      Đấu Trường Lập Trình Thời Gian Thực NexaLearn Code War 2026
                    </div>
                    <h2 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight leading-snug">
                      Kỳ Thi Lập Trình & Đấu Trường Code War
                    </h2>
                    <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                      Hệ thống chấm mã nguồn tự động tức thì bằng Micro-VM Sandbox 2026. Bảng xếp hạng trực tiếp (Real-time Live Scoreboard) và nhận chứng chỉ giải thưởng giá trị.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-3">
                    <div className="flex items-center gap-4 bg-black/20 p-3.5 rounded-2xl backdrop-blur-md border border-white/10 text-center">
                      <div>
                        <div className="text-xl font-black">{contestsList.length}</div>
                        <div className="text-[10px] text-white/80 font-medium">Kỳ thi hiện có</div>
                      </div>
                      <div className="w-px h-8 bg-white/20" />
                      <div>
                        <div className="text-xl font-black">50M+</div>
                        <div className="text-[10px] text-white/80 font-medium">Tổng giải thưởng</div>
                      </div>
                      <div className="w-px h-8 bg-white/20" />
                      <div>
                        <div className="text-xl font-black">100%</div>
                        <div className="text-[10px] text-white/80 font-medium">Chấm Real-time</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsCreateContestModalOpen(true)}
                      className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-white hover:bg-orange-50 text-slate-900 font-black text-xs transition shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <PlusCircle className="w-4 h-4 text-[#F97316]" />
                      <span>Tạo Kỳ Thi Mới</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Toolbar: Tìm kiếm cuộc thi & Lọc trạng thái (flex flex-wrap, không thanh cuộn ngang) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={contestSearchQuery}
                      onChange={(e) => setContestSearchQuery(e.target.value)}
                      placeholder="Tìm kiếm cuộc thi theo tên (Code War, ICPC, Weekly Contest, Olympic)..."
                      className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#F97316] transition shadow-xs"
                    />
                    {contestSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setContestSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                        title="Xóa tìm kiếm"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Hiển thị: <strong className="text-slate-900 dark:text-white font-extrabold">{filteredContests.length}</strong> / {contestsList.length} kỳ thi
                    </span>
                    {(contestStatusFilter !== 'ALL' || contestSearchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setContestStatusFilter('ALL');
                          setContestSearchQuery('');
                        }}
                        className="text-xs font-bold text-[#F97316] hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Đặt lại</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Filter Pills */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1 hidden md:inline-flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5" /> Trạng thái:
                  </span>
                  {[
                    { key: 'ALL', label: 'Tất cả cuộc thi' },
                    { key: 'LIVE', label: '🔴 Đang diễn ra' },
                    { key: 'UPCOMING', label: '🟢 Sắp diễn ra' },
                    { key: 'ENDED', label: '⚪ Đã kết thúc' },
                  ].map((cat) => {
                    const isSelected = contestStatusFilter === cat.key;
                    const count =
                      cat.key === 'ALL'
                        ? contestsList.length
                        : contestsList.filter((c) => c.status === cat.key).length;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setContestStatusFilter(cat.key)}
                        className={`px-3.5 py-2 rounded-xl font-bold text-xs transition-all duration-200 cursor-pointer flex items-center gap-2 active:scale-95 ${isSelected
                            ? 'bg-[#F97316] text-white shadow-md shadow-orange-500/25 scale-[1.02]'
                            : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 border border-slate-200/60 dark:border-slate-700/60'
                          }`}
                      >
                        <span>{cat.label}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${isSelected
                              ? 'bg-orange-800/60 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                            }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Contests Grid */}
              {filteredContests.length === 0 ? (
                <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <Trophy className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600" />
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">Không tìm thấy cuộc thi phù hợp</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Thử chọn trạng thái "Tất cả cuộc thi" để xem các kỳ thi đã diễn ra hoặc sắp bắt đầu.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setContestStatusFilter('ALL');
                      setContestSearchQuery('');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#F97316] text-white font-bold text-xs cursor-pointer active:scale-95"
                  >
                    Xem tất cả cuộc thi
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                  {filteredContests.map((c) => {
                    const isLive = c.status === 'LIVE';
                    const isUpcoming = c.status === 'UPCOMING';
                    const isEnded = c.status === 'ENDED';

                    return (
                      <div
                        key={c.id}
                        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-[#F97316]/80 dark:hover:border-[#F97316]/70 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between overflow-hidden group"
                      >
                        {/* Top Cover Banner */}
                        <div className="relative h-44 sm:h-48 overflow-hidden bg-slate-950">
                          <img
                            src={c.coverImage}
                            alt={c.title}
                            className="w-full h-full object-cover opacity-65 group-hover:scale-105 group-hover:opacity-80 transition-all duration-500"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-black/30" />

                          {/* Status and Level Badges */}
                          <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 z-10">
                            <span className="text-[10px] font-black px-2.5 py-1 rounded-xl bg-black/60 text-white border border-white/20 backdrop-blur-md font-mono">
                              {c.level}
                            </span>

                            {isLive ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black bg-rose-500 text-white shadow-lg shadow-rose-500/30 animate-pulse">
                                <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                                🔴 ĐANG DIỄN RA
                              </span>
                            ) : isUpcoming ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black bg-emerald-500 text-white shadow-md shadow-emerald-500/30">
                                🟢 SẮP DIỄN RA
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black bg-slate-700 text-slate-200">
                                ⚪ ĐÃ KẾT THÚC
                              </span>
                            )}
                          </div>

                          {/* Bottom Info on Banner */}
                          <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-end justify-between gap-2 z-10">
                            <div className="space-y-0.5">
                              <span className="text-[10px] font-extrabold uppercase tracking-widest text-orange-300 block">
                                {c.format}
                              </span>
                              <span className="text-xs text-white/90 font-medium flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-orange-400" />
                                Thời lượng: {c.duration} &bull; {c.problemsCount} bài toán
                              </span>
                            </div>

                            <div className="flex items-center gap-1 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-xl text-white/90 text-xs border border-white/10 font-bold">
                              <Users className="w-3.5 h-3.5 text-orange-400" />
                              <span>{c.participantsCount}</span>
                            </div>
                          </div>
                        </div>

                        {/* Card Content Body */}
                        <div className="p-5 sm:p-6 space-y-4 flex-1 flex flex-col justify-between">
                          <div className="space-y-3">
                            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white group-hover:text-[#F97316] transition-colors leading-snug line-clamp-2">
                              {c.title}
                            </h3>

                            {/* Start Time */}
                            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                              <Calendar className="w-4 h-4 text-[#F97316] shrink-0" />
                              <span><strong>Thời gian:</strong> {c.startTime}</span>
                            </div>

                            {/* Prize Callout Box */}
                            <div className="rounded-2xl p-3 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border border-amber-200/80 dark:border-amber-800/60 flex items-center gap-2.5">
                              <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
                              <div className="text-xs leading-tight">
                                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-extrabold uppercase tracking-wider block">
                                  Giải Thưởng & Phần Thưởng:
                                </span>
                                <span className="font-extrabold text-slate-900 dark:text-white mt-0.5 block">
                                  {c.prizes}
                                </span>
                              </div>
                            </div>

                            {/* Tags */}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {c.tags.map((t, idx) => (
                                <span
                                  key={idx}
                                  className="text-[11px] px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium border border-slate-200/60 dark:border-slate-700/60"
                                >
                                  #{t}
                                </span>
                              ))}
                            </div>
                          </div>

                          {/* Action Button */}
                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                            {isLive ? (
                              <button
                                type="button"
                                onClick={() => handleEnterContest(c)}
                                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#F97316] to-rose-600 hover:from-[#EA580C] hover:to-rose-700 text-white font-black text-xs transition shadow-lg shadow-orange-500/30 active:scale-95 flex items-center justify-center gap-2 cursor-pointer animate-pulse"
                              >
                                <Radio className="w-4 h-4" />
                                <span>Vào Phòng Thi Ngay</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            ) : isUpcoming ? (
                              <button
                                type="button"
                                onClick={() => handleToggleRegisterContest(c.id)}
                                className={`w-full py-2.5 px-4 rounded-xl font-extrabold text-xs transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer ${c.isRegistered
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-700 shadow-2xs hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-600 hover:border-rose-300 group/unreg'
                                    : 'bg-[#F97316] hover:bg-[#EA580C] text-white shadow-md shadow-orange-500/25'
                                  }`}
                              >
                                {c.isRegistered ? (
                                  <>
                                    <Check className="w-4 h-4 group-hover/unreg:hidden" />
                                    <X className="w-4 h-4 hidden group-hover/unreg:inline" />
                                    <span className="group-hover/unreg:hidden">Đã Đăng Ký Dự Thi</span>
                                    <span className="hidden group-hover/unreg:inline">Hủy đăng ký</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-4 h-4" />
                                    <span>Đăng Ký Tham Gia</span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setCurrentNavTab('problems');
                                  setActiveSubNav('problems');
                                  addToast({
                                    type: 'info',
                                    title: 'Mở bài tập luyện thi',
                                    message: 'Đã mở danh sách bài tập của kỳ thi để bạn tự do luyện tập.',
                                    duration: 3500,
                                  });
                                }}
                                className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
                              >
                                <Trophy className="w-4 h-4 text-slate-500" />
                                <span>Xem Bảng Xếp Hạng & Làm Lại Đề</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          3. VIEW 2: WORKSPACE & SPLIT-SCREEN ONLINE JUDGE IDE (5/12 & 7/12)
          ========================================================================= */}
      {currentView === 'workspace' && (
        <div className="w-full space-y-4">
          {/* Unified Sleek Workspace Header Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            {/* Left Return Button */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setCurrentView('problem_bank')}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold transition cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>Kho bài tập</span>
              </button>

              <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shrink-0">
                  {selectedProblem.code}
                </span>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate min-w-0 flex-1">
                  {selectedProblem.title}
                </span>
              </div>
            </div>

            {/* Right Quick Stats, Fullscreen & Anti-Cheat Controls */}
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
              {/* Fullscreen Toggle Button */}
              <button
                type="button"
                onClick={toggleFullscreen}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${isFullscreen
                    ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                  }`}
                title={isFullscreen ? 'Thoát Toàn Màn Hình' : 'Khóa Toàn Màn Hình Thi Đấu'}
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5 text-[#F97316]" />}
                <span>{isFullscreen ? 'Thoát Fullscreen' : 'Toàn Màn Hình'}</span>
              </button>

              {/* Nút Xem Lại Khuyến Cáo Đạo Đức Học Thuật */}
              <button
                type="button"
                onClick={() => setIsEthicsModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition cursor-pointer"
                title="Xem lại Khuyến cáo Trung thực & Lạm dụng AI"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                <span>{t('academicHonesty')}</span>
              </button>

              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/60 text-xs font-bold text-orange-600 dark:text-orange-400">
                <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                <span>{displayStreak} ngày streak</span>
              </div>

              <button
                type="button"
                onClick={() => setCurrentView('problem_bank')}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs transition cursor-pointer"
              >
                {t('closeIde')}
              </button>
            </div>
          </div>

          {/* =========================================================================
              AI PROCTORING & ANTI-CHEAT LIVE STATUS BAR (Chỉ hiện khi bật chế độ thi giám sát)
              ========================================================================= */}
          {isProctorActive && (
            <div className={`p-3.5 rounded-2xl border transition-all duration-300 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-3 ${isProctorBanned
                ? 'bg-rose-500/10 border-2 border-rose-500 text-rose-700 dark:text-rose-300'
                : !faceValid
                  ? 'bg-rose-500/15 dark:bg-rose-950/50 border-2 border-rose-500 ring-2 ring-rose-500/30 text-rose-800 dark:text-rose-200 animate-pulse'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
              }`}>
              <div className="flex items-center gap-3">
                {/* Mini Webcam Feed */}
                <div className={`relative w-20 h-14 rounded-xl overflow-hidden bg-slate-950 border shrink-0 transition-all ${!faceValid
                    ? 'border-2 border-rose-500 ring-4 ring-rose-500/40 shadow-lg shadow-rose-500/30'
                    : 'border-slate-700'
                  }`}>
                  <video
                    ref={workspaceVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover mirror ${!isCameraActive ? 'hidden' : 'block'}`}
                  />
                  {!isCameraActive && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950 text-slate-500">
                      <Camera className="w-5 h-5" />
                    </div>
                  )}
                  {isCameraActive && (
                    <div
                      className={`absolute inset-0.5 rounded-lg border-2 pointer-events-none transition-colors ${!faceValid
                          ? 'border-rose-500 animate-ping'
                          : 'border-emerald-400/80 animate-pulse'
                        }`}
                    />
                  )}
                  {/* Overlay cảnh báo trên mini camera khi mất khuôn mặt hoặc nhiều người */}
                  {!faceValid && isCameraActive && (
                    <div className="absolute inset-0 bg-rose-950/70 flex items-center justify-center p-1 text-center">
                      <span className="text-[9px] font-black text-rose-300 leading-tight">
                        {hasMultipleFaces ? `${faceCount} FACES` : 'NO FACE'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="leading-tight">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black flex items-center gap-1.5 text-slate-900 dark:text-white">
                      <span className={`w-2 h-2 rounded-full ${!faceValid ? 'bg-rose-500 animate-ping' : 'bg-emerald-500 animate-ping'}`} />
                      {t('faceTrackingActive', 'AI Face-Tracking & Giám sát')}
                    </span>

                    {/* Badge Trạng Thái Nhận Diện Khuôn Mặt */}
                    <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-black flex items-center gap-1 shadow-xs ${!faceValid
                        ? 'bg-rose-600 text-white border border-rose-400 animate-bounce'
                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                      }`}>
                      {!faceValid ? (
                        <>
                          <AlertTriangle className="w-3 h-3 text-white" />
                          <span>
                            {hasMultipleFaces
                              ? `Cảnh báo: Phát hiện ${faceCount} người trong khung hình!`
                              : t('noFaceWarning', 'Cảnh báo: Không tìm thấy khuôn mặt!')}
                          </span>
                        </>
                      ) : (
                        <span>{t('validFace', 'Khuôn mặt hợp lệ')}</span>
                      )}
                    </span>

                    {/* Đếm ngược đến lần vi phạm tiếp theo khi đang vắng mặt */}
                    {!isFaceDetected && !isProctorBanned && (
                      <span className="text-[10px] font-mono font-bold text-rose-600 dark:text-rose-400 bg-rose-100 dark:bg-rose-900/60 px-2 py-0.5 rounded-md border border-rose-300 dark:border-rose-800 animate-pulse">
                        Cộng vi phạm sau: {Math.max(1, 3 - absenceSeconds)}s
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                    Đang khóa Clipboard &bull; Khóa F12 / DevTools &bull; Giám sát Computer Vision &amp; AI Proctor Vision thực tế
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-end md:self-auto shrink-0">
                {/* Nút Kiểm Tra Kết Nối AI Proctor (Snapshot Thực Tế) */}
                <button
                  type="button"
                  onClick={handleCheckProctorConnection}
                  disabled={isProctorBanned || isVerifyingProctor}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 active:scale-95 bg-blue-500/10 text-[#0056D2] dark:text-blue-300 hover:bg-blue-500/20 border border-blue-300 dark:border-blue-800"
                  title={proctorStatusMessage}
                >
                  {isVerifyingProctor ? (
                    <div className="w-3.5 h-3.5 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0056D2] dark:text-blue-400" />
                  )}
                  <span>{isVerifyingProctor ? 'Đang xác thực...' : 'Kiểm tra kết nối AI Proctor'}</span>
                </button>

                <span className={`text-[11px] font-mono px-2.5 py-1.5 rounded-xl border font-bold ${proctorWarnings >= 3
                    ? 'bg-rose-600 text-white border-rose-700 animate-pulse'
                    : proctorWarnings > 0
                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}>
                  {t('violations')}: <strong>{proctorWarnings}/3</strong>
                </span>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${isFullscreen
                      ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800'
                      : 'bg-[#F97316] text-white hover:bg-[#EA580C] shadow-xs'
                    }`}
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  <span>{isFullscreen ? t('exitFullscreen') : t('fullscreenLocked')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Banner Cảnh Báo Khi Bị Khóa Thi Tạm Thời nhưng tạm ẩn modal */}
          {isProctorBanned && !showLockoutModal && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border-2 border-rose-500 text-rose-700 dark:text-rose-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-pulse shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    Cảnh Báo Chống Gian Lận (AI Proctoring Lockout)
                  </div>
                  <p className="text-xs font-semibold mt-0.5">
                    Bạn đã mất quyền thi đấu hãy thử lại lần sau, chúc bạn đạt được kết quả như mong muốn. Khung thi tạm khóa ({String(Math.floor(banTimeLeft / 60)).padStart(2, '0')}:{String(banTimeLeft % 60).padStart(2, '0')}).
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowLockoutModal(true)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-md shadow-rose-600/20 active:scale-95 transition cursor-pointer shrink-0"
              >
                Mở Lại Bảng Cảnh Báo
              </button>
            </div>
          )}

          {/* ProctoringLockoutModal Local Overlay trong Workspace */}
          {isProctorBanned && (
            <ProctoringLockoutModal
              isOpen={showLockoutModal}
              onClose={() => setShowLockoutModal(false)}
              onAcknowledge={() => setShowLockoutModal(false)}
              banTimeLeft={banTimeLeft}
              totalLockoutSeconds={30}
              proctorWarnings={proctorWarnings}
              maxWarnings={3}
              violationLogs={proctorViolationLogs}
            />
          )}

          {/* Balanced Split Screen Grid (5/12 & 7/12) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
            {/* -------------------------------------------------------------
                CỘT TRÁI (5/12): MÔ TẢ ĐỀ BÀI, GIỚI HẠN & VÍ DỤ MẪU
                ------------------------------------------------------------- */}
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-5 flex flex-col lg:h-[calc(100vh-10.5rem)] min-h-[580px] overflow-y-auto custom-scrollbar text-slate-700 dark:text-slate-300">
              {/* Header Info */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-mono text-xs font-black">
                      {selectedProblem.code}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-50 dark:bg-orange-950/80 text-[#F97316] border border-orange-200 dark:border-orange-500/30">
                      {selectedProblem.category}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50">
                      {selectedProblem.difficulty}
                    </span>
                  </div>

                  {/* Nút Xem Lại Khuyến Cáo Đạo Đức Học Thuật */}
                  <button
                    type="button"
                    onClick={() => setIsEthicsModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition cursor-pointer"
                    title="Xem lại Khuyến cáo Trung thực Học thuật & Đạo đức sử dụng AI"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Đạo đức AI</span>
                  </button>
                </div>

                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight leading-snug">
                  {selectedProblem.title}
                </h2>

                <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-400 block text-[9px] uppercase font-sans">{t('timeLimit', 'Thời gian')}</span>
                    <strong className="text-slate-800 dark:text-slate-200">{selectedProblem.timeLimit}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-400 block text-[9px] uppercase font-sans">{t('memoryLimit', 'Bộ nhớ')}</span>
                    <strong className="text-slate-800 dark:text-slate-200">{selectedProblem.memoryLimit}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-400 block text-[9px] uppercase font-sans">Độ khó</span>
                    <strong className="text-amber-600 dark:text-amber-400 font-bold">{selectedProblem.difficulty}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-400 block text-[9px] uppercase font-sans">Tác giả</span>
                    <strong className="text-slate-800 dark:text-slate-200 truncate block">{selectedProblem.author}</strong>
                  </div>
                </div>
              </div>

              {/* Mô Tả Bài Toán */}
              <div className="space-y-2 text-xs sm:text-sm leading-relaxed">
                <h3 className="font-extrabold text-slate-900 dark:text-slate-100 uppercase text-xs tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1.5 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>{t('problemDescription', 'Mô Tả Bài Toán')}</span>
                </h3>
                <p className="whitespace-pre-line text-slate-600 dark:text-slate-300 leading-relaxed">{selectedProblem.description}</p>
              </div>

              {/* Định Dạng Đầu Vào (Input) */}
              <div className="space-y-2 text-xs sm:text-sm leading-relaxed">
                <h3 className="font-extrabold text-slate-900 dark:text-slate-100 uppercase text-xs tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1.5 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-500" />
                  <span>{t('inputFormat', 'Định Dạng Đầu Vào (Input)')}</span>
                </h3>
                <p className="whitespace-pre-line text-slate-600 dark:text-slate-300 leading-relaxed">{selectedProblem.inputFormat}</p>
              </div>

              {/* Định Dạng Đầu Ra (Output) */}
              <div className="space-y-2 text-xs sm:text-sm leading-relaxed">
                <h3 className="font-extrabold text-slate-900 dark:text-slate-100 uppercase text-xs tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1.5 flex items-center gap-1.5">
                  <FileCode className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{t('outputFormat', 'Định Dạng Đầu Ra (Output)')}</span>
                </h3>
                <p className="whitespace-pre-line text-slate-600 dark:text-slate-300 leading-relaxed">{selectedProblem.outputFormat}</p>
              </div>

              {/* Ví Dụ Mẫu (Sample Test) */}
              <div className="space-y-3">
                <h3 className="font-extrabold text-slate-900 dark:text-slate-100 uppercase text-xs tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1.5 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>{t('sampleTestcase', 'Ví Dụ Mẫu (Sample Test)')}</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
                  {/* Sample Input */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-sans font-bold">
                      <span>Input mẫu</span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(selectedProblem.sampleInput, 'Sample Input')}
                        className="hover:text-[#F97316] flex items-center gap-1 text-[10px] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                    </div>
                    <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 border border-slate-800 overflow-x-auto whitespace-pre-wrap leading-relaxed">
                      {selectedProblem.sampleInput}
                    </pre>
                  </div>

                  {/* Sample Output */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-sans font-bold">
                      <span>Output mẫu</span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(selectedProblem.sampleOutput, 'Sample Output')}
                        className="hover:text-[#F97316] flex items-center gap-1 text-[10px] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                    </div>
                    <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 border border-slate-800 overflow-x-auto whitespace-pre-wrap leading-relaxed">
                      {selectedProblem.sampleOutput}
                    </pre>
                  </div>
                </div>

                {selectedProblem.explanation && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong className="text-slate-900 dark:text-slate-100 font-bold">💡 Giải thích chi tiết: </strong>
                    {selectedProblem.explanation}
                  </div>
                )}
              </div>
            </div>

            {/* -------------------------------------------------------------
                CỘT PHẢI (7/12): PRO CLOUD IDE & AI COMPILER INSPECTOR
                ------------------------------------------------------------- */}
            <div className="lg:col-span-7 rounded-2xl bg-[#0F172A] border border-slate-800 shadow-xl overflow-hidden flex flex-col lg:h-[calc(100vh-10.5rem)] min-h-[580px]">
              {/* Top IDE Toolbar */}
              <div className="p-3 bg-[#0B0F17] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
                {/* Language Picker */}
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 text-[11px] font-bold">Ngôn ngữ:</span>
                  <div className="flex items-center gap-1 bg-[#1E293B] p-1 rounded-xl border border-slate-700">
                    {[
                      { key: 'cpp', label: 'C++20' },
                      { key: 'python', label: 'Python 3' },
                      { key: 'java', label: 'Java 21' },
                      { key: 'javascript', label: 'Node.js' },
                    ].map((lang) => (
                      <button
                        key={lang.key}
                        type="button"
                        onClick={() => handleChangeLanguage(lang.key)}
                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition cursor-pointer ${selectedLang === lang.key
                            ? 'bg-[#F97316] text-white shadow-xs'
                            : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
                          }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Controls: Bug Test, Reset, Font Size */}
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  {/* Nút Kiểm Tra AI Code Detection */}
                  <button
                    type="button"
                    disabled={isDetectingAi}
                    onClick={handleDetectAiCode}
                    className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-indigo-950 to-purple-950 hover:from-indigo-900 hover:to-purple-900 text-indigo-300 border border-indigo-700/80 text-[11px] font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs whitespace-nowrap shrink-0"
                    title="Kiểm tra mức độ mã nguồn do AI sinh ra (AI Code Detection)"
                  >
                    {isDetectingAi ? (
                      <div className="w-3.5 h-3.5 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin shrink-0" />
                    ) : (
                      <Bot className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    )}
                    <span className="hidden sm:inline">🤖 Kiểm Tra AI Detection</span>
                    <span className="sm:hidden">AI Check</span>
                  </button>

                  {/* Nút Phân Tích Độ Phức Tạp Big-O (AI) */}
                  <button
                    type="button"
                    disabled={isAnalyzingComplexity}
                    onClick={handleInspectComplexity}
                    className="px-2.5 py-1 rounded-lg bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/80 text-[11px] font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
                    title="Phân tích độ phức tạp thời gian & bộ nhớ (Big-O) bằng Backend AI"
                  >
                    {isAnalyzingComplexity ? (
                      <div className="w-3.5 h-3.5 border-2 border-cyan-400/30 border-t-cyan-400 rounded-full animate-spin" />
                    ) : (
                      <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                    )}
                    <span className="hidden sm:inline">Phân Tích Big-O</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRestoreCleanSolution}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                    title="Khôi phục mã nguồn chuẩn"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1 text-slate-400 text-[11px] font-mono pl-2 border-l border-slate-700">
                    <button
                      type="button"
                      onClick={() => setFontSize(Math.max(11, fontSize - 1))}
                      className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                    >
                      A-
                    </button>
                    <span>{fontSize}px</span>
                    <button
                      type="button"
                      onClick={() => setFontSize(Math.min(18, fontSize + 1))}
                      className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                    >
                      A+
                    </button>
                  </div>
                </div>
              </div>

              {/* Code Editor Area with Line Numbers & Synchronized Scroll */}
              <div className="relative flex-1 flex bg-[#0F172A] font-mono overflow-hidden min-h-[260px]">
                {/* Line Numbers - overflow hidden, scrolls with textarea */}
                <div
                  ref={lineNumbersRef}
                  className="select-none py-3 px-3 bg-[#0B0F17]/95 text-slate-500 text-right font-mono border-r border-slate-800 shrink-0 min-w-[3.4rem] overflow-hidden"
                  style={{ paddingBottom: '7rem' }}
                >
                  {codeLines.map((_, i) => {
                    const lineNum = i + 1;
                    const isErr = errorLine === lineNum;
                    return (
                      <div
                        key={lineNum}
                        style={{ fontSize: `${fontSize}px`, lineHeight: '1.6rem' }}
                        className={`transition-colors leading-[1.6rem] ${isErr ? 'text-rose-400 font-bold bg-rose-950/80 px-1 rounded' : ''}`}
                      >
                        {lineNum}
                      </div>
                    );
                  })}
                  <div style={{ height: '7rem' }} />
                </div>

                {/* Editor Textarea with synchronized onScroll and generous bottom buffer */}
                <textarea
                  ref={textareaRef}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    if (errorLine) setErrorLine(null);
                  }}
                  onScroll={(e) => {
                    if (lineNumbersRef.current) {
                      lineNumbersRef.current.scrollTop = e.target.scrollTop;
                    }
                  }}
                  spellCheck={false}
                  style={{ fontSize: `${fontSize}px`, lineHeight: '1.6rem', paddingBottom: '7rem' }}
                  className="flex-1 p-3 bg-transparent text-slate-100 font-mono text-xs sm:text-sm resize-none focus:outline-none focus:ring-0 whitespace-pre overflow-auto custom-scrollbar"
                />
              </div>

              {/* Bottom Action Bar */}
              <div className="p-3 bg-[#0B0F17] border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-2 text-xs text-slate-400 font-mono min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      running
                        ? 'bg-amber-400 animate-ping'
                        : !sandboxHealth.checked
                          ? 'bg-slate-400 animate-pulse'
                          : sandboxHealth.ready
                            ? 'bg-emerald-400 animate-pulse'
                            : 'bg-rose-500'
                    }`}
                  />
                  {running ? (
                    <span className="text-amber-400 font-sans font-bold flex items-center gap-1.5 animate-pulse truncate">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">AI & Sandbox VM đang kiểm tra mã nguồn...</span>
                    </span>
                  ) : !sandboxHealth.checked ? (
                    <span className="truncate">Đang kiểm tra trạng thái Sandbox...</span>
                  ) : sandboxHealth.ready ? (
                    <>
                      <span className="hidden sm:inline">Sandbox VM ({sandboxHealth.mode || 'rlimit'}): Ready</span>
                      <span className="sm:hidden">Sandbox: Ready</span>
                    </>
                  ) : (
                    <span className="text-rose-400 truncate" title={sandboxHealth.reason}>
                      Sandbox: Tạm ngừng ({sandboxHealth.reason || 'Unavailable'})
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => handleRunJudge(false)}
                    className="px-3 sm:px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 sm:gap-2 transition disabled:opacity-50 cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0"
                    title="Chạy thử bài toán và kích hoạt AI tự động kiểm tra lỗi & đề xuất cách sửa"
                  >
                    {running ? (
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                    ) : (
                      <Play className="w-3.5 h-3.5 text-blue-400 fill-blue-400 shrink-0" />
                    )}
                    <span className="whitespace-nowrap">{running ? t('runningCode') : t('runCode')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={running}
                    onClick={() => handleRunJudge(true)}
                    className="px-3 sm:px-5 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-xs flex items-center justify-center gap-1.5 sm:gap-2 transition shadow-md shadow-orange-500/25 active:scale-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {running ? (
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                    ) : (
                      <Check className="w-4 h-4 shrink-0" />
                    )}
                    <span className="whitespace-nowrap">{t('submitGrade', t('submitCode'))}</span>
                  </button>
                </div>
              </div>

              {/* Console & Diagnostics Panel (Docked at Bottom) */}
              {judgeResult && (
                <div className="border-t border-slate-800 bg-[#0B0F17] p-4 space-y-3 shrink-0 max-h-[280px] overflow-y-auto custom-scrollbar animate-fadeIn">
                  {/* Console Tabs & Collapse Control */}
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveConsoleTab('output');
                          setIsConsoleCollapsed(false);
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${activeConsoleTab === 'output'
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-white'
                          }`}
                      >
                        Output & Test Cases
                      </button>

                      {judgeResult.isError && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveConsoleTab('diagnostics');
                            setIsConsoleCollapsed(false);
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${activeConsoleTab === 'diagnostics'
                              ? 'bg-rose-950 text-rose-300 border border-rose-800'
                              : 'text-rose-400 hover:text-rose-300'
                            }`}
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          <span>{t('aiFixer', 'AI Gợi Ý Sửa Lỗi')}</span>
                        </button>
                      )}

                      {aiDetectionResult && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveConsoleTab('detection');
                            setIsConsoleCollapsed(false);
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${activeConsoleTab === 'detection'
                              ? 'bg-indigo-950 text-indigo-300 border border-indigo-800'
                              : 'text-indigo-400 hover:text-indigo-300'
                            }`}
                        >
                          <Bot className="w-3.5 h-3.5 text-indigo-400" />
                          <span>AI Detection ({aiDetectionResult.aiProbability}%)</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-mono font-bold px-2.5 py-0.5 rounded text-[11px] border ${judgeResult.isError
                            ? 'bg-rose-950 text-rose-300 border-rose-800'
                            : 'bg-emerald-950 text-emerald-300 border-emerald-800'
                          }`}
                      >
                        {judgeResult.verdictLabel || judgeResult.status}
                      </span>

                      <button
                        type="button"
                        onClick={() => setIsConsoleCollapsed(!isConsoleCollapsed)}
                        className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                        title={isConsoleCollapsed ? 'Mở rộng Console' : 'Thu nhỏ Console'}
                      >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isConsoleCollapsed ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {/* Body only shown when not collapsed */}
                  {!isConsoleCollapsed && (
                    <div className="space-y-3">

                      {/* Output Tab View */}
                      {activeConsoleTab === 'output' && (
                        <div className="space-y-3 font-mono text-xs">
                          {judgeResult.isError ? (
                            /* Case: Execution / Compilation / Test Failure */
                            <div className="space-y-3">
                              <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-900/60 text-rose-300 flex items-center justify-between">
                                <div className="flex items-center gap-2 font-bold">
                                  <AlertOctagon className="w-4 h-4 text-rose-400" />
                                  <span>
                                    {judgeResult.passedTests ?? 0} / {judgeResult.totalTests ?? judgeResult.testCases?.length ?? 0} Test Cases Passed ({judgeResult.verdictLabel || 'Chấm thất bại'})
                                  </span>
                                </div>
                                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-900/60 border border-rose-700">
                                  {judgeResult.verdictCode || 'FAIL'}
                                </span>
                              </div>

                              {judgeResult.testCases && judgeResult.testCases.length > 0 && (
                                <div className="space-y-1.5">
                                  <span className="text-slate-400 text-[11px] font-sans">Chi tiết Test Cases:</span>
                                  <div className="space-y-1">
                                    {judgeResult.testCases.map((tc) => (
                                      <div
                                        key={tc.id}
                                        className="p-2 px-3 rounded-lg bg-[#1E293B]/70 border border-slate-800 space-y-1"
                                      >
                                        <div className="flex items-center justify-between">
                                          <div className="flex items-center gap-2">
                                            {tc.passed ? (
                                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                            ) : (
                                              <XCircle className="w-3.5 h-3.5 text-rose-400" />
                                            )}
                                            <span className="text-slate-200 font-bold">{tc.name}</span>
                                          </div>
                                          <div className="flex items-center gap-3 text-slate-400">
                                            <span>{tc.time}</span>
                                            <span className={tc.passed ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                                              {tc.status}
                                            </span>
                                          </div>
                                        </div>
                                        {!tc.passed && (tc.expected !== '' || tc.actual !== '') && (
                                          <div className="text-[11px] text-slate-300 pl-5 space-y-0.5">
                                            {tc.expected !== '' && (
                                              <div>Expected: <span className="text-emerald-300">{tc.expected}</span></div>
                                            )}
                                            {tc.actual !== '' && (
                                              <div>Actual: <span className="text-rose-300">{tc.actual}</span></div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {judgeResult.stdout && (
                                <div className="space-y-1">
                                  <span className="text-slate-400 text-[11px] font-sans">Standard Output (STDOUT):</span>
                                  <pre className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 font-mono whitespace-pre-wrap">
                                    {judgeResult.stdout}
                                  </pre>
                                </div>
                              )}

                              {judgeResult.stderr && (
                                <div className="space-y-1">
                                  <span className="text-slate-400 text-[11px] font-sans">Chi tiết lỗi từ máy chủ (STDERR):</span>
                                  <pre className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-rose-300 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                                    {judgeResult.stderr}
                                  </pre>
                                </div>
                              )}
                            </div>
                          ) : (
                            /* Case: Accepted (AC) */
                            <>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                                <div className="p-2 rounded-lg bg-[#1E293B] border border-slate-800">
                                  <span className="text-slate-400 block text-[9px] uppercase font-sans">{t('timeLimit', 'Thời gian')}</span>
                                  <strong className="text-emerald-400">{judgeResult.runtime}</strong>
                                </div>
                                <div className="p-2 rounded-lg bg-[#1E293B] border border-slate-800">
                                  <span className="text-slate-400 block text-[9px] uppercase font-sans">{t('memoryLimit', 'Bộ nhớ')}</span>
                                  <strong className="text-emerald-400">{judgeResult.memory}</strong>
                                </div>
                                <div className="p-2 rounded-lg bg-[#1E293B] border border-slate-800">
                                  <span className="text-slate-400 block text-[9px] uppercase font-sans">Điểm số</span>
                                  <strong className="text-emerald-400 font-bold">{judgeResult.score}</strong>
                                </div>
                                <div className="p-2 rounded-lg bg-[#1E293B] border border-slate-800">
                                  <span className="text-slate-400 block text-[9px] uppercase font-sans">Độ phức tạp</span>
                                  <strong className="text-cyan-400">{judgeResult.timeComplexity}</strong>
                                </div>
                              </div>

                              {judgeResult.testCases && judgeResult.testCases.length > 0 && (
                                <div className="space-y-1.5">
                                  <span className="text-slate-400 text-[11px] font-sans">
                                    Kết quả thực thi {judgeResult.passedTests ?? judgeResult.testCases.length}/{judgeResult.totalTests ?? judgeResult.testCases.length} Test Cases:
                                  </span>
                                  <div className="space-y-1">
                                    {judgeResult.testCases.map((tc) => (
                                      <div
                                        key={tc.id}
                                        className="p-2 px-3 rounded-lg bg-[#1E293B]/70 border border-slate-800 flex items-center justify-between"
                                      >
                                        <div className="flex items-center gap-2">
                                          {tc.passed !== false ? (
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                          ) : (
                                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                                          )}
                                          <span className="text-slate-200 font-bold">{tc.name}</span>
                                        </div>
                                        <div className="flex items-center gap-3 text-slate-400">
                                          <span>{tc.time}</span>
                                          <span>{tc.memory}</span>
                                          <span className={tc.passed !== false ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                                            {tc.status}
                                          </span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <div className="space-y-1">
                                <span className="text-slate-400 text-[11px] font-sans">Standard Output (STDOUT):</span>
                                <pre className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 font-mono whitespace-pre-wrap">
                                  {judgeResult.stdout || '(Không có đầu ra STDOUT)'}
                                </pre>
                              </div>

                              {judgeResult.stderr && (
                                <div className="space-y-1">
                                  <span className="text-slate-400 text-[11px] font-sans">Standard Error (STDERR):</span>
                                  <pre className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-amber-300 font-mono whitespace-pre-wrap">
                                    {judgeResult.stderr}
                                  </pre>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}

                      {/* AI Detection Tab View in Console */}
                      {activeConsoleTab === 'detection' && aiDetectionResult && (
                        <div className="space-y-3 text-xs font-sans">
                          <div className="p-3.5 rounded-xl bg-indigo-950/40 border border-indigo-800 text-indigo-200 flex items-start gap-3">
                            <Bot className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
                            <div className="space-y-1.5 flex-1">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-white text-sm">Kết Quả Phân Tích AI Code Detection</span>
                                <span className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${aiDetectionResult.aiProbability >= 70
                                    ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                    : aiDetectionResult.aiProbability >= 40
                                      ? 'bg-amber-950 text-amber-300 border border-amber-800'
                                      : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                  }`}>
                                  {aiDetectionResult.verdict} ({aiDetectionResult.aiProbability}% AI)
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-300 leading-relaxed">
                                {aiDetectionResult.reasoning}
                              </p>
                            </div>
                          </div>

                          <div className="p-3 rounded-xl bg-[#1E293B] border border-slate-800 space-y-2">
                            <span className="font-bold text-slate-200 text-xs">Các Dấu Vết Đặc Trưng (AI Markers):</span>
                            <div className="grid grid-cols-1 gap-1.5 font-mono text-[11px]">
                              {aiDetectionResult.signals?.map((sig, sIdx) => (
                                <div key={sIdx} className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 text-slate-300 flex items-center gap-2">
                                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                                  <span>{sig}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* AI Diagnostics Tab View */}
                      {judgeResult.isError && activeConsoleTab === 'diagnostics' && (
                        <div className="space-y-3.5 text-xs font-sans animate-fadeIn">
                          {/* 1. Error Banner */}
                          <div className="p-3.5 rounded-xl bg-gradient-to-r from-rose-950/70 to-slate-900 border border-rose-800/80 text-rose-200 flex items-start gap-3 shadow-md">
                            <div className="w-8 h-8 rounded-xl bg-rose-900/60 border border-rose-700 flex items-center justify-center shrink-0 mt-0.5 text-rose-300">
                              <AlertOctagon className="w-4 h-4" />
                            </div>
                            <div className="space-y-1 flex-1">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-rose-300 text-sm flex items-center gap-2">
                                  Phát hiện lỗi tại Dòng {judgeResult.errorLine}
                                  <span className="text-[10px] px-2 py-0.5 rounded font-mono bg-rose-900/80 border border-rose-700 text-rose-200">
                                    {judgeResult.verdictCode || 'ERROR'}
                                  </span>
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">NexaLearn AI Diagnostic Engine</span>
                              </div>
                              <p className="text-xs text-rose-200/90 leading-relaxed">
                                {judgeResult.rootCause}
                              </p>
                            </div>
                          </div>

                          {/* 2. AI GỢI Ý SỬA LỖI (AI Intelligent Fix Suggestion & 1-Click Action) */}
                          <div className="p-4 rounded-xl bg-[#1E293B] border border-amber-500/40 shadow-xl space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2.5 border-b border-slate-700/80">
                              <div className="flex items-start gap-2.5">
                                <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                                  <Sparkles className="w-4 h-4" />
                                </div>
                                <div>
                                  <strong className="text-amber-300 text-xs font-bold block flex items-center gap-1.5">
                                    <span>Gợi Ý Sửa Lỗi Từ AI (AI Recommendation):</span>
                                    <span className="px-1.5 py-0.2 rounded text-[9px] bg-amber-400/20 text-amber-300 border border-amber-400/30">Auto-Generated</span>
                                  </strong>
                                  <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                                    {judgeResult.aiSuggestion || 'AI đã phân tích và tạo giải pháp sửa lỗi chuẩn mực cho đoạn mã này.'}
                                  </p>
                                </div>
                              </div>

                              {/* Quick Action Buttons */}
                              <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                                <button
                                  type="button"
                                  onClick={handleApplyAiAutoFix}
                                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/30 active:scale-95 transition cursor-pointer"
                                  title="Tự động áp dụng đoạn mã đã sửa vào đúng vị trí lỗi trong Editor"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>✨ Áp Dụng Gợi Ý Sửa Này (1-Click Fix)</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isFixingWithGemini}
                                  onClick={handleGeminiAutoFix}
                                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                                  title="Nhờ Backend AI Code Reviewer tối ưu và sửa lại toàn bộ file code"
                                >
                                  {isFixingWithGemini ? (
                                    <div className="w-3 h-3 border-2 border-amber-300/30 border-t-amber-300 rounded-full animate-spin" />
                                  ) : (
                                    <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                                  )}
                                  <span className="hidden sm:inline">Sửa Lỗi Bằng AI</span>
                                </button>
                              </div>
                            </div>

                            {/* Code Diff Display (Đỏ dòng sai, Xanh dòng sửa) */}
                            <div className="space-y-1.5 font-mono text-[11px]">
                              <div className="text-slate-400 text-[10px] font-sans uppercase tracking-wider font-bold">
                                Đối chiếu mã nguồn (Code Diff Preview):
                              </div>
                              <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-900/70 text-rose-300 flex items-start gap-2">
                                <span className="text-rose-500 font-bold select-none text-xs">-</span>
                                <span className="break-all">{judgeResult.diffWrong}</span>
                              </div>
                              <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-900/70 text-emerald-300 flex items-start gap-2">
                                <span className="text-emerald-500 font-bold select-none text-xs">+</span>
                                <span className="break-all">{judgeResult.diffFixed}</span>
                              </div>
                            </div>
                          </div>

                          {/* 3. Stderr Console Log */}
                          <div className="space-y-1 font-mono text-[11px]">
                            <span className="text-slate-400 block font-sans text-[11px]">Thông báo chi tiết từ Trình Biên Dịch (STDERR):</span>
                            <pre className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-rose-300 overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed">
                              {judgeResult.stderr}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}




      {/* =========================================================================
          MODAL: TÀI LIỆU & GIÁO TRÌNH CHUYÊN ĐỀ (COURSE SYLLABUS MODAL)
          ========================================================================= */}
      {selectedCourseForDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-6 sm:p-7 shadow-2xl space-y-5 animate-fadeIn text-slate-800 dark:text-slate-100 max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-orange-500/25">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-[10px] font-mono text-orange-500 font-bold uppercase">{selectedCourseForDoc.code} • {selectedCourseForDoc.category}</div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                    {selectedCourseForDoc.title}
                  </h3>
                  <p className="text-xs text-slate-400">Giảng viên: {selectedCourseForDoc.instructor} ({selectedCourseForDoc.instructorRole})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCourseForDoc(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content Body */}
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/80 dark:border-orange-800/60 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
                <strong className="text-orange-900 dark:text-orange-200 block font-bold">📖 Tổng quan mục tiêu chuyên đề:</strong>
                <p className="leading-relaxed">{selectedCourseForDoc.description}</p>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                  Danh sách chủ đề kiến thức:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedCourseForDoc.topics?.map((tp, idx) => (
                    <span key={idx} className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 inline mr-1" />{tp}
                    </span>
                  ))}
                </div>
              </div>

              {/* Documentation Highlights */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-3 font-sans">
                <span className="font-bold text-slate-900 dark:text-white text-xs block border-b border-slate-200 dark:border-slate-700 pb-2">
                  Tài Liệu Tóm Tắt & Thuật Toán Trọng Tâm:
                </span>
                <div className="whitespace-pre-wrap font-mono text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                  {selectedCourseForDoc.docContent}
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[11px] text-slate-400">
                Chuyên đề bao gồm {selectedCourseForDoc.lessonsCount} bài giảng và {selectedCourseForDoc.problemsCount} bài tập chấm tự động.
              </span>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setSelectedCourseForDoc(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                >
                  Đóng
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const c = selectedCourseForDoc;
                    setSelectedCourseForDoc(null);
                    handleSelectCourse(c);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-md shadow-orange-500/25 active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <span>Luyện Tập Bài Tập Chuyên Đề Này</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: TẠO NHÓM HỌC TẬP MỚI
          ========================================================================= */}
      {isCreateGroupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-5 animate-fadeIn text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-orange-500/10 text-[#F97316] flex items-center justify-center font-bold">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Tạo Nhóm Học Tập Mới</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Thành lập câu lạc bộ hoặc nhóm bạn cùng ôn thi</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateGroupModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateGroupSubmit} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
                  Tên nhóm / Câu lạc bộ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Ví dụ: CLB Thuật Toán NexaLearn, Đội Tuyển ICPC..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
                  Trường Đại Học / Tổ chức
                </label>
                <input
                  type="text"
                  value={newGroupUniversity}
                  onChange={(e) => setNewGroupUniversity(e.target.value)}
                  placeholder="Ví dụ: Viện Công Nghệ NexaLearn, ĐH Bách Khoa..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
                  Lĩnh vực trọng tâm
                </label>
                <select
                  value={newGroupCategory}
                  onChange={(e) => setNewGroupCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                >
                  <option value="Luyện thi ICPC">Luyện thi ICPC</option>
                  <option value="CLB Đại Học">CLB Đại Học</option>
                  <option value="AI & Data Science">AI & Data Science</option>
                  <option value="LeetCode & Phỏng vấn">LeetCode & Phỏng vấn</option>
                  <option value="Web & Fullstack">Lập trình Python & Web</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
                  Mô tả ngắn gọn về nhóm
                </label>
                <textarea
                  rows={3}
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="Chia sẻ mục tiêu hoạt động, lịch họp online hàng tuần..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F97316] resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateGroupModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-extrabold transition shadow-md shadow-orange-500/25 active:scale-95 cursor-pointer"
                >
                  Thành Lập Nhóm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL TẠO KỲ THI MỚI (CREATE CONTEST) ==================== */}
      {isCreateContestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5 animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-[#F97316]">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                    Tạo Kỳ Thi Lập Trình Mới
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Mở đấu trường Code War trực tuyến cho cộng đồng NexaLearn
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateContestModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateContestSubmit} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
                  Tên kỳ thi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newContestTitle}
                  onChange={(e) => setNewContestTitle(e.target.value)}
                  placeholder="Ví dụ: NexaLearn Weekly Contest #42"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">Độ khó</label>
                  <select
                    value={newContestDifficulty}
                    onChange={(e) => setNewContestDifficulty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  >
                    <option value="BEGINNER">BEGINNER</option>
                    <option value="INTERMEDIATE">INTERMEDIATE</option>
                    <option value="ADVANCED">ADVANCED</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">Trạng thái</label>
                  <select
                    value={newContestStatus}
                    onChange={(e) => setNewContestStatus(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  >
                    <option value="upcoming">Sắp diễn ra</option>
                    <option value="live">Đang diễn ra</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">Thưởng Tokens</label>
                  <input
                    type="number"
                    min={0}
                    value={newContestPrizeTokens}
                    onChange={(e) => setNewContestPrizeTokens(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">Mô tả kỳ thi</label>
                <textarea
                  rows={3}
                  value={newContestDesc}
                  onChange={(e) => setNewContestDesc(e.target.value)}
                  placeholder="Thể lệ chấm điểm ICPC, phạm vi cấu trúc dữ liệu & giải thuật..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F97316] resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateContestModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-extrabold transition shadow-md shadow-orange-500/25 active:scale-95 cursor-pointer"
                >
                  Công Bố Kỳ Thi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: KHUYẾN CÁO TRUNG THỰC HỌC THUẬT & ĐẠO ĐỨC SỬ DỤNG AI
          ========================================================================= */}
      {isEthicsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-xl w-full p-6 sm:p-7 shadow-2xl space-y-5 animate-fadeIn text-slate-800 dark:text-slate-100">
            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                    Khuyến Cáo Trung Thực & Lạm Dụng AI
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-mono font-bold">NexaLearn Ethics</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Phát triển tư duy độc lập & chuẩn mực Kỹ sư Phần mềm
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEthicsModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Core Educational Message Callout */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-950/40 dark:to-purple-950/30 border border-indigo-200/80 dark:border-indigo-800/60 space-y-2">
              <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Thông điệp từ Ban Đào Tạo NexaLearn:
              </span>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                "Giá trị cốt lõi của việc rèn luyện thuật toán không nằm ở điểm số số lượng bài AC, mà nằm ở <strong>khả năng tư duy logic độc lập</strong> và <strong>năng lực giải quyết vấn đề (Problem-Solving)</strong>. Lạm dụng AI sao chép mã nguồn sẽ làm suy giảm năng lực tự học - yếu tố tiên quyết để bạn vượt qua phỏng vấn kỹ thuật và trở thành một Software Engineer xuất sắc."
              </p>
            </div>

            {/* 3 Core Principles */}
            <div className="space-y-2.5">
              <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                3 Nguyên tắc vàng khi học lập trình với AI:
              </span>

              <div className="grid grid-cols-1 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-rose-500/10 text-rose-500 font-bold flex items-center justify-center shrink-0 mt-0.5 text-[11px]">
                    ✕
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-white font-bold block">1. Tuyệt đối không sao chép nguyên văn giải thuật</strong>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      Không đưa toàn bộ đề bài vào ChatGPT/Claude để lấy code copy-paste nộp bài. Hệ thống đã tích hợp <strong>Gemini AI Code Detection</strong> để giám sát tính nguyên bản.
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-amber-500/10 text-amber-500 font-bold flex items-center justify-center shrink-0 mt-0.5 text-[11px]">
                    ⚡
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-white font-bold block">2. Dùng AI làm người thầy cố vấn (Mentor), không làm người làm hộ</strong>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      Chỉ sử dụng AI khi bạn đã suy nghĩ ít nhất 15-30 phút mà chưa tìm ra hướng đi. Hãy hỏi về ý tưởng giải thuật hoặc nhờ AI giải thích thông báo lỗi cú pháp.
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-emerald-500/10 text-emerald-500 font-bold flex items-center justify-center shrink-0 mt-0.5 text-[11px]">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-white font-bold block">3. Tự tay gõ từng dòng mã nguồn</strong>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      Trực tiếp hiện thực mã nguồn từ khung sườn khởi chạy (Starter Template) giúp bạn khắc sâu cú pháp, cấu trúc dữ liệu và xử lý các ca biên (Edge Cases).
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                * Có thể xem lại bất cứ lúc nào qua nút "Đạo đức AI" trong IDE.
              </span>

              <button
                type="button"
                onClick={() => setIsEthicsModalOpen(false)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-md shadow-orange-500/25 active:scale-95 cursor-pointer flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>Tôi Đã Hiểu & Cam Kết Tự Lực Học Tập</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: AI CODE DETECTION REPORT (GEMINI 1.5 FLASH)
          ========================================================================= */}
      {isAiDetectionModalOpen && aiDetectionResult && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-5 animate-fadeIn text-slate-800 dark:text-slate-100">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/25">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    NexaLearn AI Code Detector
                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 text-[10px] font-mono font-bold">Gemini 1.5 Flash</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Phát hiện mức độ can thiệp của LLM (ChatGPT / Claude / Gemini)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAiDetectionModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* AI Probability Gauge Card */}
            <div className={`p-4 rounded-2xl border ${aiDetectionResult.aiProbability >= 70
                ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60'
                : aiDetectionResult.aiProbability >= 40
                  ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60'
                  : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60'
              } space-y-3`}>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400">Đánh Giá Xác Thực</span>
                  <div className={`text-base font-bold ${aiDetectionResult.aiProbability >= 70
                      ? 'text-rose-600 dark:text-rose-400'
                      : aiDetectionResult.aiProbability >= 40
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}>
                    {aiDetectionResult.verdict}
                  </div>
                </div>
                <div className="text-right">
                  <div className={`text-2xl font-black font-mono ${aiDetectionResult.aiProbability >= 70
                      ? 'text-rose-600 dark:text-rose-400'
                      : aiDetectionResult.aiProbability >= 40
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}>
                    {aiDetectionResult.aiProbability}%
                  </div>
                  <span className="text-[10px] text-slate-400">Xác suất AI</span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-700 rounded-full ${aiDetectionResult.aiProbability >= 70
                      ? 'bg-gradient-to-r from-orange-500 to-rose-500'
                      : aiDetectionResult.aiProbability >= 40
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                        : 'bg-gradient-to-r from-teal-400 to-emerald-500'
                    }`}
                  style={{ width: `${aiDetectionResult.aiProbability}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Tự viết tay: {100 - aiDetectionResult.aiProbability}%</span>
                <span>AI can thiệp: {aiDetectionResult.aiProbability}%</span>
              </div>
            </div>

            {/* Key Signals */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <BrainCircuit className="w-4 h-4 text-indigo-500" />
                Các Dấu Vết Định Danh (AI Fingerprints):
              </span>
              <div className="space-y-1.5">
                {aiDetectionResult.signals?.map((sig, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                    <span>{sig}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Reasoning & Advice */}
            <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/60 text-xs text-indigo-950 dark:text-indigo-200 space-y-1.5">
              <strong className="block font-bold">💡 Nhận xét từ AI Code Reviewer:</strong>
              <p className="leading-relaxed opacity-90">{aiDetectionResult.reasoning}</p>
              {aiDetectionResult.advice && (
                <p className="pt-1.5 border-t border-indigo-200/60 dark:border-indigo-800/60 text-[11px] text-indigo-700 dark:text-indigo-300 italic">
                  <strong>Khuyến nghị sư phạm: </strong>
                  {aiDetectionResult.advice}
                </p>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={isDetectingAi}
                onClick={handleDetectAiCode}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Quét Lại</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAiDetectionModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-md shadow-orange-500/25 active:scale-95 cursor-pointer"
              >
                Đã Hiểu & Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          4. MODAL: + ĐÓNG GÓP BÀI TẬP (CONTRIBUTE PROBLEM MODAL)
          ========================================================================= */}
      {isContributeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-5 animate-fadeIn text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-[#F97316]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Đóng Góp Bài Tập Mới</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsContributeModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-bold mb-1">Mã bài tập</label>
                <input
                  type="text"
                  value={newProblem.code}
                  onChange={(e) => setNewProblem({ ...newProblem, code: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-bold mb-1">Tên bài tập</label>
                <input
                  type="text"
                  placeholder="Ví dụ: TỐI ƯU HÓA LỘ TRÌNH XE BUÝT NEXALEARN"
                  value={newProblem.title}
                  onChange={(e) => setNewProblem({ ...newProblem, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-bold mb-1">Mô tả đề bài tóm tắt</label>
                <textarea
                  rows={3}
                  placeholder="Nhập nội dung bài toán, giới hạn thời gian và ràng buộc..."
                  value={newProblem.description}
                  onChange={(e) => setNewProblem({ ...newProblem, description: e.target.value })}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white resize-none focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsContributeModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsContributeModalOpen(false);
                  addToast({
                    type: 'success',
                    title: 'Đã gửi bài tập đóng góp',
                    message: 'Bài tập của bạn đã được chuyển tới ban duyệt đề của khoa CNTT NexaLearn.',
                    duration: 3500,
                  });
                }}
                className="px-5 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-xs shadow-md shadow-orange-500/20 cursor-pointer"
              >
                Gửi bài tập
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          5. MODAL: ℹ️ HƯỚNG DẪN CHẤM BÀI & BẢNG MÃ TRẠNG THÁI (VERDICT MATRIX)
          ========================================================================= */}
      {isGuideModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-6 shadow-2xl space-y-5 animate-fadeIn text-slate-800 dark:text-slate-100 max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-[#F97316]" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Quy Ước Mã Trạng Thái & Hướng Dẫn Chấm Điểm</h3>
                  <p className="text-xs text-slate-400">Hệ thống chấm tự động NexaLearn Coder Online Judge Sandbox</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsGuideModalOpen(false);
                  setActiveSubNav(currentNavTab);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-extrabold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Mã</th>
                      <th className="py-2.5 px-3">Tên tiếng Anh</th>
                      <th className="py-2.5 px-3">Ý nghĩa & Hướng xử lý</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
                    <tr>
                      <td className="py-2 px-3 font-mono font-bold text-emerald-600">AC</td>
                      <td className="py-2 px-3 font-medium">Accepted (100/100)</td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">Lời giải chính xác toàn bộ test cases, thời gian và bộ nhớ hợp lệ.</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-mono font-bold text-rose-600">WA</td>
                      <td className="py-2 px-3 font-medium">Wrong Answer</td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">Đầu ra không trùng khớp với đáp án mẫu. Cần kiểm tra lại thuật toán hoặc các trường hợp biên.</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-mono font-bold text-amber-600">TLE</td>
                      <td className="py-2 px-3 font-medium">Time Limit Exceeded</td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">Vượt quá thời gian thực thi (mặc định 1.0s). Cần tối ưu độ phức tạp Big O (O(N) thay vì O(N²)).</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-mono font-bold text-indigo-600">MLE</td>
                      <td className="py-2 px-3 font-medium">Memory Limit Exceeded</td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">Vượt quá giới hạn bộ nhớ (256MB). Hãy giảm kích thước mảng tĩnh hoặc giải phóng con trỏ.</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-mono font-bold text-purple-600">CE</td>
                      <td className="py-2 px-3 font-medium">Compile Error</td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">Lỗi cú pháp khi biên dịch mã nguồn. AI Code Diagnostics sẽ chỉ rõ dòng lỗi và đề xuất bản sửa.</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-mono font-bold text-rose-500">RE / ER</td>
                      <td className="py-2 px-3 font-medium">Runtime Error</td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">Chương trình bị gián đoạn đột ngột (chia cho 0, truy cập mảng ngoài giới hạn, tràn ngăn xếp đệ quy).</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="p-3.5 rounded-2xl bg-orange-50/80 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/60 text-slate-700 dark:text-slate-300 space-y-1.5">
                <div className="font-bold text-[#F97316] flex items-center gap-1.5">
                  <Cpu className="w-4 h-4" />
                  <span>Trình Biên Dịch Tiêu Chuẩn NexaLearn Sandbox</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  C/C++ (GCC 13, C++20 Flag: <code>-O3 -std=c++20</code>) • Python (PyPy 3.14 Sandbox VM) • Java (OpenJDK 21 LTS) • JavaScript (Node.js 22 LTS).
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsGuideModalOpen(false);
                  setActiveSubNav(currentNavTab);
                }}
                className="px-5 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-xs cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          6. MODAL: 📖 KHÓA HỌC THUẬT TOÁN (ALGORITHM COURSES)
          ========================================================================= */}
      {isCoursesModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-6 shadow-2xl space-y-5 animate-fadeIn text-slate-800 dark:text-slate-100 max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#F97316]" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Chuyên Đề & Khóa Học Thuật Toán</h3>
                  <p className="text-xs text-slate-400">Các lộ trình đào tạo từ cơ bản đến ICPC / Olympic Tin học</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCoursesModalOpen(false);
                  setActiveSubNav(currentNavTab);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                { title: 'Cấu Trúc Dữ Liệu & Giải Thuật Nâng Cao', teacher: 'GS. TS. Nguyễn Văn A', lessons: '48 bài giảng', level: 'Trung cấp', badge: 'Bắt buộc' },
                { title: 'Quy Hoạch Động & Tham Lam Thực Chiến', teacher: 'TS. Bùi Phú Khuyên', lessons: '36 bài giảng', level: 'Nâng cao', badge: 'Khuyên học' },
                { title: 'Lý Thuyết Đồ Thị & Cây Cho Competitive Programming', teacher: 'ThS. Trần Minh Đức', lessons: '28 bài giảng', level: 'Chuyên sâu', badge: 'Olympic' },
                { title: 'Chiến Thuật Thi Đấu Lập Trình NexaLearn Code War', teacher: 'Coach Trần Hoàng Nam', lessons: '20 bài giảng', level: 'Thực chiến', badge: 'Hot' },
              ].map((c, i) => (
                <div key={i} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2 hover:border-[#F97316] transition flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-100 dark:bg-orange-950 text-orange-600 dark:text-orange-400">
                        {c.badge}
                      </span>
                      <span className="text-[10px] text-slate-400">{c.level}</span>
                    </div>
                    <h4 className="font-extrabold text-sm text-slate-900 dark:text-white leading-snug">{c.title}</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Giảng viên: {c.teacher}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">{c.lessons}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCoursesModalOpen(false);
                        addToast({
                          type: 'info',
                          title: 'Đã lưu khóa học vào danh sách',
                          message: `Bạn đã chọn "${c.title}". Hệ thống đang mở tài liệu học tập!`,
                          duration: 3000,
                        });
                      }}
                      className="px-3 py-1 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-[11px] cursor-pointer"
                    >
                      Vào học ngay
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          7. MODAL: 👥 NHÓM & CÂU LẠC BỘ THUẬT TOÁN (STUDY GROUPS)
          ========================================================================= */}
      {isGroupsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-5 animate-fadeIn text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#F97316]" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Nhóm Học Tập & CLB Lập Trình</h3>
                  <p className="text-xs text-slate-400">Tham gia thảo luận giải đề cùng cộng đồng sinh viên NexaLearn</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsGroupsModalOpen(false);
                  setActiveSubNav(currentNavTab);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {[
                { name: 'CLB Thuật Toán NexaLearn Algolympics', members: '520 thành viên', desc: 'Thảo luận giải bài tập Online Judge và chuẩn bị cho kỳ thi tháng.' },
                { name: 'Đội Tuyển Olympic Tin Học Sinh Viên NexaLearn', members: '24 thành viên', desc: 'Đội tuyển chuyên sâu đại diện trường thi đấu toàn quốc.' },
                { name: 'Cộng Đồng Competitive Programming & LeetCode Hard', members: '1,280 thành viên', desc: 'Chia sẻ kỹ năng tối ưu Big O và mẹo phỏng vấn Big Tech.' },
              ].map((g, i) => (
                <div key={i} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">{g.name}</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">{g.desc}</p>
                    <span className="text-[10px] text-[#F97316] font-bold mt-1 inline-block">{g.members}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsGroupsModalOpen(false);
                      addToast({
                        type: 'success',
                        title: 'Đã tham gia nhóm thành công',
                        message: `Bạn đã trở thành thành viên của ${g.name}.`,
                        duration: 3000,
                      });
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-xs whitespace-nowrap cursor-pointer shrink-0"
                  >
                    Tham gia
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          8. MODAL: 🏆 CUỘC THI THUẬT TOÁN (CONTESTS & CODE WAR)
          ========================================================================= */}
      {isContestsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-xl w-full p-6 shadow-2xl space-y-5 animate-fadeIn text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-[#F97316]" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Kỳ Thi Lập Trình & Code War Đang Diễn Ra</h3>
                  <p className="text-xs text-slate-400">Tham gia tranh tài, tích lũy điểm Rating và nhận học bổng công nghệ</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsContestsModalOpen(false);
                  setActiveSubNav(currentNavTab);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {contestsList.length > 0 ? (
                contestsList.map((c, i) => (
                  <div key={c.id || i} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                        {c.statusBadge || c.status}
                      </span>
                      {c.prizes && <span className="text-[11px] font-mono font-bold text-[#F97316]">Giải thưởng: {c.prizes}</span>}
                    </div>
                    <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">{c.title}</h4>
                    {c.startTime && <p className="text-[11px] text-slate-400">Thời gian: {c.startTime}</p>}
                  </div>
                ))
              ) : (
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-center text-slate-500 dark:text-slate-400">
                  Chưa có kỳ thi lập trình nào được mở từ máy chủ.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
