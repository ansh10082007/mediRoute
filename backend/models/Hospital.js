import mongoose from 'mongoose';

/**
 * Unknown-safe resource modelling:
 * - null = unknown / unverified (MUST NOT be treated as 0 or available)
 * - 0 / false = explicitly verified unavailable
 * - >= 1 / true = explicitly verified available
 */
const nullableCount = {
  type: Number,
  default: null,
  min: 0,
};

const hospitalSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    area: {
      type: String,
      required: true,
      trim: true,
    },
    coordinates: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    resources: {
      totalIcuBeds: nullableCount,
      availableIcuBeds: nullableCount,
      ventilatorsAvailable: nullableCount,
      bloodAvailable: {
        type: Boolean,
        default: null,
      },
      bloodUnits: {
        O_neg: nullableCount,
        O_pos: nullableCount,
        A_pos: nullableCount,
        B_pos: nullableCount,
        AB_pos: nullableCount,
      },
    },
    specialists: {
      cardiologist: nullableCount,
      neurosurgeon: nullableCount,
      traumaTeam: nullableCount,
      pulmonologist: nullableCount,
      obstetrician: nullableCount,
    },
    readinessStatus: {
      type: String,
      enum: ['ready', 'limited', 'unavailable', 'unknown'],
      default: 'unknown',
    },
    verificationStatus: {
      type: String,
      enum: ['confirmed', 'baseline', 'stale', 'unverified'],
      default: 'unverified',
    },
    dataSource: {
      type: String,
      default: 'SIMULATED DATA',
      immutable: true,
    },
    lastUpdated: {
      type: Date,
      default: null,
    },
    isDemo: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

hospitalSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('Hospital', hospitalSchema);
