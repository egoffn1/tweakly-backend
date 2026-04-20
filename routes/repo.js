const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');

const { verifyToken } = require('../middleware/auth');
const upload = require('../middleware/upload');
const githubService = require('../services/github');

// Вспомогательная функция для получения имени репозитория
function getRepoName(uid, customName) {
  return customName || `tweakly-user-${uid}`;
}

// Обработка ошибок валидации
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

/**
 * POST /api/repo/create
 * Создание репозитория для пользователя
 */
router.post(
  '/create',
  verifyToken,
  [
    body('repoName').optional().isString().trim(),
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const uid = req.user.uid;
      const { repoName } = req.body;
      const name = getRepoName(uid, repoName);

      // Проверяем существование репозитория
      const exists = await githubService.repoExists(name);

      if (exists) {
        const repoInfo = await githubService.getRepoInfo(name);
        return res.status(200).json({
          success: true,
          message: 'Repository already exists',
          repo: {
            name: repoInfo.name,
            url: repoInfo.html_url,
            private: repoInfo.private,
          },
        });
      }

      // Создаём новый репозиторий
      const repoInfo = await githubService.createRepo(name, true);

      res.status(201).json({
        success: true,
        repo: {
          name: repoInfo.name,
          url: repoInfo.html_url,
          private: repoInfo.private,
        },
      });
    } catch (error) {
      console.error('Error creating repo:', error.message);
      if (error.response) {
        return res.status(error.response.status).json({
          error: error.response.data.message || 'GitHub API error',
        });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * GET /api/repo/info
 * Получение информации о репозитории пользователя
 */
router.get('/info', verifyToken, async (req, res) => {
  try {
    const uid = req.user.uid;
    const name = getRepoName(uid);

    const exists = await githubService.repoExists(name);

    if (!exists) {
      return res.status(200).json({
        exists: false,
      });
    }

    const repoInfo = await githubService.getRepoInfo(name);

    res.status(200).json({
      exists: true,
      repo: {
        name: repoInfo.name,
        url: repoInfo.html_url,
        private: repoInfo.private,
        size: repoInfo.size,
      },
    });
  } catch (error) {
    console.error('Error getting repo info:', error.message);
    if (error.response && error.response.status === 404) {
      return res.status(200).json({ exists: false });
    }
    if (error.response) {
      return res.status(error.response.status).json({
        error: error.response.data.message || 'GitHub API error',
      });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/repo/upload
 * Загрузка файла в репозиторий
 */
router.post(
  '/upload',
  verifyToken,
  upload.single('file'),
  [
    body('path').notEmpty().withMessage('Path is required').isString().trim(),
    body('commitMessage').optional().isString().trim(),
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'File is required' });
      }

      const uid = req.user.uid;
      const name = getRepoName(uid);
      const { path, commitMessage } = req.body;

      // Проверяем существование репозитория
      const exists = await githubService.repoExists(name);
      if (!exists) {
        return res.status(404).json({ error: 'Repository not found. Please create it first.' });
      }

      // Кодируем файл в Base64
      const contentBase64 = req.file.buffer.toString('base64');

      // Загружаем файл в GitHub
      const result = await githubService.uploadFile(name, path, contentBase64, commitMessage);

      res.status(201).json({
        success: true,
        content: {
          path: result.content.path,
          sha: result.content.sha,
          url: result.content.url,
        },
      });
    } catch (error) {
      console.error('Error uploading file:', error.message);
      if (error.response) {
        return res.status(error.response.status).json({
          error: error.response.data.message || 'GitHub API error',
        });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * DELETE /api/repo/file
 * Удаление файла из репозитория
 */
router.delete(
  '/file',
  verifyToken,
  [
    body('path').notEmpty().withMessage('Path is required').isString().trim(),
    body('sha').notEmpty().withMessage('SHA is required').isString(),
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const uid = req.user.uid;
      const name = getRepoName(uid);
      const { path, sha } = req.body;

      // Проверяем существование репозитория
      const exists = await githubService.repoExists(name);
      if (!exists) {
        return res.status(404).json({ error: 'Repository not found' });
      }

      // Удаляем файл
      await githubService.deleteFile(name, path, sha);

      res.status(200).json({
        success: true,
        message: 'File deleted',
      });
    } catch (error) {
      console.error('Error deleting file:', error.message);
      if (error.response) {
        return res.status(error.response.status).json({
          error: error.response.data.message || 'GitHub API error',
        });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * GET /api/repo/files
 * Получение списка файлов пользователя
 */
router.get('/files', verifyToken, async (req, res) => {
  try {
    const uid = req.user.uid;
    const name = getRepoName(uid);
    const path = req.query.path || '';

    // Проверяем существование репозитория
    const exists = await githubService.repoExists(name);
    if (!exists) {
      return res.status(404).json({ error: 'Repository not found' });
    }

    // Получаем содержимое
    const contents = await githubService.getContents(name, path);

    // Если это один файл (не массив)
    if (!Array.isArray(contents)) {
      return res.status(200).json({
        files: [
          {
            name: contents.name,
            path: contents.path,
            sha: contents.sha,
            size: contents.size,
            download_url: contents.download_url,
          },
        ],
      });
    }

    // Если это директория (массив)
    const files = contents.map((item) => ({
      name: item.name,
      path: item.path,
      sha: item.sha,
      size: item.size,
      download_url: item.download_url,
    }));

    res.status(200).json({ files });
  } catch (error) {
    console.error('Error getting files:', error.message);
    if (error.response && error.response.status === 404) {
      return res.status(200).json({ files: [] });
    }
    if (error.response) {
      return res.status(error.response.status).json({
        error: error.response.data.message || 'GitHub API error',
      });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
