export interface NearbyRingCameraNode {
  cameraId: string;
  label: string;
  cameraType: 'floodlight_pro' | 'spotlight_cam' | 'video_doorbell_pro' | 'ring_car_cam';
  distanceFeet: number;
  direction: string;
  partnerType: 'Opt-In Community Partner' | 'Opt-In Commercial Partner' | 'Active Vehicle Unit';
  status: 'recording_continuous' | 'standby' | 'sealed_resolved';
  startedAtIso: string;
  simulatedPreview: boolean;
}

export interface SosRingActivityEntry {
  id: string;
  timestampIso: string;
  cameraId: string;
  cameraLabel: string;
  eventType: 'sos_lock' | 'motion_detected' | 'vehicle_activity' | 'audio_flag' | 'responder_update' | 'incident_resolved';
  description: string;
}

export interface ActiveSosRingIncident {
  alertId: string;
  status: 'active' | 'resolved';
  startedAtIso: string;
  resolvedAtIso?: string;
  resolutionReason?: string;
  totalDurationSec?: number;
  hmacEvidenceSeal?: string;
  coordinates: {
    lat: number;
    lng: number;
    accuracyMeters: number;
  };
  vehicleModel: string;
  driverName: string;
  routeSummary: string;
  nearbyCameras: NearbyRingCameraNode[];
  activityLog: SosRingActivityEntry[];
  zeroLocalStorePolicy: boolean;
}
