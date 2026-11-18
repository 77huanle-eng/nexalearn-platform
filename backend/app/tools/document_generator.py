"""
Document Generator: Tự động khởi tạo tài liệu báo cáo thực tế từ dữ liệu nguồn & phân tích LLM.
- Hỗ trợ: DOCX (Word), XLSX (Excel), PDF (ReportLab Unicode), CSV (UTF-8 BOM).
- Tổng hợp nội dung và bảng chỉ số thực tế bằng `LLMService(tier="reasoning")` từ `sources` + `analysis`.
- Tự động lưu file vào `storage/artifacts`, tính SHA-256 checksum và ghi nhận bản ghi `Artifact` vào MySQL.
"""
import csv
import hashlib
import json
import logging
import os
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from app.core.config import settings
from app.db.session import get_db_context
from app.models.artifact import Artifact, ArtifactType
from app.services.llm_service import LLMService

logger = logging.getLogger(__name__)


def _register_reportlab_unicode_fonts() -> Tuple[str, str]:
    """Đăng ký font TTF hỗ trợ tiếng Việt cho ReportLab, fallback Helvetica nếu không có TTF."""
    try:
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont

        candidates = [
            (r"C:\Windows\Fonts\arial.ttf", r"C:\Windows\Fonts\arialbd.ttf", "ArialUnicode", "ArialUnicodeBold"),
            (r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\segoeuib.ttf", "SegoeUnicode", "SegoeUnicodeBold"),
            (r"C:\Windows\Fonts\tahoma.ttf", r"C:\Windows\Fonts\tahomabd.ttf", "TahomaUnicode", "TahomaUnicodeBold"),
            ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "DejaVuSans", "DejaVuSansBold"),
            ("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", "NotoSans", "NotoSansBold"),
        ]
        registered = set(pdfmetrics.getRegisteredFontNames())
        for reg_path, bold_path, reg_name, bold_name in candidates:
            if os.path.isfile(reg_path):
                if reg_name not in registered:
                    pdfmetrics.registerFont(TTFont(reg_name, reg_path))
                if os.path.isfile(bold_path):
                    if bold_name not in registered:
                        pdfmetrics.registerFont(TTFont(bold_name, bold_path))
                    return reg_name, bold_name
                return reg_name, reg_name
    except Exception as exc:
        logger.warning(f"[DocumentGenerator] Khong the dang ky Unicode TTF font cho ReportLab: {exc}")
    return "Helvetica", "Helvetica-Bold"


class DocumentGenerator:
    @staticmethod
    def _synthesize_report_data(
        task_id: int,
        goal: str,
        research_data: Optional[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """
        Dùng `LLMService(tier='reasoning')` tổng hợp cấu trúc báo cáo, nhận định và bảng chỉ số
        từ `sources` và `analysis` thực tế. Raise RuntimeError nếu thiếu dữ liệu hoặc LLM thất bại.
        """
        data = research_data or {}
        sources: List[Dict[str, Any]] = data.get("sources") or []
        analysis = data.get("analysis")

        # Nếu caller chưa truyền sources vào research_data, thử nạp từ DB
        if not sources:
            try:
                from app.models.source import Source

                with get_db_context() as db:
                    db_sources = db.query(Source).filter(Source.task_id == task_id).all()
                    sources = [
                        {
                            "id": s.id,
                            "title": s.title,
                            "url": s.url,
                            "summary": s.content_summary,
                            "reliability_score": float(s.reliability_score or 0.0),
                        }
                        for s in db_sources
                    ]
            except Exception as exc:
                logger.warning(f"[DocumentGenerator] Khong the doc sources tu DB cho Task #{task_id}: {exc}")

        sources_brief = [
            {
                "title": str(s.get("title") or "Nguồn tài liệu")[:180],
                "url": str(s.get("url") or ""),
                "summary": str(s.get("summary") or s.get("content_summary") or s.get("raw_text") or "")[:600],
                "reliability_score": s.get("reliability_score"),
            }
            for s in sources[:12]
        ]

        if not sources_brief and not analysis:
            raise RuntimeError(
                f"Không có dữ liệu nguồn hoặc phân tích để tổng hợp báo cáo cho Task #{task_id}."
            )

        llm = LLMService(tier="reasoning")
        prompt = (
            f"MỤC TIÊU NHIỆM VỤ (TASK-{task_id:04d}):\n{goal}\n\n"
            f"KẾT QUẢ PHÂN TÍCH ĐÃ CÓ:\n{json.dumps(analysis, ensure_ascii=False, default=str)[:3000] if analysis else 'Chưa có phân tích trước'}\n\n"
            f"CÁC NGUỒN DỮ LIỆU ĐÃ THU THẬP ({len(sources_brief)} nguồn):\n"
            f"{json.dumps(sources_brief, ensure_ascii=False)[:6000]}\n\n"
            "Hãy tổng hợp thành báo cáo phân tích chuyên nghiệp hoàn toàn dựa trên dữ liệu thực tế ở trên "
            "(tuyệt đối KHÔNG bịa đặt số liệu không có trong nguồn). Trả về DUY NHẤT JSON hợp lệ:\n"
            "{\n"
            '  "executive_summary": "<Tóm tắt điều hành 3-5 câu sát mục tiêu>",\n'
            '  "sections": [\n'
            '    {"heading": "<Tiêu đề mục>", "paragraphs": ["<Đoạn phân tích chi tiết>"], "bullets": ["<Luận điểm có dẫn nguồn>"]}\n'
            "  ],\n"
            '  "kpi_table": {\n'
            '    "columns": ["Hạng mục / Chỉ số", "Giá trị / Thực trạng", "Đánh giá / Xu hướng", "Nguồn dẫn chứng"],\n'
            '    "rows": [["...", "...", "...", "..."]]\n'
            "  },\n"
            '  "conclusion": "<Kết luận và khuyến nghị hành động cụ thể>"\n'
            "}"
        )
        with get_db_context() as db:
            raw_reply, _ = llm.generate_content_with_usage(
                prompt=prompt,
                system_instruction=(
                    "Bạn là Biên tập viên Báo cáo Nghiên cứu cấp cao. "
                    "Chỉ sử dụng bằng chứng từ các nguồn được cung cấp và trả về DUY NHẤT JSON hợp lệ."
                ),
                tier="reasoning",
                db=db,
                task_id=task_id,
                feature="document_synthesis",
                max_tokens=3072,
                temperature=0.2,
            )
        parsed = LLMService._extract_json_dict(raw_reply)
        if not isinstance(parsed, dict) or not parsed.get("sections"):
            raise RuntimeError(
                f"LLM synthesis cho Task #{task_id} không trả về JSON báo cáo hợp lệ có 'sections'."
            )
        parsed["sources"] = sources_brief
        parsed["synthesized_by"] = "llm_reasoning"
        return parsed

    @staticmethod
    def generate_deliverables(
        task_id: int,
        goal: str,
        formats: List[str],
        research_data: Optional[Dict[str, Any]] = None,
    ) -> List[Dict[str, Any]]:
        """
        Sinh ra các file báo cáo theo định dạng người dùng yêu cầu: docx, xlsx, pdf, csv.
        """
        storage_dir = os.path.abspath(settings.ARTIFACTS_DIR)
        os.makedirs(storage_dir, exist_ok=True)

        synthesized = DocumentGenerator._synthesize_report_data(task_id, goal, research_data)
        enriched_data = {**(research_data or {}), "_synthesized": synthesized}

        created_artifacts: List[Dict[str, Any]] = []
        seen_formats = set()

        for fmt in formats or ["docx"]:
            fmt_lower = str(fmt).lower().strip()
            if not fmt_lower or fmt_lower in seen_formats:
                continue
            seen_formats.add(fmt_lower)

            if fmt_lower == "docx":
                art = DocumentGenerator._generate_docx(task_id, goal, storage_dir, enriched_data)
            elif fmt_lower == "xlsx":
                art = DocumentGenerator._generate_xlsx(task_id, goal, storage_dir, enriched_data)
            elif fmt_lower == "pdf":
                art = DocumentGenerator._generate_pdf(task_id, goal, storage_dir, enriched_data)
            elif fmt_lower == "csv":
                art = DocumentGenerator._generate_csv(task_id, goal, storage_dir, enriched_data)
            else:
                logger.warning(f"[!] Dinh dang '{fmt}' chua ho tro sinh tu dong, bo qua.")
                art = None

            if art:
                created_artifacts.append(art)

        return created_artifacts

    @staticmethod
    def _generate_docx(
        task_id: int,
        goal: str,
        storage_dir: str,
        research_data: Optional[Dict[str, Any]],
    ) -> Optional[Dict[str, Any]]:
        try:
            from docx import Document

            synth = (research_data or {}).get("_synthesized") or DocumentGenerator._synthesize_report_data(
                task_id, goal, research_data
            )
            doc = Document()

            title = doc.add_heading("BÁO CÁO KẾT QUẢ NGHIÊN CỨU & THỰC THI NHIỆM VỤ", level=0)
            title.alignment = 1

            p_meta = doc.add_paragraph()
            p_meta.add_run(f"Mã nhiệm vụ: TASK-{task_id:04d}\n").bold = True
            p_meta.add_run(f"Thời gian lập: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}\n")
            p_meta.add_run(f"Đơn vị thực hiện: Hệ thống AI Agent Đa bước NexaLearn ({synth.get('synthesized_by', 'ai')})\n")

            doc.add_heading("1. Mục tiêu công việc", level=1)
            doc.add_paragraph(goal)

            doc.add_heading("2. Tóm tắt điều hành", level=1)
            doc.add_paragraph(str(synth.get("executive_summary") or ""))

            doc.add_heading("3. Nội dung phân tích chuyên sâu", level=1)
            for idx, sec in enumerate(synth.get("sections") or [], start=1):
                if not isinstance(sec, dict):
                    continue
                doc.add_heading(f"3.{idx}. {sec.get('heading') or f'Mục {idx}'}", level=2)
                for para in sec.get("paragraphs") or []:
                    if str(para).strip():
                        doc.add_paragraph(str(para).strip())
                for bullet in sec.get("bullets") or []:
                    if str(bullet).strip():
                        doc.add_paragraph(str(bullet).strip(), style="List Bullet")

            kpi = synth.get("kpi_table") or {}
            cols = kpi.get("columns") or []
            rows = kpi.get("rows") or []
            if cols and rows:
                doc.add_heading("4. Bảng tổng hợp chỉ số & bằng chứng", level=1)
                table = doc.add_table(rows=1, cols=len(cols))
                table.style = "Table Grid"
                hdr_cells = table.rows[0].cells
                for c_idx, col_name in enumerate(cols):
                    hdr_cells[c_idx].text = str(col_name)
                for r in rows:
                    row_cells = table.add_row().cells
                    for c_idx in range(len(cols)):
                        val = r[c_idx] if c_idx < len(r) else ""
                        row_cells[c_idx].text = str(val)

            doc.add_heading("5. Danh mục nguồn tham khảo & Bằng chứng", level=1)
            sources = synth.get("sources") or (research_data or {}).get("sources") or []
            if sources:
                for s in sources:
                    line = f"{s.get('title')} ({s.get('url')})"
                    if s.get("summary"):
                        line += f" — {str(s.get('summary'))[:240]}"
                    doc.add_paragraph(line, style="List Bullet")
            else:
                doc.add_paragraph("Chưa có nguồn tham khảo trực tuyến nào được lưu cho nhiệm vụ này.")

            doc.add_heading("6. Kết luận & Khuyến nghị", level=1)
            doc.add_paragraph(str(synth.get("conclusion") or ""))

            filename = f"BaoCao_NhiemVu_TASK_{task_id:04d}.docx"
            filepath = os.path.join(storage_dir, filename)
            doc.save(filepath)

            return DocumentGenerator._save_artifact_record(
                task_id=task_id,
                filename=filename,
                artifact_type=ArtifactType.DOCX,
                filepath=filepath,
            )
        except Exception as e:
            logger.error(f"[-] Loi sinh file Word (.docx): {e}")
            return None

    @staticmethod
    def _generate_xlsx(
        task_id: int,
        goal: str,
        storage_dir: str,
        research_data: Optional[Dict[str, Any]],
    ) -> Optional[Dict[str, Any]]:
        try:
            from openpyxl import Workbook
            from openpyxl.styles import Alignment, Font, PatternFill

            synth = (research_data or {}).get("_synthesized") or DocumentGenerator._synthesize_report_data(
                task_id, goal, research_data
            )
            wb = Workbook()
            ws = wb.active
            ws.title = "Tong_Hop_Phan_Tich"

            header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
            header_fill = PatternFill(start_color="1F497D", end_color="1F497D", fill_type="solid")
            align_center = Alignment(horizontal="center", vertical="center")

            kpi = synth.get("kpi_table") or {}
            cols = kpi.get("columns") or ["Hạng mục", "Giá trị", "Đánh giá", "Nguồn"]
            rows = kpi.get("rows") or []

            last_col_letter = chr(ord("A") + max(0, min(len(cols), 10) - 1))
            ws.merge_cells(f"A1:{last_col_letter}1")
            ws["A1"] = f"BÁO CÁO PHÂN TÍCH NHIỆM VỤ TASK-{task_id:04d}"
            ws["A1"].font = Font(name="Calibri", size=14, bold=True, color="1F497D")
            ws["A1"].alignment = align_center

            ws["A2"] = "Mục tiêu:"
            ws["A2"].font = Font(name="Calibri", size=10, bold=True)
            ws["B2"] = goal
            ws["A3"] = "Tóm tắt:"
            ws["A3"].font = Font(name="Calibri", size=10, bold=True)
            ws["B3"] = str(synth.get("executive_summary") or "")

            header_row = 5
            for col_idx, h in enumerate(cols, 1):
                cell = ws.cell(row=header_row, column=col_idx, value=str(h))
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = align_center

            for r_offset, row in enumerate(rows, header_row + 1):
                for c_idx in range(1, len(cols) + 1):
                    val = row[c_idx - 1] if (c_idx - 1) < len(row) else ""
                    ws.cell(row=r_offset, column=c_idx, value=str(val))

            from openpyxl.utils import get_column_letter

            for col_idx, col in enumerate(ws.columns, start=1):
                max_len = max((len(str(cell.value or "")) for cell in col if cell.row > 1), default=14)
                col_letter = get_column_letter(col_idx)
                ws.column_dimensions[col_letter].width = min(max(max_len + 4, 14), 55)

            # Sheet 2: Danh sách nguồn thu thập thực tế
            ws_src = wb.create_sheet("Nguon_Tham_Khao")
            src_headers = ["STT", "Tiêu đề nguồn", "URL", "Độ tin cậy", "Tóm tắt nội dung"]
            for c_idx, h in enumerate(src_headers, 1):
                cell = ws_src.cell(row=1, column=c_idx, value=h)
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = align_center

            sources = synth.get("sources") or (research_data or {}).get("sources") or []
            for s_idx, s in enumerate(sources, start=1):
                ws_src.cell(row=s_idx + 1, column=1, value=s_idx)
                ws_src.cell(row=s_idx + 1, column=2, value=str(s.get("title") or ""))
                ws_src.cell(row=s_idx + 1, column=3, value=str(s.get("url") or ""))
                ws_src.cell(row=s_idx + 1, column=4, value=s.get("reliability_score") if s.get("reliability_score") is not None else "")
                ws_src.cell(row=s_idx + 1, column=5, value=str(s.get("summary") or ""))

            for col_idx, col in enumerate(ws_src.columns, start=1):
                max_len = max((len(str(cell.value or "")) for cell in col), default=12)
                col_letter = get_column_letter(col_idx)
                ws_src.column_dimensions[col_letter].width = min(max(max_len + 4, 14), 60)

            filename = f"SoLieu_ThongKe_TASK_{task_id:04d}.xlsx"
            filepath = os.path.join(storage_dir, filename)
            wb.save(filepath)

            return DocumentGenerator._save_artifact_record(
                task_id=task_id,
                filename=filename,
                artifact_type=ArtifactType.XLSX,
                filepath=filepath,
            )
        except Exception as e:
            logger.error(f"[-] Loi sinh file Excel (.xlsx): {e}")
            return None

    @staticmethod
    def _generate_pdf(
        task_id: int,
        goal: str,
        storage_dir: str,
        research_data: Optional[Dict[str, Any]],
    ) -> Optional[Dict[str, Any]]:
        """Sinh tài liệu PDF chuẩn Unicode (hỗ trợ Tiếng Việt) bằng ReportLab."""
        try:
            from xml.sax.saxutils import escape as xml_escape
            from reportlab.lib import colors
            from reportlab.lib.pagesizes import A4
            from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
            from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

            synth = (research_data or {}).get("_synthesized") or DocumentGenerator._synthesize_report_data(
                task_id, goal, research_data
            )
            font_regular, font_bold = _register_reportlab_unicode_fonts()

            filename = f"BaoCao_NhiemVu_TASK_{task_id:04d}.pdf"
            filepath = os.path.join(storage_dir, filename)

            doc = SimpleDocTemplate(
                filepath,
                pagesize=A4,
                rightMargin=40,
                leftMargin=40,
                topMargin=44,
                bottomMargin=44,
                title=f"Bao cao TASK-{task_id:04d}",
            )

            styles = getSampleStyleSheet()
            title_style = ParagraphStyle(
                "UnicodeTitle",
                parent=styles["Title"],
                fontName=font_bold,
                fontSize=16,
                leading=22,
                textColor=colors.HexColor("#1F497D"),
                spaceAfter=10,
            )
            h1_style = ParagraphStyle(
                "UnicodeH1",
                parent=styles["Heading1"],
                fontName=font_bold,
                fontSize=12.5,
                leading=17,
                textColor=colors.HexColor("#0F172A"),
                spaceBefore=10,
                spaceAfter=6,
            )
            h2_style = ParagraphStyle(
                "UnicodeH2",
                parent=styles["Heading2"],
                fontName=font_bold,
                fontSize=11,
                leading=15,
                textColor=colors.HexColor("#1E3A8A"),
                spaceBefore=8,
                spaceAfter=4,
            )
            body_style = ParagraphStyle(
                "UnicodeBody",
                parent=styles["Normal"],
                fontName=font_regular,
                fontSize=10,
                leading=14.5,
                textColor=colors.HexColor("#1E293B"),
                spaceAfter=5,
            )

            story: List[Any] = [
                Paragraph(xml_escape("BÁO CÁO KẾT QUẢ NGHIÊN CỨU & THỰC THI NHIỆM VỤ"), title_style),
                Paragraph(
                    xml_escape(f"Mã nhiệm vụ: TASK-{task_id:04d} | Thời gian: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}"),
                    body_style,
                ),
                Spacer(1, 8),
                Paragraph(xml_escape("1. Mục tiêu công việc"), h1_style),
                Paragraph(xml_escape(goal), body_style),
                Paragraph(xml_escape("2. Tóm tắt điều hành"), h1_style),
                Paragraph(xml_escape(str(synth.get("executive_summary") or "")), body_style),
                Paragraph(xml_escape("3. Phân tích chuyên sâu"), h1_style),
            ]

            for idx, sec in enumerate(synth.get("sections") or [], start=1):
                if not isinstance(sec, dict):
                    continue
                story.append(Paragraph(xml_escape(f"3.{idx}. {sec.get('heading') or f'Mục {idx}'}"), h2_style))
                for para in sec.get("paragraphs") or []:
                    if str(para).strip():
                        story.append(Paragraph(xml_escape(str(para).strip()), body_style))
                for bullet in sec.get("bullets") or []:
                    if str(bullet).strip():
                        story.append(Paragraph(f"• {xml_escape(str(bullet).strip())}", body_style))

            kpi = synth.get("kpi_table") or {}
            cols = kpi.get("columns") or []
            rows = kpi.get("rows") or []
            if cols and rows:
                story.append(Paragraph(xml_escape("4. Bảng tổng hợp chỉ số & bằng chứng"), h1_style))
                table_data = [[Paragraph(xml_escape(str(c)), body_style) for c in cols]]
                for r in rows[:25]:
                    table_data.append([
                        Paragraph(xml_escape(str(r[i] if i < len(r) else "")), body_style)
                        for i in range(len(cols))
                    ])
                col_width = (A4[0] - 80) / max(1, len(cols))
                tbl = Table(table_data, colWidths=[col_width] * len(cols), repeatRows=1)
                tbl.setStyle(
                    TableStyle([
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#DBEAFE")),
                        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("PADDING", (0, 0), (-1, -1), 5),
                    ])
                )
                story.append(tbl)
                story.append(Spacer(1, 8))

            story.append(Paragraph(xml_escape("5. Nguồn tham khảo & Kết luận"), h1_style))
            sources = synth.get("sources") or (research_data or {}).get("sources") or []
            for s in sources[:12]:
                story.append(Paragraph(f"• {xml_escape(str(s.get('title') or ''))} ({xml_escape(str(s.get('url') or ''))})", body_style))
            story.append(Paragraph(xml_escape(str(synth.get("conclusion") or "")), body_style))

            doc.build(story)
            return DocumentGenerator._save_artifact_record(
                task_id=task_id,
                filename=filename,
                artifact_type=ArtifactType.PDF,
                filepath=filepath,
            )
        except Exception as e:
            logger.error(f"[-] Loi sinh file PDF (.pdf): {e}")
            return None

    @staticmethod
    def _generate_csv(
        task_id: int,
        goal: str,
        storage_dir: str,
        research_data: Optional[Dict[str, Any]],
    ) -> Optional[Dict[str, Any]]:
        """Sinh file CSV chuẩn UTF-8 BOM từ bảng phân tích & nguồn thu thập thực tế."""
        try:
            synth = (research_data or {}).get("_synthesized") or DocumentGenerator._synthesize_report_data(
                task_id, goal, research_data
            )
            kpi = synth.get("kpi_table") or {}
            cols = kpi.get("columns") or ["Hạng mục", "Dữ liệu", "Đánh giá", "Nguồn"]
            rows = kpi.get("rows") or []

            filename = f"DuLieu_PhanTich_TASK_{task_id:04d}.csv"
            filepath = os.path.join(storage_dir, filename)

            with open(filepath, "w", encoding="utf-8-sig", newline="") as f:
                writer = csv.writer(f)
                writer.writerow([str(c) for c in cols])
                for r in rows:
                    writer.writerow([str(r[i] if i < len(r) else "") for i in range(len(cols))])

            return DocumentGenerator._save_artifact_record(
                task_id=task_id,
                filename=filename,
                artifact_type=ArtifactType.CSV,
                filepath=filepath,
            )
        except Exception as e:
            logger.error(f"[-] Loi sinh file CSV (.csv): {e}")
            return None

    @staticmethod
    def _save_artifact_record(
        task_id: int,
        filename: str,
        artifact_type: ArtifactType,
        filepath: str,
    ) -> Dict[str, Any]:
        """Tính SHA-256 checksum và lưu bản ghi vào MySQL."""
        with open(filepath, "rb") as f:
            content = f.read()
            checksum = hashlib.sha256(content).hexdigest()
            filesize = len(content)

        with get_db_context() as db:
            artifact = Artifact(
                task_id=task_id,
                filename=filename,
                artifact_type=artifact_type,
                file_path=filepath,
                file_size_bytes=filesize,
                checksum_sha256=checksum,
                version=1,
                is_active=True,
            )
            db.add(artifact)
            db.flush()
            res = {
                "id": artifact.id,
                "filename": artifact.filename,
                "type": artifact.artifact_type.value,
                "path": artifact.file_path,
                "size_bytes": artifact.file_size_bytes,
                "checksum": artifact.checksum_sha256,
            }

        logger.info(f"[+] Tao thanh cong Artifact ID={res['id']}, file='{filename}' ({filesize} bytes)")
        return res
