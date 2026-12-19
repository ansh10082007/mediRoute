import mongoose from 'mongoose';

const ambulanceSchema = new mongoose.Schema(
  {
    ambulanceId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    vehicleNumber: {
      type: String,
      required: true,
      trim: true,
    },
    crewName: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
      label: { type: String, required: true, trim: true },
    },
    status: {
      type: String,
      enum: [
        'available',
        'dispatched',
        'en_route_to_patient',
        'patient_onboard',
        'en_route_to_hospital',
        'completed',
      ],
      default: 'available',
    },
    assignedEmergency: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Emergency',
      default: null,
    },
    destinationHospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
    },
    dataSource: {
      type: String,
      default: 'SIMULATED DATA',
      immutable: true,
    },
    isDemo: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

ambulanceSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('Ambulance', ambulanceSchema);
