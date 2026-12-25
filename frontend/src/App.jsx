import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';

// Auth Page
import AuthPage from './pages/AuthPage';
import OAuthCallbackPage from './pages/OAuthCallbackPage';

// 1. Phân hệ E-Learning & LMS
import CatalogPage from './pages/CatalogPage';
import CourseDetailPage from './pages/CourseDetailPage';
import LearningWorkspace from './pages/LearningWorkspace';
import QuizPage from './pages/QuizPage';
import AccountPolicyPage from './pages/AccountPolicyPage';
import CertificateVerificationPage from './pages/CertificateVerificationPage';
import ForumPage from './pages/ForumPage';
import StudentProfilePage from './pages/StudentProfilePage';
import DegreesPage from './pages/DegreesPage';
import PartnerPortalPage from './pages/PartnerPortalPage';
import UserDashboardPage from './pages/UserDashboardPage';
import MyCoursesPage from './pages/MyCoursesPage';
import CheckoutPage from './pages/CheckoutPage';
import AccountSettingsPage from './pages/AccountSettingsPage';
import UpdatesPage from './pages/UpdatesPage';
import HelpCenterPage from './pages/HelpCenterPage';
import { useAppStore } from './store/useAppStore';

function HomeRoute() {
  const { isAuthenticated, user, isAuthInitialized } = useAppStore();
  if (!isAuthInitialized) {
    return (
      <div className="min-h-[60vh] grid place-items-center" role="status">
        Đang khôi phục phiên đăng nhập…
      </div>
    );
  }
  // Khách (chưa đăng nhập) vào trang chủ sẽ thấy CatalogPage (Khám phá danh mục)
  // Chỉ học viên đã đăng nhập thành công mới thấy UserDashboardPage
  return (isAuthenticated && user) ? <UserDashboardPage /> : <CatalogPage />;
}

// 2. Phân hệ AI Agents & Công nghệ Đột Phá
import MockInterviewPage from './pages/MockInterviewPage';
import ThesisGeneratorPage from './pages/ThesisGeneratorPage';
import MarketplacePage from './pages/MarketplacePage';
import CodeSandboxPage from './pages/CodeSandboxPage';

// 3. Phân hệ Quản trị Hệ thống
import AdminDashboard from './pages/AdminDashboard';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          {/* Default Catalog Route */}
          <Route index element={<HomeRoute />} />
          <Route path="catalog" element={<CatalogPage />} />
          <Route path="courses" element={<CatalogPage />} />
          <Route path="explore" element={<CatalogPage />} />
          <Route path="explore-catalog" element={<CatalogPage />} />

          {/* Authentication Routes */}
          <Route path="login" element={<AuthPage />} />
          <Route path="auth" element={<AuthPage />} />
          <Route path="oauth/callback" element={<OAuthCallbackPage />} />

          {/* E-Learning & LMS Public Detail + Info Routes */}
          <Route path="verify-email" element={<AccountPolicyPage />} />
          <Route path="privacy" element={<AccountPolicyPage />} />
          <Route path="terms" element={<AccountPolicyPage />} />
          <Route path="verify/:code" element={<CertificateVerificationPage />} />
          <Route path="courses/:id" element={<CourseDetailPage />} />
          <Route path="updates" element={<UpdatesPage />} />
          <Route path="help" element={<HelpCenterPage />} />
          <Route path="help-center" element={<HelpCenterPage />} />
          <Route path="purchases" element={<Navigate to="/checkout" replace />} />
          <Route path="degrees" element={<DegreesPage />} />
          <Route path="partners" element={<PartnerPortalPage />} />
          <Route path="partner-portal" element={<PartnerPortalPage />} />
          <Route path="forums" element={<ForumPage />} />
          <Route path="forum" element={<ForumPage />} />

          {/* AI Agents & Tech Routes */}
          <Route path="mock-interview" element={<MockInterviewPage />} />
          <Route path="marketplace" element={<MarketplacePage />} />
          <Route path="sandbox" element={<CodeSandboxPage />} />

          {/* Authenticated Student & Workspace Protected Routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="dashboard" element={<UserDashboardPage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="settings" element={<AccountSettingsPage />} />
            <Route path="account-settings" element={<AccountSettingsPage />} />
            <Route path="my-learning" element={<MyCoursesPage />} />
            <Route path="my-courses" element={<MyCoursesPage />} />
            <Route path="profile" element={<StudentProfilePage />} />
            <Route path="student-profile" element={<StudentProfilePage />} />
            <Route path="learn" element={<Navigate to="/my-courses" replace />} />
            <Route path="learn/:lessonId" element={<LearningWorkspace />} />
            <Route path="quiz" element={<QuizPage />} />
            <Route path="quiz/:id" element={<QuizPage />} />
            <Route path="quiz/lesson/:lessonId" element={<QuizPage />} />
            <Route path="thesis-generator" element={<ThesisGeneratorPage />} />
            <Route path="thesis" element={<ThesisGeneratorPage />} />
          </Route>

          {/* Admin Dashboard (Protected Route) */}
          <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
            <Route path="admin" element={<AdminDashboard />} />
          </Route>

          {/* Catch-all redirect */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
