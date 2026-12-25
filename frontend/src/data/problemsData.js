/**
 * =========================================================================
 * MULTILINGUAL ALGORITHM & CODING CONTEST PROBLEMS (NexaLearn V9)
 * Full-Stack Real-Time i18n Data Store: vi (Tiếng Việt), en (English), jp (日本語)
 * =========================================================================
 */

export const contestProblems = [
  {
    id: 'P2045',
    code: 'P2045',
    title: {
      vi: 'Xếp Lịch Thi Học Kỳ Thông Minh',
      en: 'Semester Exam Scheduling',
      jp: '学期試験スケジューリング',
    },
    category: {
      vi: 'QUY HOẠCH ĐỘNG & ĐỒ THỊ',
      en: 'DYNAMIC PROGRAMMING & GRAPHS',
      jp: '動的計画法＆グラフ理論',
    },
    author: 'TS. Lê Hoàng Long',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 18,
    totalSubmissions: 64,
    difficulty: {
      vi: 'Trung bình',
      en: 'Medium',
      jp: '普通',
    },
    timeLimit: '1.0s',
    memoryLimit: '256MB',
    tags: ['ĐỒ THỊ', 'TÔ MÀU ĐỒ THỊ', 'THAM LAM', 'LẬP TRÌNH CÁ NHÂN THÁNG'],
    description: {
      vi: `Phòng Đào tạo NexaLearn cần xếp lịch thi học kỳ cho N môn học. Có M cặp môn học có học viên đăng ký trùng nhau nên không được xếp thi trong cùng một ca thi.
Mỗi ca thi cần một phòng thi riêng biệt. Hãy tính số ca thi tối thiểu cần thiết để tất cả các môn đều được tổ chức thi mà không có bất kỳ học viên nào bị trùng ca thi.`,
      en: `The NexaLearn Academic Office needs to schedule semester final exams for N subjects. There are M pairs of subjects that share common students, meaning they cannot be scheduled in the same exam slot.
Find the minimum number of exam time slots required so that no student has conflicting exams.`,
      jp: `NexaLearn教務課はN科目の期末試験をスケジュールする必要があります。共通の受講生がいるM組の科目ペアは、同じ試験枠に設定することはできません。
試験時間の重複を避けつつ、すべての科目を実施するために必要な最小の試験枠数を計算してください。`,
    },
    inputFormat: {
      vi: `Dòng đầu tiên chứa hai số nguyên N và M (1 ≤ N ≤ 100, 0 ≤ M ≤ N*(N-1)/2).
M dòng tiếp theo, mỗi dòng chứa hai số nguyên u và v (1 ≤ u, v ≤ N, u ≠ v) biểu diễn hai môn học bị xung đột học viên.`,
      en: `The first line contains two integers N and M (1 ≤ N ≤ 100, 0 ≤ M ≤ N*(N-1)/2).
The next M lines each contain two integers u and v (1 ≤ u, v ≤ N, u ≠ v) representing two subjects with student conflict.`,
      jp: `最初の行に2つの整数 N と M (1 ≤ N ≤ 100, 0 ≤ M ≤ N*(N-1)/2) が与えられます。
続く M 行には、それぞれ2つの整数 u と v (1 ≤ u, v ≤ N, u ≠ v) が与えられ、競合する科目を表します。`,
    },
    outputFormat: {
      vi: `In ra một số nguyên duy nhất là số ca thi tối thiểu cần sử dụng.`,
      en: `Print a single integer representing the minimum number of exam slots required.`,
      jp: `必要な最小試験枠数を表す整数を1行に出力してください。`,
    },
    sampleInput: `4 4\n1 2\n2 3\n3 4\n4 1`,
    sampleOutput: `2`,
    explanation: {
      vi: `Có thể xếp ca 1: môn 1 và môn 3; ca 2: môn 2 và môn 4. Tổng cộng cần tối thiểu 2 ca thi.`,
      en: `We can assign Slot 1: subjects 1 and 3; Slot 2: subjects 2 and 4. Total minimum slots = 2.`,
      jp: `スロット1に科目1と3、スロット2に科目2と4を配置できます。合計2つのスロットが必要です。`,
    },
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

    vector<vector<int>> adj(n + 1);
    for (int i = 0; i < m; i++) {
        int u, v;
        cin >> u >> v;
        adj[u].push_back(v);
        adj[v].push_back(u);
    }

    vector<int> result(n + 1, -1);
    result[1] = 0;
    vector<bool> available(n + 1, false);

    for (int u = 2; u <= n; u++) {
        for (int v : adj[u]) {
            if (result[v] != -1) available[result[v]] = true;
        }
        int cr;
        for (cr = 0; cr < n; cr++) {
            if (!available[cr]) break;
        }
        result[u] = cr;
        for (int v : adj[u]) {
            if (result[v] != -1) available[result[v]] = false;
        }
    }

    int maxColor = 0;
    for (int i = 1; i <= n; i++) maxColor = max(maxColor, result[i]);
    cout << maxColor + 1 << "\n";
    return 0;
}`,
      python: `import sys

def solve():
    input_data = sys.stdin.read().split()
    if not input_data:
        return
    n, m = int(input_data[0]), int(input_data[1])
    adj = [[] for _ in range(n + 1)]
    idx = 2
    for _ in range(m):
        u, v = int(input_data[idx]), int(input_data[idx+1])
        adj[u].append(v)
        adj[v].append(u)
        idx += 2

    color = [-1] * (n + 1)
    color[1] = 0

    for u in range(2, n + 1):
        used = set(color[v] for v in adj[u] if color[v] != -1)
        c = 0
        while c in used:
            c += 1
        color[u] = c

    print(max(color[1:]) + 1)

if __name__ == '__main__':
    solve()`,
      java: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int m = sc.nextInt();
        List<List<Integer>> adj = new ArrayList<>();
        for (int i = 0; i <= n; i++) adj.add(new ArrayList<>());
        for (int i = 0; i < m; i++) {
            int u = sc.nextInt();
            int v = sc.nextInt();
            adj.get(u).add(v);
            adj.get(v).add(u);
        }
        int[] result = new int[n + 1];
        Arrays.fill(result, -1);
        result[1] = 0;
        for (int u = 2; u <= n; u++) {
            Set<Integer> used = new HashSet<>();
            for (int v : adj.get(u)) {
                if (result[v] != -1) used.add(result[v]);
            }
            int cr = 0;
            while (used.contains(cr)) cr++;
            result[u] = cr;
        }
        int maxColor = 0;
        for (int i = 1; i <= n; i++) maxColor = Math.max(maxColor, result[i]);
        System.out.println(maxColor + 1);
    }
}`,
      javascript: `const fs = require('fs');

function main() {
    const input = fs.readFileSync(0, 'utf-8').trim().split(/\s+/);
    if (input.length < 2) return;
    const n = parseInt(input[0], 10);
    const m = parseInt(input[1], 10);
    const adj = Array.from({ length: n + 1 }, () => []);
    let idx = 2;
    for (let i = 0; i < m; i++) {
        const u = parseInt(input[idx++], 10);
        const v = parseInt(input[idx++], 10);
        adj[u].push(v);
        adj[v].push(u);
    }
    const color = new Array(n + 1).fill(-1);
    color[1] = 0;
    for (let u = 2; u <= n; u++) {
        const used = new Set(adj[u].map(v => color[v]).filter(c => c !== -1));
        let c = 0;
        while (used.has(c)) c++;
        color[u] = c;
    }
    const maxColor = Math.max(...color.slice(1));
    console.log(maxColor + 1);
}

main();`,
    },
  },
  {
    id: 'P2053',
    code: 'P2053',
    title: {
      vi: 'Dự Án Khởi Nghiệp Tối Ưu',
      en: 'Optimal Startup Venture Investment',
      jp: 'スタートアップベンチャー最適投資',
    },
    category: {
      vi: 'QUY HOẠCH ĐỘNG & BAO GÓI',
      en: 'DYNAMIC PROGRAMMING & KNAPSACK',
      jp: '動的計画法＆ナップサック',
    },
    author: 'TS. Bùi Phú Khuyên',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 4,
    totalSubmissions: 26,
    difficulty: {
      vi: 'Trung bình',
      en: 'Medium',
      jp: '普通',
    },
    timeLimit: '1.0s',
    memoryLimit: '256MB',
    tags: ['LẬP TRÌNH CÁ NHÂN THÁNG', 'QUY HOẠCH ĐỘNG', 'THAM LAM'],
    description: {
      vi: `Quỹ đầu tư NexaLearn chuẩn bị đầu tư cho N dự án tiềm năng. Mỗi dự án i cần vốn đầu tư C[i] và mang lại lợi nhuận dự kiến P[i].
Với ngân sách tối đa M, hãy chọn các dự án sao cho tổng vốn không vượt quá M và tổng lợi nhuận thu về là lớn nhất.`,
      en: `The NexaLearn Venture Fund is allocating investments across N startup projects. Project i requires capital C[i] and yields profit P[i].
Given total budget M, select projects to maximize profit without exceeding M.`,
      jp: `NexaLearnベンチャーファンドはN件のスタートアッププロジェクトへの投資を計画しています。プロジェクトiは資本C[i]を必要とし、利益P[i]をもたらします。
予算上限Mのもとで、総資本がMを超えないように最大の利益を得るプロジェクトの組み合わせを選択してください。`,
    },
    inputFormat: {
      vi: `Dòng đầu gồm N và M (1 ≤ N ≤ 100, 1 ≤ M ≤ 10^4). N dòng sau, mỗi dòng chứa C[i] và P[i] (1 ≤ C[i] ≤ M, 1 ≤ P[i] ≤ 10^5).`,
      en: `Line 1: N and M (1 ≤ N ≤ 100, 1 ≤ M ≤ 10^4). Next N lines: C[i] and P[i] (1 ≤ C[i] ≤ M, 1 ≤ P[i] ≤ 10^5).`,
      jp: `1行目：N と M (1 ≤ N ≤ 100, 1 ≤ M ≤ 10^4)。続くN行：C[i] と P[i] (1 ≤ C[i] ≤ M, 1 ≤ P[i] ≤ 10^5)。`,
    },
    outputFormat: {
      vi: `In ra tổng lợi nhuận lớn nhất có thể đạt được.`,
      en: `Print the maximum achievable total profit.`,
      jp: `達成可能な最大総利益を出力してください。`,
    },
    sampleInput: `4 50\n20 60\n10 30\n30 120\n15 40`,
    sampleOutput: `180`,
    explanation: {
      vi: `Chọn dự án 1 (vốn 20, lợi nhuận 60) và dự án 3 (vốn 30, lợi nhuận 120) cho tổng vốn 50 <= 50 và lợi nhuận cực đại 180.`,
      en: `Choose project 1 (cost 20, profit 60) and project 3 (cost 30, profit 120): total cost 50 <= 50, max profit 180.`,
      jp: `プロジェクト1 (20, 60) とプロジェクト3 (30, 120) を選ぶと総コスト50以下で最大利益180になります。`,
    },
    solutions: {
      python: `import sys

def solve():
    lines = sys.stdin.read().split()
    if not lines:
        return
    n, m = int(lines[0]), int(lines[1])
    dp = [0] * (m + 1)
    idx = 2
    for _ in range(n):
        c, p = int(lines[idx]), int(lines[idx+1])
        idx += 2
        for w in range(m, c - 1, -1):
            if dp[w - c] + p > dp[w]:
                dp[w] = dp[w - c] + p
    print(dp[m])

if __name__ == '__main__':
    solve()`,
      cpp: `#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);
    int n, m;
    if (!(cin >> n >> m)) return 0;
    vector<long long> dp(m + 1, 0);
    for (int i = 0; i < n; i++) {
        int c; long long p;
        cin >> c >> p;
        for (int w = m; w >= c; w--) {
            dp[w] = max(dp[w], dp[w - c] + p);
        }
    }
    cout << dp[m] << "\n";
    return 0;
}`,
    },
  },
  {
    id: 'P2047',
    code: 'P2047',
    title: {
      vi: 'Truy Vết Gói Tin Độc Hại',
      en: 'Malicious Packet Trace & PQC Shield',
      jp: '悪意あるパケット追跡＆耐量子防御',
    },
    category: {
      vi: 'AN NINH MẠNG & PQC',
      en: 'CYBERSECURITY & NETWORKS',
      jp: 'サイバーセキュリティ＆ネットワーク',
    },
    author: 'TS. Lê Hoàng Long',
    authorRole: 'NEXALEARN FACULTY',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    acCount: 12,
    totalSubmissions: 45,
    difficulty: {
      vi: 'Khó',
      en: 'Hard',
      jp: '難しい',
    },
    timeLimit: '2.0s',
    memoryLimit: '512MB',
    tags: ['CYBERSECURITY', 'TRIE', 'STRING SEARCHING', 'KMP'],
    description: {
      vi: `Hệ thống Firewall NexaLearn nhận được chuỗi log chứa N gói tin mạng. Có K mẫu chữ ký mã độc cần phát hiện.
Hãy xác định số lượng gói tin độc hại chứa ít nhất một mẫu chữ ký nhận diện.`,
      en: `The NexaLearn firewall receives an inspection log of N network packets. There are K malicious signature patterns to monitor.
Determine the count of packets containing at least one known malicious signature.`,
      jp: `NexaLearnファイアウォールはN個のネットワークパケット検査ログを受信しました。監視すべきK個の不正シグネチャパターンがあります。
少なくとも1つの既知のシグネチャを含む不正パケットの数をカウントしてください。`,
    },
    inputFormat: {
      vi: `Dòng đầu gồm N và K (1 ≤ N, K ≤ 10^4). N dòng sau là các chuỗi gói tin. K dòng tiếp theo là các mẫu chữ ký.`,
      en: `First line: N and K (1 ≤ N, K ≤ 10^4). Next N lines: packet strings. Next K lines: signature strings.`,
      jp: `1行目：N と K (1 ≤ N, K ≤ 10^4)。続くN行：パケット文字列。続くK行：シグネチャ文字列。`,
    },
    outputFormat: {
      vi: `In ra số lượng gói tin độc hại phát hiện được.`,
      en: `Print the total count of detected malicious packets.`,
      jp: `検出された不正パケットの総数を出力してください。`,
    },
    sampleInput: `3 2\nEXPLOIT_PAYLOAD_V9\nNORMAL_TRAFFIC_DATA\nATTACK_DETECTED_HERE\nPAYLOAD\nATTACK`,
    sampleOutput: `2`,
    explanation: {
      vi: `Gói 1 chứa 'PAYLOAD' và Gói 3 chứa 'ATTACK'. Có 2 gói tin độc hại.`,
      en: `Packet 1 contains 'PAYLOAD' and Packet 3 contains 'ATTACK'. Total 2 malicious packets.`,
      jp: `パケット1は'PAYLOAD'を含み、パケット3は'ATTACK'を含みます。合計2パケットが不正です。`,
    },
    solutions: {
      python: `import sys

def solve():
    lines = sys.stdin.read().split()
    if not lines:
        return
    n, k = int(lines[0]), int(lines[1])
    packets = lines[2:2+n]
    signatures = lines[2+n:2+n+k]
    count = 0
    for p in packets:
        if any(sig in p for sig in signatures):
            count += 1
    print(count)

if __name__ == '__main__':
    solve()`,
    },
  },
];

export const INITIAL_PROBLEMS = contestProblems;

/**
 * Returns localized starter code templates with comments translated into the active UI language
 * @param {string} language 'python' | 'cpp' | 'java' | 'javascript' | 'rust' | 'go'
 * @param {string} [uiLang='vi'] 'vi' | 'en' | 'jp'
 * @returns {string}
 */
export const getLocalizedStarterTemplate = (language = 'python', uiLang = 'vi') => {
  const norm = uiLang === 'ja' ? 'jp' : (uiLang || 'vi');

  const comments = {
    vi: {
      todo: '// TODO: Viết mã nguồn giải thuật của bạn tại đây',
      pyTodo: '# TODO: Viết mã nguồn giải thuật của bạn tại đây',
      readInput: '// Đọc dữ liệu từ luồng nhập chuẩn (stdin)',
      pyReadInput: '# Đọc dữ liệu từ luồng nhập chuẩn (stdin)',
      output: '// Xuất kết quả ra luồng chuẩn (stdout)',
      pyOutput: '# Xuất kết quả ra luồng chuẩn (stdout)',
    },
    en: {
      todo: '// TODO: Write your algorithm solution here',
      pyTodo: '# TODO: Write your algorithm solution here',
      readInput: '// Read input data from standard input (stdin)',
      pyReadInput: '# Read input data from standard input (stdin)',
      output: '// Print output to standard output (stdout)',
      pyOutput: '# Print output to standard output (stdout)',
    },
    jp: {
      todo: '// TODO: ここにアルゴリズムの解答コードを記述してください',
      pyTodo: '# TODO: ここにアルゴリズムの解答コードを記述してください',
      readInput: '// 標準入力 (stdin) からデータを読み込みます',
      pyReadInput: '# 標準入力 (stdin) からデータを読み込みます',
      output: '// 標準出力 (stdout) に結果を出力します',
      pyOutput: '# 標準出力 (stdout) に結果を出力します',
    },
  };

  const c = comments[norm] || comments.vi;

  switch (language.toLowerCase()) {
    case 'cpp':
    case 'c++':
      return `#include <iostream>
#include <vector>
#include <string>
#include <algorithm>

using namespace std;

int main() {
    // Fast I/O
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    ${c.todo}
    ${c.readInput}

    ${c.output}

    return 0;
}`;

    case 'python':
    case 'py':
      return `import sys

def solve():
    ${c.pyReadInput}
    lines = sys.stdin.read().split()
    if not lines:
        return

    ${c.pyTodo}

    ${c.pyOutput}

if __name__ == '__main__':
    solve()`;

    case 'java':
      return `import java.util.*;
import java.io.*;

public class Main {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        ${c.todo}
        ${c.readInput}

        ${c.output}
    }
}`;

    case 'javascript':
    case 'js':
      return `const fs = require('fs');

function main() {
    ${c.readInput}
    const input = fs.readFileSync(0, 'utf-8').trim();
    if (!input) return;

    ${c.todo}

    ${c.output}
}

main();`;

    default:
      return `# ${c.pyTodo}\n`;
  }
};

export default {
  contestProblems,
  INITIAL_PROBLEMS,
  getLocalizedStarterTemplate,
};
