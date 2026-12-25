#!/usr/bin/env bash
set -euo pipefail

if [[ $EUID != 0 ]]; then
    printf '%s\n' 'Chạy lệnh từ terminal root trên VPS.' >&2
    exit 1
fi
case "${1:-}" in
    --dry-run|--apply) mode=$1; shift ;;
    *) printf '%s\n' 'Chọn --dry-run hoặc --apply.' >&2; exit 2 ;;
esac

project=$(cd -- "$(dirname -- "$0")/../.." && pwd)
backend=/opt/nexalearn/backend
python=$backend/.venv/bin/python
runtime=/opt/nexalearn/crawler-runtime
test -x "$python"
test -r "$backend/.env"

for script in crawl_youtube_courses.py cleanup_and_seed_courses.py; do
    install -D -m 0644 "$project/backend/scripts/$script" "$backend/scripts/$script"
done

if [[ $mode == --apply ]]; then
    if ! command -v ffmpeg >/dev/null || ! command -v ffprobe >/dev/null; then
        apt-get update
        DEBIAN_FRONTEND=noninteractive apt-get install -y ffmpeg
    fi
    if [[ ! -x "$runtime/node_modules/.bin/deno" ]]; then
        npm install --prefix "$runtime" --no-audit --no-fund deno@2
    fi
    "$python" -m pip --disable-pip-version-check install 'yt-dlp[default]'
    install -d -m 0750 -o nexalearn -g nexalearn "$backend/storage" "$backend/storage/videos"
fi

cd "$backend"
exec runuser -u nexalearn -g nexalearn -- env \
    PATH="$runtime/node_modules/.bin:/usr/local/bin:/usr/bin:/bin" PYTHONDONTWRITEBYTECODE=1 \
    "$python" "$backend/scripts/cleanup_and_seed_courses.py" "$mode" "$@"
