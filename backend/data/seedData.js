const minutesAgo = (mins) => new Date(Date.now() - mins * 60 * 1000);

export function getDemoHospitalEmail(code) {
  if (code === 'HOSP-CITYCARE') return 'hospital@mediroute.demo';
  return `hospital.${code.replace(/^HOSP-/, '').toLowerCase()}@mediroute.demo`;
}

export const DEMO_USERS_SEED = [
  {
    name: 'Aarav Kulkarni',
    email: 'dispatcher@mediroute.demo',
    passwordPlain: 'Demo@123',
    role: 'dispatcher',
    hospitalCode: null,
    ambulanceCode: null,
  },
  {
    name: 'Rohan Deshmukh',
    email: 'ambulance@mediroute.demo',
    passwordPlain: 'Demo@123',
    role: 'ambulance',
    hospitalCode: null,
    ambulanceCode: 'AMB-101',
  },
  {
    name: 'Dr. Meera Nair',
    email: 'hospital@mediroute.demo',
    passwordPlain: 'Demo@123',
    role: 'hospital',
    hospitalCode: 'HOSP-CITYCARE',
    ambulanceCode: null,
  },
];

/**
 * Generates demo user accounts for dispatcher, ambulance, AND all 15 fictional hospitals.
 * Keeps CityCare Hospital on the primary email `hospital@mediroute.demo`.
 */
export function buildDemoUsersSeed(hospitals = buildHospitalsSeed()) {
  const base = DEMO_USERS_SEED.filter((u) => u.role !== 'hospital');
  const hospitalUsers = hospitals.map((h) => ({
    name: h.code === 'HOSP-CITYCARE' ? 'Dr. Meera Nair' : `${h.name} Duty Desk`,
    email: getDemoHospitalEmail(h.code),
    passwordPlain: 'Demo@123',
    role: 'hospital',
    hospitalCode: h.code,
    ambulanceCode: null,
  }));
  return [...base, ...hospitalUsers];
}

/**
 * Safe non-sensitive metadata for the Login Page hospital selector dropdown.
 * Never exposes passwords or resource availability publicly.
 */
export function getDemoHospitalAccounts() {
  const hospitals = buildHospitalsSeed();
  return hospitals
    .map((h) => ({
      code: h.code,
      name: h.name,
      area: h.area,
      email: getDemoHospitalEmail(h.code),
    }))
    .sort((a, b) => {
      if (a.code === 'HOSP-CITYCARE') return -1;
      if (b.code === 'HOSP-CITYCARE') return 1;
      if (a.area !== b.area) return a.area.localeCompare(b.area);
      return a.name.localeCompare(b.name);
    });
}

/**
 * 15 strictly fictional hospitals across 9 Mumbai zones.
 * Uses real approximate Mumbai coordinates; all resources are SIMULATED DATA.
 * Intentionally includes green (confirmed), yellow (aging), red (stale),
 * verified-unavailable (0), and unknown (null) fields to validate matching logic.
 */
export function buildHospitalsSeed() {
  return [
    // Andheri (2)
    {
      code: 'HOSP-CITYCARE',
      name: 'CityCare Hospital',
      location: 'Chakala, Andheri East, Mumbai',
      area: 'Andheri',
      coordinates: { lat: 19.1136, lng: 72.8697 },
      resources: {
        totalIcuBeds: 18,
        availableIcuBeds: 5,
        ventilatorsAvailable: 4,
        bloodAvailable: true,
        bloodUnits: { O_neg: 6, O_pos: 14, A_pos: 10, B_pos: 9, AB_pos: 5 },
      },
      specialists: {
        cardiologist: 2,
        neurosurgeon: 1,
        traumaTeam: 2,
        pulmonologist: 2,
        obstetrician: 1,
      },
      readinessStatus: 'ready',
      verificationStatus: 'confirmed',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(4),
      isDemo: true,
    },
    {
      code: 'HOSP-WESTGATE',
      name: 'WestGate Heart & Trauma Centre',
      location: 'Veera Desai Road, Andheri West, Mumbai',
      area: 'Andheri',
      coordinates: { lat: 19.1297, lng: 72.8336 },
      resources: {
        totalIcuBeds: 14,
        availableIcuBeds: 0,
        ventilatorsAvailable: 1,
        bloodAvailable: true,
        bloodUnits: { O_neg: 2, O_pos: 8, A_pos: 6, B_pos: 5, AB_pos: 2 },
      },
      specialists: {
        cardiologist: 1,
        neurosurgeon: 0,
        traumaTeam: 1,
        pulmonologist: 1,
        obstetrician: 0,
      },
      readinessStatus: 'unavailable',
      verificationStatus: 'confirmed',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(6),
      isDemo: true,
    },

    // Bandra (2)
    {
      code: 'HOSP-SEAVIEW',
      name: 'SeaView Specialty Medical Institute',
      location: 'Bandra Kurla Complex, Bandra East, Mumbai',
      area: 'Bandra',
      coordinates: { lat: 19.0653, lng: 72.8687 },
      resources: {
        totalIcuBeds: 22,
        availableIcuBeds: 6,
        ventilatorsAvailable: 5,
        bloodAvailable: true,
        bloodUnits: { O_neg: 5, O_pos: 12, A_pos: 11, B_pos: 10, AB_pos: 4 },
      },
      specialists: {
        cardiologist: 2,
        neurosurgeon: 2,
        traumaTeam: 2,
        pulmonologist: 2,
        obstetrician: 2,
      },
      readinessStatus: 'ready',
      verificationStatus: 'confirmed',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(5),
      isDemo: true,
    },
    {
      code: 'HOSP-COASTAL',
      name: 'CoastalCare General Hospital',
      location: 'Pali Hill Road, Bandra West, Mumbai',
      area: 'Bandra',
      coordinates: { lat: 19.0596, lng: 72.8295 },
      resources: {
        totalIcuBeds: 12,
        availableIcuBeds: 3,
        ventilatorsAvailable: 2,
        bloodAvailable: null, // Unknown blood stock
        bloodUnits: { O_neg: null, O_pos: null, A_pos: null, B_pos: null, AB_pos: null },
      },
      specialists: {
        cardiologist: 1,
        neurosurgeon: 1,
        traumaTeam: 1,
        pulmonologist: null, // Unknown specialist duty status
        obstetrician: 1,
      },
      readinessStatus: 'limited',
      verificationStatus: 'baseline',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(38),
      isDemo: true,
    },

    // Dadar (2)
    {
      code: 'HOSP-CENTRALMETRO',
      name: 'Central Metro Multispeciality',
      location: 'Dadar East, Mumbai',
      area: 'Dadar',
      coordinates: { lat: 19.0178, lng: 72.8478 },
      resources: {
        totalIcuBeds: 20,
        availableIcuBeds: 4,
        ventilatorsAvailable: 3,
        bloodAvailable: true,
        bloodUnits: { O_neg: 4, O_pos: 9, A_pos: 8, B_pos: 7, AB_pos: 3 },
      },
      specialists: {
        cardiologist: 2,
        neurosurgeon: 1,
        traumaTeam: 2,
        pulmonologist: 1,
        obstetrician: 2,
      },
      readinessStatus: 'ready',
      verificationStatus: 'confirmed',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(9),
      isDemo: true,
    },
    {
      code: 'HOSP-BAYSIDE',
      name: 'Bayside Critical Care Clinic',
      location: 'Shivaji Park, Dadar West, Mumbai',
      area: 'Dadar',
      coordinates: { lat: 19.0279, lng: 72.8371 },
      resources: {
        totalIcuBeds: 10,
        availableIcuBeds: null, // Unknown ICU beds (MUST NOT be treated as available)
        ventilatorsAvailable: 2,
        bloodAvailable: false,
        bloodUnits: { O_neg: 0, O_pos: 0, A_pos: 0, B_pos: 0, AB_pos: 0 },
      },
      specialists: {
        cardiologist: 1,
        neurosurgeon: 0,
        traumaTeam: 1,
        pulmonologist: 1,
        obstetrician: 1,
      },
      readinessStatus: 'unknown',
      verificationStatus: 'stale',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(95),
      isDemo: true,
    },

    // Sion (1)
    {
      code: 'HOSP-EASTBRIDGE',
      name: 'EastBridge Trauma & Cardiac Hospital',
      location: 'Sion Circle, Mumbai',
      area: 'Sion',
      coordinates: { lat: 19.0434, lng: 72.8634 },
      resources: {
        totalIcuBeds: 16,
        availableIcuBeds: 3,
        ventilatorsAvailable: 3,
        bloodAvailable: true,
        bloodUnits: { O_neg: 3, O_pos: 10, A_pos: 7, B_pos: 6, AB_pos: 2 },
      },
      specialists: {
        cardiologist: 1,
        neurosurgeon: 1,
        traumaTeam: 3,
        pulmonologist: 1,
        obstetrician: 1,
      },
      readinessStatus: 'ready',
      verificationStatus: 'confirmed',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(11),
      isDemo: true,
    },

    // Powai (2)
    {
      code: 'HOSP-LAKEFRONT',
      name: 'Lakefront LifeSciences Hospital',
      location: 'Hiranandani Gardens, Powai, Mumbai',
      area: 'Powai',
      coordinates: { lat: 19.1197, lng: 72.9051 },
      resources: {
        totalIcuBeds: 20,
        availableIcuBeds: 7,
        ventilatorsAvailable: 6,
        bloodAvailable: true,
        bloodUnits: { O_neg: 7, O_pos: 15, A_pos: 12, B_pos: 11, AB_pos: 6 },
      },
      specialists: {
        cardiologist: 3,
        neurosurgeon: 2,
        traumaTeam: 2,
        pulmonologist: 2,
        obstetrician: 2,
      },
      readinessStatus: 'ready',
      verificationStatus: 'confirmed',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(3),
      isDemo: true,
    },
    {
      code: 'HOSP-HILLCREST',
      name: 'Hillcrest Neuro & Heart Institute',
      location: 'Chandivali Road, Powai, Mumbai',
      area: 'Powai',
      coordinates: { lat: 19.1072, lng: 72.8932 },
      resources: {
        totalIcuBeds: 14,
        availableIcuBeds: 2,
        ventilatorsAvailable: 2,
        bloodAvailable: true,
        bloodUnits: { O_neg: 2, O_pos: 6, A_pos: 5, B_pos: 5, AB_pos: 2 },
      },
      specialists: {
        cardiologist: 1,
        neurosurgeon: 2,
        traumaTeam: 1,
        pulmonologist: 1,
        obstetrician: 0,
      },
      readinessStatus: 'limited',
      verificationStatus: 'baseline',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(32),
      isDemo: true,
    },

    // Kurla (1)
    {
      code: 'HOSP-MIDTOWN',
      name: 'Midtown Emergency Medical Centre',
      location: 'LBS Marg, Kurla West, Mumbai',
      area: 'Kurla',
      coordinates: { lat: 19.0726, lng: 72.8794 },
      resources: {
        totalIcuBeds: 15,
        availableIcuBeds: 4,
        ventilatorsAvailable: 2,
        bloodAvailable: true,
        bloodUnits: { O_neg: 3, O_pos: 9, A_pos: 7, B_pos: 8, AB_pos: 2 },
      },
      specialists: {
        cardiologist: 1,
        neurosurgeon: 0,
        traumaTeam: 2,
        pulmonologist: 2,
        obstetrician: 1,
      },
      readinessStatus: 'ready',
      verificationStatus: 'confirmed',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(12),
      isDemo: true,
    },

    // Borivali (1)
    {
      code: 'HOSP-NORTHSTAR',
      name: 'NorthStar Apex Hospital',
      location: 'Shimpoli Road, Borivali West, Mumbai',
      area: 'Borivali',
      coordinates: { lat: 19.2288, lng: 72.8541 },
      resources: {
        totalIcuBeds: 16,
        availableIcuBeds: 4,
        ventilatorsAvailable: 4,
        bloodAvailable: true,
        bloodUnits: { O_neg: 4, O_pos: 11, A_pos: 9, B_pos: 8, AB_pos: 3 },
      },
      specialists: {
        cardiologist: 2,
        neurosurgeon: 1,
        traumaTeam: 2,
        pulmonologist: 1,
        obstetrician: 2,
      },
      readinessStatus: 'ready',
      verificationStatus: 'confirmed',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(8),
      isDemo: true,
    },

    // Thane (2)
    {
      code: 'HOSP-CREEKVIEW',
      name: 'CreekView Multispeciality Hospital',
      location: 'Ghodbunder Road, Thane West',
      area: 'Thane',
      coordinates: { lat: 19.2183, lng: 72.9781 },
      resources: {
        totalIcuBeds: 24,
        availableIcuBeds: 8,
        ventilatorsAvailable: 6,
        bloodAvailable: true,
        bloodUnits: { O_neg: 6, O_pos: 16, A_pos: 14, B_pos: 12, AB_pos: 5 },
      },
      specialists: {
        cardiologist: 2,
        neurosurgeon: 2,
        traumaTeam: 3,
        pulmonologist: 2,
        obstetrician: 2,
      },
      readinessStatus: 'ready',
      verificationStatus: 'confirmed',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(7),
      isDemo: true,
    },
    {
      code: 'HOSP-GREENVALLY',
      name: 'GreenValley Care Hospital',
      location: 'Naupada, Thane West',
      area: 'Thane',
      coordinates: { lat: 19.1943, lng: 72.9702 },
      resources: {
        totalIcuBeds: 12,
        availableIcuBeds: 2,
        ventilatorsAvailable: null, // Unknown ventilator status
        bloodAvailable: true,
        bloodUnits: { O_neg: 1, O_pos: 5, A_pos: 4, B_pos: 3, AB_pos: 1 },
      },
      specialists: {
        cardiologist: 1,
        neurosurgeon: 0,
        traumaTeam: 1,
        pulmonologist: 1,
        obstetrician: 1,
      },
      readinessStatus: 'limited',
      verificationStatus: 'stale',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(82),
      isDemo: true,
    },

    // Navi Mumbai (2)
    {
      code: 'HOSP-HARBOUR',
      name: 'HarbourPoint Medical Centre',
      location: 'Sector 17, Vashi, Navi Mumbai',
      area: 'Navi Mumbai',
      coordinates: { lat: 19.0771, lng: 72.9986 },
      resources: {
        totalIcuBeds: 18,
        availableIcuBeds: 5,
        ventilatorsAvailable: 4,
        bloodAvailable: true,
        bloodUnits: { O_neg: 5, O_pos: 13, A_pos: 10, B_pos: 9, AB_pos: 4 },
      },
      specialists: {
        cardiologist: 2,
        neurosurgeon: 1,
        traumaTeam: 2,
        pulmonologist: 2,
        obstetrician: 2,
      },
      readinessStatus: 'ready',
      verificationStatus: 'confirmed',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(10),
      isDemo: true,
    },
    {
      code: 'HOSP-PALMRIDGE',
      name: 'PalmRidge Regional Hospital',
      location: 'CBD Belapur, Navi Mumbai',
      area: 'Navi Mumbai',
      coordinates: { lat: 19.0238, lng: 73.0398 },
      resources: {
        totalIcuBeds: 14,
        availableIcuBeds: 3,
        ventilatorsAvailable: 3,
        bloodAvailable: true,
        bloodUnits: { O_neg: 3, O_pos: 8, A_pos: 7, B_pos: 6, AB_pos: 2 },
      },
      specialists: {
        cardiologist: 1,
        neurosurgeon: 1,
        traumaTeam: 2,
        pulmonologist: 1,
        obstetrician: 1,
      },
      readinessStatus: 'ready',
      verificationStatus: 'baseline',
      dataSource: 'SIMULATED DATA',
      lastUpdated: minutesAgo(42),
      isDemo: true,
    },
  ];
}

export const AMBULANCES_SEED = [
  {
    ambulanceId: 'AMB-101',
    vehicleNumber: 'MH-01-EM-1010',
    crewName: 'Unit Alpha (Rohan Deshmukh)',
    location: { lat: 19.1190, lng: 72.8464, label: 'Andheri West Station' },
    status: 'available',
    assignedEmergency: null,
    destinationHospital: null,
    dataSource: 'SIMULATED DATA',
    isDemo: true,
  },
  {
    ambulanceId: 'AMB-102',
    vehicleNumber: 'MH-02-EM-2042',
    crewName: 'Unit Beta (Priya Joshi)',
    location: { lat: 19.0607, lng: 72.8362, label: 'Bandra Linking Road' },
    status: 'available',
    assignedEmergency: null,
    destinationHospital: null,
    dataSource: 'SIMULATED DATA',
    isDemo: true,
  },
  {
    ambulanceId: 'AMB-103',
    vehicleNumber: 'MH-03-EM-3081',
    crewName: 'Unit Gamma (Vikram Patil)',
    location: { lat: 19.0222, lng: 72.8561, label: 'Dadar TT Circle' },
    status: 'available',
    assignedEmergency: null,
    destinationHospital: null,
    dataSource: 'SIMULATED DATA',
    isDemo: true,
  },
  {
    ambulanceId: 'AMB-104',
    vehicleNumber: 'MH-04-EM-4115',
    crewName: 'Unit Delta (Neha Sawant)',
    location: { lat: 19.1176, lng: 72.9060, label: 'Powai Lake Junction' },
    status: 'available',
    assignedEmergency: null,
    destinationHospital: null,
    dataSource: 'SIMULATED DATA',
    isDemo: true,
  },
  {
    ambulanceId: 'AMB-105',
    vehicleNumber: 'MH-04-EM-5220',
    crewName: 'Unit Epsilon (Siddharth Rao)',
    location: { lat: 19.2055, lng: 72.9690, label: 'Thane Teen Hath Naka' },
    status: 'available',
    assignedEmergency: null,
    destinationHospital: null,
    dataSource: 'SIMULATED DATA',
    isDemo: true,
  },
  {
    ambulanceId: 'AMB-106',
    vehicleNumber: 'MH-43-EM-6309',
    crewName: 'Unit Zeta (Anjali Menon)',
    location: { lat: 19.0745, lng: 72.9978, label: 'Vashi Plaza, Navi Mumbai' },
    status: 'available',
    assignedEmergency: null,
    destinationHospital: null,
    dataSource: 'SIMULATED DATA',
    isDemo: true,
  },
];

export const TRAFFIC_CONDITIONS_SEED = [
  {
    corridorId: 'WEH',
    name: 'Western Express Highway',
    status: 'heavy',
    multiplier: 1.65,
    penaltyMinutes: 8,
    coordinates: [
      { lat: 19.2288, lng: 72.8541 },
      { lat: 19.1136, lng: 72.8567 },
      { lat: 19.0596, lng: 72.8482 },
    ],
    radiusKm: 1.8,
    note: 'Simulated heavy congestion between Andheri and Bandra.',
    dataSource: 'SIMULATED DATA',
  },
  {
    corridorId: 'JVLR',
    name: 'JVLR (Jogeshwari–Vikhroli Link Road)',
    status: 'moderate',
    multiplier: 1.3,
    penaltyMinutes: 4,
    coordinates: [
      { lat: 19.1363, lng: 72.8505 },
      { lat: 19.1230, lng: 72.8900 },
      { lat: 19.1140, lng: 72.9270 },
    ],
    radiusKm: 1.5,
    note: 'Simulated moderate westbound movement near Powai junction.',
    dataSource: 'SIMULATED DATA',
  },
  {
    corridorId: 'LBS',
    name: 'LBS Marg',
    status: 'normal',
    multiplier: 1.0,
    penaltyMinutes: 0,
    coordinates: [
      { lat: 19.0726, lng: 72.8794 },
      { lat: 19.1300, lng: 72.9200 },
      { lat: 19.1900, lng: 72.9600 },
    ],
    radiusKm: 1.5,
    note: 'Simulated normal traffic flow.',
    dataSource: 'SIMULATED DATA',
  },
  {
    corridorId: 'HINDMATA',
    name: 'Hindmata Junction',
    status: 'closed',
    multiplier: 2.0,
    penaltyMinutes: 18,
    coordinates: [{ lat: 19.0074, lng: 72.8414 }],
    radiusKm: 1.0,
    note: 'Simulated waterlogging / road closure. Detour advised.',
    dataSource: 'SIMULATED DATA',
  },
];
