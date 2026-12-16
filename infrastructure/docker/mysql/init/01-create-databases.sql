CREATE DATABASE IF NOT EXISTS `betlab` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS `betlab_testing` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

GRANT ALL PRIVILEGES ON `betlab`.* TO 'betlab'@'%';
GRANT ALL PRIVILEGES ON `betlab_testing`.* TO 'betlab'@'%';
FLUSH PRIVILEGES;
