import mongoose from 'mongoose';

const trafficConditionSchema = new mongoose.Schema(
  {
    corridorId: {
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
    status: {
      type: String,
      enum: ['normal', 'moderate', 'heavy', 'closed'],
      required: true,
      default: 'normal',
    },
    multiplier: {
      type: Number,
      required: true,
      default: 1.0,
    },
    penaltyMinutes: {
      type: Number,
      required: true,
      default: 0,
    },
    coordinates: [
      {
        _id: false,
        lat: { type: Number, required: true },
        lng: { type: Number, required: true },
      },
    ],
    radiusKm: {
      type: Number,
      default: 1.5,
    },
    note: {
      type: String,
      default: '',
    },
    dataSource: {
      type: String,
      default: 'SIMULATED DATA',
      immutable: true,
    },
  },
  { timestamps: true }
);

trafficConditionSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('TrafficCondition', trafficConditionSchema);
