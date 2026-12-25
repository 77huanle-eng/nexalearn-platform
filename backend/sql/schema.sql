-- =====================================================================
-- HỆ THỐNG AI AGENT TỰ ĐỘNG LẬP KẾ HOẠCH VÀ THỰC THI NHIỆM VỤ ĐA BƯỚC
-- DDL DATABASE MYSQL 8.0+ TOÀN DIỆN (18 BẢNG)
-- Khớp 100% với Use Case, Sequence Diagrams, Activity & Class Diagrams
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `ai_agent_platform`
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE `ai_agent_platform`;

-- 1. BẢNG ROLES (UC-06)
CREATE TABLE IF NOT EXISTS `roles` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(50) NOT NULL,
    `description` VARCHAR(255) NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_roles_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. BẢNG USERS (UC-00 Identity & Access)
CREATE TABLE IF NOT EXISTS `users` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(255) NOT NULL,
    `hashed_password` VARCHAR(255) NOT NULL,
    `full_name` VARCHAR(150) NOT NULL,
    `role` ENUM('ADMIN', 'USER') NOT NULL DEFAULT 'USER',
    `daily_quota` INT NOT NULL DEFAULT 10,
    `used_quota` INT NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT TRUE,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_users_email` (`email`),
    INDEX `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. BẢNG USAGE_QUOTAS (AD-08 Quota Enforcement)
CREATE TABLE IF NOT EXISTS `usage_quotas` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `quota_date` DATE NOT NULL,
    `daily_limit` INT NOT NULL DEFAULT 10,
    `used_count` INT NOT NULL DEFAULT 0,
    `reset_at` DATETIME NULL,
    PRIMARY KEY (`id`),
    INDEX `idx_usage_quotas_user_id` (`user_id`),
    CONSTRAINT `fk_usage_quotas_user` FOREIGN KEY (`user_id`) 
        REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. BẢNG TASKS (UC-01 Task Lifecycle)
CREATE TABLE IF NOT EXISTS `tasks` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `goal` TEXT NOT NULL,
    `status` ENUM(
        'PENDING', 
        'PLANNING', 
        'WAITING_PLAN_APPROVAL', 
        'READY', 
        'RUNNING', 
        'WAITING_APPROVAL', 
        'NEEDS_REVISION', 
        'APPROVED', 
        'COMPLETED', 
        'FAILED', 
        'CANCELLED'
    ) NOT NULL DEFAULT 'PENDING',
    `deliverables_config` JSON NULL COMMENT 'Lưu mảng định dạng: ["docx", "xlsx"]',
    `email_delivery` BOOLEAN NOT NULL DEFAULT FALSE,
    `recipient_email` VARCHAR(255) NULL,
    `error_message` TEXT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_tasks_user_id` (`user_id`),
    INDEX `idx_tasks_status` (`status`),
    CONSTRAINT `fk_tasks_user` FOREIGN KEY (`user_id`) 
        REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. BẢNG TASK_PLANS (SD-01 Planning & Versions)
CREATE TABLE IF NOT EXISTS `task_plans` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` BIGINT UNSIGNED NOT NULL,
    `version` INT NOT NULL DEFAULT 1,
    `plan_json` JSON NOT NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_task_plans_task_id` (`task_id`),
    CONSTRAINT `fk_task_plans_task` FOREIGN KEY (`task_id`) 
        REFERENCES `tasks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. BẢNG EXECUTION_CHECKPOINTS (SD-06 LangGraph State Checkpoints)
CREATE TABLE IF NOT EXISTS `execution_checkpoints` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` BIGINT UNSIGNED NOT NULL,
    `thread_id` VARCHAR(100) NOT NULL,
    `checkpoint_ref` VARCHAR(255) NOT NULL,
    `state_snapshot` JSON NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_execution_checkpoints_task_id` (`task_id`),
    CONSTRAINT `fk_execution_checkpoints_task` FOREIGN KEY (`task_id`) 
        REFERENCES `tasks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. BẢNG TASK_STEPS (UC-02 Subtask Decomposition)
CREATE TABLE IF NOT EXISTS `task_steps` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` BIGINT UNSIGNED NOT NULL,
    `step_order` INT NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `tool_name` VARCHAR(100) NOT NULL COMMENT 'web_search, fetch_page, generate_document...',
    `status` ENUM('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
    `input_data` JSON NULL,
    `output_data` JSON NULL,
    `retry_count` INT NOT NULL DEFAULT 0,
    `max_retries` INT NOT NULL DEFAULT 3,
    `error_message` TEXT NULL,
    `started_at` DATETIME NULL,
    `completed_at` DATETIME NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_task_step_order` (`task_id`, `step_order`),
    INDEX `idx_task_steps_status` (`status`),
    CONSTRAINT `fk_task_steps_task` FOREIGN KEY (`task_id`) 
        REFERENCES `tasks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. BẢNG TOOL_EXECUTIONS (SD-02 Tool Orchestration)
CREATE TABLE IF NOT EXISTS `tool_executions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_step_id` BIGINT UNSIGNED NOT NULL,
    `tool_name` VARCHAR(100) NOT NULL,
    `input_payload` JSON NULL,
    `output_payload` JSON NULL,
    `status` ENUM('RUNNING', 'SUCCESS', 'FAILED', 'TIMEOUT') NOT NULL DEFAULT 'RUNNING',
    `attempt_number` INT NOT NULL DEFAULT 1,
    `execution_time_ms` BIGINT NULL,
    `error_log` TEXT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_tool_exec_step` (`task_step_id`),
    CONSTRAINT `fk_tool_exec_step` FOREIGN KEY (`task_step_id`) 
        REFERENCES `task_steps` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. BẢNG LLM_REQUEST_LOGS (Observability & Cost Tracking)
CREATE TABLE IF NOT EXISTS `llm_request_logs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` BIGINT UNSIGNED NOT NULL,
    `provider` VARCHAR(50) NOT NULL DEFAULT 'Google',
    `model` VARCHAR(100) NOT NULL,
    `input_tokens` BIGINT NOT NULL DEFAULT 0,
    `output_tokens` BIGINT NOT NULL DEFAULT 0,
    `estimated_cost` DECIMAL(10, 6) NOT NULL DEFAULT 0.000000,
    `status` VARCHAR(50) NOT NULL DEFAULT 'SUCCESS',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_llm_request_logs_task_id` (`task_id`),
    CONSTRAINT `fk_llm_request_logs_task` FOREIGN KEY (`task_id`) 
        REFERENCES `tasks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. BẢNG SOURCES (UC-03 Web Research & Deduplication)
CREATE TABLE IF NOT EXISTS `sources` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` BIGINT UNSIGNED NOT NULL,
    `url` VARCHAR(2048) NOT NULL,
    `url_hash` CHAR(64) NOT NULL COMMENT 'SHA256 URL để chống trùng lặp',
    `title` VARCHAR(500) NULL,
    `content_summary` MEDIUMTEXT NULL,
    `published_date` VARCHAR(100) NULL,
    `reliability_score` DECIMAL(3, 2) NOT NULL DEFAULT 1.00,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_sources_task_url` (`task_id`, `url_hash`),
    INDEX `idx_sources_task` (`task_id`),
    CONSTRAINT `fk_sources_task` FOREIGN KEY (`task_id`) 
        REFERENCES `tasks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. BẢNG ARTIFACTS (UC-04 Document Management)
CREATE TABLE IF NOT EXISTS `artifacts` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` BIGINT UNSIGNED NOT NULL,
    `filename` VARCHAR(255) NOT NULL,
    `artifact_type` ENUM('DOCX', 'XLSX', 'PDF', 'CSV') NOT NULL,
    `file_path` VARCHAR(1000) NOT NULL,
    `file_size_bytes` BIGINT NOT NULL DEFAULT 0,
    `checksum_sha256` CHAR(64) NOT NULL,
    `version` INT NOT NULL DEFAULT 1,
    `is_active` BOOLEAN NOT NULL DEFAULT TRUE,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_artifacts_task` (`task_id`),
    CONSTRAINT `fk_artifacts_task` FOREIGN KEY (`task_id`) 
        REFERENCES `tasks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. BẢNG ARTIFACT_CITATIONS (Evidence Grounding)
CREATE TABLE IF NOT EXISTS `artifact_citations` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `artifact_id` BIGINT UNSIGNED NOT NULL,
    `source_id` BIGINT UNSIGNED NOT NULL,
    `section_name` VARCHAR(255) NULL,
    `excerpt` TEXT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_citations_artifact` (`artifact_id`),
    INDEX `idx_citations_source` (`source_id`),
    CONSTRAINT `fk_citations_artifact` FOREIGN KEY (`artifact_id`) 
        REFERENCES `artifacts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_citations_source` FOREIGN KEY (`source_id`) 
        REFERENCES `sources` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. BẢNG APPROVALS (UC-05 Human Approval)
CREATE TABLE IF NOT EXISTS `approvals` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` BIGINT UNSIGNED NOT NULL,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `approval_type` ENUM('PLAN_APPROVAL', 'DELIVERABLE_APPROVAL') NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'NEEDS_REVISION') NOT NULL DEFAULT 'PENDING',
    `feedback` TEXT NULL,
    `decided_at` DATETIME NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_approvals_task` (`task_id`),
    CONSTRAINT `fk_approvals_task` FOREIGN KEY (`task_id`) 
        REFERENCES `tasks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_approvals_user` FOREIGN KEY (`user_id`) 
        REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. BẢNG EMAIL_LOGS (UC-05 Email Delivery Logs)
CREATE TABLE IF NOT EXISTS `email_logs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` BIGINT UNSIGNED NOT NULL,
    `recipient` VARCHAR(255) NOT NULL,
    `subject` VARCHAR(500) NOT NULL,
    `status` ENUM('PENDING', 'SENT', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `n8n_execution_id` VARCHAR(100) NULL,
    `error_details` TEXT NULL,
    `sent_at` DATETIME NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_email_logs_task` (`task_id`),
    CONSTRAINT `fk_email_logs_task` FOREIGN KEY (`task_id`) 
        REFERENCES `tasks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. BẢNG AUDIT_LOGS (UC-06 Security & Audit Trail)
CREATE TABLE IF NOT EXISTS `audit_logs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT UNSIGNED NULL,
    `task_id` BIGINT UNSIGNED NULL,
    `action` VARCHAR(100) NOT NULL,
    `details` JSON NULL,
    `ip_address` VARCHAR(45) NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_audit_user` (`user_id`),
    INDEX `idx_audit_task` (`task_id`),
    CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) 
        REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `fk_audit_task` FOREIGN KEY (`task_id`) 
        REFERENCES `tasks` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. BẢNG SYSTEM_CONFIGS (UC-06 Administration)
CREATE TABLE IF NOT EXISTS `system_configs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `config_key` VARCHAR(100) NOT NULL,
    `config_value` VARCHAR(500) NOT NULL,
    `description` VARCHAR(255) NULL,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_system_configs_key` (`config_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. BẢNG OUTBOX_EVENTS (Transactional Outbox Pattern for n8n)
CREATE TABLE IF NOT EXISTS `outbox_events` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `event_type` VARCHAR(100) NOT NULL,
    `aggregate_id` VARCHAR(100) NOT NULL,
    `payload` JSON NOT NULL,
    `status` ENUM('PENDING', 'PUBLISHED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `retry_count` INT NOT NULL DEFAULT 0,
    `last_error` TEXT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `published_at` DATETIME NULL,
    PRIMARY KEY (`id`),
    INDEX `idx_outbox_status` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. BẢNG IDEMPOTENCY_RECORDS (Reliable Execution)
CREATE TABLE IF NOT EXISTS `idempotency_records` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `idempotency_key` VARCHAR(255) NOT NULL,
    `operation` VARCHAR(100) NOT NULL,
    `response_payload` JSON NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_idempotency_key` (`idempotency_key`),
    INDEX `idx_idempotency_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
