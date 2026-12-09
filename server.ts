import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  askCourseTutor,
  formatGeminiError,
  generateCourseFromPdf,
  generateModuleQuiz,
} from './server/geminiCourse.ts';
import { MAX_PDF_BYTES, validatePdfMetadata } from './src/utils/pdfValidation.ts';
import type { CourseDepth } from './src/types/course.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  app.post('/api/generate-course', async (req, res) => {
    try {
      const { filename, base64Data, sizeBytes, depth, focusGoal } = req.body ?? {};

      if (typeof base64Data !== 'string' || base64Data.length < 16) {
        res.status(400).json({
          error: 'Missing or invalid PDF file payload.',
        });
        return;
      }

      const approxBytes =
        typeof sizeBytes === 'number'
          ? sizeBytes
          : Math.floor((base64Data.length * 3) / 4);

      const validation = validatePdfMetadata(
        String(filename || ''),
        'application/pdf',
        approxBytes
      );
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      if (approxBytes > MAX_PDF_BYTES) {
        res.status(413).json({
          error: 'PDF exceeds the 20 MB upload limit.',
        });
        return;
      }

      const validDepth: CourseDepth =
        depth === 'quick' || depth === 'deep' ? depth : 'standard';

      const course = await generateCourseFromPdf({
        filename: String(filename),
        base64Data,
        depth: validDepth,
        focusGoal: typeof focusGoal === 'string' ? focusGoal : undefined,
      });

      res.json({ course });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/generate-quiz', async (req, res) => {
    try {
      const {
        courseTitle,
        moduleId,
        moduleTitle,
        moduleObjective,
        moduleContent,
        documentDigest,
        pdfBase64,
        questionFormat,
        count,
      } = req.body ?? {};

      if (!moduleId || !moduleTitle) {
        res.status(400).json({ error: 'Module metadata is required.' });
        return;
      }

      if (!documentDigest && !pdfBase64 && !moduleContent) {
        res.status(400).json({
          error: 'Parsed PDF content is required to generate module questions.',
        });
        return;
      }

      const validFormat =
        questionFormat === 'true_false' || questionFormat === 'multiple_choice'
          ? questionFormat
          : 'mixed';

      const questions = await generateModuleQuiz({
        courseTitle: String(courseTitle || 'Course'),
        moduleId: String(moduleId),
        moduleTitle: String(moduleTitle),
        moduleObjective: String(moduleObjective || ''),
        moduleContent: String(moduleContent || ''),
        documentDigest: String(documentDigest || ''),
        pdfBase64: typeof pdfBase64 === 'string' ? pdfBase64 : undefined,
        questionFormat: validFormat,
        count: Number(count || 5),
      });

      res.json({ questions });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/tutor-chat', async (req, res) => {
    try {
      const {
        courseTitle,
        sourceFilename,
        lessonTitle,
        lessonContext,
        documentDigest,
        pdfBase64,
        history,
        question,
      } = req.body ?? {};

      if (typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question for the tutor.' });
        return;
      }

      const result = await askCourseTutor({
        courseTitle: String(courseTitle || 'Course'),
        sourceFilename: String(sourceFilename || 'document.pdf'),
        lessonTitle: String(lessonTitle || 'Lesson'),
        lessonContext: String(lessonContext || ''),
        documentDigest: String(documentDigest || ''),
        pdfBase64: typeof pdfBase64 === 'string' ? pdfBase64 : undefined,
        history: Array.isArray(history) ? history : [],
        question: question.trim(),
      });

      res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FolioCourse server running on http://localhost:${PORT}`);
  });
}

startServer();
