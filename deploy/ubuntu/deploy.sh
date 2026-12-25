#!/usr/bin/env bash
set -euo pipefail

if [[ $EUID != 0 || $(cat /proc/1/comm) != systemd ]]; then
    printf '%s\n' 'Chạy script bằng root trong phiên quản trị VPS có systemd.' >&2
    exit 1
fi

config_dir=$(cd -- "$(dirname -- "$0")" && pwd)
project_dir=$(cd -- "$config_dir/../.." && pwd)
secrets_file=${1:-"$project_dir/../New folder/.env"}
backend=/opt/nexalearn/backend
webroot=/var/www/nexalearn
site=/etc/nginx/sites-available/nexalearn
enabled_site=/etc/nginx/sites-enabled/nexalearn
domain=nexalearn.77huanle.id.vn
expected_ip=160.191.51.82
python=$backend/.venv/bin/python

exec 9>/run/lock/nexalearn-deploy.lock
flock -n 9
if [[ ! -r "$project_dir/backend/.env" ]]; then
    printf '%s\n' 'Thiếu backend/.env trong thư mục dự án.' >&2
    exit 1
fi
chmod 600 "$project_dir/backend/.env"

packages=()
for package in mysql-server nginx python3-venv rsync dnsutils curl nodejs npm; do
    case "$package" in
        nodejs) command -v node >/dev/null && continue ;;
        npm) command -v npm >/dev/null && continue ;;
        dnsutils) command -v dig >/dev/null && continue ;;
    esac
    if ! dpkg-query -W -f='${db:Status-Status}' "$package" 2>/dev/null | grep -qx installed; then
        packages+=("$package")
    fi
done
if (( ${#packages[@]} )); then
    apt-get update
    DEBIAN_FRONTEND=noninteractive apt-get install -y "${packages[@]}"
fi

if ! id nexalearn >/dev/null 2>&1; then
    useradd --system --user-group --create-home --home-dir /var/lib/nexalearn \
        --shell /usr/sbin/nologin nexalearn
fi

build=$(mktemp -d)
trap 'rm -rf -- "$build"' EXIT
chown nexalearn:nexalearn "$build"
install -d -o nexalearn -g nexalearn "$build/frontend"
rsync -r --exclude node_modules --exclude dist --exclude '.env*' \
    --chown=nexalearn:nexalearn "$project_dir/frontend/" "$build/frontend/"
(
    cd "$build/frontend"
    runuser -u nexalearn -- npm ci --no-audit --no-fund
    runuser -u nexalearn -- env VITE_API_URL=/api/v1 npm run build
)
test -s "$build/frontend/dist/index.html"

install -d -m 0755 "$backend/app" "$backend/sql" "$webroot"
install -d -m 0750 -o nexalearn -g nexalearn "$backend/storage"
if [[ ! -x "$python" ]]; then
    python3 -m venv "$backend/.venv"
fi
"$python" -m pip install --disable-pip-version-check -r "$project_dir/backend/requirements.txt"
"$python" -m pip check

systemctl enable --now mysql.service
"$python" - "$project_dir/backend/.env" "$secrets_file" "$backend/.env" <<'PY'
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from dotenv import dotenv_values, set_key

project_env, source_env, service_env = map(Path, sys.argv[1:])
values = dotenv_values(project_env, interpolate=False)
for env_file in (source_env, service_env):
    if env_file.is_file():
        for key, value in dotenv_values(env_file, interpolate=False).items():
            if value and not values.get(key):
                values[key] = value

for alias in ("MYSQL_URL", "MYSQLHOST", "MYSQLPORT", "MYSQLUSER", "MYSQLPASSWORD", "MYSQLDATABASE"):
    values.pop(alias, None)

password = values.get("DB_PASSWORD", "")
if not re.fullmatch(r"[A-Za-z0-9_-]{32,}", password or ""):
    sys.exit("DB_PASSWORD trong backend/.env chưa sẵn sàng cho tài khoản MySQL nexalearn.")
expected_url = f"mysql+pymysql://nexalearn:{password}@127.0.0.1:3306/ai_agent_platform?charset=utf8mb4"
if values.get("DATABASE_URL") != expected_url:
    sys.exit("DATABASE_URL trong backend/.env không khớp cấu hình MySQL NexaLearn.")

handle, tmp_name = tempfile.mkstemp(dir=service_env.parent)
os.close(handle)
try:
    for key, value in values.items():
        if value is not None:
            set_key(tmp_name, key, value, quote_mode="always")
    os.chmod(tmp_name, 0o600)
    subprocess.run(["chown", "nexalearn:nexalearn", tmp_name], check=True)
    os.replace(tmp_name, service_env)
finally:
    Path(tmp_name).unlink(missing_ok=True)

mysql = ["mysql", "--user=root", "--protocol=socket", "--batch", "--skip-column-names"]
partial_revokes = subprocess.check_output(
    [*mysql, "-e", "SELECT @@GLOBAL.partial_revokes"], text=True
).strip()
grant_db = "ai_agent_platform" if partial_revokes == "1" else r"ai\_agent\_platform"
subprocess.run(
    mysql,
    input=f"""
CREATE DATABASE IF NOT EXISTS ai_agent_platform CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER DATABASE ai_agent_platform CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'nexalearn'@'127.0.0.1' IDENTIFIED BY '{password}';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
ON `{grant_db}`.* TO 'nexalearn'@'127.0.0.1';
""",
    text=True,
    check=True,
)
PY

rsync -rt --delete --exclude '__pycache__' "$project_dir/backend/app/" "$backend/app/"
install -m 0644 "$project_dir/backend/sql/seed_data.sql" "$backend/sql/seed_data.sql"
rsync -rt --ignore-existing --chown=nexalearn:nexalearn \
    "$project_dir/backend/storage/" "$backend/storage/"
rsync -rt "$build/frontend/dist/" "$webroot/"

(
    cd "$backend"
    runuser -u nexalearn -- env PYTHONDONTWRITEBYTECODE=1 "$python" - <<'PY'
from dotenv import load_dotenv
from sqlalchemy import text

load_dotenv(".env")
from app.db.session import engine
from app.models import ensure_sync_schema

with engine.connect() as conn:
    database, charset, collation = conn.execute(text(
        "SELECT DATABASE(), @@character_set_database, @@collation_database"
    )).one()
    assert (database, charset, collation) == (
        "ai_agent_platform", "utf8mb4", "utf8mb4_unicode_ci",
    )
if not ensure_sync_schema(engine).get("ok"):
    raise SystemExit("Đồng bộ schema MySQL thất bại.")
print("MySQL đã kết nối và đồng bộ schema.")
PY
    if [[ ${NEXALEARN_IMPORT_SEED:-0} == 1 ]]; then
        runuser -u nexalearn -- env PYTHONDONTWRITEBYTECODE=1 "$python" \
            -m app.import_seed "$backend/sql/seed_data.sql"
    fi
)

install -m 0644 "$config_dir/nexalearn-sandbox.service" /etc/systemd/system/nexalearn-sandbox.service
install -m 0644 "$config_dir/nexalearn-backend.service" /etc/systemd/system/nexalearn-backend.service
systemctl daemon-reload
systemctl enable --now nexalearn-sandbox.service
systemctl restart nexalearn-sandbox.service
systemctl enable --now nexalearn-backend.service
systemctl restart nexalearn-backend.service
curl -fsS --retry 20 --retry-connrefused --retry-delay 2 --max-time 5 http://127.0.0.1:8000/health/db
printf '\n'

if [[ ! -e "$site" ]]; then
    install -m 0644 "$config_dir/nexalearn.nginx" "$site"
fi
new_site_link=false
if [[ ! -L "$enabled_site" && ! -e "$enabled_site" ]]; then
    ln -s "$site" "$enabled_site"
    new_site_link=true
fi
if ! nginx -t; then
    if "$new_site_link"; then
        unlink "$enabled_site"
    fi
    exit 1
fi
systemctl enable --now nginx.service
systemctl reload nginx.service
curl -fsS --max-time 10 --resolve "$domain:80:127.0.0.1" "http://$domain/health" >/dev/null

result=0
ipv4=$(dig +time=3 +tries=2 +short "$domain" A | awk '/^[0-9]+(\.[0-9]+){3}$/' | sort -u)
printf 'DNS A %s => %s\n' "$domain" "${ipv4:-không có kết quả}"
printf 'DNS AAAA %s => %s\n' "$domain" "$(dig +time=3 +tries=2 +short "$domain" AAAA)"
if [[ "$ipv4" == "$expected_ip" ]]; then
    if ! command -v certbot >/dev/null; then
        apt-get update
        DEBIAN_FRONTEND=noninteractive apt-get install -y certbot python3-certbot-nginx
    fi
    certbot_contact=(--register-unsafely-without-email)
    if [[ -n ${CERTBOT_EMAIL:-} ]]; then
        certbot_contact=(--email "$CERTBOT_EMAIL")
    fi
    if certbot --nginx --non-interactive --agree-tos --keep-until-expiring --redirect \
        "${certbot_contact[@]}" --cert-name "$domain" -d "$domain"; then
        if ! systemctl is-enabled --quiet snap.certbot.renew.timer; then
            systemctl enable --now certbot.timer
        fi
        certbot renew --dry-run --cert-name "$domain" || result=1
        curl -fsS --max-time 15 "https://$domain/health" || result=1
        printf '\n'
    else
        result=1
    fi
else
    printf 'Certbot chưa chạy vì DNS A cần trỏ duy nhất về %s.\n' "$expected_ip"
    result=1
fi

for service in mysql nexalearn-sandbox nexalearn-backend nginx; do
    printf '%s %s %s\n' "$service" "$(systemctl is-active "$service")" "$(systemctl is-enabled "$service")"
    systemctl is-active --quiet "$service" && systemctl is-enabled --quiet "$service" || result=1
done

oauth_status=$(curl -sS --max-time 10 -o "$build/oauth.json" -w '%{http_code}' \
    'http://127.0.0.1:8000/api/v1/auth/oauth/google/start?mode=login')
printf 'Google OAuth HTTP %s\n' "$oauth_status"
cat "$build/oauth.json"
printf '\n'
if [[ "$oauth_status" != 200 ]] || ! "$python" - "$build/oauth.json" "$domain" <<'PY'
import json
from pathlib import Path
import sys
from urllib.parse import parse_qs, urlsplit

body = json.loads(Path(sys.argv[1]).read_text())
url = urlsplit(body.get("auth_url") or "")
callback = f"https://{sys.argv[2]}/api/v1/auth/oauth/google/callback"
if (body.get("mode") != "oauth2" or url.scheme != "https" or url.hostname != "accounts.google.com"
        or parse_qs(url.query).get("redirect_uri") != [callback]):
    sys.exit("Google OAuth chưa có URL cấp quyền hợp lệ.")
PY
then
    result=1
fi
exit "$result"
