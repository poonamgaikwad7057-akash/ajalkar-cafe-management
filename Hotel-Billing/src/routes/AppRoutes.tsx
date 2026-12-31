import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { MainLayout } from '../layouts/MainLayout';
import { AuthLayout } from '../layouts/AuthLayout';
import { LoginPage } from '../auth/LoginPage';
import { SignupPage } from '../auth/SignupPage';
import { GetStartedPage } from '../onboarding/GetStartedPage';
import { IndustryGuard, SharedModuleGuard } from './IndustryGuard';
import { OwnerGuard, isOwnerUser, isSingleUserUser } from './OwnerGuard';
import { useAuth } from '../context/AuthContext';
import { SuperAdminGuard } from './SuperAdminGuard';
import { SuperAdminLayout } from '../layouts/SuperAdminLayout';
import { SuperAdminLoginPage } from '../pages/superadmin/auth/SuperAdminLoginPage';
import { BusinessesPage } from '../pages/superadmin/businesses/BusinessesPage';
import { BusinessDetailPage } from '../pages/superadmin/businesses/BusinessDetailPage';
import { SubscriptionPlansPage } from '../pages/superadmin/subscriptions/SubscriptionPlansPage';
import { SubscriptionsPage } from '../pages/superadmin/subscriptions/SubscriptionsPage';
import { FreeTrialManagementPage } from '../pages/superadmin/subscriptions/FreeTrialManagementPage';
import { PaymentsPage } from '../pages/superadmin/payments/PaymentsPage';
import { UsersRolesPage } from '../pages/superadmin/users/UsersRolesPage';
import { DashboardPage } from '../pages/superadmin/dashboard/DashboardPage';
import { BranchSalesPage } from '../pages/superadmin/analytics/BranchSalesPage';
import { ReportsAnalyticsPage } from '../pages/superadmin/analytics/ReportsAnalyticsPage';
import { NotificationsPage } from '../pages/superadmin/operations/NotificationsPage';
import { SystemBackupPage } from '../pages/superadmin/operations/SystemBackupPage';
import { SupportPage } from '../pages/superadmin/operations/SupportPage';
import { PlatformSettingsPage } from '../pages/superadmin/operations/PlatformSettingsPage';

// Owner Suite (Cafe Multi-Branch Admin)
import { OwnerDashboard } from '../owner/OwnerDashboard';
import { BranchManagementModule } from '../owner/BranchManagementModule';
import { BranchSalesModule } from '../owner/BranchSalesModule';
import { ProfitAnalysisModule } from '../owner/ProfitAnalysisModule';
import { BillingPerformanceModule } from '../owner/BillingPerformanceModule';
import { OwnerReportsModule } from '../owner/OwnerReportsModule';
import { OwnerSettingsModule } from '../owner/OwnerSettingsModule';
import { OwnerLayout } from '../owner/OwnerLayout';

// Cafe Module (Primary Product)
import { CafeDashboard } from '../cafe/CafeDashboard';
import { TableLayout } from '../cafe/TableLayout';
import { LivePOS } from '../cafe/LivePOS';
import { CafeMenuManagement } from '../cafe/CafeMenuManagement';
import KitchenKOT from '../cafe/KitchenKOT';
import { Payments as CafePayments } from '../cafe/Payments';
import CafeSettings from '../cafe/CafeSettings';
import CafeReports from '../cafe/CafeReports';
import CafeSupport from '../cafe/CafeSupport';
import { CustomerQrOrderPage } from '../cafe/CustomerQrOrderPage';
import { CafeGstReportsSection } from '../cafe/CafeGstReportsSection';

// Shared Business Hub Modules
import { BillingModule } from '../billing/BillingModule';
import { InventoryModule } from '../inventory/InventoryModule';
import { SupplierModule } from '../suppliers/SupplierModule';
import Expense from '../hotel/Expense';
import { PaymentModule } from '../payments/PaymentModule';
import { ReportsModule } from '../reports/ReportsModule';
import { PricingPlansModule } from '../plans/PricingPlansModule';
import { PurchaseDashboard } from '../purchase/PurchaseDashboard';
import { getTabItem } from '../utils/tabSession';
import { LegalDocumentPage, AccountDeletionPage } from '../legal/LegalPages';

// Dynamic Root Redirector
const DynamicRootRedirect: React.FC = () => {
  const token = getTabItem('ajalkar_token');
  const savedIndustry = (localStorage.getItem('ajalkar_industry') || 'CAFE').toUpperCase();
  const rawUser = getTabItem('ajalkar_user');
  let user: any = null;
  try {
    user = rawUser ? JSON.parse(rawUser) : null;
  } catch {}

  const rawBusiness = getTabItem('ajalkar_business');
  let business: any = null;
  try {
    business = rawBusiness ? JSON.parse(rawBusiness) : null;
  } catch {}

  const storedUserRole = localStorage.getItem('ajalkar_user_role');
  const storedBizType = localStorage.getItem('ajalkar_business_type');
  const isOwner = isOwnerUser(user);
  const isMultiAdmin =
    isOwner &&
    (user?.userRole === 'ADMIN_OWNER' || storedUserRole === 'ADMIN_OWNER' || business?.businessType === 'MULTIPLE' || storedBizType === 'MULTIPLE');

  if (token) {
    if (isMultiAdmin) {
      return <Navigate to="/owner/dashboard" replace />;
    }
    return <Navigate to="/cafe/dashboard" replace />;
  }

  return <Navigate to="/login?industry=cafe" replace />;
};

// Restricts /cafe/plans & /cafe/subscription strictly to Single Users.
// Multi-branch Admins are redirected to /owner/subscription; Sub-branches are redirected to /cafe/dashboard.
const CafeSubscriptionGate: React.FC = () => {
  const { user } = useAuth();
  if (isSingleUserUser(user)) {
    return <PricingPlansModule />;
  }
  if (isOwnerUser(user)) {
    return <Navigate to="/owner/subscription" replace />;
  }
  return <Navigate to="/cafe/dashboard" replace />;
};

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Super Admin Routes */}
      <Route path="/superadmin/login" element={<SuperAdminLoginPage />} />
      <Route
        path="/superadmin"
        element={
          <SuperAdminGuard>
            <SuperAdminLayout />
          </SuperAdminGuard>
        }
      >
        <Route index element={<Navigate to="/superadmin/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="businesses" element={<BusinessesPage />} />
        <Route path="businesses/:id" element={<BusinessDetailPage />} />
        <Route path="subscription-payment" element={<Navigate to="/superadmin/subscriptions" replace />} />
        <Route path="subscriptions" element={<SubscriptionsPage />} />
        <Route path="plans" element={<SubscriptionPlansPage />} />
        <Route path="trials" element={<FreeTrialManagementPage />} />
        <Route path="payments" element={<PaymentsPage />} />
        <Route path="profit-analysis" element={<Navigate to="/superadmin/reports" replace />} />
        <Route path="users" element={<UsersRolesPage />} />
        <Route path="branch-sales" element={<BranchSalesPage />} />
        <Route path="reports" element={<ReportsAnalyticsPage />} />
        <Route path="support" element={<SupportPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="backup" element={<SystemBackupPage />} />
        <Route path="settings" element={<PlatformSettingsPage />} />
      </Route>

      {/* Cafe Login Aliases (Hotel/Mess redirect cleanly to Cafe) */}
      <Route path="/cafe/login" element={<Navigate to="/login?industry=cafe" replace />} />
      <Route path="/hotel/login" element={<Navigate to="/login?industry=cafe" replace />} />
      <Route path="/mess/login" element={<Navigate to="/login?industry=cafe" replace />} />

      {/* Public Legal, Compliance & Account Deletion Routes (Accessible Without Login) */}
      <Route path="/privacy-policy" element={<LegalDocumentPage docKey="privacy-policy" />} />
      <Route path="/terms-and-conditions" element={<LegalDocumentPage docKey="terms-and-conditions" />} />
      <Route path="/subscription-policy" element={<LegalDocumentPage docKey="subscription-policy" />} />
      <Route path="/refund-policy" element={<LegalDocumentPage docKey="refund-policy" />} />
      <Route path="/cancellation-policy" element={<LegalDocumentPage docKey="cancellation-policy" />} />
      <Route path="/account-deletion" element={<AccountDeletionPage />} />

      {/* Auth Routes */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
      </Route>

      {/* Authenticated Onboarding & Industry Selection Routes */}
      <Route path="/get-started" element={<GetStartedPage />} />
      <Route path="/welcome" element={<GetStartedPage />} />
      <Route path="/choose-industry" element={<GetStartedPage />} />
      <Route path="/select-industry" element={<GetStartedPage />} />
      <Route path="/business-setup" element={<GetStartedPage />} />
      <Route path="/plan-selection" element={<GetStartedPage />} />
      <Route path="/confirmation" element={<GetStartedPage />} />

      {/* ================= HOTEL OWNER / ADMIN SUITE (Image 2 Dark Executive Layout) ================= */}
      <Route
        element={
          <OwnerGuard>
            <OwnerLayout />
          </OwnerGuard>
        }
      >
        <Route path="/owner" element={<OwnerDashboard />} />
        <Route path="/owner/dashboard" element={<OwnerDashboard />} />
        <Route path="/owner/overview" element={<OwnerDashboard />} />
        <Route path="/owner/branches" element={<BranchManagementModule />} />
        <Route path="/owner/profit-analysis" element={<ProfitAnalysisModule />} />
        <Route path="/owner/reports" element={<OwnerReportsModule />} />
        <Route path="/owner/billing-performance" element={<BillingPerformanceModule />} />
        <Route path="/owner/plans" element={<PricingPlansModule />} />
        <Route path="/owner/subscription" element={<PricingPlansModule />} />
        <Route path="/owner/settings" element={<OwnerSettingsModule />} />
      </Route>

      {/* Application Operational Protected Layout */}
      <Route element={<MainLayout />}>

        {/* ================= CAFE MODULE ================= */}
        <Route
          path="/cafe/dashboard"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <CafeDashboard />
            </IndustryGuard>
          }
        />
        <Route
          path="/cafe/tables"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <TableLayout />
            </IndustryGuard>
          }
        />
        <Route
          path="/cafe/pos"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <LivePOS />
            </IndustryGuard>
          }
        />
        <Route
          path="/cafe/menu"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <CafeMenuManagement />
            </IndustryGuard>
          }
        />
        <Route
          path="/cafe/kitchen"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <KitchenKOT />
            </IndustryGuard>
          }
        />
        <Route
          path="/cafe/payments"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <CafePayments />
            </IndustryGuard>
          }
        />
        <Route
          path="/cafe/reports"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <CafeReports />
            </IndustryGuard>
          }
        />
        <Route
          path="/cafe/support"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <CafeSupport />
            </IndustryGuard>
          }
        />
        <Route
          path="/cafe/settings"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <CafeSettings />
            </IndustryGuard>
          }
        />
        <Route
          path="/cafe/plans"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <CafeSubscriptionGate />
            </IndustryGuard>
          }
        />
        <Route
          path="/cafe/subscription"
          element={
            <IndustryGuard requiredIndustry="CAFE">
              <CafeSubscriptionGate />
            </IndustryGuard>
          }
        />

        {/* ================= SHARED CORE MODULES (Used in Strict 10 Scope) ================= */}
        {/* 3. Billing / Invoices */}
        <Route
          path="/billing"
          element={
            <SharedModuleGuard>
              <BillingModule />
            </SharedModuleGuard>
          }
        />
        {/* 5. Payments */}
        <Route
          path="/payments"
          element={
            <SharedModuleGuard>
              <PaymentModule />
            </SharedModuleGuard>
          }
        />
        {/* 6. Purchase Management */}
        <Route
          path="/purchase"
          element={
            <SharedModuleGuard>
              <PurchaseDashboard />
            </SharedModuleGuard>
          }
        />
        {/* 8. Settings */}
        <Route
          path="/settings"
          element={
            <SharedModuleGuard>
              <CafeSettings />
            </SharedModuleGuard>
          }
        />
        {/* 9. Hotel Reports */}
        <Route
          path="/reports"
          element={
            <SharedModuleGuard>
              <ReportsModule />
            </SharedModuleGuard>
          }
        />

        {/* Legacy Shared Modules preserved without deletion */}
        <Route
          path="/inventory"
          element={
            <SharedModuleGuard>
              <InventoryModule />
            </SharedModuleGuard>
          }
        />
        <Route
          path="/suppliers"
          element={
            <SharedModuleGuard>
              <SupplierModule />
            </SharedModuleGuard>
          }
        />
        <Route
          path="/expenses"
          element={
            <SharedModuleGuard>
              <Expense />
            </SharedModuleGuard>
          }
        />
        <Route
          path="/plans"
          element={
            <SharedModuleGuard>
              <CafeSubscriptionGate />
            </SharedModuleGuard>
          }
        />

        {/* Fallbacks */}
        <Route path="/admin" element={<Navigate to="/owner/dashboard" replace />} />
        <Route path="/admin/dashboard" element={<Navigate to="/owner/dashboard" replace />} />
        <Route path="/admin/cafe" element={<Navigate to="/cafe/dashboard" replace />} />
        <Route path="/admin-panel" element={<Navigate to="/owner/dashboard" replace />} />
        <Route path="/hotel/plans" element={<Navigate to="/owner/subscription" replace />} />
        <Route path="/hotel" element={<Navigate to="/cafe/dashboard" replace />} />
        <Route path="/hotel/*" element={<Navigate to="/cafe/dashboard" replace />} />
        <Route path="/mess" element={<Navigate to="/cafe/dashboard" replace />} />
        <Route path="/mess/*" element={<Navigate to="/cafe/dashboard" replace />} />
        <Route path="/cafe" element={<Navigate to="/cafe/dashboard" replace />} />
      </Route>

      {/* Public Customer Table QR Ordering Route (No login or billing UI) */}
      <Route path="/qr-order" element={<CustomerQrOrderPage />} />
      <Route path="/order" element={<CustomerQrOrderPage />} />

      {/* Default landing page: Business Registration Setup (Get Started Step 1) */}
      <Route index element={<Navigate to="/get-started?step=1" replace />} />
      <Route path="/" element={<Navigate to="/get-started?step=1" replace />} />
      <Route path="*" element={<Navigate to="/get-started?step=1" replace />} />
    </Routes>
  );
};
