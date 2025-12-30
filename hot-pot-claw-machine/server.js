// server.js (ES Module 版本)
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

// 获取 __dirname (在 ES Module 中需要这样获取)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8080;

// Vite 构建后的文件通常在 dist 目录
const DIST_DIR = path.join(__dirname, 'dist');

app.use(express.static(DIST_DIR));

// 所有请求返回 index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});