import { Router } from 'express';
import { z } from 'zod';
import {
  answerBookQuestion,
  getChatHistory,
  getMessageRetrievals,
} from '../services/chat.service.js';

const router = Router();
const chatRequest = z.object({
  book_id: z.string().uuid(),
  session_id: z.string().uuid().optional(),
  question: z.string().trim().min(1).max(4000),
});

router.post('/', async (req, res, next) => {
  try {
    const input = chatRequest.parse(req.body);
    const result = await answerBookQuestion({
      bookId: input.book_id,
      sessionId: input.session_id,
      question: input.question,
    });
    res.json(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      error.status = 400;
      error.code = 'INVALID_REQUEST';
      error.message = error.issues.map(issue => issue.message).join('; ');
    }
    next(error);
  }
});

router.get('/:sessionId', async (req, res, next) => {
  try {
    const sessionId = z.string().uuid().parse(req.params.sessionId);
    res.json({ messages: await getChatHistory(sessionId) });
  } catch (error) {
    if (error instanceof z.ZodError) {
      error.status = 400;
      error.code = 'INVALID_SESSION_ID';
    }
    next(error);
  }
});

router.get('/:messageId/retrieval', async (req, res, next) => {
  try {
    const messageId = z.string().uuid().parse(req.params.messageId);
    const retrievals = await getMessageRetrievals(messageId);
    res.json({ retrievals });
  } catch (error) {
    if (error instanceof z.ZodError) {
      error.status = 400;
      error.code = 'INVALID_MESSAGE_ID';
    }
    next(error);
  }
});

export default router;
