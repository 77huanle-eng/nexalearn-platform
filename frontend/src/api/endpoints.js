import axiosClient, { normalizeData, downloadBlob } from './axiosClient';

// ==================== 1. AUTHENTICATION & PREFERENCES ====================
export const authApi = {
  requestEmailVerification: async () => {
    const res = await axiosClient.post('/auth/email/verification/request');
    return res.data;
  },
  register: async (payload) => {
    const res = await axiosClient.post('/auth/register', payload);
    return res.data;
  },
  getCurrentUser: async () => {
    const res = await axiosClient.get('/auth/me');
    return res.data;
  },
  updateProfile: async (payload) => {
    const res = await axiosClient.put('/auth/me', payload);
    return res.data;
  },
  uploadAvatar: async (fileOrFormData) => {
    const formData = fileOrFormData instanceof FormData ? fileOrFormData : new FormData();
    if (!(fileOrFormData instanceof FormData)) {
      formData.append('file', fileOrFormData);
    }
    const res = await axiosClient.post('/auth/avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
  changePassword: async (payload) => {
    const res = await axiosClient.post('/auth/change-password', payload);
    return res.data;
  },
  forgotPassword: async (payload) => {
    const res = await axiosClient.post('/auth/forgot-password', payload);
    return res.data;
  },
  resetPassword: async (payload) => {
    const res = await axiosClient.post('/auth/reset-password', payload);
    return res.data;
  },
  getOAuthProviders: async () => {
    const res = await axiosClient.get('/auth/oauth/providers');
    return res.data;
  },
  startOAuth: async (provider, mode = 'login') => {
    const res = await axiosClient.get(`/auth/oauth/${provider.toLowerCase()}/start`, {
      params: { mode },
    });
    return res.data;
  },
  exchangeOAuthCode: async (exchangeCode) => {
    const res = await axiosClient.post('/auth/oauth/exchange', { exchange_code: exchangeCode });
    return res.data;
  },
  devConnectOAuth: async (provider, payload) => {
    const res = await axiosClient.post(`/auth/oauth/${provider.toLowerCase()}/dev-connect`, payload);
    return res.data;
  },
  updatePreferences: async (payload) => {
    const res = await axiosClient.put('/auth/preferences', payload);
    return res.data;
  },
  getActivityStreak: async () => {
    const res = await axiosClient.get('/auth/activity-streak');
    return res.data;
  },
  setup2FA: async () => {
    const res = await axiosClient.post('/auth/2fa/setup');
    return res.data;
  },
  enable2FA: async (codeOrPayload) => {
    const payload =
      codeOrPayload && typeof codeOrPayload === 'object'
        ? codeOrPayload
        : { code: String(codeOrPayload || '').trim() };
    const res = await axiosClient.post('/auth/2fa/enable', payload);
    return res.data;
  },
  disable2FA: async (payloadOrCode) => {
    const payload =
      payloadOrCode && typeof payloadOrCode === 'object'
        ? payloadOrCode
        : { code: String(payloadOrCode || '').trim() };
    const res = await axiosClient.post('/auth/2fa/disable', payload);
    return res.data;
  },
  logoutAll: async () => {
    const res = await axiosClient.post('/auth/logout-all');
    return res.data;
  },
};

// ==================== 1B. NOTIFICATIONS ====================
export const notificationsApi = {
  list: async (params = {}) => {
    const res = await axiosClient.get('/notifications', { params });
    return res.data;
  },
  markRead: async (id) => {
    const res = await axiosClient.patch(`/notifications/${id}/read`);
    return res.data;
  },
  markAllRead: async () => {
    const res = await axiosClient.post('/notifications/read-all');
    return res.data;
  },
  clearAll: async (params = {}) => {
    const res = await axiosClient.delete('/notifications', { params });
    return res.data;
  },
  deleteOne: async (id) => {
    const res = await axiosClient.delete(`/notifications/${id}`);
    return res.data;
  },
};

// ==================== 2. COURSES & LMS ====================
export const coursesApi = {
  getCourses: async (params = {}) => {
    const res = await axiosClient.get('/courses/', { params });
    return normalizeData(res);
  },
  getCourseDetail: async (courseId) => {
    const res = await axiosClient.get(`/courses/${courseId}`);
    return normalizeData(res);
  },
  getProgress: async (courseId) => {
    const res = await axiosClient.get(`/courses/${courseId}/progress`);
    return res.data;
  },
  getSyllabus: async (courseId) => {
    const res = await axiosClient.get(`/courses/${courseId}/syllabus`);
    return normalizeData(res);
  },
  enroll: async (courseId) => {
    const res = await axiosClient.post(`/courses/${courseId}/enroll`);
    return res.data;
  },
};

// ==================== 2B. PAYMENT, ORDERS & WALLET ====================
export const paymentApi = {
  getPlans: async () => {
    const res = await axiosClient.get('/payment/plans');
    return res.data;
  },
  createOrder: async (payload) => {
    const res = await axiosClient.post('/payment/create-order', payload);
    return res.data;
  },
  checkStatus: async (orderCode) => {
    const res = await axiosClient.get('/payment/check-status', {
      params: { order_code: orderCode },
    });
    return res.data;
  },
  listOrders: async (limit = 20) => {
    const res = await axiosClient.get('/payment/orders', { params: { limit } });
    return res.data;
  },
};

export const walletApi = {
  getTransactions: async (params = {}) => {
    const res = await axiosClient.get('/payment/wallet-transactions', { params });
    return res.data;
  },
  payWithWallet: async (courseIds) => {
    const payload =
      courseIds && typeof courseIds === 'object' && !Array.isArray(courseIds)
        ? courseIds
        : {
            course_ids: (Array.isArray(courseIds) ? courseIds : [courseIds])
              .filter((id) => id !== undefined && id !== null)
              .map((id) => String(id)),
          };
    const res = await axiosClient.post('/payment/pay-with-wallet', payload);
    return res.data;
  },
  buyTokens: async (tokens) => {
    const payload =
      tokens && typeof tokens === 'object' ? tokens : { tokens: Number(tokens || 0) };
    const res = await axiosClient.post('/payment/buy-tokens', payload);
    return res.data;
  },
  withdraw: async (payload) => {
    const res = await axiosClient.post('/payment/withdraw', payload);
    return res.data;
  },
};

// ==================== 3. LESSONS & VIDEOS ====================
export const videoApi = {
  getVideoDetail: async (lessonId) => {
    const res = await axiosClient.get(`/videos/lessons/${lessonId}`, { timeout: 15000 });
    return normalizeData(res);
  },
  updateProgress: async (lessonId, position, options = {}) => {
    const res = await axiosClient.post(`/videos/lessons/${lessonId}/progress`, {
      last_position_seconds: position,
      playback_heartbeat: options.playback === true,
      is_completed: options.completeReading === true,
    });
    return res.data;
  },
};

// ==================== 4. QUIZZES & CERTIFICATES ====================
export const quizApi = {
  getQuizByLesson: async (lessonId) => {
    const res = await axiosClient.get(`/quizzes/by-lesson/${lessonId}`);
    return normalizeData(res);
  },
  verifyCertificate: async (code) => {
    const res = await axiosClient.get(`/quizzes/certificates/verify/${encodeURIComponent(code)}`);
    return res.data;
  },
  getQuiz: async (quizId) => {
    const res = await axiosClient.get(`/quizzes/${quizId}`);
    return normalizeData(res);
  },
  submitQuiz: async (quizId, submissionData) => {
    const res = await axiosClient.post(`/quizzes/${quizId}/submit`, submissionData);
    return res.data;
  },
  logProctorWarning: async (quizId = 0, payloadOrWarningType, details = null, imageBase64 = null) => {
    const payload =
      payloadOrWarningType && typeof payloadOrWarningType === 'object'
        ? payloadOrWarningType
        : {
            warning_type: payloadOrWarningType,
            ...(details ? { details } : {}),
            ...(imageBase64 ? { image_base64: imageBase64 } : {}),
          };
    const res = await axiosClient.post(`/quizzes/${quizId}/proctor-log`, payload);
    return res.data;
  },
  downloadCertificatePdf: async (certId = 1) => {
    return downloadBlob(`/quizzes/certificate/${certId}/download`, `NexaLearn_Certificate_${certId}.pdf`);
  },
};

// ==================== 5. LEARNING TOOLS ====================
export const toolsApi = {
  getPodcast: async (lessonId) => {
    const res = await axiosClient.get(`/learning-tools/podcast/${lessonId}`);
    return normalizeData(res);
  },
  getFlashcards: async (lessonId) => {
    const res = await axiosClient.get(`/learning-tools/flashcards/${lessonId}`);
    return normalizeData(res);
  },
  socraticDebate: async (userArgument, lessonId = null) => {
    const payload = { argument: userArgument };
    if (lessonId) payload.lesson_id = parseInt(lessonId, 10) || undefined;
    const res = await axiosClient.post('/learning-tools/debate', payload);
    return res.data;
  },
  saveJournal: async (lessonId, noteText, timestampSeconds = 0) => {
    const res = await axiosClient.post('/learning-tools/notes', {
      lesson_id: lessonId,
      content: noteText,
      timestamp_seconds: timestampSeconds,
    });
    return res.data;
  },
  getInterviewHistory: async (params = {}) => {
    const res = await axiosClient.get('/learning-tools/interview/history', { params });
    return res.data;
  },
};

export const learningToolsApi = toolsApi;

// ==================== 6. FORUMS ====================
export const forumApi = {
  getThreads: async () => {
    const res = await axiosClient.get('/forums/threads');
    return normalizeData(res);
  },
  getThread: async (threadId) => {
    const res = await axiosClient.get(`/forums/threads/${threadId}`);
    return normalizeData(res);
  },
  createThread: async (threadData) => {
    const res = await axiosClient.post('/forums/threads', threadData);
    return res.data;
  },
  upvoteThread: async (threadId) => {
    const res = await axiosClient.post(`/forums/threads/${threadId}/upvote`);
    return res.data;
  },
  addReply: async (threadId, contentOrPayload, askAi = false) => {
    const payload =
      contentOrPayload && typeof contentOrPayload === 'object'
        ? contentOrPayload
        : { content: contentOrPayload, ask_ai: askAi };
    const res = await axiosClient.post(`/forums/threads/${threadId}/replies`, payload);
    return res.data;
  },
};

export const forumsApi = forumApi;

// ==================== 7. CODE SANDBOX ====================
export const sandboxApi = {
  getHealth: async () => {
    const res = await axiosClient.get('/sandbox/health');
    return res.data;
  },
  executeCode: async (code, testCases = null) => {
    const payload =
      code && typeof code === 'object'
        ? code
        : {
            code,
            ...(testCases ? { test_cases: testCases } : {}),
          };
    const res = await axiosClient.post('/sandbox/execute', payload);
    return res.data;
  },
  execute: async (codeOrPayload, testCases = null) => {
    const payload =
      codeOrPayload && typeof codeOrPayload === 'object'
        ? codeOrPayload
        : {
            code: codeOrPayload,
            ...(testCases ? { test_cases: testCases } : {}),
          };
    const res = await axiosClient.post('/sandbox/execute', payload);
    return res.data;
  },
  aiAssist: async (payload) => {
    const res = await axiosClient.post('/sandbox/ai-assist', payload);
    return res.data;
  },
  submit: async (payload) => {
    const res = await axiosClient.post('/sandbox/submit', payload);
    return res.data;
  },
  getSubmissions: async (params = {}) => {
    const res = await axiosClient.get('/sandbox/submissions', { params });
    return res.data;
  },
  getLeaderboard: async (params = {}) => {
    const res = await axiosClient.get('/sandbox/leaderboard', { params });
    return res.data;
  },
  getStudyGroups: async (params = {}) => {
    const res = await axiosClient.get('/sandbox/study-groups', { params });
    return res.data;
  },
  createStudyGroup: async (payload) => {
    const res = await axiosClient.post('/sandbox/study-groups', payload);
    return res.data;
  },
  toggleJoinGroup: async (groupId) => {
    const res = await axiosClient.post(`/sandbox/study-groups/${groupId}/toggle-join`);
    return res.data;
  },
  getContests: async (params = {}) => {
    const res = await axiosClient.get('/sandbox/contests', { params });
    return res.data;
  },
  createContest: async (payload) => {
    const res = await axiosClient.post('/sandbox/contests', payload);
    return res.data;
  },
  registerContest: async (contestId) => {
    const res = await axiosClient.post(`/sandbox/contests/${contestId}/register`);
    return res.data;
  },
};

// ==================== 7B. QUANTUM SPATIAL ROOMS & WATCH PARTY ====================
export const quantumRoomsApi = {
  list: async () => {
    const res = await axiosClient.get('/quantum-rooms/');
    return res.data;
  },
  create: async (payload) => {
    const res = await axiosClient.post('/quantum-rooms/', payload);
    return res.data;
  },
  join: async (roomId) => {
    const res = await axiosClient.post(`/quantum-rooms/${encodeURIComponent(String(roomId))}/join`);
    return res.data;
  },
  leave: async (roomId) => {
    const res = await axiosClient.post(`/quantum-rooms/${encodeURIComponent(String(roomId))}/leave`);
    return res.data;
  },
  chat: async (roomId, payload) => {
    const body =
      payload && typeof payload === 'object' ? payload : { message: String(payload || '') };
    const res = await axiosClient.post(`/quantum-rooms/${encodeURIComponent(String(roomId))}/chat`, body);
    return res.data;
  },
};

// ==================== 7C. ONLINE DEGREES & WEBINARS ====================
export const degreesApi = {
  getInquiries: async (params = {}) => {
    const res = await axiosClient.get('/degrees/inquiries', { params });
    return res.data;
  },
  submitInquiry: async (payload) => {
    const res = await axiosClient.post('/degrees/inquiries', payload);
    return res.data;
  },
  getWebinars: async () => {
    const res = await axiosClient.get('/degrees/webinars');
    return res.data;
  },
  registerWebinar: async (webinarId, payload = {}) => {
    const res = await axiosClient.post(`/degrees/webinars/${encodeURIComponent(String(webinarId))}/register`, payload);
    return res.data;
  },
};

// ==================== 8. MOCK INTERVIEW ====================
export const interviewApi = {
  generateQuestion: async (roleOrPayload, topic, difficulty) => {
    const payload =
      roleOrPayload && typeof roleOrPayload === 'object'
        ? roleOrPayload
        : { role: roleOrPayload, topic, difficulty };
    const res = await axiosClient.post('/learning-tools/interview/generate-question', payload);
    return res.data;
  },
  evaluateAnswer: async (question, answerText) => {
    const res = await axiosClient.post('/learning-tools/interview', { question, answer: answerText });
    return res.data;
  },
  getHistory: async (params = {}) => {
    const res = await axiosClient.get('/learning-tools/interview/history', { params });
    return res.data;
  },
  generateRolePack: async (payload) => {
    const res = await axiosClient.post('/learning-tools/interview/generate-role-pack', payload);
    return res.data;
  },
};

// ==================== 11. THESIS CO-PILOT ====================
export const thesisApi = {
  searchPapers: async (query) => {
    const res = await axiosClient.get('/thesis/papers', { params: { query } });
    return normalizeData(res);
  },
  generateOutline: async (topic, field = 'Khoa học Máy tính') => {
    const res = await axiosClient.post('/thesis/outline', { topic, field });
    return res.data;
  },
  writeChapter: async (topic, chapter_title, user_notes = '', papers = []) => {
    const res = await axiosClient.post('/thesis/write-chapter', {
      topic,
      chapter_title,
      user_notes,
      papers,
    });
    return res.data;
  },
  exportDocx: async (topic) => {
    return downloadBlob(`/thesis/export-docx?topic=${encodeURIComponent(topic)}`, 'thesis_report.docx');
  },
};

// ==================== 12. MARKETPLACE / COURSE FACTORY ====================
export const marketplaceApi = {
  generateCurriculum: async (topic) => {
    const res = await axiosClient.post('/curriculum/generate', { topic });
    return res.data;
  },
};

// ==================== 13. ADMIN DASHBOARD ====================
export const adminApi = {
  getTelemetry: async () => {
    const res = await axiosClient.get('/admin/telemetry');
    return normalizeData(res);
  },
  restartService: async (serviceName) => {
    const res = await axiosClient.post(`/admin/services/${serviceName}/restart`);
    return res.data;
  },
  interveneStudent: async (studentIdOrPayload, studentName, reason = '', recipientEmail = null) => {
    const payload =
      studentIdOrPayload && typeof studentIdOrPayload === 'object'
        ? studentIdOrPayload
        : {
            student_id: studentIdOrPayload,
            student_name: studentName,
            ...(reason ? { reason } : {}),
            ...(recipientEmail ? { recipient_email: recipientEmail } : {}),
          };
    const res = await axiosClient.post('/admin/intervene-student', payload);
    return res.data;
  },
  getOrders: async (params = {}) => {
    const res = await axiosClient.get('/admin/orders', { params });
    return res.data;
  },
  getCourses: async (params = {}) => {
    const res = await axiosClient.get('/admin/courses', { params });
    return res.data;
  },
  deleteCourse: async (courseId) => {
    const res = await axiosClient.delete(`/admin/courses/${courseId}`);
    return res.data;
  },
  updateUserRole: async (userId, role) => {
    const payload = role && typeof role === 'object' ? role : { role };
    const res = await axiosClient.patch(`/admin/users/${userId}/role`, payload);
    return res.data;
  },
};

// ==================== 14. AI CRAWLER & AUTOMATION ====================
export const crawlerApi = {
  ingestUrl: async (urlOrPayload, topic_hint = '', auto_save_to_db = true, target_type = 'COURSE') => {
    const payload =
      urlOrPayload && typeof urlOrPayload === 'object'
        ? {
            url: urlOrPayload.url,
            topic_hint: urlOrPayload.topic_hint ?? '',
            auto_save_to_db: urlOrPayload.auto_save_to_db ?? true,
            ...(urlOrPayload.target_type ? { target_type: urlOrPayload.target_type } : {}),
          }
        : {
            url: urlOrPayload,
            topic_hint,
            auto_save_to_db,
            target_type,
          };
    const res = await axiosClient.post('/crawler/ingest-url', payload, { timeout: 120000 });
    return res.data;
  },
  extractUrl: async (url) => {
    const res = await axiosClient.post('/crawler/extract-url', { url }, { timeout: 120000 });
    return res.data;
  },
  syncDb: async (payload) => {
    const res = await axiosClient.post('/crawler/sync-db', payload, { timeout: 120000 });
    return res.data;
  },
  getInterviewQuestions: async (role, difficulty) => {
    const res = await axiosClient.get('/crawler/interview-questions', {
      params: { role, difficulty },
    });
    return res.data;
  },
};

// ==================== 15. UNIVERSITY & ENTERPRISE PARTNER PORTAL ====================
export const partnersApi = {
  getProposals: async (params = {}) => {
    const res = await axiosClient.get('/partners/proposals', { params });
    return res.data;
  },
  submitProposal: async (payload) => {
    const res = await axiosClient.post('/partners/proposals', payload);
    return res.data;
  },
  reviewProposal: async (proposalId, status, admin_note = '') => {
    const res = await axiosClient.patch(`/partners/proposals/${proposalId}/review`, {
      status,
      admin_note: admin_note || undefined,
    });
    return res.data;
  },
};
