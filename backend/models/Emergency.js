import mongoose from 'mongoose';

const recommendationSchema = new mongoose.Schema(
  {
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      required: true,
    },
    hospitalName: String,
    area: String,
    eligible: { type: Boolean, required: true },
    recommendationStatus: {
      type: String,
      enum: ['recommended', 'alternative', 'ineligible', 'declined'],
      required: true,
    },
    totalScore: { type: Number, default: null },
    readinessConfidence: { type: Number, default: null },
    freshnessStatus: {
      type: String,
      enum: ['green', 'yellow', 'red', 'unknown'],
      default: 'unknown',
    },
    distanceKm: { type: Number, default: null },
    etaMinutes: { type: Number, default: null },
    trafficNote: { type: String, default: null },
    isRouteFallback: { type: Boolean, default: false },
    reasons: [String],
    exclusionReasons: [String],
    unknownFields: [String],
    routeGeometry: { type: mongoose.Schema.Types.Mixed, default: null },
    altRouteGeometry: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const emergencySchema = new mongoose.Schema(
  {
    emergencyId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    location: {
      address: { type: String, required: true, trim: true },
      area: { type: String, default: 'Mumbai', trim: true },
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    emergencyType: {
      type: String,
      enum: [
        'Cardiac emergency',
        'Stroke',
        'Major trauma',
        'Respiratory emergency',
        'Obstetric emergency',
      ],
      required: true,
    },
    severity: {
      type: String,
      enum: ['critical', 'high', 'moderate'],
      required: true,
    },
    requirements: {
      specialist: {
        type: String,
        enum: [
          'cardiologist',
          'neurosurgeon',
          'traumaTeam',
          'pulmonologist',
          'obstetrician',
          'none',
        ],
        default: 'none',
      },
      icuRequired: { type: Boolean, default: false },
      ventilatorRequired: { type: Boolean, default: false },
      bloodRequired: { type: Boolean, default: false },
      bloodGroup: {
        type: String,
        enum: ['O_neg', 'O_pos', 'A_pos', 'B_pos', 'AB_pos', null],
        default: null,
      },
    },
    status: {
      type: String,
      enum: [
        'pending_matching',
        'pre_alert_sent',
        'accepted',
        'declined',
        'ambulance_assigned',
        'en_route_to_patient',
        'patient_onboard',
        'en_route_to_hospital',
        'reassignment_required',
        'completed',
      ],
      default: 'pending_matching',
    },
    recommendedHospitals: [recommendationSchema],
    preAlert: {
      hospitalId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Hospital',
        default: null,
      },
      status: {
        type: String,
        enum: ['none', 'pending', 'accepted', 'declined'],
        default: 'none',
      },
      sentAt: { type: Date, default: null },
      respondedAt: { type: Date, default: null },
      declineReason: { type: String, default: null },
    },
    declinedHospitalIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Hospital',
      },
    ],
    assignedHospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
    },
    assignedAmbulance: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ambulance',
      default: null,
    },
    routeInfo: {
      distanceKm: { type: Number, default: null },
      etaMinutes: { type: Number, default: null },
      trafficNote: { type: String, default: null },
      isFallback: { type: Boolean, default: false },
      geometry: { type: mongoose.Schema.Types.Mixed, default: null },
      altGeometry: { type: mongoose.Schema.Types.Mixed, default: null },
    },
    timeline: [
      {
        _id: false,
        event: { type: String, required: true },
        actorRole: { type: String, default: 'system' },
        timestamp: { type: Date, default: Date.now },
        note: { type: String, default: '' },
      },
    ],
    dataSource: {
      type: String,
      default: 'SIMULATED DATA',
      immutable: true,
    },
    isDemo: {
      type: Boolean,
      default: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

emergencySchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('Emergency', emergencySchema);
