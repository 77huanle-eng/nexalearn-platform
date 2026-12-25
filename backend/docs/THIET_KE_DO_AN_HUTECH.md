# BÁO CÁO THIẾT KẾ KIẾN TRÚC HỆ THỐNG
## ĐỀ TÀI: XÂY DỰNG HỆ THỐNG AI AGENT TỰ ĐỘNG LẬP KẾ HOẠCH VÀ THỰC THI NHIỆM VỤ ĐA BƯỚC
**Khoa Công nghệ Thông tin — Trường Đại học Công nghệ TP.HCM (HUTECH)**

---

## 1. TỔNG QUAN KIẾN TRÚC HỆ THỐNG

Hệ thống được thiết kế theo mô hình kiến trúc phân lớp hiện đại (**Layered Architecture**), phân tách rõ ràng trách nhiệm giữa tầng giao diện, tầng nghiệp vụ, tầng điều phối trí tuệ nhân tạo và tầng tự động hóa quy trình:

```mermaid
flowchart TD
    subgraph Client_Layer ["1. Tầng Trình Diễn (Presentation Layer)"]
        UI["React Frontend / Web Client"]
    end

    subgraph API_Layer ["2. Tầng Nghiệp Vụ & Dịch Vụ (FastAPI Backend)"]
        FastAPI["FastAPI REST Server"]
        AuthModule["Xác thực & Quản lý Quota"]
        TaskService["Task Service & Repositories"]
    end

    subgraph Agent_Layer ["3. Tầng Điều Phối Trí Tuệ Nhân Tạo (Agent Layer)"]
        Orchestrator["LangGraph StateGraph Engine"]
        LLM["Google Gemini API (Planner & Analyzer)"]
        Tools["Tool Registry (Web Search, Doc Generator)"]
    end

    subgraph Data_Layer ["4. Tầng Dữ Liệu & Lưu Trữ (Data Layer)"]
        MySQL[("MySQL 8.0+ Database")]
        Storage["Storage (Word / Excel Artifacts)"]
    end

    subgraph Automation_Layer ["5. Tầng Tự Động Hóa & Phân Phối (Delivery Layer)"]
        Outbox["Transactional Outbox Pattern"]
        N8N["n8n Workflow Engine"]
        SMTP["Email / SMTP Service"]
    end

    UI <-->|HTTP / REST API| FastAPI
    FastAPI --> AuthModule
    FastAPI --> TaskService
    TaskService <--> MySQL
    FastAPI --> Orchestrator
    Orchestrator <--> LLM
    Orchestrator <--> Tools
    Tools --> Storage
    Tools <--> MySQL
    FastAPI --> Outbox
    Outbox --> N8N
    N8N --> SMTP
    N8N -->|Callback POST /api/v1/n8n/callback| FastAPI
```

### Các thành phần cốt lõi:
1. **React Frontend**: Giao diện người dùng phục vụ nhập mục tiêu (goal), xem tiến độ từng bước thời gian thực, xem trước tài liệu và thực hiện phê duyệt (Human-in-the-loop).
2. **FastAPI Backend (Python 3.14 / SQLAlchemy 2.0)**: Cung cấp hệ thống RESTful API chuẩn mực, quản lý phiên làm việc, phân quyền người dùng, kiểm soát hạn mức (Quota), và xử lý Transaction an toàn.
3. **LangGraph Orchestrator**: Framework đồ thị trạng thái quản lý chu trình suy luận của Agent, hỗ trợ chuyển trạng thái linh hoạt, xử lý phân nhánh điều kiện, retry khi gặp lỗi tạm thời và tạo điểm dừng chờ người dùng phê duyệt.
4. **Google Gemini API**: Đóng vai trò là "bộ não" lập kế hoạch phân rã subtasks từ văn bản ngôn ngữ tự nhiên thành JSON Schema chuẩn hóa.
5. **MySQL 8.0+**: Cơ sở dữ liệu quan hệ lưu trữ bền vững trạng thái Task, TaskStep, ToolExecution, Source, Artifact và AuditTrail.
6. **n8n Workflow Engine**: Đảm nhiệm tách rời khâu gửi email và chuyển giao kết quả ra bên ngoài, có cơ chế kiểm tra Idempotency chống gửi trùng.

---

## 2. SƠ ĐỒ USE CASE (USE CASE DIAGRAM)

```mermaid
flowchart LR
    User((Người dùng))
    Admin((Quản trị viên))
    n8nSys((n8n Workflow))

    subgraph Platform ["AI Agent Automation Platform"]
        UC1([Tạo nhiệm vụ mới])
        UC2([Xem tiến độ & các bước])
        UC3([Xem tài liệu Artifacts])
        UC4([Phê duyệt kết quả])
        UC5([Từ chối / Yêu cầu sửa])
        UC6([Hủy nhiệm vụ])
        UC7([Cấu hình hạn mức Quota])
        UC8([Xem nhật ký Audit Log])
        UC9([Nhận Webhook & Gửi email])
        UC10([Gửi Callback kết quả])
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5
    User --> UC6

    Admin --> UC7
    Admin --> UC8
    Admin -- "Kế thừa quyền" --> User

    UC4 -.->|Kích hoạt| UC9
    n8nSys --> UC9
    n8nSys --> UC10
    UC10 -.->|Cập nhật COMPLETED| UC2
```

### Thuyết minh Use Case:
- **Người dùng (User)**: Khởi tạo tác vụ bằng văn bản tự nhiên, theo dõi Agent lập kế hoạch và thực thi từng bước, tải về tệp Word/Excel thành phẩm, và đóng vai trò **Human-in-the-loop** quyết định cho phép gửi email hay từ chối.
- **Quản trị viên (Admin)**: Quản lý danh sách người dùng, cấp quota tác vụ hàng ngày và theo dõi nhật ký kiểm toán hệ thống.
- **Hệ thống n8n**: Đóng vai trò Actor ngoại vi, nhận tín hiệu khi có phê duyệt và gửi trả kết quả callback về backend.

---

## 3. SƠ ĐỒ TRÌNH TỰ (SEQUENCE DIAGRAM)

```mermaid
sequenceDiagram
    autonumber
    actor User as Người dùng
    participant UI as React Client
    participant API as FastAPI Backend
    participant LG as LangGraph Orchestrator
    participant Gemini as Google Gemini API
    participant Tools as Tool Registry
    participant DB as MySQL 8.0
    participant N8N as n8n Engine
    participant Mail as Dịch vụ Email

    Note over User, DB: GIAI ĐOẠN 1: KHỞI TẠO VÀ LẬP KẾ HOẠCH
    User->>UI: Nhập mục tiêu & chọn định dạng (docx, xlsx)
    UI->>API: POST /api/v1/tasks
    API->>DB: INSERT INTO tasks (status=PENDING)
    API-->>UI: 201 Created (task_id)

    User->>UI: Bấm "Bắt đầu thực thi"
    UI->>API: POST /api/v1/tasks/{id}/execute
    API->>LG: Kích hoạt AgentOrchestrator.run_task()
    LG->>Gemini: Yêu cầu phân tích mục tiêu & tạo JSON Plan
    Gemini-->>LG: Trả về JSON Plan (3-5 bước)
    LG->>DB: Lưu các bước vào bảng task_steps

    Note over LG, DB: GIAI ĐOẠN 2: THỰC THI ĐA BƯỚC VÀ TẠO BÁO CÁO
    loop Cho từng TaskStep trong kế hoạch
        LG->>DB: UPDATE task_steps SET status='RUNNING'
        LG->>Tools: Gọi công cụ tương ứng (WebSearch / Analyze)
        Tools->>DB: Lưu nguồn thu thập vào bảng sources
        Tools-->>LG: Trả về dữ liệu trích xuất
        LG->>DB: UPDATE task_steps SET status='COMPLETED'
    end

    LG->>Tools: Gọi DocumentGenerator (docx / xlsx)
    Tools->>DB: Lưu metadata và checksum SHA-256 vào artifacts
    LG->>DB: UPDATE tasks SET status='WAITING_APPROVAL'
    LG-->>API: Hoàn tất quy trình Agent Loop
    API-->>UI: Thông báo "Task đang chờ phê duyệt"

    Note over User, Mail: GIAI ĐOẠN 3: HUMAN-IN-THE-LOOP & N8N DELIVERY
    User->>UI: Xem trước file báo cáo & nguồn trích dẫn
    alt Trường hợp người dùng TỪ CHỐI (REJECT)
        User->>UI: Bấm "Từ chối" kèm lý do
        UI->>API: POST /api/v1/tasks/{id}/reject
        API->>DB: UPDATE tasks SET status='FAILED'
    else Trường hợp người dùng PHÊ DUYỆT (APPROVE)
        User->>UI: Bấm "Phê duyệt phát hành"
        UI->>API: POST /api/v1/tasks/{id}/approve
        API->>DB: Lưu Approval & ghi nhận OutboxEvent
        API->>N8N: Bắn HTTP POST Webhook (kèm Idempotency Key)
        API-->>UI: 200 OK (Đã duyệt & xếp hàng gửi)
        
        N8N->>Mail: Gửi email kèm nội dung báo cáo
        Mail-->>N8N: Xác nhận gửi thành công
        N8N->>API: POST /api/v1/n8n/callback (success=true)
        API->>DB: UPDATE email_logs (status='SENT'), tasks (status='COMPLETED')
    end
```

---

## 4. SƠ ĐỒ QUAN HỆ THỰC THỂ CƠ SỞ DỮ LIỆU (DATABASE ERD)

```mermaid
erDiagram
    users ||--o{ tasks : "creates"
    users ||--o{ approvals : "decides"
    users ||--o{ audit_logs : "triggers"
    
    tasks ||--o{ task_steps : "contains"
    tasks ||--o{ sources : "references"
    tasks ||--o{ artifacts : "produces"
    tasks ||--o{ approvals : "requires"
    tasks ||--o{ email_logs : "dispatches"
    
    task_steps ||--o{ tool_executions : "executes"
    artifacts ||--o{ artifact_citations : "cites"
    sources ||--o{ artifact_citations : "cited_in"

    users {
        bigint_unsigned id PK
        varchar_255 email UK
        varchar_255 hashed_password
        varchar_150 full_name
        enum role "ADMIN, USER"
        int daily_quota
        int used_quota
        boolean is_active
        datetime created_at
    }

    tasks {
        bigint_unsigned id PK
        bigint_unsigned user_id FK
        text goal
        enum status "PENDING, PLANNING, RUNNING, WAITING_APPROVAL, APPROVED, COMPLETED, FAILED, CANCELLED"
        json deliverables_config
        boolean email_delivery
        varchar_255 recipient_email
        text error_message
        datetime created_at
    }

    task_steps {
        bigint_unsigned id PK
        bigint_unsigned task_id FK
        int step_order
        varchar_255 name
        varchar_100 tool_name
        enum status "PENDING, RUNNING, COMPLETED, FAILED, SKIPPED"
        json input_data
        json output_data
        int retry_count
        datetime started_at
        datetime completed_at
    }

    tool_executions {
        bigint_unsigned id PK
        bigint_unsigned task_step_id FK
        varchar_100 tool_name
        json input_payload
        json output_payload
        enum status "RUNNING, SUCCESS, FAILED, TIMEOUT"
        int attempt_number
        bigint execution_time_ms
        datetime created_at
    }

    sources {
        bigint_unsigned id PK
        bigint_unsigned task_id FK
        varchar_2048 url
        char_64 url_hash
        varchar_500 title
        mediumtext content_summary
        decimal reliability_score
        datetime created_at
    }

    artifacts {
        bigint_unsigned id PK
        bigint_unsigned task_id FK
        varchar_255 filename
        enum artifact_type "DOCX, XLSX, PDF, CSV"
        varchar_1000 file_path
        bigint file_size_bytes
        char_64 checksum_sha256
        int version
        boolean is_active
        datetime created_at
    }

    approvals {
        bigint_unsigned id PK
        bigint_unsigned task_id FK
        bigint_unsigned user_id FK
        enum approval_type "PLAN_APPROVAL, DELIVERABLE_APPROVAL"
        enum status "PENDING, APPROVED, REJECTED, NEEDS_REVISION"
        text feedback
        datetime decided_at
    }

    email_logs {
        bigint_unsigned id PK
        bigint_unsigned task_id FK
        varchar_255 recipient
        varchar_500 subject
        enum status "PENDING, SENT, FAILED"
        varchar_100 n8n_execution_id
        datetime sent_at
    }

    outbox_events {
        bigint_unsigned id PK
        varchar_100 event_type
        varchar_100 aggregate_id
        json payload
        enum status "PENDING, PUBLISHED, FAILED"
        datetime created_at
    }

    idempotency_records {
        bigint_unsigned id PK
        varchar_255 idempotency_key UK
        varchar_100 operation
        json response_payload
        datetime created_at
    }
```

---

## 5. SƠ ĐỒ ĐỒ THỊ TRẠNG THÁI LANGGRAPH (AGENT WORKFLOW)

```mermaid
flowchart TD
    START([Bắt đầu: Initial State]) --> PlannerNode[Node 1: Planner Node<br>Gọi Gemini API tạo JSON Plan]
    PlannerNode --> ValidatorNode[Node 2: Validator Node<br>Kiểm tra cấu trúc & lưu DB]

    ValidatorNode --> Cond1{Kế hoạch hợp lệ?}
    Cond1 -- "Không (Lỗi định dạng)" --> NodeFailed[Đánh dấu Task FAILED] --> END_NODE([Kết thúc])
    Cond1 -- "Hợp lệ" --> StepExecutorNode[Node 3: Step Executor Node<br>Gọi WebSearch / Analyze Tool]

    StepExecutorNode --> Cond2{Còn bước chưa chạy?}
    Cond2 -- "Còn bước tiếp theo" --> StepExecutorNode
    Cond2 -- "Đã chạy hết các bước" --> DocGeneratorNode[Node 4: Document Generator<br>Khởi tạo Word .docx và Excel .xlsx]

    DocGeneratorNode --> ApprovalGateNode[Node 5: Approval Gate Node<br>Đặt Task = WAITING_APPROVAL]
    ApprovalGateNode --> END_NODE
```

### Thuyết minh các điểm chốt chặn quan trọng:
1. **Validator Node**: Đảm bảo AI không sinh ra các bước vòng lặp vô tận, kiểm tra số lượng bước nằm trong giới hạn an toàn ($1 \le \text{steps} \le 10$).
2. **Step Executor Loop**: Lưu trạng thái `TaskStep` và `ToolExecution` vào MySQL ở từng bước giúp hệ thống có khả năng phục hồi (Resume) nếu gặp sự cố mạng mà không phải chạy lại từ đầu.
3. **Approval Gate**: Điểm ngắt chủ động (Interrupt/Gate). Agent không tự ý gửi email ra ngoài mà bắt buộc dừng lại ở trạng thái `WAITING_APPROVAL` để bảo vệ an toàn thông tin theo nguyên tắc **Human-in-the-loop**.

---

## 6. QUY TRÌNH TỰ ĐỘNG HÓA N8N VÀ CHÍNH SÁCH BẢO MẬT

1. **Transactional Outbox Pattern**: Khi người dùng duyệt báo cáo, sự kiện gửi email được ghi vào bảng `outbox_events` trong cùng một Database Transaction. Nếu n8n tạm thời mất kết nối, dữ liệu không bao giờ bị mất mát và được thử lại tự động.
2. **Idempotency Record**: Mỗi yêu cầu gửi kèm một mã băm duy nhất `idempotency_key = delivery_task_{task_id}`. n8n hoặc backend sẽ chặn tuyệt đối mọi hành vi gửi email lặp lại.
3. **Quyền quyết định thuộc Backend**: n8n không thể tự ý kích hoạt gửi email nếu Backend chưa xác nhận trạng thái là `APPROVED`.
