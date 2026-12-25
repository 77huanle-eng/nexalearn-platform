import logging
import os
from datetime import datetime
from typing import Tuple
from xml.sax.saxutils import escape

from app.core.config import settings

logger = logging.getLogger(__name__)

# Module-relative storage path: backend/storage/certificates
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CERTIFICATES_DIR = os.path.join(BASE_DIR, "storage", "certificates")

_FONT_CANDIDATES = [
    ("NexaUnicode", r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\segoeuib.ttf"),
    ("NexaUnicode", r"C:\Windows\Fonts\arial.ttf", r"C:\Windows\Fonts\arialbd.ttf"),
    ("NexaUnicode", r"C:\Windows\Fonts\times.ttf", r"C:\Windows\Fonts\timesbd.ttf"),
    (
        "NexaUnicode",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ),
    (
        "NexaUnicode",
        "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
        "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    ),
]


def _ensure_unicode_fonts() -> Tuple[str, str]:
    """Register a Unicode TTF font family for Vietnamese diacritics in ReportLab."""
    try:
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
    except ImportError:
        return "Helvetica", "Helvetica-Bold"

    if "NexaUnicode" in pdfmetrics.getRegisteredFontNames():
        bold_name = (
            "NexaUnicode-Bold"
            if "NexaUnicode-Bold" in pdfmetrics.getRegisteredFontNames()
            else "NexaUnicode"
        )
        return "NexaUnicode", bold_name

    for family, regular_path, bold_path in _FONT_CANDIDATES:
        if os.path.exists(regular_path):
            try:
                pdfmetrics.registerFont(TTFont(family, regular_path))
                bold_name = family
                if os.path.exists(bold_path):
                    bold_name = f"{family}-Bold"
                    pdfmetrics.registerFont(TTFont(bold_name, bold_path))
                pdfmetrics.registerFontFamily(
                    family,
                    normal=family,
                    bold=bold_name,
                    italic=family,
                    boldItalic=bold_name,
                )
                return family, bold_name
            except Exception as exc:
                logger.warning(f"[CertificateGenerator] Could not register TTF font {regular_path}: {exc}")

    logger.warning("[CertificateGenerator] No Unicode TTF font found; falling back to Helvetica.")
    return "Helvetica", "Helvetica-Bold"


class CertificateGenerator:
    @staticmethod
    def generate_pdf(student_name: str, course_title: str, cert_code: str) -> str:
        """Sinh file PDF Chứng chỉ hoàn thành khóa học chuẩn ReportLab hỗ trợ UTF-8 tiếng Việt."""
        os.makedirs(CERTIFICATES_DIR, exist_ok=True)

        safe_code = "".join(c for c in (cert_code or "CERT") if c.isalnum() or c in "-_")
        filename = f"certificate_{safe_code}.pdf"
        filepath = os.path.join(CERTIFICATES_DIR, filename)

        font_regular, font_bold = _ensure_unicode_fonts()

        try:
            from reportlab.graphics.barcode.qr import QrCodeWidget
            from reportlab.graphics.shapes import Drawing
            from reportlab.lib import colors
            from reportlab.lib.pagesizes import landscape, letter
            from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
            from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

            doc = SimpleDocTemplate(
                filepath,
                pagesize=landscape(letter),
                rightMargin=40,
                leftMargin=40,
                topMargin=40,
                bottomMargin=40,
            )

            styles = getSampleStyleSheet()

            title_style = ParagraphStyle(
                "CertTitle",
                parent=styles["Heading1"],
                fontSize=24,
                leading=30,
                textColor=colors.HexColor("#1A365D"),
                alignment=1,
                fontName=font_bold,
            )

            subtitle_style = ParagraphStyle(
                "CertSubtitle",
                parent=styles["Normal"],
                fontSize=13,
                leading=18,
                textColor=colors.HexColor("#4A5568"),
                alignment=1,
                fontName=font_regular,
            )

            name_style = ParagraphStyle(
                "StudentName",
                parent=styles["Heading2"],
                fontSize=26,
                leading=32,
                textColor=colors.HexColor("#B7791F"),
                alignment=1,
                fontName=font_bold,
            )

            course_style = ParagraphStyle(
                "CourseTitle",
                parent=styles["Heading3"],
                fontSize=17,
                leading=22,
                textColor=colors.HexColor("#2B6CB0"),
                alignment=1,
                fontName=font_bold,
            )

            safe_student = escape((student_name or "Học Viên NexaLearn").strip())
            safe_course = escape((course_title or "Khóa học NexaLearn AI").strip())
            safe_cert = escape(cert_code)

            elements = [
                Spacer(1, 20),
                Paragraph("NEXALEARN", title_style),
                Spacer(1, 10),
                Paragraph("CHỨNG CHỈ HOÀN THÀNH XUẤT SẮC KHÓA HỌC", subtitle_style),
                Spacer(1, 25),
                Paragraph("Chứng nhận học viên:", subtitle_style),
                Spacer(1, 10),
                Paragraph(safe_student.upper(), name_style),
                Spacer(1, 15),
                Paragraph("Đã hoàn thành toàn bộ chương trình và bài kiểm tra đánh giá khóa học:", subtitle_style),
                Spacer(1, 10),
                Paragraph(f"« {safe_course} »", course_style),
                Spacer(1, 30),
            ]

            date_str = datetime.now().strftime("%d/%m/%Y")
            footer_data = [
                [
                    Paragraph(f"<b>Mã chứng chỉ:</b> {safe_cert}", subtitle_style),
                    Paragraph(f"<b>Ngày cấp:</b> {date_str}", subtitle_style),
                    Paragraph("<b>Xác thực:</b> Quét mã QR", subtitle_style),
                ]
            ]
            t = Table(footer_data, colWidths=[240, 240, 240])
            t.setStyle(
                TableStyle(
                    [
                        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ]
                )
            )
            elements.append(t)
            verification_url = f"{settings.FRONTEND_URL.rstrip('/')}/verify/{safe_code}"
            widget = QrCodeWidget(verification_url)
            x0, y0, x1, y1 = widget.getBounds()
            size = 70
            qr = Drawing(size, size, transform=[size / (x1 - x0), 0, 0, size / (y1 - y0), 0, 0])
            qr.add(widget)
            qr.hAlign = "CENTER"
            elements.extend((Spacer(1, 8), qr))

            doc.build(elements)
            logger.info(f"[+] Da xuat thanh cong chung chi PDF: {filepath}")
            return filepath

        except Exception as e:
            logger.error(f"[-] Loi xuat PDF chung chi: {e}")
            raise
