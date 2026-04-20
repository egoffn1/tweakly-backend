const axios = require('axios');

const GITHUB_API = 'https://api.github.com';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const GITHUB_OWNER = process.env.GITHUB_OWNER;

const githubApi = axios.create({
  baseURL: GITHUB_API,
  headers: {
    Authorization: `token ${GITHUB_TOKEN}`,
    Accept: 'application/vnd.github.v3+json',
  },
});

async function repoExists(repoName) {
  try {
    await githubApi.get(`/repos/${GITHUB_OWNER}/${repoName}`);
    return true;
  } catch (error) {
    if (error.response && error.response.status === 404) {
      return false;
    }
    throw error;
  }
}

async function createRepo(repoName, isPrivate = true) {
  const response = await githubApi.post('/user/repos', {
    name: repoName,
    private: isPrivate,
    auto_init: false,
  });
  return response.data;
}

async function getRepoInfo(repoName) {
  const response = await githubApi.get(`/repos/${GITHUB_OWNER}/${repoName}`);
  return response.data;
}

async function uploadFile(repoName, path, contentBase64, commitMessage) {
  const response = await githubApi.put(
    `/repos/${GITHUB_OWNER}/${repoName}/contents/${path}`,
    {
      message: commitMessage || 'Upload via Tweakly',
      content: contentBase64,
      branch: 'main',
    }
  );
  return response.data;
}

async function deleteFile(repoName, path, sha) {
  const response = await githubApi.delete(
    `/repos/${GITHUB_OWNER}/${repoName}/contents/${path}`,
    {
      data: {
        message: 'Delete via Tweakly',
        sha: sha,
        branch: 'main',
      },
    }
  );
  return response.data;
}

async function getContents(repoName, path = '') {
  const response = await githubApi.get(
    `/repos/${GITHUB_OWNER}/${repoName}/contents/${path}`
  );
  return response.data;
}

module.exports = {
  repoExists,
  createRepo,
  getRepoInfo,
  uploadFile,
  deleteFile,
  getContents,
};
