# NexaLearn · Bàn giao kiểm thử LMS

Phạm vi là mã nguồn trong workspace và cơ sở dữ liệu SQLite cô lập. Đợt này chưa cập nhật mã nguồn, MySQL, file hoặc đơn hàng production. Triển khai công khai cần chờ kiểm thử staging và xác nhận.

## Kết quả và cách tái hiện

| Hạng mục | Sửa và tái hiện | Kết quả |
| --- | --- | --- |
| Đăng nhập, tải lại và phân quyền | Mở URL dashboard khi đang khôi phục phiên. Guard chờ kết quả, cho thử lại khi mất mạng và trở về URL yêu cầu sau đăng nhập. Đăng xuất toàn bộ thiết bị thu hồi access token và refresh token cũ. | PASS · API đăng ký, sai mật khẩu, đăng nhập, refresh, thu hồi và phân quyền học viên/giảng viên/admin. PASS · Unit test guard. NOT TESTED · Tải lại bằng trình duyệt thật và OAuth production. |
| Hoàn thành ở 0% | Ghi danh → gửi xác nhận hoàn thành ở giây 0 → gửi các mẫu phát liên tục → gửi lại. Máy chủ chỉ ghi nhận video khi đạt 90% thời lượng được xác nhận. Đọc tài liệu và đạt quiz có quy tắc riêng. | PASS · Không hoàn thành ở 0%, cập nhật ở ngưỡng, không trùng lần hoàn thành. NOT TESTED · Phát thật qua nhiều tab trên staging. |
| Số liệu học viên | Mở Khóa học của tôi và Dashboard sau khi học. Số bài và thời lượng dùng dữ liệu máy chủ. Một lần xem được xác nhận sẽ không được cộng thêm lần thứ hai qua dữ liệu cục bộ. | PASS · Dữ liệu API và unit test thống kê frontend. NOT TESTED · Đối chiếu số liệu đã tồn tại trên MySQL production. |
| Quiz và chứng chỉ | Tra cứu theo ID quiz hoặc endpoint theo ID bài học. Thử ID sai, khóa chưa ghi danh, làm trượt, thi lại, hoàn thành khóa và tải PDF. Chứng chỉ chỉ được cấp khi hoàn thành khóa, có QR trỏ về trang xác thực. | PASS · API 404 khi ID sai, 403 cho khóa trả phí chưa ghi danh, điểm và ngưỡng 80%, tái thi, chứng chỉ duy nhất, PDF và API tra cứu. NOT TESTED · Quét QR bằng camera thật. |
| Camera | Chọn xem thử camera hoặc từ chối quyền rồi bắt đầu làm bài. Camera chỉ hiển thị cục bộ. | NOT TESTED · Hành vi quyền camera trên trình duyệt thật. |
| Dữ liệu khóa học | Xem trước thay đổi danh mục Excel và React + FastAPI, sửa bài Excel khi không có tệp video, cập nhật câu hỏi của quiz chưa có lượt thi. Video dài hơn 7 giờ có mốc thời lượng 30 phút. | NOT TESTED · Migration nội dung trên bản sao MySQL và video dài thực tế. Bài Excel có tệp video sai chủ đề cần cung cấp video thay thế. |
| MP4, VTT, podcast, AI | Phát MP4 với Range, chuyển phụ đề tiếng Anh/Việt, tải podcast khi có MP3 thật và thử lại khi AI lỗi. Transcript chỉ hiển thị ngôn ngữ đã có mốc VTT. | PASS · MP4 thật, HTTP 206, VTT và timestamp, metadata MP3 do FFmpeg tạo, phản hồi lỗi podcast/flashcard/tóm tắt. NOT TESTED · TTS, AI Coach thật và dữ liệu phụ đề trên VPS. |
| Giá, giỏ hàng và thanh toán | So tổng giá gốc combo với giá bán. Tạo đơn bằng giá máy chủ và gửi lại webhook thử nghiệm. | PASS · 980.000đ xuống 890.000đ tính 9%; giá đơn hàng, webhook mô phỏng, ghi danh chỉ một lần. NOT TESTED · UI giỏ hàng hoặc webhook thực từ SePay Sandbox. |
| Giao diện, bảo mật, email | Danh mục trước phần gói học; gỡ khối đối tác chưa xác minh khỏi dashboard và gắn nhãn nội dung văn bằng minh họa. Mật khẩu mới từ 12 ký tự; email được xác thực qua liên kết riêng. | PASS · Cú pháp frontend và API xác thực email với bộ gửi giả lập. NOT TESTED · Responsive, console, trạng thái rỗng qua trình duyệt thật và SMTP thực tế. |
| Bản build | Cài dependency sạch trên Linux rồi build Vite. | FAIL · Workspace thiếu `@rollup/rollup-linux-x64-gnu`; máy hiện tại không phân giải được npm registry. Chromium cũng không khởi động được trong phiên này. |

## Bằng chứng

- [Kết quả kiểm thử backend HTTP](lms-evidence/backend-tests.txt).
- [Ảnh chứng chỉ từ luồng HTTP kiểm thử](lms-evidence/qa-certificate.png) và [PDF gốc](lms-evidence/qa-certificate.pdf). Cả hai dùng dữ liệu QA và miền dành cho kiểm thử.
- Logic bảo vệ route và thống kê đạt 2 test Node. Toàn bộ 70 file nguồn frontend qua bộ phân tích cú pháp JSX/JS.

## Lần chạy staging cục bộ ngày 24/12/2026

| Kiểm tra | Kết quả |
| --- | --- |
| FastAPI với SQLite riêng | PASS · 11/11. Hai test mới gọi endpoint khởi tạo Google OAuth qua ASGI. Với thông tin QA, endpoint trả HTTP 200, `mode=oauth2`, đúng host Google và callback. Khi thiếu cấu hình trên staging, endpoint trả HTTP 503. Chưa kiểm tra trao đổi mã với Google. |
| Khởi tạo schema mới trên MySQL 8.0.46 | PASS · DDL bảng và index từ SQLAlchemy chạy qua `mysqld --initialize --init-file` với datadir tạm. Truy vấn `information_schema.tables` trả đủ 56/56 bảng. Chưa chạy migration trên dữ liệu cũ hoặc luồng API kết nối MySQL. |
| Frontend | PASS · 2/2 test Node. Đã phân tích 70 file, kiểm tra đường dẫn 216 import tương đối và 585 lượt import icon từ entry ESM của Lucide. Tailwind sinh 149.319 byte CSS. |
| Build Vite và trình duyệt | BLOCKED · Cài sạch trên bản sao không lấy được dependency Linux. DNS npm trả `EAI_AGAIN`. Bản dependency có sẵn thiếu Rollup Linux. Chưa có `dist` mới hoặc ảnh trình duyệt từ bản này. |

[Log và số liệu lần chạy staging](lms-evidence/staging-checks.txt).

Trên máy staging Linux có mạng, chạy từ thư mục dự án:

~~~bash
bash qa/build-staging.sh
~~~

Script tạo thư mục tạm riêng, cài từ lockfile, chạy test Node và build. Sau đó script cài Playwright trong thư mục tạm, mở Vite preview trên cổng loopback do hệ điều hành cấp và lưu ảnh desktop/mobile cùng log. Bộ test trình duyệt dùng phản hồi API mô phỏng. Đường dẫn build và bằng chứng được in ra terminal.

## Chạy lại trong môi trường kiểm thử

~~~bash
cd backend
python -m unittest discover -v -s tests -p test_lms_qa.py
~~~

Bộ test dùng SQLite trong bộ nhớ và khóa ngẫu nhiên riêng. Trong phiên sandbox hiện tại, đặt `NEXALEARN_QA_INLINE=1` để chạy các handler đồng bộ trên luồng kiểm thử vì cơ chế đánh thức luồng qua socket bị chặn. Phương án này không kiểm chứng tranh chấp khóa MySQL. Cần FFmpeg để kiểm thử media thật.

~~~bash
cd frontend
node tests/lms-qa.test.mjs
~~~

Tạo bản sao mã nguồn frontend trên Linux có DNS tới npm rồi chạy `npm ci --include=optional` và `npm run build`. Dùng thư mục `dist` mới làm bản build staging; bản `dist` có sẵn trong repo không chứa các chỉnh sửa này.

## Database và triển khai sau phê duyệt

1. Sao lưu MySQL và thư mục lưu trữ. Khởi động backend staging với bản sao database. Schema sync bổ sung số phiên trên `users`, cột xác thực email và cột lấy mẫu tiến độ trong `video_progress`. Migration không xóa dữ liệu học viên.
2. Từ thư mục backend staging, chạy `python -m app.qa_catalog_migration` để xem trước nội dung bị ảnh hưởng. So khớp video bài Excel 1.2 rồi chỉ chạy lại với `--apply` sau khi duyệt. Script giữ nguyên đề đã có lượt thi.
3. Dùng cấu hình OAuth, SMTP, SePay Sandbox và AI/TTS riêng cho staging. Hoàn tất kiểm thử Firefox/Chromium và mobile với tải lại route, giỏ hàng, luồng học, từ chối camera, API lỗi và URL không tồn tại. Kiểm tra video, VTT tiếng Việt, SMTP và webhook provider thực tế.
4. Chỉ dùng `deploy/ubuntu/deploy.sh` trên production sau khi có bản build, kết quả staging và xác nhận của chủ dự án. Seed mẫu chỉ nạp nếu chủ động đặt `NEXALEARN_IMPORT_SEED=1`.

## Vị trí thay đổi

- Phiên và quyền: `frontend/src/components/ProtectedRoute.jsx`, `frontend/src/api/axiosClient.js`, `frontend/src/store/useAppStore.js`, `backend/app/core/security.py`, `backend/app/routers/auth.py`.
- Tiến độ và chứng chỉ: `backend/app/routers/videos.py`, `backend/app/routers/quizzes.py`, `backend/app/routers/courses.py`, `backend/app/services/course_service.py`, `backend/app/services/certificate_generator.py`, `frontend/src/pages/LearningWorkspace.jsx`, `frontend/src/pages/QuizPage.jsx`.
- Danh mục và thanh toán: `backend/app/qa_catalog_migration.py`, `backend/app/core/plans.py`, `backend/app/routers/payment.py`, `frontend/src/pages/CatalogPage.jsx`, `frontend/src/components/MembershipPlansSection.jsx`.
- QA: `backend/tests/test_lms_qa.py` và `frontend/tests/lms-qa.test.mjs`.
