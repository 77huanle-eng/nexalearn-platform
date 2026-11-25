"""
AI Web, GitHub & YouTube Crawler & Data Ingestion Engine (Apify, Crawlee & yt-dlp Architecture Pattern)
Tự động cào dữ liệu từ YouTube (Video/Playlist), GitHub Repo và Trang web kỹ thuật.
Dùng LLM (Gemini 1.5 & GPT-4o) bóc tách cấu trúc và đồng bộ thẳng về MySQL Database.
"""
import os
import sys
import re
import json
import ipaddress
import socket
import logging
from typing import Dict, Any, List, Optional
from datetime import datetime
from urllib.parse import urlparse
import httpx
from bs4 import BeautifulSoup

logger = logging.getLogger("ai_web_crawler")

try:
    from app.db.session import SessionLocal
    from app.models.course import Course, CourseModule, Lesson, CourseLevel, LessonType, InterviewQuestion
    from app.models.user import User, UserRole
    from app.models.video import VideoAsset, VideoSubtitle
    from app.models.assessment import Quiz, QuizQuestion
except ImportError:
    # Hỗ trợ chạy trực tiếp từ thư mục tools hoặc root
    sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))
    from app.db.session import SessionLocal
    from app.models.course import Course, CourseModule, Lesson, CourseLevel, LessonType, InterviewQuestion
    from app.models.user import User, UserRole
    from app.models.video import VideoAsset, VideoSubtitle
    from app.models.assessment import Quiz, QuizQuestion


class AIWebCrawler:
    DEFAULT_HEADERS = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/124.0.0.0 Safari/537.36 NexaLearnCrawler/2.0"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
    }

    @staticmethod
    def validate_public_url(url: str) -> str:
        """Kiểm tra URL hợp lệ (http/https) và chặn truy cập IP nội bộ / loopback (SSRF)."""
        clean = (url or "").strip()
        parsed = urlparse(clean)
        if parsed.scheme not in ("http", "https") or not parsed.netloc or not parsed.hostname:
            raise ValueError("URL phải bắt đầu bằng http:// hoặc https:// và có tên miền hợp lệ.")

        host = parsed.hostname.strip().lower()
        if host in ("localhost", "localhost.localdomain") or host.endswith((".local", ".internal")):
            raise ValueError("URL nội bộ/localhost bị chặn (SSRF protection).")

        def _is_blocked_ip(ip_text: str) -> bool:
            ip_obj = ipaddress.ip_address(ip_text)
            return (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_multicast
                or ip_obj.is_reserved
                or ip_obj.is_unspecified
            )

        try:
            if _is_blocked_ip(host):
                raise ValueError("Địa chỉ IP nội bộ/loopback bị chặn (SSRF protection).")
            return clean
        except ValueError as ve:
            if "SSRF protection" in str(ve):
                raise

        try:
            addr_info = socket.getaddrinfo(host, None)
        except socket.gaierror as exc:
            raise ValueError(f"Không thể phân giải tên miền '{host}': {exc}") from exc

        for entry in addr_info:
            ip_str = entry[4][0].split("%")[0]
            try:
                if _is_blocked_ip(ip_str):
                    raise ValueError("Tên miền phân giải về địa chỉ IP nội bộ/loopback bị chặn (SSRF protection).")
            except ValueError as ve:
                if "SSRF protection" in str(ve):
                    raise
        return clean

    # =========================================================================
    # 1. TRÍCH XUẤT YOUTUBE (yt-dlp & youtube-transcript-api)
    # =========================================================================
    @staticmethod
    def extract_youtube_id(url: str) -> Optional[str]:
        """Trích xuất 11 ký tự Video ID từ các định dạng URL YouTube phổ biến."""
        pattern = r"(?:v=|\/|youtu\.be\/|embed\/|shorts\/)([0-9A-Za-z_-]{11})"
        m = re.search(pattern, url)
        return m.group(1) if m else None

    @classmethod
    def get_youtube_transcript(cls, video_id: str) -> str:
        """Lấy toàn bộ phụ đề (transcript) của video YouTube qua youtube-transcript-api."""
        try:
            from youtube_transcript_api import YouTubeTranscriptApi
            api = YouTubeTranscriptApi()
            
            # Ưu tiên lấy phụ đề tiếng Việt hoặc tiếng Anh
            try:
                transcript_obj = api.fetch(video_id, languages=["vi", "en", "en-US", "en-GB"])
            except Exception:
                try:
                    # Fallback gọi qua phương thức lớp nếu phiên bản cũ
                    transcript_obj = YouTubeTranscriptApi.get_transcript(video_id, languages=["vi", "en"])
                except Exception:
                    transcript_obj = None

            if transcript_obj:
                def extract_snippet_text(item):
                    if hasattr(item, "text"):
                        return item.text
                    if isinstance(item, dict):
                        return item.get("text", "")
                    return str(item)

                if hasattr(transcript_obj, "to_raw_data"):
                    raw_items = transcript_obj.to_raw_data()
                    full_text = " ".join([extract_snippet_text(item) for item in raw_items])
                elif hasattr(transcript_obj, "__iter__"):
                    full_text = " ".join([extract_snippet_text(item) for item in transcript_obj])
                else:
                    full_text = str(transcript_obj)
                return re.sub(r"\s+", " ", full_text).strip()
        except Exception as e:
            logger.warning(f"Could not retrieve transcript for video {video_id}: {e}")
        return ""

    @classmethod
    def extract_youtube(cls, url: str) -> List[Dict[str, Any]]:
        """Bóc tách thông tin chi tiết từ URL YouTube (Video đơn lẻ hoặc Playlist)."""
        video_id = cls.extract_youtube_id(url)
        results = []

        try:
            import yt_dlp
            ydl_opts = {
                "quiet": True,
                "no_warnings": True,
                "skip_download": True,
                "extract_flat": "in_playlist",
                "playlist_items": "1-5",  # Nếu là playlist chỉ lấy tối đa 5 video đầu
            }

            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(url, download=False)

            if "entries" in info and info["entries"]:
                # Là Playlist hoặc Channel
                entries = info["entries"][:5]
                for entry in entries:
                    v_id = entry.get("id") or cls.extract_youtube_id(entry.get("url", ""))
                    if not v_id:
                        continue
                    v_title = entry.get("title", f"YouTube Video {v_id}")
                    v_desc = entry.get("description", "")
                    
                    # Tìm link GitHub trong description
                    gh_links = re.findall(r"https?://(?:www\.)?github\.com/[a-zA-Z0-9_\-]+/[a-zA-Z0-9_\-]+", v_desc)
                    gh_repo = gh_links[0] if gh_links else ""

                    transcript = cls.get_youtube_transcript(v_id)
                    raw_content = transcript if transcript else v_desc

                    results.append({
                        "url": f"https://www.youtube.com/watch?v={v_id}",
                        "source_type": "youtube",
                        "video_id": v_id,
                        "title": v_title,
                        "youtube_embed_url": f"https://www.youtube.com/embed/{v_id}",
                        "github_repo_url": gh_repo,
                        "duration_seconds": entry.get("duration") or 900,
                        "thumbnail_url": entry.get("thumbnail") or f"https://i.ytimg.com/vi/{v_id}/maxresdefault.jpg",
                        "raw_text": raw_content[:15000] if raw_content else f"Video YouTube: {v_title}",
                        "transcript": transcript,
                        "metadata": {
                            "channel": entry.get("uploader") or entry.get("channel") or "YouTube",
                            "view_count": entry.get("view_count", 0),
                        }
                    })
            else:
                # Video đơn lẻ
                v_id = info.get("id") or video_id
                v_title = info.get("title", "YouTube Tech Video")
                v_desc = info.get("description", "")

                gh_links = re.findall(r"https?://(?:www\.)?github\.com/[a-zA-Z0-9_\-]+/[a-zA-Z0-9_\-]+", v_desc)
                gh_repo = gh_links[0] if gh_links else ""

                transcript = cls.get_youtube_transcript(v_id)
                raw_content = transcript if transcript else v_desc

                results.append({
                    "url": url,
                    "source_type": "youtube",
                    "video_id": v_id,
                    "title": v_title,
                    "youtube_embed_url": f"https://www.youtube.com/embed/{v_id}",
                    "github_repo_url": gh_repo,
                    "duration_seconds": info.get("duration") or 1200,
                    "thumbnail_url": info.get("thumbnail") or f"https://i.ytimg.com/vi/{v_id}/maxresdefault.jpg",
                    "raw_text": raw_content[:15000] if raw_content else f"Video YouTube: {v_title}\n{v_desc}",
                    "transcript": transcript,
                    "metadata": {
                        "channel": info.get("uploader") or info.get("channel") or "YouTube Channel",
                        "view_count": info.get("view_count", 0),
                    }
                })

        except Exception as e:
            logger.error(f"yt-dlp failed for {url}: {e}")
            return []

        return results

    # =========================================================================
    # 2. TRÍCH XUẤT GITHUB REPO (README, METADATA)
    # =========================================================================
    @classmethod
    def extract_github(cls, url: str) -> List[Dict[str, Any]]:
        """Bóc tách README và thông tin dự án từ GitHub repository URL."""
        match = re.search(r"github\.com/([a-zA-Z0-9_\-]+)/([a-zA-Z0-9_\-]+)", url)
        if not match:
            return cls.extract_web(url)

        owner, repo = match.group(1), match.group(2)
        repo_name = f"{owner}/{repo}"
        readme_text = ""

        # Thử lấy README.md raw từ main hoặc master
        for branch in ["main", "master"]:
            raw_url = f"https://raw.githubusercontent.com/{owner}/{repo}/{branch}/README.md"
            try:
                with httpx.Client(timeout=15.0, headers=cls.DEFAULT_HEADERS) as client:
                    res = client.get(raw_url)
                    if res.status_code == 200 and len(res.text) > 100:
                        readme_text = res.text
                        break
            except Exception:
                continue

        # Nếu không lấy được raw, dùng fallback cào HTML github
        if not readme_text:
            web_items = cls.extract_web(url)
            readme_text = web_items[0].get("raw_text", "") if web_items else ""

        if not readme_text:
            return []

        return [{
            "url": url,
            "source_type": "github",
            "video_id": None,
            "title": f"GitHub Repository: {repo_name}",
            "youtube_embed_url": "",
            "github_repo_url": f"https://github.com/{owner}/{repo}",
            "duration_seconds": 1500,
            "thumbnail_url": "https://images.unsplash.com/photo-1618401471353-b98aedd04e11?auto=format&fit=crop&w=800&q=80",
            "raw_text": readme_text[:15000],
            "transcript": "",
            "metadata": {
                "owner": owner,
                "repo": repo,
            }
        }]

    # =========================================================================
    # 3. TRÍCH XUẤT TRANG WEB TIÊU CHUẨN (R.JINA.AI + HTML CLEANING FALLBACK)
    # =========================================================================
    @classmethod
    def extract_web(cls, url: str) -> List[Dict[str, Any]]:
        """Tải Markdown sạch từ r.jina.ai trước, fallback sang httpx + BeautifulSoup HTML."""
        try:
            url = cls.validate_public_url(url)
        except ValueError as ssrf_err:
            logger.warning(f"Blocked unsafe URL {url}: {ssrf_err}")
            return []

        # 1. Thử lấy Markdown sạch qua Jina Reader (r.jina.ai)
        try:
            jina_url = f"https://r.jina.ai/{url}"
            with httpx.Client(timeout=15.0, follow_redirects=True, headers=cls.DEFAULT_HEADERS) as client:
                jina_res = client.get(jina_url, headers={"Accept": "text/plain"})
                if jina_res.status_code == 200 and len(jina_res.text.strip()) > 120:
                    md_text = jina_res.text.strip()
                    title = url
                    for line in md_text.splitlines()[:10]:
                        stripped = line.strip()
                        if stripped.lower().startswith("title:"):
                            title = stripped.split(":", 1)[1].strip() or url
                            break
                        if stripped.startswith("# "):
                            title = stripped[2:].strip() or url
                            break
                    gh_links = re.findall(r"https?://(?:www\.)?github\.com/[a-zA-Z0-9_\-]+/[a-zA-Z0-9_\-]+", md_text)
                    gh_repo = gh_links[0] if gh_links else ""
                    return [{
                        "url": url,
                        "source_type": "web",
                        "video_id": None,
                        "title": title,
                        "youtube_embed_url": "",
                        "github_repo_url": gh_repo,
                        "duration_seconds": 900,
                        "thumbnail_url": "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80",
                        "raw_text": md_text[:15000],
                        "transcript": "",
                        "metadata": {"extractor": "jina_reader", "content_length": len(md_text)}
                    }]
        except Exception as jina_err:
            logger.info(f"Jina Reader fallback to direct HTML for {url}: {jina_err}")

        # 2. Fallback: Cào trực tiếp HTML với httpx + BeautifulSoup
        try:
            with httpx.Client(timeout=20.0, follow_redirects=True, headers=cls.DEFAULT_HEADERS) as client:
                res = client.get(url)
                res.raise_for_status()
                html = res.text

            soup = BeautifulSoup(html, "html.parser")

            # Loại bỏ các thẻ rác
            for tag in soup(["script", "style", "noscript", "svg", "nav", "footer", "iframe", "header", "aside"]):
                tag.decompose()

            title = soup.title.string.strip() if soup.title and soup.title.string else url

            # Lấy các thẻ nội dung chính
            main_content = ""
            article_tag = soup.find("article") or soup.find("main") or soup.find("div", class_=re.compile(r"content|post|article", re.I))
            if article_tag:
                main_content = article_tag.get_text(separator="\n", strip=True)
            else:
                main_content = soup.get_text(separator="\n", strip=True)

            lines = [line.strip() for line in main_content.splitlines() if line.strip()]
            cleaned_text = "\n".join(lines[:350])

            # Tìm link GitHub nếu có trong trang
            gh_links = re.findall(r"https?://(?:www\.)?github\.com/[a-zA-Z0-9_\-]+/[a-zA-Z0-9_\-]+", html)
            gh_repo = gh_links[0] if gh_links else ""

            return [{
                "url": url,
                "source_type": "web",
                "video_id": None,
                "title": title,
                "youtube_embed_url": "",
                "github_repo_url": gh_repo,
                "duration_seconds": 900,
                "thumbnail_url": "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80",
                "raw_text": cleaned_text[:15000],
                "transcript": "",
                "metadata": {"extractor": "beautifulsoup", "content_length": len(cleaned_text)}
            }]
        except Exception as e:
            logger.warning(f"Failed to fetch web URL {url}: {e}")
            return []

    # =========================================================================
    # 4. TÌM KIẾM & BÓC TÁCH THEO TỪ KHÓA CHỦ ĐỀ (KEYWORD ON-DEMAND DISCOVERY)
    # =========================================================================
    @classmethod
    def search_and_extract(cls, topic: str) -> List[Dict[str, Any]]:
        """
        Tìm kiếm và cào học liệu thực tế từ YouTube & GitHub khi người dùng nhập chủ đề (keyword).
        Dùng yt-dlp search siêu tốc (extract_flat) để tìm video chuẩn nhất, lấy transcript thực tế và liên kết repo GitHub.
        """
        clean_topic = topic.strip()
        logger.info(f"Searching and crawling live data for topic: '{clean_topic}'")

        # 1. Trích xuất các từ khóa công nghệ chính (bỏ các âm tiết phụ tiếng Việt ngắn)
        raw_words = re.findall(r"[a-zA-Z0-9_\-\+]{2,}", clean_topic)
        skip_syllables = {"nh", "tr", "ch", "th", "ph", "kh", "ng", "chi", "tap", "bai", "hoc", "khoa", "nang", "cao", "voi", "cho", "moi", "cac"}
        tech_words = [w for w in raw_words if w.lower() not in skip_syllables]

        queries = []
        if tech_words:
            queries.append(f"{' '.join(tech_words[:4])} Tutorial")
        queries.append(clean_topic)
        # Loại bỏ trùng lặp và giới hạn tối đa 2 truy vấn để giảm tải cho yt-dlp
        queries = list(dict.fromkeys(queries))[:2]

        found_entry = None
        try:
            import yt_dlp
            ydl_opts = {
                "quiet": True,
                "no_warnings": True,
                "skip_download": True,
                "extract_flat": True,
                "ignoreerrors": True,
                "socket_timeout": 8,
            }
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                for q in queries:
                    try:
                        info = ydl.extract_info(f"ytsearch2:{q}", download=False)
                        if info and "entries" in info:
                            for entry in info["entries"]:
                                if entry and entry.get("id"):
                                    found_entry = entry
                                    break
                        if found_entry:
                            break
                    except Exception:
                        continue
        except Exception as e:
            logger.warning(f"yt-dlp search encountered error: {e}")

        if found_entry:
            v_id = found_entry.get("id")
            v_title = found_entry.get("title") or clean_topic
            v_desc = found_entry.get("description", "")
            gh_links = re.findall(r"https?://(?:www\.)?github\.com/[a-zA-Z0-9_\-]+/[a-zA-Z0-9_\-]+", v_desc) if v_desc else []
            gh_repo = gh_links[0] if gh_links else ""
            transcript = cls.get_youtube_transcript(v_id)
            raw_text = transcript if transcript else (v_desc if v_desc else f"Học liệu chuyên sâu: {v_title}")

            return [{
                "url": f"https://www.youtube.com/watch?v={v_id}",
                "source_type": "youtube_search",
                "video_id": v_id,
                "title": v_title,
                "youtube_embed_url": f"https://www.youtube.com/embed/{v_id}",
                "github_repo_url": gh_repo,
                "duration_seconds": found_entry.get("duration") or 1200,
                "thumbnail_url": found_entry.get("thumbnail") or f"https://i.ytimg.com/vi/{v_id}/maxresdefault.jpg",
                "raw_text": raw_text[:15000],
                "transcript": (transcript or "")[:250000],
                "metadata": {
                    "search_query": clean_topic,
                    "channel": found_entry.get("uploader") or "YouTube",
                    "view_count": found_entry.get("view_count", 0),
                }
            }]

        logger.info(f"Synthesizing learning curriculum for topic '{clean_topic}'...")
        slug_clean = re.sub(r"[^a-zA-Z0-9]+", "-", clean_topic.lower()).strip("-")
        return [{
            "url": f"https://nexalearn.ai/courses/{slug_clean or 'ai-course'}",
            "source_type": "topic_synthesis",
            "video_id": None,
            "title": f"Chuyên Đề: {clean_topic.title()}",
            "youtube_embed_url": "https://www.youtube.com/embed/cbB3QEwWMlA",
            "github_repo_url": "",
            "duration_seconds": 1800,
            "thumbnail_url": "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80",
            "raw_text": f"Chương trình đào tạo và thực hành chuyên sâu về {clean_topic}. Phân tích kiến trúc, hướng dẫn bài giảng, bài tập trắc nghiệm và câu hỏi phỏng vấn thực chiến.",
            "transcript": f"Chào mừng các bạn đến với khóa học chuyên sâu về {clean_topic}. Trong bài học này, chúng ta sẽ cùng tìm hiểu kiến trúc, nguyên lý hoạt động và các ứng dụng thực tế.",
            "metadata": {
                "search_query": clean_topic,
                "channel": "NexaLearn AI Academy",
                "view_count": 1000,
            }
        }]

    # =========================================================================
    # 5. BỘ ĐIỀU PHỐI CÀO DỮ LIỆU ĐA NGUỒN (UNIFIED DISPATCHER)
    # =========================================================================
    @classmethod
    def crawl_url(cls, url: str) -> List[Dict[str, Any]]:
        """Tự động nhận diện nguồn (YouTube, GitHub, Web hoặc Keyword Search) và bóc tách dữ liệu."""
        clean_url = (url or "").strip()
        if not clean_url:
            return []

        # Nếu không phải URL (người dùng nhập từ khóa chủ đề bài giảng)
        if not (clean_url.startswith("http://") or clean_url.startswith("https://")):
            return cls.search_and_extract(clean_url)

        try:
            clean_url = cls.validate_public_url(clean_url)
        except ValueError as ssrf_err:
            logger.warning(f"Blocked unsafe crawl URL '{clean_url}': {ssrf_err}")
            return []

        if "youtube.com" in clean_url or "youtu.be" in clean_url:
            logger.info(f"Extracting YouTube source: {clean_url}")
            return cls.extract_youtube(clean_url)
        elif "github.com" in clean_url:
            logger.info(f"Extracting GitHub repository: {clean_url}")
            return cls.extract_github(clean_url)
        else:
            logger.info(f"Extracting Web page: {clean_url}")
            return cls.extract_web(clean_url)

    @classmethod
    def fetch_raw_content(cls, url: str) -> Dict[str, Any]:
        """Lấy một mục nội dung thô duy nhất từ URL (tương thích các endpoint extract và single-item)."""
        clean_url = (url or "").strip()
        if clean_url.startswith(("http://", "https://")):
            try:
                cls.validate_public_url(clean_url)
            except ValueError as ssrf_err:
                return {
                    "url": clean_url,
                    "title": "URL bị chặn bởi chính sách bảo mật SSRF",
                    "raw_text": "",
                    "content_length": 0,
                    "error": str(ssrf_err),
                    "success": False,
                }

        items = cls.crawl_url(clean_url)
        if items:
            item = items[0]
            if "raw_text" not in item:
                item["raw_text"] = item.get("transcript") or item.get("readme") or item.get("description") or ""
            item["content_length"] = len(item.get("raw_text", ""))
            item.setdefault("success", True)
            return item
        return {
            "url": clean_url,
            "title": "Không tìm thấy nội dung",
            "raw_text": "",
            "content_length": 0,
            "error": "Không thể trích xuất nội dung từ URL/chủ đề đã cung cấp.",
            "success": False,
        }

    # =========================================================================
    # 5. CẤU TRÚC HÓA VỚI N8N SMART_CRAWLER & CLAUDE HAIKU (FAST TIER)
    # =========================================================================
    @classmethod
    def _normalize_structured_payload(cls, parsed: Dict[str, Any], raw_data: Dict[str, Any]) -> Dict[str, Any]:
        """Chuẩn hóa kết quả từ n8n `smart_crawler` hoặc `LLMService(tier='fast')` cho `sync_to_database`."""
        course_obj = parsed.get("courses") if isinstance(parsed.get("courses"), dict) else {}
        modules_list = parsed.get("course_modules") if isinstance(parsed.get("course_modules"), list) else []
        lessons_list = parsed.get("lessons") if isinstance(parsed.get("lessons"), list) else []
        video_assets_list = parsed.get("video_assets") if isinstance(parsed.get("video_assets"), list) else []
        subtitles_list = parsed.get("video_subtitles") if isinstance(parsed.get("video_subtitles"), list) else []

        first_lesson = lessons_list[0] if lessons_list and isinstance(lessons_list[0], dict) else {}
        first_video = video_assets_list[0] if video_assets_list and isinstance(video_assets_list[0], dict) else {}
        first_sub = subtitles_list[0] if subtitles_list and isinstance(subtitles_list[0], dict) else {}

        course_title = (
            parsed.get("course_title")
            or course_obj.get("title")
            or raw_data.get("title")
            or "Chuyên Đề Công Nghệ Mới"
        )
        category = parsed.get("category") or course_obj.get("category") or "AI & Machine Learning"
        level = parsed.get("level") or course_obj.get("level") or "Mid"
        summary = (
            parsed.get("summary")
            or course_obj.get("description")
            or f"Tài liệu đào tạo thực chiến được tổng hợp từ {raw_data.get('url')}."
        )
        lesson_md = (
            parsed.get("lesson_content_markdown")
            or first_lesson.get("content")
            or f"# {course_title}\n\n{raw_data.get('raw_text', '')[:1500]}"
        )
        youtube_embed_url = (
            parsed.get("youtube_embed_url")
            or first_video.get("file_path")
            or raw_data.get("youtube_embed_url", "")
        )
        github_repo_url = parsed.get("github_repo_url") or raw_data.get("github_repo_url", "")
        thumbnail_url = (
            raw_data.get("thumbnail_url")
            or parsed.get("thumbnail_url")
            or course_obj.get("thumbnail_url")
            or "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80"
        )
        transcript = (
            raw_data.get("transcript")
            or first_sub.get("full_transcript")
            or parsed.get("transcript")
            or ""
        )
        duration_seconds = (
            raw_data.get("duration_seconds")
            or first_lesson.get("duration_seconds")
            or first_video.get("duration_seconds")
            or parsed.get("duration_seconds")
            or 1200
        )

        return {
            **parsed,
            "course_title": course_title,
            "category": category,
            "level": level,
            "youtube_embed_url": youtube_embed_url,
            "github_repo_url": github_repo_url,
            "thumbnail_url": thumbnail_url,
            "transcript": transcript,
            "duration_seconds": duration_seconds,
            "summary": summary,
            "lesson_content_markdown": lesson_md,
            "courses": course_obj,
            "course_modules": modules_list,
            "lessons": lessons_list,
            "video_assets": video_assets_list,
            "video_subtitles": subtitles_list,
            "interview_questions": parsed.get("interview_questions") or [],
            "tags": parsed.get("tags") or ["AI", "Engineering"],
        }

    @classmethod
    def structure_with_ai(
        cls,
        raw_data: Dict[str, Any],
        topic_hint: str = "",
        target_type: str = "course",
        user_id: Optional[int] = None,
        db: Optional[Any] = None,
    ) -> Dict[str, Any]:
        """Ưu tiên gọi n8n `smart_crawler`, fallback sang `LLMService(tier='fast')` để chuẩn hóa dữ liệu 6 bảng MySQL."""
        from app.services.llm_service import LLMService
        from app.services.n8n_ai_bridge import trigger_n8n_claude

        # 1. Gọi n8n Claude Master Hub (`smart_crawler`) nếu không phải đang chạy từ CLI n8n
        if not os.environ.get("NEXALEARN_CRAWLER_CLI"):
            n8n_res = trigger_n8n_claude(
                "smart_crawler",
                {
                    "target_url": raw_data.get("url", ""),
                    "title": raw_data.get("title", ""),
                    "raw_text": raw_data.get("raw_text", "")[:8000],
                    "topic_hint": topic_hint or "Software & AI Engineering",
                    "target_type": target_type,
                    "youtube_embed_url": raw_data.get("youtube_embed_url", ""),
                    "github_repo_url": raw_data.get("github_repo_url", ""),
                },
                user_id=user_id,
                db=db,
            )
            if n8n_res.get("success") and not n8n_res.get("fallback_needed"):
                n8n_data = n8n_res.get("data")
                if isinstance(n8n_data, dict) and (
                    n8n_data.get("course_title") or n8n_data.get("courses") or n8n_data.get("lesson_content_markdown")
                ):
                    return cls._normalize_structured_payload(n8n_data, raw_data)

        # 2. Fallback sang LLMService(tier="fast")
        llm = LLMService(tier="fast")

        prompt = f"""
        Bạn là Senior Full-Stack & Automation Architect.
        Hãy phân tích nội dung học liệu dưới đây và cấu trúc hóa thành dữ liệu khóa học chuẩn 6 bảng MySQL:

        Nguồn URL: {raw_data.get('url')}
        Tiêu đề gốc: {raw_data.get('title')}
        Embed Video: {raw_data.get('youtube_embed_url', '')}
        GitHub Repo: {raw_data.get('github_repo_url', '')}
        Chủ đề gợi ý: {topic_hint or 'Software & AI Engineering'}
        Nội dung thô / Phụ đề:
        {raw_data.get('raw_text', '')[:3500]}

        Yêu cầu trả về DUY NHẤT một chuỗi JSON hợp lệ với định dạng:
        {{
            "course_title": "<Tên khóa học chuẩn hóa>",
            "category": "AI & Machine Learning",
            "level": "Mid",
            "youtube_embed_url": "{raw_data.get('youtube_embed_url', '')}",
            "github_repo_url": "{raw_data.get('github_repo_url', '')}",
            "summary": "<Tóm tắt 2-3 câu giá trị cốt lõi>",
            "lesson_content_markdown": "<Bài giảng tóm tắt dạng Markdown súc tích, có đề mục, code block và kiến thức thực chiến>",
            "interview_questions": [
                {{
                    "question": "<Câu hỏi phỏng vấn kỹ thuật 1>",
                    "expected_key_points": ["<Ý chính 1>", "<Ý chính 2>"]
                }},
                {{
                    "question": "<Câu hỏi phỏng vấn kỹ thuật 2>",
                    "expected_key_points": ["<Ý chính 1>", "<Ý chính 2>"]
                }}
            ],
            "tags": ["AI", "Engineering"]
        }}
        """

        raw_res = llm.generate_content(
            prompt=prompt,
            system_instruction="Chỉ trả về DUY NHẤT chuỗi JSON hợp lệ.",
            tier="fast",
            db=db,
            user_id=user_id,
            feature="crawler_structure",
            max_tokens=2048,
            temperature=0.2,
        )
        try:
            parsed = LLMService._extract_json_dict(raw_res)
        except Exception as parse_err:
            raise RuntimeError(
                f"Không thể phân tích JSON cấu trúc học liệu từ AI: {parse_err}"
            ) from parse_err
        if not isinstance(parsed, dict):
            raise RuntimeError("AI không trả về đối tượng JSON hợp lệ để cấu trúc hóa học liệu.")
        return cls._normalize_structured_payload(parsed, raw_data)

    # =========================================================================
    # 6. ĐỒNG BỘ DỮ LIỆU THẲNG VÀO MYSQL DATABASE (SYNC_TO_DATABASE)
    # =========================================================================
    @classmethod
    def sync_to_database(cls, data: Dict[str, Any], user_id: Optional[int] = None) -> Dict[str, Any]:
        """
        Đồng bộ trực tiếp JSON từ Node 4 (hoặc structure_with_ai) vào MySQL XAMPP:
        - Bảng `courses` (ON DUPLICATE KEY UPDATE theo slug)
        - Bảng `course_modules`
        - Bảng `lessons`
        - Bảng `video_assets` & `video_subtitles`
        - Bảng `interview_questions`
        """
        db = SessionLocal()
        try:
            admin = db.query(User).filter(User.role == UserRole.ADMIN).first()
            admin_id = admin.id if admin else 1

            title = data.get("course_title") or data.get("title") or "Khóa Học Công Nghệ Tự Động"
            raw_slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:60]
            slug = data.get("slug") or f"{raw_slug}-{int(datetime.utcnow().timestamp()) % 100000}"

            category = data.get("category") or "AI & Machine Learning"
            raw_level = (data.get("level") or "Mid").upper()

            if "JUNIOR" in raw_level or "BEGINNER" in raw_level:
                level_enum = CourseLevel.BEGINNER
                difficulty_str = "Junior"
            elif "SENIOR" in raw_level or "ADVANCED" in raw_level:
                level_enum = CourseLevel.ADVANCED
                difficulty_str = "Senior"
            else:
                level_enum = CourseLevel.INTERMEDIATE
                difficulty_str = "Mid"

            summary = data.get("summary") or data.get("description") or "Khóa học thực chiến tích hợp AI."
            thumb = data.get("thumbnail_url") or "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80"
            embed_url = data.get("youtube_embed_url") or ""
            github_url = data.get("github_repo_url") or ""
            lesson_md = data.get("lesson_content_markdown") or data.get("content") or summary

            # Bổ sung link GitHub vào bài học nếu có
            if github_url and github_url not in lesson_md:
                lesson_md += f"\n\n---\n### 🔗 Kho Mã Nguồn / GitHub Repository\n- Tham khảo mã nguồn đầy đủ tại: [{github_url}]({github_url})"

            # 1. Tạo hoặc Cập nhật Course
            course = db.query(Course).filter(Course.slug == slug).first()
            if not course:
                # Thử tìm theo title trùng khớp
                course = db.query(Course).filter(Course.title == title).first()

            if not course:
                raw_price = data.get("price")
                course_price = int(raw_price) if raw_price is not None else 0
                is_free = bool(data.get("is_free", course_price == 0))
                course = Course(
                    title=title,
                    slug=slug,
                    description=summary,
                    category=category,
                    level=level_enum,
                    thumbnail_url=thumb,
                    price=course_price,
                    is_free=is_free,
                    instructor_id=admin_id,
                    is_published=True,
                )
                db.add(course)
                db.commit()
                db.refresh(course)
                action = "CREATED"
            else:
                course.description = summary
                course.category = category
                course.level = level_enum
                db.commit()
                db.refresh(course)
                action = "UPDATED"

            # 2. Tạo hoặc Cập nhật Module 1
            module = db.query(CourseModule).filter(CourseModule.course_id == course.id, CourseModule.week_number == 1).first()
            if not module:
                module = CourseModule(
                    course_id=course.id,
                    week_number=1,
                    title=f"Tuần 1: Chuyên Đề Trọng Tâm & Thực Hành",
                    description=summary,
                )
                db.add(module)
                db.commit()
                db.refresh(module)

            # 3. Tạo hoặc Cập nhật Lesson 1
            lesson = db.query(Lesson).filter(Lesson.module_id == module.id, Lesson.lesson_order == 1).first()
            if not lesson:
                lesson = Lesson(
                    module_id=module.id,
                    lesson_order=1,
                    title=f"Bài 1.1: {title}",
                    lesson_type=LessonType.VIDEO,
                    content=lesson_md,
                    duration_seconds=data.get("duration_seconds") or 1200,
                )
                db.add(lesson)
                db.commit()
                db.refresh(lesson)
            else:
                lesson.title = f"Bài 1.1: {title}"
                lesson.content = lesson_md
                db.commit()
                db.refresh(lesson)

            # 3b. Tự động cấu trúc trọn vẹn 1 Chương học (Tối thiểu 5 bài học)
            chapter_lessons = [
                (
                    2,
                    f"Bài 1.2: Cẩm nang lý thuyết nền tảng & Hệ thống thuật ngữ {category}",
                    LessonType.READING,
                    900,
                    f"# Bài 1.2: Cẩm Nang Nền Tảng Chuyên Môn - {title}\n\n"
                    f"### 1. Tổng quan trọng tâm\n"
                    f"Bài học này phân tích toàn diện các nguyên lý cốt lõi, bảng thuật ngữ thực chiến và tiêu chuẩn quốc tế cho chủ đề **{title}**.\n\n"
                    f"### 2. Hệ thống kiến thức then chốt\n"
                    f"- **Khái niệm định nghĩa**: Nắm vững thuật ngữ kỹ thuật và quy trình chuẩn hóa.\n"
                    f"- **Quy tắc thực hành**: Áp dụng đúng phương pháp, hạn chế rủi ro và tối ưu năng suất.\n\n"
                    f"### 3. Tóm tắt nội dung\n"
                    f"{summary}"
                ),
                (
                    3,
                    f"Bài 1.3: Kịch bản tình huống thực tế & Thực hành giải quyết vấn đề",
                    LessonType.READING,
                    1200,
                    f"# Bài 1.3: Kịch Bản & Tình Huống Xử Lý Thực Chiến\n\n"
                    f"### Case Study Trọng Tâm: {title}\n"
                    f"Trong môi trường công việc thực tế, việc đối mặt với các sự cố bất ngờ đòi hỏi phải có phản xạ nhanh và tư duy có cấu trúc.\n\n"
                    f"#### Tình huống điển hình:\n"
                    f"1. Tiếp nhận và phân tích vấn đề.\n"
                    f"2. Đưa ra giải pháp khắc phục ngắn hạn và phòng ngừa dài hạn.\n"
                    f"3. Giao tiếp và phối hợp hiệu quả với các bên liên quan."
                ),
                (
                    4,
                    f"Bài 1.4: Hướng dẫn ứng dụng thực tế & Quy chuẩn chất lượng",
                    LessonType.READING,
                    900,
                    f"# Bài 1.4: Hướng Dẫn Ứng Dụng Thực Tế & Checklist Tiêu Chuẩn\n\n"
                    f"Bảng kiểm tra (Checklist) từng bước trước khi hoàn tất công việc cho chủ đề: **{title}**.\n\n"
                    f"- [x] Bước 1: Khảo sát và chuẩn bị công cụ/tài nguyên.\n"
                    f"- [x] Bước 2: Triển khai theo quy trình kỹ thuật tiêu chuẩn.\n"
                    f"- [x] Bước 3: Đánh giá chất lượng và kiểm thử kỹ lưỡng.\n"
                    f"- [x] Bước 4: Bàn giao và ghi nhận kết quả."
                ),
                (
                    5,
                    f"Bài 1.5: Bài kiểm tra trắc nghiệm đánh giá năng lực Chương 1",
                    LessonType.QUIZ,
                    900,
                    f"Bài kiểm tra trắc nghiệm đánh giá tổng kết kiến thức và kỹ năng thực hành toàn bộ Chương 1 của khóa học {title}."
                ),
            ]

            for l_order, l_title, l_type, l_dur, l_content in chapter_lessons:
                ex_l = db.query(Lesson).filter(Lesson.module_id == module.id, Lesson.lesson_order == l_order).first()
                if not ex_l:
                    new_l = Lesson(
                        module_id=module.id,
                        lesson_order=l_order,
                        title=l_title,
                        lesson_type=l_type,
                        content=l_content,
                        duration_seconds=l_dur,
                    )
                    db.add(new_l)
                    db.commit()
                    db.refresh(new_l)

                    if l_type == LessonType.QUIZ:
                        ex_qz = db.query(Quiz).filter(Quiz.lesson_id == new_l.id).first()
                        if not ex_qz:
                            qz = Quiz(
                                lesson_id=new_l.id,
                                title=f"Trắc Nghiệm Đánh Giá Năng Lực: {title}",
                                passing_score_percent=80,
                            )
                            db.add(qz)
                            db.commit()
                            db.refresh(qz)

                            default_qs = [
                                {
                                    "question_text": f"Mục tiêu cốt lõi của khóa học '{title}' là gì?",
                                    "options": [
                                        f"Nắm vững nguyên lý và thành thạo kỹ năng thực chiến của {title}",
                                        "Chỉ học lý thuyết trừu tượng không áp dụng",
                                        "Làm theo cảm tính không theo quy trình",
                                        "Bỏ qua mọi tiêu chuẩn chất lượng"
                                    ],
                                    "correct_option_index": 0,
                                    "explanation": "Khóa học tập trung vào việc đào tạo kỹ năng thực chiến, chuẩn hóa quy trình và tư duy nghề nghiệp."
                                },
                                {
                                    "question_text": "Phương pháp tiếp cận nào được khuyến nghị khi đối mặt với tình huống phức tạp trong ngành?",
                                    "options": [
                                        "Phân tích nguyên nhân gốc rễ, chia nhỏ vấn đề và áp dụng quy trình chuẩn",
                                        "Đoán mò và thử nghiệm bừa bãi",
                                        "Bỏ qua không giải quyết",
                                        "Đổ lỗi cho hoàn cảnh"
                                    ],
                                    "correct_option_index": 0,
                                    "explanation": "Tư duy phân tích nguyên nhân gốc rễ kết hợp quy chuẩn thực hành là chìa khóa giải quyết vấn đề hiệu quả."
                                },
                                {
                                    "question_text": "Tiêu chí quan trọng nhất để đánh giá chất lượng công việc là gì?",
                                    "options": [
                                        "Độ chính xác, sự an toàn, trải nghiệm người dùng và tính bền vững",
                                        "Chỉ cần làm nhanh bất chấp lỗi",
                                        "Không cần kiểm tra lại",
                                        "Làm cho xong việc"
                                    ],
                                    "correct_option_index": 0,
                                    "explanation": "Chất lượng chuyên nghiệp luôn đề cao độ chính xác, an toàn và giá trị lâu dài."
                                }
                            ]
                            for q_item in default_qs:
                                qq = QuizQuestion(
                                    quiz_id=qz.id,
                                    question_text=q_item["question_text"],
                                    options=json.dumps(q_item["options"], ensure_ascii=False),
                                    correct_option_index=q_item["correct_option_index"],
                                    explanation=q_item["explanation"],
                                )
                                db.add(qq)
                            db.commit()

            # 4. Tạo hoặc Cập nhật VideoAsset (chứa link nhúng YouTube)
            if embed_url:
                v_asset = db.query(VideoAsset).filter(VideoAsset.lesson_id == lesson.id).first()
                asset_size = int(data.get("file_size_bytes") or 0)
                if not v_asset:
                    v_asset = VideoAsset(
                        lesson_id=lesson.id,
                        file_path=embed_url,
                        file_size_bytes=asset_size,
                        mime_type="video/youtube",
                        duration_seconds=lesson.duration_seconds,
                    )
                    db.add(v_asset)
                    db.commit()
                    db.refresh(v_asset)
                else:
                    v_asset.file_path = embed_url
                    v_asset.file_size_bytes = asset_size
                    db.commit()

                # Phụ đề Video Subtitles - suy luận ngôn ngữ thực tế từ nội dung
                transcript = (data.get("transcript") or summary or "")[:250000]
                vi_chars = set("àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ")
                has_vi = any(ch in vi_chars for ch in (transcript or "").lower())
                detected_lang = str(data.get("language_code") or ("vi" if has_vi else "en"))[:10]
                sub = db.query(VideoSubtitle).filter(VideoSubtitle.video_asset_id == v_asset.id).first()
                if not sub:
                    sub = VideoSubtitle(
                        video_asset_id=v_asset.id,
                        language_code=detected_lang,
                        vtt_file_path="",
                        full_transcript=transcript,
                    )
                    db.add(sub)
                    db.commit()
                else:
                    sub.language_code = detected_lang
                    sub.full_transcript = transcript
                    db.commit()

            # 5. Đồng bộ các câu hỏi phỏng vấn vào bảng `interview_questions`
            questions_synced = 0
            questions_list = data.get("interview_questions") or []
            for q_item in questions_list:
                q_text = q_item.get("question") if isinstance(q_item, dict) else str(q_item)
                if not q_text:
                    continue
                k_points = q_item.get("expected_key_points") if isinstance(q_item, dict) else []

                # Kiểm tra tránh trùng lặp câu hỏi cho cùng bài học
                existing_q = db.query(InterviewQuestion).filter(
                    InterviewQuestion.lesson_id == lesson.id,
                    InterviewQuestion.question == q_text
                ).first()

                if not existing_q:
                    iq = InterviewQuestion(
                        course_id=course.id,
                        lesson_id=lesson.id,
                        role=category,
                        topic=title,
                        difficulty=difficulty_str,
                        question=q_text,
                        key_points_expected=k_points,
                    )
                    db.add(iq)
                    questions_synced += 1

            db.commit()

            saved_course_id = course.id
            saved_course_title = course.title
            saved_course_slug = course.slug
            saved_lesson_id = lesson.id

            try:
                from app.core.realtime import event_hub, record_and_push_notification

                catalog_payload = {
                    "action": action,
                    "course_id": saved_course_id,
                    "title": saved_course_title,
                    "slug": saved_course_slug,
                }
                event_hub.publish_all_sync("CATALOG_UPDATED", catalog_payload)
                event_hub.publish_admins_sync(
                    "ADMIN_STATS_UPDATED",
                    {"source": "crawler_sync", **catalog_payload},
                )
                target_uid = user_id or data.get("user_id")
                if target_uid:
                    record_and_push_notification(
                        db,
                        user_id=int(target_uid),
                        title="Khóa học mới đã được đồng bộ",
                        message=f"Khóa học '{saved_course_title}' đã được cập nhật vào danh mục học tập.",
                        notif_type="CATALOG_UPDATED",
                        link=f"/learn/{saved_course_id}",
                        payload=catalog_payload,
                    )
            except Exception as rt_exc:
                logger.debug(f"[AIWebCrawler] Realtime emit skipped: {rt_exc}")

            return {
                "status": "SUCCESS",
                "action": action,
                "course_id": saved_course_id,
                "course_title": saved_course_title,
                "slug": saved_course_slug,
                "lesson_id": saved_lesson_id,
                "youtube_embed_url": embed_url,
                "github_repo_url": github_url,
                "questions_synced": questions_synced,
                "catalog_path": "/catalog",
                "learn_path": f"/learn/{saved_course_id}",
            }
        except Exception as e:
            db.rollback()
            logger.error(f"Database sync failed: {e}")
            raise e
        finally:
            db.close()


# =============================================================================
# CLI ENTRYPOINT (CHO N8N EXECUTE COMMAND NODE HỨNG DỮ LIỆU RA STDOUT)
# =============================================================================
if __name__ == "__main__":
    logging.basicConfig(
        stream=sys.stderr,
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
    )
    os.environ["NEXALEARN_CRAWLER_CLI"] = "1"
    if len(sys.argv) < 2 or not sys.argv[1].strip():
        print(json.dumps([{"error": "Missing target URL or topic argument", "source_type": "error"}], ensure_ascii=False))
        sys.exit(1)
    target_url = sys.argv[1].strip()
    
    try:
        results = AIWebCrawler.crawl_url(target_url)
        # Chỉ in duy nhất chuỗi JSON mảng ra stdout
        print(json.dumps(results, ensure_ascii=False))
        sys.exit(0)
    except Exception as e:
        logger.error(f"Fatal error crawling {target_url}: {e}")
        error_payload = [{
            "url": target_url,
            "source_type": "error",
            "error": str(e),
            "title": "Crawl Error",
            "raw_text": f"Lỗi cào dữ liệu: {e}",
            "youtube_embed_url": "",
            "github_repo_url": "",
        }]
        print(json.dumps(error_payload, ensure_ascii=False))
        sys.exit(0)
