import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import Loading from './components/Loading';
import Login from './pages/Login';
import AuditorLogin from './pages/AuditorLogin';
import NotFound from './pages/NotFound';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Controls = lazy(() => import('./pages/Controls'));
const ControlDetail = lazy(() => import('./pages/ControlDetail'));
const Evidence = lazy(() => import('./pages/Evidence'));
const EvidenceDetail = lazy(() => import('./pages/EvidenceDetail'));
const Frameworks = lazy(() => import('./pages/Frameworks'));
const FrameworkDetail = lazy(() => import('./pages/FrameworkDetail'));
const Policies = lazy(() => import('./pages/Policies'));
const PolicyDetail = lazy(() => import('./pages/PolicyDetail'));
const Risks = lazy(() => import('./pages/Risks'));
const RiskDetail = lazy(() => import('./pages/RiskDetail'));
const RiskHeatmap = lazy(() => import('./pages/RiskHeatmap'));
const RiskDashboard = lazy(() => import('./pages/RiskDashboard'));
const RiskQueue = lazy(() => import('./pages/RiskQueue'));
const RiskScenarios = lazy(() => import('./pages/RiskScenarios'));
const RiskReports = lazy(() => import('./pages/RiskReports'));
const RiskConfiguration = lazy(() => import('./pages/RiskConfiguration'));
const AwarenessTraining = lazy(() => import('./pages/AwarenessTraining'));
const Assets = lazy(() => import('./pages/Assets'));
const Integrations = lazy(() => import('./pages/Integrations'));
const AuditLog = lazy(() => import('./pages/AuditLog'));
const Settings = lazy(() => import('./pages/Settings'));
const NotificationSettings = lazy(() => import('./pages/NotificationSettings'));
const UserManagement = lazy(() => import('./pages/UserManagement'));
const PermissionGroups = lazy(() => import('./pages/PermissionGroups'));
const Vendors = lazy(() => import('./pages/Vendors'));
const VendorDetail = lazy(() => import('./pages/VendorDetail'));
const Assessments = lazy(() => import('./pages/Assessments'));
const AssessmentDetail = lazy(() => import('./pages/AssessmentDetail'));
const Contracts = lazy(() => import('./pages/Contracts'));
const ContractDetail = lazy(() => import('./pages/ContractDetail'));
const Questionnaires = lazy(() => import('./pages/Questionnaires'));
const QuestionnaireDetail = lazy(() => import('./pages/QuestionnaireDetail'));
const KnowledgeBase = lazy(() => import('./pages/KnowledgeBase'));
const KnowledgeBaseDetail = lazy(() => import('./pages/KnowledgeBaseDetail'));
const TrustCenter = lazy(() => import('./pages/TrustCenter'));
const Audits = lazy(() => import('./pages/Audits'));
const AuditRequests = lazy(() => import('./pages/AuditRequests'));
const MyAuditRequests = lazy(() => import('./pages/MyAuditRequests'));
const AuditRequestNew = lazy(() => import('./pages/AuditRequestNew'));
const AuditRequestDetail = lazy(() => import('./pages/AuditRequestDetail'));
const AuditFindings = lazy(() => import('./pages/AuditFindings'));
const AuditDetail = lazy(() => import('./pages/AuditDetail'));
const AuditNew = lazy(() => import('./pages/AuditNew'));
const AuditAnalytics = lazy(() => import('./pages/AuditAnalytics'));
const AuditCalendar = lazy(() => import('./pages/AuditCalendar'));
const AuditTemplates = lazy(() => import('./pages/AuditTemplates'));
const AuditWorkpapers = lazy(() => import('./pages/AuditWorkpapers'));
const TestProcedures = lazy(() => import('./pages/TestProcedures'));
const AuditorPortal = lazy(() => import('./pages/AuditorPortal'));

// People / Training
const Employees = lazy(() => import('./pages/Employees'));
const EmployeeDetail = lazy(() => import('./pages/EmployeeDetail'));
const EmployeeComplianceDashboard = lazy(() => import('./pages/EmployeeComplianceDashboard'));
const SecurityTrainingDashboard = lazy(() => import('./pages/SecurityTrainingDashboard'));
const TrainingAdmin = lazy(() => import('./pages/TrainingAdmin'));

// Settings deep
const MCPSettings = lazy(() => import('./pages/MCPSettings'));
const TPRMConfiguration = lazy(() => import('./pages/TPRMConfiguration'));
const ConfigAsCode = lazy(() => import('./pages/ConfigAsCode'));
const DeveloperDocs = lazy(() => import('./pages/DeveloperDocs'));
const AccountSettings = lazy(() => import('./pages/AccountSettings'));
const WorkspaceList = lazy(() => import('./pages/WorkspaceList'));
const WorkspaceSettings = lazy(() => import('./pages/WorkspaceSettings'));

// One-offs
const AIRiskAssistant = lazy(() => import('./pages/AIRiskAssistant'));
const AnswerTemplates = lazy(() => import('./pages/AnswerTemplates'));
const MappingGaps = lazy(() => import('./pages/MappingGaps'));
const ReportBuilder = lazy(() => import('./pages/ReportBuilder'));
const ScheduledReportsPage = lazy(() => import('./pages/ScheduledReportsPage'));
const FrameworkLibrary = lazy(() => import('./pages/FrameworkLibrary'));
const HelpCenter = lazy(() => import('./pages/HelpCenter'));
const HelpArticle = lazy(() => import('./pages/HelpArticle'));
const CustomDashboards = lazy(() => import('./pages/CustomDashboards'));
const CustomDashboardDetail = lazy(() => import('./pages/CustomDashboardDetail'));
const DisabledModulePage = lazy(() => import('./pages/DisabledModulePage'));
const ComplianceCalendarPage = lazy(() => import('./pages/ComplianceCalendarPage'));
const AssetDetail = lazy(() => import('./pages/AssetDetail'));
const ControlNew = lazy(() => import('./pages/ControlNew'));
const VendorNew = lazy(() => import('./pages/VendorNew'));
const DesignSystem = lazy(() => import('./pages/DesignSystem'));

// BCDR module
const BCDRDashboard = lazy(() => import('./pages/BCDRDashboard'));
const BCDRPlans = lazy(() => import('./pages/BCDRPlans'));
const BCDRPlanDetail = lazy(() => import('./pages/BCDRPlanDetail'));
const BCDRIncidents = lazy(() => import('./pages/BCDRIncidents'));
const BCDRIncidentDetail = lazy(() => import('./pages/BCDRIncidentDetail'));
const DRTests = lazy(() => import('./pages/DRTests'));
const DRTestDetail = lazy(() => import('./pages/DRTestDetail'));
const Runbooks = lazy(() => import('./pages/Runbooks'));
const RunbookDetail = lazy(() => import('./pages/RunbookDetail'));
const BusinessProcesses = lazy(() => import('./pages/BusinessProcesses'));
const BusinessProcessDetail = lazy(() => import('./pages/BusinessProcessDetail'));
const RecoveryTeams = lazy(() => import('./pages/RecoveryTeams'));
const RecoveryTeamDetail = lazy(() => import('./pages/RecoveryTeamDetail'));
const CommunicationPlans = lazy(() => import('./pages/CommunicationPlans'));
const CommunicationPlanDetail = lazy(() => import('./pages/CommunicationPlanDetail'));
const ExerciseTemplates = lazy(() => import('./pages/ExerciseTemplates'));
const BCDRRecordForm = lazy(() => import('./pages/BCDRRecordForm'));
const BCDRAuxiliaryForm = lazy(() => import('./pages/BCDRAuxiliaryForm'));

function PageOutlet() {
  return (
    <Suspense
      fallback={
        <p
          role="status"
          className="py-8 text-center text-sm text-surface-600 dark:text-surface-200"
        >
          Loading page…
        </p>
      }
    >
      <Outlet />
    </Suspense>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // Check if this is an OAuth callback (has code or error in URL)
  const searchParams = new URLSearchParams(location.search);
  const hasAuthCallback =
    searchParams.has('code') || searchParams.has('error') || searchParams.has('session_state');

  if (isLoading || hasAuthCallback) {
    // Still processing auth - show loading
    return <Loading />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

// Root redirect component that waits for auth
function RootRedirect() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // Check for OAuth callback params
  const searchParams = new URLSearchParams(location.search);
  const hasAuthCallback = searchParams.has('code') || searchParams.has('session_state');

  if (isLoading || hasAuthCallback) {
    return <Loading />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/auditor-login" element={<AuditorLogin />} />
      <Route path="/" element={<RootRedirect />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route element={<PageOutlet />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="controls" element={<Controls />} />
          <Route path="controls/new" element={<ControlNew />} />
          <Route path="controls/:id" element={<ControlDetail />} />
          <Route path="evidence" element={<Evidence />} />
          <Route path="evidence/:id" element={<EvidenceDetail />} />
          <Route path="frameworks" element={<Frameworks />} />
          <Route path="frameworks/:id" element={<FrameworkDetail />} />
          <Route path="policies" element={<Policies />} />
          <Route path="policies/:id" element={<PolicyDetail />} />
          <Route path="risks" element={<Risks />} />
          <Route path="risks/:id" element={<RiskDetail />} />
          <Route path="risk-dashboard" element={<RiskDashboard />} />
          <Route path="risk-queue" element={<RiskQueue />} />
          <Route path="risk-heatmap" element={<RiskHeatmap />} />
          <Route path="risk-scenarios" element={<RiskScenarios />} />
          <Route path="risk-reports" element={<RiskReports />} />
          <Route path="vendors" element={<Vendors />} />
          <Route path="vendors/new" element={<VendorNew />} />
          <Route path="vendors/:id" element={<VendorDetail />} />
          <Route path="assessments" element={<Assessments />} />
          <Route path="assessments/:id" element={<AssessmentDetail />} />
          <Route path="contracts" element={<Contracts />} />
          <Route path="contracts/:id" element={<ContractDetail />} />
          <Route path="questionnaires" element={<Questionnaires />} />
          <Route path="questionnaires/:id" element={<QuestionnaireDetail />} />
          <Route path="knowledge-base" element={<KnowledgeBase />} />
          <Route path="knowledge-base/:id" element={<KnowledgeBaseDetail />} />
          <Route path="trust-center" element={<TrustCenter />} />
          <Route path="audits" element={<Audits />} />
          <Route path="audits/new" element={<AuditNew />} />
          <Route path="audits/:id" element={<AuditDetail />} />
          {import.meta.env.VITE_GRC_EMPLOYEE_READS_ENABLED === 'true' && (
            <Route path="my/audit-requests/:id?" element={<MyAuditRequests />} />
          )}
          <Route path="audit-requests" element={<AuditRequests />} />
          <Route path="audit-requests/new" element={<AuditRequestNew />} />
          <Route path="audit-requests/:id" element={<AuditRequestDetail />} />
          <Route path="audit-findings" element={<AuditFindings />} />
          <Route path="audit-templates" element={<AuditTemplates />} />
          <Route path="audit-workpapers" element={<AuditWorkpapers />} />
          <Route path="audit-analytics" element={<AuditAnalytics />} />
          <Route path="audit-calendar" element={<AuditCalendar />} />
          <Route path="test-procedures" element={<TestProcedures />} />
          <Route path="auditor-portal" element={<AuditorPortal />} />
          <Route path="assets" element={<Assets />} />
          <Route path="assets/:id" element={<AssetDetail />} />
          <Route path="integrations" element={<Integrations />} />
          <Route path="audit" element={<AuditLog />} />
          <Route path="settings" element={<Settings />} />
          <Route path="settings/notifications" element={<NotificationSettings />} />
          <Route path="settings/risk" element={<RiskConfiguration />} />
          <Route path="tools/awareness" element={<AwarenessTraining />} />
          <Route path="users" element={<UserManagement />} />
          <Route path="permissions" element={<PermissionGroups />} />
          <Route path="design-system" element={<DesignSystem />} />

          {/* BCDR */}
          <Route path="bcdr" element={<BCDRDashboard />} />
          <Route path="bcdr/plans" element={<BCDRPlans />} />
          <Route path="bcdr/plans/new" element={<BCDRRecordForm kind="plans" />} />
          <Route path="bcdr/plans/:id" element={<BCDRPlanDetail />} />
          <Route path="bcdr/incidents" element={<BCDRIncidents />} />
          <Route path="bcdr/incidents/new" element={<BCDRAuxiliaryForm kind="incidents" />} />
          <Route path="bcdr/incidents/:id" element={<BCDRIncidentDetail />} />
          <Route path="bcdr/tests" element={<DRTests />} />
          <Route path="bcdr/tests/new" element={<BCDRRecordForm kind="tests" />} />
          <Route path="bcdr/tests/:id/edit" element={<BCDRRecordForm kind="tests" edit />} />
          <Route path="bcdr/tests/:id" element={<DRTestDetail />} />
          <Route path="bcdr/runbooks" element={<Runbooks />} />
          <Route path="bcdr/runbooks/new" element={<BCDRRecordForm kind="runbooks" />} />
          <Route path="bcdr/runbooks/:id/edit" element={<BCDRRecordForm kind="runbooks" edit />} />
          <Route path="bcdr/runbooks/:id" element={<RunbookDetail />} />
          <Route path="bcdr/processes" element={<BusinessProcesses />} />
          <Route path="bcdr/processes/new" element={<BCDRRecordForm kind="processes" />} />
          <Route
            path="bcdr/processes/:id/edit"
            element={<BCDRRecordForm kind="processes" edit />}
          />
          <Route path="bcdr/processes/:id" element={<BusinessProcessDetail />} />
          <Route path="bcdr/recovery-teams" element={<RecoveryTeams />} />
          <Route
            path="bcdr/recovery-teams/new"
            element={<BCDRAuxiliaryForm kind="recovery-teams" />}
          />
          <Route
            path="bcdr/recovery-teams/:id/edit"
            element={<BCDRAuxiliaryForm kind="recovery-teams" edit />}
          />
          <Route path="bcdr/recovery-teams/:id" element={<RecoveryTeamDetail />} />
          <Route path="bcdr/communication" element={<CommunicationPlans />} />
          <Route
            path="bcdr/communication/new"
            element={<BCDRAuxiliaryForm kind="communication" />}
          />
          <Route
            path="bcdr/communication/:id/edit"
            element={<BCDRAuxiliaryForm kind="communication" edit />}
          />
          <Route path="bcdr/communication/:id" element={<CommunicationPlanDetail />} />
          <Route path="bcdr/exercise-templates" element={<ExerciseTemplates />} />
          <Route
            path="bcdr/exercise-templates/new"
            element={<BCDRAuxiliaryForm kind="exercise-templates" />}
          />
          <Route
            path="bcdr/exercise-templates/:id/edit"
            element={<BCDRAuxiliaryForm kind="exercise-templates" edit />}
          />

          {/* People / Training */}
          <Route path="people" element={<Employees />} />
          <Route path="people/training" element={<SecurityTrainingDashboard />} />
          <Route path="people/:id" element={<EmployeeDetail />} />
          <Route path="settings/employee-compliance" element={<EmployeeComplianceDashboard />} />
          <Route path="settings/training" element={<TrainingAdmin />} />

          {/* Settings deep */}
          <Route path="settings/mcp" element={<MCPSettings />} />
          <Route path="settings/tprm" element={<TPRMConfiguration />} />
          <Route path="settings/trust" element={<TrustCenter />} />
          <Route path="settings/config-as-code" element={<ConfigAsCode />} />
          <Route path="settings/workspaces" element={<WorkspaceList />} />
          <Route path="settings/workspaces/:id" element={<WorkspaceSettings />} />
          <Route path="account" element={<AccountSettings />} />
          <Route path="docs" element={<DeveloperDocs />} />

          {/* One-offs */}
          <Route path="dashboards" element={<CustomDashboards />} />
          <Route path="dashboards/:id" element={<CustomDashboardDetail />} />
          <Route path="calendar" element={<ComplianceCalendarPage />} />
          <Route path="framework-library" element={<FrameworkLibrary />} />
          <Route path="reports/mapping-gaps" element={<MappingGaps />} />
          <Route path="reports/builder" element={<ReportBuilder />} />
          <Route path="scheduled-reports" element={<ScheduledReportsPage />} />
          <Route path="tools/ai-risk-assistant" element={<AIRiskAssistant />} />
          <Route path="answer-templates" element={<AnswerTemplates />} />
          <Route path="trust-center/settings" element={<TrustCenter />} />
          <Route path="help" element={<HelpCenter />} />
          <Route path="help/:category/:article" element={<HelpArticle />} />
          <Route path="module-disabled" element={<DisabledModulePage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}
