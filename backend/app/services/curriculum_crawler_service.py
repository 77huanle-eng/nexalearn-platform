"""
Self-Evolving Curriculum Synthesizer:
Hệ thống tự động quét và cào dữ liệu thực tế từ YouTube & GitHub, bóc tách transcript
để biên soạn và nạp trực tiếp khóa học mới vào MySQL (6 bảng CSDL).
"""
from typing import Dict, Any
from datetime import datetime
class CurriculumCrawlerService:
    @classmethod
    def evolve_course_curriculum(cls, domain: str = "Agentic AI & LLMs") -> Dict[str, Any]:
        """Tự động cào dữ liệu thực tế, bóc tách transcript và nạp khóa học mới vào MySQL."""
        from app.tools.ai_web_crawler import AIWebCrawler

        # 1. Cào dữ liệu thực tế (YouTube video + Transcript + GitHub)
        crawled_items = AIWebCrawler.crawl_url(domain)
        if not crawled_items:
            raise RuntimeError(
                f"Không tìm thấy hoặc không thể cào dữ liệu thực tế cho chủ đề/URL: '{domain}'."
            )

        item = crawled_items[0]

        # 2. Cấu trúc hóa học liệu bằng AI
        structured = AIWebCrawler.structure_with_ai(
            raw_data=item,
            topic_hint=domain,
            target_type="course"
        )

        # 3. Đồng bộ trực tiếp vào 6 bảng CSDL MySQL
        db_sync = AIWebCrawler.sync_to_database(structured)

        source_feeds = [f"Source: {item.get('title') or item.get('url')}"]
        if item.get("github_repo_url"):
            source_feeds.append(f"GitHub: {item['github_repo_url']}")
        source_feeds.append("MySQL: 6 Tables Synchronized")

        return {
            "domain": domain,
            "status": "CURRICULUM_EVOLVED",
            "source_feeds": source_feeds,
            "database_sync": db_sync,
            "course_id": db_sync.get("course_id"),
            "lesson_id": db_sync.get("lesson_id"),
            "course_title": db_sync.get("course_title"),
            "youtube_embed_url": db_sync.get("youtube_embed_url"),
            "thumbnail_url": item.get("thumbnail_url"),
            "generated_module": structured.get("lesson_content_markdown"),
            "synthesized_at": datetime.utcnow().isoformat(),
        }
