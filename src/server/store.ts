import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import type {
  ActivityLog,
  AnalyticsSnapshot,
  AppUser,
  AuditLog,
  Campus,
  ChatMessage,
  ComplaintItem,
  Driver,
  InstitutionConfig,
  MaintenanceRecord,
  MobileMePayload,
  MobileRole,
  NotificationItem,
  Passenger,
  RouteStop,
  ScheduleItem,
  SupabaseStatus,
  SupportTicket,
  TransitRoute,
  TripRecord,
  UserRole,
  Vehicle,
  WorkspacePayload,
} from '../types/routesync.ts';
import { getOlaMapsStatus } from './olamaps.ts';
import { getSupabaseAdmin, getSupabaseConfig } from './supabase.ts';

export const DEFAULT_INSTITUTION_ID = 'inst-sharda';

export interface AdminCredentialRecord {
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  salt: string;
}

interface StoreState {
  institution: InstitutionConfig;
  institutions: InstitutionConfig[];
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
  chatMessages: ChatMessage[];
  adminCredentials: Map<string, AdminCredentialRecord>;
  resetOtps: Map<string, { code: string; expiresAt: number }>;
  supabaseTablesReady: boolean;
  lastSyncedAt: string;
  gpsSyncSecondsAgo: number;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPasswordHash(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function createInitialState(): StoreState {
  const state: StoreState = {
    institutions: [],
    institution: {
      id: 'inst-sharda',
      name: 'Sharda University',
      type: 'University',
      email: 'transport@sharda.ac.in',
      phone: '+91 120 457 0000',
      address: 'Plot No. 32-34, Knowledge Park III, Greater Noida, Uttar Pradesh 201310',
      campusCount: 3,
      morningWindow: '06:30 AM – 09:30 AM',
      eveningWindow: '03:30 PM – 06:45 PM',
      attendanceCutoff: '30 minutes before trip start',
      gpsPollingInterval: 'Every 5 seconds',
      setupCompleted: true,
      planName: 'Enterprise Campus',
      vehicleLimit: 75,
      passengerLimit: 5000,
      renewalDate: '01 Apr 2027',
    },
    campuses: [
      {
        id: 'gn',
        name: 'Greater Noida Main',
        subtitle: 'Knowledge Park III · 28 Vehicles',
        vehicleCount: 28,
        isPrimary: true,
      },
      {
        id: 'noida',
        name: 'Sector 18 Hub',
        subtitle: 'Noida Transit Bay · 12 Vehicles',
        vehicleCount: 12,
        isPrimary: false,
      },
      {
        id: 'south',
        name: 'South Campus Annex',
        subtitle: 'Pari Chowk Loop · 8 Vehicles',
        vehicleCount: 8,
        isPrimary: false,
      },
    ],
    vehicles: [
      {
        id: 'veh-1',
        registration: 'DL 3C AB 1234',
        model: 'Tata Starbus Ultra',
        type: 'AC Bus',
        capacity: 42,
        fuelType: 'CNG',
        gpsDeviceId: 'RS-GPS-982104',
        driverId: 'drv-1',
        driverName: 'Rajesh Kumar',
        driverPhone: '+91 98110 44210',
        routeId: 'r1',
        routeName: 'Sector 18 – University Campus',
        campusId: 'gn',
        campusName: 'Greater Noida Main',
        availability: 'In Trip',
        status: 'On Route',
        insuranceExpiry: '2027-08-15',
        fitnessExpiry: '2027-03-20',
        pucExpiry: '2027-01-11',
        nextServiceDue: '08 Dec 2026',
        currentLocation: 'Near Botanical Garden',
        tripTiming: '07:45 AM · 32 min',
        gpsStatusText: 'Active · 4s ago',
        onboardCount: 38,
        etaLabel: 'ETA 08:28 AM',
        mapX: 380,
        mapY: 262,
        lat: 28.5450,
        lng: 77.3422,
      },
      {
        id: 'veh-2',
        registration: 'UP 16 BT 4092',
        model: 'Ashok Leyland Oyster',
        type: 'AC Bus',
        capacity: 40,
        fuelType: 'CNG',
        gpsDeviceId: 'RS-GPS-982118',
        driverId: 'drv-2',
        driverName: 'Mahesh Verma',
        driverPhone: '+91 98182 31904',
        routeId: 'r2',
        routeName: 'Noida City Centre – Campus',
        campusId: 'noida',
        campusName: 'Sector 18 Hub',
        availability: 'In Trip',
        status: 'Delayed',
        insuranceExpiry: '2027-09-10',
        fitnessExpiry: '2027-04-18',
        pucExpiry: '2027-02-05',
        nextServiceDue: '19 Dec 2026',
        currentLocation: 'DND Flyway Toll Plaza',
        tripTiming: '07:30 AM · 47 min (+12m)',
        gpsStatusText: 'Active · 6s ago',
        onboardCount: 34,
        etaLabel: '+12 min delay',
        mapX: 460,
        mapY: 290,
        lat: 28.5747,
        lng: 77.3560,
      },
      {
        id: 'veh-3',
        registration: 'DL 1P C 8821',
        model: 'Eicher Skyline Pro',
        type: 'Standard Bus',
        capacity: 40,
        fuelType: 'Diesel',
        gpsDeviceId: 'RS-GPS-982092',
        driverId: 'drv-3',
        driverName: 'Anil Chauhan',
        driverPhone: '+91 99104 77231',
        routeId: 'r3',
        routeName: 'Pari Chowk – North Gate',
        campusId: 'gn',
        campusName: 'Greater Noida Main',
        availability: 'GPS Check',
        status: 'Offline',
        insuranceExpiry: '2027-06-30',
        fitnessExpiry: '2027-02-28',
        pucExpiry: '2027-01-19',
        nextServiceDue: '22 Dec 2026',
        currentLocation: 'Last seen: Pari Chowk Sector 1',
        tripTiming: '07:40 AM · Signal lost',
        gpsStatusText: 'Offline · 18m ago',
        onboardCount: 29,
        etaLabel: 'Last ping 18m ago',
        mapX: 190,
        mapY: 155,
        lat: 28.4651,
        lng: 77.5105,
      },
      {
        id: 'veh-4',
        registration: 'UP 16 AT 1190',
        model: 'Force Traveller',
        type: 'Shuttle',
        capacity: 26,
        fuelType: 'CNG',
        gpsDeviceId: 'RS-GPS-982144',
        driverId: null,
        driverName: 'Unassigned',
        routeId: null,
        routeName: 'Main Transport Bay',
        campusId: 'gn',
        campusName: 'Greater Noida Main',
        availability: 'Available',
        status: 'Idle',
        insuranceExpiry: '2027-11-01',
        fitnessExpiry: '2027-07-12',
        pucExpiry: '2027-03-01',
        nextServiceDue: '14 Jan 2027',
        currentLocation: 'Main Transport Bay',
        tripTiming: 'Standby',
        gpsStatusText: 'Active · 3s ago',
        onboardCount: 0,
        etaLabel: 'Ready',
        mapX: 690,
        mapY: 148,
        lat: 28.4729,
        lng: 77.4844,
      },
      {
        id: 'veh-5',
        registration: 'DL 3C XY 9045',
        model: 'Tata Marcopolo',
        type: 'AC Bus',
        capacity: 45,
        fuelType: 'Electric',
        gpsDeviceId: 'RS-GPS-982160',
        driverId: null,
        driverName: 'Workshop',
        routeId: null,
        routeName: 'Depot Bay 2',
        campusId: 'noida',
        campusName: 'Sector 18 Hub',
        availability: 'Unavailable',
        status: 'Maintenance',
        insuranceExpiry: '2027-10-09',
        fitnessExpiry: '2027-05-24',
        pucExpiry: '2027-04-02',
        nextServiceDue: '06 Dec 2026',
        currentLocation: 'Depot Bay 2 · Scheduled Service',
        tripTiming: 'In Workshop',
        gpsStatusText: 'Depot Standby',
        onboardCount: 0,
        etaLabel: 'Due 06 Dec',
        mapX: 115,
        mapY: 365,
        lat: 28.5708,
        lng: 77.3261,
      },
    ],
    maintenanceRecords: [
      {
        id: 'mnt-1',
        vehicleId: 'veh-1',
        title: 'Quarterly CNG & Brake Service',
        subtitle: 'Scheduled · Sharda Fleet Workshop Bay 1',
        dateLabel: '08 Dec 2026',
        status: 'Scheduled',
      },
      {
        id: 'mnt-2',
        vehicleId: 'veh-1',
        title: 'Routine Oil & Filter Replacement',
        subtitle: 'Completed · Odometer 64,210 km',
        dateLabel: '12 Oct 2026',
        status: 'Completed',
      },
    ],
    drivers: [
      {
        id: 'drv-1',
        name: 'Rajesh Kumar',
        employeeId: 'RS-DRV-104',
        phone: '+91 98110 44210',
        email: 'rajesh.kumar@sharda.ac.in',
        avatar: '/src/assets/images/avatar_rajesh_kumar_1796543572432.jpg',
        vehicleId: 'veh-1',
        vehicleReg: 'DL 3C AB 1234',
        routeId: 'r1',
        routeName: 'Sector 18 – University Campus',
        availability: 'Morning & Evening',
        status: 'On Route',
        licenceNumber: 'DL-0420140098123',
        badgeClass: 'HMV Commercial',
        licenceExpiry: '14 Nov 2028',
        emergencyContact: '+91 98110 11209',
        campusName: 'Greater Noida Main',
        address: 'House 42, Sector 22, Noida, UP 201301',
        incidents30d: 0,
      },
      {
        id: 'drv-2',
        name: 'Mahesh Verma',
        employeeId: 'RS-DRV-118',
        phone: '+91 98182 31904',
        email: 'mahesh.verma@sharda.ac.in',
        avatar: '/src/assets/images/avatar_mahesh_verma_1796543572134.jpg',
        vehicleId: 'veh-2',
        vehicleReg: 'UP 16 BT 4092',
        routeId: 'r2',
        routeName: 'Noida City Centre – Campus',
        availability: 'Morning & Evening',
        status: 'Delayed',
        licenceNumber: 'UP-1620150042891',
        badgeClass: 'HMV Commercial',
        licenceExpiry: '22 Aug 2027',
        emergencyContact: '+91 98182 11900',
        campusName: 'Sector 18 Hub',
        address: 'Plot 19, Sector 37, Noida, UP 201303',
        incidents30d: 0,
      },
      {
        id: 'drv-3',
        name: 'Anil Chauhan',
        employeeId: 'RS-DRV-092',
        phone: '+91 99104 77231',
        email: 'anil.chauhan@sharda.ac.in',
        avatar: '/src/assets/images/avatar_anil_chauhan_1796543571903.jpg',
        vehicleId: 'veh-3',
        vehicleReg: 'DL 1P C 8821',
        routeId: 'r3',
        routeName: 'Pari Chowk – North Gate',
        availability: 'Available',
        status: 'Standby',
        licenceNumber: 'UP-1620120088142',
        badgeClass: 'HMV Commercial',
        licenceExpiry: '03 Mar 2028',
        emergencyContact: '+91 99104 88102',
        campusName: 'Greater Noida Main',
        address: 'B-12, Gamma II, Greater Noida, UP 201310',
        incidents30d: 1,
      },
    ],
    routes: [
      {
        id: 'r1',
        code: 'R-01',
        name: 'Sector 18 – University Campus',
        campusId: 'gn',
        vehicleReg: 'DL 3C AB 1234',
        driverName: 'Rajesh Kumar',
        passengerCount: 38,
        stopCount: 6,
        distanceKm: 24.8,
        durationMin: 43,
        status: 'Active',
        capacityUsagePct: 94,
        onTimePct: 98,
      },
      {
        id: 'r2',
        code: 'R-04',
        name: 'Noida City Centre – Campus',
        campusId: 'noida',
        vehicleReg: 'UP 16 BT 4092',
        driverName: 'Mahesh Verma',
        passengerCount: 34,
        stopCount: 8,
        distanceKm: 28.4,
        durationMin: 50,
        status: 'Active',
        capacityUsagePct: 85,
        onTimePct: 89,
      },
      {
        id: 'r3',
        code: 'R-07',
        name: 'Pari Chowk – North Gate',
        campusId: 'gn',
        vehicleReg: 'DL 1P C 8821',
        driverName: 'Anil Chauhan',
        passengerCount: 29,
        stopCount: 5,
        distanceKm: 14.2,
        durationMin: 28,
        status: 'Active',
        capacityUsagePct: 72,
        onTimePct: 95,
      },
    ],
    stops: [
      {
        id: 'stp-1',
        routeId: 'r1',
        name: 'Sector 18 Metro',
        coordinates: '28.5708° N, 77.3261° E',
        designation: 'Pickup',
        estArrival: '07:45 AM',
        passengerCount: 18,
        orderIndex: 1,
        mapX: 80,
        mapY: 350,
        lat: 28.5708,
        lng: 77.3261,
      },
      {
        id: 'stp-2',
        routeId: 'r1',
        name: 'Botanical Garden',
        coordinates: '28.5642° N, 77.3342° E',
        designation: 'Pickup',
        estArrival: '08:02 AM',
        passengerCount: 14,
        orderIndex: 2,
        mapX: 240,
        mapY: 280,
        lat: 28.5642,
        lng: 77.3342,
      },
      {
        id: 'stp-3',
        routeId: 'r1',
        name: 'Okhla Bird Sanctuary',
        coordinates: '28.5561° N, 77.3094° E',
        designation: 'Pickup',
        estArrival: '08:21 AM',
        passengerCount: 6,
        orderIndex: 3,
        mapX: 420,
        mapY: 190,
        lat: 28.5561,
        lng: 77.3094,
      },
      {
        id: 'stp-4',
        routeId: 'r1',
        name: 'Sharda University Main Gate',
        coordinates: '28.4727° N, 77.4820° E',
        designation: 'Drop-off',
        estArrival: '08:28 AM',
        passengerCount: 38,
        orderIndex: 4,
        mapX: 600,
        mapY: 100,
        lat: 28.4729,
        lng: 77.4844,
      },
    ],
    passengers: [
      {
        id: 'pas-1',
        name: 'Aarav Sharma',
        institutionId: 'SU-2024-8841',
        role: 'Student',
        department: 'B.Tech CSE (Sem 5)',
        phone: '+91 98712 30941',
        email: 'aarav.sharma@ug.sharda.ac.in',
        routeId: 'r1',
        routeName: 'Sector 18 – University Campus',
        pickupStop: 'Botanical Garden',
        vehicleReg: 'DL 3C AB 1234',
        campusId: 'gn',
        status: 'Active',
        selfReportedStatus: 'Present',
        selfReportedTime: '07:20 AM',
        driverVerifiedStatus: 'Boarded',
        driverVerifiedTime: '08:02 AM',
      },
      {
        id: 'pas-2',
        name: 'Dr. Priya Nair',
        institutionId: 'SU-FAC-219',
        role: 'Faculty',
        department: 'School of Law',
        phone: '+91 98103 65201',
        email: 'priya.nair@sharda.ac.in',
        routeId: 'r2',
        routeName: 'Noida City Centre – Campus',
        pickupStop: 'Sector 37 Crossing',
        vehicleReg: 'UP 16 BT 4092',
        campusId: 'noida',
        status: 'Active',
        selfReportedStatus: 'Present',
        selfReportedTime: '07:15 AM',
        driverVerifiedStatus: 'Boarded',
        driverVerifiedTime: '07:48 AM',
      },
      {
        id: 'pas-3',
        name: 'Rohan Verma',
        institutionId: 'SU-2024-9102',
        role: 'Student',
        department: 'BBA Finance',
        phone: '+91 98711 44019',
        email: 'rohan.verma@ug.sharda.ac.in',
        routeId: 'r1',
        routeName: 'Sector 18 – University Campus',
        pickupStop: 'Sector 18 Metro',
        vehicleReg: 'DL 3C AB 1234',
        campusId: 'gn',
        status: 'Active',
        selfReportedStatus: 'Present',
        selfReportedTime: '07:28 AM',
        driverVerifiedStatus: 'Not Boarded',
        driverVerifiedTime: '07:45 AM',
      },
      {
        id: 'pas-4',
        name: 'Kavita Deshmukh',
        institutionId: 'SU-EMP-084',
        role: 'Employee',
        department: 'Admissions Office',
        phone: '+91 99580 12045',
        email: 'kavita.d@sharda.ac.in',
        routeId: 'r3',
        routeName: 'Pari Chowk – North Gate',
        pickupStop: 'Pari Chowk Metro',
        vehicleReg: 'DL 1P C 8821',
        campusId: 'gn',
        status: 'Active',
        selfReportedStatus: 'Pending',
        selfReportedTime: '—',
        driverVerifiedStatus: 'Not Boarded',
        driverVerifiedTime: '—',
      },
    ],
    schedules: [
      {
        id: 'sch-1',
        routeId: 'r1',
        routeName: 'Sector 18 – University Campus',
        shift: 'Morning Pickup',
        departureTime: '07:45 AM',
        estArrival: '08:28 AM',
        vehicleReg: 'DL 3C AB 1234',
        driverName: 'Rajesh Kumar',
        operatingDays: 'Mon – Sat',
        status: 'Active',
      },
      {
        id: 'sch-2',
        routeId: 'r2',
        routeName: 'Noida City Centre – Campus',
        shift: 'Morning Pickup',
        departureTime: '07:30 AM',
        estArrival: '08:20 AM',
        vehicleReg: 'UP 16 BT 4092',
        driverName: 'Mahesh Verma',
        operatingDays: 'Mon – Sat',
        status: 'Active',
      },
      {
        id: 'sch-3',
        routeId: 'r1',
        routeName: 'Sector 18 – University Campus',
        shift: 'Evening Drop-off',
        departureTime: '04:15 PM',
        estArrival: '04:58 PM',
        vehicleReg: 'DL 3C AB 1234',
        driverName: 'Rajesh Kumar',
        operatingDays: 'Mon – Sat',
        status: 'Active',
      },
    ],
    trips: [
      {
        id: 'trp-1',
        tripCode: 'TRP-2026-841',
        routeId: 'r1',
        routeName: 'Sector 18 – University Campus',
        vehicleReg: 'DL 3C AB 1234',
        driverName: 'Rajesh Kumar',
        dateLabel: '05 Dec 2026 · 07:45 AM',
        timingLabel: '07:45 AM – Ongoing',
        distanceKm: 24.8,
        boardedCount: 38,
        capacity: 42,
        status: 'On Route',
        progressPct: 58,
      },
      {
        id: 'trp-2',
        tripCode: 'TRP-2026-839',
        routeId: 'r2',
        routeName: 'Noida City Centre – Campus',
        vehicleReg: 'UP 16 BT 4092',
        driverName: 'Mahesh Verma',
        dateLabel: '05 Dec 2026 · 07:30 AM',
        timingLabel: '07:30 AM – Ongoing',
        distanceKm: 28.4,
        boardedCount: 34,
        capacity: 40,
        status: 'Delayed',
        progressPct: 68,
      },
      {
        id: 'trp-3',
        tripCode: 'TRP-2026-819',
        routeId: 'r1',
        routeName: 'Sector 18 – University Campus',
        vehicleReg: 'DL 3C AB 1234',
        driverName: 'Rajesh Kumar',
        dateLabel: '04 Dec 2026 · 04:15 PM',
        timingLabel: '04:15 PM – 04:56 PM',
        distanceKm: 24.8,
        boardedCount: 36,
        capacity: 42,
        status: 'Completed',
        progressPct: 100,
      },
    ],
    notifications: [
      {
        id: 'not-1',
        title: 'Morning Shift Schedule Active',
        audience: 'All Passengers (2,140)',
        message: 'All 38 morning shuttle routes departed on schedule across Greater Noida and Sector 18.',
        deliveredText: 'Delivered · 94% Read',
        sentAt: '05 Dec 2026 · 07:35 AM',
      },
      {
        id: 'not-2',
        title: 'Route R-04 Delay Notice',
        audience: 'Specific Route: Noida City Centre – Campus',
        message: 'Vehicle UP 16 BT 4092 is delayed by 12 minutes due to DND Flyway congestion. Updated ETA at Botanical Garden: 08:27 AM.',
        deliveredText: 'Delivered · 88% Read',
        sentAt: '05 Dec 2026 · 08:10 AM',
      },
    ],
    supportTickets: [
      {
        id: 'sup-1',
        ticketCode: 'Ticket #SUP-402 · Missed Stop Escalation',
        title: 'Missed Stop Escalation',
        passengerName: 'Aarav Sharma',
        driverName: 'Rajesh Kumar',
        routeName: 'Sector 18 – Campus',
        status: 'Under Review',
      },
    ],
    complaints: [
      {
        id: 'cmp-1',
        ticketCode: 'CMP-2026-109',
        priority: 'High Priority',
        category: 'Late Arrival',
        summary: 'Route R-04 arrived 14 minutes past scheduled pickup at Sector 37',
        meta: 'Submitted by Dr. Priya Nair · Vehicle UP 16 BT 4092 · 05 Dec 2026',
        assignedStaff: 'Vikram Mehta (Transport Admin)',
        resolutionNotes: 'Confirmed traffic bottleneck at DND Flyway. Passenger delay notice broadcast at 08:10 AM.',
        status: 'In Progress',
        isIncident: false,
      },
      {
        id: 'cmp-2',
        ticketCode: 'INC-2026-014',
        priority: 'GPS Failure',
        category: 'Telemetry',
        summary: 'Vehicle DL 1P C 8821 telemetry offline near Pari Chowk',
        meta: 'Driver: Anil Chauhan · Hardware check dispatched',
        assignedStaff: 'Vikram Mehta (Transport Admin)',
        resolutionNotes: 'Technician dispatched to Pari Chowk North Gate bay for SIM/antenna reset.',
        status: 'Open',
        isIncident: true,
      },
      {
        id: 'cmp-3',
        ticketCode: 'CMP-2026-107',
        priority: 'Medium Priority',
        category: 'Stop Assignment',
        summary: 'Request to shift morning pickup stop from Sector 18 to Botanical Garden',
        meta: 'Submitted by Rohan Verma · Vehicle DL 3C AB 1234 · 04 Dec 2026',
        assignedStaff: 'Neha Kapoor (Operations Staff)',
        resolutionNotes: 'Checking seat load on Botanical Garden boarding cohort.',
        status: 'Open',
        isIncident: false,
      },
    ],
    users: [
      {
        id: 'usr-1',
        name: 'Vikram Mehta',
        email: 'vikram.mehta@sharda.ac.in',
        role: 'super_admin',
        status: 'Active',
        campusScope: 'All Campuses',
        phone: '+91 98100 00101',
        externalId: 'SU-ADM-001',
        lastActiveAt: 'Online now',
        createdAt: '2026-01-10',
      },
      {
        id: 'usr-2',
        name: 'Neha Kapoor',
        email: 'neha.kapoor@sharda.ac.in',
        role: 'transport_admin',
        status: 'Active',
        campusScope: 'All Campuses',
        phone: '+91 98100 00102',
        externalId: 'SU-ADM-004',
        lastActiveAt: '12 mins ago',
        createdAt: '2026-02-14',
      },
      {
        id: 'usr-3',
        name: 'Siddharth Rao',
        email: 'siddharth.rao@sharda.ac.in',
        role: 'operations_staff',
        status: 'Active',
        campusScope: 'Greater Noida Main',
        phone: '+91 98100 00119',
        externalId: 'SU-OPS-011',
        lastActiveAt: '34 mins ago',
        createdAt: '2026-03-22',
      },
      {
        id: 'usr-4',
        name: 'Rajesh Kumar',
        email: 'rajesh.kumar@sharda.ac.in',
        role: 'driver',
        status: 'Active',
        campusScope: 'Greater Noida Main',
        phone: '+91 98110 44210',
        externalId: 'RS-DRV-104',
        lastActiveAt: 'Active in trip',
        createdAt: '2026-01-18',
      },
      {
        id: 'usr-5',
        name: 'Aarav Sharma',
        email: 'aarav.sharma@ug.sharda.ac.in',
        role: 'passenger',
        status: 'Active',
        campusScope: 'Greater Noida Main',
        phone: '+91 98712 30941',
        externalId: 'SU-2024-8841',
        lastActiveAt: '08:02 AM',
        createdAt: '2026-07-01',
      },
      {
        id: 'usr-6',
        name: 'Meera Joshi',
        email: 'meera.joshi@sharda.ac.in',
        role: 'operations_staff',
        status: 'Invited',
        campusScope: 'Sector 18 Hub',
        phone: '+91 98100 00145',
        externalId: 'SU-OPS-018',
        lastActiveAt: 'Invite pending',
        createdAt: '2026-12-04',
      },
    ],
    activityLogs: [
      {
        id: 'act-1',
        icon: 'play_arrow',
        tone: 'lime',
        title: 'Trip started · Sector 18 – University Campus',
        subtitle: 'Vehicle DL 3C AB 1234 · Driver Rajesh Kumar',
        timeLabel: '07:45 AM',
      },
      {
        id: 'act-2',
        icon: 'location_on',
        tone: 'neutral',
        title: 'Vehicle arrived at Botanical Garden',
        subtitle: '14 passengers boarded · Aarav Sharma verified',
        timeLabel: '08:02 AM',
      },
      {
        id: 'act-3',
        icon: 'person_add',
        tone: 'neutral',
        title: 'Passenger assignment updated',
        subtitle: '12 new Engineering students assigned to Route R-04',
        timeLabel: '07:30 AM',
      },
      {
        id: 'act-4',
        icon: 'warning',
        tone: 'coral',
        title: 'Route delay notification sent',
        subtitle: 'UP 16 BT 4092 delayed by 12 mins near DND Flyway',
        timeLabel: '08:10 AM',
      },
    ],
    auditLogs: [
      {
        id: 'aud-1',
        actor: 'Vikram Mehta',
        action: 'Verified admin session',
        target: 'Sharda University Console',
        source: 'Greater Noida IP',
        timestamp: '05 Dec 2026 at 07:12 AM',
      },
      {
        id: 'aud-2',
        actor: 'Neha Kapoor',
        action: 'Broadcast delay notice',
        target: 'Route R-04 passengers',
        source: 'Admin Console',
        timestamp: '05 Dec 2026 at 08:10 AM',
      },
    ],
    chatMessages: [],
    adminCredentials: new Map(),
    resetOtps: new Map(),
    supabaseTablesReady: false,
    lastSyncedAt: new Date().toISOString(),
    gpsSyncSecondsAgo: 4,
  };
  state.institutions = [state.institution];
  return state;
}

export const store: StoreState = createInitialState();

export function getInstitution(institutionId = DEFAULT_INSTITUTION_ID): InstitutionConfig | null {
  return store.institutions.find((institution) => institution.id === institutionId) ?? null;
}

export function normalizeTenantId(value: unknown): string {
  return typeof value === 'string' && value ? value : DEFAULT_INSTITUTION_ID;
}

export function scopedByInstitution<T extends { tenantId?: string }>(
  items: T[],
  institutionId = DEFAULT_INSTITUTION_ID
): T[] {
  return items.filter((item) => normalizeTenantId(item.tenantId) === institutionId);
}

export function getInstitutionRevision(institutionId = DEFAULT_INSTITUTION_ID): number {
  return Number(getInstitution(institutionId)?.syncRevision ?? 0);
}

export async function bumpInstitutionRevision(institutionId = DEFAULT_INSTITUTION_ID): Promise<number> {
  const institution = getInstitution(institutionId);
  if (!institution) throw new Error(`Unknown RouteSync institution: ${institutionId}`);

  const supabase = getSupabaseAdmin();
  if (supabase && store.supabaseTablesReady) {
    const { data, error } = await supabase.rpc('bump_sync_revision', {
      p_institution_id: institutionId,
    });
    if (error) throw error;
    const revision = Number(data);
    institution.syncRevision = revision;
    institution.tenantId = institutionId;
    return revision;
  }

  institution.syncRevision = Number(institution.syncRevision || 0) + 1;
  return institution.syncRevision;
}

let workspaceTableReady = false;
let workspaceStorageErrorCode: string | null = null;

export function isWorkspaceStorageReady(): boolean {
  return workspaceTableReady;
}

export function getWorkspaceStorageErrorCode(): string | null {
  return workspaceStorageErrorCode;
}

type RealtimeListener = (event: string, data: unknown) => void;
const listeners = new Set<RealtimeListener>();

export function subscribeRealtime(listener: RealtimeListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitRealtime(event: string, data: unknown): void {
  store.lastSyncedAt = new Date().toISOString();
  for (const listener of listeners) {
    try {
      listener(event, data);
    } catch {
      // Ignore individual subscriber write failures
    }
  }
}

export function addActivity(
  icon: string,
  tone: ActivityLog['tone'],
  title: string,
  subtitle: string,
  tenantId = DEFAULT_INSTITUTION_ID
): void {
  store.activityLogs.unshift({
    id: `act-${Date.now()}`,
    tenantId,
    icon,
    tone,
    title,
    subtitle,
    timeLabel: nowTimeLabel(),
  });
  if (store.activityLogs.length > 25) {
    store.activityLogs.length = 25;
  }
}

export function addAudit(
  actor: string,
  action: string,
  target: string,
  source = 'Admin Console',
  tenantId = DEFAULT_INSTITUTION_ID
): void {
  store.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    tenantId,
    actor,
    action,
    target,
    source,
    timestamp: `05 Dec 2026 at ${nowTimeLabel()}`,
  });
  if (store.auditLogs.length > 30) {
    store.auditLogs.length = 30;
  }
}

export function computeAnalytics(
  institutionId = DEFAULT_INSTITUTION_ID,
  campusFilter = 'all'
): AnalyticsSnapshot {
  const vehicles = scopedByInstitution(store.vehicles, institutionId);
  const drivers = scopedByInstitution(store.drivers, institutionId);
  const passengers = scopedByInstitution(store.passengers, institutionId);
  const schedules = scopedByInstitution(store.schedules, institutionId);
  const trips = scopedByInstitution(store.trips, institutionId);
  const users = scopedByInstitution(store.users, institutionId);
  const complaints = scopedByInstitution(store.complaints, institutionId);
  const campusVehicles =
    campusFilter === 'all'
      ? vehicles
      : vehicles.filter((v) => v.campusId === campusFilter);

  const scaleFactor =
    campusFilter === 'all' ? 1 : campusFilter === 'gn' ? 0.58 : 0.42;

  const baseTotal = campusFilter === 'all' ? 48 : campusFilter === 'gn' ? 28 : 20;
  const deltaVehicles = vehicles.length - 5;
  const totalVehicles = Math.max(campusVehicles.length, baseTotal + deltaVehicles);

  const onRouteSample = campusVehicles.filter((v) => v.status === 'On Route').length;
  const delayedSample = campusVehicles.filter((v) => v.status === 'Delayed').length;
  const idleSample = campusVehicles.filter((v) => v.status === 'Idle').length;
  const maintSample = campusVehicles.filter((v) => v.status === 'Maintenance').length;
  const offlineSample = campusVehicles.filter((v) => v.status === 'Offline').length;

  const vehiclesOnRoute = Math.max(onRouteSample, Math.round(38 * scaleFactor) + (onRouteSample - 1));
  const delayedVehicles = Math.max(delayedSample, delayedSample > 0 ? delayedSample + 2 : 0);
  const idleVehicles = Math.max(idleSample, Math.round(4 * scaleFactor) + (idleSample - 1));
  const maintenanceVehicles = Math.max(maintSample, Math.round(2 * scaleFactor));
  const offlineVehicles = offlineSample;
  const activeVehicles = Math.min(totalVehicles, vehiclesOnRoute + idleVehicles + delayedVehicles);
  const availableVehicles = Math.max(0, totalVehicles - activeVehicles);

  const totalDrivers = Math.max(drivers.length, Math.round(54 * scaleFactor) + (drivers.length - 3));
  const onDutyDrivers = Math.min(totalDrivers, Math.round(48 * scaleFactor) + (drivers.length - 3));

  const registeredPassengers = Math.max(
    passengers.length,
    Math.round(2140 * scaleFactor) + (passengers.length - 4)
  );

  const presentSample = passengers.filter((p) => p.selfReportedStatus === 'Present').length;
  const absentSample = passengers.filter((p) => p.selfReportedStatus === 'Absent').length;
  const pendingSample = passengers.filter((p) => p.selfReportedStatus === 'Pending').length;
  const boardedSample = passengers.filter((p) => p.driverVerifiedStatus === 'Boarded').length;

  const selfReportedPresent = Math.round(1892 * scaleFactor) + (presentSample - 3);
  const selfReportedAbsent = Math.max(0, Math.round(146 * scaleFactor) + absentSample);
  const selfReportedPending = Math.max(0, Math.round(102 * scaleFactor) + (pendingSample - 1));
  const driverVerifiedBoarded = Math.round(1842 * scaleFactor) + (boardedSample - 2);
  const driverVerifiedNotBoarded = Math.max(0, registeredPassengers - driverVerifiedBoarded);

  const openComplaintsCount = complaints.filter((c) => c.status !== 'Resolved').length;

  const roles: UserRole[] = [
    'super_admin',
    'institution_admin',
    'transport_admin',
    'operations_staff',
    'driver',
    'passenger',
  ];
  const roleLabels: Record<UserRole, string> = {
    super_admin: 'Super Admin',
    institution_admin: 'Institution Admin',
    transport_admin: 'Transport Admin',
    operations_staff: 'Operations Staff',
    driver: 'Driver',
    passenger: 'Passenger',
  };

  return {
    totalVehicles,
    activeVehicles,
    vehiclesOnRoute,
    availableVehicles,
    maintenanceVehicles,
    delayedVehicles,
    offlineVehicles,
    idleVehicles,
    totalDrivers,
    onDutyDrivers,
    registeredPassengers,
    activeTrips: vehiclesOnRoute,
    delayedTrips: delayedVehicles,
    scheduledTripsToday: Math.round(86 * scaleFactor) + (schedules.length - 3),
    completedTripsToday: Math.round(41 * scaleFactor),
    cancelledTripsToday: Math.round(4 * scaleFactor),
    selfReportedPresent,
    selfReportedAbsent,
    selfReportedPending,
    driverVerifiedBoarded,
    driverVerifiedNotBoarded,
    monthlyTrips: Math.round(2184 * scaleFactor) + (trips.length - 3),
    tripCompletionRate: 97.8,
    fleetUtilisationRate: Number(((activeVehicles / Math.max(1, totalVehicles)) * 100).toFixed(1)),
    avgBoardingRate: Number(((driverVerifiedBoarded / Math.max(1, registeredPassengers)) * 100).toFixed(1)),
    onTimeRate: 96.4,
    totalUsersCount: users.length,
    activeUsersCount: users.filter((u) => u.status === 'Active').length,
    openComplaintsCount,
    gpsSyncSecondsAgo: store.gpsSyncSecondsAgo,
    hourlyRidership: [
      { hour: '06:30', boarded: Math.round(210 * scaleFactor), expected: Math.round(240 * scaleFactor) },
      { hour: '07:00', boarded: Math.round(465 * scaleFactor), expected: Math.round(500 * scaleFactor) },
      { hour: '07:30', boarded: Math.round(690 * scaleFactor), expected: Math.round(740 * scaleFactor) },
      { hour: '08:00', boarded: Math.round(driverVerifiedBoarded * 0.86), expected: Math.round(registeredPassengers * 0.91) },
      { hour: '08:30', boarded: driverVerifiedBoarded, expected: selfReportedPresent },
    ],
    roleBreakdown: roles.map((role) => ({
      role,
      label: roleLabels[role],
      count: users.filter((u) => u.role === role).length,
    })),
    updatedAt: new Date().toISOString(),
  };
}

export function getSupabaseStatus(): SupabaseStatus {
  const cfg = getSupabaseConfig();
  return {
    connected: cfg.configured,
    mode: cfg.configured ? 'supabase' : 'local-store',
    urlHost: cfg.urlHost,
    tablesReady: store.supabaseTablesReady,
    realtimeActive: listeners.size > 0,
    lastSyncedAt: store.lastSyncedAt,
  };
}

export function buildWorkspacePayload(
  institutionId = DEFAULT_INSTITUTION_ID,
  campusFilter = 'all'
): WorkspacePayload {
  const institution = getInstitution(institutionId) ?? store.institution;
  return {
    institution,
    revision: getInstitutionRevision(institutionId),
    campuses: scopedByInstitution(store.campuses, institutionId),
    vehicles: scopedByInstitution(store.vehicles, institutionId),
    maintenanceRecords: scopedByInstitution(store.maintenanceRecords, institutionId),
    drivers: scopedByInstitution(store.drivers, institutionId),
    routes: scopedByInstitution(store.routes, institutionId),
    stops: scopedByInstitution(store.stops, institutionId),
    passengers: scopedByInstitution(store.passengers, institutionId),
    schedules: scopedByInstitution(store.schedules, institutionId),
    trips: scopedByInstitution(store.trips, institutionId),
    notifications: scopedByInstitution(store.notifications, institutionId),
    supportTickets: scopedByInstitution(store.supportTickets, institutionId),
    complaints: scopedByInstitution(store.complaints, institutionId),
    users: scopedByInstitution(store.users, institutionId),
    activityLogs: scopedByInstitution(store.activityLogs, institutionId),
    auditLogs: scopedByInstitution(store.auditLogs, institutionId),
    analytics: computeAnalytics(institutionId, campusFilter),
    supabase: getSupabaseStatus(),
    olaMaps: getOlaMapsStatus(),
  };
}

export function buildMobileMePayload(
  email: string,
  sessionRole: UserRole,
  institutionId = DEFAULT_INSTITUTION_ID
): MobileMePayload | null {
  const normalized = email.trim().toLowerCase();
  const institution = getInstitution(institutionId) ?? store.institution;
  const drivers = scopedByInstitution(store.drivers, institutionId);
  const passengers = scopedByInstitution(store.passengers, institutionId);
  const vehicles = scopedByInstitution(store.vehicles, institutionId);
  const routes = scopedByInstitution(store.routes, institutionId);
  const campuses = scopedByInstitution(store.campuses, institutionId);
  const stops = scopedByInstitution(store.stops, institutionId);
  const schedules = scopedByInstitution(store.schedules, institutionId);
  const trips = scopedByInstitution(store.trips, institutionId);
  const notifications = scopedByInstitution(store.notifications, institutionId);
  const chatMessages = scopedByInstitution(store.chatMessages, institutionId);
  const driver = drivers.find((d) => d.email.toLowerCase() === normalized);
  const passenger = passengers.find((p) => p.email.toLowerCase() === normalized);
  const isDriver = Boolean(driver) && (!passenger || sessionRole === 'driver');
  const revision = getInstitutionRevision(institutionId);

  if (isDriver && driver) {
    const routeId = driver.routeId || vehicles.find((v) => v.id === driver.vehicleId)?.routeId || '';
    const route = routes.find((r) => r.id === routeId) || null;
    const vehicle =
      vehicles.find((v) => v.id === driver.vehicleId) ||
      vehicles.find((v) => v.routeId === routeId) ||
      null;
    const trip =
      trips.find((t) => t.routeId === routeId && t.status !== 'Completed' && t.status !== 'Cancelled') ||
      null;
    return {
      role: 'driver',
      revision,
      identity: { id: driver.id, name: driver.name, email: driver.email, roleLabel: 'Driver' },
      institution,
      campus:
        campuses.find((c) => c.id === (vehicle?.campusId || route?.campusId)) ||
        campuses.find((c) => c.isPrimary) ||
        null,
      route,
      stops: stops
        .filter((s) => s.routeId === routeId)
        .sort((a, b) => a.orderIndex - b.orderIndex),
      schedules: schedules.filter((s) => s.routeId === routeId),
      vehicle,
      driver,
      trip,
      notifications,
      attendance: null,
      passengers: passengers
        .filter((p) => p.routeId === routeId)
        .map((p) => ({
          id: p.id,
          name: p.name,
          studentId: p.id,
          pickupStop: p.pickupStop,
          selfReportedStatus: p.selfReportedStatus,
          driverVerifiedStatus: p.driverVerifiedStatus,
          phone: p.phone,
        })),
      messages: chatMessages.filter((m) => m.routeId === routeId).slice(-100),
    };
  }

  if (passenger) {
    const routeId = passenger.routeId;
    const route = routes.find((r) => r.id === routeId) || null;
    const vehicle = vehicles.find((v) => v.routeId === routeId) || null;
    const driver =
      drivers.find((d) => d.id === vehicle?.driverId) ||
      drivers.find((d) => d.routeId === routeId) ||
      null;
    const role: MobileRole = passenger.role === 'Faculty' ? 'faculty' : 'student';
    return {
      role,
      revision,
      identity: {
        id: passenger.id,
        name: passenger.name,
        email: passenger.email,
        roleLabel: passenger.role,
      },
      institution,
      campus:
        campuses.find((c) => c.id === (vehicle?.campusId || route?.campusId)) ||
        campuses.find((c) => c.isPrimary) ||
        null,
      route,
      stops: stops
        .filter((s) => s.routeId === routeId)
        .sort((a, b) => a.orderIndex - b.orderIndex),
      schedules: schedules.filter((s) => s.routeId === routeId),
      vehicle,
      driver,
      trip:
        trips.find((t) => t.routeId === routeId && t.status !== 'Completed' && t.status !== 'Cancelled') ||
        null,
      notifications,
      attendance: {
        selfReportedStatus: passenger.selfReportedStatus,
        selfReportedTime: passenger.selfReportedTime,
        driverVerifiedStatus: passenger.driverVerifiedStatus,
        driverVerifiedTime: passenger.driverVerifiedTime,
      },
      passengers: [],
      messages: chatMessages.filter((m) => m.routeId === routeId).slice(-100),
    };
  }

  return null;
}

const persistedCollections = {
  campuses: () => store.campuses,
  vehicles: () => store.vehicles,
  maintenanceRecords: () => store.maintenanceRecords,
  drivers: () => store.drivers,
  routes: () => store.routes,
  stops: () => store.stops,
  passengers: () => store.passengers,
  schedules: () => store.schedules,
  trips: () => store.trips,
  notifications: () => store.notifications,
  supportTickets: () => store.supportTickets,
  complaints: () => store.complaints,
  activityLogs: () => store.activityLogs,
  auditLogs: () => store.auditLogs,
  chatMessages: () => store.chatMessages,
} as const;

type PersistedCollection = keyof typeof persistedCollections;

const persistedRecordIds = new Map<string, Set<string>>();
const persistedRecordPayloads = new Map<string, string>();
const storeLockContext = new AsyncLocalStorage<{ locked: boolean }>();
let storeLockQueue: Promise<void> = Promise.resolve();

/**
 * Serializes Supabase sync/write transactions within this process while
 * allowing nested calls on the same async request chain to re-enter safely.
 */
export async function runWithStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  if (storeLockContext.getStore()?.locked) {
    return fn();
  }

  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const previous = storeLockQueue;
  storeLockQueue = current;

  await previous;
  try {
    return await storeLockContext.run({ locked: true }, fn);
  } finally {
    release();
  }
}

function persistedRecordKey(institutionId: string, recordType: string, recordId: string): string {
  return `${institutionId}\0${recordType}\0${recordId}`;
}

function persistedCollectionKey(institutionId: string, recordType: string): string {
  return `${institutionId}\0${recordType}`;
}

function isPersistedCollection(value: string): value is PersistedCollection {
  return Object.prototype.hasOwnProperty.call(persistedCollections, value);
}

function restorePersistedCollection(collection: PersistedCollection, items: unknown[]): void {
  switch (collection) {
    case 'campuses':
      store.campuses = items as Campus[];
      break;
    case 'vehicles':
      store.vehicles = items as Vehicle[];
      break;
    case 'maintenanceRecords':
      store.maintenanceRecords = items as MaintenanceRecord[];
      break;
    case 'drivers':
      store.drivers = items as Driver[];
      break;
    case 'routes':
      store.routes = items as TransitRoute[];
      break;
    case 'stops':
      store.stops = items as RouteStop[];
      break;
    case 'passengers':
      store.passengers = items as Passenger[];
      break;
    case 'schedules':
      store.schedules = items as ScheduleItem[];
      break;
    case 'trips':
      store.trips = items as TripRecord[];
      break;
    case 'notifications':
      store.notifications = items as NotificationItem[];
      break;
    case 'supportTickets':
      store.supportTickets = items as SupportTicket[];
      break;
    case 'complaints':
      store.complaints = items as ComplaintItem[];
      break;
    case 'activityLogs':
      store.activityLogs = items as ActivityLog[];
      break;
    case 'auditLogs':
      store.auditLogs = items as AuditLog[];
      break;
    case 'chatMessages':
      store.chatMessages = items as ChatMessage[];
      break;
  }
}

interface PersistentRow {
  institution_id: string;
  record_type: string;
  record_id: string;
  payload: unknown;
  updated_at: string;
}

function getPersistentRows(): PersistentRow[] {
  const updatedAt = new Date().toISOString();
  const rows: PersistentRow[] = [{
    institution_id: DEFAULT_INSTITUTION_ID,
    record_type: 'meta',
    record_id: 'default',
    payload: { initialized: true },
    updated_at: updatedAt,
  }];

  for (const institution of store.institutions) {
    rows.push({
      institution_id: institution.id,
      record_type: 'institution',
      record_id: institution.id,
      payload: { ...institution, syncRevision: Number(institution.syncRevision || 0) },
      updated_at: updatedAt,
    });
  }

  for (const [collection, getItems] of Object.entries(persistedCollections)) {
    for (const item of getItems() as Array<{ id: string; tenantId?: string }>) {
      const institutionId = normalizeTenantId(item.tenantId);
      rows.push({
        institution_id: institutionId,
        record_type: collection,
        record_id: item.id,
        payload: { ...item, tenantId: institutionId },
        updated_at: updatedAt,
      });
    }
  }

  for (const [email, cred] of store.adminCredentials.entries()) {
    rows.push({
      institution_id: DEFAULT_INSTITUTION_ID,
      record_type: 'adminCredentials',
      record_id: email,
      payload: cred,
      updated_at: updatedAt,
    });
  }

  const now = Date.now();
  for (const [email, otp] of store.resetOtps.entries()) {
    if (otp.expiresAt > now) {
      rows.push({
        institution_id: DEFAULT_INSTITUTION_ID,
        record_type: 'resetOtps',
        record_id: email,
        payload: otp,
        updated_at: updatedAt,
      });
    }
  }

  return rows;
}

export async function persistStoreToSupabase(): Promise<void> {
  return runWithStoreLock(async () => {
    await persistStoreToSupabaseInternal();
  });
}

async function persistStoreToSupabaseInternal(): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  const institutions = store.institutions.length > 0 ? store.institutions : [store.institution];
  const { data: existingInstitutions, error: institutionLookupError } = await supabase
    .from('institutions')
    .select('id')
    .in('id', institutions.map((institution) => institution.id));
  if (institutionLookupError) throw institutionLookupError;
  const existingInstitutionIds = new Set(
    (existingInstitutions || []).map((institution) => String(institution.id))
  );
  for (const institution of institutions) {
    const institutionData = {
      name: institution.name,
      type: institution.type,
      email: institution.email,
      phone: institution.phone,
      address: institution.address,
      campus_count: institution.campusCount,
      morning_window: institution.morningWindow,
      evening_window: institution.eveningWindow,
      attendance_cutoff: institution.attendanceCutoff,
      gps_polling_interval: institution.gpsPollingInterval,
      setup_completed: institution.setupCompleted,
      plan_name: institution.planName,
      vehicle_limit: institution.vehicleLimit,
      passenger_limit: institution.passengerLimit,
      renewal_date: institution.renewalDate,
      updated_at: new Date().toISOString(),
    };
    if (existingInstitutionIds.has(institution.id)) {
      const { error } = await supabase
        .from('institutions')
        .update(institutionData)
        .eq('id', institution.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('institutions').insert({
        ...institutionData,
        id: institution.id,
        sync_revision: Number(institution.syncRevision || 0),
      });
      if (error) throw error;
    }
  }

  const rows = getPersistentRows();
  const changedRows = rows.filter(
    (row) =>
      persistedRecordPayloads.get(
        persistedRecordKey(row.institution_id, row.record_type, row.record_id)
      ) !== JSON.stringify(row.payload)
  );
  if (changedRows.length > 0) {
    const { error: upsertError } = await supabase
      .from('routesync_records')
      .upsert(changedRows, { onConflict: 'institution_id,record_type,record_id' });
    if (upsertError) throw upsertError;
  }

  const currentIdsByCollection = new Map<string, Set<string>>();
  for (const row of rows) {
    const key = persistedCollectionKey(row.institution_id, row.record_type);
    const ids = currentIdsByCollection.get(key) || new Set<string>();
    ids.add(row.record_id);
    currentIdsByCollection.set(key, ids);
  }

  for (const [collectionKey, previousIds] of persistedRecordIds) {
    const [institutionId, recordType] = collectionKey.split('\0');
    const currentIds = currentIdsByCollection.get(collectionKey) || new Set<string>();
    const removedIds = [...previousIds].filter((id) => !currentIds.has(id));
    if (removedIds.length > 0) {
      const { error } = await supabase
        .from('routesync_records')
        .delete()
        .eq('institution_id', institutionId)
        .eq('record_type', recordType)
        .in('record_id', removedIds);
      if (error) throw error;
    }
  }

  persistedRecordIds.clear();
  persistedRecordPayloads.clear();
  for (const [collectionKey, ids] of currentIdsByCollection) {
    persistedRecordIds.set(collectionKey, ids);
  }
  for (const row of rows) {
    persistedRecordPayloads.set(
      persistedRecordKey(row.institution_id, row.record_type, row.record_id),
      JSON.stringify(row.payload)
    );
  }
}

export async function syncFromSupabaseIfConfigured(): Promise<void> {
  return runWithStoreLock(async () => {
    await syncFromSupabaseIfConfiguredInternal();
  });
}

async function syncFromSupabaseIfConfiguredInternal(): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    workspaceTableReady = false;
    workspaceStorageErrorCode = 'supabase-client-unavailable';
    return;
  }

  try {
    const { data: persistedRows, error: persistedError } = await supabase
      .from('routesync_records')
      .select('institution_id, record_type, record_id, payload')
      .limit(2000);
    if (!persistedError && Array.isArray(persistedRows)) {
      workspaceTableReady = true;
      workspaceStorageErrorCode = null;
      store.supabaseTablesReady = true;
      const hasPersistedWorkspace = persistedRows.some(
        (row) => String((row as Record<string, unknown>).record_type || '') === 'meta'
      );
      const collectionRows = new Map<PersistedCollection, unknown[]>();
      const restoredInstitutions = new Map<string, InstitutionConfig>();
      const restoredCredentials = new Map<string, AdminCredentialRecord>();
      const restoredOtps = new Map<string, { code: string; expiresAt: number }>();
      const now = Date.now();
      for (const row of persistedRows as Array<Record<string, unknown>>) {
        const recordType = String(row.record_type || '');
        const recordId = String(row.record_id || '');
        const institutionId = normalizeTenantId(row.institution_id);
        const payload = row.payload;
        if (payload !== undefined) {
          persistedRecordPayloads.set(
            persistedRecordKey(institutionId, recordType, recordId),
            JSON.stringify(payload)
          );
        }
        const collectionKey = persistedCollectionKey(institutionId, recordType);
        const ids = persistedRecordIds.get(collectionKey) || new Set<string>();
        ids.add(recordId);
        persistedRecordIds.set(collectionKey, ids);

        if (recordType === 'institution' && payload && typeof payload === 'object') {
          const institution = {
            ...(payload as InstitutionConfig),
            syncRevision: Number((payload as InstitutionConfig).syncRevision || 0),
          };
          restoredInstitutions.set(institution.id, institution);
        } else if (recordType === 'adminCredentials' && payload && typeof payload === 'object') {
          restoredCredentials.set(recordId, payload as AdminCredentialRecord);
        } else if (recordType === 'resetOtps' && payload && typeof payload === 'object') {
          const otp = payload as { code?: unknown; expiresAt?: unknown };
          if (typeof otp.code === 'string' && typeof otp.expiresAt === 'number' && otp.expiresAt > now) {
            restoredOtps.set(recordId, { code: otp.code, expiresAt: otp.expiresAt });
          }
        } else if (isPersistedCollection(recordType) && payload) {
          const items = collectionRows.get(recordType) || [];
          const item =
            typeof payload === 'object' && payload !== null
              ? { ...(payload as Record<string, unknown>), tenantId: institutionId }
              : payload;
          items.push(item);
          collectionRows.set(recordType, items);
        }
      }

      if (restoredInstitutions.size > 0) {
        store.institutions = [...restoredInstitutions.values()];
        store.institution =
          restoredInstitutions.get(DEFAULT_INSTITUTION_ID) || store.institutions[0];
      }

      if (hasPersistedWorkspace) {
        for (const collection of Object.keys(persistedCollections) as PersistedCollection[]) {
          restorePersistedCollection(collection, collectionRows.get(collection) || []);
        }
        store.adminCredentials = restoredCredentials;
        store.resetOtps = restoredOtps;
      }
    } else if (persistedError) {
      workspaceTableReady = false;
      workspaceStorageErrorCode = persistedError.code || 'unknown';
      console.error('Supabase workspace sync warning:', {
        code: persistedError.code,
        message: persistedError.message,
      });
    }

    const { data: institutionRevisions, error: institutionRevisionError } = await supabase
      .from('institutions')
      .select('id, sync_revision')
      .limit(1000);
    if (institutionRevisionError) {
      console.error('Supabase institution revision sync warning:', {
        code: institutionRevisionError.code,
        message: institutionRevisionError.message,
      });
    } else {
      for (const row of institutionRevisions || []) {
        const institution = getInstitution(String(row.id));
        const revision = Number(row.sync_revision);
        if (institution && Number.isFinite(revision)) {
          institution.syncRevision = revision;
        }
      }
    }

    // 1. Pull real Auth users from Supabase Auth Admin API
    const { data: authData, error: authError } = await supabase.auth.admin.listUsers({ perPage: 100 });
    if (!authError && authData?.users?.length) {
      for (const au of authData.users) {
        const email = au.email || '';
        if (!email) continue;
        const meta = (au.user_metadata || {}) as Record<string, unknown>;
        const existingIdx = store.users.findIndex((u) => u.email.toLowerCase() === email.toLowerCase());
        const mappedRole = (typeof meta.role === 'string' ? meta.role : 'operations_staff') as UserRole;
        const mappedUser: AppUser = {
          id: existingIdx >= 0 ? store.users[existingIdx].id : `sb-${au.id.slice(0, 8)}`,
          tenantId: normalizeTenantId(
            typeof meta.institution_id === 'string'
              ? meta.institution_id
              : existingIdx >= 0
                ? store.users[existingIdx].tenantId
                : DEFAULT_INSTITUTION_ID
          ),
          supabaseAuthId: au.id,
          name: typeof meta.name === 'string' && meta.name ? meta.name : email.split('@')[0],
          email,
          role: mappedRole,
          status: au.banned_until ? 'Suspended' : au.email_confirmed_at ? 'Active' : 'Invited',
          campusScope: typeof meta.campus_scope === 'string' ? meta.campus_scope : 'All Campuses',
          phone: au.phone || (typeof meta.phone === 'string' ? meta.phone : ''),
          externalId: typeof meta.external_id === 'string' ? meta.external_id : `SB-${au.id.slice(0, 6).toUpperCase()}`,
          lastActiveAt: au.last_sign_in_at ? new Date(au.last_sign_in_at).toLocaleString() : 'Never',
          createdAt: au.created_at.slice(0, 10),
        };
        if (existingIdx >= 0) {
          store.users[existingIdx] = { ...store.users[existingIdx], ...mappedUser };
        } else {
          store.users.push(mappedUser);
        }
      }
    }

    // 2. Check if RouteSync tables exist in Supabase Postgres
    const { data: sbVehicles, error: vehErr } = await supabase.from('vehicles').select('*').limit(100);
    if (!vehErr && Array.isArray(sbVehicles) && !persistedRecordIds.has('vehicles')) {
      store.supabaseTablesReady = true;
      if (sbVehicles.length > 0) {
        store.vehicles = sbVehicles.map((row: Record<string, unknown>) => ({
          id: String(row.id),
          tenantId: normalizeTenantId(row.institution_id),
          registration: String(row.registration),
          model: String(row.model || 'Standard Bus'),
          type: (row.type as Vehicle['type']) || 'AC Bus',
          capacity: Number(row.capacity || 42),
          fuelType: (row.fuel_type as Vehicle['fuelType']) || 'CNG',
          gpsDeviceId: String(row.gps_device_id || ''),
          driverId: row.driver_id ? String(row.driver_id) : null,
          driverName: String(row.driver_name || 'Unassigned'),
          routeId: row.route_id ? String(row.route_id) : null,
          routeName: String(row.route_name || 'Main Transport Bay'),
          campusId: String(row.campus_id || 'gn'),
          campusName: String(row.campus_name || 'Greater Noida Main'),
          availability: (row.availability as Vehicle['availability']) || 'Available',
          status: (row.status as Vehicle['status']) || 'Idle',
          insuranceExpiry: String(row.insurance_expiry || '2027-08-15'),
          fitnessExpiry: String(row.fitness_expiry || '2027-03-20'),
          pucExpiry: String(row.puc_expiry || '2027-01-11'),
          nextServiceDue: String(row.next_service_due || '08 Dec 2026'),
          currentLocation: String(row.current_location || 'Depot'),
          tripTiming: 'Live Synced',
          gpsStatusText: 'Supabase Live',
          onboardCount: Number(row.onboard_count || 0),
          etaLabel: String(row.status) === 'On Route' ? 'Active' : String(row.status),
          mapX: Number(row.map_x || 380),
          mapY: Number(row.map_y || 262),
        }));
      }
    }

    const { data: sbAppUsers, error: usrErr } = await supabase.from('app_users').select('*').limit(200);
    if (!usrErr && Array.isArray(sbAppUsers) && sbAppUsers.length > 0) {
      store.supabaseTablesReady = true;
      for (const row of sbAppUsers as Record<string, unknown>[]) {
        const email = String(row.email || '');
        if (!email) continue;
        const idx = store.users.findIndex((u) => u.email.toLowerCase() === email.toLowerCase());
        const item: AppUser = {
          id: String(row.id),
          tenantId: normalizeTenantId(row.institution_id),
          supabaseAuthId: row.supabase_auth_id ? String(row.supabase_auth_id) : undefined,
          name: String(row.name || email),
          email,
          role: (row.role as UserRole) || 'passenger',
          status: (row.status as AppUser['status']) || 'Active',
          campusScope: String(row.campus_scope || 'All Campuses'),
          phone: String(row.phone || ''),
          externalId: String(row.external_id || ''),
          lastActiveAt: String(row.last_active_at || 'Just now'),
          createdAt: String(row.created_at || '').slice(0, 10) || '2026-12-05',
        };
        if (idx >= 0) {
          store.users[idx] = {
            ...store.users[idx],
            ...item,
            supabaseAuthId: item.supabaseAuthId || store.users[idx].supabaseAuthId,
          };
        } else {
          store.users.push(item);
        }
      }
    }
  } catch (err) {
    workspaceTableReady = false;
    const errorCode =
      typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
        ? err.code
        : 'unknown';
    workspaceStorageErrorCode = errorCode;
    console.error('Supabase initial sync warning:', err);
  }
}

let telemetryStarted = false;
export function startTelemetryLoop(): void {
  if (telemetryStarted) return;
  telemetryStarted = true;

  // Subscribe to Supabase Realtime Postgres changes when configured
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      supabase
        .channel('routesync-db-changes')
        .on('postgres_changes', { event: '*', schema: 'public' }, async () => {
          await syncFromSupabaseIfConfigured();
          emitRealtime('workspace_update', buildWorkspacePayload());
        })
        .subscribe();
    } catch (err) {
      console.error('Supabase realtime subscription error:', err);
    }
  }

  // Live telemetry heartbeat every 5 seconds for real-time fleet & analytics
  setInterval(() => {
    store.gpsSyncSecondsAgo = store.gpsSyncSecondsAgo >= 5 ? 1 : store.gpsSyncSecondsAgo + 1;
    const v1 = store.vehicles.find((v) => v.id === 'veh-1');
    if (v1 && v1.status === 'On Route') {
      const wave = Math.sin(Date.now() / 6000);
      v1.mapX = 360 + Math.round(wave * 35);
      v1.mapY = 268 - Math.round(wave * 16);
      v1.lat = Number((28.528 + wave * 0.018).toFixed(5));
      v1.lng = Number((77.368 - wave * 0.024).toFixed(5));
      v1.gpsStatusText = `Active · ${store.gpsSyncSecondsAgo}s ago`;
    }
    const v2 = store.vehicles.find((v) => v.id === 'veh-2');
    if (v2 && v2.status === 'Delayed') {
      const wave2 = Math.cos(Date.now() / 7000);
      v2.mapX = 455 + Math.round(wave2 * 18);
      v2.lat = Number((28.562 + wave2 * 0.008).toFixed(5));
      v2.lng = Number((77.345 + wave2 * 0.011).toFixed(5));
      v2.gpsStatusText = `Active · ${store.gpsSyncSecondsAgo + 2}s ago`;
    }

    if (listeners.size > 0) {
      emitRealtime('telemetry_tick', {
        institutionId: DEFAULT_INSTITUTION_ID,
        analytics: computeAnalytics(DEFAULT_INSTITUTION_ID),
        vehicles: scopedByInstitution(store.vehicles, DEFAULT_INSTITUTION_ID).map((v) => ({
          id: v.id,
          mapX: v.mapX,
          mapY: v.mapY,
          lat: v.lat,
          lng: v.lng,
          gpsStatusText: v.gpsStatusText,
          onboardCount: v.onboardCount,
        })),
      });
    }
  }, 5000);
}
