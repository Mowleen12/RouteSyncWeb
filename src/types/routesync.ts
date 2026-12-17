export type UserRole =
  | 'super_admin'
  | 'institution_admin'
  | 'transport_admin'
  | 'operations_staff'
  | 'driver'
  | 'passenger';

export type AccountStatus = 'Active' | 'Invited' | 'Suspended';

export interface AppUser {
  id: string;
  tenantId?: string;
  name: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  campusScope: string;
  phone: string;
  externalId: string;
  lastActiveAt: string;
  createdAt: string;
  supabaseAuthId?: string;
}

export interface InstitutionConfig {
  id: string;
  tenantId?: string;
  name: string;
  type: 'University' | 'College' | 'School' | 'Corporate Office';
  email: string;
  phone: string;
  address: string;
  campusCount: number;
  morningWindow: string;
  eveningWindow: string;
  attendanceCutoff: string;
  gpsPollingInterval: string;
  setupCompleted: boolean;
  planName: string;
  vehicleLimit: number;
  passengerLimit: number;
  renewalDate: string;
  syncRevision?: number;
}

export interface Campus {
  id: string;
  tenantId?: string;
  name: string;
  subtitle: string;
  vehicleCount: number;
  isPrimary: boolean;
}

export type VehicleStatus = 'On Route' | 'Delayed' | 'Idle' | 'Maintenance' | 'Offline';

export interface Vehicle {
  id: string;
  tenantId?: string;
  registration: string;
  model: string;
  type: 'AC Bus' | 'Standard Bus' | 'Shuttle';
  capacity: number;
  fuelType: 'CNG' | 'Diesel' | 'Electric';
  gpsDeviceId: string;
  driverId: string | null;
  driverName: string;
  driverPhone?: string;
  routeId: string | null;
  routeName: string;
  campusId: string;
  campusName: string;
  availability: 'In Trip' | 'Available' | 'Unavailable' | 'GPS Check';
  status: VehicleStatus;
  insuranceExpiry: string;
  fitnessExpiry: string;
  pucExpiry: string;
  nextServiceDue: string;
  currentLocation: string;
  tripTiming: string;
  gpsStatusText: string;
  onboardCount: number;
  etaLabel: string;
  mapX: number;
  mapY: number;
  lat?: number;
  lng?: number;
}

export interface MaintenanceRecord {
  id: string;
  tenantId?: string;
  vehicleId: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  status: 'Scheduled' | 'Completed';
}

export type DriverStatus = 'On Route' | 'Delayed' | 'Standby' | 'On Leave';

export interface Driver {
  id: string;
  tenantId?: string;
  name: string;
  employeeId: string;
  phone: string;
  email: string;
  avatar: string;
  vehicleId: string | null;
  vehicleReg: string;
  routeId: string | null;
  routeName: string;
  availability: string;
  status: DriverStatus;
  licenceNumber: string;
  badgeClass: string;
  licenceExpiry: string;
  emergencyContact: string;
  campusName: string;
  address: string;
  incidents30d: number;
}

export interface RouteStop {
  id: string;
  tenantId?: string;
  routeId: string;
  name: string;
  coordinates: string;
  designation: 'Pickup' | 'Drop-off';
  estArrival: string;
  passengerCount: number;
  orderIndex: number;
  mapX: number;
  mapY: number;
  lat?: number;
  lng?: number;
}

export interface TransitRoute {
  id: string;
  tenantId?: string;
  code: string;
  name: string;
  campusId: string;
  vehicleReg: string;
  driverName: string;
  passengerCount: number;
  stopCount: number;
  distanceKm: number;
  durationMin: number;
  status: 'Active' | 'Draft' | 'Paused';
  capacityUsagePct: number;
  onTimePct: number;
}

export interface Passenger {
  id: string;
  tenantId?: string;
  name: string;
  institutionId: string;
  role: 'Student' | 'Faculty' | 'Employee';
  department: string;
  phone: string;
  email: string;
  routeId: string;
  routeName: string;
  pickupStop: string;
  vehicleReg: string;
  campusId: string;
  status: 'Active' | 'Inactive';
  selfReportedStatus: 'Present' | 'Absent' | 'Pending';
  selfReportedTime: string;
  driverVerifiedStatus: 'Boarded' | 'Not Boarded';
  driverVerifiedTime: string;
}

export interface ScheduleItem {
  id: string;
  tenantId?: string;
  routeId: string;
  routeName: string;
  shift: 'Morning Pickup' | 'Evening Drop-off';
  departureTime: string;
  estArrival: string;
  vehicleReg: string;
  driverName: string;
  operatingDays: string;
  status: 'Active' | 'Paused';
}

export interface TripRecord {
  id: string;
  tenantId?: string;
  tripCode: string;
  routeId: string;
  routeName: string;
  vehicleReg: string;
  driverName: string;
  dateLabel: string;
  timingLabel: string;
  distanceKm: number;
  boardedCount: number;
  capacity: number;
  status: 'On Route' | 'Delayed' | 'Completed' | 'Cancelled';
  progressPct: number;
}

export interface NotificationItem {
  id: string;
  tenantId?: string;
  title: string;
  audience: string;
  message: string;
  deliveredText: string;
  sentAt: string;
}

export interface SupportTicket {
  id: string;
  tenantId?: string;
  ticketCode: string;
  title: string;
  passengerName: string;
  driverName: string;
  routeName: string;
  status: 'Under Review' | 'Resolved';
}

export interface ComplaintItem {
  id: string;
  tenantId?: string;
  ticketCode: string;
  priority: 'High Priority' | 'Medium Priority' | 'GPS Failure';
  category: string;
  summary: string;
  meta: string;
  assignedStaff: string;
  resolutionNotes: string;
  status: 'Open' | 'In Progress' | 'Resolved';
  isIncident: boolean;
}

export interface ActivityLog {
  id: string;
  tenantId?: string;
  icon: string;
  tone: 'lime' | 'neutral' | 'coral';
  title: string;
  subtitle: string;
  timeLabel: string;
}

export interface AuditLog {
  id: string;
  tenantId?: string;
  actor: string;
  action: string;
  target: string;
  source: string;
  timestamp: string;
}

export interface SupabaseStatus {
  connected: boolean;
  mode: 'supabase' | 'local-store';
  urlHost: string | null;
  tablesReady: boolean;
  realtimeActive: boolean;
  lastSyncedAt: string;
}

export interface AnalyticsSnapshot {
  totalVehicles: number;
  activeVehicles: number;
  vehiclesOnRoute: number;
  availableVehicles: number;
  maintenanceVehicles: number;
  delayedVehicles: number;
  offlineVehicles: number;
  idleVehicles: number;
  totalDrivers: number;
  onDutyDrivers: number;
  registeredPassengers: number;
  activeTrips: number;
  delayedTrips: number;
  scheduledTripsToday: number;
  completedTripsToday: number;
  cancelledTripsToday: number;
  selfReportedPresent: number;
  selfReportedAbsent: number;
  selfReportedPending: number;
  driverVerifiedBoarded: number;
  driverVerifiedNotBoarded: number;
  monthlyTrips: number;
  tripCompletionRate: number;
  fleetUtilisationRate: number;
  avgBoardingRate: number;
  onTimeRate: number;
  totalUsersCount: number;
  activeUsersCount: number;
  openComplaintsCount: number;
  gpsSyncSecondsAgo: number;
  hourlyRidership: Array<{ hour: string; boarded: number; expected: number }>;
  roleBreakdown: Array<{ role: UserRole; label: string; count: number }>;
  updatedAt: string;
}

export interface WorkspacePayload {
  institution: InstitutionConfig;
  revision?: number;
  campuses: Campus[];
  vehicles: Vehicle[];
  maintenanceRecords: MaintenanceRecord[];
  drivers: Driver[];
  routes: TransitRoute[];
  stops: RouteStop[];
  passengers: Passenger[];
  schedules: ScheduleItem[];
  trips: TripRecord[];
  notifications: NotificationItem[];
  supportTickets: SupportTicket[];
  complaints: ComplaintItem[];
  users: AppUser[];
  activityLogs: ActivityLog[];
  auditLogs: AuditLog[];
  analytics: AnalyticsSnapshot;
  supabase: SupabaseStatus;
  olaMaps?: {
    configured: boolean;
    provider: 'olamaps' | 'corridor-fallback';
  };
}

export interface ChatMessage {
  id: string;
  tenantId?: string;
  routeId: string;
  senderEmail: string;
  senderName: string;
  text: string;
  sentAt: string;
}

export type MobileRole = 'student' | 'faculty' | 'driver';

export interface SyncResponse<T> {
  revision: number;
  changed: boolean;
  data?: T;
  profile?: T;
}

export interface MobileBoardingItem {
  id: string;
  tenantId?: string;
  name: string;
  studentId: string;
  pickupStop: string;
  selfReportedStatus: Passenger['selfReportedStatus'];
  driverVerifiedStatus: Passenger['driverVerifiedStatus'];
  phone: string;
}

export interface MobileMePayload {
  role: MobileRole;
  revision?: number;
  identity: {
    id: string;
  tenantId?: string;
    name: string;
    email: string;
    roleLabel: string;
  };
  institution: InstitutionConfig | null;
  campus: Campus | null;
  route: TransitRoute | null;
  stops: RouteStop[];
  schedules: ScheduleItem[];
  vehicle: Vehicle | null;
  driver: Driver | null;
  trip: TripRecord | null;
  notifications: NotificationItem[];
  attendance: {
    selfReportedStatus: Passenger['selfReportedStatus'];
    selfReportedTime: string;
    driverVerifiedStatus: Passenger['driverVerifiedStatus'];
    driverVerifiedTime: string;
  } | null;
  passengers: MobileBoardingItem[];
  messages: ChatMessage[];
}
