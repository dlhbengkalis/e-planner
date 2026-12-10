-- e-planner DLH Kabupaten Bengkalis — skema MySQL/MariaDB (Hostinger).
-- Dibuat otomatis oleh api/index.php (rute _migrate). Kolom JSON disimpan sebagai LONGTEXT.

CREATE TABLE IF NOT EXISTS ep_users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  pass_hash VARCHAR(255) NOT NULL,
  nama VARCHAR(255) NOT NULL DEFAULT '',
  jabatan VARCHAR(255) NULL,
  role VARCHAR(10) NOT NULL DEFAULT 'viewer',
  aktif TINYINT(1) NOT NULL DEFAULT 0,
  last_login DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ep_login_attempts (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ip VARCHAR(64) NOT NULL,
  at DATETIME NOT NULL,
  KEY ep_login_attempts_ip (ip, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ep_settings (
  k VARCHAR(100) NOT NULL PRIMARY KEY,
  v TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ep_nodes (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  parent_id BIGINT NULL,
  level VARCHAR(20) NOT NULL,
  kode VARCHAR(100) NULL,
  nomenklatur TEXT NULL,
  kinerja TEXT NOT NULL,
  pj TEXT NULL,
  pagu LONGTEXT NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  catatan TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by VARCHAR(190) NULL,
  pagu_renja LONGTEXT NOT NULL,
  lokasi TEXT NULL,
  sumber_dana TEXT NULL,
  KEY ep_nodes_parent_idx (parent_id),
  CONSTRAINT ep_nodes_parent_fk FOREIGN KEY (parent_id) REFERENCES ep_nodes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ep_indikator (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  node_id BIGINT NOT NULL,
  nama TEXT NOT NULL,
  satuan VARCHAR(100) NULL,
  jenis VARCHAR(10) NULL,
  baseline TEXT NULL,
  targets LONGTEXT NOT NULL,
  formula TEXT NULL,
  sumber_data TEXT NULL,
  urutan INT NOT NULL DEFAULT 0,
  KEY ep_indikator_node_idx (node_id),
  CONSTRAINT ep_indikator_node_fk FOREIGN KEY (node_id) REFERENCES ep_nodes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ep_log (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  user_id CHAR(36) NULL,
  username VARCHAR(190) NULL,
  aksi VARCHAR(100) NOT NULL,
  detail TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ep_master (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  level VARCHAR(20) NOT NULL,
  kode VARCHAR(100) NOT NULL,
  nomenklatur TEXT NOT NULL,
  pj TEXT NULL,
  UNIQUE KEY ep_master_level_kode (level, kode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ep_master_ind (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  master_id BIGINT NOT NULL,
  nama TEXT NOT NULL,
  satuan VARCHAR(100) NULL,
  jenis VARCHAR(10) NULL,
  formula TEXT NULL,
  urutan INT NOT NULL DEFAULT 0,
  KEY ep_master_ind_master (master_id),
  CONSTRAINT ep_master_ind_master_fk FOREIGN KEY (master_id) REFERENCES ep_master(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ep_pegawai (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nama TEXT NOT NULL,
  nip VARCHAR(40) NULL,
  pangkat VARCHAR(190) NULL,
  jabatan TEXT NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  golongan VARCHAR(50) NULL,
  sub_unit TEXT NULL,
  no_hp VARCHAR(50) NULL,
  email VARCHAR(190) NULL,
  ket TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ep_pk (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tahun INT NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  lampiran VARCHAR(20) NOT NULL DEFAULT 'subkegiatan',
  unit TEXT NULL,
  p1_nama TEXT NULL, p1_nip VARCHAR(40) NULL, p1_pangkat VARCHAR(190) NULL, p1_jabatan TEXT NULL,
  atasan_id BIGINT NULL,
  p2_nama TEXT NULL, p2_nip VARCHAR(40) NULL, p2_pangkat VARCHAR(190) NULL, p2_jabatan TEXT NULL,
  sasaran_label TEXT NULL,
  tanggal VARCHAR(100) NULL,
  tampil_anggaran TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  p1_pegawai_id BIGINT NULL,
  p2_pegawai_id BIGINT NULL,
  CONSTRAINT ep_pk_atasan_fk FOREIGN KEY (atasan_id) REFERENCES ep_pk(id) ON DELETE SET NULL,
  CONSTRAINT ep_pk_p1_fk FOREIGN KEY (p1_pegawai_id) REFERENCES ep_pegawai(id) ON DELETE SET NULL,
  CONSTRAINT ep_pk_p2_fk FOREIGN KEY (p2_pegawai_id) REFERENCES ep_pegawai(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ep_pk_sub (
  pk_id BIGINT NOT NULL,
  node_id BIGINT NOT NULL,
  tahun INT NOT NULL,
  UNIQUE KEY ep_pk_sub_tahun_node (tahun, node_id),
  KEY ep_pk_sub_pk (pk_id),
  CONSTRAINT ep_pk_sub_pk_fk FOREIGN KEY (pk_id) REFERENCES ep_pk(id) ON DELETE CASCADE,
  CONSTRAINT ep_pk_sub_node_fk FOREIGN KEY (node_id) REFERENCES ep_nodes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
