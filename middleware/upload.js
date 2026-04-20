const multer = require('multer');

// Настройка хранения файлов в памяти (для последующей кодировки в Base64)
const storage = multer.memoryStorage();

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

module.exports = upload;
