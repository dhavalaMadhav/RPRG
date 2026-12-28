import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { RequireAuth, RequirePermission } from './routes/ProtectedRoute.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { PERMISSIONS } from './constants/index.js';

import { LandingPage } from './features/landing/LandingPage.jsx';
import { LoginPage } from './features/auth/LoginPage.jsx';
// MFA temporarily disabled for simple sign-in:
// import { MfaPage } from './features/auth/MfaPage.jsx';
import { ForgotPasswordPage, ResetPasswordPage } from './features/auth/ForgotPasswordPage.jsx';
import { DashboardPage } from './features/dashboard/DashboardPage.jsx';
import { PropertyListPage } from './features/properties/PropertyListPage.jsx';
import { PropertyFormPage } from './features/properties/PropertyFormPage.jsx';
import { PropertyDetailPage } from './features/properties/PropertyDetailPage.jsx';
import { ProposalListPage } from './features/proposals/ProposalListPage.jsx';
import { ProposalFormPage } from './features/proposals/ProposalFormPage.jsx';
import { ProposalDetailPage } from './features/proposals/ProposalDetailPage.jsx';
import { GlobalSearchPage } from './features/search/GlobalSearchPage.jsx';
import { VoiceWorkspacePage } from './features/voice/VoiceWorkspacePage.jsx';
import {
  ReportsPage,
  GenerateReportPage,
  ReportDetailPage,
} from './features/reports/ReportsPages.jsx';
import { MasterDataPage } from './features/masters/MasterDataPage.jsx';
import { UsersListPage, UserFormPage, UserDetailPage } from './features/users/UsersPages.jsx';
import { AuditLogsPage, ArchivedRecordsPage } from './features/audit/AuditLogsPage.jsx';
import {
  SettingsPage,
  HelpPage,
  ForbiddenPage,
  NotFoundPage,
} from './features/settings/SettingsPages.jsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                {/* MFA temporarily disabled for simple sign-in:
                <Route path="/mfa" element={<MfaPage />} />
                */}
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />

                <Route element={<RequireAuth />}>
                  <Route element={<AppLayout />}>
                    <Route path="/dashboard" element={<DashboardPage />} />

                    {/* Loan Proposals */}
                    <Route
                      path="/proposals"
                      element={
                        <RequirePermission permission={PERMISSIONS.PROPOSALS_READ}>
                          <ProposalListPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/proposals/new"
                      element={
                        <RequirePermission permission={PERMISSIONS.PROPOSALS_CREATE}>
                          <ProposalFormPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/proposals/:id"
                      element={
                        <RequirePermission permission={PERMISSIONS.PROPOSALS_READ}>
                          <ProposalDetailPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/proposals/:id/edit"
                      element={
                        <RequirePermission permission={PERMISSIONS.PROPOSALS_UPDATE}>
                          <ProposalFormPage />
                        </RequirePermission>
                      }
                    />

                    {/* Properties */}
                    <Route
                      path="/properties"
                      element={
                        <RequirePermission permission={PERMISSIONS.PROPERTIES_READ}>
                          <PropertyListPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/properties/new"
                      element={
                        <RequirePermission permission={PERMISSIONS.PROPERTIES_CREATE}>
                          <PropertyFormPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/properties/:id"
                      element={
                        <RequirePermission permission={PERMISSIONS.PROPERTIES_READ}>
                          <PropertyDetailPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/properties/:id/edit"
                      element={
                        <RequirePermission permission={PERMISSIONS.PROPERTIES_UPDATE}>
                          <PropertyFormPage />
                        </RequirePermission>
                      }
                    />

                    {/* Search */}
                    <Route
                      path="/search"
                      element={
                        <RequirePermission
                          anyOf={[PERMISSIONS.PROPOSALS_READ, PERMISSIONS.PROPERTIES_READ]}
                        >
                          <GlobalSearchPage />
                        </RequirePermission>
                      }
                    />

                    {/* Reports */}
                    <Route
                      path="/reports"
                      element={
                        <RequirePermission permission={PERMISSIONS.REPORTS_READ}>
                          <ReportsPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/reports/new"
                      element={
                        <RequirePermission permission={PERMISSIONS.REPORTS_GENERATE}>
                          <GenerateReportPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/reports/:id"
                      element={
                        <RequirePermission permission={PERMISSIONS.REPORTS_READ}>
                          <ReportDetailPage />
                        </RequirePermission>
                      }
                    />

                    {/* AI Voice & Legal Documentation */}
                    <Route
                      path="/voice"
                      element={
                        <RequirePermission
                          anyOf={[PERMISSIONS.PROPOSALS_READ, PERMISSIONS.PROPERTIES_READ]}
                        >
                          <VoiceWorkspacePage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/voice/:id"
                      element={
                        <RequirePermission
                          anyOf={[PERMISSIONS.PROPOSALS_READ, PERMISSIONS.PROPERTIES_READ]}
                        >
                          <VoiceWorkspacePage />
                        </RequirePermission>
                      }
                    />

                    {/* Administration */}
                    <Route
                      path="/master-data"
                      element={
                        <RequirePermission permission={PERMISSIONS.MASTERS_READ}>
                          <MasterDataPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/users"
                      element={
                        <RequirePermission permission={PERMISSIONS.USERS_READ}>
                          <UsersListPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/users/new"
                      element={
                        <RequirePermission permission={PERMISSIONS.USERS_CREATE}>
                          <UserFormPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/users/:id"
                      element={
                        <RequirePermission permission={PERMISSIONS.USERS_READ}>
                          <UserDetailPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/users/:id/edit"
                      element={
                        <RequirePermission permission={PERMISSIONS.USERS_UPDATE}>
                          <UserFormPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/audit-logs"
                      element={
                        <RequirePermission permission={PERMISSIONS.AUDIT_READ}>
                          <AuditLogsPage />
                        </RequirePermission>
                      }
                    />
                    <Route
                      path="/archived"
                      element={
                        <RequirePermission
                          anyOf={[PERMISSIONS.PROPOSALS_RESTORE, PERMISSIONS.PROPERTIES_RESTORE]}
                        >
                          <ArchivedRecordsPage />
                        </RequirePermission>
                      }
                    />

                    {/* Settings & Help */}
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="/settings/profile" element={<SettingsPage />} />
                    <Route path="/settings/security" element={<SettingsPage />} />
                    <Route path="/settings/appearance" element={<SettingsPage />} />
                    <Route path="/settings/preferences" element={<SettingsPage />} />
                    <Route path="/help" element={<HelpPage />} />

                    <Route path="/403" element={<ForbiddenPage />} />
                    <Route path="/404" element={<NotFoundPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Route>
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
