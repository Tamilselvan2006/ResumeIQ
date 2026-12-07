CREATE DATABASE IF NOT EXISTS resume_analyzer
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE resume_analyzer;

CREATE TABLE IF NOT EXISTS analyses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  original_filename VARCHAR(255) NOT NULL,
  job_description TEXT NOT NULL,
  match_score TINYINT UNSIGNED NOT NULL,
  matched_skills JSON NOT NULL,
  missing_skills JSON NOT NULL,
  suggestions JSON NOT NULL,
  extracted_text MEDIUMTEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_analyses_created_at (created_at)
);
