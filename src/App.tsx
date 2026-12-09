/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AdminLoginPage } from './pages/auth/AdminLoginPage';
import { ForgotResetPasswordPage } from './pages/auth/ForgotResetPasswordPage';
import { InstitutionRegistrationPage } from './pages/auth/InstitutionRegistrationPage';
import { InstitutionSetupWizardPage } from './pages/auth/InstitutionSetupWizardPage';
import { LiveFleetDashboardPage } from './pages/dashboard/LiveFleetDashboardPage';
import { MainOverviewDashboardPage } from './pages/dashboard/MainOverviewDashboardPage';
import { VehicleDirectoryPage } from './pages/fleet/VehicleDirectoryPage';
import { VehicleDetailsPage } from './pages/fleet/VehicleDetailsPage';
import { DriverDirectoryPage } from './pages/drivers/DriverDirectoryPage';
import { DriverDetailsPage } from './pages/drivers/DriverDetailsPage';
import { RouteManagementPage } from './pages/routes/RouteManagementPage';
import { PassengerDirectoryPage } from './pages/passengers/PassengerDirectoryPage';
import { PassengerDetailsPage } from './pages/passengers/PassengerDetailsPage';
import { ScheduleDashboardPage } from './pages/operations/ScheduleDashboardPage';
import { TripManagementPage } from './pages/operations/TripManagementPage';
import { AttendanceManagementPage } from './pages/operations/AttendanceManagementPage';
import { NotificationsCentrePage } from './pages/support/NotificationsCentrePage';
import { ComplaintsIncidentsPage } from './pages/support/ComplaintsIncidentsPage';
import { ReportsAnalyticsPage } from './pages/admin/ReportsAnalyticsPage';
import { InstitutionSettingsPage } from './pages/admin/InstitutionSettingsPage';
import { SystemStatesPage } from './pages/admin/SystemStatesPage';

function RouteView() {
  const { route, token } = useApp();
  const path = route.split('?')[0] || '/login';

  // Public auth screens
  if (path === '/register') return <InstitutionRegistrationPage />;
  if (path === '/forgot-password') return <ForgotResetPasswordPage />;
  if (!token) return <AdminLoginPage />;

  if (path === '/login') return <MainOverviewDashboardPage />;
  if (path === '/setup') return <InstitutionSetupWizardPage />;
  if (path === '/overview') return <MainOverviewDashboardPage />;
  if (path === '/live-fleet') return <LiveFleetDashboardPage />;

  if (path === '/vehicles') return <VehicleDirectoryPage />;
  if (path.startsWith('/vehicles/')) {
    const vehicleId = decodeURIComponent(path.slice('/vehicles/'.length));
    return <VehicleDetailsPage vehicleId={vehicleId} />;
  }

  if (path === '/drivers') return <DriverDirectoryPage />;
  if (path.startsWith('/drivers/')) {
    const driverId = decodeURIComponent(path.slice('/drivers/'.length));
    return <DriverDetailsPage driverId={driverId} />;
  }

  if (path === '/routes') return <RouteManagementPage />;

  if (path === '/passengers') return <PassengerDirectoryPage />;
  if (path.startsWith('/passengers/')) {
    const passengerId = decodeURIComponent(path.slice('/passengers/'.length));
    return <PassengerDetailsPage passengerId={passengerId} />;
  }

  if (path === '/schedules') return <ScheduleDashboardPage />;
  if (path === '/trips') return <TripManagementPage />;
  if (path === '/attendance') return <AttendanceManagementPage />;
  if (path === '/notifications') return <NotificationsCentrePage />;
  if (path === '/complaints') return <ComplaintsIncidentsPage />;
  if (path === '/reports') return <ReportsAnalyticsPage />;
  if (path === '/settings') return <InstitutionSettingsPage />;
  if (path === '/system-states') return <SystemStatesPage />;

  return <MainOverviewDashboardPage />;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-warm-ivory text-graphite font-body flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2 text-coral-text">
              <span className="material-symbols-outlined">error</span>
              <h1 className="font-headline text-headline-sm text-graphite">Something went wrong</h1>
            </div>
            <p className="font-body text-body-sm text-sage-text">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="self-start px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm cursor-pointer"
            >
              Recover View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppProvider>
      <AppErrorBoundary>
        <RouteView />
      </AppErrorBoundary>
    </AppProvider>
  );
}
